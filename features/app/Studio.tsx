import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  defaults,
  proofsEqual,
  type Clock,
  type Doc,
  type Editor,
  type Mode,
  type Pair,
} from '../../shared/model';
import { Edit, Effects } from '../edit/Edit';
import { Inspect } from '../inspect/Inspect';
import { getLessonContext, type LessonContext } from '../lessons/data';
import { Proof } from '../proof/Proof';

export type StudioView = 'split' | 'single' | 'overlay';

export interface StudioProps {
  mode: Mode;
  onModeChange: (mode: Mode) => void;
  pair: Pair;
  edit: (patch: Partial<Doc>) => void;
  act: (op: 'pin' | 'swap' | 'undo' | 'redo' | 'reset' | 'fail') => void;
  critique: (value: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  lessonContext: LessonContext;
  onOpenBroadBrief: () => void;
  onRegisterSvgs?: (svgs: SVGSVGElement[]) => void;
}

const SECONDARY_PANEL_KEY = 'orbit:secondary-panel';
const WIDE_BREAKPOINT = 1120;
const MOBILE_BREAKPOINT = 768;

function readSavedSecondaryTab(): 'glyphs' | 'fonts' | null {
  try {
    const val = localStorage.getItem(SECONDARY_PANEL_KEY);
    if (val === 'glyphs' || val === 'fonts') return val;
  } catch {
    /* ignore storage errors */
  }
  return null;
}

function saveSecondaryTab(tab: 'glyphs' | 'fonts' | null) {
  try {
    if (tab) localStorage.setItem(SECONDARY_PANEL_KEY, tab);
    else localStorage.removeItem(SECONDARY_PANEL_KEY);
  } catch {
    /* ignore storage errors */
  }
}

function handleTablistKeyDown(
  event: React.KeyboardEvent<HTMLElement>,
  tabs: readonly string[],
  current: string,
  onSelect: (next: string) => void,
) {
  const idx = tabs.indexOf(current);
  if (idx === -1) return;
  let nextIdx = -1;
  if (event.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
  else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
  else if (event.key === 'Home') nextIdx = 0;
  else if (event.key === 'End') nextIdx = tabs.length - 1;
  if (nextIdx === -1) return;
  event.preventDefault();
  const nextTab = tabs[nextIdx];
  onSelect(nextTab);
  const list = event.currentTarget;
  requestAnimationFrame(() => {
    const btn = list.querySelectorAll<HTMLElement>('[role="tab"]')[nextIdx];
    btn?.focus();
  });
}

function sealQuestion(doc: Doc, mode: Mode): string {
  if (mode === 'ar') {
    if (doc.ar.text.includes('وْ')) {
      return 'هل ما زال السكون فوق الواو واضحًا؟';
    }
    return 'حرّك ب نحو المركز. متى تصبح الحروف والمسافات أوضح؟';
  }
  if (mode === 'mix') {
    if (doc.ar.text.includes('وْ')) {
      return 'Move B toward the centre. When does the mark above و become easier to read?';
    }
    if (doc.en.text.toUpperCase().includes('WAVE')) {
      return 'Move B toward the centre. When does the opening inside the A stay clearest?';
    }
    return 'Move B toward the centre. When does the spacing between letters feel most balanced?';
  }
  if (doc.en.text.toUpperCase().includes('WAVE')) {
    return 'Move B toward the centre. When does the opening inside the A stay clearest?';
  }
  return 'Move B toward the centre. When does the spacing between letters feel most balanced?';
}

export function Studio({
  mode,
  onModeChange,
  pair,
  edit,
  act,
  critique,
  canUndo,
  canRedo,
  lessonContext,
  onOpenBroadBrief,
  onRegisterSvgs,
}: StudioProps) {
  const isRtl = mode === 'ar';
  const [script, setScript] = useState<'en' | 'ar'>(() => (mode === 'ar' ? 'ar' : 'en'));
  const [primaryTab, setPrimaryTab] = useState<'edit' | 'effects'>('edit');
  const [secondaryTab, setSecondaryTab] = useState<'glyphs' | 'fonts' | null>(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= WIDE_BREAKPOINT) return null;
    return readSavedSecondaryTab();
  });
  const [view, setView] = useState<StudioView>('split');
  const [blind, setBlind] = useState(false);
  const [showSmallCheck, setShowSmallCheck] = useState(false);
  const [zoom, setZoom] = useState<number>(1);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= MOBILE_BREAKPOINT : false,
  );
  const [mobileShowA, setMobileShowA] = useState(false);
  const [holdingA, setHoldingA] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<'edit' | 'effects' | 'glyphs' | 'fonts' | 'mode' | null>(null);
  const [clock, setClock] = useState<Clock>({ t: 0, playing: false, loop: true });
  const [stageSize, setStageSize] = useState({ width: 800, height: 500 });
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const sheetTriggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setScript(mode === 'ar' ? 'ar' : 'en');
  }, [mode]);

  // Responsive viewport & auto-collapse secondary panel at <= 1120px
  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      setIsMobile(w <= MOBILE_BREAKPOINT);
      if (w <= WIDE_BREAKPOINT) {
        setSecondaryTab(null);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // VisualViewport tracking for virtual keyboard on mobile
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setViewportHeight(vv.height);
    update();
    vv.addEventListener('resize', update);
    return () => vv.removeEventListener('resize', update);
  }, []);

  // ResizeObserver for Fit calculation (width + height)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setStageSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Register A & B SVG elements for PNG export
  useEffect(() => {
    if (!onRegisterSvgs || !stageRef.current) return;
    const svgs = Array.from(stageRef.current.querySelectorAll<SVGSVGElement>('svg.proof-svg'));
    if (svgs.length > 0) onRegisterSvgs(svgs);
  }, [onRegisterSvgs, pair.a, pair.b, view, isMobile, mobileShowA, holdingA]);

  // Escape & focus return for mobile sheet
  useEffect(() => {
    if (!mobileSheet) return;
    const frame = requestAnimationFrame(() => {
      const closeBtn = sheetRef.current?.querySelector<HTMLElement>('.sheet-close');
      closeBtn?.focus();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileSheet(null);
        requestAnimationFrame(() => sheetTriggerRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileSheet]);

  const openMobileSheet = (
    sheet: 'edit' | 'effects' | 'glyphs' | 'fonts' | 'mode',
    trigger: HTMLElement,
  ) => {
    sheetTriggerRef.current = trigger;
    setMobileSheet(sheet);
  };

  const closeMobileSheet = () => {
    setMobileSheet(null);
    requestAnimationFrame(() => sheetTriggerRef.current?.focus());
  };

  const toggleSecondaryTab = (tab: 'glyphs' | 'fonts') => {
    setSecondaryTab((prev) => {
      const next = prev === tab ? null : tab;
      saveSecondaryTab(next);
      return next;
    });
  };

  const tick = useCallback((patch: Partial<Clock>) => {
    setClock((prev) => ({ ...prev, ...patch }));
  }, []);

  const insert = useCallback(
    (s: string) => {
      const targetId = script === 'ar' ? 'ctl-text-ar' : 'ctl-text-en';
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLTextAreaElement && activeEl.id === targetId) {
        const start = activeEl.selectionStart ?? activeEl.value.length;
        const end = activeEl.selectionEnd ?? start;
        const nextText = activeEl.value.slice(0, start) + s + activeEl.value.slice(end);
        edit({ [script]: { ...pair.b[script], text: nextText } } as Partial<Doc>);
        requestAnimationFrame(() => {
          activeEl.selectionStart = activeEl.selectionEnd = start + s.length;
        });
        return;
      }
      edit({ [script]: { ...pair.b[script], text: pair.b[script].text + s } } as Partial<Doc>);
    },
    [edit, pair.b, script],
  );

  const editor: Editor = useMemo(
    () => ({
      d: pair.b,
      set: edit,
      script,
      setScript,
      insert,
      clock,
      tick,
    }),
    [pair.b, edit, script, insert, clock, tick],
  );

  const matched = useMemo(() => proofsEqual(pair.a, pair.b), [pair.a, pair.b]);
  const isSeal = pair.b.fx === 'seal';
  const radiusA = Math.round(pair.a.p.radius ?? defaults.radius);
  const radiusB = Math.round(pair.b.p.radius ?? defaults.radius);

  const activeLesson = useMemo(() => {
    if (lessonContext.id === pair.b.lesson || lessonContext.isBroadBrief) return lessonContext;
    return getLessonContext(pair.b.lesson, mode);
  }, [lessonContext, pair.b.lesson, mode]);

  const displayedQuestion = useMemo(() => {
    if (isSeal) return sealQuestion(pair.b, mode);
    if (mode === 'ar' && activeLesson.questionAr) return activeLesson.questionAr;
    return activeLesson.question;
  }, [isSeal, pair.b, mode, activeLesson]);

  const handleFit = () => {
    const isSealBox = pair.b.fx === 'seal';
    const baseW = isSealBox ? 200 : 480;
    const baseH = isSealBox ? 200 : 360;
    const cols = !isMobile && view === 'split' ? 2 : 1;
    const availW = Math.max(180, stageSize.width - (cols === 2 ? 48 : 24)) / cols;
    const availH = Math.max(160, stageSize.height - 64);
    const fitScale = Math.min(availW / baseW, availH / baseH);
    const clamped = Math.max(0.4, Math.min(2, Number(fitScale.toFixed(2))));
    setZoom(clamped);
  };

  const handleResetZoom = () => setZoom(1);

  const effectiveShowA = isMobile ? mobileShowA || holdingA : view === 'single' ? holdingA : true;
  const showingOnlyAOnMobile = isMobile && (mobileShowA || holdingA);

  const labelA = blind
    ? isRtl ? 'نموذج ١' : 'Sample 1'
    : isSeal
      ? isRtl ? `المرجع · ${radiusA}` : `Reference · ${radiusA}`
      : isRtl ? 'المرجع' : 'Reference';

  const labelB = blind
    ? isRtl ? 'نموذج ٢' : 'Sample 2'
    : isSeal
      ? isRtl ? `نسختك · ${radiusB}` : `Your version · ${radiusB}`
      : isRtl ? 'نسختك' : 'Your version';

  const renderPrimaryControl = () => {
    if (isSeal) {
      return (
        <div className="primary-lesson-control">
          <label className="primary-control-label" htmlFor="seal-radius">
            <span>{isRtl ? 'نصف القطر' : 'Radius'}</span>
            <output className="tabular-val" htmlFor="seal-radius">{radiusB}</output>
          </label>
          <input
            id="seal-radius"
            type="range"
            min={24}
            max={300}
            step={1}
            value={radiusB}
            aria-label={isRtl ? 'نصف قطر الشعار' : 'Seal radius'}
            onChange={(e) => {
              const val = Number(e.target.value);
              edit({
                p: {
                  ...pair.b.p,
                  radius: val,
                  topRadius: val,
                  bottomRadius: val,
                },
              });
            }}
          />
        </div>
      );
    }

    if (activeLesson.relevantControls.includes('figures')) {
      const isTabular = Boolean(pair.b.en.features?.tnum);
      return (
        <div className="primary-lesson-control">
          <span className="primary-control-label">{isRtl ? 'الأرقام' : 'Figures'}</span>
          <div className="seg-group" role="group" aria-label="Figure style">
            <button
              type="button"
              className={`seg-btn ${!isTabular ? 'is-active' : ''}`}
              aria-pressed={!isTabular}
              onClick={() =>
                edit({
                  en: {
                    ...pair.b.en,
                    features: { ...pair.b.en.features, pnum: 1, tnum: 0 },
                  },
                })
              }
            >
              Proportional
            </button>
            <button
              type="button"
              className={`seg-btn ${isTabular ? 'is-active' : ''}`}
              aria-pressed={isTabular}
              onClick={() =>
                edit({
                  en: {
                    ...pair.b.en,
                    features: { ...pair.b.en.features, pnum: 0, tnum: 1 },
                  },
                })
              }
            >
              Tabular
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  const studioStyle = viewportHeight
    ? ({ '--studio-vh': `${viewportHeight}px` } as React.CSSProperties)
    : undefined;

  return (
    <main
      id="main-content"
      className={`studio-shell ${secondaryTab ? 'has-secondary' : ''}`}
      lang={isRtl ? 'ar' : 'en'}
      dir={isRtl ? 'rtl' : 'ltr'}
      style={studioStyle}
    >
      {/* Left/Primary Edit & Treatments Panel (Desktop/Tablet) */}
      {!isMobile && (
        <aside className="studio-sidebar primary-sidebar" aria-label={isRtl ? 'أدوات التحرير' : 'Editor controls'}>
          <div
            className="panel-tablist"
            role="tablist"
            aria-label={isRtl ? 'أقسام التحرير' : 'Editor sections'}
            onKeyDown={(e) =>
              handleTablistKeyDown(e, ['edit', 'effects'], primaryTab, (t) =>
                setPrimaryTab(t as 'edit' | 'effects'),
              )
            }
          >
            <button
              type="button"
              role="tab"
              id="tab-edit"
              aria-selected={primaryTab === 'edit'}
              aria-controls="panel-edit"
              tabIndex={primaryTab === 'edit' ? 0 : -1}
              className="panel-tab"
              onClick={() => setPrimaryTab('edit')}
            >
              {isRtl ? 'تحرير' : 'Edit'}
            </button>
            <button
              type="button"
              role="tab"
              id="tab-effects"
              aria-selected={primaryTab === 'effects'}
              aria-controls="panel-effects"
              tabIndex={primaryTab === 'effects' ? 0 : -1}
              className="panel-tab"
              onClick={() => setPrimaryTab('effects')}
            >
              {isRtl ? 'المعالجات' : 'Treatments'}
            </button>
          </div>

          <div
            id="panel-edit"
            role="tabpanel"
            aria-labelledby="tab-edit"
            hidden={primaryTab !== 'edit'}
            className="sidebar-scroll"
          >
            {primaryTab === 'edit' && <Edit {...editor} activeLesson={activeLesson} />}
          </div>

          <div
            id="panel-effects"
            role="tabpanel"
            aria-labelledby="tab-effects"
            hidden={primaryTab !== 'effects'}
            className="sidebar-scroll"
          >
            {primaryTab === 'effects' && (
              <Effects
                {...editor}
                activeLesson={activeLesson}
                preview={(doc) => <Proof d={doc} />}
              />
            )}
          </div>
        </aside>
      )}

      {/* Center Proof Desk */}
      <section className="studio-desk" aria-label={isRtl ? 'مساحة المقارنة' : 'Comparison desk'}>
        {/* Lesson Context Banner */}
        <header className="lesson-banner">
          <div className="lesson-banner-main">
            <div className="lesson-heading-row">
              <h1 className="lesson-heading">
                {isSeal
                  ? isRtl
                    ? 'شعار دائري'
                    : 'Circular wordmark'
                  : isRtl && activeLesson.titleAr
                    ? activeLesson.titleAr
                    : activeLesson.title}
              </h1>
              {!activeLesson.isBroadBrief && (
                <button
                  type="button"
                  className="ghost-btn broad-brief-btn"
                  onClick={onOpenBroadBrief}
                >
                  {isRtl ? 'المهمة الأوسع' : 'Open broader brief'}
                </button>
              )}
            </div>

            {matched ? (
              <p className="match-banner" role="status" aria-live="polite">
                {isRtl
                  ? 'النسختان متطابقتان. حرّك ب للمقارنة من جديد.'
                  : 'The two proofs match. Move B to compare again.'}
              </p>
            ) : (
              <>
                <p className="lesson-question">{displayedQuestion}</p>
                {!isSeal && activeLesson.criterion && (
                  <p className="lesson-criterion">
                    {isRtl && activeLesson.criterionAr
                      ? activeLesson.criterionAr
                      : activeLesson.criterion}
                  </p>
                )}
              </>
            )}
          </div>

          {!isMobile && (
            <div className="desk-toolbar" role="toolbar" aria-label={isRtl ? 'أدوات العرض' : 'View controls'}>
              <div className="seg-group" role="group" aria-label="Mode">
                {(['en', 'ar', 'mix'] as Mode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`seg-btn ${mode === m ? 'is-active' : ''}`}
                    aria-pressed={mode === m}
                    onClick={() => onModeChange(m)}
                  >
                    {m === 'en' ? 'EN' : m === 'ar' ? 'AR' : 'MIX'}
                  </button>
                ))}
              </div>

              <div className="seg-group" role="group" aria-label="Comparison view">
                {(['split', 'single', 'overlay'] as StudioView[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    className={`seg-btn ${view === v ? 'is-active' : ''}`}
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                  >
                    {v === 'split' ? 'Split' : v === 'single' ? 'Single' : 'Overlay'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className={`ghost-btn ${blind ? 'is-active' : ''}`}
                aria-pressed={blind}
                onClick={() => setBlind((b) => !b)}
              >
                {isRtl ? 'اختبار أعمى' : 'Blind'}
              </button>

              <div className="seg-group" role="group" aria-label="Zoom">
                <button type="button" className="seg-btn" onClick={handleFit}>
                  Fit
                </button>
                <button
                  type="button"
                  className={`seg-btn ${zoom === 1 ? 'is-active' : ''}`}
                  onClick={handleResetZoom}
                >
                  100%
                </button>
                <button
                  type="button"
                  className="seg-btn"
                  aria-label="Zoom out"
                  onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}
                >
                  −
                </button>
                <button
                  type="button"
                  className="seg-btn"
                  aria-label="Zoom in"
                  onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
                >
                  +
                </button>
              </div>

              <div className="seg-group" role="group" aria-label="Inspector panels">
                <button
                  type="button"
                  className={`seg-btn ${secondaryTab === 'glyphs' ? 'is-active' : ''}`}
                  aria-pressed={secondaryTab === 'glyphs'}
                  onClick={() => toggleSecondaryTab('glyphs')}
                >
                  {isRtl ? 'المحارف' : 'Glyphs'}
                </button>
                <button
                  type="button"
                  className={`seg-btn ${secondaryTab === 'fonts' ? 'is-active' : ''}`}
                  aria-pressed={secondaryTab === 'fonts'}
                  onClick={() => toggleSecondaryTab('fonts')}
                >
                  {isRtl ? 'الخطوط' : 'Fonts'}
                </button>
              </div>
            </div>
          )}
        </header>

        {/* Live Proof Surface + Primary Control */}
        <div
          ref={stageRef}
          className={`proof-stage view-${isMobile ? 'mobile' : view} ${isSeal ? 'is-seal' : ''}`}
        >
          <div className="proof-canvas-wrap" style={{ '--proof-zoom': zoom } as React.CSSProperties}>
            {isMobile ? (
              <div className="mobile-proof-single">
                {showingOnlyAOnMobile ? (
                  <div id="proof-a" className="proof-card">
                    <div className="proof-card-head">
                      <span className="proof-label">{labelA}</span>
                    </div>
                    <div className="proof-frame">
                      <Proof d={pair.a} t={clock.t} />
                    </div>
                  </div>
                ) : (
                  <div id="proof-b" className="proof-card is-working">
                    <div className="proof-card-head">
                      <span className="proof-label">{labelB}</span>
                    </div>
                    <div className="proof-frame">
                      <Proof d={pair.b} t={clock.t} />
                    </div>
                  </div>
                )}
              </div>
            ) : view === 'overlay' ? (
              <div className="proof-overlay-stack">
                <div id="proof-a" className="proof-card overlay-base">
                  <div className="proof-card-head">
                    <span className="proof-label">{labelA}</span>
                  </div>
                  <div className="proof-frame">
                    <Proof d={pair.a} t={clock.t} />
                  </div>
                </div>
                <div id="proof-b" className="proof-card overlay-top">
                  <div className="proof-card-head">
                    <span className="proof-label">{labelB}</span>
                  </div>
                  <div className="proof-frame">
                    <Proof d={pair.b} t={clock.t} />
                  </div>
                </div>
              </div>
            ) : (
              <div className={`proof-pair ${view === 'single' ? 'is-single' : 'is-split'}`}>
                {view === 'split' && (
                  <div id="proof-a" className="proof-card">
                    <div className="proof-card-head">
                      <span className="proof-label">{labelA}</span>
                    </div>
                    <div className="proof-frame">
                      <Proof d={pair.a} t={clock.t} />
                    </div>
                  </div>
                )}

                {view === 'split' && <div className="proof-divider" aria-hidden="true" />}

                {view === 'single' && effectiveShowA && holdingA ? (
                  <div id="proof-a" className="proof-card">
                    <div className="proof-card-head">
                      <span className="proof-label">{labelA}</span>
                    </div>
                    <div className="proof-frame">
                      <Proof d={pair.a} t={clock.t} />
                    </div>
                  </div>
                ) : (
                  <div id="proof-b" className="proof-card is-working">
                    <div className="proof-card-head">
                      <span className="proof-label">{labelB}</span>
                    </div>
                    <div className="proof-frame">
                      <Proof d={pair.b} t={clock.t} />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Primary Lesson Control + Mobile A/B Controls */}
          <div className="stage-controls-bar">
            {renderPrimaryControl()}

            {isMobile && (
              <div className="mobile-ab-controls">
                <button
                  type="button"
                  className={`seg-btn ${mobileShowA ? 'is-active' : ''}`}
                  aria-pressed={mobileShowA}
                  onClick={() => setMobileShowA((v) => !v)}
                >
                  {mobileShowA ? 'Showing A · Show B' : 'A / B'}
                </button>
                <button
                  type="button"
                  className={`seg-btn ${holdingA ? 'is-active' : ''}`}
                  aria-pressed={holdingA}
                  onPointerDown={() => setHoldingA(true)}
                  onPointerUp={() => setHoldingA(false)}
                  onPointerCancel={() => setHoldingA(false)}
                  onPointerLeave={() => setHoldingA(false)}
                  onKeyDown={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      e.preventDefault();
                      setHoldingA((v) => !v);
                    }
                  }}
                >
                  Hold for A
                </button>
              </div>
            )}

            {!isMobile && (
              <div className="stage-quick-actions">
                {view === 'single' && (
                  <button
                    type="button"
                    className={`ghost-btn ${holdingA ? 'is-active' : ''}`}
                    aria-pressed={holdingA}
                    onPointerDown={() => setHoldingA(true)}
                    onPointerUp={() => setHoldingA(false)}
                    onPointerCancel={() => setHoldingA(false)}
                    onKeyDown={(e) => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault();
                        setHoldingA((v) => !v);
                      }
                    }}
                  >
                    Hold for A
                  </button>
                )}
                <button type="button" className="ghost-btn" disabled={!canUndo} onClick={() => act('undo')}>
                  {isRtl ? 'تراجع' : 'Undo'}
                </button>
                <button type="button" className="ghost-btn" disabled={!canRedo} onClick={() => act('redo')}>
                  {isRtl ? 'إعادة' : 'Redo'}
                </button>
                <button type="button" className="ghost-btn" onClick={() => act('pin')}>
                  {isRtl ? 'تثبيت ب كمرجع' : 'Pin B as A'}
                </button>
                <button type="button" className="ghost-btn" onClick={() => act('swap')}>
                  {isRtl ? 'تبديل' : 'Swap'}
                </button>
                <button
                  type="button"
                  className={`ghost-btn ${showSmallCheck ? 'is-active' : ''}`}
                  aria-pressed={showSmallCheck}
                  onClick={() => setShowSmallCheck((v) => !v)}
                >
                  {isRtl ? 'فحص الحجم الصغير' : '64px / 240px check'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Optional 64px / 240px Small-Size Check */}
        {showSmallCheck && (
          <section className="small-check-strip" aria-label="Small-size check">
            <div className="small-check-item">
              <span className="small-check-label">64 px · A</span>
              <div className="small-check-box is-64"><Proof d={pair.a} /></div>
            </div>
            <div className="small-check-item">
              <span className="small-check-label">64 px · B</span>
              <div className="small-check-box is-64"><Proof d={pair.b} /></div>
            </div>
            <div className="small-check-item">
              <span className="small-check-label">240 px · A</span>
              <div className="small-check-box is-240"><Proof d={pair.a} /></div>
            </div>
            <div className="small-check-item">
              <span className="small-check-label">240 px · B</span>
              <div className="small-check-box is-240"><Proof d={pair.b} /></div>
            </div>
          </section>
        )}

        {/* Optional Observation (single sentence, never compulsory) */}
        {!isMobile && (
          <div className="observation-bar">
            <label htmlFor="studio-observation" className="observation-label">
              {isRtl ? 'ملاحظة (اختيارية)' : 'Observation (optional)'}
            </label>
            <input
              id="studio-observation"
              type="text"
              className="observation-input"
              value={pair.critique}
              placeholder={
                isRtl
                  ? 'اكتب جملة واحدة عمّا لاحظته…'
                  : 'One sentence on what changed legibility…'
              }
              onChange={(e) => critique(e.target.value)}
            />
          </div>
        )}

        {/* Mobile Bottom Sheet Triggers */}
        {isMobile && (
          <nav className="mobile-sheet-bar" aria-label="Studio tools">
            <button
              type="button"
              className="sheet-trigger"
              onClick={(e) => openMobileSheet('edit', e.currentTarget)}
            >
              Controls
            </button>
            <button
              type="button"
              className="sheet-trigger"
              onClick={(e) => openMobileSheet('effects', e.currentTarget)}
            >
              Treatments
            </button>
            <button
              type="button"
              className="sheet-trigger"
              onClick={(e) => openMobileSheet('glyphs', e.currentTarget)}
            >
              Glyphs
            </button>
            <button
              type="button"
              className="sheet-trigger"
              onClick={(e) => openMobileSheet('fonts', e.currentTarget)}
            >
              Fonts
            </button>
            <button
              type="button"
              className="sheet-trigger"
              onClick={(e) => openMobileSheet('mode', e.currentTarget)}
            >
              Mode · {mode.toUpperCase()}
            </button>
          </nav>
        )}
      </section>

      {/* On-Demand Secondary Panel (Glyphs / Fonts) */}
      {!isMobile && secondaryTab && (
        <aside className="studio-sidebar secondary-sidebar" aria-label="Glyphs and fonts inspector">
          <div className="secondary-head">
            <div
              className="panel-tablist"
              role="tablist"
              aria-label="Inspector sections"
              onKeyDown={(e) =>
                handleTablistKeyDown(e, ['glyphs', 'fonts'], secondaryTab, (t) => {
                  const next = t as 'glyphs' | 'fonts';
                  setSecondaryTab(next);
                  saveSecondaryTab(next);
                })
              }
            >
              <button
                type="button"
                role="tab"
                aria-selected={secondaryTab === 'glyphs'}
                tabIndex={secondaryTab === 'glyphs' ? 0 : -1}
                className="panel-tab"
                onClick={() => {
                  setSecondaryTab('glyphs');
                  saveSecondaryTab('glyphs');
                }}
              >
                {isRtl ? 'المحارف' : 'Glyphs'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={secondaryTab === 'fonts'}
                tabIndex={secondaryTab === 'fonts' ? 0 : -1}
                className="panel-tab"
                onClick={() => {
                  setSecondaryTab('fonts');
                  saveSecondaryTab('fonts');
                }}
              >
                {isRtl ? 'الخطوط' : 'Fonts'}
              </button>
            </div>
            <button
              type="button"
              className="ghost-btn"
              aria-label="Close inspector panel"
              onClick={() => {
                setSecondaryTab(null);
                saveSecondaryTab(null);
              }}
            >
              ×
            </button>
          </div>
          <div className="sidebar-scroll">
            <Inspect key={secondaryTab} e={editor} initialTab={secondaryTab} />
          </div>
        </aside>
      )}

      {/* Mobile Reachable Sheet */}
      {isMobile && mobileSheet && (
        <div
          className="mobile-sheet-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeMobileSheet();
          }}
        >
          <div
            ref={sheetRef}
            className="mobile-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={`Studio ${mobileSheet}`}
          >
            <div className="mobile-sheet-head">
              <strong>
                {mobileSheet === 'edit'
                  ? 'Controls'
                  : mobileSheet === 'effects'
                    ? 'Treatments'
                    : mobileSheet === 'glyphs'
                      ? 'Glyphs'
                      : mobileSheet === 'fonts'
                        ? 'Fonts'
                        : 'Mode & Zoom'}
              </strong>
              <button
                type="button"
                className="ghost-btn sheet-close"
                aria-label="Close"
                onClick={closeMobileSheet}
              >
                Close
              </button>
            </div>
            <div className="mobile-sheet-body">
              {mobileSheet === 'edit' && <Edit {...editor} activeLesson={activeLesson} />}
              {mobileSheet === 'effects' && (
                <Effects {...editor} activeLesson={activeLesson} preview={(doc) => <Proof d={doc} />} />
              )}
              {mobileSheet === 'glyphs' && <Inspect key="m-glyphs" e={editor} initialTab="glyphs" />}
              {mobileSheet === 'fonts' && <Inspect key="m-fonts" e={editor} initialTab="fonts" />}
              {mobileSheet === 'mode' && (
                <div className="mobile-mode-sheet">
                  <div className="field">
                    <span className="ctl-label">Script mode</span>
                    <div className="seg-group">
                      {(['en', 'ar', 'mix'] as Mode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          className={`seg-btn ${mode === m ? 'is-active' : ''}`}
                          onClick={() => {
                            onModeChange(m);
                            closeMobileSheet();
                          }}
                        >
                          {m === 'en' ? 'English' : m === 'ar' ? 'العربية' : 'Mixed'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="field">
                    <span className="ctl-label">Zoom</span>
                    <div className="seg-group">
                      <button type="button" className="seg-btn" onClick={handleFit}>Fit</button>
                      <button type="button" className="seg-btn" onClick={handleResetZoom}>100%</button>
                    </div>
                  </div>
                  <div className="field">
                    <span className="ctl-label">Quick actions</span>
                    <div className="seg-group">
                      <button type="button" className="seg-btn" disabled={!canUndo} onClick={() => act('undo')}>Undo</button>
                      <button type="button" className="seg-btn" disabled={!canRedo} onClick={() => act('redo')}>Redo</button>
                      <button type="button" className="seg-btn" onClick={() => act('pin')}>Pin B as A</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
