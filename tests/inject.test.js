import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tick, findInsertionPoint } from '../src/inject.js';
import { format, adjusted, bounds } from '../src/calc.js';
import { parseHistogram, parseDisclosure } from '../src/scrape.js';
import { createStorage } from '../src/storage.js';
import { createFakeStorage } from './helpers/fake-storage.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, 'fixtures');

function loadFixture(name) {
  const path = join(FIXTURES, name);
  if (!existsSync(path)) return null;
  return readFileSync(path, 'utf8');
}

function mountHTML(html, lang = 'en') {
  document.documentElement.lang = lang;
  document.body.innerHTML = html;
}

const FIXTURE_DIR = 'reviewDetailsSidebar/25-4-2026';
const EN_FIXTURE = `${FIXTURE_DIR}/en.html`;
const DE_FIXTURE = `${FIXTURE_DIR}/de.html`;

describe('tick (no disclosure)', () => {
  beforeEach(() => {
    document.documentElement.lang = 'en';
    document.body.innerHTML = '';
  });

  it('does nothing when no disclosure present', async () => {
    mountHTML(`<p>A regular place with no disclosure.</p>`);
    expect(await tick(document)).toBeNull();
  });

  it('removes widget when disclosure disappears', async () => {
    const html = loadFixture(EN_FIXTURE);
    if (!html) return;
    mountHTML(html, 'en');
    await tick(document);
    expect(document.querySelector('[data-grc-widget]')).not.toBeNull();

    document.body.innerHTML = `<p>Different place, no disclosure.</p>`;
    await tick(document);
    expect(document.querySelector('[data-grc-widget]')).toBeNull();
  });

  it('does not remove overview widgets when no reviews disclosure is present', async () => {
    mountHTML(`<div data-grc-widget="1" data-grc-overview="1"></div>`);

    expect(await tick(document)).toBeNull();

    expect(document.querySelector('[data-grc-overview]')).not.toBeNull();
  });

  it('stores and renders official widget when reviews have no removal disclosure', async () => {
    mountHTML(`
      <button role="tab" aria-label="Overview of Clean Place" aria-selected="false">Overview</button>
      <button role="tab" aria-label="Reviews for Clean Place" aria-selected="true">Reviews</button>
      <div role="main" aria-label="Clean Place"></div>
      <div data-item-id="address" aria-label="Address: Clean Street 1"></div>
      <div data-item-id="phone:tel:0309876543"></div>
      <table>
        <tr role="img" aria-label="5 stars, 90 reviews"></tr>
        <tr role="img" aria-label="4 stars, 10 reviews"></tr>
      </table>
      <p>Reviews are automatically processed to detect inappropriate content.</p>
    `);
    const storage = await createStorage(createFakeStorage());

    const widget = await tick(document, storage);

    expect(widget).not.toBeNull();
    expect(widget.getAttribute('data-grc-official')).toBe('1');
    expect(widget.querySelector('.grc-eyebrow').textContent).toBe('"Defamation" Adjusted Score (Unofficial)');
    expect(widget.querySelector('.grc-official-badge').textContent).toBe('🎉 No reviews removed for \'defamation\'');
    expect(widget.querySelector('[data-grc-score]')).toBeNull();
    expect(widget.querySelector('[data-grc-stars]')).toBeNull();
    expect(widget.querySelector('.grc-details')).toBeNull();
    const place = Object.values(storage.getAllPlaces())[0];
    expect(place.observed.numRemovedLo).toBe(0);
    expect(place.observed.numRemovedHi).toBe(0);
    expect(place.assumptions.numRemoved).toBe(0);
  });

  it('does not render official widget when reviews tabs are not available yet', async () => {
    mountHTML(`
      <div role="main" aria-label="Clean Place"></div>
      <table>
        <tr role="img" aria-label="5 stars, 90 reviews"></tr>
        <tr role="img" aria-label="4 stars, 10 reviews"></tr>
      </table>
      <p>Reviews are automatically processed to detect inappropriate content.</p>
    `);

    expect(await tick(document)).toBeNull();
    expect(document.querySelector('[data-grc-widget]:not([data-grc-overview])')).toBeNull();
  });

  it('does not render reviews widget when disclosure exists but Overview tab is selected', async () => {
    mountHTML(`
      <button role="tab" aria-label="Overview of Dolores Mitte" aria-selected="true">Overview</button>
      <button role="tab" aria-label="Reviews for Dolores Mitte" aria-selected="false">Reviews</button>
      <div role="main" aria-label="Dolores Mitte"></div>
      <table>
        <tr role="img" aria-label="5 stars, 90 reviews"></tr>
        <tr role="img" aria-label="4 stars, 10 reviews"></tr>
      </table>
      <p>Reviews aren't verified by Google, but Google checks for and removes fake content when it's identified.</p>
      <p>Six to ten reviews removed due to defamation complaints.</p>
    `);

    expect(await tick(document)).toBeNull();
    expect(document.querySelector('[data-grc-widget]:not([data-grc-overview])')).toBeNull();
  });
});

describe.each([
  [EN_FIXTURE, 'en'],
  [DE_FIXTURE, 'de'],
])('fixture: %s', (filename, locale) => {
  const html = loadFixture(filename);

  beforeEach(() => {
    if (html) mountHTML(html, locale);
  });

  it.skipIf(!html)('parses disclosure and histogram', () => {
    const disclosure = parseDisclosure(document.body, locale);
    expect(disclosure).not.toBeNull();
    expect(disclosure.numRemovedLo).toBeGreaterThan(0);
    expect(disclosure.numRemovedHi).toBeGreaterThan(disclosure.numRemovedLo);

    const histogram = parseHistogram(document.body, locale);
    expect(histogram).not.toBeNull();
    expect(histogram.numAccepted).toBeGreaterThan(0);
    expect(histogram.sumAccepted).toBeGreaterThan(0);
  });

  it.skipIf(!html)('injects widget with correct math', async () => {
    const disclosure = parseDisclosure(document.body, locale);
    const histogram = parseHistogram(document.body, locale);

    const widget = await tick(document);
    expect(widget).not.toBeNull();

    const { sumAccepted, numAccepted } = histogram;
    const { numRemovedLo, numRemovedHi } = disclosure;
    const defaultNumRemoved = Math.floor((numRemovedLo + numRemovedHi) / 2);
    expect(widget.querySelector('[data-grc-score]').textContent)
      .toBe(format(adjusted(sumAccepted, numAccepted, 1, defaultNumRemoved), locale));

    const b = bounds(sumAccepted, numAccepted, numRemovedHi);
    expect(widget.querySelector('[data-grc-range-min]').textContent).toBe(format(b.min, locale));
    expect(widget.querySelector('[data-grc-range-max]').textContent).toBe(format(b.max, locale));
  });

  it.skipIf(!html)('inserts at sidebar level (LCA of histogram + disclaimer)', async () => {
    const insertion = findInsertionPoint(document.body, locale);
    expect(insertion).not.toBeNull();
    expect(insertion.parent).not.toBeNull();
    expect(insertion.before).not.toBeNull();
    expect(insertion.before.parentNode).toBe(insertion.parent);

    const widget = await tick(document);
    expect(widget.parentNode).toBe(insertion.parent);
    expect(widget.nextSibling).toBe(insertion.before);
  });

  it.skipIf(!html)('is idempotent — second tick does not duplicate', async () => {
    await tick(document);
    await tick(document);
    expect(document.querySelectorAll('[data-grc-widget]').length).toBe(1);
  });

  it.skipIf(!html)('renders error widget with GitHub link when histogram is missing', async () => {
    document.querySelectorAll('tr[role="img"]').forEach((r) => r.remove());
    const widget = await tick(document);
    expect(widget).not.toBeNull();
    expect(widget.getAttribute('data-grc-error')).toBe('1');
    const link = widget.querySelector('.grc-error-link');
    expect(link).not.toBeNull();
    expect(link.getAttribute('href')).toMatch(/github\.com/);
  });
});

describe('tick + storage integration', () => {
  it('persists observed numbers and assumptions after reviews-tab visit', async () => {
    const html = readFileSync(join(FIXTURES, 'reviewDetailsSidebar/25-4-2026/en.html'), 'utf8');
    document.documentElement.lang = 'en';
    document.body.innerHTML = html
      + '<div data-item-id="address" aria-label="Address: Test Street 1, Berlin"></div>'
      + '<div data-item-id="phone:tel:0301234567"></div>';

    const fake = createFakeStorage();
    const storage = await createStorage(fake);
    await tick(document, storage);

    const places = storage.getAllPlaces();
    const uuids = Object.keys(places);
    expect(uuids.length).toBe(1);
    const place = places[uuids[0]];
    expect(place.observed.numAccepted).toBeGreaterThan(0);
    expect(place.assumptions.avgRemoved).toBe(1.0);
  });

  it('uses overview identity hints when reviews-tab DOM lacks address and phone', async () => {
    const html = readFileSync(join(FIXTURES, 'reviewDetailsSidebar/25-4-2026/en.html'), 'utf8');
    document.documentElement.lang = 'en';
    document.body.innerHTML = html;

    const fake = createFakeStorage();
    const storage = await createStorage(fake);
    await tick(document, storage, {
      ids: {
        featureId: '0x47a84f12cad48c17:0x2568983f36159f1b',
        phone: '+493043660007',
        address: 'dockyard, stralauer allee 15, 10245 berlin, germany',
        name: 'of eden',
      },
      display: {
        name: 'Of Eden',
        address: 'Dockyard, Stralauer Allee 15, 10245 Berlin, Germany',
      },
    });

    const place = Object.values(storage.getAllPlaces())[0];
    expect(place.ids.featureId).toBe('0x47a84f12cad48c17:0x2568983f36159f1b');
    expect(place.ids.phone).toBe('+493043660007');
    expect(place.ids.address).toBe('dockyard, stralauer allee 15, 10245 berlin, germany');
    expect(place.address).toBe('Dockyard, Stralauer Allee 15, 10245 Berlin, Germany');
  });

  it('restores stored assumptions on second visit', async () => {
    const html = readFileSync(join(FIXTURES, 'reviewDetailsSidebar/25-4-2026/en.html'), 'utf8');
    document.documentElement.lang = 'en';

    const fake = createFakeStorage();
    const storage = await createStorage(fake);

    document.body.innerHTML = html
      + '<div data-item-id="address" aria-label="Address: Test Street 1, Berlin"></div>'
      + '<div data-item-id="phone:tel:0301234567"></div>';
    await tick(document, storage);
    const uuid = Object.keys(storage.getAllPlaces())[0];
    await storage.updateAssumptions(
      uuid,
      { avgRemoved: 3.5, numRemoved: storage.getAllPlaces()[uuid].observed.numRemovedHi },
      storage.getAllPlaces()[uuid].observed,
    );

    document.body.innerHTML = html
      + '<div data-item-id="address" aria-label="Address: Test Street 1, Berlin"></div>'
      + '<div data-item-id="phone:tel:0301234567"></div>';
    await tick(document, storage);
    const widget = document.querySelector('[data-grc-widget]');
    expect(widget.querySelector('[data-grc-avg-removed]').value).toBe('3.5');
  });
});
