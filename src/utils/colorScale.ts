import { interpolateRgb } from 'd3-interpolate';
import { AssetClassId, EconomicCyclePhase } from '../types/liquidity';
import { clamp } from './formatters';

/**
 * แปลงค่า Net Flow Score (-100 ถึง +100) เป็นเฉดสีกระแสน้ำมหาสมุทร/ความร้อนของเงินทุน
 * ไหลออกแรง (-100): แดงปะการัง -> ทรงตัว (0): น้ำเงินคราม -> ไหลเข้าแรง (+100): เขียวมรกต
 */
export function getFlowHeatColor(flowScore: number): string {
  const clamped = clamp(flowScore, -100, 100);
  if (clamped >= 0) {
    return interpolateRgb('#1e3a5f', '#10b981')(Math.pow(clamped / 100, 0.85));
  }
  return interpolateRgb('#1e3a5f', '#f43f5e')(Math.pow(Math.abs(clamped) / 100, 0.85));
}

export const ASSET_META: Record<
  AssetClassId,
  {
    labelTh: string;
    shortTh: string;
    labelEn: string;
    emoji: string;
    accentColor: string;
    riskCategory: 'risk-on' | 'safe-haven' | 'hybrid';
  }
> = {
  equities: {
    labelTh: 'หุ้น & เทคโนโลยี',
    shortTh: 'หุ้น',
    labelEn: 'Equities',
    emoji: '📈',
    accentColor: '#34d399',
    riskCategory: 'risk-on',
  },
  bonds: {
    labelTh: 'พันธบัตรรัฐบาล',
    shortTh: 'พันธบัตร',
    labelEn: 'Gov Bonds',
    emoji: '🏛️',
    accentColor: '#60a5fa',
    riskCategory: 'safe-haven',
  },
  cash: {
    labelTh: 'เงินสด & เงินฝาก',
    shortTh: 'เงินสด',
    labelEn: 'Cash / MMF',
    emoji: '💵',
    accentColor: '#38bdf8',
    riskCategory: 'safe-haven',
  },
  gold: {
    labelTh: 'ทองคำสำรอง',
    shortTh: 'ทองคำ',
    labelEn: 'Gold',
    emoji: '🪙',
    accentColor: '#fbbf24',
    riskCategory: 'safe-haven',
  },
  realestate: {
    labelTh: 'อสังหาฯ & REITs',
    shortTh: 'อสังหาฯ',
    labelEn: 'Real Estate',
    emoji: '🏢',
    accentColor: '#fb923c',
    riskCategory: 'hybrid',
  },
  crypto: {
    labelTh: 'คริปโต & ดิจิทัล',
    shortTh: 'คริปโต',
    labelEn: 'Crypto',
    emoji: '⚡',
    accentColor: '#a78bfa',
    riskCategory: 'risk-on',
  },
};

export const CYCLE_META: Record<
  EconomicCyclePhase,
  {
    labelTh: string;
    labelEn: string;
    badgeBg: string;
    badgeText: string;
    borderColor: string;
    favoredAssetsTh: string;
    descriptionTh: string;
  }
> = {
  recovery: {
    labelTh: 'ระยะฟื้นตัว (Recovery)',
    labelEn: 'Recovery',
    badgeBg: 'bg-cyan-500/15',
    badgeText: 'text-cyan-300',
    borderColor: 'border-cyan-500/40',
    favoredAssetsTh: 'หุ้นเติบโต, คริปโต, อสังหาฯ เริ่มฟื้น',
    descriptionTh: 'ดอกเบี้ยผ่านจุดสูงสุด สภาพคล่องเริ่มผ่อนคลาย กระแสเงินเริ่มไหลออกจากเงินสดเข้าสินทรัพย์เสี่ยง',
  },
  expansion: {
    labelTh: 'ระยะขยายตัว (Expansion)',
    labelEn: 'Expansion',
    badgeBg: 'bg-emerald-500/15',
    badgeText: 'text-emerald-300',
    borderColor: 'border-emerald-500/40',
    favoredAssetsTh: 'หุ้นเทคโนโลยี, ตลาดเกิดใหม่, สินทรัพย์ดิจิทัล',
    descriptionTh: 'กำไรบริษัทจดทะเบียนเติบโต กระแสเงินหมุนเวียนเร็วและกล้ารับความเสี่ยง (Risk-On)',
  },
  slowdown: {
    labelTh: 'ระยะชะลอตัว (Slowdown)',
    labelEn: 'Slowdown',
    badgeBg: 'bg-amber-500/15',
    badgeText: 'text-amber-300',
    borderColor: 'border-amber-500/40',
    favoredAssetsTh: 'พันธบัตรคุณภาพดี, ทองคำ, หุ้นปันผล',
    descriptionTh: 'ต้นทุนการเงินตึงตัว เศรษฐกิจโตช้าลง กระแสเงินเริ่มล็อกกำไรและย้ายเข้าสินทรัพย์มั่นคง',
  },
  contraction: {
    labelTh: 'ระยะถดถอย/หลบภัย (Contraction)',
    labelEn: 'Contraction',
    badgeBg: 'bg-rose-500/15',
    badgeText: 'text-rose-300',
    borderColor: 'border-rose-500/40',
    favoredAssetsTh: 'เงินสดดอลลาร์, พันธบัตรรัฐบาลระยะสั้น, ทองคำ',
    descriptionTh: 'ตลาดกลัวความเสี่ยง (Risk-Off) กระแสน้ำเงินทุนไหลกลับเข้าหลุมหลบภัยและถือสภาพคล่องเงินสด',
  },
};
