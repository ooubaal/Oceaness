/**
 * ระบบบันทึกคำทำนายรายสัปดาห์และวัดผลความแม่นยำจริง (Live Forward-Testing Ledger)
 * - เก็บสะสมสูงสุด 52 สัปดาห์ใน public/cache/forecast-history.json (ขนาดไฟล์เล็ก < 25 KB ไม่รก Git)
 * - บันทึก indexSymbol คู่กับ indexPriceAtForecast เสมอ เพื่อป้องกันความคลาดเคลื่อนกรณีสัญลักษณ์ดัชนีสลับตัว (เช่น ^SET.BK <-> THD)
 * - เมื่อเวลาผ่านไปครบ 25+ วัน (1M) หรือ 80+ วัน (3M) ระบบจะตรวจเทียบทิศทางที่เคยทำนายไว้
 *   กับผลตอบแทนดัชนีหุ้นที่เกิดขึ้นจริง (เฉพาะคู่ที่ indexSymbol ตรงกัน) เพื่อคำนวณ Realized Win Rate อัตโนมัติ
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const MAX_COHORTS = 52;

function getIsoWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * คำนวณคะแนนทิศทางคาดการณ์แบบย่อ (บวก = คาดว่าไหลเข้า, ลบ = คาดว่าไหลออก)
 * สำหรับบันทึกในสมุดบัญชี Forward-Test รายสัปดาห์
 */
function computeCohortSignals(countries, fxRates, us10yYield) {
  const entries = Object.entries(countries);
  const rawScores = entries.map(([id, c]) => {
    const gdp = c.gdpGrowthPct ?? 2.2;
    const cpi = c.inflationPct ?? 2.4;
    const eq3m = c.indexChange3mPct ?? 0;
    const nominal10y = c.tenYearYieldPct ?? (id === 'us' ? us10yYield : 3.2);
    const realYield = nominal10y - cpi;
    const score = (gdp - 2.3) * 3.5 + eq3m * 0.9 + realYield * 1.8;
    return {
      id,
      score,
      indexSymbol: c.indexSymbol || null,
      indexPrice: c.indexPrice,
      fxRate: fxRates[c.currencyCode] ?? 1,
    };
  });

  const mean =
    rawScores.reduce((acc, x) => acc + x.score, 0) / Math.max(1, rawScores.length);

  const signals = {};
  for (const item of rawScores) {
    const rel = Number((item.score - mean).toFixed(2));
    signals[item.id] = {
      predictedDirection: rel >= 0 ? 'inflow' : 'outflow',
      relativeScore: rel,
      indexSymbol: item.indexSymbol,
      indexPriceAtForecast: item.indexPrice,
    };
  }
  return signals;
}

export async function updateForwardTestLedger(snapshot, fxRates = {}) {
  const ledgerPath = path.resolve('public/cache/forecast-history.json');
  let ledger = {
    updatedAt: new Date().toISOString(),
    totalCohortsLogged: 0,
    evaluatedPredictionsCount: 0,
    realizedWinRate1MPct: null,
    realizedWinRate3MPct: null,
    cohorts: [],
  };

  try {
    const raw = await fs.readFile(ledgerPath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.cohorts)) {
      ledger = { ...ledger, ...parsed };
    }
  } catch {
    // สร้างไฟล์ใหม่หากยังไม่มี
  }

  const now = new Date();
  const weekKey = getIsoWeekKey(now);
  const signals = computeCohortSignals(
    snapshot.countries || {},
    fxRates,
    snapshot.us10yYield || 4.2
  );

  // อัปเดตหรือเพิ่ม Cohort ของสัปดาห์ปัจจุบัน
  const existingIdx = ledger.cohorts.findIndex((c) => c.weekKey === weekKey);
  const cohortEntry = {
    weekKey,
    recordedAt: now.toISOString(),
    globalM2TrillionUsd: snapshot.globalM2TrillionUsd,
    signals,
  };

  if (existingIdx >= 0) {
    ledger.cohorts[existingIdx] = cohortEntry;
  } else {
    ledger.cohorts.push(cohortEntry);
  }

  // จำกัดไม่เกิน 52 สัปดาห์ล่าสุด
  if (ledger.cohorts.length > MAX_COHORTS) {
    ledger.cohorts = ledger.cohorts.slice(ledger.cohorts.length - MAX_COHORTS);
  }

  // ประเมินผลความแม่นยำจริง (Forward-Testing) จาก Cohort ในอดีตที่ครบอายุ 25+ วัน (1M) และ 80+ วัน (3M)
  let hits1M = 0;
  let total1M = 0;
  let hits3M = 0;
  let total3M = 0;

  for (const past of ledger.cohorts) {
    const ageDays = (now.getTime() - new Date(past.recordedAt).getTime()) / 86400000;
    if (ageDays < 25) continue;

    // คำนวณผลตอบแทนเฉลี่ยของทุกตลาดในช่วงเวลานั้นเพื่อวัด Relative Outperformance (Zero-Sum)
    const diffs = [];
    for (const [id, pastSig] of Object.entries(past.signals || {})) {
      const currCountry = snapshot.countries?.[id];
      const currPrice = currCountry?.indexPrice;
      const currSymbol = currCountry?.indexSymbol;
      const oldPrice = pastSig?.indexPriceAtForecast;
      const oldSymbol = pastSig?.indexSymbol;

      // ข้ามทันทีหากสัญลักษณ์ดัชนีคนละตัว (เช่น รอบก่อนใช้ THD แล้วรอบนี้ใช้ ^SET.BK)
      if (oldSymbol && currSymbol && oldSymbol !== currSymbol) continue;

      if (currPrice && oldPrice && oldPrice > 0) {
        const pctReturn = ((currPrice - oldPrice) / oldPrice) * 100;
        // ป้องกันข้อมูลรุ่นเก่าที่ยังไม่มี indexSymbol หากราคากระโดดผิดปกติเกิน 75% จากการสลับดัชนี
        if (!oldSymbol && Math.abs(pctReturn) > 75) continue;
        diffs.push({ id, predictedDirection: pastSig.predictedDirection, pctReturn });
      }
    }
    if (diffs.length < 4) continue;
    const avgReturn = diffs.reduce((a, b) => a + b.pctReturn, 0) / diffs.length;

    for (const d of diffs) {
      const actualDirection = d.pctReturn >= avgReturn ? 'inflow' : 'outflow';
      const hit = d.predictedDirection === actualDirection;
      if (ageDays >= 25 && ageDays <= 55) {
        total1M++;
        if (hit) hits1M++;
      }
      if (ageDays >= 80) {
        total3M++;
        if (hit) hits3M++;
      }
    }
  }

  ledger.updatedAt = now.toISOString();
  ledger.totalCohortsLogged = ledger.cohorts.length;
  ledger.evaluatedPredictionsCount = total1M + total3M;
  ledger.realizedWinRate1MPct =
    total1M >= 6 ? Math.round((hits1M / total1M) * 100) : null;
  ledger.realizedWinRate3MPct =
    total3M >= 6 ? Math.round((hits3M / total3M) * 100) : null;

  await fs.mkdir(path.dirname(ledgerPath), { recursive: true });
  await fs.writeFile(ledgerPath, JSON.stringify(ledger, null, 2), 'utf-8');

  return {
    totalCohortsLogged: ledger.totalCohortsLogged,
    evaluatedPredictionsCount: ledger.evaluatedPredictionsCount,
    realizedWinRate1MPct: ledger.realizedWinRate1MPct,
    realizedWinRate3MPct: ledger.realizedWinRate3MPct,
  };
}
