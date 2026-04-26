import { I18N } from './i18n.js';

const WORD_NUMBERS = {
  en: {
    one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  },
  de: {
    eins: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5,
    sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10,
  },
};

export function normalizeNumber(raw, locale) {
  let s = String(raw).replace(/\u00a0/g, ' ').trim();
  if (locale === 'de') {
    s = s.replace(/\./g, '');
  } else if (locale === 'en') {
    s = s.replace(/,/g, '');
  } else {
    const hasComma = s.includes(',');
    const hasDot = s.includes('.');
    if (hasComma && !hasDot) s = s.replace(/,/g, '');
    else if (hasDot && !hasComma) s = s.replace(/\./g, '');
  }
  return parseInt(s, 10);
}

function parseCountToken(raw, locale) {
  const numeric = normalizeNumber(raw, locale);
  if (Number.isFinite(numeric)) return numeric;
  const normalized = String(raw).trim().toLowerCase();
  return WORD_NUMBERS[locale]?.[normalized] ?? NaN;
}

export function parseDisclosure(root, locale) {
  const re = I18N[locale].disclosureRe;
  const doc = root.ownerDocument || root;
  const walker = doc.createTreeWalker(root, doc.defaultView.NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const m = node.nodeValue && node.nodeValue.match(re);
    if (m) {
      return {
        node,
        numRemovedLo: parseCountToken(m[1], locale),
        numRemovedHi: parseCountToken(m[2], locale),
      };
    }
  }
  return null;
}

export function parseHistogram(root, locale) {
  const re = I18N[locale].histogramRe;
  const rows = root.querySelectorAll('tr[role="img"][aria-label]');
  const counts = {};
  for (const row of rows) {
    const label = row.getAttribute('aria-label');
    const m = label && label.match(re);
    if (!m) continue;
    const star = parseInt(m[1], 10);
    const count = normalizeNumber(m[2], locale);
    if (star >= 1 && star <= 5 && Number.isFinite(count)) {
      counts[star] = count;
    }
  }
  if (Object.keys(counts).length === 0) return null;
  let sumAccepted = 0, numAccepted = 0;
  for (let k = 1; k <= 5; k++) {
    const c = counts[k] || 0;
    sumAccepted += k * c;
    numAccepted += c;
  }
  if (numAccepted === 0) return null;
  return { sumAccepted, numAccepted, counts };
}
