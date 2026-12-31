import { UNICODE_INDEX, displayChar, type UnicodeEntry } from './unicodeData';
export { UNICODE_INDEX, displayChar };
export type { UnicodeEntry };

export type TrayId = 'context' | 'ligatures' | 'punctuation' | 'numbers' | 'symbols';

export interface TrayItem {
  id: string;
  text: string;
  script: 'en' | 'ar';
  labelEn: string;
  labelAr: string;
  noteEn: string;
  noteAr: string;
  highlightChar?: string;
}

export interface TrayDef {
  id: TrayId;
  titleEn: string;
  titleAr: string;
  promptEn: string;
  promptAr: string;
  items: TrayItem[];
}

export interface UnicodeSearchResponse { results:UnicodeEntry[]; error?:string; queryKind:'empty'|'grapheme'|'codepoint'|'name'|'sequence'|'invalid' }

export const TRAYS: TrayDef[] = [
  {
    id: 'context',
    titleEn: 'Context',
    titleAr: 'السياق',
    promptEn: 'See how U+0645 changes glyph form with its neighbours while keeping the word intact.',
    promptAr: 'راقبي كيف يتغيّر شكل الميم (U+0645) مع جيرانها من دون تفكيك الكلمة.',
    items: [
      {
        id: 'meem-isol',
        text: 'م',
        script: 'ar',
        labelEn: 'Isolated م (U+0645)',
        labelAr: 'منفردة: م (U+0645)',
        noteEn: 'Standalone isolated form',
        noteAr: 'الشكل المنفرد',
        highlightChar: 'م',
      },
      {
        id: 'meem-init',
        text: 'مِلْح',
        script: 'ar',
        labelEn: 'Initial: مِلْح',
        labelAr: 'أول الكلمة: مِلْح',
        noteEn: 'Initial Meem with kasra below and sukun on lam',
        noteAr: 'ميم ابتدائية مع كسرة وسكون على اللام',
        highlightChar: 'م',
      },
      {
        id: 'meem-medi',
        text: 'قَمَر',
        script: 'ar',
        labelEn: 'Medial: قَمَر',
        labelAr: 'وسط الكلمة: قَمَر',
        noteEn: 'Medial Meem joined on both sides',
        noteAr: 'ميم متوسطة متصلة من الجهتين',
        highlightChar: 'م',
      },
      {
        id: 'meem-fina',
        text: 'نَجْم',
        script: 'ar',
        labelEn: 'Final: نَجْم',
        labelAr: 'آخر الكلمة: نَجْم',
        noteEn: 'Final Meem after jeem',
        noteAr: 'ميم نهائية بعد الجيم',
        highlightChar: 'م',
      },
    ],
  },
  {
    id: 'ligatures',
    titleEn: 'Ligatures & Marks',
    titleAr: 'الليغاتور والحركات',
    promptEn: 'Toggle optional substitutions while keeping required Arabic shaping intact.',
    promptAr: 'بدّلي البدائل الاختيارية مع الحفاظ على التشكيل والربط العربي الإلزامي.',
    items: [
      {
        id: 'lig-fi',
        text: 'fi',
        script: 'en',
        labelEn: 'fi ligature',
        labelAr: 'وصلة fi',
        noteEn: 'Optional Latin liga substitution',
        noteAr: 'وصلة اختيارية (liga) في اللاتينية',
      },
      {
        id: 'lig-fl',
        text: 'fl',
        script: 'en',
        labelEn: 'fl ligature',
        labelAr: 'وصلة fl',
        noteEn: 'Optional Latin liga substitution',
        noteAr: 'وصلة اختيارية (liga) في اللاتينية',
      },
      {
        id: 'lig-la',
        text: 'لا',
        script: 'ar',
        labelEn: 'لا (Lam-Alef)',
        labelAr: 'لا (لام ألف)',
        noteEn: 'Required Arabic rlig ligature — never disabled',
        noteAr: 'وصلة عربية إلزامية (rlig) لا تُعطّل',
      },
      {
        id: 'mark-shadda',
        text: 'شَّ',
        script: 'ar',
        labelEn: 'شَّ (Shadda + Fatha)',
        labelAr: 'شَّ (شدّة وفتحة)',
        noteEn: 'Stacked mark-to-base and mark-to-mark positioning',
        noteAr: 'تموضع متراكم للحركات (mark / mkmk)',
      },
    ],
  },
  {
    id: 'punctuation',
    titleEn: 'Punctuation',
    titleAr: 'علامات الترقيم',
    promptEn: 'Compare script-specific marks, dashes, and a time range vs. a dimension.',
    promptAr: 'قارني علامات الترقيم في اللغتين، والشرطات، والمدى الزمني مقابل البعد الهندسي.',
    items: [
      { id: 'p-comma-en', text: ',', script: 'en', labelEn: 'Comma ,', labelAr: 'فاصلة لاتينية ,', noteEn: 'U+002C', noteAr: 'U+002C' },
      { id: 'p-comma-ar', text: '،', script: 'ar', labelEn: 'Arabic Comma ،', labelAr: 'فاصلة عربية ،', noteEn: 'U+060C', noteAr: 'U+060C' },
      { id: 'p-semi-en', text: ';', script: 'en', labelEn: 'Semicolon ;', labelAr: 'منقوطة لاتينية ;', noteEn: 'U+003B', noteAr: 'U+003B' },
      { id: 'p-semi-ar', text: '؛', script: 'ar', labelEn: 'Arabic Semicolon ؛', labelAr: 'منقوطة عربية ؛', noteEn: 'U+061B', noteAr: 'U+061B' },
      { id: 'p-q-en', text: '?', script: 'en', labelEn: 'Question ?', labelAr: 'استفهام لاتيني ?', noteEn: 'U+003F', noteAr: 'U+003F' },
      { id: 'p-q-ar', text: '؟', script: 'ar', labelEn: 'Arabic Question ؟', labelAr: 'استفهام عربي ؟', noteEn: 'U+061F', noteAr: 'U+061F' },
      { id: 'p-paren', text: '(B-12)', script: 'en', labelEn: 'Parentheses ( )', labelAr: 'أقواس ( )', noteEn: 'Mirrored in RTL unless isolated', noteAr: 'تنعكس في RTL ما لم تُعزل' },
      { id: 'p-quote-en', text: '“ORBIT”', script: 'en', labelEn: 'Quotation “ ”', labelAr: 'تنصيص “ ”', noteEn: 'U+201C / U+201D', noteAr: 'U+201C / U+201D' },
      { id: 'p-quote-ar', text: '«مَدَار»', script: 'ar', labelEn: 'Guillemets « »', labelAr: 'تنصيص عربي « »', noteEn: 'U+00AB / U+00BB', noteAr: 'U+00AB / U+00BB' },
      { id: 'p-hyphen', text: 'after-party', script: 'en', labelEn: 'Hyphen -', labelAr: 'واصلة -', noteEn: 'Compound word (U+002D)', noteAr: 'كلمة مركّبة (U+002D)' },
      { id: 'p-en', text: '7–9 pm', script: 'en', labelEn: 'En dash – (range)', labelAr: 'شرطة مدى –', noteEn: 'Time range (U+2013)', noteAr: 'مدى زمني (U+2013)' },
      { id: 'p-em', text: 'Tonight — live', script: 'en', labelEn: 'Em dash — (break)', labelAr: 'شرطة فصل —', noteEn: 'Editorial break (U+2014)', noteAr: 'فصل جملة (U+2014)' },
      { id: 'p-minus', text: '−12', script: 'en', labelEn: 'Minus −', labelAr: 'ناقص −', noteEn: 'Math minus (U+2212)', noteAr: 'علامة طرح (U+2212)' },
      { id: 'p-times', text: '12 × 18 cm', script: 'en', labelEn: 'Dimension ×', labelAr: 'بُعد ×', noteEn: 'Multiplication sign (U+00D7)', noteAr: 'علامة ضرب (U+00D7)' },
      { id: 'p-prime', text: '12′ 6″', script: 'en', labelEn: 'Prime ′ & ″', labelAr: 'علامتا ′ و ″', noteEn: 'Feet/minutes & inches/seconds (U+2032, U+2033)', noteAr: 'دقائق/ثوانٍ أو أقدام/بوصات' },
    ],
  },
  {
    id: 'numbers',
    titleEn: 'Numbers',
    titleAr: 'الأرقام',
    promptEn: 'Compare proportional vs. tabular figures and test which groups stay together when space is tight.',
    promptAr: 'قارني الأرقام النسبية والجدولية واختبري تماسك المجموعات عند ضيق المساحة.',
    items: [
      { id: 'n-pct-en', text: '12.5%', script: 'en', labelEn: '12.5%', labelAr: '12.5%', noteEn: 'Latin decimal & percent', noteAr: 'عشري ونسبة مئوية' },
      { id: 'n-pct-ar', text: '١٢٫٥٪', script: 'ar', labelEn: '١٢٫٥٪', labelAr: '١٢٫٥٪', noteEn: 'Arabic decimal separator (U+066B) & percent (U+066A)', noteAr: 'فاصل عشري عربي ونسبة مئوية' },
      { id: 'n-grp-en', text: '1,250', script: 'en', labelEn: 'Grouping 1,250', labelAr: 'فاصل آلاف 1,250', noteEn: 'Thousands grouping separator', noteAr: 'فاصل آلاف لاتيني' },
      { id: 'n-grp-ar', text: '١٬٢٥٠', script: 'ar', labelEn: 'Grouping ١٬٢٥٠', labelAr: 'فاصل آلاف ١٬٢٥٠', noteEn: 'Arabic thousands separator (U+066C)', noteAr: 'فاصل آلاف عربي (U+066C)' },
      { id: 'n-cur', text: '$48.00', script: 'en', labelEn: 'Currency $48.00', labelAr: 'عملة $48.00', noteEn: 'Test tabular alignment vs 88.00', noteAr: 'اختبري المحاذاة الجدولية' },
      { id: 'n-unit', text: '48 px', script: 'en', labelEn: 'Unit 48 px', labelAr: 'وحدة 48 px', noteEn: 'Value + unit wrapping test', noteAr: 'تماسك القيمة مع الوحدة' },
      { id: 'n-frac', text: '½ + ¾', script: 'en', labelEn: 'Fractions ½ ¾', labelAr: 'كسور ½ ¾', noteEn: 'Precomposed vs frac feature', noteAr: 'كسور جاهزة أو عبر frac' },
    ],
  },
  {
    id: 'symbols',
    titleEn: 'Symbols',
    titleAr: 'الرموز',
    promptEn: 'Check scale, baseline alignment, and preserve physical arrow direction in both scripts.',
    promptAr: 'تحقّقي من الحجم والمحاذاة، وحافظي على الاتجاه الفعلي للأسهم في كلا السياقين.',
    items: [
      { id: 's-copy', text: '©', script: 'en', labelEn: 'Copyright ©', labelAr: 'حقوق النشر ©', noteEn: 'U+00A9', noteAr: 'U+00A9' },
      { id: 's-reg', text: '®', script: 'en', labelEn: 'Registered ®', labelAr: 'مسجّلة ®', noteEn: 'U+00AE', noteAr: 'U+00AE' },
      { id: 's-tm', text: '™', script: 'en', labelEn: 'Trademark ™', labelAr: 'علامة تجارية ™', noteEn: 'U+2122', noteAr: 'U+2122' },
      { id: 's-amp', text: '&', script: 'en', labelEn: 'Ampersand &', labelAr: 'واو العطف اللاتينية &', noteEn: 'U+0026', noteAr: 'U+0026' },
      { id: 's-at', text: '@', script: 'en', labelEn: 'At sign @', labelAr: 'علامة @', noteEn: 'U+0040', noteAr: 'U+0040' },
      { id: 's-hash', text: '#', script: 'en', labelEn: 'Number sign #', labelAr: 'علامة #', noteEn: 'U+0023', noteAr: 'U+0023' },
      { id: 's-pm', text: '±', script: 'en', labelEn: 'Plus-minus ±', labelAr: 'زائد أو ناقص ±', noteEn: 'U+00B1', noteAr: 'U+00B1' },
      { id: 's-deg', text: '°', script: 'en', labelEn: 'Degree °', labelAr: 'درجة °', noteEn: 'U+00B0', noteAr: 'U+00B0' },
      { id: 's-r', text: '→', script: 'en', labelEn: 'Right arrow →', labelAr: 'سهم يمين →', noteEn: 'Physical direction (U+2192)', noteAr: 'اتجاه مكاني ثابت (U+2192)' },
      { id: 's-l', text: '←', script: 'en', labelEn: 'Left arrow ←', labelAr: 'سهم يسار ←', noteEn: 'Physical direction (U+2190)', noteAr: 'اتجاه مكاني ثابت (U+2190)' },
      { id: 's-ne', text: '↗', script: 'en', labelEn: 'North-east arrow ↗', labelAr: 'سهم قطري ↗', noteEn: 'Diagonal sign (U+2197)', noteAr: 'اتجاه قطري (U+2197)' },
    ],
  },
];

function scalar(cp:number):boolean { return cp >= 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff); }
function inScope(e:UnicodeEntry,scope:'en'|'ar'|'all'):boolean { return scope==='all' || e.script==='common' || e.script===scope; }

export function searchUnicode(rawQuery:string,scope:'en'|'ar'|'all'='all'):UnicodeSearchResponse {
  const q=rawQuery.trim();
  const available=UNICODE_INDEX.filter(e=>inScope(e,scope)).sort((a,b)=>{const rank=(e:UnicodeEntry)=>e.script===scope?0:e.script==='common'?1:2;return rank(a)-rank(b)||a.cp-b.cp;});
  if(!q) return {results:available.slice(0,12),queryKind:'empty'};

  // A single literal grapheme wins before names or textual substrings. NFC permits
  // canonically equivalent input while preserving the original case distinction.
  const literal=UNICODE_INDEX.find(e=>e.char===q || e.char.normalize('NFC')===q.normalize('NFC'));
  if(literal) return {results:inScope(literal,scope)?[literal]:[],queryKind:'grapheme'};

  const hexMatch=q.match(/^(?:U\+)?([0-9a-f]{1,6})$/i);
  if(hexMatch) {
    const cp=parseInt(hexMatch[1],16);
    if(!scalar(cp)) return {results:[],error:'Enter a Unicode scalar from U+0000 to U+10FFFF (surrogates are invalid).',queryKind:'invalid'};
    const hit=UNICODE_INDEX.find(e=>e.cp===cp);
    return {results:hit && inScope(hit,scope)?[hit]:[],queryKind:'codepoint'};
  }
  // Control-like U+ syntax is an invalid code point, rather than a name query.
  if(/^U\+/i.test(q)) return {results:[],error:'Use one to six hexadecimal digits after U+.',queryKind:'invalid'};

  const lower=q.toLocaleLowerCase();
  const names=available.filter(e=>e.name.toLocaleLowerCase()===lower || e.nameAr.toLocaleLowerCase()===lower);
  if(names.length) return {results:names,queryKind:'name'};

  const words=q.toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if(words.length) {
    const tokenized=available.map(e=>({e,tokens:e.name.toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)}));
    const exactToken=words.length===1?tokenized.filter(x=>x.tokens.includes(words[0])):[];
    if(exactToken.length) return {results:exactToken.map(x=>x.e),queryKind:'name'};
    const wordMatches=tokenized.filter(x=>words.every(w=>x.tokens.some(t=>t.startsWith(w)))).map(x=>x.e);
    if(wordMatches.length) return {results:wordMatches,queryKind:'name'};
  }
  const substring=available.filter(e=>e.name.toLocaleLowerCase().includes(lower)||e.nameAr.includes(q)||e.category.toLocaleLowerCase().includes(lower));
  if(substring.length) return {results:substring,queryKind:'name'};

  const points=[...q];
  if(points.length>1) {
    const hits=points.map(ch=>UNICODE_INDEX.find(e=>e.char===ch)).filter((e):e is UnicodeEntry=>!!e&&inScope(e,scope));
    return {results:hits,queryKind:'sequence'};
  }
  return {results:[],queryKind:'grapheme'};
}

export function codePointsOf(text: string): { cp: number; hex: string; char: string; utf16Index: number }[] {
  const out: { cp: number; hex: string; char: string; utf16Index: number }[] = [];
  let idx = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    out.push({
      cp,
      hex: cp.toString(16).toUpperCase().padStart(4, '0'),
      char: ch,
      utf16Index: idx,
    });
    idx += ch.length;
  }
  return out;
}
