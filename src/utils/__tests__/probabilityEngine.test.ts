import { describe, expect, it } from 'vitest';
import snapshotJson from '../../../public/cache/liquidity-snapshot.json';
import historyJson from '../../../public/cache/forecast-history.json';
import { BASE_CURRENT_NODES, DEFAULT_LIVE_COMPASS } from '../../data/historicalSnapshots';
import { QUARTERLY_SNAPSHOTS } from '../../data/quarterlyTimeline';
import { computeAllNodeForecasts, detectLiquidityAnomalies } from '../probabilityEngine';
import { getShortCountryName, nodeMatchesRegionFilter } from '../formatters';
import { reconcileNodeM2Shares } from '../../api/freeMarketPipeline';
import { buildExecutiveHighlight } from '../../components/highlight/HighlightForNowBanner';
import {
  ORDERED_HORIZONS,
  resolveNonOverlappingY,
} from '../../components/inspector/AssetForecastTrendChart';
import { CountryLiquidityNode, ForecastHorizon } from '../../types/liquidity';

const ALL_HORIZONS: ForecastHorizon[] = ['NOW', '1M', '3M', '6M', '12M'];

describe('Oceaness Financial & Mathematical Invariants', () => {
  it('1. ผลรวมสัดส่วน M2 โลกของทั้ง 15 ภูมิภาคต้องเท่ากับ 100.0% พอดี (ไม่นับเงินซ้ำ)', () => {
    const totalGlobalShare = BASE_CURRENT_NODES.reduce(
      (sum, node) => sum + node.globalM2SharePct,
      0
    );
    expect(totalGlobalShare).toBeCloseTo(100.0, 2);
    expect(BASE_CURRENT_NODES.length).toBe(15);
  });

  it('2. ผลรวมสัดส่วนสินทรัพย์ภายในแต่ละประเทศต้องครบ 100% ทุกไตรมาส (28 ไตรมาส x 15 ประเทศ x 5 กรอบเวลา = 2,100 กรณี)', () => {
    expect(QUARTERLY_SNAPSHOTS.length).toBe(28);

    for (const snap of QUARTERLY_SNAPSHOTS) {
      for (const horizon of ALL_HORIZONS) {
        const forecasts = computeAllNodeForecasts(snap.nodes, snap.compass, horizon);

        for (const node of snap.nodes) {
          const pred = forecasts[node.id];
          expect(pred).toBeDefined();

          const probs = Object.values(pred.projectedAssetProbabilities);
          const sumPct = probs.reduce((a, b) => a + b, 0);

          expect(sumPct).toBe(100);
          probs.forEach((p) => {
            expect(p).toBeGreaterThanOrEqual(0);
            expect(p).toBeLessThanOrEqual(100);
          });
        }
      }
    }
  });

  it('3. สมดุล Zero-Sum: ต้องมีทั้งภูมิภาคเงินไหลเข้า (>50%) และไหลออก (<50%) เสมอ ไม่บวกยกแผง', () => {
    for (const horizon of ['1M', '3M', '6M', '12M'] as ForecastHorizon[]) {
      const forecasts = computeAllNodeForecasts(
        BASE_CURRENT_NODES,
        DEFAULT_LIVE_COMPASS,
        horizon
      );
      const list = Object.values(forecasts);

      const inflowCount = list.filter((f) => f.inflowProbabilityPct > 50).length;
      const outflowCount = list.filter((f) => f.inflowProbabilityPct < 50).length;

      expect(inflowCount).toBeGreaterThanOrEqual(3);
      expect(outflowCount).toBeGreaterThanOrEqual(3);

      // ค่ากลางถ่วงน้ำหนักผสม (55% M2-weighted + 45% Equal-weighted) ต้องอยู่ใกล้ 0
      const m2Weighted =
        BASE_CURRENT_NODES.reduce(
          (acc, n) => acc + forecasts[n.id].projectedNetFlowScore * n.globalM2SharePct,
          0
        ) / 100;
      const equalWeighted =
        list.reduce((acc, f) => acc + f.projectedNetFlowScore, 0) / list.length;
      const hybridMean = m2Weighted * 0.55 + equalWeighted * 0.45;

      expect(Math.abs(hybridMean)).toBeLessThan(6);
    }
  });

  it('4. ป้องกันกับดักดอกเบี้ยเงินเฟ้อ (Real Yield Trap): ดอกเบี้ยสูงจากเงินเฟ้อต้องไม่ชนะประเทศที่ Real Yield แท้จริงสูงกว่า', () => {
    const baseTwin: CountryLiquidityNode = {
      ...BASE_CURRENT_NODES[0],
      id: 'twin-a',
      globalM2SharePct: 50,
      netFlowScore: 10,
      m2YoYGrowthPct: 4.5,
      fxChangePct: 0,
      cyclePhase: 'recovery',
    };

    // Twin A: ดอกเบี้ยพันธบัตร 12% แต่เงินเฟ้อ CPI สูง 11% (Real Yield = +1.0%)
    const highInflationTwin: CountryLiquidityNode = {
      ...baseTwin,
      id: 'high-inflation',
      tenYearYieldPct: 12.0,
      realMacro: {
        gdpGrowthPct: 2.2,
        gdpYear: '2025',
        inflationPct: 11.0,
        inflationYear: '2025',
        indexName: 'TwinA',
        indexSymbol: 'TA',
        indexPrice: 100,
        indexChange1dPct: 0,
        indexChange3mPct: 0,
      },
    };

    // Twin B: ดอกเบี้ยพันธบัตร 5% แต่เงินเฟ้อ CPI ต่ำ 1% (Real Yield = +4.0%)
    const healthyRealYieldTwin: CountryLiquidityNode = {
      ...baseTwin,
      id: 'healthy-real-yield',
      tenYearYieldPct: 5.0,
      realMacro: {
        gdpGrowthPct: 2.2,
        gdpYear: '2025',
        inflationPct: 1.0,
        inflationYear: '2025',
        indexName: 'TwinB',
        indexSymbol: 'TB',
        indexPrice: 100,
        indexChange1dPct: 0,
        indexChange3mPct: 0,
      },
    };

    const forecasts = computeAllNodeForecasts(
      [highInflationTwin, healthyRealYieldTwin],
      DEFAULT_LIVE_COMPASS,
      '12M'
    );

    expect(forecasts['healthy-real-yield'].inflowProbabilityPct).toBeGreaterThan(
      forecasts['high-inflation'].inflowProbabilityPct
    );
  });

  it('5. ช่วงความเชื่อมั่นทางสถิติ (Confidence Interval) ต้องขยายกว้างขึ้นตามระยะเวลา 1M -> 12M', () => {
    const f1 = computeAllNodeForecasts(BASE_CURRENT_NODES, DEFAULT_LIVE_COMPASS, '1M')['th'];
    const f3 = computeAllNodeForecasts(BASE_CURRENT_NODES, DEFAULT_LIVE_COMPASS, '3M')['th'];
    const f6 = computeAllNodeForecasts(BASE_CURRENT_NODES, DEFAULT_LIVE_COMPASS, '6M')['th'];
    const f12 = computeAllNodeForecasts(BASE_CURRENT_NODES, DEFAULT_LIVE_COMPASS, '12M')['th'];

    const width = (ci: [number, number]) => ci[1] - ci[0];
    expect(width(f3.confidenceIntervalPct)).toBeGreaterThan(width(f1.confidenceIntervalPct));
    expect(width(f6.confidenceIntervalPct)).toBeGreaterThan(width(f3.confidenceIntervalPct));
    expect(width(f12.confidenceIntervalPct)).toBeGreaterThan(width(f6.confidenceIntervalPct));

    for (const f of [f1, f3, f6, f12]) {
      expect(f.confidenceIntervalPct[0]).toBeLessThanOrEqual(f.inflowProbabilityPct);
      expect(f.confidenceIntervalPct[1]).toBeGreaterThanOrEqual(f.inflowProbabilityPct);
    }
  });

  it('6. ไฟล์แคช FRED/IMF/WorldBank และสมุดบันทึก Forward-Testing ต้องครบ 14 ตลาด ไม่มี GDP/CPI ว่าง และบันทึก indexSymbol ครบ', () => {
    expect(snapshotJson.globalM2TrillionUsd).toBeGreaterThan(80);
    expect(Object.keys(snapshotJson.countries).length).toBe(14);

    // ทุกตลาดทั้ง 14 แห่ง (รวมไทย ยูโรโซน เกาหลี/ไต้หวัน ออสฯ/แคนาดา) ต้องมีทั้ง GDP, CPI, 10Y Yield และ M2 ($T) ครบไม่เป็น null
    for (const [, c] of Object.entries(snapshotJson.countries)) {
      expect(c.gdpGrowthPct).not.toBeNull();
      expect(c.inflationPct).not.toBeNull();
      expect(typeof c.tenYearYieldPct).toBe('number');
      expect(typeof c.realM2TrillionUsd).toBe('number');
    }

    // ตรวจสมดุล M2 ($T) เทียบสัดส่วน (%) ด้วย reconcileNodeM2Shares
    const testNodes = BASE_CURRENT_NODES.map((n) => ({
      ...n,
      m2AmountTrillionUsd:
        n.id === 'global-digital'
          ? 3.25
          : (snapshotJson.countries as Record<string, { realM2TrillionUsd: number }>)[n.id]
              ?.realM2TrillionUsd ?? n.m2AmountTrillionUsd,
    }));
    const reconciled = reconcileNodeM2Shares(testNodes);
    const shareTotal = reconciled.nodes.reduce((s, n) => s + n.globalM2SharePct, 0);
    expect(shareTotal).toBeCloseTo(100.0, 1);

    const usNode = reconciled.nodes.find((n) => n.id === 'us')!;
    const expectedUsPct = (usNode.m2AmountTrillionUsd / reconciled.totalM2TrillionUsd) * 100;
    expect(Math.abs(usNode.globalM2SharePct - expectedUsPct)).toBeLessThanOrEqual(0.2);

    // ตรวจว่า Cohort ล่าสุดใน Forward-Test Ledger บันทึก indexSymbol ป้องกันบั๊กสลับดัชนีแล้ว
    expect(Array.isArray(historyJson.cohorts)).toBe(true);
    expect(historyJson.totalCohortsLogged).toBeGreaterThanOrEqual(1);
    const latestCohort = historyJson.cohorts[historyJson.cohorts.length - 1] as {
      signals: Record<string, { indexSymbol?: string }>;
    };
    expect(typeof latestCohort.signals.th.indexSymbol).toBe('string');

    const alerts = detectLiquidityAnomalies(BASE_CURRENT_NODES, DEFAULT_LIVE_COMPASS);
    expect(Array.isArray(alerts)).toBe(true);
    expect(alerts.length).toBeGreaterThan(0);
  });

  it('7. Highlight for Now ต้องสรุปภูมิภาคไหลเข้า > ไหลออก และสรุปโฟกัสประเทศไทยได้อย่างถูกต้อง', () => {
    const forecasts = computeAllNodeForecasts(BASE_CURRENT_NODES, DEFAULT_LIVE_COMPASS, 'NOW');
    const highlight = buildExecutiveHighlight(
      BASE_CURRENT_NODES,
      DEFAULT_LIVE_COMPASS,
      forecasts,
      'NOW',
      false,
      '2026 Q4'
    );

    expect(highlight.headlineTh.length).toBeGreaterThan(20);
    expect(highlight.topInflows.length).toBe(2);
    expect(highlight.topOutflows.length).toBe(2);
    expect(highlight.topInflows[0].prob).toBeGreaterThan(highlight.topOutflows[0].prob);
    expect(highlight.hottestGlobalAsset.avgFlow).toBeGreaterThanOrEqual(
      highlight.weakestGlobalAsset.avgFlow
    );
    expect(highlight.thailandSummary).not.toBeNull();
  });

  it('8. กราฟแนวโน้ม 5 ช่วงเวลา (NOW -> 12M) ต้องคำนวณครบทุกจุดและระบบกันป้ายชื่อทับกันทำงานถูกต้อง', () => {
    expect(ORDERED_HORIZONS).toEqual(['NOW', '1M', '3M', '6M', '12M']);

    const adjustedYs = resolveNonOverlappingY(
      [
        { id: 'cash', y: 100 },
        { id: 'bonds', y: 102 },
        { id: 'gold', y: 103 },
      ],
      20,
      180,
      14
    );

    expect(Math.abs(adjustedYs.bonds - adjustedYs.cash)).toBeGreaterThanOrEqual(14);
    expect(Math.abs(adjustedYs.gold - adjustedYs.bonds)).toBeGreaterThanOrEqual(14);
  });

  it('9. ข้อมูลกลุ่มย่อย (Sub-Sectors) ของหุ้นไทย สหรัฐฯ พันธบัตร ทองคำ และคริปโต ต้องเรียงลำดับตาม Flow Score จากมากไปน้อยถูกต้อง', () => {
    const subs = snapshotJson.subSectors;
    expect(subs).toBeDefined();
    expect(subs.countryEquities.th.length).toBeGreaterThanOrEqual(5);
    expect(subs.countryEquities.us.length).toBeGreaterThanOrEqual(5);
    expect(subs.thaiRealEstate.length).toBeGreaterThanOrEqual(4);
    expect(subs.globalAssets.bonds.length).toBeGreaterThanOrEqual(4);
    expect(subs.globalAssets.gold.length).toBeGreaterThanOrEqual(4);
    expect(subs.globalAssets.crypto.length).toBeGreaterThanOrEqual(4);

    // ตรวจสอบการเรียงลำดับจาก Flow Score สูงสุด -> ต่ำสุด
    const thEquities = subs.countryEquities.th;
    for (let i = 1; i < thEquities.length; i++) {
      expect(thEquities[i - 1].flowScore).toBeGreaterThanOrEqual(thEquities[i].flowScore);
    }

    // ตรวจสอบกลุ่มย่อยของ 3 โหนดใหม่ (เกาหลี/ไต้หวัน, ออสฯ/แคนาดา, แอฟริกาใต้)
    expect(subs.countryEquities['kr-tw'].length).toBeGreaterThanOrEqual(4);
    expect(subs.countryEquities['au-ca'].length).toBeGreaterThanOrEqual(4);
    expect(subs.countryEquities.za.length).toBeGreaterThanOrEqual(4);
  });

  it('10. ตัวกรองกลุ่มขั้วอำนาจ (ASEAN, BRICS+, G7) ต้องจับคู่ประเทศถูกต้องโดยไม่นับ M2 ซ้ำ', () => {
    const aseanIds = BASE_CURRENT_NODES.filter((n) => nodeMatchesRegionFilter(n, 'ASEAN')).map((n) => n.id);
    const bricsIds = BASE_CURRENT_NODES.filter((n) => nodeMatchesRegionFilter(n, 'BRICS')).map((n) => n.id);
    const g7Ids = BASE_CURRENT_NODES.filter((n) => nodeMatchesRegionFilter(n, 'G7')).map((n) => n.id);

    expect(aseanIds.sort()).toEqual(['asean', 'th']);
    expect(bricsIds.sort()).toEqual(['cn', 'in', 'latam', 'me', 'za']);
    expect(g7Ids.sort()).toEqual(['au-ca', 'eu', 'jp', 'uk', 'us']);

    const aseanNode = BASE_CURRENT_NODES.find((n) => n.id === 'asean')!;
    expect(getShortCountryName(aseanNode)).toBe('สิงคโปร์/อาเซียน');
  });
});
