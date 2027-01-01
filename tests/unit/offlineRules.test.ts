import { describe, expect, it } from 'vitest';
import { routeOf, surplus } from '../../src/offline/offlineRules';

const SCOPE = 'https://example.com/game/';
const APP_FILES = new Set(['index.html', 'assets/index-1.js', 'third-party-licenses.txt']);
const route = (path: string, mode = 'cors', method = 'GET'): string =>
  routeOf({ url: new URL(path, SCOPE).href, mode, method }, SCOPE, APP_FILES);

describe('routeOf', () => {
  it('opens the game as a page, with or without options', () => {
    expect(route('', 'navigate')).toBe('page');
    expect(route('?map=test-block', 'navigate')).toBe('page');
    expect(route('index.html', 'navigate')).toBe('page');
  });

  it('does not open the game for other pages', () => {
    expect(route('third-party-licenses.txt', 'navigate')).toBe('app');
    expect(route('missing', 'navigate')).toBe('network');
  });

  it('tells apart the files of the game and of the map', () => {
    expect(route('assets/index-1.js')).toBe('app');
    expect(route('assets/index-2.js')).toBe('network');
    expect(route('assets/world/hudson/0_0-abc.json')).toBe('chunk');
    expect(route('world/hudson/manifest.json')).toBe('manifest');
  });

  it('leaves everything else alone', () => {
    expect(route('https://elsewhere.example/game/assets/index-1.js')).toBe('network');
    expect(route('/other/assets/index-1.js')).toBe('network');
    expect(route('assets/index-1.js', 'cors', 'POST')).toBe('network');
  });
});

describe('surplus', () => {
  it('drops the first entries beyond the limit', () => {
    expect(surplus(['a', 'b', 'c'], 2)).toEqual(['a']);
    expect(surplus(['a', 'b'], 2)).toEqual([]);
    expect(surplus([], 2)).toEqual([]);
  });
});
