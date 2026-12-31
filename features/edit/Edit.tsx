import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  defaults,
  type Doc,
  type Editor,
  type Fx,
  type Run,
} from '../../shared/model';
import {
  clearElongationProvenance,
  getElongationLevel,
  resetArabicElongation,
  setArabicElongation,
} from '../../shared/elongation';
import { families, shape, type Family } from '../../shared/fonts';
import { Grid } from './Grid';
import { hasUncertainSignInline, isSignDoc, parseAmbiguousSignLine, type SignArrow } from '../../shared/sign';
import type { LessonContext } from '../lessons/data';
import './edit.css';

export type EditProps = Editor & {
  preview?: (d: Doc) => React.ReactNode;
  sources?: (group: 'arb' | 'inspect' | 'fonts') => React.ReactNode;
  focusKey?: string;
  activeLesson?: LessonContext;
};

const REQUIRED_ARABIC_FEATURES = [
  'ccmp',
  'locl',
  'isol',
  'init',
  'medi',
  'fina',
  'rlig',
  'mark',
  'mkmk',
  'calt',
];

const OPTIONAL_EN_FEATURES: { tag: string; en: string; ar: string }[] = [
  { tag: 'kern', en: 'Kerning (kern)', ar: 'تقنين الأزواج (kern)' },
  { tag: 'liga', en: 'Standard ligatures (liga)', ar: 'الوصلات القياسية (liga)' },
  { tag: 'dlig', en: 'Discretionary ligatures (dlig)', ar: 'الوصلات الاختيارية (dlig)' },
  { tag: 'smcp', en: 'Small caps (smcp)', ar: 'أحرف استهلالية صغيرة (smcp)' },
  { tag: 'zero', en: 'Slashed zero (zero)', ar: 'صفر مشطوب (zero)' },
  { tag: 'ss01', en: 'Stylistic set 1 (ss01)', ar: 'مجموعة أسلوبية ١ (ss01)' },
];

const OPTIONAL_AR_FEATURES: { tag: string; en: string; ar: string }[] = [
  { tag: 'liga', en: 'Standard ligatures (liga)', ar: 'الوصلات القياسية (liga)' },
  { tag: 'dlig', en: 'Discretionary ligatures (dlig)', ar: 'الوصلات الاختيارية (dlig)' },
  { tag: 'swsh', en: 'Swash (swsh)', ar: 'زخرفة طرفية (swsh)' },
  { tag: 'ss01', en: 'Stylistic set 1 (ss01)', ar: 'مجموعة أسلوبية ١ (ss01)' },
];

function extractPairs(text: string): string[] {
  const chars = Array.from(text);
  const seen = new Set<string>();
  const pairs: string[] = [];
  for (let i = 0; i < chars.length - 1; i++) {
    const a = chars[i];
    const b = chars[i + 1];
    if (/\s/.test(a) || /\s/.test(b)) continue;
    const key = `${a}${b}`;
    if (!seen.has(key)) {
      seen.add(key);
      pairs.push(key);
    }
    if (pairs.length >= 8) break;
  }
  return pairs;
}

const AXIS_LABELS: Record<string, { en: string; ar: string }> = {
  opsz: { en: 'Optical size (opsz)', ar: 'الحجم البصري (opsz)' },
  slnt: { en: 'Slant (slnt)', ar: 'الميل (slnt)' },
  GRAD: { en: 'Grade (GRAD)', ar: 'الدرجة (GRAD)' },
  XOPQ: { en: 'Thick stroke (XOPQ)', ar: 'سماكة الساق (XOPQ)' },
  XTRA: { en: 'Counter width (XTRA)', ar: 'اتساع الفراغ (XTRA)' },
  YOPQ: { en: 'Thin stroke (YOPQ)', ar: 'سماكة الشعرية (YOPQ)' },
  YTAS: { en: 'Ascender height (YTAS)', ar: 'ارتفاع الصاعد (YTAS)' },
  YTDE: { en: 'Descender depth (YTDE)', ar: 'عمق الهابط (YTDE)' },
  YTFI: { en: 'Figure height (YTFI)', ar: 'ارتفاع الأرقام (YTFI)' },
  YTLC: { en: 'Lowercase height (YTLC)', ar: 'ارتفاع الحروف الصغيرة (YTLC)' },
  YTUC: { en: 'Uppercase height (YTUC)', ar: 'ارتفاع الحروف الكبيرة (YTUC)' },
};

const FX_META: { id: Fx; num: string; en: string; ar: string }[] = [
  { id: 'straight', num: '01', en: 'Straight', ar: 'مستقيم' },
  { id: 'diagonal', num: '02', en: 'Diagonal', ar: 'مائل' },
  { id: 'vertical', num: '03', en: 'Vertical', ar: 'عمودي' },
  { id: 'arc', num: '04', en: 'Arc', ar: 'قوس' },
  { id: 'seal', num: '05', en: 'Circular seal', ar: 'ختم دائري' },
  { id: 'wave', num: '06', en: 'Wave', ar: 'موجة' },
  { id: 'ribbon', num: '07', en: 'Ribbon', ar: 'شريط حر' },
  { id: 'perspective', num: '08', en: 'Perspective', ar: 'منظور' },
  { id: 'cylinder', num: '09', en: 'Cylinder', ar: 'أسطوانة' },
  { id: 'extrusion', num: '10', en: 'Extrusion', ar: 'تجسيم' },
  { id: 'overlap', num: '11', en: 'Overlap', ar: 'تراكب' },
  { id: 'motion', num: '12', en: 'Motion', ar: 'حركة' },
];

const COPY = {
  en: {
    scriptTarget: 'Active script',
    enLabel: 'English',
    arLabel: 'العربية',
    text: 'Specimen text',
    textEn: 'English text',
    textAr: 'Arabic text',
    inline: 'Separate bidi test',
    inlineSample: 'Reset gate line',
    inlinePreview: 'Separate bidi test preview',
    signCode: 'Destination code', signArrow: 'Physical arrow', signParse: 'Recover fields from a sign line',
    figures: 'Figures', proportional: 'Proportional', tabular: 'Tabular', defaultFigures: 'Default', figureStyle: 'Figure style', figureWidth: 'Figure width', marks: 'Arabic marks',
    layout: 'Bilingual order & layout',
    layouts: {
      en: 'English first',
      ar: 'Arabic first',
      stack: 'Stacked',
      side: 'Side by side',
    },
    coverage: 'Language visibility',
    covers: {
      none: 'Both languages',
      en: 'Cover English',
      ar: 'Cover العربية',
    },
    signToggle: 'Destination code & arrow',
    signUncertainNote: 'Saved inline line looks like a sign but needs review before replacing fields.',
    signLoadRecovery: 'Review inline line',
    font: 'Font family',
    size: 'Size',
    weight: 'Weight',
    width: 'Width',
    leading: 'Line height',
    baseline: 'Baseline',
    tracking: 'Tracking',
    align: 'Alignment',
    aligns: { start: 'Start', center: 'Center', end: 'End' },
    colors: 'Ink & paper',
    ink: 'Ink',
    paper: 'Paper',
    pairs: 'Pair kerning',
    waveAnchorNote: 'W and E anchored — nudge A or V to compare WA / AV / VE.',
    nudgeA: 'Nudge A',
    nudgeV: 'Nudge V',
    elongation: 'Authored elongation',
    elongationNote: 'Inserts kashida only at valid Arabic joins while preserving the original text.',
    restoreOriginal: 'Restore original',
    axes: 'Variable axes',
    noAxes: 'This family exposes no extra variable axes beyond weight/width.',
    features: 'OpenType features',
    loadingFeatures: 'Reading font tables…',
    noOptionalFeatures: 'No optional OpenType toggles detected in this font.',
    requiredFeature: 'Required',
    reset: 'Reset',
    treatments: 'Twelve type treatments',
    treatmentControls: 'Treatment parameters',
    straightNote: 'Reference baseline and alignment. Adjust metrics in Edit.',
    angle: 'Angle',
    lineGap: 'Line gap',
    verticalMode: 'Orientation',
    verticalStacked: 'Stacked words',
    verticalRotated: 'Rotated line',
    radius: 'Radius',
    linkRadii: 'Link top & bottom radii',
    topRadius: 'Top arc radius',
    bottomRadius: 'Bottom arc radius',
    startAngle: 'Start angle',
    bend: 'Bend direction / curve',
    amplitude: 'Amplitude',
    wavelength: 'Wavelength',
    phase: 'Phase',
    perspective: 'Vanishing depth',
    cylinderRadius: 'Cylinder radius',
    cylinderRotation: 'Rotation',
    depth: 'Extrusion depth',
    depthAngle: 'Extrusion angle',
    light: 'Light angle',
    offsetX: 'Offset X',
    offsetY: 'Offset Y',
    opacity: 'Layer opacity',
    duration: 'Duration',
    hold: 'End hold',
    play: 'Play',
    pause: 'Pause',
    loop: 'Loop',
    scrub: 'Scrub',
    resetClock: 'Reset t=0',
    reducedMotionNote: 'Reduced motion active in system preferences — static proof shown.',
  },
  ar: {
    scriptTarget: 'الخط النشط',
    enLabel: 'English',
    arLabel: 'العربية',
    text: 'نص العيّنة',
    textEn: 'النص الإنجليزي',
    textAr: 'النص العربي',
    inline: 'اختبار اتجاه منفصل',
    inlineSample: 'استعادة سطر البوابة',
    inlinePreview: 'معاينة اختبار الاتجاه المنفصل',
    signCode: 'رمز الوجهة', signArrow: 'اتجاه السهم الفعلي', signParse: 'استعادة الحقول من سطر لافتة',
    figures: 'الأرقام', proportional: 'متناسبة', tabular: 'جدولية', defaultFigures: 'افتراضي', figureStyle: 'نمط الأرقام', figureWidth: 'عرض الأرقام', marks: 'حركات عربية',
    layout: 'ترتيب وتخطيط اللغتين',
    layouts: {
      en: 'الإنجليزية أولاً',
      ar: 'العربية أولاً',
      stack: 'متراكم',
      side: 'جنباً إلى جنب',
    },
    coverage: 'إظهار اللغتين',
    covers: {
      none: 'اللغتان معاً',
      en: 'تغطية الإنجليزية',
      ar: 'تغطية العربية',
    },
    signToggle: 'رمز الوجهة والسهم',
    signUncertainNote: 'يبدو سطر الاختبار محفوظاً كسطر لافتة غير مؤكد؛ راجعيه قبل الاستبدال.',
    signLoadRecovery: 'مراجعة السطر للاستعادة',
    font: 'الخط',
    size: 'الحجم',
    weight: 'الوزن',
    width: 'العرض',
    leading: 'تباعد السطور',
    baseline: 'خط الأساس',
    tracking: 'التباعد العام',
    align: 'المحاذاة',
    aligns: { start: 'البداية', center: 'الوسط', end: 'النهاية' },
    colors: 'الحبر والورق',
    ink: 'الحبر',
    paper: 'الورق',
    pairs: 'ضبط الأزواج',
    waveAnchorNote: 'الحرفان W و E مثبّتان — حرّكي A أو V للمقارنة.',
    nudgeA: 'إزاحة A',
    nudgeV: 'إزاحة V',
    elongation: 'التطويل المدروس (الكشيدة)',
    elongationNote: 'يُضاف التطويل عند الوصلات الصحيحة فقط مع حفظ النص الأصلي، ودون تباعد منتظم.',
    restoreOriginal: 'استعادة النص الأصلي',
    axes: 'المحاور المتغيرة',
    noAxes: 'هذا الخط لا يحتوي على محاور متغيرة إضافية.',
    features: 'ميزات أوبن تايب',
    loadingFeatures: 'جارٍ قراءة جداول الخط…',
    noOptionalFeatures: 'لا توجد ميزات اختيارية متاحة في هذا الخط.',
    requiredFeature: 'إلزامي',
    reset: 'إعادة ضبط',
    treatments: 'اثنتا عشرة معالجة للحروف',
    treatmentControls: 'ضوابط المعالجة',
    straightNote: 'الخط المرجعي المستقيم. عدّلي القياسات من لوحة التحرير.',
    angle: 'الزاوية',
    lineGap: 'فجوة السطر',
    verticalMode: 'الاتجاه العمودي',
    verticalStacked: 'كلمات متراصة',
    verticalRotated: 'سطر مدوّر',
    radius: 'نصف القطر',
    linkRadii: 'ربط القوسين العلوي والسفلي',
    topRadius: 'نصف قطر القوس العلوي',
    bottomRadius: 'نصف قطر القوس السفلي',
    startAngle: 'زاوية البداية',
    bend: 'اتجاه الانحناء',
    amplitude: 'السعة',
    wavelength: 'طول الموجة',
    phase: 'الطور',
    perspective: 'عمق التلاشي',
    cylinderRadius: 'نصف قطر الأسطوانة',
    cylinderRotation: 'الدوران',
    depth: 'عمق التجسيم',
    depthAngle: 'زاوية التجسيم',
    light: 'زاوية الإضاءة',
    offsetX: 'الإزاحة الأفقية',
    offsetY: 'الإزاحة العمودية',
    opacity: 'شفافية الطبقة',
    duration: 'المدة',
    hold: 'التثبيت',
    play: 'تشغيل',
    pause: 'إيقاف مؤقت',
    loop: 'تكرار',
    scrub: 'تصفّح الزمن',
    resetClock: 'إعادة إلى البداية',
    reducedMotionNote: 'تفضيل تقليل الحركة مفعّل — تُعرض نسخة ثابتة.',
  },
} as const;

interface NumControlProps {
  id?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue: number;
  unit?: string;
  resetLabel: string;
  focusTarget?: boolean;
  onChange: (value: number) => void;
  onReset: () => void;
}

function NumControl({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  defaultValue,
  unit,
  resetLabel,
  focusTarget,
  onChange,
  onReset,
}: NumControlProps) {
  const safeVal = Number.isFinite(value) ? value : defaultValue;
  return (
    <div className="field ctl-block" id={id}>
      <div className="ctl-head">
        <label className="ctl-label" htmlFor={id ? `${id}-num` : undefined}>
          {label}
        </label>
        <button
          type="button"
          className="ctl-reset"
          aria-label={`${resetLabel} ${label}`}
          onClick={onReset}
        >
          {resetLabel}
        </button>
      </div>
      <div className="ctl-pair">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={safeVal}
          aria-label={label}
          data-focus-target={focusTarget ? 'true' : undefined}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <div className="ctl-num-wrap">
          <input
            id={id ? `${id}-num` : undefined}
            type="number"
            min={min}
            max={max}
            step={step}
            value={safeVal}
            aria-label={label}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (Number.isFinite(next)) onChange(next);
            }}
          />
          {unit ? <span className="ctl-unit">{unit}</span> : null}
        </div>
      </div>
    </div>
  );
}

function defaultFontFor(mode: Doc['mode'], script: 'en' | 'ar'): string {
  if (script === 'ar') return 'IBM Plex Sans Arabic';
  return mode === 'mix' ? 'IBM Plex Sans' : 'Bodoni Moda';
}

function defaultSizeFor(mode: Doc['mode'], script: 'en' | 'ar'): number {
  if (mode === 'mix') return script === 'ar' ? 54 : 56;
  return script === 'ar' ? 62 : 76;
}

export function Edit({ d, set, script, activeLesson }: EditProps) {
  const uiLang: 'en' | 'ar' = d.mode === 'ar' ? 'ar' : 'en';
  const t = COPY[uiLang];
  const isRtl = uiLang === 'ar';

  const activeScript: 'en' | 'ar' = d.mode === 'mix' ? script : d.mode;
  const run = d[activeScript];

  const [supportedTags, setSupportedTags] = useState<string[] | null>(null);
  const elongationLevel = getElongationLevel(d.ar.text, d.p);

  const enTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const arTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const selectionRef = useRef<{ en: { start: number; end: number }; ar: { start: number; end: number } }>({
    en: { start: 0, end: 0 },
    ar: { start: 0, end: 0 },
  });

  const patchRun = (target: 'en' | 'ar', patch: Partial<Run>) => {
    set({ [target]: { ...d[target], ...patch } });
  };

  const patchArabicText = (nextText: string) => {
    set({
      ar: { ...d.ar, text: nextText },
      p: clearElongationProvenance(d.p),
    });
  };

  const syncSelection = (target: 'en' | 'ar', el: HTMLTextAreaElement) => {
    selectionRef.current[target] = {
      start: el.selectionStart ?? el.value.length,
      end: el.selectionEnd ?? el.value.length,
    };
  };

  const insertSnippet = (target: 'en' | 'ar', snippet: string) => {
    const current = d[target].text;
    const { start, end } = selectionRef.current[target];
    const safeStart = Math.max(0, Math.min(start, current.length));
    const safeEnd = Math.max(safeStart, Math.min(end, current.length));
    const nextText = current.slice(0, safeStart) + snippet + current.slice(safeEnd);
    const nextCaret = safeStart + snippet.length;
    selectionRef.current[target] = { start: nextCaret, end: nextCaret };
    if (target === 'ar') {
      patchArabicText(nextText);
    } else {
      patchRun(target, { text: nextText });
    }
    requestAnimationFrame(() => {
      const el = target === 'en' ? enTextareaRef.current : arTextareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const scriptFamilies = useMemo(
    () => families.filter((f) => f.script === activeScript),
    [activeScript, families.length],
  );

  const activeFamily: Family | undefined = useMemo(
    () => families.find((f) => f.name === run.font) ?? scriptFamilies[0],
    [run.font, scriptFamilies],
  );

  useEffect(() => {
    let cancelled = false;
    setSupportedTags(null);
    shape(run, activeScript)
      .then((res) => {
        if (!cancelled) setSupportedTags(res.tags);
      })
      .catch(() => {
        if (!cancelled) setSupportedTags([]);
      });
    return () => {
      cancelled = true;
    };
  }, [run.font, run.weight, activeScript]);

  const weightRange = activeFamily?.axes?.wght ?? [100, 400, 900];
  const extraAxes = useMemo(() => {
    if (!activeFamily) return [];
    return Object.entries(activeFamily.axes).filter(
      ([tag]) => tag !== 'wght' && tag !== 'wdth',
    );
  }, [activeFamily]);

  const pairs = useMemo(
    () => (activeScript === 'en' ? extractPairs(run.text) : []),
    [activeScript, run.text],
  );
  const hasWave = activeScript === 'en' && run.text.toUpperCase().includes('WAVE');

  const optionalFeatureList = activeScript === 'ar' ? OPTIONAL_AR_FEATURES : OPTIONAL_EN_FEATURES;
  const visibleOptionalFeatures = useMemo(() => {
    if (!supportedTags) return [];
    const tagSet = new Set(supportedTags);
    return optionalFeatureList.filter((f) => tagSet.has(f.tag));
  }, [supportedTags, optionalFeatureList]);

  const [parseLine, setParseLine] = useState('');
  const [parseMessage, setParseMessage] = useState('');
  const signArrow: SignArrow = d.sign?.arrow ?? 'right';
  const signActive = isSignDoc(d);
  const uncertainInlineSign = hasUncertainSignInline(d);
  const setSign = (patch: Partial<NonNullable<Doc['sign']>>) =>
    set({
      sign: {
        active: patch.active ?? signActive,
        code: d.sign?.code ?? '',
        arrow: d.sign?.arrow ?? 'right',
        ...patch,
      },
    });
  const marks = [
    { char: 'َ', en: 'fatha', ar: 'فَتْحَة', spokenAr: 'فتحة' }, { char: 'ً', en: 'tanwin fatha', ar: 'تنوين فتح', spokenAr: 'تنوين فتح' },
    { char: 'ُ', en: 'damma', ar: 'ضَمَّة', spokenAr: 'ضمة' }, { char: 'ٌ', en: 'tanwin damma', ar: 'تنوين ضم', spokenAr: 'تنوين ضم' },
    { char: 'ِ', en: 'kasra', ar: 'كَسْرَة', spokenAr: 'كسرة' }, { char: 'ٍ', en: 'tanwin kasra', ar: 'تنوين كسر', spokenAr: 'تنوين كسر' },
    { char: 'ْ', en: 'sukun', ar: 'سُكُون', spokenAr: 'سكون' }, { char: 'ّ', en: 'shadda', ar: 'شَدَّة', spokenAr: 'شدة' },
  ];
  const applyFigure = (group: 'width' | 'style', value: string) => {
    const next = { ...run.features };
    const tags = group === 'width' ? ['pnum', 'tnum'] : ['onum', 'lnum'];
    tags.forEach((tag) => delete next[tag]);
    if (value !== 'default') next[value] = 1;
    patchRun(activeScript, { features: next });
  };
  const figureValue = (tags: string[]) => tags.find((tag) => (run.features[tag] ?? 0) > 0) ?? 'default';

  const nudgeWaveLetter = (letter: 'A' | 'V', delta: number) => {
    const nextPairs = { ...d.en.pairs };
    if (letter === 'A') {
      nextPairs.WA = (nextPairs.WA ?? 0) + delta;
      nextPairs.AV = (nextPairs.AV ?? 0) - delta;
    } else {
      nextPairs.AV = (nextPairs.AV ?? 0) + delta;
      nextPairs.VE = (nextPairs.VE ?? 0) - delta;
    }
    patchRun('en', { pairs: nextPairs });
  };

  return (
    <div className="edit-panel" lang={uiLang} dir={isRtl ? 'rtl' : 'ltr'} data-relevant-controls={activeLesson?.relevantControls.join(' ')}>
      {/* Text Inputs */}
      {d.mode === 'mix' ? (
        <>
          <div className="field ctl-block">
            <div className="ctl-head">
              <label className="ctl-label" htmlFor="ctl-text-en">
                {t.textEn}
              </label>
              <button
                type="button"
                className="ctl-reset"
                aria-label={`${t.reset} ${t.textEn}`}
                onClick={() => patchRun('en', { text: 'WAVE' })}
              >
                {t.reset}
              </button>
            </div>
            <textarea
              ref={enTextareaRef}
              id="ctl-text-en"
              data-focus-target="true"
              rows={2}
              lang="en"
              dir="ltr"
              value={d.en.text}
              onChange={(e) => {
                syncSelection('en', e.currentTarget);
                patchRun('en', { text: e.target.value });
              }}
              onSelect={(e) => syncSelection('en', e.currentTarget)}
              onKeyUp={(e) => syncSelection('en', e.currentTarget)}
              onClick={(e) => syncSelection('en', e.currentTarget)}
              onBlur={(e) => syncSelection('en', e.currentTarget)}
            />
            <div className="ctl-chips">
              {['–', '—', '-', '×', '→'].map((ch) => (
                <button
                  key={ch}
                  type="button"
                  className="ctl-chip"
                  onClick={() => insertSnippet('en', ch)}
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>

          <div className="field ctl-block">
            <div className="ctl-head">
              <label className="ctl-label" htmlFor="ctl-text-ar">
                {t.textAr}
              </label>
              <button
                type="button"
                className="ctl-reset"
                aria-label={`${t.reset} ${t.textAr}`}
                onClick={() => patchArabicText('مَوْجَة')}
              >
                {t.reset}
              </button>
            </div>
            <textarea
              ref={arTextareaRef}
              id="ctl-text-ar"
              data-focus-target="true"
              rows={2}
              lang="ar"
              dir="rtl"
              value={d.ar.text}
              onChange={(e) => {
                syncSelection('ar', e.currentTarget);
                patchArabicText(e.target.value);
              }}
              onSelect={(e) => syncSelection('ar', e.currentTarget)}
              onKeyUp={(e) => syncSelection('ar', e.currentTarget)}
              onClick={(e) => syncSelection('ar', e.currentTarget)}
              onBlur={(e) => syncSelection('ar', e.currentTarget)}
            />
            <div className="ctl-chips" dir="rtl">
              {['،', '؟', 'ـ'].map((ch) => (
                <button
                  key={ch}
                  type="button"
                  className="ctl-chip"
                  onClick={() => insertSnippet('ar', ch)}
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>

          <div className="field ctl-block marks-tray" aria-label={t.marks}>
            <span className="ctl-label">{t.marks}</span>
            <div className="marks-tray__keys" dir="rtl">
              {marks.map((mark) => <button key={mark.char} type="button" className={`mark-key ${d.ar.text.includes(mark.char) ? 'is-selected' : ''}`} aria-pressed={d.ar.text.includes(mark.char)} aria-label={uiLang === 'ar' ? mark.spokenAr : mark.en} onClick={() => insertSnippet('ar', mark.char)}><span className="mark-key__preview">◌{mark.char}</span><small>{uiLang === 'ar' ? mark.ar : mark.en}</small></button>)}
            </div>
          </div>

          <details className="ctl-section" open={activeLesson?.relevantControls.some((c) => ['sign', 'layout', 'inline'].includes(c)) || uncertainInlineSign || undefined}>
            <summary>{uiLang === 'ar' ? 'اللافتة والتخطيط' : 'Sign & Layout'}</summary>
          <section className="sign-controls" aria-label={uiLang === 'ar' ? 'حقول اللافتة' : 'Sign fields'}>
            <label className="ctl-check">
              <input
                type="checkbox"
                checked={signActive}
                onChange={(e) => setSign({ active: e.target.checked })}
              />
              <span>{t.signToggle}</span>
            </label>
            {signActive ? (
              <>
                <label className="ctl-label" htmlFor="ctl-sign-code">{t.signCode}</label>
                <input
                  id="ctl-sign-code"
                  dir="ltr"
                  value={d.sign?.code ?? ''}
                  onChange={(e) => setSign({ active: true, code: e.target.value })}
                />
                <span className="ctl-label">{t.signArrow}</span>
                <div className="ctl-seg" id="ctl-sign-arrow">
                  {([{ id: 'right' as const, label: '→' }, { id: 'left' as const, label: '←' }, { id: 'none' as const, label: '—' }]).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      aria-label={`${t.signArrow}: ${a.label}`}
                      aria-pressed={signArrow === a.id}
                      className={signArrow === a.id ? 'is-active' : ''}
                      onClick={() => setSign({ active: true, arrow: a.id })}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
            {uncertainInlineSign ? (
              <div className="ctl-block" role="status">
                <p className="ctl-note">{t.signUncertainNote}</p>
                <button
                  type="button"
                  className="ctl-btn"
                  onClick={() => {
                    setParseLine(d.inline);
                    setParseMessage(parseAmbiguousSignLine(d.inline).note);
                  }}
                >
                  {t.signLoadRecovery}
                </button>
              </div>
            ) : null}
            <label className="ctl-label" htmlFor="ctl-sign-parse">{t.signParse}</label>
            <textarea id="ctl-sign-parse" rows={2} value={parseLine} onChange={(e) => setParseLine(e.target.value)} placeholder="Gate · بوابة · C-27 ←" />
            <button
              type="button"
              className="ctl-btn"
              onClick={() => {
                const parsed = parseAmbiguousSignLine(parseLine);
                const nextPatch: Partial<Doc> = {};
                if (parsed.en !== undefined) nextPatch.en = { ...d.en, text: parsed.en };
                if (parsed.ar !== undefined) {
                  nextPatch.ar = { ...d.ar, text: parsed.ar };
                  nextPatch.p = clearElongationProvenance(d.p);
                }
                if (parsed.code !== undefined || (parsed.arrow !== undefined && parsed.arrow !== 'none')) {
                  nextPatch.sign = {
                    active: true,
                    code: parsed.code ?? d.sign?.code ?? '',
                    arrow: parsed.arrow ?? d.sign?.arrow ?? 'none',
                  };
                }
                if (parseLine.trim() && parseLine.trim() === d.inline.trim() && (parsed.en || parsed.ar || parsed.code || (parsed.arrow && parsed.arrow !== 'none'))) {
                  nextPatch.inline = '';
                }
                if (Object.keys(nextPatch).length > 0) set(nextPatch);
                setParseMessage(parsed.note);
              }}
            >
              {uiLang === 'ar' ? 'استعادة الحقول' : 'Apply parsed fields'}
            </button>
            {parseMessage ? <p className="ctl-note" role="status">{parseMessage}</p> : null}
          </section>

          <div className="field ctl-block" id="ctl-inline">
            <div className="ctl-head">
              <label className="ctl-label" htmlFor="ctl-inline-input">
                {t.inline}
              </label>
              <button
                type="button"
                className="ctl-reset"
                aria-label={t.inlineSample}
                onClick={() =>
                  set({ inline: 'Where is gate (B-12)? أين البوابة (B-12)؟' })
                }
              >
                {t.inlineSample}
              </button>
            </div>
            <textarea
              id="ctl-inline-input"
              data-focus-target="true"
              rows={2}
              dir="auto"
              value={d.inline}
              onChange={(e) => set({ inline: e.target.value })}
            />
            <div className="ctl-chips">
              <button
                type="button"
                className="ctl-chip"
                onClick={() => set({ inline: `${d.inline} \u2066B-12\u2069`.trim() })}
              >
                + B-12
              </button>
              <button
                type="button"
                className="ctl-chip"
                onClick={() => set({ inline: `${d.inline} →`.trim() })}
              >
                + →
              </button>
            </div>
            <div className="inline-bidi-preview" aria-label={t.inlinePreview}>
              <span className="inline-bidi-preview__label">{t.inlinePreview}:</span>
              <bdi dir="auto">{d.inline}</bdi>
            </div>
          </div>

          <div className="field ctl-block" id="ctl-layout">
            <div className="ctl-head">
              <span className="ctl-label">{t.layout}</span>
              <button
                type="button"
                className="ctl-reset"
                onClick={() => set({ layout: 'stack' })}
              >
                {t.reset}
              </button>
            </div>
            <div className="ctl-seg ctl-seg--grid">
              {(['en', 'ar', 'stack', 'side'] as const).map((lay) => (
                <button
                  key={lay}
                  type="button"
                  aria-pressed={d.layout === lay}
                  data-focus-target={d.layout === lay ? 'true' : undefined}
                  className={d.layout === lay ? 'is-active' : ''}
                  onClick={() => set({ layout: lay })}
                >
                  {t.layouts[lay]}
                </button>
              ))}
            </div>
          </div>

          <div className="field ctl-block" id="ctl-cover">
            <div className="ctl-head">
              <span className="ctl-label">{t.coverage}</span>
              <button
                type="button"
                className="ctl-reset"
                onClick={() => set({ cover: 'none' })}
              >
                {t.reset}
              </button>
            </div>
            <div className="ctl-seg">
              {(['none', 'en', 'ar'] as const).map((cov) => {
                const active = (d.cover ?? 'none') === cov;
                return (
                  <button
                    key={cov}
                    type="button"
                    aria-pressed={active}
                    className={active ? 'is-active' : ''}
                    onClick={() => set({ cover: cov })}
                  >
                    {t.covers[cov]}
                  </button>
                );
              })}
            </div>
          </div>
          </details>
        </>
      ) : (
        <div className="field ctl-block">
          <div className="ctl-head">
            <label className="ctl-label" htmlFor="ctl-text">
              {t.text}
            </label>
            <button
              type="button"
              className="ctl-reset"
              aria-label={`${t.reset} ${t.text}`}
              onClick={() =>
                activeScript === 'ar'
                  ? patchArabicText('مَوْجَة')
                  : patchRun('en', { text: 'WAVE' })
              }
            >
              {t.reset}
            </button>
          </div>
          <textarea
            ref={activeScript === 'en' ? enTextareaRef : arTextareaRef}
            id="ctl-text"
            data-focus-target="true"
            rows={3}
            lang={activeScript}
            dir={activeScript === 'ar' ? 'rtl' : 'ltr'}
            value={run.text}
            onChange={(e) => {
              syncSelection(activeScript, e.currentTarget);
              if (activeScript === 'ar') {
                patchArabicText(e.target.value);
              } else {
                patchRun('en', { text: e.target.value });
              }
            }}
            onSelect={(e) => syncSelection(activeScript, e.currentTarget)}
            onKeyUp={(e) => syncSelection(activeScript, e.currentTarget)}
            onClick={(e) => syncSelection(activeScript, e.currentTarget)}
            onBlur={(e) => syncSelection(activeScript, e.currentTarget)}
          />
          <div className="ctl-chips" dir={activeScript === 'ar' ? 'rtl' : 'ltr'}>
            {(activeScript === 'ar'
              ? ['،', '؟', 'ـ', 'َ', 'ِ', 'ُ', 'ْ', 'ّ']
              : ['–', '—', '-', '×', '′', '″', '→']
            ).map((ch) => (
              <button
                key={ch}
                type="button"
                className="ctl-chip"
                onClick={() => insertSnippet(activeScript, ch)}
              >
                {ch}
              </button>
            ))}
          </div>
        </div>
      )}

      <details className="ctl-section" id="ctl-figures" open={activeLesson?.relevantControls.includes('figures') || undefined}>
      <summary>{uiLang === 'ar' ? 'الأرقام والميزات' : 'Figures & Features'}</summary>
      <section className="field ctl-block" aria-label={t.figures}>
        <span className="ctl-label">{t.figureWidth}</span>
        <div className="ctl-seg">{[{v:'default',label:t.defaultFigures},{v:'pnum',label:t.proportional},{v:'tnum',label:t.tabular}].map((x) => <button key={x.v} type="button" aria-pressed={figureValue(['pnum','tnum']) === x.v} className={figureValue(['pnum','tnum']) === x.v ? 'is-active' : ''} onClick={() => applyFigure('width', x.v)}>{x.label}</button>)}</div>
        <span className="ctl-label">{t.figureStyle}</span>
        <div className="ctl-seg">{[{v:'default',label:t.defaultFigures},{v:'onum',label:'onum'},{v:'lnum',label:'lnum'}].map((x) => <button key={x.v} type="button" aria-pressed={figureValue(['onum','lnum']) === x.v} className={figureValue(['onum','lnum']) === x.v ? 'is-active' : ''} onClick={() => applyFigure('style', x.v)}>{x.label}</button>)}</div>
        <p className="ctl-note">{activeFamily?.name ?? run.font} · {activeScript === 'ar' ? 'Arabic' : 'Latin'}</p>
      </section>

      </details>

      <details className="ctl-section" open={activeLesson?.relevantControls.some((c) => ['font', 'size', 'leading', 'tracking', 'pairs', 'axes', 'features'].includes(c)) || undefined}>
      <summary>{uiLang === 'ar' ? 'الخط والمقاييس والميزات' : 'Font & Metrics'}</summary>
      {/* Font Family */}
      <div className="field ctl-block" id="ctl-font">
        <div className="ctl-head">
          <label className="ctl-label" htmlFor="ctl-font-select">
            {t.font}
          </label>
          <button
            type="button"
            className="ctl-reset"
            onClick={() =>
              patchRun(activeScript, { font: defaultFontFor(d.mode, activeScript) })
            }
          >
            {t.reset}
          </button>
        </div>
        <select
          id="ctl-font-select"
          data-focus-target="true"
          value={run.font}
          onChange={(e) => patchRun(activeScript, { font: e.target.value })}
        >
          {!scriptFamilies.some((f) => f.name === run.font) && run.font ? (
            <option value={run.font}>{run.font}</option>
          ) : null}
          {scriptFamilies.map((f) => (
            <option key={f.name} value={f.name}>
              {f.name}
            </option>
          ))}
        </select>
        {activeFamily ? (
          <div className="ctl-note">
            {activeFamily.designer} · {activeFamily.license}
          </div>
        ) : null}
      </div>

      {/* Independent Metrics */}
      <NumControl
        id="ctl-size"
        label={t.size}
        value={run.size}
        min={12}
        max={180}
        step={1}
        unit="px"
        defaultValue={defaultSizeFor(d.mode, activeScript)}
        resetLabel={t.reset}
        focusTarget
        onChange={(size) => patchRun(activeScript, { size })}
        onReset={() =>
          patchRun(activeScript, { size: defaultSizeFor(d.mode, activeScript) })
        }
      />

      <NumControl
        id="ctl-weight"
        label={t.weight}
        value={run.weight}
        min={weightRange[0]}
        max={weightRange[2]}
        step={activeFamily?.axes?.wght ? 10 : 100}
        defaultValue={500}
        resetLabel={t.reset}
        onChange={(weight) => patchRun(activeScript, { weight })}
        onReset={() => patchRun(activeScript, { weight: 500 })}
      />

      <NumControl
        id="ctl-width"
        label={t.width}
        value={run.width}
        min={50}
        max={150}
        step={1}
        unit="%"
        defaultValue={100}
        resetLabel={t.reset}
        onChange={(width) => patchRun(activeScript, { width })}
        onReset={() => patchRun(activeScript, { width: 100 })}
      />

      <NumControl
        id="ctl-leading"
        label={t.leading}
        value={run.leading}
        min={0.8}
        max={2.5}
        step={0.05}
        defaultValue={1.25}
        resetLabel={t.reset}
        focusTarget
        onChange={(leading) => patchRun(activeScript, { leading })}
        onReset={() => patchRun(activeScript, { leading: 1.25 })}
      />

      <NumControl
        id="ctl-baseline"
        label={t.baseline}
        value={run.baseline}
        min={-60}
        max={60}
        step={1}
        unit="px"
        defaultValue={0}
        resetLabel={t.reset}
        onChange={(baseline) => patchRun(activeScript, { baseline })}
        onReset={() => patchRun(activeScript, { baseline: 0 })}
      />

      {/* Tracking is English-only — never shown for Arabic */}
      {activeScript === 'en' ? (
        <NumControl
          id="ctl-tracking"
          label={t.tracking}
          value={run.tracking}
          min={-20}
          max={60}
          step={0.5}
          unit="px"
          defaultValue={0}
          resetLabel={t.reset}
          onChange={(tracking) => patchRun('en', { tracking })}
          onReset={() => patchRun('en', { tracking: 0 })}
        />
      ) : null}

      {/* Alignment */}
      <div className="field ctl-block" id="ctl-align">
        <div className="ctl-head">
          <span className="ctl-label">{t.align}</span>
          <button
            type="button"
            className="ctl-reset"
            aria-label={`${t.reset} ${t.align}`}
            onClick={() => set({ align: 'center' })}
          >
            {t.reset}
          </button>
        </div>
        <div className="ctl-seg">
          {(['start', 'center', 'end'] as const).map((al) => (
            <button
              key={al}
              type="button"
              aria-pressed={d.align === al}
              className={d.align === al ? 'is-active' : ''}
              onClick={() => set({ align: al })}
            >
              {t.aligns[al]}
            </button>
          ))}
        </div>
      </div>

      {/* Colors */}
      <div className="field ctl-block" id="ctl-color">
        <div className="ctl-head">
          <span className="ctl-label">{t.colors}</span>
          <button
            type="button"
            className="ctl-reset"
            aria-label={`${t.reset} ${t.colors}`}
            onClick={() => set({ ink: '#101331', paper: '#FAF9F4' })}
          >
            {t.reset}
          </button>
        </div>
        <div className="ctl-colors">
          <label className="ctl-swatch-field">
            <span>{t.ink}</span>
            <input
              type="color"
              value={d.ink}
              onChange={(e) => set({ ink: e.target.value })}
            />
            <code>{d.ink}</code>
          </label>
          <label className="ctl-swatch-field">
            <span>{t.paper}</span>
            <input
              type="color"
              value={d.paper}
              onChange={(e) => set({ paper: e.target.value })}
            />
            <code>{d.paper}</code>
          </label>
        </div>
        <div className="ctl-chips">
          {[
            { ink: '#101331', paper: '#FAF9F4', label: 'Ink / Ivory' },
            { ink: '#101331', paper: '#E2E7FF', label: 'Ink / Wash' },
            { ink: '#FAF9F4', paper: '#101331', label: 'Ivory / Ink' },
            { ink: '#283DD5', paper: '#FAF9F4', label: 'Cobalt / Ivory' },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="ctl-chip"
              onClick={() => set({ ink: preset.ink, paper: preset.paper })}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Pair Kerning (English only) */}
      {activeScript === 'en' ? (
        <div className="field ctl-block" id="ctl-pairs">
          <div className="ctl-head">
            <span className="ctl-label">{t.pairs}</span>
            <button
              type="button"
              className="ctl-reset"
              aria-label={`${t.reset} ${t.pairs}`}
              data-focus-target={pairs.length === 0 ? 'true' : undefined}
              onClick={() => patchRun('en', { pairs: {} })}
            >
              {t.reset}
            </button>
          </div>
          {hasWave ? (
            <div className="ctl-wave-nudge">
              <p className="ctl-note">{t.waveAnchorNote}</p>
              <div className="ctl-chips">
                <button type="button" className="ctl-chip" onClick={() => nudgeWaveLetter('A', -1)}>
                  {t.nudgeA} -1
                </button>
                <button type="button" className="ctl-chip" onClick={() => nudgeWaveLetter('A', 1)}>
                  {t.nudgeA} +1
                </button>
                <button type="button" className="ctl-chip" onClick={() => nudgeWaveLetter('V', -1)}>
                  {t.nudgeV} -1
                </button>
                <button type="button" className="ctl-chip" onClick={() => nudgeWaveLetter('V', 1)}>
                  {t.nudgeV} +1
                </button>
              </div>
            </div>
          ) : null}
          {pairs.map((pairKey, idx) => (
            <NumControl
              key={pairKey}
              label={pairKey}
              value={d.en.pairs[pairKey] ?? 0}
              min={-40}
              max={40}
              step={0.5}
              unit="px"
              defaultValue={0}
              resetLabel={t.reset}
              focusTarget={idx === 0}
              onChange={(val) =>
                patchRun('en', { pairs: { ...d.en.pairs, [pairKey]: val } })
              }
              onReset={() => {
                const nextPairs = { ...d.en.pairs };
                delete nextPairs[pairKey];
                patchRun('en', { pairs: nextPairs });
              }}
            />
          ))}
        </div>
      ) : null}

      {/* Authored Arabic Elongation (Arabic only) */}
      {activeScript === 'ar' ? (
        <div className="field ctl-block" id="ctl-elongation">
          <div className="ctl-head">
            <span className="ctl-label">{t.elongation}</span>
            <button
              type="button"
              className="ctl-reset"
              onClick={() => {
                const next = resetArabicElongation(d.ar.text, d.p);
                set({ ar: { ...d.ar, text: next.text }, p: next.p });
              }}
            >
              {t.restoreOriginal}
            </button>
          </div>
          <p className="ctl-note">{t.elongationNote}</p>
          <NumControl
            label={t.elongation}
            value={elongationLevel}
            min={0}
            max={3}
            step={1}
            defaultValue={0}
            resetLabel={t.reset}
            focusTarget
            onChange={(level) => {
              const next = setArabicElongation(d.ar.text, d.p, level);
              set({ ar: { ...d.ar, text: next.text }, p: next.p });
            }}
            onReset={() => {
              const next = resetArabicElongation(d.ar.text, d.p);
              set({ ar: { ...d.ar, text: next.text }, p: next.p });
            }}
          />
        </div>
      ) : null}

      {/* Variable Axes */}
      <div className="field ctl-block" id="ctl-axes">
        <div className="ctl-head">
          <span className="ctl-label">{t.axes}</span>
          <button
            type="button"
            className="ctl-reset"
            onClick={() => patchRun(activeScript, { axes: {} })}
          >
            {t.reset}
          </button>
        </div>
        {extraAxes.length === 0 ? (
          <p className="ctl-note">{t.noAxes}</p>
        ) : (
          extraAxes.map(([tag, [min, def, max]]) => (
            <NumControl
              key={tag}
              label={AXIS_LABELS[tag]?.[uiLang] ?? tag}
              value={run.axes[tag] ?? def}
              min={min}
              max={max}
              step={max - min <= 10 ? 0.5 : 1}
              defaultValue={def}
              resetLabel={t.reset}
              onChange={(val) =>
                patchRun(activeScript, { axes: { ...run.axes, [tag]: val } })
              }
              onReset={() => {
                const nextAxes = { ...run.axes };
                delete nextAxes[tag];
                patchRun(activeScript, { axes: nextAxes });
              }}
            />
          ))
        )}
      </div>

      {/* OpenType Features */}
      <div className="field ctl-block" id="ctl-features">
        <div className="ctl-head">
          <span className="ctl-label">{t.features}</span>
          <button
            type="button"
            className="ctl-reset"
            aria-label={`${t.reset} ${t.features}`}
            data-focus-target={visibleOptionalFeatures.length === 0 ? 'true' : undefined}
            onClick={() => patchRun(activeScript, { features: {} })}
          >
            {t.reset}
          </button>
        </div>

        {activeScript === 'ar' ? (
          <div className="ctl-feature-group">
            {REQUIRED_ARABIC_FEATURES.filter((tag) =>
              supportedTags ? supportedTags.includes(tag) : ['init', 'medi', 'fina', 'rlig'].includes(tag),
            ).map((tag) => (
              <label key={tag} className="ctl-check is-locked">
                <input type="checkbox" checked disabled readOnly />
                <span>{tag}</span>
                <span className="ctl-badge">{t.requiredFeature}</span>
              </label>
            ))}
          </div>
        ) : null}

        {supportedTags === null ? (
          <p className="ctl-note">{t.loadingFeatures}</p>
        ) : visibleOptionalFeatures.length === 0 ? (
          <p className="ctl-note">{t.noOptionalFeatures}</p>
        ) : (
          <div className="ctl-feature-group">
            {visibleOptionalFeatures.map((feat, idx) => {
              const checked = (run.features[feat.tag] ?? 0) > 0;
              return (
                <label key={feat.tag} className="ctl-check">
                  <input
                    type="checkbox"
                    checked={checked}
                    data-focus-target={idx === 0 ? 'true' : undefined}
                    onChange={(e) => {
                      const nextFeatures = { ...run.features };
                      if (e.target.checked) nextFeatures[feat.tag] = 1;
                      else delete nextFeatures[feat.tag];
                      patchRun(activeScript, { features: nextFeatures });
                    }}
                  />
                  <span>{feat[uiLang]}</span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      </details>

      {/* Square Grid Sketch Layer */}
      <div className="field ctl-block" id="ctl-grid">
        <Grid
          grid={d.grid}
          snap={d.p.gridSnap ?? defaults.gridSnap}
          lang={uiLang}
          onChange={(grid) => set({ grid: [...grid] })}
          onSnapChange={(gridSnap) => set({ p: { ...d.p, gridSnap } })}
        />
      </div>
    </div>
  );
}

function FallbackThumb({ fx }: { fx: Fx }) {
  return (
    <svg viewBox="0 0 80 48" className="fx-fallback" aria-hidden="true">
      <rect x="1" y="1" width="78" height="46" rx="4" fill="none" stroke="currentColor" strokeOpacity="0.2" />
      <text x="40" y="28" textAnchor="middle" fontSize="11" fill="currentColor">
        {fx}
      </text>
    </svg>
  );
}

export function Effects({ d, set, clock, tick, preview }: EditProps) {
  const uiLang: 'en' | 'ar' = d.mode === 'ar' ? 'ar' : 'en';
  const t = COPY[uiLang];
  const isRtl = uiLang === 'ar';

  const patchP = (patch: Record<string, number>) => {
    set({ p: { ...d.p, ...patch } });
  };

  const param = (key: keyof typeof defaults) => d.p[key] ?? defaults[key];

  return (
    <div className="effects-panel" lang={uiLang} dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ctl-block">
        <div className="ctl-head">
          <span className="ctl-label">{t.treatments}</span>
          <button
            type="button"
            className="ctl-reset"
            onClick={() => set({ fx: 'straight', p: { ...defaults } })}
          >
            {t.reset}
          </button>
        </div>

        <div className="fx-grid" role="listbox" aria-label={t.treatments}>
          {FX_META.map((item) => {
            const active = d.fx === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`fx-card ${active ? 'is-active' : ''}`}
                data-fx={item.id}
                aria-pressed={active}
                onClick={() => set({ fx: item.id, ...(item.id === 'diagonal' && !d.p.angle ? { p: { ...d.p, angle: -25 } } : {}) })}
              >
                <div className="fx-thumb" aria-hidden="true">
                  {preview ? preview({ ...d, fx: item.id, p: item.id === 'diagonal' && !d.p.angle ? { ...d.p, angle: -25 } : d.p }) : <FallbackThumb fx={item.id} />}
                </div>
                <span className="fx-label">
                  <span className="fx-num">{item.num}</span>
                  <span>{item[uiLang]}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="fx-params">
        <div className="ctl-head">
          <span className="ctl-label">{t.treatmentControls}</span>
        </div>

        {d.fx === 'straight' ? (
          <p className="ctl-note">{t.straightNote}</p>
        ) : null}

        {d.fx === 'diagonal' ? (
          <NumControl
            id="ctl-angle"
            label={t.angle}
            value={param('angle')}
            min={-180}
            max={180}
            step={1}
            unit="°"
            defaultValue={defaults.angle}
            resetLabel={t.reset}
            onChange={(angle) => patchP({ angle })}
            onReset={() => patchP({ angle: defaults.angle })}
          />
        ) : null}

        {d.fx === 'vertical' ? (
          <>
            <NumControl
              id="ctl-lineGap"
              label={t.lineGap}
              value={param('lineGap')}
              min={0.8}
              max={3}
              step={0.05}
              defaultValue={defaults.lineGap}
              resetLabel={t.reset}
              onChange={(lineGap) => patchP({ lineGap })}
              onReset={() => patchP({ lineGap: defaults.lineGap })}
            />
            <div className="field ctl-block" id="ctl-view">
              <div className="ctl-head">
                <span className="ctl-label">{t.verticalMode}</span>
                <button
                  type="button"
                  className="ctl-reset"
                  onClick={() => patchP({ view: defaults.view })}
                >
                  {t.reset}
                </button>
              </div>
              <div className="ctl-seg">
                <button
                  type="button"
                  aria-pressed={param('view') === 0}
                  className={param('view') === 0 ? 'is-active' : ''}
                  onClick={() => patchP({ view: 0 })}
                >
                  {t.verticalStacked}
                </button>
                <button
                  type="button"
                  aria-pressed={param('view') === 1}
                  className={param('view') === 1 ? 'is-active' : ''}
                  onClick={() => patchP({ view: 1 })}
                >
                  {t.verticalRotated}
                </button>
              </div>
            </div>
          </>
        ) : null}

        {d.fx === 'arc' ? (
          <>
            <NumControl
              id="ctl-radius"
              label={t.radius}
              value={param('radius')}
              min={35}
              max={240}
              step={1}
              defaultValue={defaults.radius}
              resetLabel={t.reset}
              focusTarget
              onChange={(radius) => patchP({ radius })}
              onReset={() => patchP({ radius: defaults.radius })}
            />
            <NumControl
              id="ctl-start"
              label={t.startAngle}
              value={param('start')}
              min={-180}
              max={180}
              step={1}
              unit="°"
              defaultValue={defaults.start}
              resetLabel={t.reset}
              onChange={(start) => patchP({ start })}
              onReset={() => patchP({ start: defaults.start })}
            />
            <NumControl
              id="ctl-bend"
              label={t.bend}
              value={param('bend')}
              min={-1}
              max={1}
              step={2}
              defaultValue={defaults.bend}
              resetLabel={t.reset}
              onChange={(bend) => patchP({ bend: bend >= 0 ? 1 : -1 })}
              onReset={() => patchP({ bend: defaults.bend })}
            />
          </>
        ) : null}

        {d.fx === 'seal' ? (
          <div data-blind-hide="true" className="seal-radius-controls">
            <NumControl
              id="ctl-topRadius"
              label={t.topRadius}
              value={param('topRadius')}
              min={24}
              max={300}
              step={1}
              defaultValue={defaults.topRadius}
              resetLabel={t.reset}
              onChange={(topRadius) => {
                const currentBottom = param('bottomRadius');
                patchP(topRadius === currentBottom ? { topRadius, radius: topRadius } : { topRadius });
              }}
              onReset={() => {
                const currentBottom = param('bottomRadius');
                patchP(defaults.topRadius === currentBottom ? { topRadius: defaults.topRadius, radius: defaults.topRadius } : { topRadius: defaults.topRadius });
              }}
            />
            <NumControl
              id="ctl-bottomRadius"
              label={t.bottomRadius}
              value={param('bottomRadius')}
              min={24}
              max={300}
              step={1}
              defaultValue={defaults.bottomRadius}
              resetLabel={t.reset}
              onChange={(bottomRadius) => {
                const currentTop = param('topRadius');
                patchP(bottomRadius === currentTop ? { bottomRadius, radius: bottomRadius } : { bottomRadius });
              }}
              onReset={() => {
                const currentTop = param('topRadius');
                patchP(defaults.bottomRadius === currentTop ? { bottomRadius: defaults.bottomRadius, radius: defaults.bottomRadius } : { bottomRadius: defaults.bottomRadius });
              }}
            />
          </div>
        ) : null}

        {d.fx === 'wave' ? (
          <>
            <NumControl
              id="ctl-amplitude"
              label={t.amplitude}
              value={param('amplitude')}
              min={0}
              max={80}
              step={1}
              defaultValue={defaults.amplitude}
              resetLabel={t.reset}
              focusTarget
              onChange={(amplitude) => patchP({ amplitude })}
              onReset={() => patchP({ amplitude: defaults.amplitude })}
            />
            <NumControl
              id="ctl-wavelength"
              label={t.wavelength}
              value={param('wavelength')}
              min={40}
              max={360}
              step={2}
              defaultValue={defaults.wavelength}
              resetLabel={t.reset}
              onChange={(wavelength) => patchP({ wavelength })}
              onReset={() => patchP({ wavelength: defaults.wavelength })}
            />
            <NumControl
              id="ctl-phase"
              label={t.phase}
              value={param('phase')}
              min={-180}
              max={180}
              step={1}
              unit="°"
              defaultValue={defaults.phase}
              resetLabel={t.reset}
              onChange={(phase) => patchP({ phase })}
              onReset={() => patchP({ phase: defaults.phase })}
            />
          </>
        ) : null}

        {d.fx === 'ribbon' ? (
          <>
            {['handle1', 'handle2'].map((key, index) => <NumControl key={key} id={'ctl-' + key}
              label={(isRtl ? 'مقبض بيزيه ' : 'Bézier handle ') + (index + 1)}
              value={param(key)} min={-120} max={120} step={1} defaultValue={0} resetLabel={t.reset}
              onChange={value => patchP({ [key]: value })} onReset={() => patchP({ [key]: 0 })} />)}
            <NumControl
              id="ctl-bend"
              label={t.bend}
              value={param('bend')}
              min={-2}
              max={2}
              step={0.05}
              defaultValue={defaults.bend}
              resetLabel={t.reset}
              onChange={(bend) => patchP({ bend })}
              onReset={() => patchP({ bend: defaults.bend })}
            />
            <NumControl
              id="ctl-amplitude"
              label={t.amplitude}
              value={param('amplitude')}
              min={0}
              max={80}
              step={1}
              defaultValue={defaults.amplitude}
              resetLabel={t.reset}
              focusTarget
              onChange={(amplitude) => patchP({ amplitude })}
              onReset={() => patchP({ amplitude: defaults.amplitude })}
            />
            <NumControl
              id="ctl-phase"
              label={t.phase}
              value={param('phase')}
              min={-180}
              max={180}
              step={1}
              unit="°"
              defaultValue={defaults.phase}
              resetLabel={t.reset}
              onChange={(phase) => patchP({ phase })}
              onReset={() => patchP({ phase: defaults.phase })}
            />
          </>
        ) : null}

        {d.fx === 'perspective' ? (
          <>
            <NumControl
              id="ctl-perspective"
              label={t.perspective}
              value={param('perspective')}
              min={0}
              max={0.8}
              step={0.01}
              defaultValue={defaults.perspective}
              resetLabel={t.reset}
              onChange={(perspective) => patchP({ perspective })}
              onReset={() => patchP({ perspective: defaults.perspective })}
            />
            <NumControl
              id="ctl-angle"
              label={t.angle}
              value={param('angle')}
              min={-45}
              max={45}
              step={1}
              unit="°"
              defaultValue={defaults.angle}
              resetLabel={t.reset}
              onChange={(angle) => patchP({ angle })}
              onReset={() => patchP({ angle: defaults.angle })}
            />
          </>
        ) : null}

        {d.fx === 'cylinder' ? (
          <>
            <NumControl
              id="ctl-cylinderRadius"
              label={t.cylinderRadius}
              value={param('cylinderRadius')}
              min={40}
              max={220}
              step={1}
              defaultValue={defaults.cylinderRadius}
              resetLabel={t.reset}
              focusTarget
              onChange={(cylinderRadius) => patchP({ cylinderRadius })}
              onReset={() => patchP({ cylinderRadius: defaults.cylinderRadius })}
            />
            <NumControl
              id="ctl-cylinderRotation"
              label={t.cylinderRotation}
              value={param('cylinderRotation')}
              min={-180}
              max={180}
              step={1}
              unit="°"
              defaultValue={defaults.cylinderRotation}
              resetLabel={t.reset}
              onChange={(cylinderRotation) => patchP({ cylinderRotation })}
              onReset={() => patchP({ cylinderRotation: defaults.cylinderRotation })}
            />
          </>
        ) : null}

        {d.fx === 'extrusion' ? (
          <>
            <NumControl
              id="ctl-depth"
              label={t.depth}
              value={param('depth')}
              min={0}
              max={48}
              step={1}
              defaultValue={defaults.depth}
              resetLabel={t.reset}
              onChange={(depth) => patchP({ depth })}
              onReset={() => patchP({ depth: defaults.depth })}
            />
            <NumControl
              id="ctl-depthAngle"
              label={t.depthAngle}
              value={param('depthAngle')}
              min={0}
              max={360}
              step={1}
              unit="°"
              defaultValue={defaults.depthAngle}
              resetLabel={t.reset}
              onChange={(depthAngle) => patchP({ depthAngle })}
              onReset={() => patchP({ depthAngle: defaults.depthAngle })}
            />
            <NumControl
              id="ctl-light"
              label={t.light}
              value={param('light')}
              min={0}
              max={360}
              step={1}
              unit="°"
              defaultValue={defaults.light}
              resetLabel={t.reset}
              onChange={(light) => patchP({ light })}
              onReset={() => patchP({ light: defaults.light })}
            />
          </>
        ) : null}

        {d.fx === 'overlap' ? (
          <>
            <label className="field">{isRtl ? 'ترتيب الطبقات' : 'Layer order'}
              <select value={param('layer')} onChange={e => patchP({ layer: Number(e.target.value) })}>
                <option value="0">{isRtl ? 'النسخة خلف النص' : 'Copy behind'}</option>
                <option value="1">{isRtl ? 'النسخة أمام النص' : 'Copy in front'}</option>
              </select>
            </label>
            <NumControl
              id="ctl-offsetX"
              label={t.offsetX}
              value={param('offsetX')}
              min={-40}
              max={40}
              step={1}
              unit="px"
              defaultValue={defaults.offsetX}
              resetLabel={t.reset}
              onChange={(offsetX) => patchP({ offsetX })}
              onReset={() => patchP({ offsetX: defaults.offsetX })}
            />
            <NumControl
              id="ctl-offsetY"
              label={t.offsetY}
              value={param('offsetY')}
              min={-40}
              max={40}
              step={1}
              unit="px"
              defaultValue={defaults.offsetY}
              resetLabel={t.reset}
              onChange={(offsetY) => patchP({ offsetY })}
              onReset={() => patchP({ offsetY: defaults.offsetY })}
            />
            <NumControl
              id="ctl-opacity"
              label={t.opacity}
              value={param('opacity')}
              min={0.1}
              max={1}
              step={0.05}
              defaultValue={defaults.opacity}
              resetLabel={t.reset}
              onChange={(opacity) => patchP({ opacity })}
              onReset={() => patchP({ opacity: defaults.opacity })}
            />
          </>
        ) : null}

        {d.fx === 'motion' ? (
          <div className="motion-box">
            <div className="motion-transport">
              <button
                type="button"
                className={`ctl-btn ${clock.playing ? 'is-active' : ''}`}
                aria-pressed={clock.playing}
                onClick={() => tick({ playing: !clock.playing, t: clock.t === 1 ? 0 : clock.t })}
              >
                {clock.playing ? t.pause : t.play}
              </button>
              <button
                type="button"
                className={`ctl-btn ${clock.loop ? 'is-active' : ''}`}
                aria-pressed={clock.loop}
                onClick={() => tick({ loop: !clock.loop })}
              >
                {t.loop}
              </button>
              <button
                type="button"
                className="ctl-btn"
                onClick={() => tick({ t: 0, playing: false })}
              >
                {t.resetClock}
              </button>
            </div>

            <NumControl
              id="ctl-scrub"
              label={t.scrub}
              value={Number(clock.t.toFixed(2))}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0}
              resetLabel={t.reset}
              onChange={(nextT) => tick({ t: Math.max(0, Math.min(1, nextT)), playing: false })}
              onReset={() => tick({ t: 0, playing: false })}
            />

            <NumControl
              id="ctl-duration"
              label={t.duration}
              value={param('duration')}
              min={300}
              max={6000}
              step={50}
              unit="ms"
              defaultValue={defaults.duration}
              resetLabel={t.reset}
              onChange={(duration) => patchP({ duration })}
              onReset={() => patchP({ duration: defaults.duration })}
            />

            <NumControl
              id="ctl-hold"
              label={t.hold}
              value={param('hold')}
              min={0}
              max={2000}
              step={50}
              unit="ms"
              defaultValue={defaults.hold}
              resetLabel={t.reset}
              onChange={(hold) => patchP({ hold })}
              onReset={() => patchP({ hold: defaults.hold })}
            />

            <NumControl id="ctl-startAmplitude" label={isRtl ? 'سعة البداية' : 'Start amplitude'}
              value={param('startAmplitude')} min={-60} max={60} step={1} defaultValue={0} resetLabel={t.reset}
              onChange={startAmplitude => patchP({ startAmplitude })} onReset={() => patchP({ startAmplitude: 0 })} />
            <NumControl
              id="ctl-amplitude"
              label={isRtl ? 'سعة النهاية' : 'End amplitude'}
              value={param('amplitude')}
              min={-60}
              max={60}
              step={1}
              defaultValue={defaults.amplitude}
              resetLabel={t.reset}
              focusTarget
              onChange={(amplitude) => patchP({ amplitude })}
              onReset={() => patchP({ amplitude: defaults.amplitude })}
            />

            {['startPhase', 'phase'].map((key,i) => <NumControl key={key} id={'ctl-' + key}
              label={(isRtl ? ['طور البداية', 'طور النهاية'] : ['Start phase', 'End phase'])[i]}
              value={param(key)} min={-360} max={360} step={1} unit="°" defaultValue={0} resetLabel={t.reset}
              onChange={value => patchP({ [key]: value })} onReset={() => patchP({ [key]: 0 })} />)}
            <label className="field">{isRtl ? 'التسارع' : 'Easing'}
              <select value={param('easing')} onChange={e => patchP({ easing: Number(e.target.value) })}>
                {(isRtl ? ['خطي','سلس','تسارع','تباطؤ'] : ['Linear','Ease','Ease in','Ease out']).map((label,i) => <option key={i} value={i}>{label}</option>)}
              </select>
            </label>
            <p className="ctl-note motion-reduced-note">{t.reducedMotionNote}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
