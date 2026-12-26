export type MobileView = 'list' | 'map';

const MAP_LINK_PREFIX = '#map?ward=';
const ALLOWED_MAP_LINK_KEYS = ['ward', 'facility', 'age', 'open'] as const;

export function isMapLinkHash(hash: string): boolean {
  return hash.startsWith(MAP_LINK_PREFIX);
}

/** 静的ページの地図リンク（/#map?ward=...）から、nuqs 用のクエリ文字列と初期モバイル表示を解決する。 */
export function parseMapLinkHash(hash: string): { query: string; mobileView: MobileView } | null {
  if (!isMapLinkHash(hash)) return null;
  const params = new URLSearchParams(hash.slice('#map?'.length));
  const filters = new URLSearchParams();
  for (const key of ALLOWED_MAP_LINK_KEYS) {
    const value = params.get(key);
    if (value) filters.set(key, value);
  }
  return {
    query: filters.size > 0 ? `?${filters}` : '',
    mobileView: 'map',
  };
}
