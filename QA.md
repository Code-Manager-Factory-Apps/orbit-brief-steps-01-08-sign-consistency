# ORBIT release candidate QA — Slice 8

## Evidence summary

| Check | Result | Evidence |
| --- | --- | --- |
| Unit tests | **Pass** | `npm test` — 6 files, 19 tests passed (Vitest 3.2.7). Includes model migration/equality, sign resolution and ambiguity, reversible Arabic elongation, actual bundled-font shaping, proof geometry, and Unicode search/trays. |
| Link ledger and TypeScript | **Fail (upstream blocker)** | `npm run check`: links 42/42; TypeScript reports 12 TS2739 errors in `features/lessons/data.ts` because lesson objects omit required `criterion`, `watchDetail`, `actionLabel`, and `relevantControls`. That file is outside Slice 8 ownership. |
| Production build/static routes | **Fail (blocked before Vite)** | `npm run build` stops on the same TS2739 errors, so generated `dist/` entries and symlink hygiene could not be inspected. |
| Playwright | **Blocked** | `npx playwright test --list` enumerated 16 tests across the five suites and two configured Chromium projects. `npm run e2e` timed out waiting for its preview URL: build did not produce `dist/`. No browser journey passed; a second engine is unconfigured and unverified. |
| Rendered preview | **Fail** | Required fast render ran. It reported no overflow or replacement glyphs, but no interactive app; browser error: `Failed to resolve module specifier "react"`. This static render does not validate app states or screenshots. |
| `node --check` | **Not applicable** | Slice 8 wrote no `.js` files. |

## Steps 01–08 status

| Step | Status | Evidence / remaining verification |
| --- | --- | --- |
| 01 Sign consistency | **Partially covered; UI unverified** | Unit tests confirm a single resolved code/arrow, label order, and legacy inline migration. Playwright export/reimport and the visible/accessibility comparison did not run. |
| 02 Lesson handoff | **Unverified** | Navigation suite covers resource-to-studio and return paths, but browser tests did not start because no build was available. |
| 03 Comparison logic | **Partially covered; UI unverified** | Unit test checks proof equality including radii and ignoring zoom. Radius feedback, blind mode, and A pinning remain unverified in a browser. |
| 04 Glyph inspector | **Partially covered; UI unverified** | Unit coverage checks A/name/codepoint, case, Arabic name, combining mark, arrow, invalid scalar, and supplementary codepoint. Insertion and keyboard tab behavior remain unverified in a browser. |
| 05 Studio layout | **Unverified** | Authored viewport captures at 320×568, 390×844, 844×390, 1024×768, 1280×720, and 1440×900, but E2E did not run and no viewport screenshots were produced. |
| 06 Mobile proof | **Unverified** | Mobile checks are authored; touch targets, rotation, 200% zoom, and virtual keyboard are not verified. |
| 07 Bilingual field notes/a11y | **Unverified** | Route entries include Arabic `lang="ar"` and `dir="rtl"`. No Arabic-reader review or browser keyboard/focus review was completed. |
| 08 Release check | **Fail / release blocked** | Unit suite passes. Type check/build failure prevents the release-candidate E2E suite, exports round-trip, storage-failure checks, screenshots, and console verification from completing. Do not treat this lane as release-ready until the upstream lesson contract is repaired and the blocked suite is rerun. |

## Files added

Slice 8 added direct route entries (`index.html`, `en/index.html`, `ar/index.html`, `mix/index.html`, `lab/index.html`), six Vitest files, five Playwright suites, and this report. Dependencies were installed from the existing lockfile with `npm ci`; no package manifest changes were needed.
