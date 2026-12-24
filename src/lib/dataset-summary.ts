import type { Dataset } from '../schema.ts';
import { vacancyCount } from './vacancy.ts';

export function wardVacancies(data: Dataset) {
  const counts = new Map(data.wards.map((w) => [w.id, { total: 0, open: 0 }]));
  for (const facility of data.facilities) {
    const count = counts.get(facility.ward);
    if (!count) continue;
    count.total++;
    if (vacancyCount(facility, []) > 0) count.open++;
  }
  return data.wards.map((ward) => ({ ward, ...counts.get(ward.id)! }));
}

export function summarizeDataset(data: Dataset) {
  const wardNames = data.wards.map((w) => w.name);
  const title =
    wardNames.length >= 24 ? '大阪市' : wardNames.length >= 5 ? `大阪市 ${wardNames.length}区` : `大阪市 ${wardNames.join('・')}`;
  const asOfLabels = [...new Set(data.wards.map((w) => `${w.vacancyAsOf}（${w.vacancyFor}）`))];
  const compactAsOfLabels = [
    ...new Set(
      data.wards.map((w) => {
        const monthDay = /(\d+)月(\d+)日/.exec(w.vacancyAsOf);
        const compactAsOf = monthDay ? `${monthDay[1]}/${monthDay[2]}時点` : w.vacancyAsOf.replace(/現在$/, '時点');
        return `${w.vacancyFor}（${compactAsOf}）`;
      }),
    ),
  ];
  const kigyoAsOfText = (() => {
    const byLabel = new Map<string, string[]>();
    for (const w of data.wards) {
      if (w.kigyoVacancyAsOf) byLabel.set(w.kigyoVacancyAsOf, [...(byLabel.get(w.kigyoVacancyAsOf) ?? []), w.name]);
    }
    const [main, ...others] = [...byLabel].sort((a, b) => b[1].length - a[1].length);
    if (!main) return null;
    const exceptions = others.map(([label, names]) => `${names.join('・')}は${label}`).join('、');
    return exceptions ? `${main[0]}（${exceptions}）` : main[0];
  })();
  return { wardNames, title, asOfLabels, compactAsOfLabels, kigyoAsOfText };
}

export type DatasetSummary = ReturnType<typeof summarizeDataset>;
