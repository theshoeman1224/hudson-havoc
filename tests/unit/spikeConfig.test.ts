import { describe, expect, it } from 'vitest';
import { DEFAULT_SPIKE_SETTINGS, parseSpikeSettings } from '../../src/config/spikeConfig';

describe('parseSpikeSettings', () => {
  it('uses defaults for missing, empty and malformed values', () => {
    expect(parseSpikeSettings('')).toEqual(DEFAULT_SPIKE_SETTINGS);
    expect(parseSpikeSettings('?bodies=&dpr=abc')).toEqual(DEFAULT_SPIKE_SETTINGS);
  });

  it('reads and clamps overrides', () => {
    expect(parseSpikeSettings('?bodies=200&dpr=1')).toEqual({ bodies: 200, maxPixelRatio: 1 });
    expect(parseSpikeSettings('?bodies=99999&dpr=0')).toEqual({ bodies: 500, maxPixelRatio: 0.5 });
    expect(parseSpikeSettings('?bodies=-3')).toMatchObject({ bodies: 1 });
  });
});
