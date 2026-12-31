import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Editor, Run } from '../../shared/model';
import { addLocal, families, shape, type Family, type Shape } from '../../shared/fonts';
import {
  TRAYS,
  codePointsOf,
  displayChar,
  searchUnicode,
  type TrayId,
  type TrayItem,
  type UnicodeEntry,
  type UnicodeSearchResponse,
} from './trays';
import {
  UNICODE_COVERAGE_NOTE_AR,
  UNICODE_COVERAGE_NOTE_EN,
  UNICODE_INDEX,
} from './unicodeData';
import './inspect.css';

export interface InspectProps {
  e: Editor;
  initialTab?: 'glyphs' | 'fonts';
}

type InspectScope = 'en' | 'ar' | 'all';

type UncataloguedTarget = {
  char: string;
  cp: number;
  hex: string;
};

type ShapePreviewState = {
  loading: boolean;
  result: Shape | null;
  error: string | null;
};

const QUICK_FEATURES: { tag: string; label: string }[] = [
  { tag: 'liga', label: 'liga' },
  { tag: 'dlig', label: 'dlig' },
  { tag: 'tnum', label: 'tnum' },
  { tag: 'pnum', label: 'pnum' },
  { tag: 'smcp', label: 'smcp' },
  { tag: 'kern', label: 'kern' },
];

function scopeLabel(scope: InspectScope): string {
  if (scope === 'en') return 'English';
  if (scope === 'ar') return 'Arabic';
  return 'All scripts';
}

function scriptName(script: 'en' | 'ar'): string {
  return script === 'ar' ? 'Arabic' : 'English';
}

function resolveUncataloguedTarget(
  rawQuery: string,
  response: UnicodeSearchResponse,
): UncataloguedTarget | null {
  const q = rawQuery.trim();
  if (!q || response.results.length > 0 || response.queryKind === 'invalid') {
    return null;
  }

  if (response.queryKind === 'codepoint') {
    const m = q.match(/^(?:U\+)?([0-9a-f]{1,6})$/i);
    if (!m) return null;
    const cp = parseInt(m[1], 16);
    if (cp < 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return null;
    return {
      char: String.fromCodePoint(cp),
      cp,
      hex: cp.toString(16).toUpperCase().padStart(4, '0'),
    };
  }

  const chars = [...q];
  if (chars.length === 1) {
    const ch = chars[0];
    const cp = ch.codePointAt(0) ?? 0;
    return {
      char: ch,
      cp,
      hex: cp.toString(16).toUpperCase().padStart(4, '0'),
    };
  }

  return null;
}

function useLiveShape(run: Run, text: string, script: 'en' | 'ar'): ShapePreviewState {
  const [state, setState] = useState<ShapePreviewState>({
    loading: false,
    result: null,
    error: null,
  });

  const featuresKey = JSON.stringify(run.features || {});
  const axesKey = JSON.stringify(run.axes || {});

  useEffect(() => {
    let cancelled = false;
    if (!text) {
      setState({ loading: false, result: null, error: null });
      return;
    }

    setState((prev) => ({ ...prev, loading: true, error: null }));
    const probeRun: Run = {
      ...run,
      text,
      size: 64,
    };

    shape(probeRun, script)
      .then((res) => {
        if (cancelled) return;
        setState({ loading: false, result: res, error: null });
      })
      .catch((err) => {
        if (cancelled) return;
        setState({
          loading: false,
          result: null,
          error: err instanceof Error ? err.message : String(err),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [run.font, run.weight, run.width, featuresKey, axesKey, text, script]);

  return state;
}

function handleTablistKeyDown<T extends string>(
  event: React.KeyboardEvent<HTMLButtonElement>,
  items: readonly T[],
  current: T,
  onSelect: (next: T) => void,
  tabRefs: React.MutableRefObject<Record<string, HTMLButtonElement | null>>,
): void {
  const idx = items.indexOf(current);
  if (idx < 0) return;

  let nextIdx: number | null = null;
  if (event.key === 'ArrowRight') {
    nextIdx = (idx + 1) % items.length;
  } else if (event.key === 'ArrowLeft') {
    nextIdx = (idx - 1 + items.length) % items.length;
  } else if (event.key === 'Home') {
    nextIdx = 0;
  } else if (event.key === 'End') {
    nextIdx = items.length - 1;
  }

  if (nextIdx === null) return;
  event.preventDefault();
  const nextItem = items[nextIdx];
  onSelect(nextItem);
  tabRefs.current[nextItem]?.focus();
}

export function Fonts({ e }: { e: Editor }) {
  const studioScript = e.script;
  const [scriptFilter, setScriptFilter] = useState<'all' | 'en' | 'ar'>(studioScript);
  const [followFilter, setFollowFilter] = useState(true);
  const [previewText, setPreviewText] = useState('');
  const [uploadScript, setUploadScript] = useState<'en' | 'ar'>(studioScript);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [localVersion, setLocalVersion] = useState(0);
  const filterTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (followFilter) {
      setScriptFilter(studioScript);
      setUploadScript(studioScript);
    }
  }, [followFilter, studioScript]);

  const effectiveFilter = followFilter ? studioScript : scriptFilter;

  const filteredFamilies = useMemo(() => {
    const list = [...families];
    if (effectiveFilter === 'all') {
      return list.sort((a, b) => {
        if (a.script === studioScript && b.script !== studioScript) return -1;
        if (a.script !== studioScript && b.script === studioScript) return 1;
        return a.name.localeCompare(b.name);
      });
    }
    return list.filter((f) => f.script === effectiveFilter);
  }, [effectiveFilter, studioScript, localVersion]);

  const activeRun = e.d[studioScript];
  const activeShape = useLiveShape(activeRun, activeRun.text || 'A', studioScript);
  const fontFallbackWarning = activeShape.result?.warnings.find((w) =>
    w.includes('is unavailable') || w.includes('Failed to load font'),
  );

  const handleUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploadSuccess(null);
    try {
      const refName = await addLocal(file, uploadScript);
      setLocalVersion((v) => v + 1);
      e.set({
        [uploadScript]: {
          ...e.d[uploadScript],
          font: refName,
        },
      });
      setUploadSuccess(`Loaded private font "${refName}" for ${scriptName(uploadScript)}.`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to load local font.');
    }
  };

  const handleRecoverFont = () => {
    const fallbackName = studioScript === 'ar' ? 'IBM Plex Sans Arabic' : 'Inter';
    e.set({
      [studioScript]: {
        ...e.d[studioScript],
        font: fallbackName,
      },
    });
  };

  const filterKeys: readonly ('all' | 'en' | 'ar')[] = ['en', 'ar', 'all'];

  return (
    <section className="inspect-fonts" aria-label="Font browser">
      <div className="inspect-panel-head">
        <div className="inspect-scope-row">
          <span className="inspect-scope-badge" data-following={followFilter ? 'true' : 'false'}>
            {followFilter
              ? `Following active script: ${scriptName(studioScript)} · ${activeRun.font}`
              : `Font filter: ${scopeLabel(effectiveFilter)}`}
          </span>
          {!followFilter && (
            <button
              type="button"
              className="inspect-follow-btn"
              onClick={() => {
                setFollowFilter(true);
                setScriptFilter(studioScript);
              }}
            >
              Follow active script
            </button>
          )}
        </div>

        <div className="inspect-tablist" role="tablist" aria-label="Filter fonts by script">
          {filterKeys.map((key) => {
            const selected = effectiveFilter === key;
            return (
              <button
                key={key}
                ref={(el) => {
                  filterTabRefs.current[key] = el;
                }}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                className="inspect-tab-btn"
                onClick={() => {
                  setFollowFilter(false);
                  setScriptFilter(key);
                }}
                onKeyDown={(ev) =>
                  handleTablistKeyDown(ev, filterKeys, effectiveFilter, (next) => {
                    setFollowFilter(false);
                    setScriptFilter(next);
                  }, filterTabRefs)
                }
              >
                {scopeLabel(key)}
              </button>
            );
          })}
        </div>
      </div>

      {fontFallbackWarning && (
        <div className="inspect-alert inspect-alert-warn" role="alert">
          <p>{fontFallbackWarning}</p>
          <button type="button" className="inspect-action-btn" onClick={handleRecoverFont}>
            Switch to {studioScript === 'ar' ? 'IBM Plex Sans Arabic' : 'Inter'}
          </button>
        </div>
      )}

      <div className="field">
        <label htmlFor="fonts-preview-text" className="inspect-label">
          Preview fonts with your text
        </label>
        <input
          id="fonts-preview-text"
          type="text"
          className="inspect-input"
          value={previewText}
          onChange={(ev) => setPreviewText(ev.target.value)}
          placeholder={activeRun.text || (studioScript === 'ar' ? 'قَمَر · مَدَار' : 'WAVE · 11.00')}
          dir="auto"
        />
      </div>

      <div className="inspect-upload-box">
        <div className="inspect-upload-head">
          <label htmlFor="fonts-local-upload" className="inspect-label">
            Add private local font (.ttf / .otf)
          </label>
          <select
            aria-label="Target script for local font"
            className="inspect-select"
            value={uploadScript}
            onChange={(ev) => setUploadScript(ev.target.value as 'en' | 'ar')}
          >
            <option value="en">English</option>
            <option value="ar">Arabic</option>
          </select>
        </div>
        <input
          id="fonts-local-upload"
          type="file"
          accept=".ttf,.otf"
          className="inspect-file-input"
          onChange={handleUpload}
        />
        {uploadError && (
          <p className="inspect-alert inspect-alert-error" role="alert">
            {uploadError}
          </p>
        )}
        {uploadSuccess && (
          <p className="inspect-alert inspect-alert-ok" role="status">
            {uploadSuccess}
          </p>
        )}
      </div>

      <ul className="inspect-font-list">
        {filteredFamilies.map((fam: Family) => {
          const isCurrent = e.d[fam.script].font === fam.name;
          const sample =
            previewText.trim() ||
            e.d[fam.script].text ||
            (fam.script === 'ar' ? 'مَدَار · قَمَر' : 'ORBIT · WAVE');
          const axisSummary = Object.entries(fam.axes)
            .map(([tag, [min, , max]]) => `${tag} ${min}–${max}`)
            .join(' · ');

          return (
            <li
              key={fam.name}
              className="inspect-font-card"
              data-active={isCurrent ? 'true' : 'false'}
            >
              <div className="inspect-font-meta">
                <div className="inspect-font-title-row">
                  <strong>{fam.name}</strong>
                  <span className="inspect-pill">{scriptName(fam.script)}</span>
                  <span className="inspect-pill">{fam.style}</span>
                </div>
                <p className="inspect-muted">
                  {fam.designer} · {fam.license}
                  {axisSummary ? ` · ${axisSummary}` : ''}
                </p>
              </div>

              <div
                className="inspect-font-specimen"
                lang={fam.script}
                dir={fam.script === 'ar' ? 'rtl' : 'ltr'}
                style={{
                  fontFamily: `"${fam.name}", ${fam.script === 'ar' ? '"IBM Plex Sans Arabic", sans-serif' : 'Inter, sans-serif'}`,
                }}
              >
                {sample}
              </div>

              <div className="inspect-font-actions">
                <button
                  type="button"
                  className="inspect-action-btn"
                  aria-pressed={isCurrent}
                  onClick={() =>
                    e.set({
                      [fam.script]: {
                        ...e.d[fam.script],
                        font: fam.name,
                      },
                    })
                  }
                >
                  {isCurrent
                    ? `Active ${scriptName(fam.script)} font: ${fam.name}`
                    : `Use ${fam.name} for ${scriptName(fam.script)}`}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Inspect({ e, initialTab = 'glyphs' }: InspectProps) {
  const studioScript = e.script;
  const studioFont = e.d[studioScript].font;

  const [panelTab, setPanelTab] = useState<'glyphs' | 'fonts'>(initialTab);
  const [followStudio, setFollowStudio] = useState(true);
  const [manualScope, setManualScope] = useState<InspectScope>(studioScript);
  const [manualFont, setManualFont] = useState<string>(studioFont);

  const [query, setQuery] = useState('');
  const [selectedEntry, setSelectedEntry] = useState<UnicodeEntry | null>(null);
  const [inspectedTrayItem, setInspectedTrayItem] = useState<TrayItem | null>(null);
  const [activeTray, setActiveTray] = useState<TrayId>(
    studioScript === 'ar' ? 'context' : 'ligatures',
  );

  const panelTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const trayTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (followStudio) {
      setManualScope(studioScript);
      setManualFont(studioFont);
    }
  }, [followStudio, studioScript, studioFont]);

  const inspectScope: InspectScope = followStudio ? studioScript : manualScope;
  const inspectScript: 'en' | 'ar' = inspectScope === 'all' ? studioScript : inspectScope;
  const inspectFont = followStudio ? studioFont : manualFont;

  const searchResponse = useMemo(
    () => searchUnicode(query, inspectScope),
    [query, inspectScope],
  );

  const crossScopeHits = useMemo(() => {
    if (!query.trim() || inspectScope === 'all' || searchResponse.results.length > 0) {
      return [];
    }
    if (searchResponse.queryKind === 'invalid') return [];
    return searchUnicode(query, 'all').results;
  }, [query, inspectScope, searchResponse]);

  const uncataloguedTarget = useMemo(
    () => resolveUncataloguedTarget(query, searchResponse),
    [query, searchResponse],
  );

  const activeEntry: UnicodeEntry | null = useMemo(() => {
    if (query.trim()) {
      if (selectedEntry && searchResponse.results.some((r) => r.cp === selectedEntry.cp)) {
        return selectedEntry;
      }
      return searchResponse.results[0] ?? null;
    }
    return selectedEntry ?? searchResponse.results[0] ?? null;
  }, [query, selectedEntry, searchResponse]);

  const probeText = useMemo(() => {
    if (inspectedTrayItem) return inspectedTrayItem.text;
    if (activeEntry) return activeEntry.char;
    if (uncataloguedTarget) return uncataloguedTarget.char;
    return '';
  }, [inspectedTrayItem, activeEntry, uncataloguedTarget]);

  const probeRun: Run = useMemo(
    () => ({
      ...e.d[inspectScript],
      font: inspectFont,
    }),
    [e.d, inspectScript, inspectFont],
  );

  const shapeState = useLiveShape(probeRun, probeText, inspectScript);

  const shapedGlyphs = shapeState.result?.glyphs ?? [];
  const hasFontError =
    !shapeState.loading &&
    (Boolean(shapeState.error) ||
      (shapedGlyphs.length === 0 && (shapeState.result?.warnings.length ?? 0) > 0));
  const isMissingGlyph =
    !shapeState.loading &&
    !hasFontError &&
    Boolean(probeText) &&
    shapedGlyphs.some((g) => g.id === 0);

  const handleFollowStudio = () => {
    setFollowStudio(true);
    setManualScope(studioScript);
    setManualFont(studioFont);
  };

  const handleScopeChange = (nextScope: InspectScope) => {
    setFollowStudio(false);
    setManualScope(nextScope);
    if (nextScope !== 'all') {
      setManualFont(e.d[nextScope].font);
    }
  };

  const handleFontChange = (nextFont: string) => {
    setFollowStudio(false);
    setManualFont(nextFont);
  };

  const insertRaw = (rawText: string) => {
    // Always insert raw characters, never the ◌ dotted-circle display aid.
    e.insert(rawText);
  };

  const inspectEntry = (entry: UnicodeEntry) => {
    setInspectedTrayItem(null);
    setSelectedEntry(entry);
  };

  const inspectTrayItem = (item: TrayItem) => {
    setInspectedTrayItem(item);
    const firstChar = [...item.text][0] ?? '';
    const found = UNICODE_INDEX.find((entry) => entry.char === firstChar) ?? null;
    setSelectedEntry(found);
  };

  const toggleFeature = (tag: string) => {
    const current = e.d[inspectScript].features || {};
    const nextVal = current[tag] ? 0 : 1;
    const nextFeatures: Record<string, number> = {
      ...current,
      [tag]: nextVal,
    };
    // Keep tnum and pnum mutually exclusive.
    if (tag === 'tnum' && nextVal === 1) {
      nextFeatures.pnum = 0;
    } else if (tag === 'pnum' && nextVal === 1) {
      nextFeatures.tnum = 0;
    }
    e.set({
      [inspectScript]: {
        ...e.d[inspectScript],
        features: nextFeatures,
      },
    });
  };

  const currentTray = TRAYS.find((t) => t.id === activeTray) ?? TRAYS[0];
  const trayIds = TRAYS.map((t) => t.id);
  const panelKeys: readonly ('glyphs' | 'fonts')[] = ['glyphs', 'fonts'];

  const activeWordPoints = useMemo(
    () => codePointsOf(e.d[inspectScript].text || ''),
    [e.d, inspectScript],
  );

  const inspectStateAttr = searchResponse.queryKind === 'invalid'
    ? 'invalid'
    : !activeEntry && !inspectedTrayItem
      ? 'uncatalogued'
      : 'ready';

  return (
    <aside className="inspect-root" aria-label="Glyph inspector and font browser">
      <div className="inspect-top-tabs" role="tablist" aria-label="Inspector sections">
        {panelKeys.map((tab) => {
          const selected = panelTab === tab;
          return (
            <button
              key={tab}
              ref={(el) => {
                panelTabRefs.current[tab] = el;
              }}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className="inspect-top-tab"
              onClick={() => setPanelTab(tab)}
              onKeyDown={(ev) =>
                handleTablistKeyDown(ev, panelKeys, panelTab, setPanelTab, panelTabRefs)
              }
            >
              {tab === 'glyphs' ? 'Glyphs & Unicode' : 'Fonts'}
            </button>
          );
        })}
      </div>

      {panelTab === 'fonts' ? (
        <Fonts e={e} />
      ) : (
        <div className="inspect-glyphs">
          <div className="inspect-controls-bar">
            <div className="inspect-scope-row">
              <span
                className="inspect-scope-badge"
                data-following={followStudio ? 'true' : 'false'}
              >
                {followStudio
                  ? `Following active script: ${scopeLabel(inspectScope)} · ${inspectFont}`
                  : `Independent scope: ${scopeLabel(inspectScope)} · ${inspectFont}`}
              </span>
              {!followStudio && (
                <button
                  type="button"
                  className="inspect-follow-btn"
                  onClick={handleFollowStudio}
                >
                  Follow active script
                </button>
              )}
            </div>

            <div className="inspect-selectors">
              <label className="inspect-inline-field">
                <span className="inspect-label">Scope</span>
                <select
                  aria-label="Inspector script scope"
                  className="inspect-select"
                  value={inspectScope}
                  onChange={(ev) => handleScopeChange(ev.target.value as InspectScope)}
                >
                  <option value="en">English</option>
                  <option value="ar">Arabic</option>
                  <option value="all">All scripts</option>
                </select>
              </label>

              <label className="inspect-inline-field">
                <span className="inspect-label">Font</span>
                <select
                  aria-label="Inspector font"
                  className="inspect-select"
                  value={inspectFont}
                  onChange={(ev) => handleFontChange(ev.target.value)}
                >
                  {families.map((fam) => (
                    <option key={fam.name} value={fam.name}>
                      {fam.name} ({scriptName(fam.script)})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="inspect-search-block">
            <label htmlFor="inspect-unicode-search" className="inspect-label">
              Inspect Unicode character, code point, or name
            </label>
            <input
              id="inspect-unicode-search"
              type="search"
              className="inspect-input"
              value={query}
              onChange={(ev) => {
                setInspectedTrayItem(null);
                setSelectedEntry(null);
                setQuery(ev.target.value);
              }}
              placeholder="A, U+0041, LATIN CAPITAL LETTER A, م, U+0652..."
              dir="auto"
            />

            <div
              className="inspect-immediate-result"
              data-inspect-state={inspectStateAttr}
              aria-live="polite"
            >
              {searchResponse.queryKind === 'invalid' ? (
                <div className="inspect-state-box inspect-state-invalid" role="alert">
                  <strong>Invalid Unicode query</strong>
                  <p>{searchResponse.error || 'Enter a valid character, U+XXXX code point, or name.'}</p>
                </div>
              ) : !activeEntry && !inspectedTrayItem ? (
                <div className="inspect-state-box inspect-state-uncatalogued">
                  {uncataloguedTarget ? (
                    <>
                      <div className="inspect-immediate-head">
                        <span
                          className="inspect-glyph-stage"
                          style={{ fontFamily: `"${inspectFont}", sans-serif` }}
                          dir="auto"
                        >
                          {uncataloguedTarget.char}
                        </span>
                        <div className="inspect-immediate-meta">
                          <strong>Uncatalogued Unicode character</strong>
                          <span className="inspect-code-pill">U+{uncataloguedTarget.hex}</span>
                          <p className="inspect-muted">
                            Not listed in the curated local Unicode index.
                          </p>
                        </div>
                      </div>
                      <div className="inspect-shape-readout">
                        {shapeState.loading ? (
                          <span>Shaping with HarfBuzz…</span>
                        ) : hasFontError ? (
                          <span className="inspect-status-error">
                            {shapeState.error || shapeState.result?.warnings[0]}
                          </span>
                        ) : isMissingGlyph ? (
                          <span className="inspect-status-missing" data-glyph-status="missing">
                            Missing glyph (.notdef / GID 0) in {inspectFont}
                          </span>
                        ) : shapedGlyphs.length > 0 ? (
                          <span className="inspect-status-present" data-glyph-status="present">
                            Present in {inspectFont} · GID #{shapedGlyphs[0].id} · Adv{' '}
                            {shapedGlyphs[0].advance}
                          </span>
                        ) : null}
                      </div>
                      <div className="inspect-immediate-actions">
                        <button
                          type="button"
                          className="inspect-insert-btn"
                          onClick={() => insertRaw(uncataloguedTarget.char)}
                          aria-label={`Insert U+${uncataloguedTarget.hex} (${uncataloguedTarget.char}) into ${scriptName(e.script)}`}
                        >
                          Insert U+{uncataloguedTarget.hex}
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <strong>No match in {scopeLabel(inspectScope)} scope</strong>
                      <p className="inspect-muted">
                        This query did not match any entry in the curated local index for{' '}
                        {scopeLabel(inspectScope)}.
                      </p>
                      {crossScopeHits.length > 0 && (
                        <button
                          type="button"
                          className="inspect-action-btn"
                          onClick={() => handleScopeChange('all')}
                        >
                          Search all scripts ({crossScopeHits.length} match
                          {crossScopeHits.length === 1 ? '' : 'es'})
                        </button>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div className="inspect-state-box inspect-state-ready">
                  <div className="inspect-immediate-head">
                    <span
                      className="inspect-glyph-stage"
                      style={{
                        fontFamily: `"${inspectFont}", ${inspectScript === 'ar' ? '"IBM Plex Sans Arabic", sans-serif' : 'Inter, sans-serif'}`,
                      }}
                      lang={inspectScript}
                      dir={inspectScript === 'ar' ? 'rtl' : 'ltr'}
                    >
                      {inspectedTrayItem
                        ? inspectedTrayItem.text
                        : activeEntry
                          ? displayChar(activeEntry)
                          : ''}
                    </span>

                    <div className="inspect-immediate-meta">
                      <strong>
                        {inspectedTrayItem
                          ? inspectedTrayItem.labelEn
                          : activeEntry?.name}
                      </strong>
                      <div className="inspect-meta-pills">
                        {activeEntry && (
                          <>
                            <span className="inspect-code-pill">U+{activeEntry.hex}</span>
                            <span className="inspect-pill">{activeEntry.category}</span>
                            <span className="inspect-pill">{activeEntry.script}</span>
                          </>
                        )}
                      </div>
                      {inspectedTrayItem ? (
                        <p className="inspect-muted">{inspectedTrayItem.noteEn}</p>
                      ) : activeEntry?.combining ? (
                        <p className="inspect-muted">
                          Standalone combining mark shown with dotted circle (◌); inserts raw mark only.
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="inspect-shape-readout">
                    {shapeState.loading ? (
                      <span>Shaping with HarfBuzz…</span>
                    ) : hasFontError ? (
                      <span className="inspect-status-error">
                        {shapeState.error || shapeState.result?.warnings[0]}
                      </span>
                    ) : isMissingGlyph ? (
                      <span className="inspect-status-missing" data-glyph-status="missing">
                        Missing glyph (.notdef / GID 0) in {inspectFont}
                      </span>
                    ) : shapedGlyphs.length > 0 ? (
                      <div className="inspect-status-present" data-glyph-status="present">
                        <span>
                          Shaped in <strong>{inspectFont}</strong>:{' '}
                          {shapedGlyphs.map((g) => `GID #${g.id} (adv ${g.advance})`).join(' · ')}
                        </span>
                        {shapeState.result && shapeState.result.tags.length > 0 && (
                          <span className="inspect-muted">
                            Features: {shapeState.result.tags.slice(0, 10).join(', ')}
                            {shapeState.result.tags.length > 10
                              ? ` (+${shapeState.result.tags.length - 10})`
                              : ''}
                          </span>
                        )}
                      </div>
                    ) : null}
                  </div>

                  <div className="inspect-immediate-actions">
                    {inspectedTrayItem ? (
                      <button
                        type="button"
                        className="inspect-insert-btn"
                        onClick={() => insertRaw(inspectedTrayItem.text)}
                        aria-label={`Insert ${inspectedTrayItem.labelEn} into ${scriptName(e.script)}`}
                      >
                        Insert {inspectedTrayItem.labelEn}
                      </button>
                    ) : activeEntry ? (
                      <button
                        type="button"
                        className="inspect-insert-btn"
                        onClick={() => insertRaw(activeEntry.char)}
                        aria-label={`Insert ${activeEntry.name} (U+${activeEntry.hex}) into ${scriptName(e.script)}`}
                      >
                        Insert {displayChar(activeEntry)} ({activeEntry.name})
                      </button>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          </div>

          {searchResponse.results.length > 0 && (
            <div className="inspect-results-section">
              <div className="inspect-section-head">
                <span className="inspect-label">
                  Matches ({searchResponse.results.length})
                </span>
              </div>
              <ul className="inspect-result-list">
                {searchResponse.results.slice(0, 12).map((entry) => {
                  const isSelected = activeEntry?.cp === entry.cp && !inspectedTrayItem;
                  return (
                    <li
                      key={entry.cp}
                      className="inspect-result-row"
                      data-selected={isSelected ? 'true' : 'false'}
                    >
                      <span
                        className="inspect-result-char"
                        style={{ fontFamily: `"${inspectFont}", sans-serif` }}
                      >
                        {displayChar(entry)}
                      </span>
                      <div className="inspect-result-info">
                        <span className="inspect-result-name">{entry.name}</span>
                        <span className="inspect-code-pill">U+{entry.hex}</span>
                      </div>
                      <div className="inspect-row-actions">
                        <button
                          type="button"
                          className="inspect-row-btn"
                          onClick={() => inspectEntry(entry)}
                          aria-label={`Inspect ${entry.name} (U+${entry.hex})`}
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          className="inspect-row-btn inspect-row-insert"
                          onClick={() => insertRaw(entry.char)}
                          aria-label={`Insert ${entry.name} (U+${entry.hex})`}
                        >
                          Insert
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {activeWordPoints.length > 0 && (
            <div className="inspect-word-section">
              <span className="inspect-label">
                Active {scriptName(inspectScript)} text code points
              </span>
              <div className="inspect-word-chips">
                {activeWordPoints.map((pt, i) => {
                  const found = UNICODE_INDEX.find((u) => u.cp === pt.cp);
                  const shown = found ? displayChar(found) : pt.char;
                  const label = found ? found.name : `U+${pt.hex}`;
                  return (
                    <button
                      key={`${pt.utf16Index}-${pt.hex}-${i}`}
                      type="button"
                      className="inspect-word-chip"
                      aria-label={`Inspect ${label} (U+${pt.hex})`}
                      onClick={() => {
                        setInspectedTrayItem(null);
                        if (found) {
                          setSelectedEntry(found);
                        } else {
                          setQuery(`U+${pt.hex}`);
                        }
                      }}
                    >
                      <span className="inspect-word-chip-char">{shown}</span>
                      <span className="inspect-word-chip-hex">U+{pt.hex}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="inspect-features-section">
            <span className="inspect-label">
              OpenType features ({scriptName(inspectScript)})
            </span>
            <div className="inspect-feature-toggles">
              {QUICK_FEATURES.map(({ tag, label }) => {
                const on = Boolean(e.d[inspectScript].features?.[tag]);
                return (
                  <button
                    key={tag}
                    type="button"
                    className="inspect-feature-btn"
                    aria-pressed={on}
                    onClick={() => toggleFeature(tag)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="inspect-trays-section">
            <div
              className="inspect-tablist"
              role="tablist"
              aria-label="Typographic inspection trays"
            >
              {TRAYS.map((tray) => {
                const selected = tray.id === currentTray.id;
                return (
                  <button
                    key={tray.id}
                    ref={(el) => {
                      trayTabRefs.current[tray.id] = el;
                    }}
                    id={`tray-tab-${tray.id}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls={`tray-panel-${tray.id}`}
                    tabIndex={selected ? 0 : -1}
                    className="inspect-tab-btn"
                    onClick={() => setActiveTray(tray.id)}
                    onKeyDown={(ev) =>
                      handleTablistKeyDown(ev, trayIds, currentTray.id, setActiveTray, trayTabRefs)
                    }
                  >
                    {tray.titleEn}
                  </button>
                );
              })}
            </div>

            <div
              id={`tray-panel-${currentTray.id}`}
              role="tabpanel"
              aria-labelledby={`tray-tab-${currentTray.id}`}
              className="inspect-tray-panel"
            >
              <p className="inspect-muted">{currentTray.promptEn}</p>
              <ul className="inspect-tray-list">
                {currentTray.items.map((item) => (
                  <li key={item.id} className="inspect-tray-item">
                    <div className="inspect-tray-item-head">
                      <span
                        className="inspect-tray-glyph"
                        lang={item.script}
                        dir={item.script === 'ar' ? 'rtl' : 'ltr'}
                      >
                        {item.text}
                      </span>
                      <div>
                        <strong className="inspect-tray-label">{item.labelEn}</strong>
                        <p className="inspect-muted">{item.noteEn}</p>
                      </div>
                    </div>
                    <div className="inspect-row-actions">
                      <button
                        type="button"
                        className="inspect-row-btn"
                        onClick={() => inspectTrayItem(item)}
                        aria-label={`Inspect ${item.labelEn}`}
                      >
                        Inspect
                      </button>
                      <button
                        type="button"
                        className="inspect-row-btn inspect-row-insert"
                        onClick={() => insertRaw(item.text)}
                        aria-label={`Insert ${item.labelEn}`}
                      >
                        Insert
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <footer className="inspect-coverage-note">
            <p>{UNICODE_COVERAGE_NOTE_EN}</p>
            <p lang="ar" dir="rtl">
              {UNICODE_COVERAGE_NOTE_AR}
            </p>
          </footer>
        </div>
      )}
    </aside>
  );
}

export default Inspect;
