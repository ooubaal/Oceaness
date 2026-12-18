/**
 * สคริปต์ดึงข้อมูลสาธารณะฟรี 100% สำหรับรันในเครื่องหรือ GitHub Actions Cron (ทุก 3 ชั่วโมง)
 * 1. FRED (Federal Reserve Economic Data):
 *    - ดึง US M2 (M2SL), งบดุล Fed (WALCL), US 10Y (DGS10) และผลตอบแทนพันธบัตร 10 ปีของประเทศหลัก (OECD IRLTLT01*M156N)
 * 2. IMF DataMapper API + World Bank Open Data API v2:
 *    - ผสาน 2 แหล่งข้อมูลมหภาคระดับสากลเพื่อให้ได้ GDP Growth (%) และเงินเฟ้อ CPI (%) ครบทั้ง 14/14 ตลาด (รวมยูโรโซนและไต้หวัน)
 * 3. Yahoo Finance Public Chart API + CoinGecko + ECB Frankfurter (ปัจจุบัน & ย้อนหลัง 30 วัน):
 *    - ดึงดัชนีดอลลาร์ DXY จริง (DX-Y.NYB), ทองคำตลาดโลกจริง (GC=F), Bitcoin (BTC-USD) — ไม่ติดบล็อก IP สหรัฐฯ บน GitHub Actions
 *    - โหนดผสม (เกาหลีใต้+ไต้หวัน และ ออสเตรเลีย+แคนาดา) คำนวณถ่วงน้ำหนักทั้ง 2 ตลาดจริงตามสัดส่วน M2
 *    - คำนวณ M2 ($T) รายโหนดจากสกุลเงินท้องถิ่นแปลงด้วยเรต ECB สด เพื่อให้ผลรวมทุกโหนดตรงกับ M2 โลก 100%
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { updateForwardTestLedger } from './forward-test-ledger.mjs';
import {
  COUNTRY_EQUITY_SUBSECTORS,
  GLOBAL_ASSET_SUBSECTORS,
  THAI_REALESTATE_SUBSECTORS,
} from './subsector-catalog.mjs';

const COUNTRY_CONFIG = [
  {
    id: 'us',
    wbCode: 'USA',
    imfCode: 'USA',
    currencyCode: 'USD',
    symbols: ['^GSPC'],
    indexName: 'S&P 500',
    fred10y: 'DGS10',
    fallback10y: 4.25,
    fallbackGdp: 2.2,
    fallbackCpi: 2.8,
  },
  {
    id: 'cn',
    wbCode: 'CHN',
    imfCode: 'CHN',
    currencyCode: 'CNY',
    symbols: ['000001.SS', '^HSI', 'MCHI'],
    indexName: 'Shanghai / China',
    localM2Trillions: 313.5,
    fallbackFx: 7.24,
    m2YoYPct: 7.1,
    fallback10y: 1.95,
    fallbackGdp: 4.8,
    fallbackCpi: 0.4,
  },
  {
    id: 'eu',
    wbCode: 'EMU',
    imfCode: 'EURO',
    currencyCode: 'EUR',
    symbols: ['^STOXX50E', 'VGK'],
    indexName: 'Euro Stoxx 50',
    fred10y: 'IRLTLT01EZM156N',
    localM2Trillions: 15.6,
    fallbackFx: 0.94,
    m2YoYPct: 2.9,
    fallback10y: 2.85,
    fallbackGdp: 1.1,
    fallbackCpi: 2.2,
  },
  {
    id: 'jp',
    wbCode: 'JPN',
    imfCode: 'JPN',
    currencyCode: 'JPY',
    symbols: ['^N225', 'EWJ'],
    indexName: 'Nikkei 225',
    fred10y: 'IRLTLT01JPM156N',
    localM2Trillions: 1265.0,
    fallbackFx: 152.4,
    m2YoYPct: 1.8,
    fallback10y: 1.65,
    fallbackGdp: 1.1,
    fallbackCpi: 2.6,
  },
  {
    id: 'uk',
    wbCode: 'GBR',
    imfCode: 'GBR',
    currencyCode: 'GBP',
    symbols: ['^FTSE', 'EWU'],
    indexName: 'FTSE 100',
    fred10y: 'IRLTLT01GBM156N',
    localM2Trillions: 3.15,
    fallbackFx: 0.79,
    m2YoYPct: 2.4,
    fallback10y: 4.5,
    fallbackGdp: 1.3,
    fallbackCpi: 2.6,
  },
  {
    id: 'kr-tw',
    wbCode: 'KOR',
    imfCode: 'KOR',
    currencyCode: 'KRW',
    indexName: 'KOSPI (60%) + TAIEX (40%)',
    // ถ่วงน้ำหนักเกาหลีใต้ 60% (~$2.95T M2) + ไต้หวัน 40% (~$1.95T M2)
    components: [
      {
        weight: 0.6,
        wbCode: 'KOR',
        imfCode: 'KOR',
        currencyCode: 'KRW',
        localM2Trillions: 4150.0,
        fallbackFx: 1405.0,
        symbols: ['^KS11', 'EWY'],
        fred10y: 'IRLTLT01KRM156N',
        fallback10y: 3.4,
      },
      {
        weight: 0.4,
        wbCode: 'TWN',
        imfCode: 'TWN',
        currencyCode: 'TWD',
        usdM2Trillions: 1.95,
        symbols: ['^TWII', 'EWT'],
        fallback10y: 1.65,
      },
    ],
    m2YoYPct: 6.2,
    fallback10y: 2.7,
    fallbackGdp: 3.2,
    fallbackCpi: 2.0,
  },
  {
    id: 'ch',
    wbCode: 'CHE',
    imfCode: 'CHE',
    currencyCode: 'CHF',
    symbols: ['^SSMI', 'EWL'],
    indexName: 'SMI Swiss',
    fred10y: 'IRLTLT01CHM156N',
    localM2Trillions: 1.15,
    fallbackFx: 0.88,
    m2YoYPct: 2.1,
    fallback10y: 0.58,
    fallbackGdp: 1.4,
    fallbackCpi: 1.1,
  },
  {
    id: 'in',
    wbCode: 'IND',
    imfCode: 'IND',
    currencyCode: 'INR',
    symbols: ['^NSEI', 'INDA'],
    indexName: 'Nifty 50',
    localM2Trillions: 345.0,
    fallbackFx: 84.4,
    m2YoYPct: 10.6,
    fallback10y: 6.78,
    fallbackGdp: 6.5,
    fallbackCpi: 4.1,
  },
  {
    id: 'au-ca',
    wbCode: 'AUS',
    imfCode: 'AUS',
    currencyCode: 'AUD',
    indexName: 'ASX 200 (52%) + TSX (48%)',
    // ถ่วงน้ำหนักออสเตรเลีย 52% (~$2.05T M3) + แคนาดา 48% (~$1.90T M2+)
    components: [
      {
        weight: 0.52,
        wbCode: 'AUS',
        imfCode: 'AUS',
        currencyCode: 'AUD',
        localM2Trillions: 3.15,
        fallbackFx: 1.54,
        symbols: ['^AXJO', 'EWA'],
        fred10y: 'IRLTLT01AUM156N',
        fallback10y: 4.45,
      },
      {
        weight: 0.48,
        wbCode: 'CAN',
        imfCode: 'CAN',
        currencyCode: 'CAD',
        localM2Trillions: 2.65,
        fallbackFx: 1.4,
        symbols: ['^GSPTSE', 'EWC'],
        fred10y: 'IRLTLT01CAM156N',
        fallback10y: 3.55,
      },
    ],
    m2YoYPct: 4.8,
    fallback10y: 4.05,
    fallbackGdp: 1.9,
    fallbackCpi: 2.5,
  },
  {
    id: 'th',
    wbCode: 'THA',
    imfCode: 'THA',
    currencyCode: 'THB',
    symbols: ['^SET.BK', 'THD'],
    indexName: 'SET / MSCI Thailand',
    localM2Trillions: 26.4,
    fallbackFx: 34.05,
    m2YoYPct: 3.4,
    fallback10y: 2.42,
    fallbackGdp: 2.4,
    fallbackCpi: 0.8,
  },
  {
    id: 'asean',
    wbCode: 'SGP',
    imfCode: 'SGP',
    currencyCode: 'SGD',
    indexName: 'STI SG & ASEAN Basket',
    // ถ่วงน้ำหนักฮับสิงคโปร์ + เศรษฐกิจหลักอาเซียน (อินโดนีเซีย มาเลเซีย เวียดนาม)
    components: [
      {
        weight: 0.55,
        wbCode: 'SGP',
        imfCode: 'SGP',
        currencyCode: 'SGD',
        localM2Trillions: 1.85,
        fallbackFx: 1.34,
        symbols: ['^STI', 'EWS'],
        fallback10y: 2.85,
      },
      {
        weight: 0.45,
        wbCode: 'IDN',
        imfCode: 'IDN',
        currencyCode: 'IDR',
        usdM2Trillions: 1.75,
        symbols: ['^JKSE', 'EIDO', 'VNM'],
        fallback10y: 6.65,
      },
    ],
    m2YoYPct: 4.8,
    fallback10y: 3.15,
    fallbackGdp: 4.2,
    fallbackCpi: 2.3,
  },
  {
    id: 'me',
    wbCode: 'ARE',
    imfCode: 'ARE',
    currencyCode: 'AED',
    symbols: ['UAE', 'KSA'],
    indexName: 'MSCI UAE / GCC',
    usdM2Trillions: 3.35,
    m2YoYPct: 6.4,
    fallback10y: 4.4,
    fallbackGdp: 4.0,
    fallbackCpi: 2.1,
  },
  {
    id: 'latam',
    wbCode: 'BRA',
    imfCode: 'BRA',
    currencyCode: 'BRL',
    symbols: ['^BVSP', 'EWZ'],
    indexName: 'Ibovespa Brazil / LatAm',
    localM2Trillions: 14.8,
    fallbackFx: 5.85,
    m2YoYPct: 8.2,
    fallback10y: 12.1,
    fallbackGdp: 2.2,
    fallbackCpi: 4.4,
  },
  {
    id: 'za',
    wbCode: 'ZAF',
    imfCode: 'ZAF',
    currencyCode: 'ZAR',
    symbols: ['^J203.JO', '^JN0U.JO', 'EZA'],
    indexName: 'FTSE/JSE South Africa',
    fred10y: 'IRLTLT01ZAM156N',
    localM2Trillions: 14.5,
    fallbackFx: 18.1,
    m2YoYPct: 7.4,
    fallback10y: 8.8,
    fallbackGdp: 1.4,
    fallbackCpi: 4.2,
  },
];

// พูลสินทรัพย์ดิจิทัลและทองคำออฟชอร์ไร้พรมแดน (ไม่ผูกประเทศเดี่ยว)
const GLOBAL_DIGITAL_POOL_USD_TRILLIONS = 3.25;
const GLOBAL_DIGITAL_YOY_PCT = 16.4;

async function fetchTextSafe(url, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; OceanessLiquidityBot/2.0)' },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonSafe(url, timeoutMs = 9000) {
  const txt = await fetchTextSafe(url, timeoutMs);
  if (!txt) return null;
  try {
    return JSON.parse(txt);
  } catch {
    return null;
  }
}

async function fetchFredSeries(seriesId, limit = 15) {
  const apiKey = process.env.FRED_API_KEY?.trim();
  if (apiKey) {
    const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${seriesId}&api_key=${apiKey}&file_type=json&sort_order=desc&limit=${limit}`;
    const json = await fetchJsonSafe(url);
    if (Array.isArray(json?.observations)) {
      const obs = json.observations
        .filter((o) => o.value && o.value !== '.')
        .map((o) => ({ date: o.date, value: Number(o.value) }))
        .filter((o) => !Number.isNaN(o.value))
        .reverse();
      if (obs.length >= 1) {
        return { observations: obs, mode: 'fred-api-key' };
      }
    }
  }

  const csvTxt = await fetchTextSafe(
    `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${seriesId}`,
    9500
  );
  if (!csvTxt) return null;

  const lines = csvTxt.trim().split(/\r?\n/);
  const tail = lines.slice(Math.max(1, lines.length - (limit + 10)));
  const obs = [];
  for (const line of tail) {
    const [date, rawVal] = line.split(',');
    if (!date || !rawVal || rawVal === '.') continue;
    const val = Number(rawVal);
    if (!Number.isNaN(val)) obs.push({ date, value: val });
  }
  if (obs.length < 1) return null;
  return { observations: obs.slice(-limit), mode: 'fred-public-csv' };
}

/**
 * ดึง IMF World Economic Outlook DataMapper (1 Request ได้ครบทุกประเทศทั่วโลก รวมถึงยูโรโซน EURO และไต้หวัน TWN)
 */
async function fetchImfIndicatorMap(imfIndicator) {
  const data = await fetchJsonSafe(
    `https://www.imf.org/external/datamapper/api/v1/${imfIndicator}`,
    10000
  );
  const rawMap = data?.values?.[imfIndicator] || {};
  const currentYear = new Date().getUTCFullYear();
  const out = {};

  for (const [code, yearObj] of Object.entries(rawMap)) {
    if (!yearObj || typeof yearObj !== 'object') continue;
    const validYears = Object.keys(yearObj)
      .map((y) => Number(y))
      .filter((y) => !Number.isNaN(y) && y <= currentYear && yearObj[String(y)] != null)
      .sort((a, b) => b - a);
    if (validYears.length > 0) {
      const latestYear = String(validYears[0]);
      out[code] = {
        value: Number(Number(yearObj[latestYear]).toFixed(2)),
        year: latestYear,
      };
    }
  }
  return out;
}

async function fetchWorldBankIndicator(indicatorCode, codes) {
  const result = {};
  const uniqueCodes = Array.from(new Set(codes));
  for (let i = 0; i < uniqueCodes.length; i += 4) {
    const batch = uniqueCodes.slice(i, i + 4);
    await Promise.all(
      batch.map(async (code) => {
        const url = `https://api.worldbank.org/v2/country/${code}/indicator/${indicatorCode}?format=json&mrv=4`;
        const data = await fetchJsonSafe(url, 7000);
        if (Array.isArray(data) && Array.isArray(data[1])) {
          for (const row of data[1]) {
            if (row.value == null) continue;
            if (!result[code] || Number(row.date) > Number(result[code].year)) {
              result[code] = {
                value: Number(Number(row.value).toFixed(2)),
                year: row.date,
              };
            }
          }
        }
      })
    );
  }
  return result;
}

async function fetchYahooIndex3M(symbol) {
  const encoded = encodeURIComponent(symbol);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?range=3mo&interval=1d`;
  const data = await fetchJsonSafe(url);
  const meta = data?.chart?.result?.[0]?.meta;
  const quote = data?.chart?.result?.[0]?.indicators?.quote?.[0];
  const rawCloses = quote?.close || [];
  const rawVolumes = quote?.volume || [];

  const pairs = [];
  for (let i = 0; i < rawCloses.length; i++) {
    const c = rawCloses[i];
    if (typeof c === 'number' && !Number.isNaN(c)) {
      const v =
        typeof rawVolumes[i] === 'number' && !Number.isNaN(rawVolumes[i]) ? rawVolumes[i] : 0;
      pairs.push({ close: c, volume: v });
    }
  }

  if (!meta || pairs.length < 2) return null;

  const latest = pairs[pairs.length - 1].close;
  const prevDay = pairs[pairs.length - 2].close;
  const first3m = pairs[0].close;
  const idx1m = Math.max(0, pairs.length - 22);
  const close1mAgo = pairs[idx1m].close;

  const change1dPct = Number((((latest - prevDay) / prevDay) * 100).toFixed(2));
  const change1mPct = Number((((latest - close1mAgo) / close1mAgo) * 100).toFixed(2));
  const change3mPct = Number((((latest - first3m) / first3m) * 100).toFixed(2));

  const validVols = pairs.map((p) => p.volume).filter((v) => v > 0);
  let relativeVolume = 1.0;
  if (validVols.length >= 10) {
    const avgAll = validVols.reduce((a, b) => a + b, 0) / validVols.length;
    const recent5 = validVols.slice(-5);
    const avgRecent = recent5.reduce((a, b) => a + b, 0) / recent5.length;
    if (avgAll > 0) {
      relativeVolume = Number(Math.max(0.5, Math.min(3.2, avgRecent / avgAll)).toFixed(2));
    }
  }

  const rawFlow = (change1mPct * 2.3 + change3mPct * 1.15) * Math.pow(relativeVolume, 0.45);
  const flowScore = Math.round(Math.max(-95, Math.min(95, rawFlow)));

  return {
    price: Number(latest.toFixed(2)),
    currency: meta.currency || 'USD',
    change1dPct,
    change1mPct,
    change3mPct,
    relativeVolume,
    flowScore,
  };
}

async function fetchFirstAvailableQuote(symbols) {
  for (const sym of symbols) {
    const q = await fetchYahooIndex3M(sym);
    if (q) return { symbol: sym, quote: q };
  }
  return null;
}

async function fetchSymbolsBatched(symbols, batchSize = 10) {
  const unique = Array.from(new Set(symbols));
  const cache = {};
  for (let i = 0; i < unique.length; i += batchSize) {
    const chunk = unique.slice(i, i + batchSize);
    const results = await Promise.all(
      chunk.map(async (sym) => [sym, await fetchYahooIndex3M(sym)])
    );
    for (const [sym, data] of results) {
      if (data) cache[sym] = data;
    }
  }
  return cache;
}

function classifyEconomicCycle(gdpPct, inflationPct, equity3mPct) {
  const gdp = gdpPct ?? 2.2;
  const cpi = inflationPct ?? 2.5;
  const eq3m = equity3mPct ?? 0;

  if (gdp < 0.6 || (gdp < 1.3 && eq3m < -7)) return 'contraction';
  if (cpi > 4.6 || gdp < 1.7) return 'slowdown';
  if ((gdp >= 2.8 && eq3m >= -5) || (gdp >= 2.1 && cpi <= 3.8 && eq3m >= 4.0)) {
    return 'expansion';
  }
  return 'recovery';
}

function getIsoDateDaysAgo(daysAgo) {
  const d = new Date(Date.now() - daysAgo * 86400000);
  return d.toISOString().slice(0, 10);
}

function compute30dFxChangePct(currency, fxNow, fx30d) {
  if (!currency || currency === 'USD') return 0;
  const nowRate = fxNow?.[currency];
  const oldRate = fx30d?.[currency];
  if (!nowRate || !oldRate || oldRate <= 0) return 0;
  // หากเรตต่อ 1 USD ลดลง (เช่น 34.5 -> 33.8) แปลว่าสกุลเงินท้องถิ่นแข็งค่าขึ้น (+)
  return Number((((oldRate - nowRate) / oldRate) * 100).toFixed(2));
}

async function main() {
  console.log(
    `Fetching FRED M2 & Sovereign 10Y Yields, IMF+WB Macro, Real DXY/Gold/BTC, 30d FX, and ${COUNTRY_CONFIG.length} Markets...`
  );

  const outPath = path.resolve('public/cache/liquidity-snapshot.json');
  let prevSnapshot = null;
  try {
    prevSnapshot = JSON.parse(await fs.readFile(outPath, 'utf-8'));
  } catch {
    // ignore if missing
  }
  const prevCountries = prevSnapshot?.countries || {};

  const date30dAgo = getIsoDateDaysAgo(30);

  const [
    fxNowData,
    fx30dData,
    dxyQuote,
    goldQuote,
    btcQuote,
    coingeckoData,
    fredM2,
    fredWalcl,
    imfGdp,
    imfCpi,
  ] = await Promise.all([
    fetchJsonSafe('https://api.frankfurter.dev/v1/latest?base=USD'),
    fetchJsonSafe(`https://api.frankfurter.dev/v1/${date30dAgo}?base=USD`),
    fetchYahooIndex3M('DX-Y.NYB'),
    fetchYahooIndex3M('GC=F'),
    fetchYahooIndex3M('BTC-USD'),
    fetchJsonSafe(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,pax-gold&vs_currencies=usd&include_24hr_change=true'
    ),
    fetchFredSeries('M2SL', 14),
    fetchFredSeries('WALCL', 16),
    fetchImfIndicatorMap('NGDP_RPCH'),
    fetchImfIndicatorMap('PCPIPCH'),
  ]);

  const fxRates = fxNowData?.rates || prevSnapshot?.snapshotFxRates || {};
  const fxRates30dAgo = fx30dData?.rates || prevSnapshot?.fxRates30dAgo || {};

  // ดึงผลตอบแทนพันธบัตร 10 ปีจาก FRED ของทุกซีรีส์ที่กำหนด
  const fred10yIds = new Set(['DGS10']);
  for (const cfg of COUNTRY_CONFIG) {
    if (cfg.fred10y) fred10yIds.add(cfg.fred10y);
    for (const comp of cfg.components || []) {
      if (comp.fred10y) fred10yIds.add(comp.fred10y);
    }
  }
  const fred10yEntries = await Promise.all(
    Array.from(fred10yIds).map(async (seriesId) => {
      const res = await fetchFredSeries(seriesId, 4);
      const val = res?.observations?.[res.observations.length - 1]?.value;
      return [seriesId, typeof val === 'number' && val > 0.05 && val < 25 ? Number(val.toFixed(2)) : null];
    })
  );
  const fred10yMap = Object.fromEntries(fred10yEntries);

  // ดึง World Bank เสริมเฉพาะรหัสหลัก
  const allWbCodes = [];
  for (const cfg of COUNTRY_CONFIG) {
    if (cfg.wbCode) allWbCodes.push(cfg.wbCode);
    for (const comp of cfg.components || []) {
      if (comp.wbCode && comp.wbCode !== 'TWN') allWbCodes.push(comp.wbCode);
    }
  }
  const wbGdp = await fetchWorldBankIndicator('NY.GDP.MKTP.KD.ZG', allWbCodes);
  const wbCpi = await fetchWorldBankIndicator('FP.CPI.TOTL.ZG', allWbCodes);

  // ราคาทองคำตลาดโลกจริง (GC=F เป็นหลัก -> CoinGecko -> ค่าเดิม) ไม่พึ่ง Binance ที่ติด IP Block สหรัฐฯ
  const goldBaselineUsd = Math.round(
    goldQuote?.price ??
      coingeckoData?.['pax-gold']?.usd ??
      prevSnapshot?.goldBaselineUsd ??
      3650
  );
  const goldChange24hPct = Number(
    (goldQuote?.change1dPct ?? coingeckoData?.['pax-gold']?.usd_24h_change ?? 0.35).toFixed(2)
  );

  // ราคา Bitcoin (Yahoo BTC-USD เป็นหลัก -> CoinGecko -> ค่าเดิม)
  const btcBaselineUsd = Math.round(
    btcQuote?.price ??
      coingeckoData?.bitcoin?.usd ??
      prevSnapshot?.btcBaselineUsd ??
      44500
  );
  const btcChange24hPct = Number(
    (btcQuote?.change1dPct ?? coingeckoData?.bitcoin?.usd_24h_change ?? 0).toFixed(2)
  );

  // ดัชนีดอลลาร์ DXY จริงจากตลาด (DX-Y.NYB) ไม่บวก EUR ซ้ำซ้อน
  const dxyBaseline = Number(
    (dxyQuote?.price ?? prevSnapshot?.dxyBaseline ?? 103.5).toFixed(2)
  );
  const dxyChange1mPct = Number((dxyQuote?.change1mPct ?? 0).toFixed(2));
  const usdThbBaseline = Number(
    (fxRates.THB ?? prevSnapshot?.usdThbBaseline ?? 34.03).toFixed(2)
  );

  let usM2TrillionUsd = prevSnapshot?.usM2TrillionUsd ?? 23.5;
  let usM2YoYPct = prevSnapshot?.usM2YoYPct ?? 4.8;
  let centralBankBalanceSheetTrend = prevSnapshot?.centralBankBalanceSheetTrend ?? 'neutral';
  let fredSourceMode = 'fallback';

  if (fredM2 && fredM2.observations.length >= 13) {
    fredSourceMode = fredM2.mode;
    const obs = fredM2.observations;
    const latestM2Billions = obs[obs.length - 1].value;
    const yearAgoM2Billions = obs[obs.length - 13].value;
    usM2TrillionUsd = Number((latestM2Billions / 1000).toFixed(2));
    if (yearAgoM2Billions > 0) {
      usM2YoYPct = Number(
        (((latestM2Billions - yearAgoM2Billions) / yearAgoM2Billions) * 100).toFixed(2)
      );
    }
  }

  if (fredWalcl && fredWalcl.observations.length >= 13) {
    const obs = fredWalcl.observations;
    const latestAssets = obs[obs.length - 1].value;
    const threeMonthsAgoAssets = obs[obs.length - 13].value;
    const pctChange3m = ((latestAssets - threeMonthsAgoAssets) / threeMonthsAgoAssets) * 100;
    centralBankBalanceSheetTrend =
      pctChange3m > 0.5 ? 'expanding' : pctChange3m < -0.5 ? 'contracting' : 'neutral';
  }

  const tnxFallback = !fred10yMap.DGS10 ? await fetchYahooIndex3M('^TNX') : null;
  const us10yYield = Number(
    (fred10yMap.DGS10 ?? tnxFallback?.price ?? prevSnapshot?.us10yYield ?? 4.25).toFixed(2)
  );

  const resolveMacroPair = (wbCode, imfCode) => {
    const imfG = imfCode ? imfGdp[imfCode] : null;
    const wbG = wbCode ? wbGdp[wbCode] : null;
    const imfC = imfCode ? imfCpi[imfCode] : null;
    const wbC = wbCode ? wbCpi[wbCode] : null;

    // เลือกข้อมูลปีล่าสุดระหว่าง IMF WEO และ World Bank
    const pickLatest = (a, b) => {
      if (a && b) return Number(a.year) >= Number(b.year) ? a : b;
      return a || b || null;
    };
    return {
      gdp: pickLatest(imfG, wbG),
      cpi: pickLatest(imfC, wbC),
    };
  };

  // ประมวลผลทั้ง 14 โหนดประเทศ/ภูมิภาค (รองรับทั้งโหนดเดี่ยวและโหนดตะกร้าถ่วงน้ำหนัก 2 ประเทศจริง)
  const indexResults = await Promise.all(
    COUNTRY_CONFIG.map(async (cfg) => {
      const prevC = prevCountries[cfg.id] || {};

      if (Array.isArray(cfg.components) && cfg.components.length > 0) {
        const compData = await Promise.all(
          cfg.components.map(async (comp) => {
            const eq = await fetchFirstAvailableQuote(comp.symbols);
            const macro = resolveMacroPair(comp.wbCode, comp.imfCode);
            const yield10y =
              (comp.fred10y ? fred10yMap[comp.fred10y] : null) ?? comp.fallback10y;
            const m2Usd =
              comp.usdM2Trillions ??
              comp.localM2Trillions / (fxRates[comp.currencyCode] || comp.fallbackFx);
            const fx30dPct = compute30dFxChangePct(comp.currencyCode, fxRates, fxRates30dAgo);
            return { comp, eq, macro, yield10y, m2Usd, fx30dPct };
          })
        );

        const totalWeight = compData.reduce((s, x) => s + x.comp.weight, 0) || 1;
        const sumM2Usd = Number(compData.reduce((s, x) => s + x.m2Usd, 0).toFixed(2));

        const weightedVal = (getter, fallback) => {
          let wSum = 0;
          let valSum = 0;
          for (const item of compData) {
            const v = getter(item);
            if (typeof v === 'number' && !Number.isNaN(v)) {
              wSum += item.comp.weight;
              valSum += v * item.comp.weight;
            }
          }
          return wSum > 0 ? Number((valSum / wSum).toFixed(2)) : fallback;
        };

        const gdpGrowthPct = weightedVal(
          (x) => x.macro.gdp?.value,
          prevC.gdpGrowthPct ?? cfg.fallbackGdp
        );
        const inflationPct = weightedVal(
          (x) => x.macro.cpi?.value,
          prevC.inflationPct ?? cfg.fallbackCpi
        );
        const tenYearYieldPct = weightedVal(
          (x) => x.yield10y,
          prevC.tenYearYieldPct ?? cfg.fallback10y
        );
        const indexChange1dPct = weightedVal(
          (x) => x.eq?.quote.change1dPct,
          prevC.indexChange1dPct ?? 0
        );
        const indexChange3mPct = weightedVal(
          (x) => x.eq?.quote.change3mPct,
          prevC.indexChange3mPct ?? 0
        );
        const fxChange30dPct = weightedVal((x) => x.fx30dPct, 0);

        const primaryEq = compData[0]?.eq;
        const combinedSymbols = compData
          .map((x) => x.eq?.symbol || x.comp.symbols[0])
          .join('+');
        const latestMacroYear =
          compData.map((x) => x.macro.gdp?.year).filter(Boolean).sort().pop() || '2026';

        const autoCycle = classifyEconomicCycle(gdpGrowthPct, inflationPct, indexChange3mPct);

        return [
          cfg.id,
          {
            wbCode: cfg.wbCode,
            currencyCode: cfg.currencyCode,
            gdpGrowthPct,
            gdpYear: latestMacroYear,
            inflationPct,
            inflationYear: latestMacroYear,
            tenYearYieldPct,
            fxChange30dPct,
            indexName: cfg.indexName,
            indexSymbol: combinedSymbols,
            indexPrice: primaryEq?.quote.price ?? prevC.indexPrice ?? null,
            indexChange1dPct,
            indexChange3mPct,
            autoCyclePhase: autoCycle,
            realM2TrillionUsd: sumM2Usd,
            realM2YoYPct: cfg.m2YoYPct,
            totalWeight,
          },
        ];
      }

      // โหนดประเทศเดี่ยว
      const eq = await fetchFirstAvailableQuote(cfg.symbols);
      const macro = resolveMacroPair(cfg.wbCode, cfg.imfCode);

      const gdpGrowthPct =
        macro.gdp?.value ?? prevC.gdpGrowthPct ?? cfg.fallbackGdp ?? null;
      const gdpYear = macro.gdp?.year ?? prevC.gdpYear ?? '2026';
      const inflationPct =
        macro.cpi?.value ?? prevC.inflationPct ?? cfg.fallbackCpi ?? null;
      const inflationYear = macro.cpi?.year ?? prevC.inflationYear ?? '2026';

      const tenYearYieldPct =
        cfg.id === 'us'
          ? us10yYield
          : (cfg.fred10y ? fred10yMap[cfg.fred10y] : null) ??
            prevC.tenYearYieldPct ??
            cfg.fallback10y;

      const realM2TrillionUsd =
        cfg.id === 'us'
          ? usM2TrillionUsd
          : cfg.usdM2Trillions != null
          ? cfg.usdM2Trillions
          : Number(
              (cfg.localM2Trillions / (fxRates[cfg.currencyCode] || cfg.fallbackFx)).toFixed(2)
            );
      const realM2YoYPct = cfg.id === 'us' ? usM2YoYPct : cfg.m2YoYPct;
      const fxChange30dPct =
        cfg.id === 'us'
          ? dxyChange1mPct
          : compute30dFxChangePct(cfg.currencyCode, fxRates, fxRates30dAgo);

      const indexChange3mPct = eq?.quote.change3mPct ?? prevC.indexChange3mPct ?? null;
      const autoCycle = classifyEconomicCycle(gdpGrowthPct, inflationPct, indexChange3mPct);

      return [
        cfg.id,
        {
          wbCode: cfg.wbCode,
          currencyCode: cfg.currencyCode,
          gdpGrowthPct,
          gdpYear,
          inflationPct,
          inflationYear,
          tenYearYieldPct,
          fxChange30dPct,
          indexName: cfg.indexName,
          indexSymbol: eq?.symbol ?? prevC.indexSymbol ?? cfg.symbols[0],
          indexPrice: eq?.quote.price ?? prevC.indexPrice ?? null,
          indexChange1dPct: eq?.quote.change1dPct ?? prevC.indexChange1dPct ?? null,
          indexChange3mPct,
          autoCyclePhase: autoCycle,
          realM2TrillionUsd,
          realM2YoYPct,
        },
      ];
    })
  );

  const countries = Object.fromEntries(indexResults);

  // คำนวณ Global M2 จากผลรวมจริงของทั้ง 15 โหนด (14 ประเทศ/ภูมิภาค + พูลสินทรัพย์ดิจิทัลออฟชอร์) เพื่อให้ยอด $T และสัดส่วน % ตรงกัน 100%
  const sum14M2 = Object.values(countries).reduce(
    (acc, c) => acc + (c.realM2TrillionUsd || 0),
    0
  );
  const globalM2TrillionUsd = Number((sum14M2 + GLOBAL_DIGITAL_POOL_USD_TRILLIONS).toFixed(2));
  const weightedYoYSum =
    Object.values(countries).reduce(
      (acc, c) => acc + (c.realM2TrillionUsd || 0) * (c.realM2YoYPct || 4.0),
      0
    ) +
    GLOBAL_DIGITAL_POOL_USD_TRILLIONS * GLOBAL_DIGITAL_YOY_PCT;
  const globalM2YoYPct = Number((weightedYoYSum / globalM2TrillionUsd).toFixed(1));

  const liveEquityCount = Object.values(countries).filter((c) => c.indexPrice != null).length;
  const liveMacroCount = Object.values(countries).filter(
    (c) => c.gdpGrowthPct != null && c.inflationPct != null
  ).length;

  // ดึงข้อมูลกลุ่มย่อย (Sub-Sectors) ทั้งหมดแบบแบ่ง Batch
  const allSubSectorSymbols = [
    ...Object.values(GLOBAL_ASSET_SUBSECTORS).flat().map((s) => s.symbol),
    ...THAI_REALESTATE_SUBSECTORS.map((s) => s.symbol),
    ...Object.values(COUNTRY_EQUITY_SUBSECTORS).flat().map((s) => s.symbol),
  ];
  const subQuoteMap = await fetchSymbolsBatched(allSubSectorSymbols, 10);

  const mapSubList = (items) =>
    items
      .map((item) => {
        const q = subQuoteMap[item.symbol];
        if (!q) return null;
        return {
          id: item.id,
          nameTh: item.nameTh,
          symbol: item.symbol,
          price: q.price,
          currency: q.currency,
          change1mPct: q.change1mPct,
          change3mPct: q.change3mPct,
          relativeVolume: q.relativeVolume,
          flowScore: q.flowScore,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.flowScore - a.flowScore);

  const globalSubSectors = {};
  for (const [assetClass, list] of Object.entries(GLOBAL_ASSET_SUBSECTORS)) {
    globalSubSectors[assetClass] = mapSubList(list);
  }
  const thaiRealEstateSubSectors = mapSubList(THAI_REALESTATE_SUBSECTORS);

  const countryEquitySubSectors = {};
  for (const [countryId, list] of Object.entries(COUNTRY_EQUITY_SUBSECTORS)) {
    countryEquitySubSectors[countryId] = mapSubList(list);
  }

  const snapshot = {
    schemaVersion: 3,
    generatedAt: new Date().toISOString(),
    macroSource: `FRED (${fredSourceMode}) + IMF/WB (${liveMacroCount}/${COUNTRY_CONFIG.length}) + Yahoo Indices (${liveEquityCount}/${COUNTRY_CONFIG.length}) + SubSectors (${Object.keys(subQuoteMap).length}/${new Set(allSubSectorSymbols).size})`,
    fredSourceMode,
    globalM2TrillionUsd,
    globalM2YoYPct,
    globalDigitalM2TrillionUsd: GLOBAL_DIGITAL_POOL_USD_TRILLIONS,
    usM2TrillionUsd,
    usM2YoYPct,
    centralBankBalanceSheetTrend,
    us10yYield,
    dxyBaseline,
    dxyChange1mPct,
    usdThbBaseline,
    goldBaselineUsd,
    goldChange24hPct,
    btcBaselineUsd,
    btcChange24hPct,
    snapshotFxRates: fxRates,
    fxRates30dAgo,
    countries,
    subSectors: {
      globalAssets: globalSubSectors,
      thaiRealEstate: thaiRealEstateSubSectors,
      countryEquities: countryEquitySubSectors,
    },
  };

  const forwardStats = await updateForwardTestLedger(snapshot, fxRates);
  snapshot.forwardTestSummary = forwardStats;

  // เขียนไฟล์เฉพาะเมื่อข้อมูลเปลี่ยนจริง (ไม่นับ generatedAt) เพื่อลด Commit ที่ไม่จำเป็นบน GitHub Actions
  if (prevSnapshot) {
    const stripTimestamp = (obj) => {
      const clone = { ...obj };
      delete clone.generatedAt;
      return JSON.stringify(clone);
    };
    if (stripTimestamp(prevSnapshot) === stripTimestamp(snapshot)) {
      console.log('No material data changes since previous snapshot; skipping file rewrite.');
      return;
    }
  }

  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(snapshot, null, 2), 'utf-8');

  console.log(
    `Updated liquidity cache: FRED=${fredSourceMode} (US M2=$${usM2TrillionUsd}T, Global M2=$${globalM2TrillionUsd}T, DXY=${dxyBaseline}, Gold=$${goldBaselineUsd}, BTC=$${btcBaselineUsd}, US10Y=${us10yYield}%), IMF/WB=${liveMacroCount}/${COUNTRY_CONFIG.length}, Indices=${liveEquityCount}/${COUNTRY_CONFIG.length}`
  );
}

main();
