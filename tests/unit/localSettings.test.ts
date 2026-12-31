import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCAL_SETTINGS,
  parseLocalSettings,
  serializeLocalSettings,
} from '../../src/platform/localSettings';

describe('local settings', () => {
  it('survives a round trip', () => {
    const settings = { quality: 'high', showStats: true, costume: 'pickle' } as const;
    expect(parseLocalSettings(serializeLocalSettings(settings))).toEqual(settings);
  });

  it.each([null, '', '{broken', '[]', '7', '{"version":99,"quality":"low"}'])(
    'falls back to defaults for %s',
    (raw) => {
      expect(parseLocalSettings(raw)).toEqual(DEFAULT_LOCAL_SETTINGS);
    },
  );

  it('replaces only the invalid fields', () => {
    expect(
      parseLocalSettings('{"version":1,"quality":"ultra","showStats":true,"costume":"tuxedo"}'),
    ).toEqual({
      quality: DEFAULT_LOCAL_SETTINGS.quality,
      showStats: true,
      costume: DEFAULT_LOCAL_SETTINGS.costume,
    });
  });

  it('keeps settings saved before costumes existed', () => {
    expect(parseLocalSettings('{"version":1,"quality":"low","showStats":true}')).toEqual({
      quality: 'low',
      showStats: true,
      costume: DEFAULT_LOCAL_SETTINGS.costume,
    });
  });
});
