import { useMemo, useState, type MouseEvent } from 'react';
import { briefs, getLessonContext, lessons, type Lesson } from './data';
import type { Doc, Mode, Preset } from '../../shared/model';
import { resolveSign, type SignArrow } from '../../shared/sign';
import './lessons.css';

export interface LessonsProps {
  mode: Mode;
  open: (preset: Preset, trigger?: HTMLElement) => void;
}

const actionFallback: Record<Mode, string> = { en: 'Try the exercise', ar: 'ابدئي التمرين', mix: 'Try the exercise' };

function cloneDoc(doc: Doc): Doc {
  return structuredClone(doc);
}

function titleLines(lesson: Lesson) {
  return <h2 className="lesson-title">{lesson.mode === 'ar' ? <span lang="ar" dir="rtl">{lesson.title}</span> : <span lang="en" dir="ltr">{lesson.title}</span>}{lesson.titleAr && <span lang="ar" dir="rtl">{lesson.titleAr}</span>}</h2>;
}

function ReferenceCard({ lesson, open }: { lesson: Lesson; open: LessonsProps['open'] }) {
  const launch = (event: MouseEvent<HTMLButtonElement>) => open({ ...lesson.preset, doc: cloneDoc(lesson.preset.doc), handoffMode: 'fresh' }, event.currentTarget);
  return <article className="field-note" data-lesson={lesson.id}>
    {titleLines(lesson)}
    <p className="field-note-question" lang={lesson.mode === 'ar' ? 'ar' : 'en'} dir={lesson.mode === 'ar' ? 'rtl' : 'ltr'}>{lesson.question}</p>
    {lesson.prompt && <p className="field-note-question" lang="ar" dir="rtl">{lesson.prompt}</p>}
    <p className="field-note-task">{lesson.task}</p>
    <p className="field-note-watch"><strong>{lesson.mode === 'ar' ? 'راقبي' : 'What to watch'}</strong> {lesson.watchDetail}</p>
    {lesson.watchDetailAr && <p className="field-note-watch" lang="ar" dir="rtl">{lesson.watchDetailAr}</p>}
    <div className="field-note-actions">
      <button className="lesson-action" type="button" data-launch={lesson.id} onClick={launch}>{lesson.actionLabel || actionFallback[lesson.mode]}</button>
      <a className="reference-link" href={lesson.url} target="_blank" rel="noreferrer" aria-label={`View reference: ${lesson.title} — ${lesson.author}`}>View reference <span aria-hidden="true">↗</span></a>
    </div>
  </article>;
}

function MeemPositions() {
  const words = [
    <><mark>م</mark>َدَار</>,
    <>قَ<mark>م</mark>َر</>,
    <>عَلَ<mark>م</mark></>,
    <><mark>م</mark>ِلْح</>,
  ];
  return <aside className="meem-study" aria-label="Four positions of meem" lang="ar" dir="rtl">
    <p>راقبي مواضع الميم الأربعة داخل الكلمات كاملة</p>
    <div className="meem-words">{words.map((word, i) => <span className="meem-word" key={i}>{word}</span>)}</div>
  </aside>;
}

function MixSign({ open }: { open: LessonsProps['open'] }) {
  const initial = briefs.mix.doc;
  const [en, setEn] = useState(initial.en.text || 'Gate');
  const [ar, setAr] = useState(initial.ar.text || 'بوابة');
  const [code, setCode] = useState(initial.sign?.code || 'B-12');
  const [arrow, setArrow] = useState<SignArrow>(initial.sign?.arrow || 'right');
  const [order, setOrder] = useState<'en' | 'ar'>('en');
  const [covered, setCovered] = useState<'en' | 'ar' | null>(null);

  const sourceDoc = useMemo(() => cloneDoc(initial), [initial]);
  const workingDoc = useMemo(() => {
    const doc = cloneDoc(sourceDoc);
    doc.en.text = en;
    doc.ar.text = ar;
    doc.sign = { active: true, code, arrow };
    doc.inline = '';
    doc.layout = order === 'en' ? 'side' : 'stack';
    doc.cover = covered ?? 'none';
    return doc;
  }, [sourceDoc, en, ar, code, arrow, order, covered]);
  const resolved = resolveSign(workingDoc);
  const labels = resolved.order.map(script => ({ script, text: script === 'en' ? resolved.enLabel : resolved.arLabel })).filter(item => item.text);

  const handoff = (fresh: boolean, event: MouseEvent<HTMLButtonElement>) => {
    const doc = fresh ? cloneDoc(sourceDoc) : cloneDoc(workingDoc);
    const context = getLessonContext('mix-rta', 'mix');
    open({ ...context.preset, doc, baselineDoc: cloneDoc(sourceDoc), handoffMode: fresh ? 'fresh' : 'continue', lessonId: 'mix-rta', title: context.title, titleAr: context.titleAr, question: context.question, questionAr: context.questionAr, task: context.task, taskAr: context.taskAr, criterion: context.criterion, criterionAr: context.criterionAr, relevantControls: [...context.relevantControls] }, event.currentTarget);
  };

  return <section className="mix-sign-study" aria-labelledby="mix-sign-title">
    <header className="mix-sign-heading">
      <h2 id="mix-sign-title"><span lang="en" dir="ltr">One bilingual sign</span><span lang="ar" dir="rtl">لافتة بلغتين</span></h2>
      <p>Keep the code and physical arrow steady as you change the language order or cover a label.</p>
      <p lang="ar" dir="rtl">حافظي على ثبات الرمز والسهم مع تبديل ترتيب اللغتين أو تغطية إحداهما.</p>
    </header>
    <div className="mix-sign-work">
      <div className="mix-sign-fields">
        <label>English destination<input value={en} onChange={event => setEn(event.target.value)} /></label>
        <label lang="ar" dir="rtl">الوجهة بالعربية<input lang="ar" dir="rtl" value={ar} onChange={event => setAr(event.target.value)} /></label>
        <label>Code<input dir="ltr" value={code} onChange={event => setCode(event.target.value)} /></label>
        <label>Physical arrow<select value={arrow} onChange={event => setArrow(event.target.value as SignArrow)}><option value="right">Right →</option><option value="left">Left ←</option><option value="none">No arrow</option></select></label>
        <button type="button" className="lesson-action" aria-pressed={order === 'ar'} onClick={() => setOrder(value => value === 'en' ? 'ar' : 'en')}>Swap language order</button>
        <div className="cover-actions" aria-label="Cover a language"><span>Cover</span><button type="button" aria-pressed={covered === 'en'} onClick={() => setCovered(value => value === 'en' ? null : 'en')}>English</button><button type="button" aria-pressed={covered === 'ar'} onClick={() => setCovered(value => value === 'ar' ? null : 'ar')}>العربية</button></div>
      </div>
      <div className="sign-preview" role="img" aria-label={resolved.accessibleName}>
        <span className="sign-labels">{labels.map(({ script, text }) => <b key={script} lang={script} dir={script === 'ar' ? 'rtl' : 'ltr'}>{text}</b>)}</span>
        <b className="sign-destination" dir="ltr"><span>{resolved.code}</span>{resolved.arrowGlyph && <span aria-hidden="true">{resolved.arrowGlyph}</span>}</b>
      </div>
    </div>
    <div className="mix-sign-handoff">
      <button type="button" className="lesson-action" data-launch="mix-rta-continue" onClick={event => handoff(false, event)}>Continue with my sign</button>
      <button type="button" className="lesson-secondary" data-launch="mix-rta-original" onClick={event => handoff(true, event)}>Start original exercise</button>
    </div>
  </section>;
}

export function Lessons({ mode, open }: LessonsProps) {
  const routeLessons = lessons.filter(lesson => lesson.mode === mode);
  const broad = briefs[mode];
  const launchBroad = (event: MouseEvent<HTMLButtonElement>) => open({ ...broad, doc: cloneDoc(broad.doc), handoffMode: 'fresh' }, event.currentTarget);
  return <main className={`lessons-publication lessons-${mode}`}>
    <header className="lessons-intro">
      <p className="eyebrow">ORBIT FIELD NOTES</p>
      <h1><span lang="en" dir="ltr">Field notes</span><span lang="ar" dir="rtl">ملاحظات ميدانية</span></h1>
      {mode === 'ar' ? <MeemPositions /> : <p className="lessons-deck">A close look, one useful question, then a short experiment in the practice space.</p>}
    </header>
    {mode === 'mix' && <MixSign open={open} />}
    <section className="lesson-grid" aria-label="References and exercises">{routeLessons.map(lesson => <ReferenceCard key={lesson.id} lesson={lesson} open={open} />)}</section>
    <section className="broad-brief"><div><p className="eyebrow">STUDIO BRIEF</p><h2><span lang="en" dir="ltr">{broad.title}</span><span lang="ar" dir="rtl">{broad.titleAr}</span></h2><p>{broad.question}</p></div><button type="button" className="lesson-secondary" data-launch={`brief-${mode}`} onClick={launchBroad}>{mode === 'mix' ? 'Open the broader assignment' : 'Start original exercise'}</button></section>
  </main>;
}

export default Lessons;
