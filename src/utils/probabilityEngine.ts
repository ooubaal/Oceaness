import {
  AssetClassId,
  CountryLiquidityNode,
  EconomicCyclePhase,
  ForecastHorizon,
  ForecastPrediction,
  GlobalMacroCompass,
  LiquidityAnomalyAlert,
} from '../types/liquidity';
import { BASE_CURRENT_NODES } from '../data/historicalSnapshots';
import { QUARTERLY_SNAPSHOTS } from '../data/quarterlyTimeline';
import { ASSET_META } from './colorScale';
import { clamp } from './formatters';

const HORIZON_MONTHS: Record<Exclude<ForecastHorizon, 'NOW'>, number> = {
  '1M': 1,
  '3M': 3,
  '6M': 6,
  '12M': 12,
};

const ASSET_IDS: AssetClassId[] = [
  'equities',
  'bonds',
  'cash',
  'gold',
  'realestate',
  'crypto',
];

const CYCLE_ASSET_BOOST: Record<EconomicCyclePhase, Record<AssetClassId, number>> = {
  recovery: {
    equities: 22,
    crypto: 18,
    realestate: 8,
    bonds: 10,
    gold: 14,
    cash: -12,
  },
  expansion: {
    equities: 28,
    crypto: 22,
    realestate: 14,
    gold: 10,
    bonds: -4,
    cash: -16,
  },
  slowdown: {
    bonds: 22,
    gold: 24,
    cash: 16,
    equities: -8,
    realestate: -14,
    crypto: -14,
  },
  contraction: {
    cash: 30,
    bonds: 26,
    gold: 24,
    equities: -22,
    realestate: -25,
    crypto: -28,
  },
};

const NEXT_CYCLE_PHASE: Record<EconomicCyclePhase, EconomicCyclePhase> = {
  recovery: 'expansion',
  expansion: 'slowdown',
  slowdown: 'contraction',
  contraction: 'recovery',
};

// ปัจจัยโครงสร้างระยะยาว (ตลาดทุน ความลึกสภาพคล่อง และความเสี่ยงเชิงโครงสร้าง)
const STRUCTURAL_FACTOR: Record<string, number> = {
  us: 8,
  cn: -14,
  eu: -16,
  uk: -10,
  jp: 3,
  'kr-tw': 14,
  ch: -2,
  in: 18,
  'au-ca': 5,
  th: 3,
  asean: 12,
  me: 8,
  latam: -14,
  za: -12,
  'global-digital': 18,
};

export function getFlowStatusBadge(flowScore: number): {
  labelTh: string;
  colorClass: string;
  bgClass: string;
} {
  if (flowScore >= 40) {
    return {
      labelTh: 'เงินไหลเข้าแรง',
      colorClass: 'text-emerald-300',
      bgClass: 'bg-emerald-500/20 border-emerald-500/40',
    };
  }
  if (flowScore >= 10) {
    return {
      labelTh: 'เงินไหลเข้า',
      colorClass: 'text-cyan-300',
      bgClass: 'bg-cyan-500/15 border-cyan-500/30',
    };
  }
  if (flowScore > -10) {
    return {
      labelTh: 'ทรงตัว / พักเงิน',
      colorClass: 'text-slate-300',
      bgClass: 'bg-slate-700/40 border-slate-600/40',
    };
  }
  if (flowScore > -40) {
    return {
      labelTh: 'เงินไหลออก',
      colorClass: 'text-rose-300',
      bgClass: 'bg-rose-500/15 border-rose-500/30',
    };
  }
  return {
    labelTh: 'ไหลออกแรง',
    colorClass: 'text-rose-200',
    bgClass: 'bg-rose-500/25 border-rose-500/50',
  };
}

interface NodeBalanceInfo {
  balancedFlowScore: number;
  momentumWeight: number;
  cycleShiftWeight: number;
  nextPhase: EconomicCyclePhase;
  realYieldPct: number;
}

function computeRawUnbalancedFlowScore(
  node: CountryLiquidityNode,
  compass: GlobalMacroCompass,
  horizon: ForecastHorizon
): {
  rawScore: number;
  momentumWeight: number;
  cycleShiftWeight: number;
  nextPhase: EconomicCyclePhase;
  realYieldPct: number;
} {
  // คำนวณผลตอบแทนพันธบัตรที่แท้จริง (Real Yield = Bond 10Y - CPI Inflation จริงจาก World Bank)
  const actualCpi = node.realMacro?.inflationPct ?? (node.tenYearYieldPct > 7 ? node.tenYearYieldPct * 0.55 : 2.3);
  const realYieldPct =
    node.id === 'global-digital' ? 1.5 : Number((node.tenYearYieldPct - actualCpi).toFixed(2));

  if (horizon === 'NOW') {
    return {
      rawScore: node.netFlowScore,
      momentumWeight: 1,
      cycleShiftWeight: 0,
      nextPhase: node.cyclePhase,
      realYieldPct,
    };
  }

  const months = HORIZON_MONTHS[horizon];
  const momentumWeight = Math.exp(-months / 7.0);
  const cycleShiftWeight = 1 - momentumWeight;

  const currentPhase = node.cyclePhase;
  const nextPhase =
    months >= 6 && node.m2YoYGrowthPct > 6 && currentPhase === 'slowdown'
      ? 'recovery'
      : NEXT_CYCLE_PHASE[currentPhase];

  const cycleScoreMap: Record<EconomicCyclePhase, number> = {
    expansion: 22,
    recovery: 11,
    slowdown: -13,
    contraction: -32,
  };
  const targetCycleScore =
    cycleScoreMap[currentPhase] * 0.35 + cycleScoreMap[nextPhase] * 0.65;

  // ใช้ Real Yield จริง + เสถียรภาพค่าเงิน (ป้องกันกับดักดอกเบี้ยเงินเฟ้อสูง)
  const realYieldScore = clamp(realYieldPct - 0.8, -4, 4.5) * 3.8 + node.fxChangePct * 12;

  // ผสานอัตราเติบโต GDP จริงจาก World Bank (ถ้ามี) ร่วมกับอัตราเติบโต M2
  const gdpBonus =
    node.realMacro?.gdpGrowthPct != null ? (node.realMacro.gdpGrowthPct - 2.4) * 3.2 : 0;
  const m2RelativeScore = (node.m2YoYGrowthPct - compass.globalM2YoYPct) * 1.8;

  const structuralAdj = STRUCTURAL_FACTOR[node.id] ?? 0;

  const fundamentalTarget =
    targetCycleScore + realYieldScore + gdpBonus + m2RelativeScore + structuralAdj;

  const rawScore = node.netFlowScore * momentumWeight + fundamentalTarget * cycleShiftWeight;

  return {
    rawScore,
    momentumWeight,
    cycleShiftWeight,
    nextPhase,
    realYieldPct,
  };
}

/**
 * คำนวณสมดุล Zero-Sum ของทุกโหนดในรอบเดียว O(N) (ลดการทำงานซ้ำซ้อน O(N^2) เดิม)
 */
function computeZeroSumBalancedScores(
  allNodes: CountryLiquidityNode[],
  compass: GlobalMacroCompass,
  horizon: ForecastHorizon
): Record<string, NodeBalanceInfo> {
  const rawList = allNodes.map((n) => ({
    node: n,
    ...computeRawUnbalancedFlowScore(n, compass, horizon),
  }));

  const totalShare = rawList.reduce((acc, x) => acc + x.node.globalM2SharePct, 0) || 100;
  const m2WeightedMean =
    rawList.reduce((acc, x) => acc + x.rawScore * x.node.globalM2SharePct, 0) / totalShare;
  const equalMean =
    rawList.reduce((acc, x) => acc + x.rawScore, 0) / Math.max(1, rawList.length);

  const globalCenter =
    horizon === 'NOW' ? m2WeightedMean * 0.65 : m2WeightedMean * 0.55 + equalMean * 0.45;
  const spreadMultiplier = horizon === 'NOW' ? 1.0 : 1.18;

  const out: Record<string, NodeBalanceInfo> = {};
  rawList.forEach((item) => {
    out[item.node.id] = {
      balancedFlowScore: Math.round(
        clamp((item.rawScore - globalCenter) * spreadMultiplier, -85, 85)
      ),
      momentumWeight: item.momentumWeight,
      cycleShiftWeight: item.cycleShiftWeight,
      nextPhase: item.nextPhase,
      realYieldPct: item.realYieldPct,
    };
  });

  return out;
}

interface EmpiricalBacktestStats {
  winRateByHorizon: Record<ForecastHorizon, number>;
  regimeMatchesByPhase: Record<EconomicCyclePhase, number>;
}

let cachedEmpiricalStats: EmpiricalBacktestStats | null = null;

/**
 * คำนวณความแม่นยำย้อนหลังเชิงประจักษ์ (Walk-Forward Directional Consistency)
 * จากชุดข้อมูลวัฏจักร 28 ไตรมาสจริงในระบบ แทนการใช้ตัวเลขคงที่
 */
function getEmpiricalBacktestStats(): EmpiricalBacktestStats {
  if (cachedEmpiricalStats) return cachedEmpiricalStats;

  const snaps = QUARTERLY_SNAPSHOTS;
  const nowBalances = snaps.map((s) =>
    computeZeroSumBalancedScores(s.nodes, s.compass, 'NOW')
  );

  const horizonStepQuarters: Record<Exclude<ForecastHorizon, 'NOW'>, number> = {
    '1M': 1,
    '3M': 1,
    '6M': 2,
    '12M': 4,
  };

  const winRateByHorizon = { NOW: 0, '1M': 0, '3M': 0, '6M': 0, '12M': 0 } as Record<
    ForecastHorizon,
    number
  >;

  (['1M', '3M', '6M', '12M'] as Array<Exclude<ForecastHorizon, 'NOW'>>).forEach((h) => {
    const step = horizonStepQuarters[h];
    let hits = 0;
    let total = 0;
    for (let t = 0; t + step < snaps.length; t++) {
      const predBalances = computeZeroSumBalancedScores(
        snaps[t].nodes,
        snaps[t].compass,
        h
      );
      const futureActual = nowBalances[t + step];
      for (const node of snaps[t].nodes) {
        const predScore = predBalances[node.id]?.balancedFlowScore ?? 0;
        const actualScore = futureActual[node.id]?.balancedFlowScore ?? 0;
        // วัดทิศทางไหลเข้าสุทธิ (>= 0) เทียบไหลออกสุทธิ (< 0)
        if ((predScore >= 0 && actualScore >= 0) || (predScore < 0 && actualScore < 0)) {
          hits++;
        }
        total++;
      }
    }
    winRateByHorizon[h] = total > 0 ? Math.round((hits / total) * 100) : 65;
  });
  winRateByHorizon.NOW = winRateByHorizon['1M'];

  const regimeMatchesByPhase: Record<EconomicCyclePhase, number> = {
    recovery: 0,
    expansion: 0,
    slowdown: 0,
    contraction: 0,
  };
  snaps.forEach((s) => {
    regimeMatchesByPhase[s.compass.globalCyclePhase] += 1;
  });

  cachedEmpiricalStats = { winRateByHorizon, regimeMatchesByPhase };
  return cachedEmpiricalStats;
}

function buildForecastFromBalance(
  node: CountryLiquidityNode,
  compass: GlobalMacroCompass,
  horizon: ForecastHorizon,
  nodeBalance: NodeBalanceInfo
): ForecastPrediction {
  const empirical = getEmpiricalBacktestStats();
  const matchedRegimesCount = Math.max(
    1,
    QUARTERLY_SNAPSHOTS.filter((s) => {
      const histNode = s.nodes.find((n) => n.id === node.id);
      return histNode ? histNode.cyclePhase === node.cyclePhase : s.compass.globalCyclePhase === node.cyclePhase;
    }).length
  );

  if (horizon === 'NOW') {
    const topAsset =
      [...node.assets].sort((a, b) => b.sharePct - a.sharePct)[0]?.assetClass ?? 'cash';
    const probs = {} as Record<AssetClassId, number>;
    const assetFlows = {} as Record<AssetClassId, number>;
    node.assets.forEach((a) => {
      probs[a.assetClass] = a.sharePct;
      assetFlows[a.assetClass] = a.flowScore;
    });
    const baseProb = Math.round(clamp(50 + nodeBalance.balancedFlowScore * 0.42, 14, 88));
    return {
      horizon: 'NOW',
      nodeId: node.id,
      inflowProbabilityPct: baseProb,
      projectedNetFlowScore: nodeBalance.balancedFlowScore,
      projectedTopAsset: topAsset,
      projectedAssetProbabilities: probs,
      projectedAssetFlows: assetFlows,
      confidenceIntervalPct: [Math.max(8, baseProb - 4), Math.min(95, baseProb + 4)],
      backtestWinRatePct: empirical.winRateByHorizon.NOW,
      matchedHistoricalRegimes: matchedRegimesCount,
      rationaleTh: node.summaryTh,
      driversTh: [
        `M2 ในพื้นที่โต +${node.m2YoYGrowthPct}% ต่อปี (เทียบค่าเฉลี่ยโลก +${compass.globalM2YoYPct}%)`,
        `ดอกเบี้ยนโยบาย ${node.policyRatePct}% • พันธบัตร 10Y ${node.tenYearYieldPct}% (Real Yield ${nodeBalance.realYieldPct >= 0 ? '+' : ''}${nodeBalance.realYieldPct}%)`,
      ],
    };
  }

  const months = HORIZON_MONTHS[horizon];
  const {
    balancedFlowScore: projectedNetFlowScore,
    momentumWeight,
    cycleShiftWeight,
    nextPhase,
    realYieldPct,
  } = nodeBalance;
  const currentPhase = node.cyclePhase;
  const inflowProbabilityPct = Math.round(clamp(50 + projectedNetFlowScore * 0.42, 16, 86));

  const rawAssetScores = {} as Record<AssetClassId, number>;
  const projectedAssetFlows = {} as Record<AssetClassId, number>;
  let sumScores = 0;
  const countryMacroDrag = projectedNetFlowScore < -8 ? projectedNetFlowScore * 0.45 : 0;

  ASSET_IDS.forEach((assetId) => {
    const existing = node.assets.find((a) => a.assetClass === assetId);
    const currentShare = existing ? existing.sharePct : 0;
    const currentFlow = existing ? existing.flowScore : 0;

    if (currentShare === 0) {
      rawAssetScores[assetId] = 0;
      projectedAssetFlows[assetId] = 0;
      return;
    }

    let cycleBoost =
      CYCLE_ASSET_BOOST[currentPhase][assetId] * momentumWeight +
      CYCLE_ASSET_BOOST[nextPhase][assetId] * cycleShiftWeight;

    const isRiskAsset = assetId === 'equities' || assetId === 'realestate' || assetId === 'crypto';
    if (countryMacroDrag < 0) {
      cycleBoost += isRiskAsset ? countryMacroDrag : Math.abs(countryMacroDrag) * 0.5;
    }

    const projFlow = Math.round(clamp(currentFlow * momentumWeight + cycleBoost * 1.7, -85, 90));
    projectedAssetFlows[assetId] = projFlow;

    const maxShiftFactor = Math.min(0.42, months * 0.035);
    const shiftedShare = Math.max(
      1,
      currentShare +
        currentShare * (projFlow / 100) * maxShiftFactor +
        Math.max(0, projFlow) * 0.06 * cycleShiftWeight
    );

    rawAssetScores[assetId] = shiftedShare;
    sumScores += shiftedShare;
  });

  const projectedAssetProbabilities = {} as Record<AssetClassId, number>;
  let topInflowAsset: AssetClassId = 'cash';
  let bestAttractiveness = -999;

  ASSET_IDS.forEach((assetId) => {
    const pct = sumScores > 0 ? Math.round((rawAssetScores[assetId] / sumScores) * 100) : 0;
    projectedAssetProbabilities[assetId] = pct;
    const attractiveness = pct * 0.65 + Math.max(-25, projectedAssetFlows[assetId]) * 0.5;
    if (pct > 0 && attractiveness > bestAttractiveness) {
      bestAttractiveness = attractiveness;
      topInflowAsset = assetId;
    }
  });

  const largestShareAsset = [...ASSET_IDS].sort(
    (a, b) => projectedAssetProbabilities[b] - projectedAssetProbabilities[a]
  )[0];
  const diff = 100 - Object.values(projectedAssetProbabilities).reduce((acc, v) => acc + v, 0);
  if (largestShareAsset) {
    projectedAssetProbabilities[largestShareAsset] = Math.max(
      0,
      projectedAssetProbabilities[largestShareAsset] + diff
    );
  }

  const halfSpread = months === 1 ? 5 : months === 3 ? 8 : months === 6 ? 11 : 14;
  const confidenceIntervalPct: [number, number] = [
    clamp(inflowProbabilityPct - halfSpread, 6, 93),
    clamp(inflowProbabilityPct + halfSpread, 10, 96),
  ];

  const backtestWinRatePct = empirical.winRateByHorizon[horizon];
  const matchedHistoricalRegimes = matchedRegimesCount;

  const topAssetLabel = ASSET_META[topInflowAsset].labelTh;
  const rationaleTh =
    inflowProbabilityPct >= 56
      ? `อีก ${horizon} ข้างหน้า ${node.nameTh}ดึงดูดกระแสเงินได้ดีกว่าค่าเฉลี่ยโลก (โอกาสไหลเข้าสุทธิ ${inflowProbabilityPct}%) โดยมี "${topAssetLabel}" เป็นตัวรับเงินหลัก`
      : inflowProbabilityPct >= 46
      ? `อีก ${horizon} ข้างหน้า กระแสเงินใน${node.nameTh}อยู่ในเกณฑ์สมดุล/ประคองตัว (${inflowProbabilityPct}%) เม็ดเงินส่วนใหญ่เน้นหมุนเวียนและพักใน "${topAssetLabel}"`
      : `อีก ${horizon} ข้างหน้า ${node.nameTh}เสียเปรียบด้านการเติบโตหรือผลตอบแทนที่แท้จริง เสี่ยงเกิดกระแสเงินไหลออกสุทธิไปภูมิภาคอื่น (โอกาสไหลเข้าเพียง ${inflowProbabilityPct}%) โดยเงินในพื้นที่จะพักป้องกันความเสี่ยงใน "${topAssetLabel}"`;

  const gdpDriver =
    node.realMacro?.gdpGrowthPct != null
      ? `GDP จริง ${node.realMacro.gdpGrowthPct >= 0 ? '+' : ''}${node.realMacro.gdpGrowthPct}% • `
      : '';

  const driversTh = [
    `${gdpDriver}M2 พื้นที่โต +${node.m2YoYGrowthPct}% vs เฉลี่ยโลก +${compass.globalM2YoYPct}% (สมดุล Zero-Sum ทั่วโลก)`,
    `พันธบัตร 10 ปี ${node.tenYearYieldPct}% หักเงินเฟ้อเหลือ Real Yield ${realYieldPct >= 0 ? '+' : ''}${realYieldPct}%`,
    `เทียบไตรมาสในวัฏจักรเดียวกัน ${matchedHistoricalRegimes}/28 ไตรมาส (ความสอดคล้องโมเดลจำลอง ${backtestWinRatePct}%)`,
  ];

  return {
    horizon,
    nodeId: node.id,
    inflowProbabilityPct,
    projectedNetFlowScore,
    projectedTopAsset: topInflowAsset,
    projectedAssetProbabilities,
    projectedAssetFlows,
    confidenceIntervalPct,
    backtestWinRatePct,
    matchedHistoricalRegimes,
    rationaleTh,
    driversTh,
  };
}

/**
 * คำนวณคำทำนายของทุกประเทศในครั้งเดียว O(N) เพื่อส่งต่อให้ทั้ง Map, Treemap, CycleBoard และ Inspector
 */
export function computeAllNodeForecasts(
  nodes: CountryLiquidityNode[],
  compass: GlobalMacroCompass,
  horizon: ForecastHorizon
): Record<string, ForecastPrediction> {
  const universe = nodes.length > 0 ? nodes : BASE_CURRENT_NODES;
  const balancedMap = computeZeroSumBalancedScores(universe, compass, horizon);
  const out: Record<string, ForecastPrediction> = {};

  universe.forEach((node) => {
    const balance = balancedMap[node.id] ?? {
      balancedFlowScore: node.netFlowScore,
      momentumWeight: 1,
      cycleShiftWeight: 0,
      nextPhase: node.cyclePhase,
      realYieldPct: 1.5,
    };
    out[node.id] = buildForecastFromBalance(node, compass, horizon, balance);
  });

  return out;
}

export function detectLiquidityAnomalies(
  nodes: CountryLiquidityNode[],
  compass: GlobalMacroCompass,
  forecastsByNode?: Record<string, ForecastPrediction>
): LiquidityAnomalyAlert[] {
  const alerts: LiquidityAnomalyAlert[] = [];

  nodes.forEach((node) => {
    const cash = node.assets.find((a) => a.assetClass === 'cash');
    const re = node.assets.find((a) => a.assetClass === 'realestate');
    if (cash && cash.sharePct >= 42 && re && re.flowScore <= -50) {
      alerts.push({
        id: `cash-trap-${node.id}`,
        severity: 'high',
        titleTh: `${node.nameTh}: คนเก็บเงินสดสูงผิดปกติ (${cash.sharePct}%)`,
        detailTh: `เงินฝากพุ่งถึง ${cash.sharePct}% ขณะที่เงินไหลออกจากอสังหาฯ ต่อเนื่อง สะท้อนการชะลอลงทุนในประเทศ`,
        nodeId: node.id,
        assetClass: 'cash',
        timestamp: 'รอบแคชล่าสุด',
        metricBadge: `เงินสด ${cash.sharePct}%`,
      });
    }
  });

  const chNode = nodes.find((n) => n.id === 'ch');
  const chGold = chNode?.assets.find((a) => a.assetClass === 'gold');
  if (chGold && chGold.flowScore >= 70) {
    alerts.push({
      id: 'safe-haven-gold-surge',
      severity: 'medium',
      titleTh: `ทองคำโลก ($${compass.goldPriceUsd.toLocaleString()}): กระแสเงินสะสมต่อเนื่อง`,
      detailTh: `เม็ดเงินไหลเข้าทองคำสำรองและสวิตเซอร์แลนด์แข็งแกร่ง เพื่อกระจายความเสี่ยงค่าเงิน`,
      nodeId: 'ch',
      assetClass: 'gold',
      timestamp: 'อัปเดตอัตโนมัติ',
      metricBadge: 'เงินไหลเข้าแรง',
    });
  }

  const ranked = [...nodes].sort((a, b) => {
    const fa = forecastsByNode?.[a.id]?.projectedNetFlowScore ?? a.netFlowScore;
    const fb = forecastsByNode?.[b.id]?.projectedNetFlowScore ?? b.netFlowScore;
    return fb - fa;
  });

  const topInflow = ranked[0];
  if (topInflow) {
    const prob = forecastsByNode?.[topInflow.id]?.inflowProbabilityPct ?? 65;
    if (prob >= 62) {
      alerts.push({
        id: `strong-inflow-${topInflow.id}`,
        severity: 'info',
        titleTh: `กระแสเงินไหลเข้าเด่นสุด: ${topInflow.nameTh}`,
        detailTh: `ดึงดูดกระแสเงินทุนโดดเด่นที่สุดในรอบนี้ (${prob}%) จากปัจจัยการเติบโตและโมเมนตัมตลาด`,
        nodeId: topInflow.id,
        timestamp: 'อัปเดตอัตโนมัติ',
        metricBadge: `อันดับ 1 (${prob}%)`,
      });
    }
  }

  const topOutflow = ranked[ranked.length - 1];
  if (topOutflow) {
    const prob = forecastsByNode?.[topOutflow.id]?.inflowProbabilityPct ?? 40;
    if (prob <= 38) {
      alerts.push({
        id: `strong-outflow-${topOutflow.id}`,
        severity: 'high',
        titleTh: `ระวังกระแสเงินไหลออก: ${topOutflow.nameTh}`,
        detailTh: `เผชิญแรงกดดันเงินทุนไหลออกสูงสุดเทียบภูมิภาคอื่น (โอกาสไหลเข้าเพียง ${prob}%)`,
        nodeId: topOutflow.id,
        timestamp: 'อัปเดตอัตโนมัติ',
        metricBadge: `ไหลออก (${prob}%)`,
      });
    }
  }

  return alerts;
}
