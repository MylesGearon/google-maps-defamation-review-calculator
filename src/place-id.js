import { debugLog } from './debug.js';

// Extracts Google Maps feature ID "0x[hex]:0x[hex]" from a URL.
// Tries ftid= query param first, then !1s token in data= blob.
// Returns null if neither is present (pre-hydration state).
export function extractFeatureId(url, { log = true } = {}) {
  try {
    const u = new URL(url);
    const ftid = u.searchParams.get('ftid');
    if (ftid && /^0x[0-9a-f]+:0x[0-9a-f]+$/i.test(ftid)) {
      const featureId = ftid.toLowerCase();
      if (log) debugLog('place-id', 'feature-id-from-ftid', { featureId, url });
      return featureId;
    }
  } catch { /* fall through */ }
  const matches = [...url.matchAll(/!1s(0x[0-9a-f]+:0x[0-9a-f]+)/ig)];
  const last = matches[matches.length - 1];
  const featureId = last ? last[1].toLowerCase() : null;
  if (log) {
    debugLog('place-id', 'feature-id-from-url', {
      featureId,
      matchCount: matches.length,
      matches: matches.map((m) => m[1].toLowerCase()),
      url,
    });
  }
  return featureId;
}

// Decimal CID for server-side joining. Right half of the feature ID.
export function featureIdToCid(featureId) {
  if (!featureId) return null;
  const right = featureId.split(':')[1];
  if (!right) return null;
  try { return BigInt(right).toString(); } catch { return null; }
}

export function normalizeText(s) {
  if (s == null) return null;
  const out = String(s).replace(/\s+/g, ' ').trim().toLowerCase();
  return out.length === 0 ? null : out;
}

export function normalizePhone(raw) {
  if (raw == null) return null;
  const digits = String(raw).replace(/\D+/g, '');
  if (digits.length < 10) return null;
  return '+' + digits;
}

function extractPhone(doc) {
  const el = doc.querySelector('[data-item-id^="phone:tel:"]');
  if (!el) return null;
  const id = el.getAttribute('data-item-id') || '';
  return normalizePhone(id.replace(/^phone:tel:/, ''));
}

function extractAddress(doc) {
  const el = doc.querySelector('[data-item-id="address"]');
  if (!el) return null;
  const aria = el.getAttribute('aria-label') || '';
  const stripped = aria.replace(/^(Address|Adresse):\s*/i, '').trim();
  return normalizeText(stripped || el.textContent || '');
}

function extractName(doc) {
  const el = doc.querySelector('[role="main"][aria-label]');
  if (!el) return null;
  return normalizeText(el.getAttribute('aria-label'));
}

export function extractPlaceDisplay(doc = document) {
  return {
    name: doc.querySelector('[role="main"][aria-label]')?.getAttribute('aria-label') || '',
    address: doc.querySelector('[data-item-id="address"]')?.getAttribute('aria-label')
      ?.replace(/^(Address|Adresse):\s*/i, '')
      .trim() || '',
  };
}

export function extractPlaceIds(doc = document, { log = true } = {}) {
  const url = doc.location?.href ?? doc.URL ?? '';
  const ids = {
    featureId: extractFeatureId(url, { log }),
    phone: extractPhone(doc),
    address: extractAddress(doc),
    name: extractName(doc),
  };
  if (log) debugLog('place-id', 'extract-place-ids', { ids, url });
  return ids;
}
