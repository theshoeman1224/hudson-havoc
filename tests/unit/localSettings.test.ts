import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCAL_SETTINGS,
  parseLocalSettings,
  serializeLocalSettings,
} from '../../src/platform/localSettings';

describe('local settings', () => {
  it('survives a round trip', () => {
    const settings = {
      quality: 'high',
      showStats: true,
      costume: 'pickle',
      volume: 35,
      muted: true,
    } as const;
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
      parseLocalSettings(
        '{"version":1,"quality":"ultra","showStats":true,"costume":"tuxedo","volume":101,"muted":1}',
      ),
    ).toEqual({ ...DEFAULT_LOCAL_SETTINGS, showStats: true });
  });

  it('keeps settings saved before costumes and sound existed', () => {
    expect(parseLocalSettings('{"version":1,"quality":"low","showStats":true}')).toEqual({
      ...DEFAULT_LOCAL_SETTINGS,
      quality: 'low',
      showStats: true,
    });
  });
});
