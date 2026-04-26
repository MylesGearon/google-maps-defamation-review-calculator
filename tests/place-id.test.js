import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractPlaceIds, extractFeatureId, featureIdToCid, normalizePhone, normalizeText } from '../src/place-id.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(__dirname, 'fixtures');

function mount(html, lang = 'en') {
  document.documentElement.lang = lang;
  document.body.innerHTML = html;
}

describe('normalizeText', () => {
  it('lowercases, trims, collapses whitespace', () => {
    expect(normalizeText('  Of   Eden  ')).toBe('of eden');
  });
  it('returns null for empty/nullish', () => {
    expect(normalizeText('')).toBeNull();
    expect(normalizeText(null)).toBeNull();
    expect(normalizeText('   ')).toBeNull();
  });
});

describe('normalizePhone', () => {
  it('strips non-digits and prepends + when 10+ digits', () => {
    expect(normalizePhone('tel:03043660007')).toBe('+03043660007');
    expect(normalizePhone('+49 30 4366 0007')).toBe('+493043660007');
  });
  it('returns null for empty/short input', () => {
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone(null)).toBeNull();
    expect(normalizePhone('123')).toBeNull();
  });
});

describe('extractPlaceIds (overview fixture)', () => {
  beforeEach(() => {
    mount(readFileSync(join(FIXTURES, 'overviewSidebar/25-4-2026/en.html'), 'utf8'), 'en');
  });

  it('extracts phone, address, name from the page', () => {
    const ids = extractPlaceIds(document);
    expect(ids.name).toBe('of eden');
    expect(ids.address).toContain('dockyard');
    expect(ids.address).toContain('stralauer allee');
    expect(ids.phone).toBe('+03043660007');
  });
});

describe('extractPlaceIds (German overview fixture)', () => {
  beforeEach(() => {
    mount(readFileSync(join(FIXTURES, 'overviewSidebar/25-4-2026/de.html'), 'utf8'), 'de');
  });

  it('strips German address label prefixes', () => {
    const ids = extractPlaceIds(document);
    expect(ids.name).toBe('of eden');
    expect(ids.address).toContain('dockyard');
    expect(ids.address).toContain('stralauer allee');
    expect(ids.address).not.toContain('adresse:');
  });
});

describe('extractPlaceIds (reviews fixture)', () => {
  beforeEach(() => {
    mount(readFileSync(join(FIXTURES, 'reviewDetailsSidebar/25-4-2026/en.html'), 'utf8'), 'en');
  });

  it('extracts at least name from reviews-tab DOM', () => {
    const ids = extractPlaceIds(document);
    expect(ids.name).toBe('of eden');
  });
});

describe('extractPlaceIds (empty page)', () => {
  beforeEach(() => mount('<p>nothing</p>', 'en'));

  it('returns all-null', () => {
    const ids = extractPlaceIds(document);
    expect(ids).toEqual({ featureId: null, phone: null, address: null, name: null });
  });
});

describe('extractFeatureId', () => {
  it('extracts from ftid query param', () => {
    expect(extractFeatureId('https://www.google.com/maps/place/X/@1,2,3z?ftid=0xabc:0xdef'))
      .toBe('0xabc:0xdef');
  });

  it('extracts from !1s token in data blob', () => {
    expect(extractFeatureId('https://www.google.com/maps/place/X/@1,2,3z/data=!4m5!1s0xabc:0xdef!8m2'))
      .toBe('0xabc:0xdef');
  });

  it('uses the last !1s token when a Maps URL contains stale previous-place tokens', () => {
    expect(extractFeatureId(
      'https://www.google.com/maps/place/Of+Eden/@1,2,3z/data=!4m5!1s0x111:0x222!8m2!3d1!4d2!16s%2Fg%2Fabc!3m1!1s0x333:0x444'
    )).toBe('0x333:0x444');
  });

  it('accepts zero left half (0x0:0x...)', () => {
    expect(extractFeatureId('https://www.google.com/maps/place/X/@1,2,3z?ftid=0x0:0xdeadbeef'))
      .toBe('0x0:0xdeadbeef');
  });

  it('normalizes mixed case to lowercase', () => {
    expect(extractFeatureId('https://www.google.com/maps/place/X/@1,2,3z?ftid=0xABC:0xDEF'))
      .toBe('0xabc:0xdef');
  });

  it('returns null when neither ftid nor !1s is present', () => {
    expect(extractFeatureId('https://www.google.com/maps/place/X/@1,2,3z')).toBeNull();
  });

  it('ftid wins when both ftid and !1s are present', () => {
    expect(extractFeatureId(
      'https://www.google.com/maps/place/X/@1,2,3z/data=!1s0x111:0x222?ftid=0xabc:0xdef'
    )).toBe('0xabc:0xdef');
  });
});

describe('featureIdToCid', () => {
  it('converts right half hex to decimal string', () => {
    expect(featureIdToCid('0xabc:0xdef')).toBe('3567');
  });

  it('converts 0x0:0xdeadbeef correctly', () => {
    expect(featureIdToCid('0x0:0xdeadbeef')).toBe('3735928559');
  });

  it('returns null for null input', () => {
    expect(featureIdToCid(null)).toBeNull();
  });
});
