import { describe, expect, it } from 'vitest';
import { isMapLinkHash, parseMapLinkHash } from './map-link';

describe('map-link', () => {
  it('静的ページの施設地図リンクからクエリと地図タブ指定を取り出す', () => {
    expect(isMapLinkHash('#map?ward=kita&facility=kita-13311')).toBe(true);
    expect(parseMapLinkHash('#map?ward=kita&facility=kita-13311')).toEqual({
      query: '?ward=kita&facility=kita-13311',
      mobileView: 'map',
    });
  });

  it('許可されたクエリキーだけを残し、余計なキーは落とす', () => {
    expect(parseMapLinkHash('#map?ward=kita&age=0&open=1&unknown=foo')).toEqual({
      query: '?ward=kita&age=0&open=1',
      mobileView: 'map',
    });
  });

  it('ward の値が空なら空クエリで地図タブ指定を返す', () => {
    expect(parseMapLinkHash('#map?ward=')).toEqual({
      query: '',
      mobileView: 'map',
    });
  });

  it('地図リンク以外のハッシュは無視する', () => {
    expect(isMapLinkHash('')).toBe(false);
    expect(isMapLinkHash('#scoring')).toBe(false);
    expect(parseMapLinkHash('')).toBeNull();
    expect(parseMapLinkHash('#scoring')).toBeNull();
  });
});
