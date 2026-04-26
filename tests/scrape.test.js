import { describe, it, expect } from 'vitest';
import { normalizeNumber, parseDisclosure, parseHistogram } from '../src/scrape.js';
import { I18N } from '../src/i18n.js';

describe('normalizeNumber', () => {
  it('strips comma thousands for en', () => {
    expect(normalizeNumber('1,278', 'en')).toBe(1278);
  });

  it('strips period thousands for de', () => {
    expect(normalizeNumber('1.278', 'de')).toBe(1278);
  });

  it('replaces nbsp', () => {
    expect(normalizeNumber('1\u00a0278', 'en')).toBe(1);
    expect(normalizeNumber('1,278\u00a0', 'en')).toBe(1278);
  });

  it('handles plain integers', () => {
    expect(normalizeNumber('42', 'en')).toBe(42);
    expect(normalizeNumber('42', 'de')).toBe(42);
  });
});

describe('disclosure regex', () => {
  it('matches en phrasing', () => {
    const s = 'Note: 151 to 200 reviews removed due to defamation complaints.';
    const m = s.match(I18N.en.disclosureRe);
    expect(m).not.toBeNull();
    expect(m[1]).toBe('151');
    expect(m[2]).toBe('200');
  });

  it('matches en word-number phrasing', () => {
    const s = 'Six to ten reviews removed due to defamation complaints.';
    const m = s.match(I18N.en.disclosureRe);
    expect(m).not.toBeNull();
    expect(m[1]).toBe('Six');
    expect(m[2]).toBe('ten');
  });

  it('matches de phrasing', () => {
    const s = 'Hinweis: 151 bis 200 Bewertungen aufgrund von Beschwerden wegen Diffamierung entfernt.';
    const m = s.match(I18N.de.disclosureRe);
    expect(m).not.toBeNull();
    expect(m[1]).toBe('151');
    expect(m[2]).toBe('200');
  });

  it('matches de word-number phrasing', () => {
    const s = 'Sechs bis zehn Bewertungen aufgrund von Beschwerden wegen Diffamierung entfernt.';
    const m = s.match(I18N.de.disclosureRe);
    expect(m).not.toBeNull();
    expect(m[1]).toBe('Sechs');
    expect(m[2]).toBe('zehn');
  });
});

describe('histogram regex', () => {
  it('matches en aria-label', () => {
    expect('5 stars, 1,000 reviews'.match(I18N.en.histogramRe)).not.toBeNull();
    expect('1 star, 42 reviews'.match(I18N.en.histogramRe)).not.toBeNull();
  });

  it('matches de aria-label with singular Stern and plural Sterne', () => {
    expect('5 Sterne, 1.000 Rezensionen'.match(I18N.de.histogramRe)).not.toBeNull();
    expect('1 Stern, 42 Rezensionen'.match(I18N.de.histogramRe)).not.toBeNull();
  });
});

describe('parseDisclosure + parseHistogram (synthetic DOM)', () => {
  function buildDoc(html) {
    document.body.innerHTML = html;
    return document;
  }

  it('finds en disclosure and numRemovedLo/numRemovedHi', () => {
    const doc = buildDoc(`<p>Some context. 151 to 200 reviews removed due to defamation complaints.</p>`);
    const d = parseDisclosure(doc.body, 'en');
    expect(d).not.toBeNull();
    expect(d.numRemovedLo).toBe(151);
    expect(d.numRemovedHi).toBe(200);
  });

  it('finds en word-number disclosure and numRemovedLo/numRemovedHi', () => {
    const doc = buildDoc(`<p>Six to ten reviews removed due to defamation complaints.</p>`);
    const d = parseDisclosure(doc.body, 'en');
    expect(d).not.toBeNull();
    expect(d.numRemovedLo).toBe(6);
    expect(d.numRemovedHi).toBe(10);
  });

  it('sums a histogram correctly (en)', () => {
    const doc = buildDoc(`
      <table>
        <tr role="img" aria-label="5 stars, 1,000 reviews"></tr>
        <tr role="img" aria-label="4 stars, 200 reviews"></tr>
        <tr role="img" aria-label="3 stars, 50 reviews"></tr>
        <tr role="img" aria-label="2 stars, 20 reviews"></tr>
        <tr role="img" aria-label="1 star, 8 reviews"></tr>
      </table>
    `);
    const h = parseHistogram(doc.body, 'en');
    expect(h).not.toBeNull();
    expect(h.numAccepted).toBe(1278);
    expect(h.sumAccepted).toBe(5 * 1000 + 4 * 200 + 3 * 50 + 2 * 20 + 1 * 8);
  });

  it('sums a histogram correctly (de)', () => {
    const doc = buildDoc(`
      <table>
        <tr role="img" aria-label="5 Sterne, 1.000 Rezensionen"></tr>
        <tr role="img" aria-label="1 Stern, 8 Rezensionen"></tr>
      </table>
    `);
    const h = parseHistogram(doc.body, 'de');
    expect(h).not.toBeNull();
    expect(h.numAccepted).toBe(1008);
    expect(h.sumAccepted).toBe(5 * 1000 + 1 * 8);
  });
});
