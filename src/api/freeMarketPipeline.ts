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

interface CachedLiveBundle {
  timestampIso: string;
  snapshotGeneratedAt?: string;
  compass: GlobalMacroCompass;
  nodes: CountryLiquidityNode[];
  currents: OceanCurrentArc[];
  pipelineStatus: DataPipelineStatus;
}

interface CachedCountryRealData {
  wbCode: string;
  gdpGrowthPct: number | null;
  gdpYear: string | null;
  inflationPct: number | null;
  inflationYear: string | null;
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
  generatedAt?: string;
  fredSourceMode?: string;
  globalM2TrillionUsd: number;
  globalM2YoYPct: number;
  centralBankBalanceSheetTrend?: GlobalMacroCompass['centralBankBalanceSheetTrend'];
  us10yYield: number;
  dxyBaseline: number;
  usdThbBaseline?: number;
  goldBaselineUsd: number;
  btcBaselineUsd: number;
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

// เรตอ้างอิงพื้นฐานเพื่อวัดการแข็งค่า/อ่อนค่าของแต่ละสกุลเงินเทียบ USD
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

async function fetchFreeCryptoAndGold(
  fallbackGoldUsd: number,
  fallbackBtcUsd: number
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
        return {
          btcPrice: Math.round(parseFloat(btc.lastPrice)),
          btcChange24h: parseFloat(btc.priceChangePercent),
          goldPrice: paxg ? Math.round(parseFloat(paxg.lastPrice)) : fallbackGoldUsd,
          goldChange24h: paxg ? parseFloat(paxg.priceChangePercent) : 0.45,
          sourceName: 'Binance Public Liquidity Stream',
          status: 'online',
          latencyMs: Math.round(performance.now() - t0),
        };
      }
    }
  } catch {
    // Fallback to CoinGecko
  }

  const t1 = performance.now();
  try {
    const res = await fetchWithTimeout(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,pax-gold&vs_currencies=usd&include_24hr_change=true'
    );
    if (res.ok) {
      const data = await res.json();
      return {
        btcPrice: Math.round(data?.bitcoin?.usd ?? fallbackBtcUsd),
        btcChange24h: Number((data?.bitcoin?.usd_24h_change ?? 0).toFixed(2)),
        goldPrice: Math.round(data?.['pax-gold']?.usd ?? fallbackGoldUsd),
        goldChange24h: Number((data?.['pax-gold']?.usd_24h_change ?? 0.4).toFixed(2)),
        sourceName: 'CoinGecko Public API (Fallback)',
        status: 'fallback',
        latencyMs: Math.round(performance.now() - t1),
      };
    }
  } catch {
    // Use snapshot baseline
  }

  return {
    btcPrice: fallbackBtcUsd,
    btcChange24h: 0,
    goldPrice: fallbackGoldUsd,
    goldChange24h: 0.35,
    sourceName: 'Cached Liquidity Snapshot',
    status: 'fallback',
    latencyMs: 0,
  };
}

export async function loadHybridLiquidityData(forceRefresh = false): Promise<CachedLiveBundle> {
  // โหลดไฟล์ Snapshot JSON เสมอด้วย no-cache เพื่อตรวจว่าสคริปต์อัปเดตไฟล์ใหม่หรือไม่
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

  // ใช้ localStorage Cache หากอายุไม่เกิน 15 นาที และไฟล์ liquidity-snapshot.json ยังเป็นเวอร์ชันเดียวกัน
  if (!forceRefresh) {
    try {
      const raw = localStorage.getItem(LOCAL_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CachedLiveBundle;
        const age = Date.now() - new Date(parsed.timestampIso).getTime();
        const sameSnapshotVersion =
          !macroBaseline.generatedAt ||
          parsed.snapshotGeneratedAt === macroBaseline.generatedAt;
        if (age < CACHE_TTL_MS && sameSnapshotVersion) {
          return parsed;
        }
      }
    } catch {
      // Ignore corrupt cache
    }
  }

  const [fxResult, marketResult] = await Promise.all([
    fetchFreeFxRates(),
    fetchFreeCryptoAndGold(macroBaseline.goldBaselineUsd, macroBaseline.btcBaselineUsd),
  ]);

  const eurRate = fxResult.rates.EUR || BASELINE_FX_VS_USD.EUR;
  const jpyRate = fxResult.rates.JPY || BASELINE_FX_VS_USD.JPY;
  const usdThbRate = Number(
    (fxResult.rates.THB || macroBaseline.usdThbBaseline || BASELINE_FX_VS_USD.THB).toFixed(2)
  );
  const dxyProxy = Number(
    clamp(
      macroBaseline.dxyBaseline + (eurRate - 0.94) * 35 + (jpyRate - 152) * 0.08,
      92,
      114
    ).toFixed(2)
  );

  const riskDelta =
    marketResult.btcChange24h * 2.2 -
    marketResult.goldChange24h * 1.8 -
    (dxyProxy - 102) * 1.4;
  const riskSentimentScore = Math.round(clamp(62 + riskDelta, 15, 92));

  const updatedNodes: CountryLiquidityNode[] = BASE_CURRENT_NODES.map((node) => {
    const realCountry = macroBaseline.countries?.[node.id];

    // คำนวณการแข็งค่า (+) / อ่อนค่า (-) ของสกุลเงินประเทศนั้นเทียบ USD จากเรตสดของ ECB
    let liveFxChangePct = node.fxChangePct;
    const baseFx = BASELINE_FX_VS_USD[node.currencyCode];
    const currentFx = fxResult.rates[node.currencyCode];
    if (baseFx && currentFx) {
      // หากตัวเลขเรตต่อ 1 USD ลดลง แปลว่าสกุลเงินนั้นแข็งค่าขึ้น (+)
      liveFxChangePct = Number(clamp(((baseFx - currentFx) / baseFx) * 18, -2.5, 2.5).toFixed(2));
    } else if (node.currencyCode === 'USD' && node.id === 'us') {
      liveFxChangePct = Number(clamp((dxyProxy - 101.5) * 0.35, -2.0, 2.0).toFixed(2));
    }

    // สร้างรายการกลุ่มย่อยของหมวดเงินสด/ตลาดเงิน (Cash Sub-Sectors) จากดอกเบี้ยนโยบายและค่าเงินสด
    const cashSubSectors: SubSectorItem[] = [
      {
        id: `${node.id}-local-deposit`,
        nameTh: `เงินฝาก & ตลาดเงินสกุล ${node.currencyCode} (ดอกเบี้ย ~${node.policyRatePct}%)`,
        symbol: `${node.currencyCode}-MMF`,
        change1mPct: Number((node.policyRatePct / 12 + liveFxChangePct * 0.4).toFixed(2)),
        change3mPct: Number((node.policyRatePct / 4 + liveFxChangePct * 0.8).toFixed(2)),
        relativeVolume: 1.0,
        flowScore: Math.round(clamp(node.assets.find((x) => x.assetClass === 'cash')?.flowScore ?? 20, -80, 85)),
      },
      {
        id: 'usd-mmf',
        nameTh: 'กองทุนตลาดเงินดอลลาร์สหรัฐฯ (USD T-Bills ~4.25%)',
        symbol: 'SHV',
        change1mPct: 0.35,
        change3mPct: 1.06,
        relativeVolume: 1.05,
        flowScore: Math.round(clamp(22 + (dxyProxy - 101.5) * 4, -60, 80)),
      },
      {
        id: 'chf-jpy-safe',
        nameTh: 'เงินสดสกุลปลอดภัย (Swiss Franc / Yen)',
        symbol: 'CHF/JPY',
        change1mPct: Number((((BASELINE_FX_VS_USD.CHF - (fxResult.rates.CHF || 0.88)) / 0.88) * 100).toFixed(2)),
        change3mPct: 0.8,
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
          flowScore: Math.round(clamp(a.flowScore * 0.35 + eq3m * 4.2, -92, 95)),
          subSectors,
        };
      }
      return { ...a, subSectors };
    });

    let flowAdj = liveFxChangePct * 4;
    if (node.id === 'ch') flowAdj += marketResult.goldChange24h * 5;
    if (node.id === 'th') flowAdj += marketResult.goldChange24h * 2.5;
    if (node.id === 'au-ca' || node.id === 'za') flowAdj += marketResult.goldChange24h * 2.4;
    if (node.id === 'global-digital') {
      flowAdj += marketResult.btcChange24h * 4 + marketResult.goldChange24h * 2;
    }

    if (realCountry?.indexChange3mPct != null) {
      flowAdj += clamp(realCountry.indexChange3mPct * 1.6, -24, 24);
    }
    if (realCountry?.gdpGrowthPct != null) {
      flowAdj += clamp((realCountry.gdpGrowthPct - 2.3) * 4.0, -14, 18);
    }

    const m2Scale = macroBaseline.globalM2TrillionUsd / 110.4;
    return {
      ...node,
      m2AmountTrillionUsd:
        realCountry?.realM2TrillionUsd ??
        Number((node.m2AmountTrillionUsd * m2Scale).toFixed(2)),
      m2YoYGrowthPct: realCountry?.realM2YoYPct ?? node.m2YoYGrowthPct,
      fxChangePct: liveFxChangePct,
      tenYearYieldPct: node.id === 'us' ? macroBaseline.us10yYield : node.tenYearYieldPct,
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
    globalM2TrillionUsd: macroBaseline.globalM2TrillionUsd,
    globalM2YoYPct: macroBaseline.globalM2YoYPct,
    centralBankBalanceSheetTrend:
      macroBaseline.centralBankBalanceSheetTrend ??
      DEFAULT_LIVE_COMPASS.centralBankBalanceSheetTrend,
    globalCyclePhase: computedGlobalCycle,
    us10yYield: macroBaseline.us10yYield,
    dxyIndex: dxyProxy,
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
          freshnessLabel: 'FX ราย 15 นาที',
        },
        {
          name: marketResult.sourceName,
          status: marketResult.status,
          latencyMs: marketResult.latencyMs,
          freshnessLabel: 'Gold & Crypto Live',
        },
        {
          name: 'World Bank + Global Equity Cache',
          status: macroCachedOk ? 'cached' : 'fallback',
          freshnessLabel: 'GDP/CPI & 14 Indices',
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
