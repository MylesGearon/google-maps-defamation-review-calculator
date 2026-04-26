# Google Maps Defamation Review Calculator — Implementation Plan

A browser extension (Chrome + Firefox, MV3) that injects a widget into Google Maps review pages for places with disclosed "reviews removed due to defamation complaints" notices. The widget shows an adjusted rating based on user-adjustable assumptions about those removed reviews.

## Formula

Let:
- `sumAccepted` = sum of accepted star ratings (computed exactly from the histogram)
- `numAccepted` = number of accepted reviews
- `avgRemoved` = assumed average of removed reviews (user slider, default **1**)
- `numRemoved` = assumed number of removed reviews (user slider, default **midpoint** of disclosed range `[numRemovedLo, numRemovedHi]`)

**Adjusted score (big number):**

$$\text{adjusted} = \frac{\text{sumAccepted} + \text{avgRemoved} \cdot \text{numRemoved}}{\text{numAccepted} + \text{numRemoved}}$$

**Footnote range (CYA — over extremes of both sliders):**

$$\text{min} = \frac{\text{sumAccepted} + 1 \cdot \text{numRemovedHi}}{\text{numAccepted} + \text{numRemovedHi}}, \quad \text{max} = \frac{\text{sumAccepted} + 5 \cdot \text{numRemovedHi}}{\text{numAccepted} + \text{numRemovedHi}}$$

The footnote is static once histogram is parsed; it does not respond to slider movement. This is intentional — it shows the full possible band given *any* assumption in the slider ranges.

## Anchor strategy (zero class-name dependencies)

Google Maps class names are randomized at build. All anchors use text content, aria-labels, and structural walking only.

### Disclosure detection (en + de)

TreeWalker over text nodes on the document body; match either regex:

- en: `/(\d+)\s+to\s+(\d+)\s+reviews\s+removed\s+due\s+to\s+defamation/i`
- de: `/(\d+)\s+bis\s+(\d+)\s+Bewertungen\s+aufgrund\s+von\s+Beschwerden\s+wegen\s+Diffamierung/i`

Capture groups 1 and 2 give `numRemovedLo` and `numRemovedHi`.

### Histogram parsing

Find `tr[role="img"]` elements whose `aria-label` matches:

- en: `/^(\d)\s+stars?,\s*([\d,]+)\s+reviews?$/i`
- de: `/^(\d)\s+Sterne?n?,\s*([\d.]+)\s+Rezensionen?$/i` (handles singular "Stern")

Group 1 = star value (1–5), group 2 = count. Sum: $\text{sumAccepted} = \sum_{k=1}^{5} k \cdot \text{counts}_k$, $\text{numAccepted} = \sum_{k=1}^{5} \text{counts}_k$.

### Number normalization

Before `parseInt`:
1. Replace `\u00a0` (nbsp) with regular space.
2. Detect locale from `<html lang>`: `de` → strip `.`, `en` → strip `,`.
3. Fallback heuristic if lang is missing or weird: if string has only commas → treat as thousands; only periods → treat as thousands.

### Widget insertion

- Walk up from disclosure text node to the nearest block-level ancestor that has following-siblings in its parent (so we don't inject inside a nested inline).
- Insert widget as `nextSibling` of that block.
- Tag widget element with `data-grc-widget="1"` attribute (not a class).
- Idempotency: on each mutation, query `[data-grc-widget]` and skip if present and still attached to a disclosure.

### Observer

Single `MutationObserver` on `document.body`, `{ childList: true, subtree: true }`, debounced to ~150ms. On each tick:
1. Re-check for disclosure text match.
2. If found and no widget present → scrape histogram → render widget.
3. If widget present but disclosure gone (user navigated to different place) → remove widget.

## Widget UI

- **Big number**: `Adj(μr, Nr)` formatted to the locale's decimal (`.` en / `,` de), 2 decimals.
- **Label above**: "Adjusted score (unofficial)" / "Angepasste Bewertung (inoffiziell)".
- **Two sliders**:
  - `avgRemoved`: range 1–5, step 0.1, default 1.
  - `numRemoved`: range `[numRemovedLo, numRemovedHi]`, step 1, default `floor((numRemovedLo + numRemovedHi) / 2)`.
- **Footnote**: small text, "Possible range: X.XX – Y.YY" / "Möglicher Bereich: X,XX – Y,YY". Static after scrape.
- **Styling**: scoped under `.grc-root` to avoid collisions. Match Maps' body-medium font weight loosely; don't try to perfectly mimic.

## File layout

```
googleReviewCalculator/
├── manifest.json
├── src/
│   ├── content.js      # entry: observer + injection
│   ├── scrape.js       # pure: parseDisclosure, parseHistogram, normalizeNumber
│   ├── calc.js         # pure: adjusted(), bounds()
│   ├── widget.js       # render(node, state, onChange) → DOM
│   └── i18n.js         # { en, de } string tables + regexes
├── styles.css
├── README.md           # includes LaTeX formula block, screenshots, install
├── LICENSE             # MIT
├── PLAN.md             # this file
└── CLAUDE.md           # session continuity
```

## Manifest (MV3, cross-browser)

```json
{
  "manifest_version": 3,
  "name": "Google Maps Defamation Review Calculator",
  "version": "0.1.0",
  "description": "Shows an adjusted Google Maps rating that accounts for reviews removed due to defamation complaints.",
  "content_scripts": [{
    "matches": ["*://www.google.com/maps/*", "*://www.google.de/maps/*"],
    "js": ["src/i18n.js", "src/scrape.js", "src/calc.js", "src/widget.js", "src/content.js"],
    "css": ["styles.css"],
    "run_at": "document_idle"
  }],
  "browser_specific_settings": {
    "gecko": { "id": "grc@mylesgearon.com", "strict_min_version": "109.0" }
  }
}
```

No `chrome.*` API calls — pure DOM — so the same source runs in both browsers.

## README content

- Title + one-paragraph framing: "Makes explicit the assumptions behind Google's ratings display when reviews have been removed. Defaults are editorial (assume removed reviews averaged 1 star) — adjust to taste."
- LaTeX formulas (both Adj and bounds).
- Screenshot.
- Install: unpacked load for Chrome; AMO steps for Firefox once published.
- Known limits: English + German only; breaks if Google changes disclosure phrasing; only appears on places with the disclosure.
- Contributing: adding locales = adding entries to `i18n.js`.

## Out of scope for v1

- Locales beyond en/de
- Safari port
- Slider value persistence across sessions
- Automated tests (manual verification on Of Eden + one en case)

## Verification

Before declaring done:
1. Load unpacked in Chrome, open an Of Eden-style place in `.com/maps` → widget appears, math correct.
2. Load in Firefox (about:debugging) → widget appears, math correct.
3. Switch to `.de/maps` version → widget appears, parses "1.278 Rezensionen" and "4,8" correctly.
4. Navigate to a place without the disclosure → no widget.
5. Navigate between places → widget removed and re-added cleanly, no duplicates.
