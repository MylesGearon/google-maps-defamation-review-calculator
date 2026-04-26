import { I18N, detectLocale } from './i18n.js';
import { parseDisclosure, parseHistogram } from './scrape.js';
import { renderWidget, renderErrorWidget, renderOfficialWidget } from './widget.js';
import { extractPlaceDisplay, extractPlaceIds } from './place-id.js';
import { debugLog } from './debug.js';

function identityHintMatches(ids, hint) {
  if (!hint?.ids) return false;
  if (ids.featureId && hint.ids.featureId) return ids.featureId === hint.ids.featureId;
  return ids.name && hint.ids.name && ids.name === hint.ids.name;
}

function mergeIdentityHint(ids, display, hint) {
  if (!identityHintMatches(ids, hint)) return { ids, display };
  return {
    ids: {
      featureId: ids.featureId || hint.ids.featureId || null,
      phone: ids.phone || hint.ids.phone || null,
      address: ids.address || hint.ids.address || null,
      name: ids.name || hint.ids.name || null,
    },
    display: {
      name: display.name || hint.display?.name || '',
      address: display.address || hint.display?.address || '',
    },
  };
}

function findReviewsTab(root, locale) {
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

function lowestCommonAncestor(a, b) {
  const ancestors = new Set();
  for (let n = a; n; n = n.parentNode) ancestors.add(n);
  for (let n = b; n; n = n.parentNode) {
    if (ancestors.has(n)) return n;
  }
  return null;
}

function climbToChildOf(node, ancestor) {
  let cur = node;
  while (cur && cur.parentNode !== ancestor) cur = cur.parentNode;
  return cur;
}

function findHistogramRow(root, locale) {
  const re = I18N[locale].histogramRe;
  const rows = root.querySelectorAll('tr[role="img"][aria-label]');
  for (const row of rows) {
    if (re.test(row.getAttribute('aria-label') || '')) return row;
  }
  return null;
}

function findDisclaimerNode(root, locale) {
  const re = I18N[locale].disclaimerRe;
  const doc = root.ownerDocument || root;
  const walker = doc.createTreeWalker(root, doc.defaultView.NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (re.test(node.nodeValue || '')) return node;
  }
  return null;
}

function nearestBlockAncestor(node) {
  const doc = node.ownerDocument;
  const win = doc.defaultView;
  let el = node.parentElement;
  while (el && el !== doc.body) {
    const style = win.getComputedStyle(el);
    if (style && style.display && !style.display.startsWith('inline')) return el;
    el = el.parentElement;
  }
  return null;
}

function insertionFromAnchors(...anchors) {
  const present = anchors.filter(Boolean);
  if (present.length < 2) return null;
  const sidebar = lowestCommonAncestor(present[0], present[1]);
  if (!sidebar) return null;
  const tops = present.map((a) => climbToChildOf(a, sidebar)).filter(Boolean);
  if (tops.length < 2) return null;
  const earlier = tops[0].compareDocumentPosition(tops[1]) & 4 ? tops[0] : tops[1];
  return { parent: sidebar, before: earlier };
}

export function findInsertionPoint(root, locale) {
  return insertionFromAnchors(findHistogramRow(root, locale), findDisclaimerNode(root, locale));
}

export function findFallbackInsertionPoint(root, locale, disclosureNode) {
  const histogram = findHistogramRow(root, locale);
  const disclaimer = findDisclaimerNode(root, locale);
  const anchored = insertionFromAnchors(disclosureNode, histogram || disclaimer);
  if (anchored) return anchored;
  const block = nearestBlockAncestor(disclosureNode);
  if (block && block.parentNode) return { parent: block.parentNode, before: block };
  return null;
}

export async function tick(doc = document, storage = null, identityHint = null) {
  const preferred = detectLocale(doc);
  const order = preferred === 'de' ? ['de', 'en'] : ['en', 'de'];

  let disclosure = null;
  let actualLocale = null;
  for (const loc of order) {
    const found = parseDisclosure(doc.body, loc);
    if (found) { disclosure = found; actualLocale = loc; break; }
  }
  if (!actualLocale) actualLocale = preferred;

  const existing = doc.querySelector('[data-grc-widget]:not([data-grc-overview])');
  const reviewsTab = findReviewsTab(doc.body, actualLocale);
  const onReviewsTab = !reviewsTab || reviewsTab.getAttribute('aria-selected') === 'true';
  debugLog('reviews', 'tick-start', {
    hasDisclosure: Boolean(disclosure),
    actualLocale,
    hasExisting: Boolean(existing),
    onReviewsTab,
  });

  if (!onReviewsTab) {
    if (existing) existing.remove();
    return null;
  }

  if (existing) {
    debugLog('reviews', 'reuse-existing', {});
    return existing;
  }

  const histogram = parseHistogram(doc.body, actualLocale);
  const insertion = findInsertionPoint(doc.body, actualLocale);

  if (histogram && insertion) {
    if (!disclosure) {
      if (!reviewsTab) return null;
      const observed = {
        score: histogram.sumAccepted / histogram.numAccepted,
        numAccepted: histogram.numAccepted,
        numRemovedLo: 0,
        numRemovedHi: 0,
        histogram: [1,2,3,4,5].map((k) => histogram.counts[k] || 0),
      };
      if (storage) {
        const ids = extractPlaceIds(doc);
        const display = extractPlaceDisplay(doc);
        const identity = mergeIdentityHint(ids, display, identityHint);
        await storage.upsertPlace({
          ids: identity.ids,
          observed,
          locale: actualLocale,
          display: identity.display,
        });
      }
      const widget = renderOfficialWidget({
        doc,
        locale: actualLocale,
        sumAccepted: histogram.sumAccepted,
        numAccepted: histogram.numAccepted,
      });
      insertion.parent.insertBefore(widget, insertion.before);
      return widget;
    }

    const observed = {
      score: histogram.sumAccepted / histogram.numAccepted,
      numAccepted: histogram.numAccepted,
      numRemovedLo: disclosure.numRemovedLo,
      numRemovedHi: disclosure.numRemovedHi,
      histogram: [1,2,3,4,5].map((k) => histogram.counts[k] || 0),
    };
    let initialAvg = 1;
    let initialNum = null;
    let placeUuid = null;

    if (storage) {
      const ids = extractPlaceIds(doc);
      const display = extractPlaceDisplay(doc);
      const identity = mergeIdentityHint(ids, display, identityHint);
      debugLog('reviews', 'upsert-before', {
        ids: identity.ids,
        display: identity.display,
        rawIds: ids,
        rawDisplay: display,
        identityHint,
        observed,
      });
      const result = await storage.upsertPlace({
        ids: identity.ids,
        observed,
        locale: actualLocale,
        display: identity.display,
      });
      debugLog('reviews', 'upsert-after', {
        uuid: result.uuid,
        isNew: result.isNew,
        storedIds: result.place.ids,
        storedDisplay: { name: result.place.name, address: result.place.address },
      });
      placeUuid = result.uuid;
      initialAvg = result.place.assumptions.avgRemoved;
      initialNum = result.place.assumptions.numRemoved;
    }

    const widget = renderWidget({
      doc,
      locale: actualLocale,
      sumAccepted: histogram.sumAccepted,
      numAccepted: histogram.numAccepted,
      numRemovedLo: disclosure.numRemovedLo,
      numRemovedHi: disclosure.numRemovedHi,
      initialAvgRemoved: initialAvg,
      initialNumRemoved: initialNum,
      onAssumptionsChange: storage && placeUuid
        ? (a) => storage.updateAssumptions(placeUuid, a, observed)
            .catch((e) => console.warn('grc: persist failed', e))
        : null,
      onReset: storage && placeUuid
        ? async () => {
            const assumptions = await storage.resetToBuiltins(placeUuid, observed);
            return assumptions;
          }
        : null,
    });
    insertion.parent.insertBefore(widget, insertion.before);
    return widget;
  }

  if (!disclosure) {
    if (existing) {
      debugLog('reviews', 'remove-existing-no-disclosure', {});
      existing.remove();
    }
    return null;
  }

  const fallback = insertion || findFallbackInsertionPoint(doc.body, actualLocale, disclosure.node);
  if (!fallback) return null;
  const errorWidget = renderErrorWidget({ doc, locale: actualLocale });
  fallback.parent.insertBefore(errorWidget, fallback.before);
  return errorWidget;
}
