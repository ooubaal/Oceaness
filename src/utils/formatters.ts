import { CountryLiquidityNode } from '../types/liquidity';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

const SHORT_COUNTRY_NAMES: Record<string, string> = {
  asean: 'สิงคโปร์',
  uk: 'อังกฤษ',
  ch: 'สวิสฯ',
  me: 'ตะวันออกกลาง',
  'global-digital': 'คริปโต/ทองคำโลก',
};

export function getShortCountryName(node: Pick<CountryLiquidityNode, 'id' | 'nameTh'>): string {
  return SHORT_COUNTRY_NAMES[node.id] ?? node.nameTh;
}
