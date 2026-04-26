import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('manifest icons', () => {
  it('declares packaged extension icons', () => {
    const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));

    expect(manifest.icons).toEqual({
      16: 'icons/icon-16.png',
      32: 'icons/icon-32.png',
      48: 'icons/icon-48.png',
      128: 'icons/icon-128.png',
    });

    for (const iconPath of Object.values(manifest.icons)) {
      expect(existsSync(join(process.cwd(), iconPath))).toBe(true);
    }
  });

  it('declares Firefox AMO data_collection_permissions (gecko)', () => {
    const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
    const gecko = manifest.browser_specific_settings?.gecko;
    expect(gecko?.data_collection_permissions).toBeDefined();
    expect(gecko.data_collection_permissions.required).toEqual(['none']);
  });
});
