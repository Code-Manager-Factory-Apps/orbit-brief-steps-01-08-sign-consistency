import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  download,
  names as listSavedNames,
  read as readProjectFile,
  remove as removeSavedProject,
  reopen as reopenSavedProject,
  save as saveProject,
} from '../../shared/archive';
import { useProject } from '../../shared/history';
import { type Mode, type Pair, type Preset } from '../../shared/model';
import { getLessonContext, type LessonContext } from '../lessons/data';
import { Lessons } from '../lessons/Lessons';
import { Studio } from './Studio';
import './app.css';

type Route = 'lab' | 'en' | 'ar' | 'mix';

interface ReturnContext {
  route: 'en' | 'ar' | 'mix';
  launchId?: string;
}

const STUDIO_MODE_KEY = 'orbit:studio-mode';
const DRAFT_PREFIX = 'orbit:draft:';
const LESSON_META_PREFIX = 'orbit:active-lesson:';
const RETURN_CONTEXT_KEY = 'orbit:return-context';

function parseRoute(pathname: string): Route {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/en' || clean.endsWith('/en')) return 'en';
  if (clean === '/ar' || clean.endsWith('/ar')) return 'ar';
  if (clean === '/mix' || clean.endsWith('/mix')) return 'mix';
  return 'lab';
}

function routePath(route: Route): string {
  return route === 'lab' ? '/lab/' : `/${route}/`;
}

function readStoredMode(): Mode {
  try {
    const val = localStorage.getItem(STUDIO_MODE_KEY);
    if (val === 'en' || val === 'ar' || val === 'mix') return val;
  } catch {
    /* ignore */
  }
  return 'mix';
}

function readStoredLesson(mode: Mode): LessonContext | null {
  try {
    const raw = sessionStorage.getItem(`${LESSON_META_PREFIX}${mode}`);
    if (raw) return JSON.parse(raw) as LessonContext;
  } catch {
    /* ignore */
  }
  return null;
}

function storeLesson(mode: Mode, ctx: LessonContext | null) {
  try {
    if (ctx) sessionStorage.setItem(`${LESSON_META_PREFIX}${mode}`, JSON.stringify(ctx));
    else sessionStorage.removeItem(`${LESSON_META_PREFIX}${mode}`);
  } catch {
    /* ignore */
  }
}

function readReturnContext(): ReturnContext | null {
  try {
    const raw = sessionStorage.getItem(RETURN_CONTEXT_KEY);
    if (raw) return JSON.parse(raw) as ReturnContext;
  } catch {
    /* ignore */
  }
  return null;
}

function storeReturnContext(ctx: ReturnContext | null) {
  try {
    if (ctx) sessionStorage.setItem(RETURN_CONTEXT_KEY, JSON.stringify(ctx));
    else sessionStorage.removeItem(RETURN_CONTEXT_KEY);
  } catch {
    /* ignore */
  }
}

export function App() {
  const [route, setRoute] = useState<Route>(() =>
    typeof window !== 'undefined' ? parseRoute(window.location.pathname) : 'lab',
  );
  const [studioMode, setStudioMode] = useState<Mode>(() => readStoredMode());
  const { pair, edit, load, act, critique, canUndo, canRedo, isDirty, markSaved, persistError } =
    useProject(studioMode);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  const [lessonMeta, setLessonMeta] = useState<LessonContext | null>(() =>
    readStoredLesson(studioMode),
  );
  const [returnContext, setReturnContext] = useState<ReturnContext | null>(() =>
    readReturnContext(),
  );
  const [pendingFocusLaunchId, setPendingFocusLaunchId] = useState<string | null>(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [modal, setModal] = useState<'save' | 'export' | null>(null);
  const [savedNames, setSavedNames] = useState<string[]>([]);
  const [saveName, setSaveName] = useState('');
  const [archiveStatus, setArchiveStatus] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [pendingNavAction, setPendingNavAction] = useState<(() => void) | null>(null);

  const svgsRef = useRef<SVGSVGElement[]>([]);
  const modalTriggerRef = useRef<HTMLElement | null>(null);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const modalDialogRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  const activeLesson = useMemo<LessonContext>(() => {
    if (lessonMeta && lessonMeta.mode === studioMode) {
      if (lessonMeta.isBroadBrief || lessonMeta.id === pair.b.lesson) return lessonMeta;
    }
    return getLessonContext(pair.b.lesson || 'circular-wordmark', studioMode);
  }, [lessonMeta, studioMode, pair.b.lesson]);

  const exerciseTitle = useMemo(() => {
    if (pair.b.fx === 'seal') {
      return studioMode === 'ar' ? 'شعار دائري' : 'Circular wordmark';
    }
    return studioMode === 'ar' && activeLesson.titleAr
      ? activeLesson.titleAr
      : activeLesson.title;
  }, [pair.b.fx, studioMode, activeLesson]);

  // Sync <html lang/dir> and unique document.title
  useEffect(() => {
    const html = document.documentElement;
    if (route === 'en') {
      html.lang = 'en';
      html.dir = 'ltr';
      document.title = 'English Field Notes — ORBIT | مَدَار';
    } else if (route === 'ar') {
      html.lang = 'ar';
      html.dir = 'rtl';
      document.title = 'ملاحظات عربية — ORBIT | مَدَار';
    } else if (route === 'mix') {
      html.lang = 'en';
      html.dir = 'ltr';
      document.title = 'Mixed Script Field Notes — ORBIT | مَدَار';
    } else {
      html.lang = studioMode === 'ar' ? 'ar' : 'en';
      html.dir = studioMode === 'ar' ? 'rtl' : 'ltr';
      document.title = `${exerciseTitle} — Practice Space — ORBIT | مَدَار`;
    }
  }, [route, studioMode, exerciseTitle]);

  // Persist studioMode
  useEffect(() => {
    try {
      localStorage.setItem(STUDIO_MODE_KEY, studioMode);
    } catch {
      /* ignore */
    }
    setLessonMeta(readStoredLesson(studioMode));
  }, [studioMode]);

  // Handle browser Back/Forward
  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Unsaved-edits guard on tab close / reload
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (route === 'lab' && (isDirty || Boolean(persistError) || Boolean(storageWarning))) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [route, isDirty, persistError, storageWarning]);

  // Focus return when returning to a resource page
  useEffect(() => {
    if (route === 'lab' || !pendingFocusLaunchId) return;
    const id = pendingFocusLaunchId;
    setPendingFocusLaunchId(null);
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(`[data-launch="${CSS.escape(id)}"]`);
      target?.focus();
    });
  }, [route, pendingFocusLaunchId]);

  // Escape & focus management for dialogs
  useEffect(() => {
    if (!modal) return;
    const frame = requestAnimationFrame(() => {
      const first = modalDialogRef.current?.querySelector<HTMLElement>(
        'input, button, [href], select, textarea',
      );
      first?.focus();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setModal(null);
        requestAnimationFrame(() => modalTriggerRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKey);
    };
  }, [modal]);

  // Escape for mobile nav menu
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const frame = requestAnimationFrame(() => {
      const first = mobileMenuRef.current?.querySelector<HTMLElement>('a, button');
      first?.focus();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileMenuOpen(false);
        requestAnimationFrame(() => mobileMenuTriggerRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileMenuOpen]);

  const commitNavigate = useCallback((nextRoute: Route) => {
    setMobileMenuOpen(false);
    const targetPath = routePath(nextRoute);
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    setRoute(nextRoute);
  }, []);

  const navigateWithGuard = useCallback(
    (action: () => void) => {
      if (route === 'lab' && isDirty) {
        setPendingNavAction(() => action);
        return;
      }
      action();
    },
    [route, isDirty],
  );

  const openLesson = useCallback(
    (preset: Preset, trigger?: HTMLElement) => {
      const launchId = trigger?.getAttribute('data-launch') ?? undefined;
      const originRoute = route !== 'lab' ? route : returnContext?.route;

      const execute = () => {
        const targetMode = preset.doc.mode;
        const baseA = structuredClone(preset.baselineDoc ?? preset.doc);
        const workB = structuredClone(preset.doc);

        if (workB.lesson === 'circular-wordmark' && preset.handoffMode !== 'continue') {
          baseA.p.radius = baseA.p.topRadius = baseA.p.bottomRadius = 55;
          workB.p.radius = workB.p.topRadius = workB.p.bottomRadius = 75;
        }

        const nextPair: Pair = { a: baseA, b: workB, critique: '' };
        const baseCtx = getLessonContext(preset.lessonId || workB.lesson || 'circular-wordmark', targetMode);
        const ctx: LessonContext = {
          ...baseCtx,
          title: preset.title ?? baseCtx.title,
          titleAr: preset.titleAr ?? baseCtx.titleAr,
          question: preset.question ?? baseCtx.question,
          questionAr: preset.questionAr ?? baseCtx.questionAr,
          task: preset.task ?? baseCtx.task,
          taskAr: preset.taskAr ?? baseCtx.taskAr,
          criterion: preset.criterion ?? baseCtx.criterion,
          criterionAr: preset.criterionAr ?? baseCtx.criterionAr,
          relevantControls: preset.relevantControls ?? baseCtx.relevantControls,
          preset: { ...baseCtx.preset, ...preset },
        };

        storeLesson(targetMode, ctx);
        setLessonMeta(ctx);

        if (originRoute) {
          const ret: ReturnContext = { route: originRoute, launchId };
          storeReturnContext(ret);
          setReturnContext(ret);
        }

        try {
          localStorage.setItem(`${DRAFT_PREFIX}${targetMode}`, JSON.stringify(nextPair));
          setStorageWarning(null);
        } catch (err) {
          const detail = err instanceof Error ? err.message : String(err);
          setStorageWarning(
            `Draft could not be saved to browser storage (${detail}). Download a JSON project to keep your edits.`,
          );
        }

        if (targetMode === studioMode) {
          load(nextPair);
        } else {
          setStudioMode(targetMode);
        }

        commitNavigate('lab');
      };

      navigateWithGuard(execute);
    },
    [route, returnContext, studioMode, load, commitNavigate, navigateWithGuard],
  );

  const handleOpenBroadBrief = useCallback(() => {
    const ctx = getLessonContext(`brief-${studioMode}`, studioMode);
    const execute = () => {
      const a = structuredClone(ctx.preset.doc);
      const b = structuredClone(ctx.preset.doc);
      storeLesson(studioMode, ctx);
      setLessonMeta(ctx);
      load({ a, b, critique: '' });
    };
    navigateWithGuard(execute);
  }, [studioMode, load, navigateWithGuard]);

  const handleBackToResource = () => {
    if (!returnContext) return;
    navigateWithGuard(() => {
      setPendingFocusLaunchId(returnContext.launchId ?? null);
      commitNavigate(returnContext.route);
    });
  };

  const openModal = async (kind: 'save' | 'export', trigger: HTMLElement) => {
    modalTriggerRef.current = trigger;
    setArchiveStatus(null);
    setArchiveError(null);
    setModal(kind);
    if (kind === 'save' || kind === 'export') {
      try {
        const list = await listSavedNames();
        setSavedNames(list);
      } catch {
        setSavedNames([]);
      }
    }
  };

  const closeModal = () => {
    setModal(null);
    requestAnimationFrame(() => modalTriggerRef.current?.focus());
  };

  const handleSaveVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    setArchiveStatus(null);
    setArchiveError(null);
    const name = saveName.trim() || `${exerciseTitle} (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
    try {
      await saveProject(name, pair);
      markSaved();
      setSaveName('');
      setSavedNames(await listSavedNames());
      setArchiveStatus(`Saved “${name}”.`);
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleReopenSaved = async (name: string) => {
    setArchiveStatus(null);
    setArchiveError(null);
    try {
      const loaded = await reopenSavedProject(name);
      if (loaded.b.mode !== studioMode) {
        localStorage.setItem(`${DRAFT_PREFIX}${loaded.b.mode}`, JSON.stringify(loaded));
        setStudioMode(loaded.b.mode);
      } else {
        load(loaded);
      }
      setArchiveStatus(`Loaded “${name}”.`);
      closeModal();
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteSaved = async (name: string) => {
    setArchiveError(null);
    try {
      await removeSavedProject(name);
      setSavedNames(await listSavedNames());
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDownload = async (kind: 'png' | 'txt' | 'json') => {
    setArchiveStatus(null);
    setArchiveError(null);
    try {
      await download(kind, pair, svgsRef.current);
      setArchiveStatus(`Exported ${kind.toUpperCase()}.`);
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setArchiveStatus(null);
    setArchiveError(null);
    try {
      const imported = await readProjectFile(file);
      if (imported.b.mode !== studioMode) {
        localStorage.setItem(`${DRAFT_PREFIX}${imported.b.mode}`, JSON.stringify(imported));
        setStudioMode(imported.b.mode);
      } else {
        load(imported);
      }
      setArchiveStatus(`Imported “${file.name}”.`);
      closeModal();
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleModeChange = (nextMode: Mode) => {
    if (nextMode === studioMode) return;
    navigateWithGuard(() => {
      setStudioMode(nextMode);
    });
  };

  const isArPage = route === 'ar' || (route === 'lab' && studioMode === 'ar');

  return (
    <div className="app-root">
      <a className="skip-link" href="#main-content">
        {isArPage ? 'تخطي إلى المحتوى' : 'Skip to content'}
      </a>

      <header className="app-header">
        <div className="header-start">
          <a
            href="/lab/"
            className="brand-mark"
            onClick={(e) => {
              e.preventDefault();
              navigateWithGuard(() => commitNavigate('lab'));
            }}
          >
            <span>ORBIT</span>
            <span className="brand-sep" aria-hidden="true">|</span>
            <span lang="ar" dir="rtl">مَدَار</span>
          </a>

          <nav className="resource-nav" aria-label="Primary">
            <a
              href="/lab/"
              className={`nav-link ${route === 'lab' ? 'is-current' : ''}`}
              aria-current={route === 'lab' ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                navigateWithGuard(() => commitNavigate('lab'));
              }}
            >
              Practice Space
            </a>
            <a
              href="/en/"
              className={`nav-link ${route === 'en' ? 'is-current' : ''}`}
              aria-current={route === 'en' ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                navigateWithGuard(() => commitNavigate('en'));
              }}
            >
              English
            </a>
            <a
              href="/ar/"
              lang="ar"
              dir="rtl"
              className={`nav-link ${route === 'ar' ? 'is-current' : ''}`}
              aria-current={route === 'ar' ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                navigateWithGuard(() => commitNavigate('ar'));
              }}
            >
              العربية
            </a>
            <a
              href="/mix/"
              className={`nav-link ${route === 'mix' ? 'is-current' : ''}`}
              aria-current={route === 'mix' ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                navigateWithGuard(() => commitNavigate('mix'));
              }}
            >
              Mixed
            </a>
          </nav>

          <button
            ref={mobileMenuTriggerRef}
            type="button"
            className="mobile-menu-btn"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-resource-menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            Menu
          </button>
        </div>

        {route === 'lab' && (
          <div className="header-end">
            {returnContext && (
              <button
                type="button"
                className="ghost-btn header-back-btn"
                onClick={handleBackToResource}
              >
                {isArPage ? 'العودة إلى المرجع' : 'Back to resource'}
              </button>
            )}
            <span className="header-exercise" title={exerciseTitle}>
              {exerciseTitle}
            </span>
            <button
              type="button"
              className="header-action-btn"
              onClick={(e) => void openModal('save', e.currentTarget)}
            >
              {isArPage ? 'حفظ نسخة' : 'Save version'}
            </button>
            <button
              type="button"
              className="header-action-btn is-primary"
              onClick={(e) => void openModal('export', e.currentTarget)}
            >
              {isArPage ? 'تصدير' : 'Export'}
            </button>
          </div>
        )}
      </header>

      {mobileMenuOpen && (
        <div
          id="mobile-resource-menu"
          ref={mobileMenuRef}
          className="mobile-resource-menu"
          role="dialog"
          aria-label="Resources"
        >
          <a
            href="/lab/"
            className={`nav-link ${route === 'lab' ? 'is-current' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              navigateWithGuard(() => commitNavigate('lab'));
            }}
          >
            Practice Space
          </a>
          <a
            href="/en/"
            className={`nav-link ${route === 'en' ? 'is-current' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              navigateWithGuard(() => commitNavigate('en'));
            }}
          >
            English
          </a>
          <a
            href="/ar/"
            lang="ar"
            dir="rtl"
            className={`nav-link ${route === 'ar' ? 'is-current' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              navigateWithGuard(() => commitNavigate('ar'));
            }}
          >
            العربية
          </a>
          <a
            href="/mix/"
            className={`nav-link ${route === 'mix' ? 'is-current' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              navigateWithGuard(() => commitNavigate('mix'));
            }}
          >
            Mixed
          </a>
        </div>
      )}

      {route === 'lab' && (persistError || storageWarning) && (
        <div className="persist-alert-banner" role="alert">
          <span>
            {isArPage
              ? 'تعذر حفظ المسودة في تخزين المتصفح. نزّلي نسخة JSON للاحتفاظ بتعديلاتك.'
              : (persistError || storageWarning)}
          </span>
          <button
            type="button"
            className="header-action-btn is-primary"
            onClick={() => void handleDownload('json')}
          >
            {isArPage ? 'تنزيل نسخة JSON' : 'Download JSON backup'}
          </button>
        </div>
      )}

      {route === 'lab' ? (
        <Studio
          mode={studioMode}
          onModeChange={handleModeChange}
          pair={pair}
          edit={edit}
          act={act}
          critique={critique}
          canUndo={canUndo}
          canRedo={canRedo}
          lessonContext={activeLesson}
          onOpenBroadBrief={handleOpenBroadBrief}
          onRegisterSvgs={(svgs) => {
            svgsRef.current = svgs;
          }}
        />
      ) : (
        <div id="main-content" tabIndex={-1}>
          <Lessons mode={route} open={openLesson} />
        </div>
      )}

      {/* Save / Archive & Export / Import Dialog */}
      {modal && (
        <div
          className="app-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            ref={modalDialogRef}
            className="app-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="app-modal-title"
          >
            <div className="app-modal-head">
              <h2 id="app-modal-title">
                {modal === 'save' ? 'Save & Versions' : 'Export & Import'}
              </h2>
              <button type="button" className="ghost-btn" onClick={closeModal}>
                Close
              </button>
            </div>

            {archiveStatus && (
              <p className="modal-status" role="status">
                {archiveStatus}
              </p>
            )}
            {archiveError && (
              <p className="modal-error" role="alert">
                {archiveError}
              </p>
            )}

            {modal === 'save' ? (
              <div className="modal-body">
                <form className="save-form" onSubmit={(e) => void handleSaveVersion(e)}>
                  <label htmlFor="save-version-name">Version name</label>
                  <div className="save-form-row">
                    <input
                      id="save-version-name"
                      type="text"
                      value={saveName}
                      placeholder={exerciseTitle}
                      onChange={(e) => setSaveName(e.target.value)}
                    />
                    <button type="submit" className="header-action-btn is-primary">
                      Save
                    </button>
                  </div>
                </form>

                <div className="saved-list-block">
                  <h3>Saved versions</h3>
                  {savedNames.length === 0 ? (
                    <p className="ctl-note">No saved versions yet.</p>
                  ) : (
                    <ul className="saved-list">
                      {savedNames.map((name) => (
                        <li key={name} className="saved-item">
                          <span className="saved-item-name">{name}</span>
                          <div className="saved-item-actions">
                            <button
                              type="button"
                              className="ghost-btn"
                              onClick={() => void handleReopenSaved(name)}
                            >
                              Open
                            </button>
                            <button
                              type="button"
                              className="ghost-btn"
                              onClick={() => void handleDeleteSaved(name)}
                            >
                              Delete
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <div className="modal-body">
                <div className="export-actions">
                  <button
                    type="button"
                    className="header-action-btn is-primary"
                    onClick={() => void handleDownload('png')}
                  >
                    Download PNG
                  </button>
                  <button
                    type="button"
                    className="header-action-btn"
                    onClick={() => void handleDownload('txt')}
                  >
                    Download TXT transcript
                  </button>
                  <button
                    type="button"
                    className="header-action-btn"
                    onClick={() => void handleDownload('json')}
                  >
                    Download JSON project
                  </button>
                </div>

                <div className="import-block">
                  <label htmlFor="import-json-file" className="ctl-label">
                    Import JSON project
                  </label>
                  <input
                    id="import-json-file"
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => void handleImportJson(e)}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Unsaved Edits Guard Dialog */}
      {pendingNavAction && (
        <div className="app-modal-backdrop">
          <div
            className="app-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="unsaved-title"
          >
            <div className="app-modal-head">
              <h2 id="unsaved-title">Unsaved edits</h2>
            </div>
            <div className="modal-body">
              <p>You have unsaved edits in Practice Space. Discard them and continue?</p>
              <div className="unsaved-actions">
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={() => setPendingNavAction(null)}
                >
                  Keep editing
                </button>
                <button
                  type="button"
                  className="header-action-btn is-primary"
                  onClick={() => {
                    const fn = pendingNavAction;
                    setPendingNavAction(null);
                    fn();
                  }}
                >
                  Discard & continue
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
