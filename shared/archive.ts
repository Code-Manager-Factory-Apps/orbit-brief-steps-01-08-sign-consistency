import { del, get, set } from 'idb-keyval';
import { migratePair, type Pair } from './model';
import { resolveSign } from './sign';

const MANIFEST_KEY = 'orbit:archive:names';
const DB_PREFIX = 'orbit:archive:project:';
const clone = <T,>(x: T): T => structuredClone(x);

function readNames(): string[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(MANIFEST_KEY) ?? '[]');
    return Array.isArray(data)
      ? [...new Set(data.filter((n): n is string => typeof n === 'string' && !!n.trim()))]
      : [];
  } catch {
    return [];
  }
}

function writeNames(namesList: string[]) {
  localStorage.setItem(MANIFEST_KEY, JSON.stringify([...new Set(namesList)]));
}

function key(name: string) {
  return `${DB_PREFIX}${name.trim()}`;
}

function ensureName(name: string) {
  if (!name.trim()) throw new TypeError('Give this project a name.');
  if (name.trim().length > 120) throw new RangeError('Project names must be 120 characters or fewer.');
}

const DROP_SELECTORS = [
  '[data-guide]', '[data-status]', '[data-accessibility]', '[data-hidden]', '[hidden]',
  '[aria-hidden="true"]', '[role="status"]', '[role="presentation"]',
  '.proof-selectable', '.proof-status', '.proof-accessible',
  'title', 'desc', 'metadata', 'script', 'foreignObject',
];

const PAINT_PROPERTIES = [
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
  'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity', 'opacity',
  'color', 'clip-path', 'clip-rule', 'mask', 'filter', 'stop-color', 'stop-opacity',
];

function cleanSvg(source: SVGSVGElement): { markup: string; width: number; height: number } {
  const cloned = source.cloneNode(true) as SVGSVGElement;
  const sourceNodes = [source, ...Array.from(source.querySelectorAll('*'))];
  const cloneNodes = [cloned, ...Array.from(cloned.querySelectorAll('*'))];

  sourceNodes.forEach((element, index) => {
    const target = cloneNodes[index];
    if (!target || target.localName === 'style') return;
    const computed = getComputedStyle(element);
    for (const property of PAINT_PROPERTIES) {
      if (property === 'fill' && element.matches('.proof-paper[fill]')) continue;
      const value = computed.getPropertyValue(property);
      if (value) target.setAttribute(property, value);
    }
    for (const property of ['font-family', 'font-size', 'font-weight', 'letter-spacing', 'text-anchor']) {
      const value = computed.getPropertyValue(property);
      if (value) target.setAttribute(property, value);
    }
  });

  sourceNodes.forEach((element, index) => {
    if (index === 0) return;
    const computed = getComputedStyle(element);
    if (
      computed.display === 'none' ||
      computed.visibility === 'hidden' ||
      computed.visibility === 'collapse' ||
      (computed.opacity !== '' && Number(computed.opacity) === 0)
    ) {
      cloneNodes[index]?.remove();
    }
  });

  for (const selector of DROP_SELECTORS) {
    cloned.querySelectorAll(selector).forEach((node) => node.remove());
  }
  cloned.removeAttribute('aria-label');
  cloned.removeAttribute('aria-labelledby');
  cloned.removeAttribute('role');
  cloned.querySelectorAll('[aria-label], [aria-labelledby], [aria-describedby], [tabindex], [focusable]').forEach((node) => {
    for (const attr of ['aria-label', 'aria-labelledby', 'aria-describedby', 'tabindex', 'focusable']) {
      node.removeAttribute(attr);
    }
  });
  cloned.querySelectorAll('style').forEach((node) => node.remove());

  const box = cloned.viewBox.baseVal;
  const width = box.width || Number(cloned.getAttribute('width')) || 480;
  const height = box.height || Number(cloned.getAttribute('height')) || 360;
  cloned.setAttribute('viewBox', `${box.x || 0} ${box.y || 0} ${width} ${height}`);
  cloned.setAttribute('width', String(width));
  cloned.setAttribute('height', String(height));
  cloned.setAttribute('preserveAspectRatio', 'xMidYMid meet');

  return { markup: new XMLSerializer().serializeToString(cloned), width, height };
}

export async function names(): Promise<string[]> {
  return readNames().sort((a, b) => a.localeCompare(b));
}

export async function save(name: string, pair: Pair): Promise<void> {
  ensureName(name);
  const migrated = migratePair(pair);
  if (!migrated) throw new TypeError('Cannot save an invalid project pair.');

  const cleanedName = name.trim();
  const storageKey = key(cleanedName);
  const previousValue = await get(storageKey).catch(() => undefined);

  try {
    await set(storageKey, clone(migrated));
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not save project “${cleanedName}” to local storage: ${detail}`);
  }

  try {
    writeNames([...readNames().filter((n) => n !== cleanedName), cleanedName]);
  } catch (error) {
    // Roll back the IndexedDB write if updating the manifest fails.
    try {
      if (previousValue === undefined) {
        await del(storageKey);
      } else {
        await set(storageKey, previousValue);
      }
    } catch {
      // Best-effort rollback.
    }
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not update saved project list for “${cleanedName}”: ${detail}`);
  }
}

export async function reopen(name: string): Promise<Pair> {
  ensureName(name);
  const cleanedName = name.trim();
  let value: unknown;
  try {
    value = await get(key(cleanedName));
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not read saved project “${cleanedName}” from local storage: ${detail}`);
  }

  if (value === undefined) {
    throw new Error(`Saved project “${cleanedName}” was not found.`);
  }
  const migrated = migratePair(value);
  if (!migrated) {
    throw new Error(`Saved project “${cleanedName}” is damaged or incompatible.`);
  }
  return clone(migrated);
}

export async function remove(name: string): Promise<void> {
  ensureName(name);
  const cleanedName = name.trim();
  await del(key(cleanedName));
  writeNames(readNames().filter((n) => n !== cleanedName));
}

function portablePair(pair: Pair): Pair {
  const result = clone(pair);
  const cleanDoc = (doc: Pair['a']) => {
    for (const script of ['en', 'ar'] as const) {
      const font = doc[script].font;
      if (/^(data:|blob:|local:|file:)/i.test(font)) {
        doc[script].font = 'Local font — reselect after import';
      }
    }
  };
  cleanDoc(result.a);
  cleanDoc(result.b);
  if (result.failure) cleanDoc(result.failure);
  return result;
}

function formatTranscriptDoc(label: string, doc: Pair['a']): string {
  const sign = resolveSign(doc);
  const lines: string[] = [label];
  if (sign.active) {
    lines.push(`Sign: ${sign.summaryText}`);
    if (sign.arrowSpokenEn) {
      lines.push(`Direction: ${sign.arrowSpokenEn}`);
    }
  } else {
    for (const script of sign.order) {
      if (script === 'en' && doc.en.text.trim()) {
        lines.push(`English: ${doc.en.text}`);
      } else if (script === 'ar' && doc.ar.text.trim()) {
        lines.push(`Arabic: ${doc.ar.text}`);
      }
    }
    if (doc.inline.trim()) {
      lines.push(`Inline: ${doc.inline.trim()}`);
    }
  }
  const visibleFonts = sign.order
    .filter((script) => (script === 'en' ? doc.en.text.trim() : doc.ar.text.trim()))
    .map((script) => (script === 'en' ? doc.en.font : doc.ar.font));
  const fontSummary = visibleFonts.length > 0
    ? visibleFonts.join('; ')
    : (doc.mode === 'ar' ? doc.ar.font : doc.en.font);
  lines.push(`Mode: ${doc.mode} | Treatment: ${doc.fx}`);
  lines.push(`Fonts: ${fontSummary}`);
  return `${lines.join('\n')}\n`;
}

export async function download(kind: 'png' | 'txt' | 'json', pair: Pair, svgs: SVGSVGElement[] = []): Promise<void> {
  let blob: Blob;
  let filename: string;

  if (kind === 'json') {
    blob = new Blob(
      [JSON.stringify({ format: 'orbit-project', version: 1, pair: portablePair(pair) }, null, 2)],
      { type: 'application/json' },
    );
    filename = 'orbit-project.json';
  } else if (kind === 'txt') {
    const failureBlock = pair.failure ? `${formatTranscriptDoc('First failure', pair.failure)}\n` : '';
    blob = new Blob(
      [
        `${formatTranscriptDoc('A — pinned proof', pair.a)}\n${formatTranscriptDoc('B — working proof', pair.b)}\n${failureBlock}Critique: ${pair.critique || '(none)'}`,
      ],
      { type: 'text/plain;charset=utf-8' },
    );
    filename = 'orbit-transcript.txt';
  } else {
    const width = 960;
    const height = 720;
    if (svgs.length < 2 || svgs.slice(0, 2).some((svg) => svg.getAttribute('data-ready') !== 'true')) {
      throw new Error('PNG export needs ready SVG proofs for both A and B.');
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('PNG export is unavailable because canvas could not be created.');
    }
    ctx.fillStyle = pair.a.paper;
    ctx.fillRect(0, 0, width / 2, height);
    ctx.fillStyle = pair.b.paper;
    ctx.fillRect(width / 2, 0, width / 2, height);

    const slots = svgs.slice(0, 2);
    await Promise.all(
      slots.map(
        (svg, i) =>
          new Promise<void>((resolve, reject) => {
            try {
              const cleaned = cleanSvg(svg);
              const image = new Image();
              image.onload = () => {
                const slotX = i * 480;
                const slotY = 0;
                const slotWidth = 480;
                const slotHeight = 720;
                const scale = Math.min(slotWidth / cleaned.width, slotHeight / cleaned.height);
                const drawWidth = cleaned.width * scale;
                const drawHeight = cleaned.height * scale;
                ctx.drawImage(
                  image,
                  slotX + (slotWidth - drawWidth) / 2,
                  slotY + (slotHeight - drawHeight) / 2,
                  drawWidth,
                  drawHeight,
                );
                resolve();
              };
              image.onerror = () => reject(new Error('A specimen SVG could not be rendered for PNG export.'));
              image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleaned.markup)}`;
            } catch (error) {
              reject(error);
            }
          }),
      ),
    );

    const png = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blobValue) => (blobValue ? resolve(blobValue) : reject(new Error('Canvas could not produce a PNG.'))),
        'image/png',
      ),
    );
    blob = png;
    filename = 'orbit-comparison.png';
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function read(file: File): Promise<Pair> {
  let value: unknown;
  try {
    value = JSON.parse(await file.text());
  } catch {
    throw new Error('This file is not valid project JSON.');
  }
  const candidate = value && typeof value === 'object' && 'pair' in value ? (value as { pair: unknown }).pair : value;
  const migrated = migratePair(candidate);
  if (!migrated) {
    throw new Error('This file does not contain a valid ORBIT project.');
  }
  return clone(migrated);
}
