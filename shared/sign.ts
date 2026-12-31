import type { Doc } from './model';

export type SignArrow = 'right' | 'left' | 'none';

export interface SignSpec {
  active: boolean;
  code: string;
  arrow: SignArrow;
}

export interface ResolvedSign {
  active: boolean;
  enLabel: string;
  arLabel: string;
  code: string;
  arrow: SignArrow;
  arrowGlyph: string;
  arrowSpokenEn: string;
  arrowSpokenAr: string;
  order: ('en' | 'ar')[];
  destinationText: string;
  summaryText: string;
  accessibleName: string;
}

const BIDI_ISOLATE_RE = /[\u2066-\u2069]/g;
const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LATIN_CHAR_RE = /[A-Za-z]/;
const CODE_RE = /\b([A-Z]{1,4}-\d{1,4}[A-Z]?|[A-Z]\d{1,4})\b/g;

function cleanText(value: string): string {
  return value.replace(BIDI_ISOLATE_RE, '').trim();
}

function arrowGlyphFor(arrow: SignArrow): string {
  if (arrow === 'right') return '→';
  if (arrow === 'left') return '←';
  return '';
}

function arrowSpokenEnFor(arrow: SignArrow): string {
  if (arrow === 'right') return 'right arrow';
  if (arrow === 'left') return 'left arrow';
  return '';
}

function arrowSpokenArFor(arrow: SignArrow): string {
  if (arrow === 'right') return 'سهم لليمين';
  if (arrow === 'left') return 'سهم لليسار';
  return '';
}

function isLegacySignInline(inline: string): boolean {
  const cleaned = cleanText(inline);
  if (!cleaned) return false;
  return /[→←]/.test(cleaned) || CODE_RE.test(cleaned) || cleaned.includes('·');
}

export function isSignDoc(doc: Doc): boolean {
  if (doc.sign !== undefined) return doc.sign.active;
  if (doc.lesson === 'brief-mix-sign') return true;
  if (doc.mode === 'mix' && isLegacySignInline(doc.inline)) return true;
  return false;
}

function resolveOrder(doc: Doc): ('en' | 'ar')[] {
  if (doc.mode === 'en' || doc.layout === 'en') return ['en'];
  if (doc.mode === 'ar' || doc.layout === 'ar') return ['ar'];
  if (doc.layout === 'stack') return ['ar', 'en'];
  return ['en', 'ar'];
}

export function parseAmbiguousSignLine(input: string): {
  en?: string;
  ar?: string;
  code?: string;
  arrow?: SignArrow;
  ambiguous: boolean;
  note: string;
} {
  const cleaned = cleanText(input);
  if (!cleaned) {
    return {
      ambiguous: true,
      note: 'Enter a sign line such as "Gate · بوابة · B-12 →" to parse.',
    };
  }

  const hasRight = /→|->/.test(cleaned);
  const hasLeft = /←|<-/.test(cleaned);
  let arrow: SignArrow = 'none';
  let ambiguous = false;
  const notes: string[] = [];

  if (hasRight && hasLeft) {
    ambiguous = true;
    arrow = 'right';
    notes.push('Both left and right arrows were found; kept right arrow.');
  } else if (hasRight) {
    arrow = 'right';
  } else if (hasLeft) {
    arrow = 'left';
  }

  CODE_RE.lastIndex = 0;
  const codes = [...new Set([...cleaned.matchAll(CODE_RE)].map((m) => m[1]))];
  let code: string | undefined;
  if (codes.length > 1) {
    ambiguous = true;
    code = codes[0];
    notes.push(`Multiple codes found (${codes.join(', ')}); kept ${code}.`);
  } else if (codes.length === 1) {
    code = codes[0];
  }

  let remainder = cleaned
    .replace(/→|←|->|<-/g, ' ')
    .replace(CODE_RE, ' ');

  const rawParts = remainder
    .split(/[·|/\r\n]+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const enParts: string[] = [];
  const arParts: string[] = [];

  for (const part of rawParts) {
    const hasAr = ARABIC_CHAR_RE.test(part);
    const hasLat = LATIN_CHAR_RE.test(part);
    if (hasAr && hasLat) {
      ambiguous = true;
      const arOnly = part.replace(/[A-Za-z0-9\-–—]+/g, ' ').replace(/\s+/g, ' ').trim();
      const enOnly = part.replace(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (enOnly) enParts.push(enOnly);
      if (arOnly) arParts.push(arOnly);
      notes.push('Separated mixed-script segment into English and Arabic labels.');
    } else if (hasAr) {
      arParts.push(part);
    } else if (hasLat) {
      enParts.push(part);
    }
  }

  const uniqueEn = [...new Set(enParts)];
  const uniqueAr = [...new Set(arParts)];
  if (uniqueEn.length > 1) {
    ambiguous = true;
    notes.push(`Multiple English labels found (${uniqueEn.join(', ')}); kept ${uniqueEn[0]}.`);
  }
  if (uniqueAr.length > 1) {
    ambiguous = true;
    notes.push(`Multiple Arabic labels found (${uniqueAr.join(', ')}); kept ${uniqueAr[0]}.`);
  }

  const en = uniqueEn[0];
  const ar = uniqueAr[0];

  if (!en && !ar && !code && arrow === 'none') {
    return {
      ambiguous: true,
      note: 'Could not identify a destination label, code, or arrow.',
    };
  }

  return {
    ...(en ? { en } : {}),
    ...(ar ? { ar } : {}),
    ...(code ? { code } : {}),
    arrow,
    ambiguous,
    note: notes.length > 0 ? notes.join(' ') : 'Parsed sign fields cleanly.',
  };
}

export function resolveSign(doc: Doc): ResolvedSign {
  const active = isSignDoc(doc);
  const enLabel = cleanText(doc.en.text);
  const arLabel = cleanText(doc.ar.text);
  const order = resolveOrder(doc);

  let code = '';
  let arrow: SignArrow = 'none';

  if (doc.sign) {
    code = cleanText(doc.sign.code);
    arrow = doc.sign.arrow;
  } else if (active) {
    const parsed = parseAmbiguousSignLine(doc.inline);
    code = parsed.code ?? 'B-12';
    arrow = parsed.arrow && parsed.arrow !== 'none' ? parsed.arrow : 'right';
  }

  const arrowGlyph = active ? arrowGlyphFor(arrow) : '';
  const arrowSpokenEn = active ? arrowSpokenEnFor(arrow) : '';
  const arrowSpokenAr = active ? arrowSpokenArFor(arrow) : '';

  const visibleLabels = order
    .map((script) => (script === 'en' ? enLabel : arLabel))
    .filter(Boolean);

  const destinationText = active ? [code, arrowGlyph].filter(Boolean).join(' ') : '';
  const summaryText = active
    ? [...visibleLabels, destinationText].filter(Boolean).join(' · ')
    : visibleLabels.join(' · ');

  const accessibleName = active
    ? [...visibleLabels, code, arrowSpokenEn].filter(Boolean).join(', ')
    : visibleLabels.join(' · ');

  return {
    active,
    enLabel,
    arLabel,
    code,
    arrow,
    arrowGlyph,
    arrowSpokenEn,
    arrowSpokenAr,
    order,
    destinationText,
    summaryText,
    accessibleName,
  };
}

export function normalizeSignDoc(doc: Doc): Doc {
  const next: Doc = structuredClone(doc);

  if (next.sign !== undefined) {
    const normalizedArrow: SignArrow =
      next.sign.arrow === 'left' || next.sign.arrow === 'none' ? next.sign.arrow : 'right';
    next.sign = {
      active: Boolean(next.sign.active),
      code: cleanText(next.sign.code),
      arrow: normalizedArrow,
    };
    return next;
  }

  if (next.lesson === 'brief-mix-sign' || (next.mode === 'mix' && isLegacySignInline(next.inline))) {
    const parsed = parseAmbiguousSignLine(next.inline);
    if (!cleanText(next.en.text) && parsed.en) {
      next.en.text = parsed.en;
    }
    if (!cleanText(next.ar.text) && parsed.ar) {
      next.ar.text = parsed.ar;
    }
    next.sign = {
      active: true,
      code: parsed.code ?? 'B-12',
      arrow: parsed.arrow && parsed.arrow !== 'none' ? parsed.arrow : 'right',
    };
    // Legacy sign-in-inline caused duplicate words after editing en/ar fields.
    next.inline = '';
  }

  return next;
}
