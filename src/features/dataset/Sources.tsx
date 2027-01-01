import type { Dataset } from '../../schema';
import { useMemo } from 'react';
import { wardVacancies, type DatasetSummary } from '../../lib/dataset-summary';
import { ABOUT_PATH, AI_GUIDE_PATH, GUIDE_PATH, SITE_ROOT_PATH, wardPath } from '../../lib/paths';
import styles from './Sources.module.css';

export function Sources({ data, summary: { wardNames, asOfLabels } }: { data: Dataset; summary: DatasetSummary }) {
  const wards = useMemo(() => wardVacancies(data), [data]);
  return (
    <footer className={styles.sources}>
      <p>
        空き人数は{asOfLabels.join('／')}の情報です。日々変動するため、利用申込みの前に必ず各区の保健福祉センター（
        {wardNames.map((n) => `${n}役所`).join('・')}）または各施設へご確認ください。距離は直線距離です。
      </p>
      <p>
        企業主導型保育事業所は認可外保育施設です。利用は施設と保護者の直接契約で、区役所の利用調整の対象外です。利用料・対象年齢・利用条件は施設ごとに異なるため、見学のうえ施設へ直接お問い合わせください（空き人数は地域枠の数）。
      </p>
      {/* 区ごとの静的ページ（scripts/seo/ward-page.ts）。検索エンジンがアプリからたどれるようにする */}
      <nav aria-labelledby="ward-pages-heading" className={styles.wardPages}>
        <h2 id="ward-pages-heading">区別の空き状況</h2>
        <ul>
          {wards.map(({ ward: w, total, open }) => (
            <li key={w.id}>
              <a href={wardPath(w)}>{w.name}</a> {total}施設（空きあり {open}施設）
            </li>
          ))}
        </ul>
      </nav>
      <p className={styles.guideLink}>
        <a href={GUIDE_PATH}>申込みの流れ・日程・利用調整の点数を確認する（申込みガイド）</a>
      </p>
      <p className={styles.guideLink}>
        <a href={AI_GUIDE_PATH}>AI エージェント（Meta Muse 等）から探す</a>
      </p>
      <p className={styles.guideLink}>
        <a href={ABOUT_PATH}>このサイトについて</a> ／ <a href={SITE_ROOT_PATH}>対応自治体一覧</a>
      </p>
      <ul>
        {[...data.wards.flatMap((w) => w.sources), ...data.commonSources].map((s) => (
          <li key={s.url + s.label}>
            <a href={s.url} target="_blank" rel="noreferrer">
              {s.label}
            </a>
          </li>
        ))}
        <li>
          住所検索：
          <a href="https://msearch.gsi.go.jp/address-search/AddressSearch" target="_blank" rel="noreferrer">
            国土地理院 住所検索API
          </a>
          ／ 地図：
          <a href="https://protomaps.com" target="_blank" rel="noreferrer">
            Protomaps Basemap
          </a>
          {' / '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap contributors
          </a>
        </li>
      </ul>
    </footer>
  );
}
