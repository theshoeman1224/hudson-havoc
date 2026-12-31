import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings } from '../../src/config/gameConfig';

describe('parseSettings', () => {
  it('uses defaults for missing, empty and malformed values', () => {
    expect(parseSettings('')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('?props=&dpr=abc')).toEqual(DEFAULT_SETTINGS);
  });

  it('reads and clamps overrides', () => {
    expect(parseSettings('?props=200&dpr=1')).toEqual({ props: 200, maxPixelRatio: 1 });
    expect(parseSettings('?props=99999&dpr=0')).toEqual({ props: 500, maxPixelRatio: 0.5 });
    expect(parseSettings('?props=-3')).toMatchObject({ props: 0 });
  });
});
