import { I18N } from './i18n.js';
import { adjusted, bounds, format } from './calc.js';
import { footerHTML } from './footer.js';

const ISSUE_URL = 'https://github.com/mylesgearon/googleReviewCalculator/issues/new';

export function renderErrorWidget({ doc = document, locale }) {
  const t = I18N[locale];
  const root = doc.createElement('div');
  root.setAttribute('data-grc-widget', '1');
  root.setAttribute('data-grc-error', '1');
  root.className = 'grc-root';
  root.innerHTML = `
    <div class="grc-card grc-card-error">
      <div class="grc-main">
        <div class="grc-eyebrow">${t.eyebrow}</div>
        <div class="grc-error-title">${t.errorTitle}</div>
        <div class="grc-error-body">${t.errorBody}</div>
        <a href="${ISSUE_URL}" class="grc-error-link" target="_blank" rel="noopener">${t.errorLink}</a>
      </div>
    </div>
  `;
  return root;
}

export function renderOfficialWidget({
  doc = document,
  locale,
  asOfText = null,
}) {
  const t = I18N[locale];
  const root = doc.createElement('div');
  root.setAttribute('data-grc-widget', '1');
  root.setAttribute('data-grc-official', '1');
  root.className = 'grc-root';

  root.innerHTML = `
    <div class="grc-card">
      <div class="grc-main">
        <div class="grc-eyebrow">${t.eyebrow}</div>
        ${asOfText ? `<div class="grc-asof">${asOfText}</div>` : ''}
        <div class="grc-official-badge">${t.officialBadge}</div>
      </div>
      ${footerHTML(locale)}
    </div>
  `;

  return root;
}

const STAR_PATH = 'M10 2L12.09 7.26L17.8 7.64L13.8 11.14L15.18 16.74L10 13.77L4.82 16.74L6.2 11.14L2.2 7.64L7.91 7.26Z';
const INFO_SVG = `
  <svg width="13" height="13" viewBox="0 0 13 13" fill="none" aria-hidden="true">
    <circle cx="6.5" cy="6.5" r="5.75" stroke="currentColor" stroke-width="1.25"/>
    <path d="M6.5 5.5v4" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>
    <circle cx="6.5" cy="3.75" r=".75" fill="currentColor"/>
  </svg>`;

function infoBtn(popoverText, ariaLabel, align = 'center') {
  return `
    <button class="grc-info-btn" type="button" aria-label="${ariaLabel}" tabindex="0">
      ${INFO_SVG}
      <div class="grc-popover grc-popover-${align}">${popoverText}</div>
    </button>`;
}

function pct(value, min, max) {
  return ((value - min) / (max - min) * 100).toFixed(1) + '%';
}

export function renderWidget({
  doc = document,
  locale,
  sumAccepted,
  numAccepted,
  numRemovedLo,
  numRemovedHi,
  initialAvgRemoved = 1,
  initialNumRemoved = null,
  onAssumptionsChange = null,
  onReset = null,
  asOfText = null,
}) {
  const t = I18N[locale];
  const root = doc.createElement('div');
  root.setAttribute('data-grc-widget', '1');
  root.className = 'grc-root';

  const startAvg = initialAvgRemoved;
  const startNum = initialNumRemoved == null
    ? Math.floor((numRemovedLo + numRemovedHi) / 2)
    : Math.max(numRemovedLo, Math.min(numRemovedHi, initialNumRemoved));
  const b = bounds(sumAccepted, numAccepted, numRemovedHi);

  root.innerHTML = `
    <div class="grc-card">
      <div class="grc-main">
        <div class="grc-eyebrow-row">
          <div class="grc-eyebrow">${t.eyebrow}</div>
          ${infoBtn(`${t.rangePopover(`<span data-grc-range-min>${format(b.min, locale)}</span>`, `<span data-grc-range-max>${format(b.max, locale)}</span>`)}<br><br>${t.removedPctPopover(format((numRemovedLo / (numAccepted + numRemovedLo)) * 100, locale, 1) + '%', format((numRemovedHi / (numAccepted + numRemovedHi)) * 100, locale, 1) + '%')}`, t.eyebrow, 'down-left')}
        </div>
        ${asOfText ? `<div class="grc-asof">${asOfText}</div>` : ''}
        <div class="grc-grid">
          <div class="grc-score">
            <span class="grc-score-tilde">~</span><span class="grc-score-num" data-grc-score></span>
          </div>
          <div class="grc-stars-wrap">
            <div class="grc-stars" data-grc-stars aria-hidden="true"></div>
          </div>

          <span class="grc-ltext grc-removed-label">~<span class="grc-removed-current" data-grc-removed-pct></span> ${t.removedPctLabel}</span>
          <div class="grc-removed-track">
            <div class="grc-removed-removed" data-grc-removed-removed></div>
            <div class="grc-removed-allowed" data-grc-removed-allowed></div>
            <div class="grc-removed-tick" data-grc-removed-tick-lo></div>
            <div class="grc-removed-tick" data-grc-removed-tick-hi></div>
          </div>
        </div>
      </div>

      <details class="grc-details">
        <summary class="grc-accordion-btn">
          <span>${t.accordionLabel}</span>
          <svg class="grc-chevron" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path d="M3 5l4 4 4-4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </summary>
        <div class="grc-accordion-inner">

          <div class="grc-accordion-header">
            <button type="button" class="grc-reset-btn" data-grc-reset aria-label="${t.resetLabel}">${t.resetLabel}</button>
          </div>

          <div class="grc-slider-row">
            <div class="grc-slider-label">
              <div class="grc-slider-label-left">
                <span class="grc-ltext">${t.avgRemovedLabel}</span>
                ${infoBtn(t.avgRemovedPopover, t.avgRemovedLabel)}
              </div>
              <span class="grc-val" data-grc-avg-removed-val></span>
            </div>
            <input type="range" data-grc-avg-removed min="1.0" max="5.0" step="0.1" value="${startAvg}"
              aria-label="${t.avgRemovedLabel}">
          </div>

          <div class="grc-slider-row">
            <div class="grc-slider-label">
              <div class="grc-slider-label-left">
                <span class="grc-ltext">${t.numRemovedLabel}</span>
                ${infoBtn(t.numRemovedPopover(numRemovedLo, numRemovedHi), t.numRemovedLabel)}
              </div>
              <span class="grc-val" data-grc-num-removed-val></span>
            </div>
            <input type="range" data-grc-num-removed min="${numRemovedLo}" max="${numRemovedHi}" step="1" value="${startNum}"
              aria-label="${t.numRemovedLabel}">
          </div>

        </div>
      </details>

      ${footerHTML(locale)}

    </div>
  `;

  const starsEl = root.querySelector('[data-grc-stars]');
  for (let i = 0; i < 5; i++) {
    const wrap = doc.createElement('div');
    wrap.className = 'grc-star-wrap';
    wrap.innerHTML = `
      <svg viewBox="0 0 20 20" class="grc-star-bg"><path d="${STAR_PATH}" fill="currentColor"/></svg>
      <svg viewBox="0 0 20 20" class="grc-star-fill"><path d="${STAR_PATH}" fill="currentColor"/></svg>`;
    starsEl.appendChild(wrap);
  }
  const starFills = starsEl.querySelectorAll('.grc-star-fill');

  const avgRemovedInput = root.querySelector('[data-grc-avg-removed]');
  const numRemovedInput = root.querySelector('[data-grc-num-removed]');
  const bigEl = root.querySelector('[data-grc-score]');
  const avgRemovedValEl = root.querySelector('[data-grc-avg-removed-val]');
  const numRemovedValEl = root.querySelector('[data-grc-num-removed-val]');
  const removedPctEl = root.querySelector('[data-grc-removed-pct]');
  const allowedEl = root.querySelector('[data-grc-removed-allowed]');
  const removedEl = root.querySelector('[data-grc-removed-removed]');
  const tickLoEl = root.querySelector('[data-grc-removed-tick-lo]');
  const tickHiEl = root.querySelector('[data-grc-removed-tick-hi]');

  const boundaryAtLo = (numRemovedLo / (numAccepted + numRemovedLo)) * 100;
  const boundaryAtHi = (numRemovedHi / (numAccepted + numRemovedHi)) * 100;
  tickLoEl.style.left = boundaryAtLo.toFixed(2) + '%';
  tickHiEl.style.left = boundaryAtHi.toFixed(2) + '%';

  function updateStars(score) {
    starFills.forEach((el, i) => {
      const fill = Math.min(1, Math.max(0, score - i));
      const clipRight = ((1 - fill) * 100).toFixed(1) + '%';
      el.style.clipPath = `inset(0 ${clipRight} 0 0)`;
    });
  }

  function update() {
    const avgRemoved = parseFloat(avgRemovedInput.value);
    const numRemoved = parseInt(numRemovedInput.value, 10);
    const score = adjusted(sumAccepted, numAccepted, avgRemoved, numRemoved);
    bigEl.textContent = format(score, locale);
    avgRemovedValEl.textContent = format(avgRemoved, locale, 1);
    numRemovedValEl.textContent = String(numRemoved);
    avgRemovedInput.style.setProperty('--grc-pct', pct(avgRemoved, 1, 5));
    numRemovedInput.style.setProperty('--grc-pct', pct(numRemoved, numRemovedLo, numRemovedHi));
    const removedPct = (numRemoved / (numAccepted + numRemoved)) * 100;
    const allowedPct = 100 - removedPct;
    removedPctEl.textContent = format(removedPct, locale, 1) + '%';
    allowedEl.style.width = allowedPct.toFixed(2) + '%';
    removedEl.style.width = removedPct.toFixed(2) + '%';
    updateStars(score);
  }

  avgRemovedInput.addEventListener('input', update);
  numRemovedInput.addEventListener('input', update);
  update();

  function emitChange() {
    if (onAssumptionsChange) {
      onAssumptionsChange({
        avgRemoved: parseFloat(avgRemovedInput.value),
        numRemoved: parseInt(numRemovedInput.value, 10),
      });
    }
  }
  avgRemovedInput.addEventListener('change', emitChange);
  numRemovedInput.addEventListener('change', emitChange);

  const resetBtn = root.querySelector('[data-grc-reset]');
  resetBtn.addEventListener('click', () => {
    if (onReset) {
      Promise.resolve(onReset()).then((assumptions) => {
        if (assumptions) {
          avgRemovedInput.value = String(assumptions.avgRemoved);
          numRemovedInput.value = String(assumptions.numRemoved);
        }
        update();
      }).catch((e) => console.warn('grc: persist failed', e));
    } else {
      update();
    }
  });

  return root;
}
