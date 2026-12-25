import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readStorageItem, removeStorageItem } from './storage.ts';

const store = new Map<string, string>();
const storage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => {
    store.set(key, value);
  },
  removeItem: (key: string) => {
    store.delete(key);
  },
};

beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each(['theme', 'home', 'shortlist'] as const)('%s の保存キー', (name) => {
  const key = `find-childcare:${name}` as const;
  const legacyKey = `find-daycare:${name}`;

  it('旧キーの値を新キーへ一度だけ移す', () => {
    store.set(legacyKey, 'old');
    expect(readStorageItem(key)).toBe('old');
    expect([...store]).toEqual([[key, 'old']]);
    expect(readStorageItem(key)).toBe('old');
  });

  it('新キーに値があれば旧キーで上書きしない', () => {
    store.set(key, 'new');
    store.set(legacyKey, 'old');
    expect(readStorageItem(key)).toBe('new');
    expect(store.get(key)).toBe('new');
  });

  it('どちらも未設定なら null を返し、何も書き込まない', () => {
    expect(readStorageItem(key)).toBeNull();
    expect(store.size).toBe(0);
  });

  it('クリアすると新旧両方を消し、値が復活しない', () => {
    store.set(key, 'new');
    store.set(legacyKey, 'old');
    removeStorageItem(key);
    expect(store.size).toBe(0);
    expect(readStorageItem(key)).toBeNull();
  });
});

it('新キーへ書き込めなければ旧キーを残したまま値を返す', () => {
  store.set('find-daycare:theme', 'dark');
  vi.stubGlobal('localStorage', {
    ...storage,
    setItem: () => {
      throw new Error('quota');
    },
  });
  expect(readStorageItem('find-childcare:theme')).toBe('dark');
  expect([...store]).toEqual([['find-daycare:theme', 'dark']]);
});

it('ストレージが使えないときの例外は呼び出し側へ伝える', () => {
  vi.stubGlobal('localStorage', {
    getItem: () => {
      throw new Error('blocked');
    },
  });
  expect(() => readStorageItem('find-childcare:theme')).toThrow('blocked');
});
