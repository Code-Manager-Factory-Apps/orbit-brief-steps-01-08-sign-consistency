import { seed, type Doc, type Mode, type Preset } from '../../shared/model';

export interface Lesson {
  id: string;
  mode: Mode;
  title: string;
  titleAr?: string;
  questionAr?: string;
  criterion: string;
  criterionAr?: string;
  watchDetail: string;
  watchDetailAr?: string;
  actionLabel: string;
  relevantControls: string[];
  author: string;
  language: string;
  format: string;
  url: string;
  question: string;
  prompt?: string;
  task: string;
  taskAr?: string;
  preset: Preset;
}

function preset(mode: Mode, focus: string, values: Partial<Pick<Doc, 'fx' | 'layout' | 'inline'>> & { en?: string; ar?: string; enFont?: string; arFont?: string } = {}): Preset {
  const pair = seed(mode);
  const doc = pair.b;
  if (values.en !== undefined) doc.en.text = values.en;
  if (values.ar !== undefined) doc.ar.text = values.ar;
  if (values.enFont) doc.en.font = values.enFont;
  if (values.arFont) doc.ar.font = values.arFont;
  doc.fx = values.fx ?? "straight";
  if (values.layout) doc.layout = values.layout;
  if (values.inline !== undefined) doc.inline = values.inline;
  doc.lesson = focus;
  return { doc, focus };
}

type LessonDetails = {
  criterion: string;
  criterionAr?: string;
  watchDetail: string;
  watchDetailAr?: string;
  actionLabel: string;
  relevantControls: string[];
  titleAr?: string;
  questionAr?: string;
};

type BaseLesson = Omit<Lesson, keyof LessonDetails>;

const lessonDetails: Record<string, LessonDetails> = {
  'en-kern': { criterion: 'The chosen pair looks balanced without loosening the whole word.', watchDetail: 'Compare the counters and gaps in WA, AV and VE.', actionLabel: 'Compare letter spacing', relevantControls: ['pairs', 'tracking'] },
  'en-inter': { criterion: 'Decimal points align in the tabular setting while proportional figures remain available for comparison.', watchDetail: 'Follow the decimal points in 11.00 and 88.00.', actionLabel: 'Compare figures', relevantControls: ['figures', 'font', 'text'] },
  'en-dashes': { criterion: 'Each dash is used for the intended compound, range or break.', watchDetail: 'Check dash length, surrounding spaces and reading rhythm.', actionLabel: 'Compare punctuation', relevantControls: ['text', 'font'] },
  'en-space-type': { criterion: 'The chosen wrap keeps WAVE readable through the intended viewing angle.', watchDetail: 'Watch where the first letter begins to disappear.', actionLabel: 'Adjust the cylinder', relevantControls: ['cylinderRadius', 'layout'] },
  'ar-ruqaa': { criterion: 'The selected connection keeps a clear, flowing rhythm.', criterionAr: 'تحافظ الوصلة المختارة على إيقاع واضح ومتصل.', watchDetail: 'Watch the entry and exit strokes around م.', watchDetailAr: 'راقبي موضع دخول الخط إلى الميم وخروجه منها.', actionLabel: 'قارن الوصلات', relevantControls: ['text', 'font'] },
  'ar-digital-type': { criterion: 'Diacritics remain distinct above and below the line.', criterionAr: 'تبقى الحركات واضحة فوق السطر وتحته.', watchDetail: 'Watch the highest and lowest marks as leading changes.', watchDetailAr: 'راقبي أعلى الحركات وأسفلها عند تغيير تباعد السطور.', actionLabel: 'اختبري تباعد السطور', relevantControls: ['leading', 'text'] },
  'ar-square-kufi': { criterion: 'The word remains readable while its internal spaces change.', criterionAr: 'تبقى الكلمة مقروءة مع تغيّر الفراغات الداخلية.', watchDetail: 'Follow the inner counter and the positions of the dots.', watchDetailAr: 'تابعي الفراغ الداخلي ومواضع النقط.', actionLabel: 'جرّبي الشبكة', relevantControls: ['grid', 'text'] },
  'ar-kashida': { criterion: 'The line gains width without breaking its spacing rhythm.', criterionAr: 'يزداد امتداد السطر من دون اضطراب إيقاع المسافات.', watchDetail: 'Compare the word gaps beside the elongated connection.', watchDetailAr: 'قارني المسافات بين الكلمات بجوار الوصلة الممدودة.', actionLabel: 'جرّبي التباعد', relevantControls: ['elongation', 'text'] },
  'mix-anatomy': { criterion: 'The two scripts feel optically related at their apparent sizes.', criterionAr: 'يبدو الخطان متوازنين بصريًا في حجميهما الظاهرين.', watchDetail: 'Compare Latin x-height with Arabic letter and mark levels.', watchDetailAr: 'قارني ارتفاع الحروف اللاتينية بمستويات الحروف والحركات العربية.', actionLabel: 'Compare script size', relevantControls: ['size', 'font'] },
  'mix-aisha': { criterion: 'One shared visual quality remains visible in both scripts.', criterionAr: 'تبقى الصفة البصرية المشتركة واضحة في الخطين.', watchDetail: 'Track one repeated shape or stroke contrast across both scripts.', watchDetailAr: 'تابعي شكلًا متكررًا أو تباينًا في سماكة الخطين.', actionLabel: 'Compare font pairing', relevantControls: ['font', 'text'] },
  'mix-rta': { criterion: 'The destination stays identifiable when either language is covered.', criterionAr: 'تبقى الوجهة معروفة عند تغطية أي من اللغتين.', watchDetail: 'Keep the code and physical arrow stable across language order.', watchDetailAr: 'حافظي على ثبات الرمز والسهم مع تبديل ترتيب اللغتين.', actionLabel: 'Test language order', relevantControls: ['layout', 'sign'] },
  'mix-bidi': { criterion: 'Code and punctuation keep their intended order inside both directions.', criterionAr: 'يحافظ الرمز والترقيم على ترتيبهما المقصود في الاتجاهين.', watchDetail: 'Follow the code, brackets and question mark through each direction change.', watchDetailAr: 'تابعي الرمز والقوس وعلامة الاستفهام عند تغيّر الاتجاه.', actionLabel: 'Compare bidi order', relevantControls: ['inline', 'layout'] },
};

function makeLesson(base: BaseLesson): Lesson {
  const details = lessonDetails[base.id];
  const lesson: Lesson = {
    ...base,
    ...details,
  };
  lesson.preset.doc.lesson = lesson.id;
  if (lesson.id === 'en-inter') {
    lesson.preset.doc.en.features = { ...lesson.preset.doc.en.features, pnum: 1, tnum: 0 };
  }
  lesson.preset.title = lesson.title;
  lesson.preset.titleAr = details.titleAr;
  lesson.preset.question = lesson.question;
  lesson.preset.questionAr = details.questionAr;
  lesson.preset.task = lesson.task;
  lesson.preset.taskAr = lesson.taskAr;
  lesson.preset.criterion = details.criterion;
  lesson.preset.criterionAr = details.criterionAr;
  lesson.preset.relevantControls = [...details.relevantControls];
  return lesson;
}

const en: Lesson[] = [
  makeLesson({ id: 'en-kern', mode: 'en', title: 'Kern Type', author: 'Method of Action', language: 'English', format: 'Interactive kerning exercise', url: 'https://type.method.ac/', question: 'Where does the space between WA and AV feel tightest?', task: 'Set WAVE with the first and last letters anchored. Adjust the middle letters, inspect WA and AV, then compare with one tracking change across the word.', preset: preset('en', 'pairs', { en: 'WAVE' }) }),
  makeLesson({ id: 'en-inter', mode: 'en', title: 'Inter specimens', author: 'Rasmus Andersson', language: 'English', format: 'Typeface specimen', url: 'https://rsms.me/inter/', question: 'Which setting keeps the decimal points aligned?', task: 'Set 11.00 and 88.00 in two price rows. Compare proportional and tabular figures.', preset: preset('en', 'figures', { en: '11.00\n88.00', enFont: 'Inter' }) }),
  makeLesson({ id: 'en-dashes', mode: 'en', title: 'Hyphens and dashes', author: 'Matthew Butterick', language: 'English', format: 'Typography reference', url: 'https://practicaltypography.com/hyphens-and-dashes.html', question: 'Which mark expresses a range, a compound or a break?', task: 'Set “after-party”, “7–9 pm” and “Tonight — live”. Name the job each mark performs.', preset: preset('en', 'text', { en: '“after-party” · “7–9 pm” · “Tonight — live”' }) }),
  makeLesson({ id: 'en-space-type', mode: 'en', title: 'Space Type Generator', author: 'Kiel Mutschelknaus', language: 'English', format: 'Interactive type tool', url: 'https://spacetypegenerator.com/', question: 'At what viewing angle does a letter first disappear?', task: 'Wrap WAVE around a cylinder, then a ribbon. Find the viewing angle where a letter first disappears.', preset: preset('en', 'cylinderRadius', { en: 'WAVE', fx: 'cylinder' }) }),
];

const ar: Lesson[] = [
  makeLesson({ id: 'ar-ruqaa', mode: 'ar', title: 'الرقعة عند سلطان المقطري', author: 'هبة ستوديو', language: 'العربية', format: 'مقال ومقابلة', url: 'https://hibastudio.com/sultan-maqtari/', question: 'كيف تغيّر النهايات إيقاع الوصلة؟', task: 'اقرئي حديثه عن نهايات الحروف. اختاري وصلة واحدة وارسميها بطريقتين. قارني انسياب الخط في النسختين.', preset: preset('ar', 'text', { ar: 'مِلْح · قَمَر · نَجْم' }) }),
  makeLesson({ id: 'ar-digital-type', mode: 'ar', title: 'صناعة الخطوط الرقمية | الملحق الأول', author: 'الملحق الأول', language: 'العربية', format: 'ملف PDF تعليمي', url: 'https://arabictype.wordpress.com/wp-content/uploads/2015/07/manual-appendix-12-jul-2015.pdf#page=1', question: 'كم تحتاج الحركات من مساحة فوق السطر وتحته؟', task: 'حدّدي مساحة الحركات فوق السطر وتحته. غيّري تباعد السطور وراقبي مواضع التداخل.', preset: preset('ar', 'leading', { ar: 'نَسِيمُ البَحْرِ\nمَوْجَةٌ هَادِئَةٌ' }) }),
  makeLesson({ id: 'ar-square-kufi', mode: 'ar', title: 'تشريح الخط الكوفي التربيعي', author: 'هبة ستوديو', language: 'العربية', format: 'دراسة تحليلية', url: 'https://hibastudio.com/square_kufi__anatomy/', question: 'كيف يتغيّر الفراغ الداخلي حين يتحرك الحرف على الشبكة؟', task: 'ارسمي حرفًا على شبكة مربعات. غيّري موضعه وقارني الفراغ الداخلي في الرسمين.', preset: preset('ar', 'grid', { ar: 'نسيم', fx: 'straight' }) }),
  makeLesson({ id: 'ar-kashida', mode: 'ar', title: 'ضبط النص بالكشيدة', author: 'أدوبي', language: 'العربية', format: 'دليل استخدام', url: 'https://helpx.adobe.com/mena_ar/indesign/desktop/language-and-proofing/arabic-and-hebrew/justify-arabic-text.html', question: 'أي النسختين تحافظ على إيقاع المسافات بين الكلمات؟', task: 'قارني سطرًا بكشيدة قصيرة وآخر من دونها. أيهما يحافظ على إيقاع المسافات بين الكلمات؟', preset: preset('ar', 'elongation', { ar: 'مَوْجَة', arFont: 'IBM Plex Sans Arabic' }) }),
];

const mix: Lesson[] = [
  makeLesson({ id: 'mix-anatomy', mode: 'mix', title: 'Arabic Type Anatomy & Typographic Terms', author: '29LT', language: 'English + العربية', format: 'مقال / Article', url: 'https://blog.29lt.com/2015/07/30/arabic-type-anatomy-typographic-terms/', question: 'What gives each script its apparent size?', prompt: 'ما الذي يمنح كل خط حجمه البصري؟', task: 'Compare the Latin x-height with the levels that give an Arabic word its apparent size.', taskAr: 'قارني ارتفاع الحروف اللاتينية الصغيرة بمستويات الحروف العربية وحدّدي ما يؤثر في الحجم البصري.', preset: preset('mix', 'size', { en: 'x-height', ar: 'مِلْح', layout: 'side' }) }),
  makeLesson({ id: 'mix-aisha', mode: 'mix', title: 'Aisha', author: 'Titus Nemeth', language: 'English + العربية', format: 'Typeface project', url: 'https://tntypography.eu/projects/aisha/', question: 'Which visual quality do the two scripts share?', prompt: 'ما الصفة البصرية المشتركة بين الخطين؟', task: 'Find one shared quality in the two scripts. Recreate it with another font pair.', taskAr: 'اختاري صفة بصرية مشتركة بين الخطين وجرّبي تحقيقها بزوج آخر.', preset: preset('mix', 'font', { en: 'Aisha', ar: 'عائشة', layout: 'stack' }) }),
  makeLesson({ id: 'mix-rta', mode: 'mix', title: 'Dubai RTA corporate typeface', author: '29LT', language: 'English + العربية', format: 'هوية مؤسسية / Identity case study', url: 'https://blog.29lt.com/2016/11/13/rta-dubai-corporate-typeface/', question: 'Can you still find the destination with one language hidden?', prompt: 'هل تبقى الوجهة واضحة عند إخفاء إحدى اللغتين؟', task: 'Hide one language on a sign. Can you still tell where to go?', taskAr: 'غطّي إحدى اللغتين. هل ما زالت الوجهة واضحة؟', preset: preset('mix', 'layout', { en: 'Gate B-12', ar: 'بوابة B-12', layout: 'side' }) }),
  makeLesson({ id: 'mix-bidi', mode: 'mix', title: 'Inline bidirectional examples', author: 'W3C', language: 'English + العربية', format: 'Markup reference', url: 'https://www.w3.org/International/articles/inline-bidi-markup/bidi_examples.en.html', question: 'Where do the code, punctuation and question marks land?', prompt: 'أين تظهر الشفرة وعلامات الترقيم والاستفهام؟', task: 'Use examples 2 and 6 to check numbers and punctuation across a change of direction.', taskAr: 'اختبري موضع الأرقام وعلامات الترقيم عند تغيّر اتجاه الكتابة.', preset: preset('mix', 'inline', { en: 'Where is gate (B-12)?', ar: 'أين البوابة (B-12)؟', inline: 'Where is gate (B-12)? أين البوابة (B-12)؟', layout: 'side' }) }),
];

export const lessons: Lesson[] = [...en, ...ar, ...mix];

export const briefs: Record<Mode, Preset> = {
  en: preset('en', 'amplitude', { en: 'WAVE', enFont: 'Bodoni Moda', fx: 'wave' }),
  ar: preset('ar', 'radius', { ar: 'نَسِيمُ البَحْرِ', arFont: 'Noto Naskh Arabic', fx: 'arc' }),
  mix: preset('mix', 'layout', { en: 'Gate', ar: 'بوابة', layout: 'side' }),
};
briefs.en.doc.lesson = 'brief-en-poster';
briefs.ar.doc.lesson = 'brief-ar-meem';
briefs.mix.doc.lesson = 'brief-mix-sign';
briefs.mix.doc.inline = '';
briefs.mix.doc.cover = 'none';
briefs.mix.doc.sign = { active: true, code: 'B-12', arrow: 'right' };

export const briefCopy: Record<Mode, string[]> = {
  en: ['Make a concert poster with WAVE and “Doors 7–9 pm”. Compare the title at poster and phone sizes. Move the wave crest across the V and save the last version that still reads at a glance.', 'Include one close-up of the pair you adjusted and one small full composition.'],
  ar: ['تتبّعي مواضع دخول الخط إلى الميم وخروجه منها في «مِلْح» و«قَمَر» و«نَجْم».', 'اكتبي «نَسِيمُ البَحْرِ» بالنسخ على قوس. زيدي الانحناء تدريجيًا وراقبي المسافة بين كسرة السين ونقطتَي الياء. احفظي آخر نسخة واضحة.', 'ارسمي «نسيم» بالكوفي التربيعي داخل مربع. غيّري مسار السطر مع الحفاظ على ترتيب الحروف ووضوح النقط. هل يمكن قراءة الكلمة من دون تلميح؟'],
  mix: ['Build one bilingual sign with Gate, بوابة, a stable code and a physical arrow. Swap the language order while keeping the code and arrow unchanged.', 'Cover either language and check that the destination remains clear. Keep the code left to right and compare the sign at a distance.'],
};

export const links: Record<string, string> = {
  'lesson-en-kern': en[0].url, 'lesson-en-inter': en[1].url, 'lesson-en-dashes': en[2].url, 'lesson-en-space-type': en[3].url,
  'lesson-ar-ruqaa': ar[0].url, 'lesson-ar-digital-type': ar[1].url, 'lesson-ar-square-kufi': ar[2].url, 'lesson-ar-kashida': ar[3].url,
  'lesson-mix-anatomy': mix[0].url, 'lesson-mix-aisha': mix[1].url, 'lesson-mix-rta': mix[2].url, 'lesson-mix-bidi': mix[3].url,
  'arb-home': 'https://arbfonts.com/', 'arb-naskh': 'https://arbfonts.com/naskh-arabic-fonts', 'arb-kufi': 'https://arbfonts.com/kufi-arabic-fonts',
  'arb-ruqaa': 'https://arbfonts.com/ruqaa-arabic-fonts', 'arb-thuluth': 'https://arbfonts.com/arabic-thuluth-fonts', 'arb-diwani': 'https://arbfonts.com/diwany-arabic-fonts', 'arb-maghrebi': 'https://arbfonts.com/arabic-fonts-magrebi',
  'inspect-glyph': 'https://opentype.js.org/glyph-inspector.html', 'inspect-features': 'https://learn.microsoft.com/en-us/typography/opentype/spec/featurelist', 'inspect-unicode-arabic': 'https://www.unicode.org/Public/18.0.0/charts/nameslist/0600/', 'inspect-unicode-punctuation': 'https://www.unicode.org/Public/18.0.0/charts/nameslist/2000/',
  'fonts-library': 'https://fonts.google.com/', 'fonts-bodoni-moda': 'https://fonts.google.com/specimen/Bodoni+Moda', 'fonts-inter': 'https://fonts.google.com/specimen/Inter', 'fonts-roboto-flex': 'https://fonts.google.com/specimen/Roboto+Flex',
  'fonts-amiri': 'https://fonts.google.com/specimen/Amiri', 'fonts-noto-naskh': 'https://fonts.google.com/noto/specimen/Noto+Naskh+Arabic', 'fonts-noto-kufi': 'https://fonts.google.com/noto/specimen/Noto+Kufi+Arabic', 'fonts-ibm-plex': 'https://fonts.google.com/specimen/IBM+Plex+Sans', 'fonts-ibm-arabic': 'https://fonts.google.com/specimen/IBM+Plex+Sans+Arabic',
  'impl-alreq': 'https://www.w3.org/TR/alreq/', 'impl-bidi': 'https://www.w3.org/International/articles/inline-bidi-markup/', 'impl-harfbuzz': 'https://harfbuzz.github.io/what-is-harfbuzz.html', 'impl-google-fonts': 'https://developers.google.com/fonts/docs/developer_api', 'impl-variable-fonts': 'https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Fonts/Variable_fonts', 'impl-keyboard': 'https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html', 'impl-reflow': 'https://www.w3.org/WAI/WCAG22/Understanding/reflow.html', 'impl-motion': 'https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html', 'impl-svg-textpath': 'https://www.w3.org/TR/SVG2/text.html#TextPathElement', 'impl-axis-praxis': 'https://www.axis-praxis.org/',
};


const briefDetails:Record<Mode,{title:string;titleAr:string;question:string;questionAr:string;task:string;taskAr:string;criterion:string;criterionAr:string;relevantControls:string[]}>={
 en:{title:'WAVE concert poster',titleAr:'ملصق حفلة WAVE',question:'How far can the wave move before WAVE stops reading at a glance?',questionAr:'إلى أي مدى تتحرك الموجة قبل أن يصعب تمييز WAVE؟',task:briefCopy.en[0],taskAr:briefCopy.en[1],criterion:'WAVE remains readable at poster and phone sizes.',criterionAr:'تبقى WAVE مقروءة بحجم الملصق والهاتف.',relevantControls:['amplitude','font','size']},
 ar:{title:'Arabic letterform studies',titleAr:'دراسات الحروف العربية',question:'How do the connections and marks affect the word’s rhythm?',questionAr:'كيف تؤثر الوصلات والحركات في إيقاع الكلمة؟',task:briefCopy.ar[0],taskAr:briefCopy.ar[1],criterion:'Connections and marks remain clear in each treatment.',criterionAr:'تبقى الوصلات والحركات واضحة في كل معالجة.',relevantControls:['radius','font','leading','text']},
 mix:{title:'One bilingual sign',titleAr:'لافتة بلغتين',question:'Does the destination stay clear when the language order changes?',questionAr:'هل تبقى الوجهة واضحة عند تبديل ترتيب اللغتين؟',task:briefCopy.mix[0],taskAr:briefCopy.mix[1],criterion:'Both language orders show one destination, one code and the same physical arrow.',criterionAr:'يعرض الترتيبان الوجهة والرمز مرة واحدة والسهم بالاتجاه المكاني نفسه.',relevantControls:['sign','layout','text']},
};
for(const mode of ['en','ar','mix'] as Mode[]){const p=briefs[mode],d=briefDetails[mode];p.title=d.title;p.titleAr=d.titleAr;p.question=d.question;p.questionAr=d.questionAr;p.task=d.task;p.taskAr=d.taskAr;p.criterion=d.criterion;p.criterionAr=d.criterionAr;p.relevantControls=d.relevantControls;}
export interface LessonContext {id:string;mode:Mode;title:string;titleAr?:string;question:string;questionAr?:string;task:string;taskAr?:string;criterion:string;criterionAr?:string;relevantControls:string[];preset:Preset;isBroadBrief?:boolean}
export function getLessonContext(lessonId:string,mode:Mode):LessonContext {
 const lesson=lessons.find(x=>x.id===lessonId && x.mode===mode);
 if(lesson) return {id:lesson.id,mode,title:lesson.title,titleAr:lesson.titleAr,question:lesson.question,questionAr:lesson.questionAr,task:lesson.task,taskAr:lesson.taskAr,criterion:lesson.criterion,criterionAr:lesson.criterionAr,relevantControls:[...lesson.relevantControls],preset:lesson.preset};
 const preset=briefs[mode];
 const d=briefDetails[mode];
 return {id:`brief-${mode}`,mode,title:d.title,titleAr:d.titleAr,question:d.question,questionAr:d.questionAr,task:d.task,taskAr:d.taskAr,criterion:d.criterion,criterionAr:d.criterionAr,relevantControls:[...d.relevantControls],preset,isBroadBrief:true};
}
