import { debugLog } from './debug.js';
import { featureIdToCid } from './place-id.js';

const STORAGE_KEY = 'grc';
const SCHEMA_VERSION = 1;
export const BUILTIN_DEFAULTS = { avgRemoved: 1.0, numRemovedFrac: 0.5 };
export const MAX_PLACES = 1000;

function emptyState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    defaults: { ...BUILTIN_DEFAULTS, updatedAt: Date.now() },
    places: {},
  };
}

function buildIndices(places) {
  const idx = { featureId: new Map(), phone: new Map(), address: new Map(), name: new Map() };
  for (const [uuid, place] of Object.entries(places)) {
    addToIndices(idx, uuid, place.ids);
    for (const alias of place.aliases || []) addToIndices(idx, uuid, alias);
  }
  return idx;
}

function addToIndices(idx, uuid, ids) {
  for (const field of ['featureId', 'phone', 'address', 'name']) {
    const val = ids?.[field];
    if (!val) continue;
    const arr = idx[field].get(val) || [];
    if (!arr.includes(uuid)) arr.push(uuid);
    idx[field].set(val, arr);
  }
}

function removeFromIndices(idx, uuid, ids) {
  for (const field of ['featureId', 'phone', 'address', 'name']) {
    const val = ids?.[field];
    if (!val) continue;
    const arr = idx[field].get(val);
    if (!arr) continue;
    const next = arr.filter((u) => u !== uuid);
    if (next.length === 0) idx[field].delete(val);
    else idx[field].set(val, next);
  }
}

function uuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'p-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function clampNumRemoved(n, lo, hi) {
  if (!Number.isFinite(n)) return hi;
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

function seedAssumptionsFromDefaults(defaults, observed) {
  const { numRemovedLo: lo, numRemovedHi: hi } = observed;
  const span = hi - lo;
  const numRemoved = clampNumRemoved(lo + (defaults.numRemovedFrac ?? 1) * span, lo, hi);
  return { avgRemoved: defaults.avgRemoved, numRemoved };
}

function idsEqual(a, b) {
  return ['featureId', 'phone', 'address', 'name'].every((f) => (a?.[f] ?? null) === (b?.[f] ?? null));
}

function normalizeIds(ids) {
  const next = { ...ids };
  const cid = featureIdToCid(next.featureId);
  if (cid) next.cid = cid;
  else delete next.cid;
  return next;
}

function normalizeObserved(observed, observedAt) {
  return { ...observed, observedAt };
}

function normalizeDisplay(placeOrDisplay) {
  return {
    name: placeOrDisplay?.display?.name ?? placeOrDisplay?.name ?? '',
    address: placeOrDisplay?.display?.address ?? placeOrDisplay?.address ?? '',
  };
}

function normalizeLoadedPlace(place) {
  if (!place) return place;
  place.ids = normalizeIds(place.ids || {});
  place.aliases = (place.aliases || []).map((alias) => normalizeIds(alias));
  place.display = normalizeDisplay(place);
  if (place.observed && !place.observed.observedAt) {
    place.observed = normalizeObserved(place.observed, place.updatedAt || Date.now());
  }
  return place;
}

function hasSecondaryConflict(storedIds, pageIds) {
  return ['phone', 'address', 'name'].some((field) =>
    storedIds?.[field] && pageIds?.[field] && storedIds[field] !== pageIds[field]
  );
}

export async function createStorage(backend) {
  const loaded = await backend.get(STORAGE_KEY);
  const state = loaded[STORAGE_KEY] || emptyState();
  if (!state.places) state.places = {};
  if (!state.defaults) state.defaults = { ...BUILTIN_DEFAULTS, updatedAt: Date.now() };
  for (const place of Object.values(state.places)) normalizeLoadedPlace(place);

  let indices = buildIndices(state.places);

  async function persist() {
    await backend.set({ [STORAGE_KEY]: state });
  }

  function findPlace(pageIds, { allowFeatureIdFallback = true } = {}) {
    debugLog('storage', 'find-place-start', { pageIds, allowFeatureIdFallback });

    // Primary: featureId lookup (authoritative, no N-of-N needed)
    if (pageIds.featureId) {
      const candidates = indices.featureId.get(pageIds.featureId) || [];
      debugLog('storage', 'find-place-feature-id-candidates', {
        featureId: pageIds.featureId,
        candidates,
      });
      if (candidates.length === 1) {
        const uuid = candidates[0];
        const place = state.places[uuid];
        const secondaryConflict = place ? hasSecondaryConflict(place.ids, pageIds) : false;
        debugLog('storage', 'find-place-feature-id-candidate', {
          uuid,
          storedIds: place?.ids || null,
          pageIds,
          secondaryConflict,
        });
        if (place && !secondaryConflict) {
          debugLog('storage', 'find-place-hit-feature-id', { uuid, storedIds: place.ids });
          return { uuid, place };
        }
      }
      if (!allowFeatureIdFallback) {
        debugLog('storage', 'find-place-miss-feature-id-no-fallback', { pageIds });
        return null;
      }
    }

    // Fallback: 2-of-3 match on phone/address/name
    const present = ['phone', 'address', 'name'].filter((f) => pageIds[f]);
    if (present.length < 2) {
      debugLog('storage', 'find-place-miss-insufficient-secondary-ids', { pageIds, present });
      return null;
    }

    const tally = new Map();
    for (const field of present) {
      const candidates = indices[field].get(pageIds[field]) || [];
      for (const uuid of candidates) {
        tally.set(uuid, (tally.get(uuid) || 0) + 1);
      }
    }

    const required = 2;
    let best = null;
    for (const [uuid, hits] of tally) {
      if (hits < required) continue;
      const place = state.places[uuid];
      if (!place) continue;
      if (!best
          || hits > best.hits
          || (hits === best.hits && place.updatedAt > best.place.updatedAt)) {
        best = { uuid, place, hits };
      }
    }

    if (!best) {
      debugLog('storage', 'find-place-miss-fallback', {
        pageIds,
        present,
        tally: Array.from(tally.entries()),
      });
      return null;
    }

    // If page has a featureId and the matched place already has a different one, reject
    if (pageIds.featureId && best.place.ids.featureId && best.place.ids.featureId !== pageIds.featureId) {
      debugLog('storage', 'find-place-reject-feature-id-mismatch', {
        pageIds,
        uuid: best.uuid,
        storedIds: best.place.ids,
      });
      return null;
    }

    // Backfill: if matched via fallback and place has no featureId but page does, attach it
    if (pageIds.featureId && !best.place.ids.featureId) {
      debugLog('storage', 'find-place-backfill-feature-id', {
        uuid: best.uuid,
        featureId: pageIds.featureId,
        oldIds: best.place.ids,
      });
      best.place.ids = normalizeIds({ ...best.place.ids, featureId: pageIds.featureId });
      addToIndices(indices, best.uuid, best.place.ids);
    }

    debugLog('storage', 'find-place-hit-fallback', {
      uuid: best.uuid,
      hits: best.hits,
      pageIds,
      storedIds: best.place.ids,
    });
    return { uuid: best.uuid, place: best.place };
  }

  function stripConflictingFeatureId(ids) {
    if (!ids?.featureId) return ids;
    const candidates = indices.featureId.get(ids.featureId) || [];
    const conflicts = candidates.some((candidateUuid) => {
      const place = state.places[candidateUuid];
      return place && hasSecondaryConflict(place.ids, ids);
    });
    if (conflicts) {
      debugLog('storage', 'strip-conflicting-feature-id', { ids, candidates });
    }
    return conflicts ? normalizeIds({ ...ids, featureId: null }) : normalizeIds(ids);
  }

  function findUniqueNameOnlyPlace(ids) {
    if (!ids?.featureId || !ids?.name) return null;
    const candidates = (indices.name.get(ids.name) || [])
      .map((candidateUuid) => ({ uuid: candidateUuid, place: state.places[candidateUuid] }))
      .filter(({ place }) =>
        place
        && !place.ids.featureId
        && place.ids.name === ids.name
        && !hasSecondaryConflict(place.ids, ids)
      );
    return candidates.length === 1 ? candidates[0] : null;
  }

  function evictOldestIfNeeded() {
    const entries = Object.entries(state.places);
    if (entries.length <= MAX_PLACES) return;
    let oldestUuid = null;
    let oldestAt = Infinity;
    for (const [u, p] of entries) {
      if (p.updatedAt < oldestAt) { oldestAt = p.updatedAt; oldestUuid = u; }
    }
    if (oldestUuid) {
      removeFromIndices(indices, oldestUuid, state.places[oldestUuid].ids);
      for (const a of state.places[oldestUuid].aliases || []) {
        removeFromIndices(indices, oldestUuid, a);
      }
      delete state.places[oldestUuid];
    }
  }

  async function upsertPlace({ ids, observed, locale, display, now = Date.now() }) {
    const safeIds = stripConflictingFeatureId(normalizeIds(ids));
    debugLog('storage', 'upsert-start', {
      ids,
      safeIds,
      locale,
      display,
      observedSummary: {
        score: observed.score,
        numAccepted: observed.numAccepted,
        numRemovedLo: observed.numRemovedLo,
        numRemovedHi: observed.numRemovedHi,
      },
      now,
    });
    const hit = findPlace(safeIds) || findUniqueNameOnlyPlace(safeIds);
    if (hit) {
      const place = hit.place;
      const oldIds = { ...place.ids };
      if (!idsEqual(oldIds, safeIds)) {
        place.aliases = place.aliases || [];
        if (!place.aliases.some((a) => idsEqual(a, oldIds))) {
          place.aliases.push(oldIds);
          addToIndices(indices, hit.uuid, oldIds);
        }
        place.ids = normalizeIds(safeIds);
        addToIndices(indices, hit.uuid, place.ids);
      }
      place.observed = normalizeObserved(observed, now);
      place.locale = locale;
      place.display = { ...display };
      place.name = display.name;
      place.address = display.address;
      // clamp stored numRemoved if range shifted
      place.assumptions.numRemoved = clampNumRemoved(
        place.assumptions.numRemoved, observed.numRemovedLo, observed.numRemovedHi
      );
      place.updatedAt = now;
      await persist();
      debugLog('storage', 'upsert-update-existing', {
        uuid: hit.uuid,
        oldIds,
        newIds: place.ids,
        display,
      });
      return { uuid: hit.uuid, place, isNew: false };
    }

    const newUuid = uuid();
    const place = {
      ids: normalizeIds(safeIds),
      aliases: [],
      display: { ...display },
      name: display.name,
      address: display.address,
      locale,
      observed: normalizeObserved(observed, now),
      assumptions: seedAssumptionsFromDefaults(state.defaults, observed),
      updatedAt: now,
    };
    state.places[newUuid] = place;
    addToIndices(indices, newUuid, place.ids);
    evictOldestIfNeeded();
    await persist();
    debugLog('storage', 'upsert-create-new', {
      uuid: newUuid,
      ids: place.ids,
      display,
    });
    return { uuid: newUuid, place, isNew: true };
  }

  async function updateAssumptions(targetUuid, assumptions, observed, now = Date.now()) {
    const place = state.places[targetUuid];
    if (!place) return null;
    place.assumptions = { ...assumptions };
    place.updatedAt = now;
    // Update global defaults to mirror this change
    const span = observed.numRemovedHi - observed.numRemovedLo;
    const frac = span === 0 ? 1 : (assumptions.numRemoved - observed.numRemovedLo) / span;
    state.defaults = {
      avgRemoved: assumptions.avgRemoved,
      numRemovedFrac: Math.max(0, Math.min(1, frac)),
      updatedAt: now,
    };
    await persist();
    return place;
  }

  async function resetToBuiltins(targetUuid, observed, now = Date.now()) {
    state.defaults = { ...BUILTIN_DEFAULTS, updatedAt: now };
    const place = state.places[targetUuid];
    if (place && observed) {
      place.assumptions = seedAssumptionsFromDefaults(state.defaults, observed);
      place.updatedAt = now;
    }
    await persist();
    return place ? { ...place.assumptions } : null;
  }

  return {
    getDefaults() { return { ...state.defaults }; },
    getAllPlaces() { return state.places; },
    findPlace,
    upsertPlace,
    updateAssumptions,
    resetToBuiltins,
    _state: state,
    _indices: () => indices,
    _persist: persist,
  };
}
