import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tickOverview, findRatingBlock, findReviewsTab } from '../src/overview.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, 'fixtures');

function loadFixture(name) {
  const path = join(FIXTURES, name);
  if (!existsSync(path)) return null;
  return readFileSync(path, 'utf8');
}

const FIXTURE_DIR = 'overviewSidebar/25-4-2026';
const EN_FIXTURE = `${FIXTURE_DIR}/en.html`;
const DE_FIXTURE = `${FIXTURE_DIR}/de.html`;

function mountHTML(html, lang = 'en') {
  document.documentElement.lang = lang;
  document.body.innerHTML = html;
}

function changePlaceIdentity({ phone, address, name }) {
  const phoneEl = document.querySelector('[data-item-id^="phone:tel:"]');
  if (phoneEl) phoneEl.setAttribute('data-item-id', `phone:tel:${phone}`);

  const addressEl = document.querySelector('[data-item-id="address"]');
  if (addressEl) addressEl.setAttribute('aria-label', `Address: ${address}`);

  const mainEl = document.querySelector('[role="main"][aria-label]');
  if (mainEl) mainEl.setAttribute('aria-label', name);
}

describe.each([
  [EN_FIXTURE, 'en'],
  [DE_FIXTURE, 'de'],
])('overview fixture: %s', (filename, locale) => {
  const html = loadFixture(filename);

  beforeEach(() => {
    if (html) mountHTML(html, locale);
  });

  it.skipIf(!html)('finds the rating block (LCA of stars + reviews count)', () => {
    const block = findRatingBlock(document.body, locale);
    expect(block).not.toBeNull();
  });

  it.skipIf(!html)('finds the Reviews tab', () => {
    const tab = findReviewsTab(document.body, locale);
    expect(tab).not.toBeNull();
    expect(tab.getAttribute('role')).toBe('tab');
  });

  it.skipIf(!html)('inserts placeholder as a sibling after the rating block parent', () => {
    const block = findRatingBlock(document.body, locale);
    const parent = block.parentNode;
    const grandparent = parent.parentNode;

    const placeholder = tickOverview(document);
    expect(placeholder).not.toBeNull();
    expect(placeholder.parentNode).toBe(grandparent);
    expect(parent.nextSibling).toBe(placeholder);
  });

  it.skipIf(!html)('renders ??? + 5 empty stars + link', () => {
    const placeholder = tickOverview(document);
    expect(placeholder.querySelector('.grc-ov-score').textContent).toBe('???');
    expect(placeholder.querySelectorAll('.grc-ov-star').length).toBe(5);
    expect(placeholder.querySelector('[data-grc-overview-link]')).not.toBeNull();
  });

  it.skipIf(!html)('renders placeholder title above rating with a separate right chevron', () => {
    const placeholder = tickOverview(document);
    const button = placeholder.querySelector('[data-grc-overview-link]');
    const title = button.querySelector('.grc-ov-title');
    const rating = button.querySelector('.grc-ov-rating');
    const chevron = button.querySelector('.grc-ov-chevron');

    expect(title).not.toBeNull();
    expect(rating).not.toBeNull();
    expect(chevron).not.toBeNull();
    expect(Array.from(button.children)).toEqual([title, rating, chevron]);
  });

  it.skipIf(!html)('clicking the link clicks the Reviews tab', () => {
    const placeholder = tickOverview(document);
    const tab = findReviewsTab(document.body, locale);
    let clicked = false;
    tab.addEventListener('click', () => { clicked = true; });
    placeholder.querySelector('[data-grc-overview-link]').click();
    expect(clicked).toBe(true);
  });

  it.skipIf(!html)('emits overview identity for the reviews-tab upsert', () => {
    let identity = null;
    tickOverview(document, { findPlace: () => null }, (next) => { identity = next; });

    expect(identity.ids.name).toBe('of eden');
    expect(identity.ids.address).toContain('dockyard');
    expect(identity.ids.phone).not.toBeNull();
    expect(identity.display.name).toBe('Of Eden');
    expect(identity.display.address).toContain('Dockyard');
  });

  it.skipIf(!html)('is idempotent', () => {
    tickOverview(document);
    tickOverview(document);
    expect(document.querySelectorAll('[data-grc-overview]').length).toBe(1);
  });

  it.skipIf(!html)('does not render when Reviews tab is selected', () => {
    const reviewsTab = findReviewsTab(document.body, locale);
    document.querySelectorAll('button[role="tab"]').forEach((b) =>
      b.setAttribute('aria-selected', 'false')
    );
    reviewsTab.setAttribute('aria-selected', 'true');
    expect(tickOverview(document)).toBeNull();
    expect(document.querySelector('[data-grc-overview]')).toBeNull();
  });

  it.skipIf(!html)('removes existing placeholder when user switches to Reviews tab', () => {
    tickOverview(document);
    expect(document.querySelector('[data-grc-overview]')).not.toBeNull();
    const reviewsTab = findReviewsTab(document.body, locale);
    document.querySelectorAll('button[role="tab"]').forEach((b) =>
      b.setAttribute('aria-selected', 'false')
    );
    reviewsTab.setAttribute('aria-selected', 'true');
    tickOverview(document);
    expect(document.querySelector('[data-grc-overview]')).toBeNull();
  });

  it.skipIf(!html)('removes placeholder when the rating block disappears', () => {
    tickOverview(document);
    expect(document.querySelector('[data-grc-overview]')).not.toBeNull();
    document.body.innerHTML = '<p>different page</p>';
    tickOverview(document);
    expect(document.querySelector('[data-grc-overview]')).toBeNull();
  });
});

describe('overview tick (no rating block)', () => {
  beforeEach(() => {
    document.documentElement.lang = 'en';
    document.body.innerHTML = '';
  });

  it('does nothing when no rating block is present', () => {
    document.body.innerHTML = '<p>nothing here</p>';
    expect(tickOverview(document)).toBeNull();
  });
});

import { tickOverview as tickOverviewWithStorage } from '../src/overview.js';
import { createStorage } from '../src/storage.js';
import { createFakeStorage } from './helpers/fake-storage.js';

describe('overview tick + storage', () => {
  beforeEach(() => {
    document.documentElement.lang = 'en';
    document.body.innerHTML = '';
  });

  it('renders placeholder when no cached data', async () => {
    const html = loadFixture(EN_FIXTURE);
    if (!html) return;
    mountHTML(html, 'en');
    const storage = await createStorage(createFakeStorage());
    tickOverviewWithStorage(document, storage);
    const el = document.querySelector('[data-grc-overview]');
    expect(el).not.toBeNull();
    expect(el.querySelector('.grc-ov-score').textContent).toBe('???');
  });

  it('renders cached data with the reviews detail layout plus as-of section', async () => {
    const html = loadFixture(EN_FIXTURE);
    if (!html) return;
    mountHTML(html, 'en');

    const storage = await createStorage(createFakeStorage());
    // Pre-seed a place matching the fixture's ids.
    const ids = {
      phone: '+493043660007',
      address: 'dockyard, stralauer allee 15, 10245 berlin, germany',
      name: 'of eden',
    };
    storage.upsertPlace({
      ids,
      observed: {
        score: 4.3,
        numAccepted: 100,
        numRemovedLo: 10,
        numRemovedHi: 20,
        histogram: [10, 20, 30, 20, 20], // 1★..5★
      },
      locale: 'en',
      display: { name: 'Of Eden', address: 'Dockyard...' },
      now: 1714000000000,
    });

    tickOverviewWithStorage(document, storage);
    const el = document.querySelector('[data-grc-overview]');
    expect(el).not.toBeNull();
    expect(el.getAttribute('data-grc-overview-cached')).toBe('1');
    expect(el.querySelector('.grc-card')).not.toBeNull();
    expect(el.querySelector('.grc-score-num').textContent).not.toBe('');
    expect(el.querySelector('[data-grc-avg-removed]')).not.toBeNull();
    expect(el.querySelector('[data-grc-num-removed]')).not.toBeNull();
    const asOf = el.querySelector('.grc-asof');
    expect(asOf.textContent).toContain('as of');
    expect(asOf.parentElement.classList.contains('grc-main')).toBe(true);
    expect(asOf.previousElementSibling.classList.contains('grc-eyebrow-row')).toBe(true);
    expect(asOf.nextElementSibling.classList.contains('grc-grid')).toBe(true);
    expect(el.querySelector('.grc-ov-score')).toBeNull();
  });

  it('renders cached no-removed places as official ratings with a celebratory badge', async () => {
    const html = loadFixture(EN_FIXTURE);
    if (!html) return;
    mountHTML(html, 'en');

    const storage = await createStorage(createFakeStorage());
    await storage.upsertPlace({
      ids: {
        phone: '+493043660007',
        address: 'dockyard, stralauer allee 15, 10245 berlin, germany',
        name: 'of eden',
      },
      observed: {
        score: 4.9,
        numAccepted: 100,
        numRemovedLo: 0,
        numRemovedHi: 0,
        histogram: [0, 0, 0, 10, 90],
      },
      locale: 'en',
      display: { name: 'Of Eden', address: 'Dockyard...' },
      now: 1714000000000,
    });

    tickOverviewWithStorage(document, storage);

    const el = document.querySelector('[data-grc-overview]');
    expect(el.getAttribute('data-grc-official')).toBe('1');
    expect(el.querySelector('.grc-eyebrow').textContent).toBe('"Defamation" Adjusted Score (Unofficial)');
    expect(el.querySelector('.grc-official-badge').textContent).toBe('🎉 No reviews removed for \'defamation\'');
    expect(el.querySelector('[data-grc-score]')).toBeNull();
    expect(el.querySelector('[data-grc-stars]')).toBeNull();
    expect(el.querySelector('.grc-details')).toBeNull();
    expect(el.querySelector('.grc-asof').textContent).toContain('as of');
  });

  it('keeps the cached overview widget stable across repeated ticks for the same place', async () => {
    const html = loadFixture(EN_FIXTURE);
    if (!html) return;
    mountHTML(html, 'en');

    const storage = await createStorage(createFakeStorage());
    await storage.upsertPlace({
      ids: {
        phone: '+493043660007',
        address: 'dockyard, stralauer allee 15, 10245 berlin, germany',
        name: 'of eden',
      },
      observed: {
        score: 4.3,
        numAccepted: 100,
        numRemovedLo: 10,
        numRemovedHi: 20,
        histogram: [10, 20, 30, 20, 20],
      },
      locale: 'en',
      display: { name: 'Of Eden', address: 'Dockyard...' },
      now: 1714000000000,
    });

    const first = tickOverviewWithStorage(document, storage);
    const details = first.querySelector('.grc-details');
    details.open = true;

    const second = tickOverviewWithStorage(document, storage);

    expect(second).toBe(first);
    expect(first.querySelector('.grc-details').open).toBe(true);
  });

  it('skips storage lookup on repeated overview ticks when place ids are unchanged', async () => {
    const html = loadFixture(EN_FIXTURE);
    if (!html) return;
    mountHTML(html, 'en');

    const storage = await createStorage(createFakeStorage());
    await storage.upsertPlace({
      ids: {
        phone: '+493043660007',
        address: 'dockyard, stralauer allee 15, 10245 berlin, germany',
        name: 'of eden',
      },
      observed: {
        score: 4.3,
        numAccepted: 100,
        numRemovedLo: 10,
        numRemovedHi: 20,
        histogram: [10, 20, 30, 20, 20],
      },
      locale: 'en',
      display: { name: 'Of Eden', address: 'Dockyard...' },
      now: 1714000000000,
    });
    let findCalls = 0;
    const instrumentedStorage = {
      ...storage,
      findPlace(ids, options) {
        findCalls += 1;
        return storage.findPlace(ids, options);
      },
    };

    tickOverviewWithStorage(document, instrumentedStorage);
    findCalls = 0;
    tickOverviewWithStorage(document, instrumentedStorage);

    expect(findCalls).toBe(0);
  });

  it('re-renders existing cached overview when the page changes to an uncached place', async () => {
    const html = loadFixture(EN_FIXTURE);
    if (!html) return;
    mountHTML(html, 'en');

    const storage = await createStorage(createFakeStorage());
    storage.upsertPlace({
      ids: {
        phone: '+493043660007',
        address: 'dockyard, stralauer allee 15, 10245 berlin, germany',
        name: 'of eden',
      },
      observed: {
        score: 4.3,
        numAccepted: 100,
        numRemovedLo: 10,
        numRemovedHi: 20,
        histogram: [10, 20, 30, 20, 20],
      },
      locale: 'en',
      display: { name: 'Of Eden', address: 'Dockyard...' },
      now: 1714000000000,
    });

    tickOverviewWithStorage(document, storage);
    expect(document.querySelector('[data-grc-overview-cached]')).not.toBeNull();

    changePlaceIdentity({
      phone: '+493012345678',
      address: 'Example Street 1, 10115 Berlin, Germany',
      name: 'Uncached Place',
    });
    tickOverviewWithStorage(document, storage);

    const el = document.querySelector('[data-grc-overview]');
    expect(document.querySelectorAll('[data-grc-overview]').length).toBe(1);
    expect(el.getAttribute('data-grc-overview-cached')).toBeNull();
    expect(el.querySelector('.grc-ov-score').textContent).toBe('???');
  });

  it('does not reuse stale place identifiers when the overview URL has an uncached feature id', async () => {
    const html = loadFixture(EN_FIXTURE);
    if (!html) return;
    mountHTML(html, 'en');

    const storage = await createStorage(createFakeStorage());
    storage.upsertPlace({
      ids: {
        featureId: null,
        phone: '+03043660007',
        address: 'dockyard, stralauer allee 15, 10245 berlin, germany',
        name: 'of eden',
      },
      observed: {
        score: 4.3,
        numAccepted: 100,
        numRemovedLo: 10,
        numRemovedHi: 20,
        histogram: [10, 20, 30, 20, 20],
      },
      locale: 'en',
      display: { name: 'Of Eden', address: 'Dockyard...' },
      now: 1714000000000,
    });

    window.history.pushState({}, '', '/maps/place/Other/data=!4m5!1s0x111:0x222!8m2');

    tickOverviewWithStorage(document, storage);

    const el = document.querySelector('[data-grc-overview]');
    expect(el).not.toBeNull();
    expect(el.getAttribute('data-grc-overview-cached')).toBeNull();
    expect(el.querySelector('.grc-ov-score').textContent).toBe('???');
  });
});
