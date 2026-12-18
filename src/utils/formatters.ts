import { CountryLiquidityNode, RegionFilterId } from '../types/liquidity';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

const SHORT_COUNTRY_NAMES: Record<string, string> = {
  us: 'สหรัฐฯ',
  asean: 'สิงคโปร์/อาเซียน',
  'kr-tw': 'เกาหลี/ไต้หวัน',
  'au-ca': 'ออสฯ/แคนาดา',
  za: 'แอฟริกาใต้',
  uk: 'อังกฤษ',
  ch: 'สวิสฯ',
  me: 'ตะวันออกกลาง',
  'global-digital': 'คริปโต/ทองคำโลก',
};

export function getShortCountryName(node: Pick<CountryLiquidityNode, 'id' | 'nameTh'>): string {
  return SHORT_COUNTRY_NAMES[node.id] ?? node.nameTh;
}

export function nodeMatchesRegionFilter(
  node: Pick<CountryLiquidityNode, 'region' | 'blocs'>,
  filter: RegionFilterId
): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'ASEAN' || filter === 'BRICS' || filter === 'G7') {
    return Boolean(node.blocs?.includes(filter));
  }
  return node.region === filter;
}
