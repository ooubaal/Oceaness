import {
  AssetClassId,
  CountryLiquidityNode,
  EconomicCyclePhase,
  GlobalMacroCompass,
  HistoricalSnapshot,
  OceanCurrentArc,
} from '../types/liquidity';
import { BASE_CURRENT_NODES, BASE_OCEAN_CURRENTS } from './historicalSnapshots';
import { clamp } from '../utils/formatters';

interface QuarterDefinition {
  id: string;
  year: number;
  quarter: 1 | 2 | 3 | 4;
  periodLabel: string;
  headlineTh: string;
  eventSummaryTh: string;
  compass: GlobalMacroCompass;
  /**
   * ปรับทิศทางกระแสเงินตามโทนเหตุการณ์ในไตรมาสนั้น:
   * - riskBias: -1 (Extreme Risk-Off หนีเข้าเงินสดดอลลาร์/ทองคำ) ถึง +1 (Extreme Risk-On ลุยหุ้น/คริปโต/EM)
   * - usdStrength: -1 (ดอลลาร์อ่อน เงินไหลเข้า EM/เอเชีย) ถึง +1 (ดอลลาร์แข็งดูดเงินกลับสหรัฐฯ)
   * - goldSurge: 0 ถึง 1 (แรงสะสมทองคำเด่นพิเศษ)
   * - chinaPropertyDrag: 0 ถึง 1 (แรงฉุดอสังหาฯ จีนและการกักเก็บเงินสด)
   * - aiTechBoom: 0 ถึง 1 (เงินกระจุกตัวในหุ้น AI สหรัฐฯ/ญี่ปุ่น/ไต้หวัน-เอเชีย)
   */
  regimeFactors: {
    riskBias: number;
    usdStrength: number;
    goldSurge: number;
    chinaPropertyDrag: number;
    aiTechBoom: number;
  };
}

function buildQuarterNodes(def: QuarterDefinition): CountryLiquidityNode[] {
  const { riskBias, usdStrength, goldSurge, chinaPropertyDrag, aiTechBoom } = def.regimeFactors;
  const m2Scale = def.compass.globalM2TrillionUsd / 110.4;

  return BASE_CURRENT_NODES.map((base) => {
    let flowDelta = 0;
    let cyclePhase: EconomicCyclePhase = def.compass.globalCyclePhase;
    let m2YoY = Number(clamp(base.m2YoYGrowthPct + (def.compass.globalM2YoYPct - 4.6) * 0.75, -4.5, 26).toFixed(1));

    if (base.id === 'us') {
      flowDelta = usdStrength * 22 + aiTechBoom * 18 + riskBias * 8;
      cyclePhase = riskBias < -0.5 ? 'contraction' : aiTechBoom > 0.4 ? 'expansion' : def.compass.globalCyclePhase;
    } else if (base.id === 'cn') {
      flowDelta = -chinaPropertyDrag * 34 + (1 - chinaPropertyDrag) * 28 - usdStrength * 12;
      cyclePhase = chinaPropertyDrag > 0.6 ? (riskBias < 0 ? 'contraction' : 'recovery') : 'expansion';
    } else if (base.id === 'eu' || base.id === 'uk') {
      flowDelta = riskBias * 26 - usdStrength * 24;
      cyclePhase = riskBias < -0.2 ? 'contraction' : riskBias < 0.3 ? 'slowdown' : 'recovery';
    } else if (base.id === 'ch') {
      flowDelta = -riskBias * 26 + goldSurge * 24;
      cyclePhase = riskBias < 0 ? 'contraction' : 'slowdown';
    } else if (base.id === 'jp') {
      flowDelta = aiTechBoom * 16 + riskBias * 14 - usdStrength * 10;
      cyclePhase = aiTechBoom > 0.3 ? 'recovery' : 'slowdown';
    } else if (base.id === 'kr-tw') {
      flowDelta = aiTechBoom * 28 + riskBias * 22 - usdStrength * 14;
      cyclePhase = riskBias < -0.35 ? 'contraction' : aiTechBoom > 0.35 || riskBias > 0.3 ? 'expansion' : 'recovery';
    } else if (base.id === 'in') {
      flowDelta = riskBias * 24 + (chinaPropertyDrag > 0.5 ? 14 : 0) - usdStrength * 14;
      cyclePhase = riskBias < -0.5 ? 'slowdown' : 'expansion';
    } else if (base.id === 'au-ca') {
      flowDelta = riskBias * 18 + goldSurge * 16 - usdStrength * 12;
      cyclePhase = riskBias < -0.4 ? 'slowdown' : riskBias > 0.25 ? 'expansion' : 'recovery';
    } else if (base.id === 'th') {
      flowDelta = riskBias * 28 - usdStrength * 22 + goldSurge * 8 - aiTechBoom * 6;
      cyclePhase = riskBias < -0.35 ? 'contraction' : riskBias > 0.45 ? 'expansion' : 'recovery';
    } else if (base.id === 'asean') {
      flowDelta = riskBias * 18 + chinaPropertyDrag * 12 - usdStrength * 10;
      cyclePhase = riskBias < -0.4 ? 'slowdown' : 'expansion';
    } else if (base.id === 'me') {
      flowDelta = goldSurge * 12 + (usdStrength > 0.3 ? 10 : 4);
      cyclePhase = riskBias < -0.5 ? 'slowdown' : 'expansion';
    } else if (base.id === 'latam') {
      flowDelta = riskBias * 22 - usdStrength * 20;
      cyclePhase = riskBias < -0.2 ? 'contraction' : 'slowdown';
    } else if (base.id === 'za') {
      flowDelta = goldSurge * 22 + riskBias * 18 - usdStrength * 18;
      cyclePhase = riskBias < -0.35 ? 'contraction' : goldSurge > 0.65 ? 'recovery' : 'slowdown';
    } else if (base.id === 'global-digital') {
      flowDelta = riskBias * 48 + goldSurge * 18 - usdStrength * 18;
      cyclePhase = riskBias < -0.3 ? 'contraction' : riskBias > 0.2 ? 'expansion' : 'recovery';
    }

    const netFlowScore = Math.round(clamp(base.netFlowScore * 0.45 + flowDelta, -92, 94));
    const liquidityScore = Math.round(clamp(55 + netFlowScore * 0.35 + def.compass.globalM2YoYPct * 1.1, 25, 98));

    // ปรับสัดส่วนสินทรัพย์ในแต่ละไตรมาสให้สะท้อนภาวะ Risk-On / Risk-Off / Gold / China Property
    const rawAssets = base.assets.map((a) => {
      if (a.sharePct === 0) return { ...a };
      let shareAdj = 0;
      let assetFlow = a.flowScore * 0.4;

      if (a.assetClass === 'cash') {
        shareAdj = -riskBias * 10 + usdStrength * 5 + (base.id === 'cn' ? chinaPropertyDrag * 7 : 0);
        assetFlow += -riskBias * 55 + usdStrength * 20;
      } else if (a.assetClass === 'equities') {
        shareAdj = riskBias * 9 + (base.id === 'us' || base.id === 'jp' || base.id === 'kr-tw' ? aiTechBoom * 6 : 0);
        assetFlow += riskBias * 60 + (base.id === 'us' || base.id === 'kr-tw' ? aiTechBoom * 25 : 0);
      } else if (a.assetClass === 'bonds') {
        shareAdj = -riskBias * 4;
        assetFlow += (def.compass.us10yYield > 4.0 ? 22 : 5) - riskBias * 15;
      } else if (a.assetClass === 'gold') {
        shareAdj = goldSurge * 6 - riskBias * 2;
        assetFlow += goldSurge * 65 - usdStrength * 10;
      } else if (a.assetClass === 'realestate') {
        shareAdj = base.id === 'cn' ? (1 - chinaPropertyDrag) * 14 - 4 : riskBias * 4;
        assetFlow += base.id === 'cn' ? -chinaPropertyDrag * 75 + 20 : riskBias * 35;
      } else if (a.assetClass === 'crypto') {
        shareAdj = riskBias * 8;
        assetFlow += riskBias * 75;
      }

      return {
        ...a,
        sharePct: Math.max(1, Math.round(a.sharePct + shareAdj)),
        flowScore: Math.round(clamp(assetFlow, -90, 95)),
      };
    });

    const sumPct = rawAssets.reduce((acc, x) => acc + x.sharePct, 0) || 100;
    const normalizedAssets = rawAssets.map((a) => ({
      ...a,
      sharePct: a.sharePct === 0 ? 0 : Math.max(1, Math.round((a.sharePct / sumPct) * 100)),
    }));
    const topItem = [...normalizedAssets].sort((a, b) => b.sharePct - a.sharePct)[0];
    const diff = 100 - normalizedAssets.reduce((acc, x) => acc + x.sharePct, 0);
    if (topItem) topItem.sharePct = Math.max(1, topItem.sharePct + diff);

    return {
      ...base,
      m2AmountTrillionUsd: Number((base.m2AmountTrillionUsd * m2Scale).toFixed(2)),
      m2YoYGrowthPct: m2YoY,
      liquidityScore,
      netFlowScore,
      tenYearYieldPct:
        base.id === 'us'
          ? def.compass.us10yYield
          : Number(clamp(base.tenYearYieldPct + (def.compass.us10yYield - 4.18) * 0.45, 0.05, 13.5).toFixed(2)),
      policyRatePct: Number(
        clamp(base.policyRatePct + (def.compass.us10yYield - 4.18) * 0.55, 0, 13.75).toFixed(2)
      ),
      cyclePhase,
      assets: normalizedAssets,
    };
  });
}

function buildQuarterCurrents(def: QuarterDefinition): OceanCurrentArc[] {
  const { riskBias, usdStrength, goldSurge, aiTechBoom } = def.regimeFactors;

  if (def.id === '2026-q4') {
    return BASE_OCEAN_CURRENTS;
  }

  // ช่วงวิกฤต / ดอลลาร์แข็งจัด (เงินไหลย้อนกลับเข้า USD Cash & สวิตเซอร์แลนด์)
  if (riskBias <= -0.35 || usdStrength >= 0.55) {
    const safeAsset: AssetClassId = goldSurge > 0.5 ? 'gold' : 'cash';
    return [
      {
        id: `${def.id}-eu-us`,
        fromNodeId: 'eu',
        toNodeId: 'us',
        intensity: 86,
        reasonTh: 'เงินทุนไหลออกจากยุโรปเข้าถือเงินสดดอลลาร์และตั๋วเงินคลังสหรัฐฯ',
        dominantAsset: 'cash',
      },
      {
        id: `${def.id}-th-us`,
        fromNodeId: 'th',
        toNodeId: 'us',
        intensity: 72,
        reasonTh: 'ส่วนต่างดอกเบี้ยและดอลลาร์แข็งค่า ดึง Fund Flow ไหลออกจากตลาดหุ้นและค่าเงินบาท',
        dominantAsset: 'bonds',
      },
      {
        id: `${def.id}-cn-ch`,
        fromNodeId: 'cn',
        toNodeId: 'ch',
        intensity: 74,
        reasonTh: 'เม็ดเงินหลบภัยความผันผวนเข้าสู่ทองคำและสวิตเซอร์แลนด์',
        dominantAsset: safeAsset,
      },
      {
        id: `${def.id}-dig-us`,
        fromNodeId: 'global-digital',
        toNodeId: 'us',
        intensity: 80,
        reasonTh: 'สภาพคล่องไหลออกจากสินทรัพย์เสี่ยง/คริปโต กลับเข้าพักในดอลลาร์',
        dominantAsset: 'cash',
      },
    ];
  }

  // ช่วง QE น้ำท่วมโลก (ดอลลาร์อ่อน เงินไหลกระจายเข้าคริปโต หุ้น และตลาดเกิดใหม่รวมถึงไทย)
  if (riskBias >= 0.55 && usdStrength <= -0.3) {
    return [
      {
        id: `${def.id}-us-dig`,
        fromNodeId: 'us',
        toNodeId: 'global-digital',
        intensity: 90,
        reasonTh: 'สภาพคล่อง QE ดอกเบี้ย 0% ไหลทะลักเข้าคริปโตและสินทรัพย์เติบโตสูง',
        dominantAsset: 'crypto',
      },
      {
        id: `${def.id}-us-th`,
        fromNodeId: 'us',
        toNodeId: 'th',
        intensity: 68,
        reasonTh: 'ดอลลาร์อ่อนค่าหนุน Fund Flow ต่างชาติไหลเข้าหุ้นตลาดเกิดใหม่และไทย',
        dominantAsset: 'equities',
      },
      {
        id: `${def.id}-us-in`,
        fromNodeId: 'us',
        toNodeId: 'in',
        intensity: 78,
        reasonTh: 'เม็ดเงินโลกกระจายลงทุนในตลาดเติบโตเอเชียและอินเดีย',
        dominantAsset: 'equities',
      },
      {
        id: `${def.id}-eu-us`,
        fromNodeId: 'eu',
        toNodeId: 'us',
        intensity: 72,
        reasonTh: 'เม็ดเงินไหลเข้าหุ้นเทคโนโลยีสหรัฐฯ ยุคเศรษฐกิจดิจิทัล',
        dominantAsset: 'equities',
      },
    ];
  }

  // ช่วง AI Boom คู่ขนานสะสมทองคำและย้ายฐานการผลิต (2023-2026)
  return [
    {
      id: `${def.id}-eu-us`,
      fromNodeId: 'eu',
      toNodeId: 'us',
      intensity: Math.round(65 + aiTechBoom * 20),
      reasonTh: 'กระแส AI และกำไร Big Tech ดึงดูดเงินทุนโลกเข้าตลาดหุ้นสหรัฐฯ',
      dominantAsset: 'equities',
    },
    {
      id: `${def.id}-cn-th`,
      fromNodeId: 'cn',
      toNodeId: 'th',
      intensity: 64,
      reasonTh: 'ทุนย้ายฐานอุตสาหกรรม EV / อิเล็กทรอนิกส์ / Data Center และท่องเที่ยวเข้าไทย',
      dominantAsset: 'cash',
    },
    {
      id: `${def.id}-th-us`,
      fromNodeId: 'th',
      toNodeId: 'us',
      intensity: 58,
      reasonTh: 'นักลงทุนและกองทุนไทยกระจายเงินไปลงทุนหุ้นต่างประเทศ (FIF / DR)',
      dominantAsset: 'equities',
    },
    {
      id: `${def.id}-cn-ch`,
      fromNodeId: 'cn',
      toNodeId: 'ch',
      intensity: Math.round(60 + goldSurge * 24),
      reasonTh: 'ธนาคารกลางและนักลงทุนเอเชียเร่งสะสมทองคำสำรองต่อเนื่อง',
      dominantAsset: 'gold',
    },
      {
        id: `${def.id}-us-in`,
        fromNodeId: 'us',
        toNodeId: 'in',
        intensity: 70,
        reasonTh: 'กองทุนระดับโลกเพิ่มน้ำหนักตลาดหุ้นอินเดียรับการเติบโตโครงสร้างพื้นฐาน',
        dominantAsset: 'equities',
      },
      {
        id: `${def.id}-us-krtw`,
        fromNodeId: 'us',
        toNodeId: 'kr-tw',
        intensity: Math.round(62 + aiTechBoom * 18),
        reasonTh: 'เม็ดเงินลงทุนเซมิคอนดักเตอร์และชิป AI ไหลเข้าไต้หวัน-เกาหลีใต้',
        dominantAsset: 'equities',
      },
      {
        id: `${def.id}-cn-auca`,
        fromNodeId: 'cn',
        toNodeId: 'au-ca',
        intensity: Math.round(54 + goldSurge * 14),
        reasonTh: 'กระแสการค้าแร่ธาตุ พลังงาน และทองคำเชื่อมเอเชียสู่ออสเตรเลีย-แคนาดา',
        dominantAsset: 'gold',
      },
    ];
}

const QUARTER_DEFINITIONS: QuarterDefinition[] = [
  // ==================== 2020 ====================
  {
    id: '2020-q1',
    year: 2020,
    quarter: 1,
    periodLabel: '2020 Q1',
    headlineTh: 'วิกฤต COVID-19 ล็อกดาวน์โลก & แห่ถือเงินสด (Dash for Cash)',
    eventSummaryTh:
      'โควิดระบาดทั่วโลก ตลาดหุ้นสหรัฐฯ และหุ้นไทยดิ่งหนักจนเกิด Circuit Breaker นักลงทุนเทขายทุกสินทรัพย์เพื่อถือเงินสดดอลลาร์ ก่อนที่ Fed จะหั่นดอกเบี้ยฉุกเฉินเหลือ 0% และประกาศทำ Unlimited QE ปลายเดือนมีนาคม',
    compass: {
      globalM2TrillionUsd: 83.4,
      globalM2YoYPct: 8.2,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 18,
      globalCyclePhase: 'contraction',
      dxyIndex: 102.4,
      us10yYield: 0.7,
      goldPriceUsd: 1590,
      btcPriceUsd: 6400,
      usdThbRate: 32.8,
    },
    regimeFactors: { riskBias: -0.85, usdStrength: 0.75, goldSurge: 0.35, chinaPropertyDrag: 0.2, aiTechBoom: 0.1 },
  },
  {
    id: '2020-q2',
    year: 2020,
    quarter: 2,
    periodLabel: '2020 Q2',
    headlineTh: 'คลื่นอัดฉีด QE ก้อนยักษ์ระลอกแรก & หุ้นเทคโนโลยีฟื้นตัวแรง',
    eventSummaryTh:
      'ธนาคารกลางทั่วโลกอัดฉีดสภาพคล่องหลายล้านล้านดอลลาร์เข้าสู่ระบบการเงิน หุ้นกลุ่ม Work-from-Home และ E-Commerce พุ่งแรงสวนทางเศรษฐกิจจริงที่ยังปิดเมือง ขณะที่ทองคำขยับทะลุ $1,780',
    compass: {
      globalM2TrillionUsd: 88.9,
      globalM2YoYPct: 15.8,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 64,
      globalCyclePhase: 'recovery',
      dxyIndex: 97.3,
      us10yYield: 0.66,
      goldPriceUsd: 1780,
      btcPriceUsd: 9150,
      usdThbRate: 30.9,
    },
    regimeFactors: { riskBias: 0.45, usdStrength: -0.25, goldSurge: 0.55, chinaPropertyDrag: 0.15, aiTechBoom: 0.35 },
  },
  {
    id: '2020-q3',
    year: 2020,
    quarter: 3,
    periodLabel: '2020 Q3',
    headlineTh: 'ทองคำทำนิวไฮทะลุ $2,070 & ดอลลาร์อ่อนค่ารับดอกเบี้ยแท้จริงติดลบ',
    eventSummaryTh:
      'ผลตอบแทนพันธบัตรแท้จริง (Real Yield) ติดลบลึกจากเงินอัดฉีดมหาศาล หนุนทองคำพุ่งทำสถิติใหม่เหนือ $2,000 เป็นครั้งแรก ส่วนตลาดคริปโตเริ่มคึกคักจากกระแส DeFi Summer',
    compass: {
      globalM2TrillionUsd: 92.1,
      globalM2YoYPct: 18.9,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 73,
      globalCyclePhase: 'recovery',
      dxyIndex: 93.8,
      us10yYield: 0.68,
      goldPriceUsd: 1900,
      btcPriceUsd: 10800,
      usdThbRate: 31.4,
    },
    regimeFactors: { riskBias: 0.58, usdStrength: -0.45, goldSurge: 0.78, chinaPropertyDrag: 0.1, aiTechBoom: 0.35 },
  },
  {
    id: '2020-q4',
    year: 2020,
    quarter: 4,
    periodLabel: '2020 Q4',
    headlineTh: 'ข่าวดีวัคซีนโควิด & สภาพคล่องไหลบ่าเข้าหุ้นโลก-ไทย-Bitcoin',
    eventSummaryTh:
      'การประกาศความสำเร็จของวัคซีนจุดพลุความหวังเปิดเศรษฐกิจ ดอลลาร์อ่อนค่าลงแตะ 90 หนุน Fund Flow ไหลเข้าตลาดหุ้นเอเชียและหุ้นไทยพุ่งแรงท้ายปี ขณะที่ Bitcoin ทะยานทะลุ $29,000',
    compass: {
      globalM2TrillionUsd: 95.8,
      globalM2YoYPct: 21.6,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 88,
      globalCyclePhase: 'recovery',
      dxyIndex: 89.9,
      us10yYield: 0.93,
      goldPriceUsd: 1895,
      btcPriceUsd: 29000,
      usdThbRate: 30.0,
    },
    regimeFactors: { riskBias: 0.88, usdStrength: -0.7, goldSurge: 0.4, chinaPropertyDrag: 0.1, aiTechBoom: 0.3 },
  },

  // ==================== 2021 ====================
  {
    id: '2021-q1',
    year: 2021,
    quarter: 1,
    periodLabel: '2021 Q1',
    headlineTh: 'ยุคเงินท่วมโลกสูงสุด (M2 โต +24%) & รายย่อยลุยหุ้นเติบโต-คริปโต',
    eventSummaryTh:
      'สหรัฐฯ แจกเช็คกระตุ้นเศรษฐกิจรอบใหญ่ ดันอัตราเติบโต M2 โลกพุ่งสูงสุดเป็นประวัติการณ์ หุ้นเติบโต รายย่อย (Meme Stocks) และ Bitcoin ($58,000) ร้อนแรงสุดขีด ขณะที่ Bond Yield 10Y เริ่มดีดขึ้นแตะ 1.7%',
    compass: {
      globalM2TrillionUsd: 98.4,
      globalM2YoYPct: 23.8,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 91,
      globalCyclePhase: 'expansion',
      dxyIndex: 93.2,
      us10yYield: 1.74,
      goldPriceUsd: 1710,
      btcPriceUsd: 58800,
      usdThbRate: 31.2,
    },
    regimeFactors: { riskBias: 0.92, usdStrength: -0.4, goldSurge: 0.1, chinaPropertyDrag: 0.2, aiTechBoom: 0.45 },
  },
  {
    id: '2021-q2',
    year: 2021,
    quarter: 2,
    periodLabel: '2021 Q2',
    headlineTh: 'เศรษฐกิจโลกเปิดเมือง (Reopening) & เงินเฟ้อสหรัฐฯ ทะลุ 5%',
    eventSummaryTh:
      'ความต้องการบริโภคหลังเปิดเมืองพุ่งชนปัญหาคอขวดซัพพลายเชน ดันราคาน้ำมัน ค่าระวางเรือ และโภคภัณฑ์พุ่งแรง ตลาดเริ่มพูดถึงความเสี่ยงเงินเฟ้อ แต่สภาพคล่องในระบบยังล้นหลาม',
    compass: {
      globalM2TrillionUsd: 100.6,
      globalM2YoYPct: 16.4,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 78,
      globalCyclePhase: 'expansion',
      dxyIndex: 92.4,
      us10yYield: 1.47,
      goldPriceUsd: 1770,
      btcPriceUsd: 35000,
      usdThbRate: 32.0,
    },
    regimeFactors: { riskBias: 0.65, usdStrength: -0.3, goldSurge: 0.2, chinaPropertyDrag: 0.35, aiTechBoom: 0.35 },
  },
  {
    id: '2021-q3',
    year: 2021,
    quarter: 3,
    periodLabel: '2021 Q3',
    headlineTh: 'วิกฤตอสังหาฯ จีน (Evergrande) ปะทุ & หุ้นสหรัฐฯ เดินหน้าต่อ',
    eventSummaryTh:
      'วิกฤตผิดนัดชำระหนี้ของ Evergrande เขย่าภาคอสังหาฯ จีนและกดดันตลาดหุ้นเอเชีย คนจีนเริ่มชะลอซื้อบ้านและหันไปเก็บเงินฝาก ขณะที่ไทยเผชิญโควิดสายพันธุ์เดลต้ากดดันเงินบาทอ่อนค่า',
    compass: {
      globalM2TrillionUsd: 101.9,
      globalM2YoYPct: 11.8,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 68,
      globalCyclePhase: 'expansion',
      dxyIndex: 94.2,
      us10yYield: 1.49,
      goldPriceUsd: 1755,
      btcPriceUsd: 43800,
      usdThbRate: 33.8,
    },
    regimeFactors: { riskBias: 0.45, usdStrength: 0.1, goldSurge: 0.2, chinaPropertyDrag: 0.72, aiTechBoom: 0.4 },
  },
  {
    id: '2021-q4',
    year: 2021,
    quarter: 4,
    periodLabel: '2021 Q4',
    headlineTh: 'จุดสูงสุดหุ้น Tech-คริปโต ก่อน Fed กลับลำเตรียมถอนคันเร่ง QE',
    eventSummaryTh:
      'Nasdaq และ Bitcoin ($69,000) ทำจุดสูงสุดในเดือนพ.ย. ก่อนที่เงินเฟ้อสหรัฐฯ พุ่งแตะ 7% ทำให้ Fed ประกาศเร่งลดวงเงิน QE (Tapering) เป็นสัญญาณเตือนแรกของการเปลี่ยนวัฏจักรสภาพคล่องโลก',
    compass: {
      globalM2TrillionUsd: 103.5,
      globalM2YoYPct: 8.9,
      centralBankBalanceSheetTrend: 'neutral',
      riskSentimentScore: 71,
      globalCyclePhase: 'expansion',
      dxyIndex: 95.7,
      us10yYield: 1.51,
      goldPriceUsd: 1828,
      btcPriceUsd: 46300,
      usdThbRate: 33.4,
    },
    regimeFactors: { riskBias: 0.5, usdStrength: 0.2, goldSurge: 0.3, chinaPropertyDrag: 0.78, aiTechBoom: 0.45 },
  },

  // ==================== 2022 ====================
  {
    id: '2022-q1',
    year: 2022,
    quarter: 1,
    periodLabel: '2022 Q1',
    headlineTh: 'สงครามรัสเซีย-ยูเครน & Fed เริ่มปรับขึ้นดอกเบี้ยครั้งแรก',
    eventSummaryTh:
      'ราคาพลังงาน ก๊าซธรรมชาติ และทองคำพุ่งทะยานจากสงครามในยุโรป ซ้ำเติมเงินเฟ้อโลกให้รุนแรงขึ้น Fed เริ่มขึ้นดอกเบี้ยครั้งแรกในเดือนมีนาคม กระแสเงินไหลออกจากยุโรปและหุ้นเติบโต',
    compass: {
      globalM2TrillionUsd: 103.1,
      globalM2YoYPct: 5.1,
      centralBankBalanceSheetTrend: 'neutral',
      riskSentimentScore: 42,
      globalCyclePhase: 'slowdown',
      dxyIndex: 98.3,
      us10yYield: 2.34,
      goldPriceUsd: 1937,
      btcPriceUsd: 45500,
      usdThbRate: 33.3,
    },
    regimeFactors: { riskBias: -0.25, usdStrength: 0.4, goldSurge: 0.6, chinaPropertyDrag: 0.8, aiTechBoom: 0.1 },
  },
  {
    id: '2022-q2',
    year: 2022,
    quarter: 2,
    periodLabel: '2022 Q2',
    headlineTh: 'Fed ขึ้นดอกเบี้ยแรง 0.75% + เริ่มดูดเงินกลับ (QT) & วิกฤต Luna',
    eventSummaryTh:
      'เงินเฟ้อสหรัฐฯ พุ่ง 9.1% บีบให้ Fed เร่งขึ้นดอกเบี้ยยาแรงและดึงสภาพคล่องออก (QT) ตลาดหุ้น S&P 500 เข้าสู่ตลาดหมี และวิกฤต Terra/Luna ฉุดตลาดคริปโตร่วงหนัก เงินทั่วโลกหนีเข้าถือเงินสดดอลลาร์',
    compass: {
      globalM2TrillionUsd: 100.8,
      globalM2YoYPct: 0.4,
      centralBankBalanceSheetTrend: 'contracting',
      riskSentimentScore: 24,
      globalCyclePhase: 'slowdown',
      dxyIndex: 104.7,
      us10yYield: 3.01,
      goldPriceUsd: 1807,
      btcPriceUsd: 19800,
      usdThbRate: 35.3,
    },
    regimeFactors: { riskBias: -0.7, usdStrength: 0.75, goldSurge: 0.15, chinaPropertyDrag: 0.85, aiTechBoom: -0.2 },
  },
  {
    id: '2022-q3',
    year: 2022,
    quarter: 3,
    periodLabel: '2022 Q3',
    headlineTh: 'ดอลลาร์แข็งสุดในรอบ 20 ปี (DXY 114) & เงินบาทอ่อนทะลุ 38 บาท',
    eventSummaryTh:
      'น้ำในมหาสมุทรการเงินโลกหดตัว (M2 ติดลบ YoY) ดอลลาร์ดูดสภาพคล่องจากทั่วโลกกลับสหรัฐฯ กดดันเงินเยน เงินปอนด์ (วิกฤตพันธบัตรอังกฤษ) และเงินบาทอ่อนค่าแตะ 38 บาท/USD หุ้นและพันธบัตรร่วงพร้อมกันทั่วโลก',
    compass: {
      globalM2TrillionUsd: 97.9,
      globalM2YoYPct: -3.2,
      centralBankBalanceSheetTrend: 'contracting',
      riskSentimentScore: 16,
      globalCyclePhase: 'contraction',
      dxyIndex: 112.1,
      us10yYield: 3.83,
      goldPriceUsd: 1660,
      btcPriceUsd: 19400,
      usdThbRate: 37.9,
    },
    regimeFactors: { riskBias: -0.9, usdStrength: 0.95, goldSurge: 0.05, chinaPropertyDrag: 0.88, aiTechBoom: -0.25 },
  },
  {
    id: '2022-q4',
    year: 2022,
    quarter: 4,
    periodLabel: '2022 Q4',
    headlineTh: 'วิกฤต FTX ล่มสลาย ก่อนเงินเฟ้อสหรัฐฯ เริ่มผ่านจุดสูงสุด',
    eventSummaryTh:
      'กระดานเทรด FTX ล่มสลายฉุด Bitcoin ลงจุดต่ำสุดรอบที่ $15,800 แต่ตัวเลขเงินเฟ้อสหรัฐฯ ที่เริ่มชะลอตัวลงและข่าวจีนเตรียมยกเลิก Zero-COVID ช่วยให้ดอลลาร์ย่อตัวและเงินบาทแข็งค่ากลับเร็วท้ายปี',
    compass: {
      globalM2TrillionUsd: 100.4,
      globalM2YoYPct: -1.8,
      centralBankBalanceSheetTrend: 'contracting',
      riskSentimentScore: 29,
      globalCyclePhase: 'contraction',
      dxyIndex: 103.5,
      us10yYield: 3.87,
      goldPriceUsd: 1824,
      btcPriceUsd: 16550,
      usdThbRate: 34.6,
    },
    regimeFactors: { riskBias: -0.55, usdStrength: 0.55, goldSurge: 0.35, chinaPropertyDrag: 0.75, aiTechBoom: -0.1 },
  },

  // ==================== 2023 ====================
  {
    id: '2023-q1',
    year: 2023,
    quarter: 1,
    periodLabel: '2023 Q1',
    headlineTh: 'วิกฤตธนาคาร SVB & Credit Suisse — Fed อัดสภาพคล่องฉุกเฉินพยุงระบบ',
    eventSummaryTh:
      'พิษดอกเบี้ยขาขึ้นทำธนาคาร Silicon Valley Bank ล้มละลายและ Credit Suisse ถูกควบรวม Fed ต้องเปิดโครงการ BTFP อัดฉีดสภาพคล่องเฉพาะกิจ เม็ดเงินไหลเข้ากองทุนตลาดเงิน (MMF), ทองคำ ($1,970) และ Bitcoin ฟื้นตัวแรง',
    compass: {
      globalM2TrillionUsd: 102.6,
      globalM2YoYPct: -0.4,
      centralBankBalanceSheetTrend: 'neutral',
      riskSentimentScore: 46,
      globalCyclePhase: 'slowdown',
      dxyIndex: 102.5,
      us10yYield: 3.47,
      goldPriceUsd: 1969,
      btcPriceUsd: 28400,
      usdThbRate: 34.1,
    },
    regimeFactors: { riskBias: 0.05, usdStrength: 0.2, goldSurge: 0.62, chinaPropertyDrag: 0.7, aiTechBoom: 0.35 },
  },
  {
    id: '2023-q2',
    year: 2023,
    quarter: 2,
    periodLabel: '2023 Q2',
    headlineTh: 'จุดกำเนิดกระแส Generative AI Boom (Nvidia พุ่งทะยาน)',
    eventSummaryTh:
      'ผลประกอบการ Nvidia จุดกระแสการลงทุน Data Center & AI ทั่วโลก เม็ดเงินไหลกระจุกตัวเข้าหุ้น Magnificent 7 สหรัฐฯ และตลาดหุ้นญี่ปุ่น ขณะที่ตลาดหุ้นไทยเผชิญแรงขายต่างชาติจากความไม่แน่นอนการเมืองหลังเลือกตั้ง',
    compass: {
      globalM2TrillionUsd: 103.4,
      globalM2YoYPct: 1.5,
      centralBankBalanceSheetTrend: 'neutral',
      riskSentimentScore: 59,
      globalCyclePhase: 'recovery',
      dxyIndex: 102.9,
      us10yYield: 3.84,
      goldPriceUsd: 1919,
      btcPriceUsd: 30400,
      usdThbRate: 35.5,
    },
    regimeFactors: { riskBias: 0.35, usdStrength: 0.3, goldSurge: 0.4, chinaPropertyDrag: 0.82, aiTechBoom: 0.82 },
  },
  {
    id: '2023-q3',
    year: 2023,
    quarter: 3,
    periodLabel: '2023 Q3',
    headlineTh: 'ความกังวล Higher for Longer ดัน US 10Y Yield พุ่งทะลุ 4.6%',
    eventSummaryTh:
      'เศรษฐกิจสหรัฐฯ แกร่งเกินคาดทำให้ตลาดกังวลว่าดอกเบี้ยจะค้างสูงนาน ผลตอบแทนพันธบัตร 10 ปีสหรัฐฯ พุ่งสูงสุดในรอบ 16 ปี ดึงดูดเม็ดเงินพักในตราสารหนี้ดอลลาร์ระยะสั้นกว่า 5% ต่อปี',
    compass: {
      globalM2TrillionUsd: 102.9,
      globalM2YoYPct: 1.9,
      centralBankBalanceSheetTrend: 'contracting',
      riskSentimentScore: 43,
      globalCyclePhase: 'slowdown',
      dxyIndex: 106.2,
      us10yYield: 4.57,
      goldPriceUsd: 1848,
      btcPriceUsd: 27000,
      usdThbRate: 36.5,
    },
    regimeFactors: { riskBias: -0.2, usdStrength: 0.6, goldSurge: 0.3, chinaPropertyDrag: 0.88, aiTechBoom: 0.5 },
  },
  {
    id: '2023-q4',
    year: 2023,
    quarter: 4,
    periodLabel: '2023 Q4',
    headlineTh: 'Fed ส่งสัญญาณจบขาขึ้นดอกเบี้ย (Fed Pivot) หนุนทุกสินทรัพย์พุ่งท้ายปี',
    eventSummaryTh:
      'เงินเฟ้อชะลอลงชัดเจนทำให้ Fed ส่งสัญญาณเตรียมลดดอกเบี้ยในปี 2024 กด Bond Yield ถอยลงจาก 5% สู่ 3.88% จุดพลุ Everything Rally ทั้งหุ้นโลก ทองคำทำนิวไฮเหนือ $2,060 และเก็งกำไร Bitcoin ETF',
    compass: {
      globalM2TrillionUsd: 105.2,
      globalM2YoYPct: 3.4,
      centralBankBalanceSheetTrend: 'neutral',
      riskSentimentScore: 68,
      globalCyclePhase: 'recovery',
      dxyIndex: 101.3,
      us10yYield: 3.88,
      goldPriceUsd: 2063,
      btcPriceUsd: 42200,
      usdThbRate: 34.2,
    },
    regimeFactors: { riskBias: 0.55, usdStrength: -0.1, goldSurge: 0.65, chinaPropertyDrag: 0.85, aiTechBoom: 0.75 },
  },

  // ==================== 2024 ====================
  {
    id: '2024-q1',
    year: 2024,
    quarter: 1,
    periodLabel: '2024 Q1',
    headlineTh: 'อนุมัติ Spot Bitcoin ETF สหรัฐฯ & ญี่ปุ่นยุติดอกเบี้ยติดลบในรอบ 17 ปี',
    eventSummaryTh:
      'ก.ล.ต. สหรัฐฯ อนุมัติ Spot Bitcoin ETF เปิดประตูเงินสถาบันไหลเข้าคริปโตทำนิวไฮ $73,000 ขณะที่ธนาคารกลางญี่ปุ่น (BOJ) ปรับขึ้นดอกเบี้ยออกจากแดนลบเป็นครั้งแรก และดัชนี Nikkei ทะลุจุดสูงสุดเดิมในรอบ 34 ปี',
    compass: {
      globalM2TrillionUsd: 106.1,
      globalM2YoYPct: 3.2,
      centralBankBalanceSheetTrend: 'neutral',
      riskSentimentScore: 74,
      globalCyclePhase: 'expansion',
      dxyIndex: 104.5,
      us10yYield: 4.2,
      goldPriceUsd: 2230,
      btcPriceUsd: 71200,
      usdThbRate: 36.4,
    },
    regimeFactors: { riskBias: 0.65, usdStrength: 0.25, goldSurge: 0.72, chinaPropertyDrag: 0.88, aiTechBoom: 0.9 },
  },
  {
    id: '2024-q2',
    year: 2024,
    quarter: 2,
    periodLabel: '2024 Q2',
    headlineTh: 'ธนาคารกลางทั่วโลกเร่งตุนทองคำทะลุ $2,400 & คนไทยฮิตลงทุนหุ้นนอก (DR/FIF)',
    eventSummaryTh:
      'ธนาคารกลางเอเชียและตะวันออกกลางสะสมทองคำสูงสุดเป็นประวัติการณ์ ขณะที่หุ้น AI สหรัฐฯ พุ่งทำนิวไฮต่อเนื่อง สวนทางตลาดหุ้นไทยที่ซบเซา ทำให้นักลงทุนไทยโยกเงินออกไปลงทุนหุ้นสหรัฐฯ ผ่านกองทุน FIF และ DR เพิ่มขึ้นชัดเจน',
    compass: {
      globalM2TrillionUsd: 106.7,
      globalM2YoYPct: 3.0,
      centralBankBalanceSheetTrend: 'neutral',
      riskSentimentScore: 63,
      globalCyclePhase: 'expansion',
      dxyIndex: 105.8,
      us10yYield: 4.4,
      goldPriceUsd: 2326,
      btcPriceUsd: 62600,
      usdThbRate: 36.7,
    },
    regimeFactors: { riskBias: 0.4, usdStrength: 0.4, goldSurge: 0.82, chinaPropertyDrag: 0.9, aiTechBoom: 0.88 },
  },
  {
    id: '2024-q3',
    year: 2024,
    quarter: 3,
    periodLabel: '2024 Q3',
    headlineTh: 'ช็อก Yen Carry Trade เดือนส.ค. ก่อน Fed ลดดอกเบี้ย 0.50% & จีนอัดยาแรง',
    eventSummaryTh:
      'BOJ ขึ้นดอกเบี้ยจุดชนวนเทขายคืนเงินกู้เยนช่วงต้นส.ค. ก่อนที่ตลาดจะฟื้นตัวแรงเมื่อ Fed เปิดฉากลดดอกเบี้ย 0.50% ในเดือนก.ย. และจีนประกาศมาตรการกระตุ้นชุดใหญ่ ส่งผลให้เงินบาทแข็งค่าเร็วลงมาแถว 32.4 บาท/USD',
    compass: {
      globalM2TrillionUsd: 108.2,
      globalM2YoYPct: 4.1,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 66,
      globalCyclePhase: 'expansion',
      dxyIndex: 100.8,
      us10yYield: 3.78,
      goldPriceUsd: 2634,
      btcPriceUsd: 63300,
      usdThbRate: 32.4,
    },
    regimeFactors: { riskBias: 0.48, usdStrength: -0.25, goldSurge: 0.88, chinaPropertyDrag: 0.68, aiTechBoom: 0.72 },
  },
  {
    id: '2024-q4',
    year: 2024,
    quarter: 4,
    periodLabel: '2024 Q4',
    headlineTh: 'เลือกตั้งสหรัฐฯ หนุนเงินไหลเข้าหุ้นอเมริกา & Bitcoin ทะลุ $95,000',
    eventSummaryTh:
      'ผลการเลือกตั้งสหรัฐฯ จุดกระแสความหวังลดภาษีนิติบุคคลและหนุนสินทรัพย์ดิจิทัล เม็ดเงินทั่วโลกไหลเข้าตลาดหุ้นสหรัฐฯ ดอลลาร์ และ Bitcoin พุ่งเฉียดแสนดอลลาร์ ขณะที่ยุโรปและเอเชียระมัดระวังนโยบายกำแพงภาษีการค้า',
    compass: {
      globalM2TrillionUsd: 107.6,
      globalM2YoYPct: 3.6,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 72,
      globalCyclePhase: 'expansion',
      dxyIndex: 108.1,
      us10yYield: 4.57,
      goldPriceUsd: 2624,
      btcPriceUsd: 93400,
      usdThbRate: 34.1,
    },
    regimeFactors: { riskBias: 0.58, usdStrength: 0.65, goldSurge: 0.75, chinaPropertyDrag: 0.78, aiTechBoom: 0.85 },
  },

  // ==================== 2025 ====================
  {
    id: '2025-q1',
    year: 2025,
    quarter: 1,
    periodLabel: '2025 Q1',
    headlineTh: 'สงครามภาษีการค้ารอบใหม่ & ทองคำพุ่งทะลุ $3,000 รับแรงซื้อหลบภัย',
    eventSummaryTh:
      'ความตึงเครียดด้านนโยบายภาษีนำเข้าสร้างความผันผวนในตลาดหุ้นโลก นักลงทุนและธนาคารกลางเร่งสะสมทองคำจนทะลุระดับ $3,000/ออนซ์ ขณะที่จีนเปิดตัวโมเดล AI ต้นทุนต่ำดึงความสนใจกลับสู่หุ้นเทคโนโลยีเอเชียบางส่วน',
    compass: {
      globalM2TrillionUsd: 108.3,
      globalM2YoYPct: 3.9,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 48,
      globalCyclePhase: 'slowdown',
      dxyIndex: 104.2,
      us10yYield: 4.25,
      goldPriceUsd: 3085,
      btcPriceUsd: 82500,
      usdThbRate: 33.9,
    },
    regimeFactors: { riskBias: -0.05, usdStrength: 0.2, goldSurge: 0.95, chinaPropertyDrag: 0.75, aiTechBoom: 0.55 },
  },
  {
    id: '2025-q2',
    year: 2025,
    quarter: 2,
    periodLabel: '2025 Q2',
    headlineTh: 'ธนาคารกลางยุโรป-เอเชียทยอยลดดอกเบี้ย & ทุน Data Center ไหลเข้าอาเซียน-ไทย',
    eventSummaryTh:
      'หลายประเทศลดดอกเบี้ยประคองเศรษฐกิจจากผลกระทบการค้าโลก ขณะที่บริษัทยักษ์ใหญ่เทคโนโลยีเร่งขยายการลงทุน Cloud & Data Center ในสิงคโปร์ มาเลเซีย และไทย ช่วยพยุงเม็ดเงินลงทุนโดยตรง (FDI)',
    compass: {
      globalM2TrillionUsd: 109.1,
      globalM2YoYPct: 4.2,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 57,
      globalCyclePhase: 'recovery',
      dxyIndex: 102.6,
      us10yYield: 4.12,
      goldPriceUsd: 3240,
      btcPriceUsd: 88000,
      usdThbRate: 33.6,
    },
    regimeFactors: { riskBias: 0.28, usdStrength: -0.05, goldSurge: 0.88, chinaPropertyDrag: 0.78, aiTechBoom: 0.65 },
  },
  {
    id: '2025-q3',
    year: 2025,
    quarter: 3,
    periodLabel: '2025 Q3',
    headlineTh: 'M2 โลกทำสถิติสูงสุดใหม่ต่อเนื่อง & กองทุนโลกกระจายพอร์ตสู่อินเดีย-ทองคำ',
    eventSummaryTh:
      'ปริมาณเงิน M2 โลกเดินหน้าขยายตัวจากการผ่อนคลายนโยบายการเงินของธนาคารกลางหลัก กองทุนสถาบันเริ่มลดการกระจุกตัวในดอลลาร์และเพิ่มน้ำหนักหุ้นอินเดีย ตะวันออกกลาง และทองคำสำรอง',
    compass: {
      globalM2TrillionUsd: 109.7,
      globalM2YoYPct: 4.4,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 62,
      globalCyclePhase: 'expansion',
      dxyIndex: 101.4,
      us10yYield: 4.05,
      goldPriceUsd: 3390,
      btcPriceUsd: 79500,
      usdThbRate: 33.4,
    },
    regimeFactors: { riskBias: 0.42, usdStrength: -0.15, goldSurge: 0.9, chinaPropertyDrag: 0.8, aiTechBoom: 0.7 },
  },
  {
    id: '2025-q4',
    year: 2025,
    quarter: 4,
    periodLabel: '2025 Q4',
    headlineTh: 'ธนาคารกลางหลักยุติการดึงสภาพคล่อง (จบ QT) หนุนสภาพคล่องระบบการเงินนิ่งขึ้น',
    eventSummaryTh:
      'Fed และธนาคารกลางหลักปรับสมดุลงบดุลเข้าสู่โหมดประคองสภาพคล่อง ลดแรงตึงตัวในตลาดเงินระยะสั้น ทองคำยืนเด่นในฐานะสินทรัพย์สำรองหลักคู่กับพันธบัตรสหรัฐฯ และหุ้นเทคโนโลยีที่มีกระแสเงินสดแข็งแกร่ง',
    compass: {
      globalM2TrillionUsd: 110.0,
      globalM2YoYPct: 4.5,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 61,
      globalCyclePhase: 'expansion',
      dxyIndex: 101.8,
      us10yYield: 4.15,
      goldPriceUsd: 3480,
      btcPriceUsd: 71000,
      usdThbRate: 33.8,
    },
    regimeFactors: { riskBias: 0.38, usdStrength: 0.05, goldSurge: 0.88, chinaPropertyDrag: 0.8, aiTechBoom: 0.68 },
  },

  // ==================== 2026 ====================
  {
    id: '2026-q1',
    year: 2026,
    quarter: 1,
    periodLabel: '2026 Q1',
    headlineTh: 'ยุคดอกเบี้ยสมดุลใหม่ & กระแสเงินคัดเลือกเฉพาะตลาดที่กำไรเติบโตจริง',
    eventSummaryTh:
      'ดอกเบี้ยนโยบายโลกทรงตัวในระดับปานกลาง (ไม่กลับไป 0%) ทำให้เงินทุนไม่หว่านทั่วทุกตลาดเหมือนปี 2021 แต่เลือกไหลเข้าภูมิภาคที่โครงสร้างประชากรและเทคโนโลยีเติบโต เช่น อินเดีย สหรัฐฯ และสิงคโปร์',
    compass: {
      globalM2TrillionUsd: 110.1,
      globalM2YoYPct: 4.4,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 56,
      globalCyclePhase: 'expansion',
      dxyIndex: 102.2,
      us10yYield: 4.22,
      goldPriceUsd: 3520,
      btcPriceUsd: 61500,
      usdThbRate: 34.2,
    },
    regimeFactors: { riskBias: 0.25, usdStrength: 0.15, goldSurge: 0.88, chinaPropertyDrag: 0.82, aiTechBoom: 0.65 },
  },
  {
    id: '2026-q2',
    year: 2026,
    quarter: 2,
    periodLabel: '2026 Q2',
    headlineTh: 'การลงทุนโครงสร้างพื้นฐาน AI & พลังงานขยายตัวในเอเชีย-ตะวันออกกลาง',
    eventSummaryTh:
      'เม็ดเงินลงทุนด้านโครงสร้างพื้นฐานดิจิทัลและพลังงานสะอาดไหลเข้าเอเชียตะวันออกเฉียงใต้และ GCC ต่อเนื่อง ส่วนในประเทศไทยเม็ดเงินในระบบยังคงพักอยู่ในเงินฝาก พันธบัตร และทองคำเป็นสัดส่วนหลัก',
    compass: {
      globalM2TrillionUsd: 110.2,
      globalM2YoYPct: 4.5,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 58,
      globalCyclePhase: 'expansion',
      dxyIndex: 101.7,
      us10yYield: 4.16,
      goldPriceUsd: 3590,
      btcPriceUsd: 54200,
      usdThbRate: 34.0,
    },
    regimeFactors: { riskBias: 0.3, usdStrength: 0.05, goldSurge: 0.9, chinaPropertyDrag: 0.82, aiTechBoom: 0.7 },
  },
  {
    id: '2026-q3',
    year: 2026,
    quarter: 3,
    periodLabel: '2026 Q3',
    headlineTh: 'ทองคำไต่ระดับเหนือ $3,600 รับแรงซื้อทุนสำรอง & คริปโตพักฐานสะสมพลัง',
    eventSummaryTh:
      'ความต้องการกระจายทุนสำรองระหว่างประเทศหนุนทองคำทรงตัวระดับสูงเหนือ $3,600 ขณะที่ตลาดคริปโตลดความร้อนแรงลงเข้าสู่ช่วงสะสมพลัง และยุโรปยังเผชิญภาวะเศรษฐกิจโตช้ากว่าภูมิภาคอื่น',
    compass: {
      globalM2TrillionUsd: 110.3,
      globalM2YoYPct: 4.5,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 55,
      globalCyclePhase: 'expansion',
      dxyIndex: 102.0,
      us10yYield: 4.19,
      goldPriceUsd: 3630,
      btcPriceUsd: 48500,
      usdThbRate: 34.1,
    },
    regimeFactors: { riskBias: 0.22, usdStrength: 0.1, goldSurge: 0.94, chinaPropertyDrag: 0.84, aiTechBoom: 0.68 },
  },
  {
    id: 'live-current',
    year: 2026,
    quarter: 4,
    periodLabel: '2026 Q4',
    headlineTh: 'ปัจจุบัน (สด) — M2 โลก $110.4T ทองคำระดับสูง & เงินทุนหมุนเข้าตลาดเติบโต',
    eventSummaryTh:
      'ภาพรวมไตรมาสปัจจุบัน (อัปเดตสดจาก ECB FX และ Binance Public Stream): สภาพคล่องโลกขยายตัว +4.6% YoY ทองคำยืนเด่นเหนือ $3,660 คู่กับกระแสเงินที่ไหลเข้าตลาดหุ้นเทคโนโลยี/อินเดีย ขณะที่ไทยอยู่ในระยะฟื้นตัวค่อยเป็นค่อยไปโดยมีเงินฝาก พันธบัตร และทองคำเป็นฐานสภาพคล่องหลัก',
    compass: {
      globalM2TrillionUsd: 110.4,
      globalM2YoYPct: 4.6,
      centralBankBalanceSheetTrend: 'expanding',
      riskSentimentScore: 59,
      globalCyclePhase: 'expansion',
      dxyIndex: 101.99,
      us10yYield: 4.18,
      goldPriceUsd: 3667,
      btcPriceUsd: 45450,
      usdThbRate: 34.06,
    },
    regimeFactors: { riskBias: 0.35, usdStrength: 0.05, goldSurge: 0.92, chinaPropertyDrag: 0.85, aiTechBoom: 0.75 },
  },
];

export interface QuarterlyHistoricalSnapshot extends HistoricalSnapshot {
  year: number;
  quarter: 1 | 2 | 3 | 4;
}

export const QUARTERLY_SNAPSHOTS: QuarterlyHistoricalSnapshot[] = QUARTER_DEFINITIONS.map((def) => ({
  id: def.id,
  year: def.year,
  quarter: def.quarter,
  labelTh: `${def.periodLabel} — ${def.headlineTh}`,
  periodLabel: def.periodLabel,
  descriptionTh: def.eventSummaryTh,
  compass: def.compass,
  nodes: def.id === 'live-current' ? BASE_CURRENT_NODES : buildQuarterNodes(def),
  currents: buildQuarterCurrents(def),
}));
