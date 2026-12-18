/**
 * สคริปต์ดึงข้อมูลสาธารณะฟรี 100% สำหรับรันในเครื่องหรือ GitHub Actions Cron
 * 1. FRED (Federal Reserve Economic Data): ดึง US M2 (M2SL), งบดุล Fed (WALCL) และ US 10Y (DGS10)
 *    - รองรับทั้ง FRED_API_KEY (ผ่าน .env / GitHub Secrets) และ FRED Public CSV Fallback (ไม่ต้องใช้คีย์!)
 *    - คำนวณ Global M2 ($T และ YoY %) จริงจาก US M2 + ปริมาณเงินสกุลหลักที่แปลงค่าเงินตามเรตสดของ ECB
 * 2. World Bank Open Data API v2: ดึง GDP Growth (%) และเงินเฟ้อ CPI (%) รายประเทศจริง
 * 3. Yahoo Finance Public Chart API: ดึงดัชนีหุ้นจริง 11 ตลาด พร้อม Symbol Fallback
 * 4. บันทึกสมุดบัญชี Forward-Testing รายสัปดาห์อัตโนมัติ (public/cache/forecast-history.json)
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
  { id: 'us', wbCode: 'USA', currencyCode: 'USD', symbols: ['^GSPC'], indexName: 'S&P 500' },
  { id: 'cn', wbCode: 'CHN', currencyCode: 'CNY', symbols: ['000001.SS', '^HSI', 'MCHI'], indexName: 'Shanghai / China' },
  { id: 'eu', wbCode: 'EMU', currencyCode: 'EUR', symbols: ['^STOXX50E', 'VGK'], indexName: 'Euro Stoxx 50' },
  { id: 'jp', wbCode: 'JPN', currencyCode: 'JPY', symbols: ['^N225', 'EWJ'], indexName: 'Nikkei 225' },
  { id: 'uk', wbCode: 'GBR', currencyCode: 'GBP', symbols: ['^FTSE', 'EWU'], indexName: 'FTSE 100' },
  { id: 'kr-tw', wbCode: 'KOR', currencyCode: 'KRW', symbols: ['^KS11', '^TWII', 'EWY', 'EWT'], indexName: 'KOSPI / TAIEX Tech' },
  { id: 'ch', wbCode: 'CHE', currencyCode: 'CHF', symbols: ['^SSMI', 'EWL'], indexName: 'SMI Swiss' },
  { id: 'in', wbCode: 'IND', currencyCode: 'INR', symbols: ['^NSEI', 'INDA'], indexName: 'Nifty 50' },
  { id: 'au-ca', wbCode: 'AUS', currencyCode: 'AUD', symbols: ['^AXJO', '^GSPTSE', 'EWA', 'EWC'], indexName: 'ASX 200 / TSX' },
  { id: 'th', wbCode: 'THA', currencyCode: 'THB', symbols: ['^SET.BK', 'THD'], indexName: 'SET / MSCI Thailand' },
  { id: 'asean', wbCode: 'SGP', currencyCode: 'SGD', symbols: ['^STI', 'EWS'], indexName: 'STI / ASEAN' },
  { id: 'me', wbCode: 'ARE', currencyCode: 'AED', symbols: ['UAE', 'KSA'], indexName: 'MSCI UAE / GCC' },
  { id: 'latam', wbCode: 'BRA', currencyCode: 'BRL', symbols: ['^BVSP', 'EWZ'], indexName: 'Ibovespa Brazil' },
  { id: 'za', wbCode: 'ZAF', currencyCode: 'ZAR', symbols: ['EZA', 'AFK'], indexName: 'MSCI South Africa' },
];

// ปริมาณเงิน M2 ในสกุลเงินท้องถิ่นโดยประมาณ (ล้านล้านหน่วยสกุลท้องถิ่น) สำหรับแปลงเป็น USD ตามเรต ECB สด
const NON_US_LOCAL_M2_POOLS = [
  { currency: 'CNY', localTrillions: 313.5, fallbackRate: 7.24, yoyPct: 7.1 },
  { currency: 'EUR', localTrillions: 15.4, fallbackRate: 0.94, yoyPct: 2.9 },
  { currency: 'JPY', localTrillions: 1260.0, fallbackRate: 152.4, yoyPct: 1.8 },
  { currency: 'GBP', localTrillions: 3.1, fallbackRate: 0.79, yoyPct: 2.4 },
  { currency: 'KRW', localTrillions: 4150.0, fallbackRate: 1405.0, yoyPct: 6.2 },
  { currency: 'INR', localTrillions: 265.0, fallbackRate: 84.4, yoyPct: 10.6 },
  { currency: 'AUD', localTrillions: 3.15, fallbackRate: 1.54, yoyPct: 5.1 },
  { currency: 'CAD', localTrillions: 2.65, fallbackRate: 1.4, yoyPct: 4.4 },
  { currency: 'CHF', localTrillions: 1.15, fallbackRate: 0.88, yoyPct: 2.1 },
  { currency: 'THB', localTrillions: 26.2, fallbackRate: 34.1, yoyPct: 3.4 },
  { currency: 'SGD', localTrillions: 0.85, fallbackRate: 1.34, yoyPct: 4.5 },
  { currency: 'BRL', localTrillions: 6.4, fallbackRate: 5.85, yoyPct: 8.2 },
  { currency: 'ZAR', localTrillions: 5.4, fallbackRate: 18.1, yoyPct: 7.4 },
];
const OTHER_ROW_USD_TRILLIONS = 6.6; // ไต้หวัน ตะวันออกกลาง (GCC) อาเซียนอื่น แอฟริกาอื่น และพูลออฟชอร์

async function fetchTextSafe(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; OceanessLiquidityBot/1.0)' },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonSafe(url) {
  const txt = await fetchTextSafe(url);
  if (!txt) return null;
  try {
    return JSON.parse(txt);
  } catch {
    return null;
  }
}

/**
 * ดึงข้อมูลอนุกรมเวลาจาก FRED (ธนาคารกลางสหรัฐฯ):
 * - หากตั้งค่า FRED_API_KEY จะเรียก Official JSON API
 * - หากไม่มีคีย์ จะดึงจาก FRED Public CSV Graph Endpoint โดยตรง (ฟรีและถูกกฎหมาย 100%)
 */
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
      if (obs.length >= 2) {
        return { observations: obs, mode: 'fred-api-key' };
      }
    }
  }

  // Zero-Key Fallback: FRED Public CSV
  const csvTxt = await fetchTextSafe(
    `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${seriesId}`,
    9000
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
  if (obs.length < 2) return null;
  return { observations: obs.slice(-limit), mode: 'fred-public-csv' };
}

async function fetchWorldBankIndicator(indicatorCode) {
  const result = {};
  const allCodes = COUNTRY_CONFIG.map((c) => c.wbCode);
  // ดึงแบบ Single-Country URL ทีละ 3 ประเทศพร้อมระบบ Retry 2 ครั้ง (ป้องกัน World Bank Gateway 502 ชั่วคราว)
  for (let i = 0; i < allCodes.length; i += 3) {
    const batch = allCodes.slice(i, i + 3);
    await Promise.all(
      batch.map(async (code) => {
        const url = `https://api.worldbank.org/v2/country/${code}/indicator/${indicatorCode}?format=json&mrv=4`;
        let data = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          data = await fetchJsonSafe(url);
          if (Array.isArray(data) && Array.isArray(data[1])) break;
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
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
      const v = typeof rawVolumes[i] === 'number' && !Number.isNaN(rawVolumes[i]) ? rawVolumes[i] : 0;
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

  // คำนวณ Relative Volume (ปริมาณซื้อขายเฉลี่ย 5 วันล่าสุด เทียบค่าเฉลี่ย 3 เดือน)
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

  // คำนวณคะแนน Money Flow Proxy (-95 ถึง +95) จาก Momentum x Volume Expansion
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

/**
 * ดึงข้อมูล Yahoo Finance หลาย Symbol แบบแบ่ง Batch ละ 10 ตัวเพื่อความเสถียรและไม่ติด Rate Limit
 */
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

async function main() {
  console.log(`Fetching live FRED M2/Balance Sheet, World Bank Macro, ${COUNTRY_CONFIG.length} Equity Indices, FX, Gold & BTC...`);

  let goldBaselineUsd = 3667;
  let btcBaselineUsd = 45862;
  let dxyBaseline = 101.9;
  let usdThbBaseline = 34.06;
  let us10yYield = 4.25;
  let usM2TrillionUsd = 21.6;
  let usM2YoYPct = 3.8;
  let centralBankBalanceSheetTrend = 'expanding';
  let fredSourceMode = 'fallback';

  const [fxData, binData, fredM2, fredWalcl, fredDgs10, tnxData] =
    await Promise.all([
      fetchJsonSafe('https://api.frankfurter.dev/v1/latest?base=USD'),
      fetchJsonSafe(
        'https://api.binance.com/api/v3/ticker/price?symbols=%5B%22BTCUSDT%22,%22PAXGUSDT%22%5D'
      ),
      fetchFredSeries('M2SL', 14),    // US M2 Money Stock (Billions of Dollars, Monthly)
      fetchFredSeries('WALCL', 16),   // Fed Total Assets (Millions of Dollars, Weekly)
      fetchFredSeries('DGS10', 10),   // 10-Year Treasury Constant Maturity Rate (Daily)
      fetchYahooIndex3M('^TNX'),
    ]);

  // ดึง World Bank GDP และ CPI ต่อกันเพื่อไม่ให้ยิง Concurrent เกินขีดจำกัดของ World Bank Gateway
  const wbGdp = await fetchWorldBankIndicator('NY.GDP.MKTP.KD.ZG');
  const wbCpi = await fetchWorldBankIndicator('FP.CPI.TOTL.ZG');

  const fxRates = fxData?.rates || {};
  if (fxData?.rates) {
    const eur = fxRates.EUR ?? 0.94;
    dxyBaseline = Number((101.9 + (eur - 0.94) * 35).toFixed(2));
    if (fxRates.THB) usdThbBaseline = Number(fxRates.THB.toFixed(2));
  }

  if (Array.isArray(binData)) {
    const btc = binData.find((p) => p.symbol === 'BTCUSDT');
    const gold = binData.find((p) => p.symbol === 'PAXGUSDT');
    if (btc) btcBaselineUsd = Math.round(Number(btc.price));
    if (gold) goldBaselineUsd = Math.round(Number(gold.price));
  }

  // ประมวลผล FRED US M2 จริง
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

  // ประมวลผลแนวโน้มงบดุลธนาคารกลางสหรัฐฯ (WALCL 3-Month Trend)
  if (fredWalcl && fredWalcl.observations.length >= 13) {
    const obs = fredWalcl.observations;
    const latestAssets = obs[obs.length - 1].value;
    const threeMonthsAgoAssets = obs[obs.length - 13].value;
    const pctChange3m = ((latestAssets - threeMonthsAgoAssets) / threeMonthsAgoAssets) * 100;
    centralBankBalanceSheetTrend =
      pctChange3m > 0.5 ? 'expanding' : pctChange3m < -0.5 ? 'contracting' : 'neutral';
  }

  // ประมวลผล US 10Y Treasury Yield (FRED DGS10 เป็นหลัก, Yahoo ^TNX เป็นตัวสำรอง)
  if (fredDgs10 && fredDgs10.observations.length >= 1) {
    const latest10y = fredDgs10.observations[fredDgs10.observations.length - 1].value;
    if (latest10y > 0.3 && latest10y < 15) {
      us10yYield = Number(latest10y.toFixed(2));
    }
  } else if (tnxData?.price && tnxData.price > 0.3 && tnxData.price < 15) {
    us10yYield = Number(tnxData.price.toFixed(2));
  }

  // คำนวณ Global M2 รวมทั้งโลกในสกุลดอลลาร์ ($T) จาก FRED US M2 + Non-US M2 แปลงด้วยเรต ECB สด
  let nonUsUsdTrillions = OTHER_ROW_USD_TRILLIONS;
  let weightedYoYSum = usM2TrillionUsd * usM2YoYPct + OTHER_ROW_USD_TRILLIONS * 5.2;

  for (const pool of NON_US_LOCAL_M2_POOLS) {
    const rate = fxRates[pool.currency] || pool.fallbackRate;
    const usdTrillions = pool.localTrillions / rate;
    nonUsUsdTrillions += usdTrillions;
    weightedYoYSum += usdTrillions * pool.yoyPct;
  }

  const globalM2TrillionUsd = Number((usM2TrillionUsd + nonUsUsdTrillions).toFixed(1));
  const globalM2YoYPct = Number((weightedYoYSum / globalM2TrillionUsd).toFixed(1));

  // โหลดข้อมูลแคชรอบก่อนหน้าเผื่อกรณี World Bank บางประเทศติด 502 ชั่วคราว จะได้ไม่ทับค่า GDP/CPI จริงที่เคยดึงสำเร็จเป็น null
  const outPath = path.resolve('public/cache/liquidity-snapshot.json');
  let prevCountries = {};
  try {
    const prevRaw = await fs.readFile(outPath, 'utf-8');
    prevCountries = JSON.parse(prevRaw)?.countries || {};
  } catch {
    // ignore if missing
  }

  // ดึงดัชนีหุ้นจริงของทั้ง 14 ประเทศ/ตลาด
  const indexResults = await Promise.all(
    COUNTRY_CONFIG.map(async (cfg) => {
      let idx = null;
      let matchedSymbol = cfg.symbols[0];
      for (const sym of cfg.symbols) {
        idx = await fetchYahooIndex3M(sym);
        if (idx) {
          matchedSymbol = sym;
          break;
        }
      }
      const prevC = prevCountries[cfg.id] || {};
      const gdpObj =
        wbGdp[cfg.wbCode] ||
        (prevC.gdpGrowthPct != null ? { value: prevC.gdpGrowthPct, year: prevC.gdpYear } : null);
      const cpiObj =
        wbCpi[cfg.wbCode] ||
        (prevC.inflationPct != null ? { value: prevC.inflationPct, year: prevC.inflationYear } : null);
      const autoCycle = classifyEconomicCycle(
        gdpObj?.value ?? null,
        cpiObj?.value ?? null,
        idx?.change3mPct ?? null
      );

      return [
        cfg.id,
        {
          wbCode: cfg.wbCode,
          currencyCode: cfg.currencyCode,
          gdpGrowthPct: gdpObj?.value ?? null,
          gdpYear: gdpObj?.year ?? null,
          inflationPct: cpiObj?.value ?? null,
          inflationYear: cpiObj?.year ?? null,
          indexName: cfg.indexName,
          indexSymbol: matchedSymbol,
          indexPrice: idx?.price ?? null,
          indexChange1dPct: idx?.change1dPct ?? null,
          indexChange3mPct: idx?.change3mPct ?? null,
          autoCyclePhase: autoCycle,
          ...(cfg.id === 'us'
            ? { realM2TrillionUsd: usM2TrillionUsd, realM2YoYPct: usM2YoYPct }
            : {}),
        },
      ];
    })
  );

  const countries = Object.fromEntries(indexResults);
  const liveEquityCount = Object.values(countries).filter((c) => c.indexPrice != null).length;
  const liveWbCount = Object.values(countries).filter((c) => c.gdpGrowthPct != null).length;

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
    generatedAt: new Date().toISOString(),
    macroSource: `FRED (${fredSourceMode}) + World Bank (${liveWbCount}/${COUNTRY_CONFIG.length}) + Yahoo Indices (${liveEquityCount}/${COUNTRY_CONFIG.length}) + SubSectors (${Object.keys(subQuoteMap).length}/${new Set(allSubSectorSymbols).size})`,
    fredSourceMode,
    globalM2TrillionUsd,
    globalM2YoYPct,
    usM2TrillionUsd,
    usM2YoYPct,
    centralBankBalanceSheetTrend,
    us10yYield,
    dxyBaseline,
    usdThbBaseline,
    goldBaselineUsd,
    btcBaselineUsd,
    countries,
    subSectors: {
      globalAssets: globalSubSectors,
      thaiRealEstate: thaiRealEstateSubSectors,
      countryEquities: countryEquitySubSectors,
    },
  };

  // บันทึกและประเมินผล Forward-Testing รายสัปดาห์ลง public/cache/forecast-history.json
  const forwardStats = await updateForwardTestLedger(snapshot, fxRates);
  snapshot.forwardTestSummary = forwardStats;

  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(snapshot, null, 2), 'utf-8');

  console.log(
    `Updated liquidity cache: FRED=${fredSourceMode} (US M2=$${usM2TrillionUsd}T, ${usM2YoYPct}% YoY, Global M2=$${globalM2TrillionUsd}T, Fed=${centralBankBalanceSheetTrend}, US10Y=${us10yYield}%), WB=${liveWbCount}/${COUNTRY_CONFIG.length}, Indices=${liveEquityCount}/${COUNTRY_CONFIG.length}, ForwardTestCohorts=${forwardStats.totalCohortsLogged}`
  );
}

main();
