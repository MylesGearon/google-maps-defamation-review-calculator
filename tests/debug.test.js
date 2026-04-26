import { afterEach, describe, expect, it, vi } from 'vitest';
import { debugLog } from '../src/debug.js';

describe('debugLog', () => {
  afterEach(() => {
    delete globalThis.__GRC_DEBUG;
    vi.restoreAllMocks();
  });

  it('does not log by default', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    debugLog('test', 'event', { id: 1 });

    expect(log).not.toHaveBeenCalled();
  });

  it('logs when explicitly enabled', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    globalThis.__GRC_DEBUG = true;

    debugLog('test', 'event', { id: 1 });

    expect(log).toHaveBeenCalledWith('[grc:test] event', { id: 1 });
  });
});
