import { describe, it, expect } from 'vitest';
import { adjusted, bounds, format } from '../src/calc.js';

describe('adjusted', () => {
  it('returns accepted average when numRemoved=0', () => {
    expect(adjusted(6170, 1278, 1, 0)).toBeCloseTo(6170 / 1278, 5);
  });

  it('pulls score down when avgRemoved < accepted average', () => {
    const accepted = 6170 / 1278;
    const adj = adjusted(6170, 1278, 1, 175);
    expect(adj).toBeLessThan(accepted);
  });

  it('pulls score up when avgRemoved > accepted average', () => {
    const accepted = 6170 / 1278;
    const adj = adjusted(6170, 1278, 5, 175);
    expect(adj).toBeGreaterThan(accepted);
  });
});

describe('bounds', () => {
  it('both bounds use numRemovedHi (more removed reviews widens the spread in both directions)', () => {
    const { min, max } = bounds(6170, 1278, 200);
    expect(min).toBeCloseTo((6170 + 1 * 200) / (1278 + 200), 5);
    expect(max).toBeCloseTo((6170 + 5 * 200) / (1278 + 200), 5);
    expect(min).toBeLessThan(max);
  });
});

describe('format', () => {
  it('uses period for en', () => {
    expect(format(3.456, 'en')).toBe('3.46');
  });

  it('uses comma for de', () => {
    expect(format(3.456, 'de')).toBe('3,46');
  });

  it('respects decimals arg', () => {
    expect(format(1.23, 'en', 1)).toBe('1.2');
  });
});
