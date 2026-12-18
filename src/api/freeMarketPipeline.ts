import {
  AssetClassId,
  CountryLiquidityNode,
  DataPipelineStatus,
  ForwardTestSummary,
  GlobalMacroCompass,
  OceanCurrentArc,
  SubSectorItem,
} from '../types/liquidity';
import {
  BASE_CURRENT_NODES,
  BASE_OCEAN_CURRENTS,
  DEFAULT_LIVE_COMPASS,
} from '../data/historicalSnapshots';
import { clamp } from '../utils/formatters';

export const PIPELINE_SCHEMA_VERSION = 3;

interface CachedLiveBundle {
  schemaVersion: number;
  timestampIso: string;
  snapshotGeneratedAt?: string;
  compass: GlobalMacroCompass;
  nodes: CountryLiquidityNode[];
  currents: OceanCurrentArc[];
  pipelineStatus: DataPipelineStatus;
}

interface CachedCountryRealData {
  wbCode: string;
  currencyCode?: string;
  gdpGrowthPct: number | null;
  gdpYear: string | null;
  inflationPct: number | null;
  inflationYear: string | null;
  tenYearYieldPct?: number;
  fxChange30dPct?: number;
  indexName: string;
  indexSymbol: string;
  indexPrice: number | null;
  indexChange1dPct: number | null;
  indexChange3mPct: number | null;
  autoCyclePhase: CountryLiquidityNode['cyclePhase'];
  realM2TrillionUsd?: number;
  realM2YoYPct?: number;
}

interface SnapshotFileSchema {
  schemaVersion?: number;
  generatedAt?: string;
  fredSourceMode?: string;
  globalM2TrillionUsd: number;
  globalM2YoYPct: number;
  globalDigitalM2TrillionUsd?: number;
  centralBankBalanceSheetTrend?: GlobalMacroCompass['centralBankBalanceSheetTrend'];
  us10yYield: number;
  dxyBaseline: number;
  dxyChange1mPct?: number;
  usdThbBaseline?: number;
  goldBaselineUsd: number;
  goldChange24hPct?: number;
  btcBaselineUsd: number;
  btcChange24hPct?: number;
  snapshotFxRates?: Record<string, number>;
  fxRates30dAgo?: Record<string, number>;
  countries?: Record<string, CachedCountryRealData>;
  subSectors?: {
    globalAssets?: Partial<Record<AssetClassId, SubSectorItem[]>>;
    thaiRealEstate?: SubSectorItem[];
    countryEquities?: Record<string, SubSectorItem[]>;
  };
  forwardTestSummary?: ForwardTestSummary;
}

const LOCAL_CACHE_KEY = 'oceaness_liquidity_cache';
const CACHE_TTL_MS = 15 * 60 * 1000;

const BASELINE_FX_VS_USD: Record<string, number> = {
  EUR: 0.94,
  JPY: 152.4,
  CNY: 7.24,
  GBP: 0.79,
  CHF: 0.88,
  INR: 84.4,
  SGD: 1.34,
  THB: 34.15,
  BRL: 5.85,
  KRW: 1405.0,
  AUD: 1.54,
  CAD: 1.4,
  ZAR: 18.1,
};

async function fetchWithTimeout(
  url: string,
  timeoutMs = 4500,
  init?: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFreeFxRates(): Promise<{
  rates: Record<string, number>;
  sourceName: string;
  status: 'online' | 'fallback';
  latencyMs: number;
}> {
  const t0 = performance.now();
  try {
    const res = await fetchWithTimeout('https://api.frankfurter.dev/v1/latest?base=USD');
    if (res.ok) {
      const data = await res.json();
      return {
        rates: data.rates || {},
        sourceName: 'ECB / Frankfurter FX',
        status: 'online',
        latencyMs: Math.round(performance.now() - t0),
      };
    }
  } catch {
    // Fallback below
  }

  const t1 = performance.now();
  try {
    const res = await fetchWithTimeout('https://open.er-api.com/v6/latest/USD');
    if (res.ok) {
      const data = await res.json();
      return {
        rates: data.rates || {},
        sourceName: 'Open ER-API (Fallback)',
        status: 'fallback',
        latencyMs: Math.round(performance.now() - t1),
      };
    }
  } catch {
    // Fallback to static baseline
  }

  return {
    rates: { ...BASELINE_FX_VS_USD },
    sourceName: 'ECB Static Cache',
    status: 'fallback',
    latencyMs: 0,
  };
}

/**
 * ดึงราคาสดของ Bitcoin และ % การเคลื่อนไหวรายวัน โดยราคาทองคำยึดฐานจาก GC=F (Spot/Futures จริงจาก Snapshot)
 * และปรับตาม % การเคลื่อนไหวระหว่างวันเท่านั้น เพื่อไม่ให้ราคาคลาดเคลื่อนเป็นเหรียญ PAXG
 */
async function fetchFreeCryptoAndGoldDelta(
  goldSpotBaselineUsd: number,
  goldSnapshotChange24h: number,
  fallbackBtcUsd: number,
  btcSnapshotChange24h: number
): Promise<{
  btcPrice: number;
  btcChange24h: number;
  goldPrice: number;
  goldChange24h: number;
  sourceName: string;
  status: 'online' | 'fallback';
  latencyMs: number;
}> {
  const t0 = performance.now();
  try {
    const res = await fetchWithTimeout(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,pax-gold&vs_currencies=usd&include_24hr_change=true'
    );
    if (res.ok) {
      const data = await res.json();
      const liveGoldChange = Number(
        (data?.['pax-gold']?.usd_24h_change ?? goldSnapshotChange24h).toFixed(2)
      );
      const driftRatio = (liveGoldChange - goldSnapshotChange24h) / 100;
      const adjustedGoldSpot = Math.round(goldSpotBaselineUsd * (1 + clamp(driftRatio, -0.03, 0.03)));

      return {
        btcPrice: Math.round(data?.bitcoin?.usd ?? fallbackBtcUsd),
        btcChange24h: Number((data?.bitcoin?.usd_24h_change ?? btcSnapshotChange24h).toFixed(2)),
        goldPrice: adjustedGoldSpot,
        goldChange24h: liveGoldChange,
        sourceName: 'Yahoo GC=F + CoinGecko Live Stream',
        status: 'online',
        latencyMs: Math.round(performance.now() - t0),
      };
    }
  } catch {
    // Fallback to Binance
  }

  const t1 = performance.now();
  try {
    const url =
      'https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22PAXGUSDT%22%5D';
    const res = await fetchWithTimeout(url);
    if (res.ok) {
      const arr = (await res.json()) as Array<{
        symbol: string;
        lastPrice: string;
        priceChangePercent: string;
      }>;
      const btc = arr.find((x) => x.symbol === 'BTCUSDT');
      const paxg = arr.find((x) => x.symbol === 'PAXGUSDT');
      if (btc) {
        const liveGoldChange = paxg
          ? Number(parseFloat(paxg.priceChangePercent).toFixed(2))
          : goldSnapshotChange24h;
        const driftRatio = (liveGoldChange - goldSnapshotChange24h) / 100;
        const adjustedGoldSpot = Math.round(
          goldSpotBaselineUsd * (1 + clamp(driftRatio, -0.03, 0.03))
        );
        return {
          btcPrice: Math.round(parseFloat(btc.lastPrice)),
          btcChange24h: Number(parseFloat(btc.priceChangePercent).toFixed(2)),
          goldPrice: adjustedGoldSpot,
          goldChange24h: liveGoldChange,
          sourceName: 'Yahoo GC=F + Binance Public Stream',
          status: 'online',
          latencyMs: Math.round(performance.now() - t1),
        };
      }
    }
  } catch {
    // Use snapshot baseline
  }

  return {
    btcPrice: fallbackBtcUsd,
    btcChange24h: btcSnapshotChange24h,
    goldPrice: goldSpotBaselineUsd,
    goldChange24h: goldSnapshotChange24h,
    sourceName: 'Cached Liquidity Snapshot (GC=F / BTC-USD)',
    status: 'fallback',
    latencyMs: 0,
  };
}

/**
 * คำนวณ % การแข็งค่า (+) / อ่อนค่า (-) จริงในรอบ 30 วัน จากเรตปัจจุบันเทียบเรต 30 วันก่อนของ ECB
 */
function computeReal30dFxChange(
  currency: string,
  liveRates: Record<string, number>,
  rates30dAgo?: Record<string, number>
): number | null {
  const curr = liveRates[currency];
  const prev30 = rates30dAgo?.[currency];
  if (!curr || !prev30 || prev30 <= 0) return null;
  return Number(clamp(((prev30 - curr) / prev30) * 100, -12, 12).toFixed(2));
}

/**
 * ปรับสมดุล M2 ($T) และสัดส่วน globalM2SharePct (%) ของทุกโหนดให้ตรงกันทางคณิตศาสตร์ 100%
 */
export function reconcileNodeM2Shares(nodes: CountryLiquidityNode[]): {
  nodes: CountryLiquidityNode[];
  totalM2TrillionUsd: number;
  weightedYoYPct: number;
} {
  const rawTotal = nodes.reduce((acc, n) => acc + Math.max(0.05, n.m2AmountTrillionUsd), 0);
  const totalM2TrillionUsd = Number(rawTotal.toFixed(1));

  const weightedYoYSum = nodes.reduce(
    (acc, n) => acc + Math.max(0.05, n.m2AmountTrillionUsd) * n.m2YoYGrowthPct,
    0
  );
  const weightedYoYPct = Number((weightedYoYSum / Math.max(1, rawTotal)).toFixed(1));

  const reconciled = nodes.map((n) => ({
    ...n,
    globalM2SharePct: Number(((n.m2AmountTrillionUsd / Math.max(1, rawTotal)) * 100).toFixed(1)),
  }));

  // ปรับเศษทศนิยมจากการปัด (0.1%) ที่โหนดใหญ่สุดเพื่อให้ผลรวมเท่ากับ 100.0% พอดี
  const shareSum = Number(reconciled.reduce((acc, n) => acc + n.globalM2SharePct, 0).toFixed(1));
  const diff = Number((100.0 - shareSum).toFixed(1));
  if (Math.abs(diff) > 0 && reconciled.length > 0) {
    let largestIdx = 0;
    for (let i = 1; i < reconciled.length; i++) {
      if (reconciled[i].m2AmountTrillionUsd > reconciled[largestIdx].m2AmountTrillionUsd) {
        largestIdx = i;
      }
    }
    reconciled[largestIdx] = {
      ...reconciled[largestIdx],
      globalM2SharePct: Number((reconciled[largestIdx].globalM2SharePct + diff).toFixed(1)),
    };
  }

  return { nodes: reconciled, totalM2TrillionUsd, weightedYoYPct };
}

export async function loadHybridLiquidityData(forceRefresh = false): Promise<CachedLiveBundle> {
  let macroBaseline: SnapshotFileSchema = {
    globalM2TrillionUsd: DEFAULT_LIVE_COMPASS.globalM2TrillionUsd,
    globalM2YoYPct: DEFAULT_LIVE_COMPASS.globalM2YoYPct,
    us10yYield: DEFAULT_LIVE_COMPASS.us10yYield,
    dxyBaseline: DEFAULT_LIVE_COMPASS.dxyIndex,
    usdThbBaseline: DEFAULT_LIVE_COMPASS.usdThbRate,
    goldBaselineUsd: DEFAULT_LIVE_COMPASS.goldPriceUsd,
    btcBaselineUsd: DEFAULT_LIVE_COMPASS.btcPriceUsd,
  };
  let macroCachedOk = false;

  try {
    const res = await fetchWithTimeout('/cache/liquidity-snapshot.json', 2500, {
      cache: 'no-cache',
    });
    if (res.ok) {
      const json = (await res.json()) as Partial<SnapshotFileSchema>;
      macroBaseline = { ...macroBaseline, ...json };
      macroCachedOk = true;
    }
  } catch {
    // fallback defaults
  }

  // ตรวจสอบทั้ง Schema Version, จำนวนโหนด (15 โหนด) และ Timestamp ของไฟล์ Snapshot ก่อนใช้ localStorage Cache
  if (!forceRefresh) {
    try {
      const raw = localStorage.getItem(LOCAL_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CachedLiveBundle;
        const age = Date.now() - new Date(parsed.timestampIso).getTime();
        const validSchema =
          parsed.schemaVersion === PIPELINE_SCHEMA_VERSION &&
          Array.isArray(parsed.nodes) &&
          parsed.nodes.length === BASE_CURRENT_NODES.length;
        const sameSnapshotVersion =
          !macroBaseline.generatedAt ||
          parsed.snapshotGeneratedAt === macroBaseline.generatedAt;
        if (validSchema && age < CACHE_TTL_MS && sameSnapshotVersion) {
          return parsed;
        }
      }
    } catch {
      // Ignore corrupt cache
    }
  }

  const [fxResult, marketResult] = await Promise.all([
    fetchFreeFxRates(),
    fetchFreeCryptoAndGoldDelta(
      macroBaseline.goldBaselineUsd,
      macroBaseline.goldChange24hPct ?? 0.35,
      macroBaseline.btcBaselineUsd,
      macroBaseline.btcChange24hPct ?? 0
    ),
  ]);

  const usdThbRate = Number(
    (fxResult.rates.THB || macroBaseline.usdThbBaseline || BASELINE_FX_VS_USD.THB).toFixed(2)
  );

  // ใช้ DXY จริงจาก Snapshot (DX-Y.NYB) และปรับเฉพาะส่วนต่างระหว่างเรต EUR/JPY สดกับเรตตอนสร้าง Snapshot (ไม่บวกซ้ำสองรอบ!)
  const snapEur = macroBaseline.snapshotFxRates?.EUR ?? fxResult.rates.EUR ?? BASELINE_FX_VS_USD.EUR;
  const liveEur = fxResult.rates.EUR ?? snapEur;
  const snapJpy = macroBaseline.snapshotFxRates?.JPY ?? fxResult.rates.JPY ?? BASELINE_FX_VS_USD.JPY;
  const liveJpy = fxResult.rates.JPY ?? snapJpy;

  const eurIntraDriftPct = snapEur > 0 ? (liveEur - snapEur) / snapEur : 0;
  const jpyIntraDriftPct = snapJpy > 0 ? (liveJpy - snapJpy) / snapJpy : 0;
  const dxyIndex = Number(
    clamp(
      macroBaseline.dxyBaseline * (1 + eurIntraDriftPct * 0.576 + jpyIntraDriftPct * 0.136),
      88,
      118
    ).toFixed(2)
  );

  const riskDelta =
    marketResult.btcChange24h * 2.0 -
    marketResult.goldChange24h * 1.6 -
    (dxyIndex - 103.5) * 1.1;
  const riskSentimentScore = Math.round(clamp(60 + riskDelta, 15, 92));

  const fallbackM2Scale = macroBaseline.globalM2TrillionUsd / 110.4;

  const rawUpdatedNodes: CountryLiquidityNode[] = BASE_CURRENT_NODES.map((node) => {
    const realCountry = macroBaseline.countries?.[node.id];
    const effective10yYield =
      realCountry?.tenYearYieldPct ??
      (node.id === 'us' ? macroBaseline.us10yYield : node.tenYearYieldPct);

    // คำนวณ % การเปลี่ยนแปลงค่าเงินจริงในรอบ 30 วัน (สำหรับ au-ca ถ่วงน้ำหนักตะกร้า 52% AUD + 48% CAD)
    let liveFxChangePct = realCountry?.fxChange30dPct ?? node.fxChangePct;
    if (node.id === 'us') {
      liveFxChangePct = Number((macroBaseline.dxyChange1mPct ?? node.fxChangePct).toFixed(2));
    } else if (node.id === 'au-ca') {
      const aud30 = computeReal30dFxChange('AUD', fxResult.rates, macroBaseline.fxRates30dAgo);
      const cad30 = computeReal30dFxChange('CAD', fxResult.rates, macroBaseline.fxRates30dAgo);
      if (aud30 != null && cad30 != null) {
        liveFxChangePct = Number((aud30 * 0.52 + cad30 * 0.48).toFixed(2));
      } else if (aud30 != null) {
        liveFxChangePct = aud30;
      }
    } else if (node.id !== 'global-digital') {
      const fx30 = computeReal30dFxChange(
        node.currencyCode,
        fxResult.rates,
        macroBaseline.fxRates30dAgo
      );
      if (fx30 != null) liveFxChangePct = fx30;
    }

    const chf30d =
      computeReal30dFxChange('CHF', fxResult.rates, macroBaseline.fxRates30dAgo) ?? 0.35;

    const cashSubSectors: SubSectorItem[] = [
      {
        id: `${node.id}-local-deposit`,
        nameTh: `เงินฝาก & ตลาดเงินสกุล ${node.currencyCode} (ดอกเบี้ย ~${node.policyRatePct}%)`,
        symbol: `${node.currencyCode}-MMF`,
        change1mPct: Number((node.policyRatePct / 12 + liveFxChangePct * 0.35).toFixed(2)),
        change3mPct: Number((node.policyRatePct / 4 + liveFxChangePct * 0.6).toFixed(2)),
        relativeVolume: 1.0,
        flowScore: Math.round(
          clamp(node.assets.find((x) => x.assetClass === 'cash')?.flowScore ?? 20, -80, 85)
        ),
      },
      {
        id: 'usd-mmf',
        nameTh: 'กองทุนตลาดเงินดอลลาร์สหรัฐฯ (USD T-Bills ~4.25%)',
        symbol: 'SHV',
        change1mPct: 0.35,
        change3mPct: 1.06,
        relativeVolume: 1.05,
        flowScore: Math.round(clamp(22 + (dxyIndex - 103.0) * 3.2, -60, 80)),
      },
      {
        id: 'chf-jpy-safe',
        nameTh: 'เงินสดสกุลปลอดภัย (Swiss Franc / Yen)',
        symbol: 'CHF/JPY',
        change1mPct: chf30d,
        change3mPct: Number((chf30d * 1.8).toFixed(2)),
        relativeVolume: 1.0,
        flowScore: Math.round(clamp(15 - (riskSentimentScore - 55) * 0.6, -50, 75)),
      },
      {
        id: 'usd-stablecoin',
        nameTh: 'ดอลลาร์ดิจิทัลสภาพคล่องสูง (USD Stablecoins)',
        symbol: 'USDT/USDC',
        change1mPct: 0.3,
        change3mPct: 0.9,
        relativeVolume: 1.15,
        flowScore: Math.round(clamp(18 + marketResult.btcChange24h * 3, -50, 80)),
      },
    ].sort((a, b) => b.flowScore - a.flowScore);

    const resolveSubSectors = (assetClass: AssetClassId): SubSectorItem[] | undefined => {
      if (assetClass === 'cash') return cashSubSectors;
      if (assetClass === 'equities') {
        return macroBaseline.subSectors?.countryEquities?.[node.id];
      }
      if (assetClass === 'realestate' && node.id === 'th') {
        return (
          macroBaseline.subSectors?.thaiRealEstate ??
          macroBaseline.subSectors?.globalAssets?.realestate
        );
      }
      return macroBaseline.subSectors?.globalAssets?.[assetClass];
    };

    const assets = node.assets.map((a) => {
      const subSectors = a.sharePct > 0 ? resolveSubSectors(a.assetClass) : undefined;
      if (a.assetClass === 'crypto' && a.sharePct > 0) {
        return {
          ...a,
          change24hPct: Number(marketResult.btcChange24h.toFixed(2)),
          flowScore: Math.round(clamp(a.flowScore + marketResult.btcChange24h * 4, -95, 98)),
          subSectors,
        };
      }
      if (a.assetClass === 'gold' && a.sharePct > 0) {
        return {
          ...a,
          change24hPct: Number(marketResult.goldChange24h.toFixed(2)),
          flowScore: Math.round(clamp(a.flowScore + marketResult.goldChange24h * 6, -95, 98)),
          subSectors,
        };
      }
      if (
        a.assetClass === 'equities' &&
        a.sharePct > 0 &&
        realCountry?.indexChange3mPct != null
      ) {
        const eq3m = realCountry.indexChange3mPct;
        const eq1d = realCountry.indexChange1dPct ?? a.change24hPct;
        return {
          ...a,
          change24hPct: eq1d,
          flowScore: Math.round(clamp(a.flowScore * 0.35 + eq3m * 3.8, -92, 95)),
          subSectors,
        };
      }
      return { ...a, subSectors };
    });

    let flowAdj = clamp(liveFxChangePct * 2.2, -14, 14);
    if (node.id === 'ch') flowAdj += marketResult.goldChange24h * 5;
    if (node.id === 'th') flowAdj += marketResult.goldChange24h * 2.5;
    if (node.id === 'au-ca' || node.id === 'za') flowAdj += marketResult.goldChange24h * 2.4;
    if (node.id === 'global-digital') {
      flowAdj += marketResult.btcChange24h * 4 + marketResult.goldChange24h * 2;
    }

    if (realCountry?.indexChange3mPct != null) {
      flowAdj += clamp(realCountry.indexChange3mPct * 1.5, -24, 24);
    }
    if (realCountry?.gdpGrowthPct != null) {
      flowAdj += clamp((realCountry.gdpGrowthPct - 2.3) * 3.8, -14, 18);
    }

    const nodeM2Usd =
      node.id === 'global-digital'
        ? macroBaseline.globalDigitalM2TrillionUsd ??
          Number((node.m2AmountTrillionUsd * fallbackM2Scale).toFixed(2))
        : realCountry?.realM2TrillionUsd ??
          Number((node.m2AmountTrillionUsd * fallbackM2Scale).toFixed(2));

    return {
      ...node,
      m2AmountTrillionUsd: nodeM2Usd,
      m2YoYGrowthPct: realCountry?.realM2YoYPct ?? node.m2YoYGrowthPct,
      fxChangePct: liveFxChangePct,
      tenYearYieldPct: effective10yYield,
      cyclePhase: realCountry?.autoCyclePhase ?? node.cyclePhase,
      netFlowScore: Math.round(clamp(node.netFlowScore + flowAdj, -95, 95)),
      assets,
      realMacro: realCountry
        ? {
            gdpGrowthPct: realCountry.gdpGrowthPct,
            gdpYear: realCountry.gdpYear,
            inflationPct: realCountry.inflationPct,
            inflationYear: realCountry.inflationYear,
            indexName: realCountry.indexName,
            indexSymbol: realCountry.indexSymbol,
            indexPrice: realCountry.indexPrice,
            indexChange1dPct: realCountry.indexChange1dPct,
            indexChange3mPct: realCountry.indexChange3mPct,
          }
        : undefined,
    };
  });

  // ปรับสมดุลให้สัดส่วน globalM2SharePct (%) ทุกโหนดตรงกับ m2AmountTrillionUsd ($T) และรวมกันเท่ากับ M2 โลกพอดี 100.0%
  const {
    nodes: updatedNodes,
    totalM2TrillionUsd,
    weightedYoYPct,
  } = reconcileNodeM2Shares(rawUpdatedNodes);

  const phaseWeights: Record<CountryLiquidityNode['cyclePhase'], number> = {
    recovery: 0,
    expansion: 0,
    slowdown: 0,
    contraction: 0,
  };
  updatedNodes.forEach((n) => {
    phaseWeights[n.cyclePhase] += n.globalM2SharePct;
  });
  const computedGlobalCycle = (
    Object.keys(phaseWeights) as CountryLiquidityNode['cyclePhase'][]
  ).sort((a, b) => phaseWeights[b] - phaseWeights[a])[0];

  const compass: GlobalMacroCompass = {
    ...DEFAULT_LIVE_COMPASS,
    globalM2TrillionUsd: totalM2TrillionUsd,
    globalM2YoYPct: weightedYoYPct,
    centralBankBalanceSheetTrend:
      macroBaseline.centralBankBalanceSheetTrend ??
      DEFAULT_LIVE_COMPASS.centralBankBalanceSheetTrend,
    globalCyclePhase: computedGlobalCycle,
    us10yYield: macroBaseline.us10yYield,
    dxyIndex,
    goldPriceUsd: marketResult.goldPrice,
    btcPriceUsd: marketResult.btcPrice,
    usdThbRate,
    riskSentimentScore,
    fredSourceMode: macroBaseline.fredSourceMode,
    forwardTestSummary: macroBaseline.forwardTestSummary,
  };

  const nowIso = new Date().toISOString();
  const anyLive = fxResult.status === 'online' || marketResult.status === 'online';

  const bundle: CachedLiveBundle = {
    schemaVersion: PIPELINE_SCHEMA_VERSION,
    timestampIso: nowIso,
    snapshotGeneratedAt: macroBaseline.generatedAt,
    compass,
    nodes: updatedNodes,
    currents: BASE_OCEAN_CURRENTS,
    pipelineStatus: {
      lastUpdatedIso: nowIso,
      sourceMode: anyLive ? 'live-hybrid' : 'cached-fallback',
      sources: [
        {
          name: fxResult.sourceName,
          status: fxResult.status,
          latencyMs: fxResult.latencyMs,
          freshnessLabel: 'ECB FX & 30d Change',
        },
        {
          name: marketResult.sourceName,
          status: marketResult.status,
          latencyMs: marketResult.latencyMs,
          freshnessLabel: 'Gold (GC=F) & BTC Live',
        },
        {
          name: 'FRED + IMF WEO + World Bank Cache',
          status: macroCachedOk ? 'cached' : 'fallback',
          freshnessLabel: '14/14 Macro & 10Y Yields',
        },
      ],
    },
  };

  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota errors
  }

  return bundle;
}
