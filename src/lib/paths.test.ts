import { describe, expect, it } from 'vitest';
import {
  ABOUT_PATH,
  AI_GUIDE_PATH,
  GUIDE_PATH,
  OSAKA_PATH,
  SITE_ROOT_PATH,
  appUrl,
  facilityPath,
  mapLink,
  wardPath,
} from './paths.ts';

describe('paths', () => {
  it('公開ルートの定数を一元管理する', () => {
    expect(SITE_ROOT_PATH).toBe('/');
    expect(ABOUT_PATH).toBe('/about/');
    expect(AI_GUIDE_PATH).toBe('/ai/');
    expect(OSAKA_PATH).toBe('/osaka/');
    expect(GUIDE_PATH).toBe('/osaka/guide/');
  });

  it('区・施設ページと地図アプリへのリンクを /osaka/ 配下で作る', () => {
    expect(wardPath({ id: 'kita' })).toBe('/osaka/kita/');
    expect(facilityPath({ id: 'kita-13311' })).toBe('/osaka/facility/kita-13311/');
    expect(facilityPath({ id: 'kita-保育所' })).toBe(`/osaka/facility/${encodeURIComponent('kita-保育所')}/`);
    expect(appUrl({ id: 'kita' })).toBe('/osaka/?ward=kita');
    expect(appUrl({ id: 'kita' }, { id: 'kita-保育所' })).toBe(`/osaka/?ward=kita&facility=${encodeURIComponent('kita-保育所')}`);
    expect(mapLink({ id: 'kita' })).toBe('/osaka/#map?ward=kita');
    expect(mapLink({ id: 'kita' }, { id: 'kita-13311' })).toBe('/osaka/#map?ward=kita&facility=kita-13311');
  });
});
