// localStorage のキーと、改名前のキーからの移行。React を読み込まない区ページ（src/ward-page）とも共有する。
// ストレージが使えない環境で投げる例外は、呼び出し側の既存のフォールバックに任せる。
const PREFIX = 'find-childcare:';
const LEGACY_PREFIX = 'find-daycare:';

type StorageKey = `${typeof PREFIX}${string}`;

function legacyKeyOf(key: StorageKey): string {
  return LEGACY_PREFIX + key.slice(PREFIX.length);
}

// 新キーが未設定で旧キーに値があれば、新キーへ移してからその値を返す。
export function readStorageItem(key: StorageKey): string | null {
  const current = localStorage.getItem(key);
  if (current !== null) return current;
  const legacyKey = legacyKeyOf(key);
  const legacy = localStorage.getItem(legacyKey);
  if (legacy === null) return null;
  try {
    localStorage.setItem(key, legacy);
    localStorage.removeItem(legacyKey);
  } catch {
    // 容量不足などで移せないときは旧キーを残し、次回の読み取りで移行し直す。
  }
  return legacy;
}

// 旧キーが残っていると次の読み取りで値が復活するため、両方を消す。
export function removeStorageItem(key: StorageKey): void {
  localStorage.removeItem(key);
  localStorage.removeItem(legacyKeyOf(key));
}
