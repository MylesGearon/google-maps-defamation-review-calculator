import { I18N, detectLocale } from './i18n.js';
import { extractPlaceDisplay, extractPlaceIds } from './place-id.js';
import { footerHTML } from './footer.js';
import { renderOfficialWidget, renderWidget } from './widget.js';
import { debugLog } from './debug.js';

const STAR_PATH = 'M10 2L12.09 7.26L17.8 7.64L13.8 11.14L15.18 16.74L10 13.77L4.82 16.74L6.2 11.14L2.2 7.64L7.91 7.26Z';
const ARROW_SVG = `<svg viewBox="0 0 14 14" width="11" height="11" fill="none" aria-hidden="true"><path d="M5 3l4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function lowestCommonAncestor(a, b) {
  const ancestors = new Set();
  for (let n = a; n; n = n.parentNode) ancestors.add(n);
  for (let n = b; n; n = n.parentNode) {
    if (ancestors.has(n)) return n;
  }
  return null;
}

function findRoleImg(root, re) {
  const els = root.querySelectorAll('[role="img"][aria-label]');
  for (const el of els) {
    if (re.test(el.getAttribute('aria-label') || '')) return el;
  }
  return null;
}

export function findRatingBlock(root, locale) {
  const t = I18N[locale];
  const stars = findRoleImg(root, t.starsAriaRe);
  const count = findRoleImg(root, t.reviewsCountAriaRe);
  if (!stars || !count) return null;
  return lowestCommonAncestor(stars, count);
}

export function findReviewsTab(root, locale) {
  const t = I18N[locale];
  const tabs = root.querySelectorAll('button[role="tab"]');
  for (const tab of tabs) {
    if (t.reviewsTabAriaRe.test(tab.getAttribute('aria-label') || '')) return tab;
  }
  for (const tab of tabs) {
    if ((tab.textContent || '').includes(t.reviewsTabText)) return tab;
  }
  return null;
}

export function renderOverviewPlaceholder({ doc = document, locale, onClick }) {
  const t = I18N[locale];
  const root = doc.createElement('div');
  root.setAttribute('data-grc-overview', '1');
  root.className = 'grc-ov-root';
  root.innerHTML = `
    <button type="button" class="grc-ov-row" data-grc-overview-link>
      <span class="grc-ov-title">${t.eyebrow}</span>
      <div class="grc-ov-rating">
        <span class="grc-ov-score">???</span>
        <span class="grc-ov-stars" aria-hidden="true">${
          Array.from({ length: 5 }).map(() =>
            `<svg viewBox="0 0 20 20" class="grc-ov-star"><path d="${STAR_PATH}" fill="currentColor"/></svg>`
          ).join('')
        }</span>
      </div>
      <span class="grc-ov-chevron" aria-hidden="true">
        ${ARROW_SVG}
      </span>
    </button>
    ${footerHTML(locale)}
  `;
  const btn = root.querySelector('[data-grc-overview-link]');
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    if (onClick) onClick();
  });
  return root;
}

export function renderOverviewCached({ doc = document, locale, uuid, place, storage }) {
  const t = I18N[locale];
  const o = place.observed;
  const a = place.assumptions;
  const sumAccepted = [1,2,3,4,5].reduce((sum, k, i) => sum + k * (o.histogram[i] || 0), 0);
  const dateStr = new Date(place.updatedAt).toLocaleDateString(locale === 'de' ? 'de-DE' : 'en-US');
  if (o.numRemovedHi === 0) {
    const officialRoot = renderOfficialWidget({
      doc,
      locale,
      sumAccepted,
      numAccepted: o.numAccepted,
      asOfText: t.overviewAsOf(dateStr),
    });
    officialRoot.setAttribute('data-grc-overview', '1');
    officialRoot.setAttribute('data-grc-overview-cached', '1');
    return officialRoot;
  }
  const root = renderWidget({
    doc,
    locale,
    sumAccepted,
    numAccepted: o.numAccepted,
    numRemovedLo: o.numRemovedLo,
    numRemovedHi: o.numRemovedHi,
    initialAvgRemoved: a.avgRemoved,
    initialNumRemoved: a.numRemoved,
    asOfText: t.overviewAsOf(dateStr),
    onAssumptionsChange: storage && uuid
      ? (assumptions) => storage.updateAssumptions(uuid, assumptions, o)
          .catch((e) => console.warn('grc: persist failed', e))
      : null,
    onReset: storage && uuid
      ? async () => storage.resetToBuiltins(uuid, o)
      : null,
  });
  root.setAttribute('data-grc-overview', '1');
  root.setAttribute('data-grc-overview-cached', '1');
  return root;
}

function overviewStateKey(locale, ids, cachedHit) {
  return JSON.stringify({
    locale,
    ids,
    cachedUuid: cachedHit?.uuid || null,
  });
}

function overviewIdsKey(ids) {
  return JSON.stringify(ids);
}

export function tickOverview(doc = document, storage = null, onIdentity = null) {
  const order = detectLocale(doc) === 'de' ? ['de', 'en'] : ['en', 'de'];

  let block = null;
  let actualLocale = null;
  for (const loc of order) {
    const found = findRatingBlock(doc.body, loc);
    if (found) {
      block = found;
      actualLocale = loc;
      break;
    }
  }

  const existing = doc.querySelector('[data-grc-overview]');
  const reviewsTab = block ? findReviewsTab(doc.body, actualLocale) : null;
  const onReviewsTab = reviewsTab && reviewsTab.getAttribute('aria-selected') === 'true';
  debugLog('overview', 'tick-start', {
    foundBlock: Boolean(block),
    actualLocale,
    hasExisting: Boolean(existing),
    onReviewsTab,
  });

  if (!block || onReviewsTab) {
    if (existing) {
      debugLog('overview', 'remove-existing-hidden-context', { foundBlock: Boolean(block), onReviewsTab });
      existing.remove();
    }
    return null;
  }

  const ratingRowParent = block.parentNode;
  if (!ratingRowParent || !ratingRowParent.parentNode) return null;

  let rendered;
  let ids = storage ? extractPlaceIds(doc, { log: false }) : null;
  if (ids && onIdentity) {
    onIdentity({ ids, display: extractPlaceDisplay(doc) });
  }
  const idsKey = overviewIdsKey(ids);
  if (existing
      && existing.getAttribute('data-grc-overview-locale') === actualLocale
      && existing.getAttribute('data-grc-overview-ids') === idsKey) {
    debugLog('overview', 'reuse-existing-fast', { ids });
    return existing;
  }

  let cachedHit = null;
  if (storage) {
    debugLog('overview', 'ids-for-storage-lookup', { ids });
    cachedHit = storage.findPlace(ids, { allowFeatureIdFallback: false });
    debugLog('overview', 'storage-lookup', {
      ids,
      cachedUuid: cachedHit?.uuid || null,
      cachedIds: cachedHit?.place?.ids || null,
    });
  }

  const stateKey = overviewStateKey(actualLocale, ids, cachedHit);
  if (existing && existing.getAttribute('data-grc-overview-key') === stateKey) {
    debugLog('overview', 'reuse-existing', { stateKey });
    return existing;
  }

  if (existing) {
    debugLog('overview', 'replace-existing', {
      oldKey: existing.getAttribute('data-grc-overview-key'),
      newKey: stateKey,
    });
    existing.remove();
  }

  if (cachedHit) {
    debugLog('overview', 'render-cached', {
      uuid: cachedHit.uuid,
      ids,
      storedIds: cachedHit.place.ids,
    });
    rendered = renderOverviewCached({
      doc,
      locale: actualLocale,
      uuid: cachedHit.uuid,
      place: cachedHit.place,
      storage,
    });
  } else {
    debugLog('overview', 'render-placeholder', { ids });
    rendered = renderOverviewPlaceholder({
      doc,
      locale: actualLocale,
      onClick: () => {
        const tab = findReviewsTab(doc.body, actualLocale);
        if (tab) tab.click();
      },
    });
  }

  rendered.setAttribute('data-grc-overview-key', stateKey);
  rendered.setAttribute('data-grc-overview-locale', actualLocale);
  rendered.setAttribute('data-grc-overview-ids', idsKey);
  ratingRowParent.parentNode.insertBefore(rendered, ratingRowParent.nextSibling);
  return rendered;
}
