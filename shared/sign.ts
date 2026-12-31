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
  covered: 'none' | 'en' | 'ar';
  destinationText: string;
  summaryText: string;
  accessibleName: string;
}

const BIDI_ISOLATE_RE = /[\u2066-\u2069]/g;
const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LATIN_CHAR_RE = /[A-Za-z]/;
const CODE_PATTERN = '\\b([A-Z]{1,4}-\\d{1,4}[A-Z]?|[A-Z]\\d{1,4})\\b';
const SINGLE_CODE_RE = new RegExp(CODE_PATTERN);
const SENTENCE_PUNCT_RE = /[?؟()]/;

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

function isUnambiguousLegacySign(inline: string): boolean {
  const cleaned = cleanText(inline);
  if (!cleaned || SENTENCE_PUNCT_RE.test(cleaned)) return false;
  if (!/[→←]/.test(cleaned) || !SINGLE_CODE_RE.test(cleaned)) return false;
  const parsed = parseAmbiguousSignLine(cleaned);
  return !parsed.ambiguous && Boolean(parsed.code) && (parsed.arrow === 'right' || parsed.arrow === 'left');
}

export function hasUncertainSignInline(doc: Doc): boolean {
  if (doc.mode !== 'mix') return false;
  const cleaned = cleanText(doc.inline);
  if (!cleaned || SENTENCE_PUNCT_RE.test(cleaned)) return false;
  if (isUnambiguousLegacySign(cleaned)) return false;
  const hasArrow = /[→←]|->|<-/.test(cleaned);
  const hasCode = SINGLE_CODE_RE.test(cleaned);
  return hasArrow || (hasCode && cleaned.includes('·'));
}

export function isSignDoc(doc: Doc): boolean {
  if (doc.sign !== undefined) return doc.sign.active;
  if (doc.lesson === 'brief-mix-sign') return true;
  if (doc.mode === 'mix' && isUnambiguousLegacySign(doc.inline)) return true;
  return false;
}

function resolveOrder(doc: Doc): ('en' | 'ar')[] {
  if (doc.mode === 'en') return ['en'];
  if (doc.mode === 'ar') return ['ar'];
  const fullOrder: ('en' | 'ar')[] =
    doc.layout === 'ar' || doc.layout === 'stack' ? ['ar', 'en'] : ['en', 'ar'];
  if (doc.cover === 'en') return fullOrder.filter((s) => s !== 'en');
  if (doc.cover === 'ar') return fullOrder.filter((s) => s !== 'ar');
  return fullOrder;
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

  const codeGlobalRe = new RegExp(CODE_PATTERN, 'g');
  const codes = [...new Set([...cleaned.matchAll(codeGlobalRe)].map((m) => m[1]))];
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
    .replace(new RegExp(CODE_PATTERN, 'g'), ' ');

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
  const covered: 'none' | 'en' | 'ar' =
    doc.mode === 'mix' && (doc.cover === 'en' || doc.cover === 'ar') ? doc.cover : 'none';
  const order = resolveOrder(doc);

  let code = '';
  let arrow: SignArrow = 'none';

  if (doc.sign) {
    code = cleanText(doc.sign.code);
    arrow = doc.sign.arrow;
  } else if (active) {
    const cleanedInline = cleanText(doc.inline);
    if (cleanedInline && isUnambiguousLegacySign(cleanedInline)) {
      const parsed = parseAmbiguousSignLine(cleanedInline);
      code = parsed.code ?? '';
      arrow = parsed.arrow ?? 'none';
    } else if (doc.lesson === 'brief-mix-sign' && !cleanedInline) {
      code = 'B-12';
      arrow = 'right';
    }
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
    covered,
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

  const cleanedInline = cleanText(next.inline);

  // Only auto-migrate unambiguous legacy sign lines with both an explicit code and arrow.
  // Uncertain or freeform inline text is preserved verbatim for explicit user recovery.
  if (next.mode === 'mix' && isUnambiguousLegacySign(cleanedInline)) {
    const parsed = parseAmbiguousSignLine(cleanedInline);
    if (!cleanText(next.en.text) && parsed.en) {
      next.en.text = parsed.en;
    }
    if (!cleanText(next.ar.text) && parsed.ar) {
      next.ar.text = parsed.ar;
    }
    next.sign = {
      active: true,
      code: parsed.code ?? '',
      arrow: parsed.arrow ?? 'none',
    };
    next.inline = '';
    return next;
  }

  if (next.lesson === 'brief-mix-sign' && !cleanedInline) {
    next.sign = {
      active: true,
      code: 'B-12',
      arrow: 'right',
    };
  }

  return next;
}
