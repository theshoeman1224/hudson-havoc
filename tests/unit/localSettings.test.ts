import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCAL_SETTINGS,
  parseLocalSettings,
  serializeLocalSettings,
} from '../../src/platform/localSettings';

describe('local settings', () => {
  it('survives a round trip', () => {
    const settings = { quality: 'high', showStats: true } as const;
    expect(parseLocalSettings(serializeLocalSettings(settings))).toEqual(settings);
  });

  it.each([null, '', '{broken', '[]', '7', '{"version":99,"quality":"low"}'])(
    'falls back to defaults for %s',
    (raw) => {
      expect(parseLocalSettings(raw)).toEqual(DEFAULT_LOCAL_SETTINGS);
    },
  );

  it('replaces only the invalid fields', () => {
    expect(parseLocalSettings('{"version":1,"quality":"ultra","showStats":true}')).toEqual({
      quality: DEFAULT_LOCAL_SETTINGS.quality,
      showStats: true,
    });
  });
});
