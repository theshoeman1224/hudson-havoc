import { describe, expect, it } from 'vitest';
import { parseUrlOptions } from '../../src/config/gameConfig';

describe('parseUrlOptions', () => {
  const defaults = {
    props: 24,
    pixelRatio: undefined,
    testSeconds: undefined,
    traffic: undefined,
    mapId: 'hudson',
  };

  it('uses defaults for missing, empty and malformed values', () => {
    expect(parseUrlOptions('')).toEqual(defaults);
    expect(parseUrlOptions('?props=&dpr=abc&test=soon')).toEqual(defaults);
  });

  it('opens the town unless a plain name asks for another place', () => {
    expect(parseUrlOptions('').mapId).toBe('hudson');
    expect(parseUrlOptions('?map=fixture').mapId).toBe('fixture');
    expect(parseUrlOptions('?map=test-block').mapId).toBeUndefined();
    for (const name of ['', '../x', 'a/b', 'https://example.com', 'x'.repeat(41), 'A b']) {
      expect(parseUrlOptions(`?map=${encodeURIComponent(name)}`).mapId).toBe('hudson');
    }
  });

  it('reads and clamps overrides', () => {
    expect(parseUrlOptions('?props=200&dpr=1&test=60')).toEqual({
      ...defaults,
      props: 200,
      pixelRatio: 1,
      testSeconds: 60,
    });
    expect(parseUrlOptions('?props=99999&dpr=0&test=99999')).toEqual({
      ...defaults,
      props: 500,
      pixelRatio: 0.5,
      testSeconds: 900,
    });
  });
});
