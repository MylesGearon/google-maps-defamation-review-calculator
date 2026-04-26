import { describe, it, expect, beforeEach } from 'vitest';
import { createFakeStorage } from './helpers/fake-storage.js';
import { createStorage, BUILTIN_DEFAULTS } from '../src/storage.js';

describe('createStorage init', () => {
  it('seeds an empty schema on first run', async () => {
    const fake = createFakeStorage();
    const s = await createStorage(fake);
    expect(s.getDefaults()).toEqual(expect.objectContaining(BUILTIN_DEFAULTS));
    expect(s.getAllPlaces()).toEqual({});
  });

  it('loads existing schema from backend', async () => {
    const fake = createFakeStorage({
      grc: {
        schemaVersion: 1,
        defaults: { avgRemoved: 2.5, numRemovedFrac: 0.5, updatedAt: 100 },
        places: {},
      },
    });
    const s = await createStorage(fake);
    expect(s.getDefaults().avgRemoved).toBe(2.5);
    expect(s.getDefaults().numRemovedFrac).toBe(0.5);
  });
});

describe('findPlace match rule', () => {
  async function withPlaces(places) {
    const fake = createFakeStorage({
      grc: { schemaVersion: 1, defaults: { ...BUILTIN_DEFAULTS, updatedAt: 0 }, places },
    });
    return createStorage(fake);
  }

  const fullPlace = {
    ids: { phone: '+493043660007', address: 'addr a', name: 'name a' },
    aliases: [],
    name: 'Name A',
    address: 'Addr A',
    locale: 'en',
    observed: { score: 4, numAccepted: 100, numRemovedLo: 5, numRemovedHi: 10, histogram: [60,20,10,5,5] },
    assumptions: { avgRemoved: 1, numRemoved: 10 },
    updatedAt: 1000,
  };

  const placeWithFeatureId = {
    ...fullPlace,
    ids: { featureId: '0xabc:0xdef', phone: '+493043660007', address: 'addr a', name: 'name a' },
  };

  it('hits on 3-of-3 match', async () => {
    const s = await withPlaces({ uuid1: fullPlace });
    const hit = s.findPlace({ phone: '+493043660007', address: 'addr a', name: 'name a' });
    expect(hit.uuid).toBe('uuid1');
  });

  it('hits on 2-of-3 match (phone drift)', async () => {
    const s = await withPlaces({ uuid1: fullPlace });
    const hit = s.findPlace({ phone: '+999', address: 'addr a', name: 'name a' });
    expect(hit.uuid).toBe('uuid1');
  });

  it('hits on 2-of-3 match (name drift)', async () => {
    const s = await withPlaces({ uuid1: fullPlace });
    const hit = s.findPlace({ phone: '+493043660007', address: 'addr a', name: 'renamed' });
    expect(hit.uuid).toBe('uuid1');
  });

  it('misses on 1-of-3 match', async () => {
    const s = await withPlaces({ uuid1: fullPlace });
    expect(s.findPlace({ phone: '+999', address: 'addr a', name: 'other' })).toBeNull();
  });

  it('with 2 ids available, requires both to match', async () => {
    const s = await withPlaces({ uuid1: fullPlace });
    const hit = s.findPlace({ phone: null, address: 'addr a', name: 'name a' });
    expect(hit.uuid).toBe('uuid1');
    expect(s.findPlace({ phone: null, address: 'addr a', name: 'other' })).toBeNull();
  });

  it('with 0–1 ids available, treats as miss', async () => {
    const s = await withPlaces({ uuid1: fullPlace });
    expect(s.findPlace({ phone: null, address: 'addr a', name: null })).toBeNull();
    expect(s.findPlace({ phone: null, address: null, name: null })).toBeNull();
  });

  it('looks up via aliases', async () => {
    const place = {
      ...fullPlace,
      ids: { phone: '+493043660007', address: 'new addr', name: 'new name' },
      aliases: [{ phone: null, address: 'old addr', name: 'old name' }],
    };
    const s = await withPlaces({ uuid1: place });
    const hit = s.findPlace({ phone: null, address: 'old addr', name: 'old name' });
    expect(hit.uuid).toBe('uuid1');
  });

  it('tiebreaks on most recent updatedAt', async () => {
    const s = await withPlaces({
      old: { ...fullPlace, updatedAt: 100 },
      newer: { ...fullPlace, updatedAt: 999, ids: { ...fullPlace.ids, name: 'name b' } },
    });
    // both match phone+address
    const hit = s.findPlace({ phone: '+493043660007', address: 'addr a', name: 'mystery' });
    expect(hit.uuid).toBe('newer');
  });

  it('matches by featureId alone (no phone/address/name)', async () => {
    const s = await withPlaces({ uuid1: placeWithFeatureId });
    const hit = s.findPlace({ featureId: '0xabc:0xdef', phone: null, address: null, name: null });
    expect(hit.uuid).toBe('uuid1');
  });

  it('does not match across different featureIds even if phone+address match', async () => {
    const s = await withPlaces({ uuid1: placeWithFeatureId });
    // Same phone+address but different featureId — featureId should win and mismatch
    const hit = s.findPlace({ featureId: '0x111:0x222', phone: '+493043660007', address: 'addr a', name: null });
    expect(hit).toBeNull();
  });

  it('backfills featureId onto place matched via 2-of-3 fallback', async () => {
    const s = await withPlaces({ uuid1: fullPlace });
    // fullPlace has no featureId; match via phone+address, attach featureId
    const hit = s.findPlace({ featureId: '0xabc:0xdef', phone: '+493043660007', address: 'addr a', name: null });
    expect(hit.uuid).toBe('uuid1');
    expect(hit.place.ids.featureId).toBe('0xabc:0xdef');
    // Subsequent lookup by featureId alone now succeeds
    const hit2 = s.findPlace({ featureId: '0xabc:0xdef', phone: null, address: null, name: null });
    expect(hit2.uuid).toBe('uuid1');
  });

  it('eviction cleans up featureId index', async () => {
    const fake = createFakeStorage({
      grc: { schemaVersion: 1, defaults: { ...BUILTIN_DEFAULTS, updatedAt: 0 }, places: {} },
    });
    const s = await createStorage(fake);
    const observed = { score: 4, numAccepted: 100, numRemovedLo: 5, numRemovedHi: 10, histogram: [50,30,10,5,5] };
    // Fill to MAX_PLACES with featureId on the first one
    await s.upsertPlace({
      ids: { featureId: '0xdead:0xbeef', phone: '+0', address: 'a0', name: 'n0' },
      observed, locale: 'en', display: { name: 'N0', address: 'A0' }, now: 1000,
    });
    for (let i = 1; i < 1000; i++) {
      await s.upsertPlace({
        ids: { phone: `+${i}`, address: `a${i}`, name: `n${i}` },
        observed, locale: 'en', display: { name: `N${i}`, address: `A${i}` }, now: 1000 + i,
      });
    }
    // Insert one more — oldest (now=1000, the featureId place) evicted
    await s.upsertPlace({
      ids: { phone: '+new', address: 'anew', name: 'nnew' },
      observed, locale: 'en', display: { name: 'New', address: 'A' }, now: 9999,
    });
    expect(s.findPlace({ featureId: '0xdead:0xbeef', phone: null, address: null, name: null })).toBeNull();
    expect(s._indices().featureId.has('0xdead:0xbeef')).toBe(false);
  });
});

describe('upsertPlace', () => {
  it('creates a new place with assumptions seeded from defaults', async () => {
    const fake = createFakeStorage();
    const s = await createStorage(fake);
    const observed = { score: 4.3, numAccepted: 100, numRemovedLo: 10, numRemovedHi: 20, histogram: [50,30,10,5,5] };
    const ids = { featureId: '0xabc:0xdef', phone: '+1', address: 'a', name: 'n' };
    const result = await s.upsertPlace({ ids, observed, locale: 'en', display: { name: 'N', address: 'A' }, now: 500 });
    expect(result.isNew).toBe(true);
    expect(result.place.ids.cid).toBe('3567');
    expect(result.place.display).toEqual({ name: 'N', address: 'A' });
    expect(result.place.observed.observedAt).toBe(500);
    expect(result.place.assumptions.avgRemoved).toBe(1.0);
    expect(result.place.assumptions.numRemoved).toBe(15); // frac=0.5 → midpoint
    expect(result.place.updatedAt).toBe(500);
    // index lookup works
    expect(s.findPlace(ids).uuid).toBe(result.uuid);
  });

  it('preserves assumptions when re-visiting', async () => {
    const fake = createFakeStorage();
    const s = await createStorage(fake);
    const ids = { phone: '+1', address: 'a', name: 'n' };
    const observed = { score: 4, numAccepted: 100, numRemovedLo: 5, numRemovedHi: 10, histogram: [50,30,10,5,5] };
    const first = await s.upsertPlace({ ids, observed, locale: 'en', display: { name: 'N', address: 'A' }, now: 100 });
    await s.updateAssumptions(first.uuid, { avgRemoved: 3.5, numRemoved: 7 }, observed, 200);
    const second = await s.upsertPlace({ ids, observed, locale: 'en', display: { name: 'N', address: 'A' }, now: 300 });
    expect(second.uuid).toBe(first.uuid);
    expect(second.isNew).toBe(false);
    expect(second.place.assumptions).toEqual({ avgRemoved: 3.5, numRemoved: 7 });
  });

  it('keeps observedAt separate from local assumption activity', async () => {
    const fake = createFakeStorage();
    const s = await createStorage(fake);
    const ids = { featureId: '0xabc:0xdef', phone: '+1', address: 'a', name: 'n' };
    const observed = { score: 4, numAccepted: 100, numRemovedLo: 5, numRemovedHi: 10, histogram: [50,30,10,5,5] };

    const first = await s.upsertPlace({ ids, observed, locale: 'en', display: { name: 'N', address: 'A' }, now: 100 });
    await s.updateAssumptions(first.uuid, { avgRemoved: 2, numRemoved: 7 }, observed, 200);

    expect(s.getAllPlaces()[first.uuid].updatedAt).toBe(200);
    expect(s.getAllPlaces()[first.uuid].observed.observedAt).toBe(100);

    const observed2 = { ...observed, score: 4.1 };
    await s.upsertPlace({ ids, observed: observed2, locale: 'en', display: { name: 'N', address: 'A' }, now: 300 });

    expect(s.getAllPlaces()[first.uuid].updatedAt).toBe(300);
    expect(s.getAllPlaces()[first.uuid].observed.observedAt).toBe(300);
  });

  it('merges a featureId visit into an existing unique name-only place', async () => {
    const fake = createFakeStorage();
    const s = await createStorage(fake);
    const observed = { score: 4, numAccepted: 100, numRemovedLo: 5, numRemovedHi: 10, histogram: [50,30,10,5,5] };
    const first = await s.upsertPlace({
      ids: { featureId: null, phone: null, address: null, name: 'of eden' },
      observed,
      locale: 'en',
      display: { name: 'Of Eden', address: '' },
      now: 100,
    });

    const second = await s.upsertPlace({
      ids: {
        featureId: '0x47a84f12cad48c17:0x2568983f36159f1b',
        phone: '+493043660007',
        address: 'dockyard, stralauer allee 15, 10245 berlin, germany',
        name: 'of eden',
      },
      observed,
      locale: 'en',
      display: { name: 'Of Eden', address: 'Dockyard, Stralauer Allee 15, 10245 Berlin, Germany' },
      now: 200,
    });

    expect(second.uuid).toBe(first.uuid);
    expect(Object.keys(s.getAllPlaces()).length).toBe(1);
    expect(second.place.ids.featureId).toBe('0x47a84f12cad48c17:0x2568983f36159f1b');
    expect(second.place.ids.cid).toBe('2695571774238990107');
    expect(second.place.ids.address).toBe('dockyard, stralauer allee 15, 10245 berlin, germany');
    expect(second.place.display.address).toBe('Dockyard, Stralauer Allee 15, 10245 Berlin, Germany');
  });

  it('does not overwrite an existing place when a stale featureId conflicts with the visible name', async () => {
    const fake = createFakeStorage();
    const s = await createStorage(fake);
    const observedA = { score: 4, numAccepted: 100, numRemovedLo: 5, numRemovedHi: 10, histogram: [50,30,10,5,5] };
    const observedB = { score: 4.8, numAccepted: 1284, numRemovedLo: 151, numRemovedHi: 200, histogram: [26,14,14,63,1167] };

    const first = await s.upsertPlace({
      ids: { featureId: '0x111:0x222', phone: null, address: null, name: 'holmes place' },
      observed: observedA,
      locale: 'en',
      display: { name: 'Holmes Place', address: '' },
      now: 100,
    });
    const second = await s.upsertPlace({
      ids: { featureId: '0x111:0x222', phone: null, address: null, name: 'of eden' },
      observed: observedB,
      locale: 'en',
      display: { name: 'Of Eden', address: '' },
      now: 200,
    });

    expect(second.uuid).not.toBe(first.uuid);
    expect(s.getAllPlaces()[first.uuid].ids.name).toBe('holmes place');
    expect(s.getAllPlaces()[first.uuid].display.name).toBe('Holmes Place');
    expect(s.getAllPlaces()[first.uuid].observed).toEqual({ ...observedA, observedAt: 100 });
    expect(second.place.ids).toEqual({ featureId: null, phone: null, address: null, name: 'of eden' });
  });

  it('clamps stored numRemoved when disclosed range shifts', async () => {
    const fake = createFakeStorage();
    const s = await createStorage(fake);
    const ids = { phone: '+1', address: 'a', name: 'n' };
    const observed1 = { score: 4, numAccepted: 100, numRemovedLo: 5, numRemovedHi: 50, histogram: [50,30,10,5,5] };
    const first = await s.upsertPlace({ ids, observed: observed1, locale: 'en', display: { name: 'N', address: 'A' }, now: 100 });
    await s.updateAssumptions(first.uuid, { avgRemoved: 2, numRemoved: 40 }, observed1, 200);
    const observed2 = { ...observed1, numRemovedLo: 5, numRemovedHi: 20 };
    const second = await s.upsertPlace({ ids, observed: observed2, locale: 'en', display: { name: 'N', address: 'A' }, now: 300 });
    expect(second.place.assumptions.numRemoved).toBe(20); // clamped to new hi
  });

  it('self-heals on 2-of-3 match: pushes old ids to aliases, updates ids', async () => {
    const fake = createFakeStorage();
    const s = await createStorage(fake);
    const ids1 = { phone: '+1', address: 'a', name: 'n' };
    const observed = { score: 4, numAccepted: 100, numRemovedLo: 5, numRemovedHi: 10, histogram: [50,30,10,5,5] };
    const first = await s.upsertPlace({ ids: ids1, observed, locale: 'en', display: { name: 'N', address: 'A' }, now: 100 });
    const ids2 = { phone: '+1', address: 'a', name: 'renamed' };
    const second = await s.upsertPlace({ ids: ids2, observed, locale: 'en', display: { name: 'Renamed', address: 'A' }, now: 200 });
    expect(second.uuid).toBe(first.uuid);
    expect(second.place.ids.name).toBe('renamed');
    expect(second.place.aliases).toContainEqual(expect.objectContaining({ name: 'n' }));
    // alias-based lookup still works
    expect(s.findPlace(ids1).uuid).toBe(first.uuid);
  });

  it('evicts oldest place when over MAX_PLACES', async () => {
    const fake = createFakeStorage();
    const s = await createStorage(fake);
    const observed = { score: 4, numAccepted: 100, numRemovedLo: 5, numRemovedHi: 10, histogram: [50,30,10,5,5] };
    // Fill to MAX_PLACES
    for (let i = 0; i < 1000; i++) {
      await s.upsertPlace({
        ids: { phone: `+${i}`, address: `a${i}`, name: `n${i}` },
        observed, locale: 'en', display: { name: `N${i}`, address: `A${i}` }, now: 1000 + i,
      });
    }
    expect(Object.keys(s.getAllPlaces()).length).toBe(1000);
    // Insert one more — oldest (now=1000) should be evicted
    await s.upsertPlace({
      ids: { phone: '+new', address: 'anew', name: 'nnew' },
      observed, locale: 'en', display: { name: 'New', address: 'A' }, now: 9999,
    });
    expect(Object.keys(s.getAllPlaces()).length).toBe(1000);
    // Oldest gone
    expect(s.findPlace({ phone: '+0', address: 'a0', name: 'n0' })).toBeNull();
    // Newest present
    expect(s.findPlace({ phone: '+new', address: 'anew', name: 'nnew' })).not.toBeNull();
  });
});

describe('resetToBuiltins', () => {
  it('resets defaults and the given place assumptions to built-ins', async () => {
    const fake = createFakeStorage();
    const s = await createStorage(fake);
    const observed = { score: 4, numAccepted: 100, numRemovedLo: 5, numRemovedHi: 10, histogram: [50,30,10,5,5] };
    const first = await s.upsertPlace({
      ids: { phone: '+1', address: 'a', name: 'n' },
      observed, locale: 'en', display: { name: 'N', address: 'A' }, now: 100,
    });
    await s.updateAssumptions(first.uuid, { avgRemoved: 4.5, numRemoved: 6 }, observed, 200);
    expect(s.getDefaults().avgRemoved).toBe(4.5);

    const assumptions = await s.resetToBuiltins(first.uuid, observed, 300);

    expect(s.getDefaults().avgRemoved).toBe(BUILTIN_DEFAULTS.avgRemoved);
    expect(s.getDefaults().numRemovedFrac).toBe(BUILTIN_DEFAULTS.numRemovedFrac);
    expect(s.getAllPlaces()[first.uuid].assumptions).toEqual({ avgRemoved: 1.0, numRemoved: 8 });
    expect(assumptions).toEqual({ avgRemoved: 1.0, numRemoved: 8 });
  });
});
