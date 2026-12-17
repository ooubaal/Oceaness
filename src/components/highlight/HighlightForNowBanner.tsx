import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  TrendingUp,
  TrendingDown,
  Award,
  ChevronUp,
  ChevronDown,
  Compass,
} from 'lucide-react';
import {
  AssetClassId,
  CountryLiquidityNode,
  ForecastHorizon,
  ForecastPrediction,
  GlobalMacroCompass,
} from '../../types/liquidity';
import { ASSET_META } from '../../utils/colorScale';
import { computeAllNodeForecasts } from '../../utils/probabilityEngine';
import { getShortCountryName } from '../../utils/formatters';
import { CountryFlag } from '../common/CountryFlag';

interface HighlightForNowBannerProps {
  nodes: CountryLiquidityNode[];
  compass: GlobalMacroCompass;
  forecastsCurrentView: Record<string, ForecastPrediction>;
  horizon: ForecastHorizon;
  isHistoricalMode: boolean;
  periodLabel: string;
  onSelectNode: (nodeId: string) => void;
  onSelectAssetFilter: (asset: AssetClassId | 'ALL') => void;
}

export interface ExecutiveHighlightData {
  headlineTh: string;
  topInflows: Array<{ node: CountryLiquidityNode; prob: number; topAsset: AssetClassId }>;
  topOutflows: Array<{ node: CountryLiquidityNode; prob: number }>;
  hottestGlobalAsset: { assetClass: AssetClassId; avgFlow: number };
  weakestGlobalAsset: { assetClass: AssetClassId; avgFlow: number };
  thailandSummary: {
    nowProb: number;
    sixMonthProb: number;
    nowTopAsset: AssetClassId;
    sixMonthTopAsset: AssetClassId;
    actionHintTh: string;
  } | null;
}

export function buildExecutiveHighlight(
  nodes: CountryLiquidityNode[],
  compass: GlobalMacroCompass,
  forecastsActive: Record<string, ForecastPrediction>,
  horizon: ForecastHorizon,
  isHistoricalMode: boolean,
  periodLabel: string
): ExecutiveHighlightData {
  const ranked = nodes
    .map((n) => ({
      node: n,
      pred: forecastsActive[n.id],
    }))
    .filter((x): x is { node: CountryLiquidityNode; pred: ForecastPrediction } => Boolean(x.pred))
    .sort((a, b) => b.pred.inflowProbabilityPct - a.pred.inflowProbabilityPct);

  const topInflows = ranked.slice(0, 2).map((x) => ({
    node: x.node,
    prob: x.pred.inflowProbabilityPct,
    topAsset: x.pred.projectedTopAsset,
  }));

  const topOutflows = [...ranked]
    .reverse()
    .slice(0, 2)
    .map((x) => ({
      node: x.node,
      prob: x.pred.inflowProbabilityPct,
    }));

  // คำนวณสินทรัพย์ที่กระแสเงินไหลเข้าแรงสุด vs ไหลออกแรงสุดในระดับโลก (ถ่วงน้ำหนักตาม M2)
  const assetFlowTotals: Record<AssetClassId, number> = {
    equities: 0,
    bonds: 0,
    cash: 0,
    gold: 0,
    realestate: 0,
    crypto: 0,
  };

  nodes.forEach((n) => {
    const w = n.globalM2SharePct / 100;
    const pred = forecastsActive[n.id];
    (Object.keys(assetFlowTotals) as AssetClassId[]).forEach((aid) => {
      const flow =
        horizon === 'NOW'
          ? n.assets.find((a) => a.assetClass === aid)?.flowScore ?? 0
          : pred?.projectedAssetFlows?.[aid] ?? 0;
      assetFlowTotals[aid] += flow * w;
    });
  });

  const sortedGlobalAssets = (Object.keys(assetFlowTotals) as AssetClassId[])
    .map((assetClass) => ({
      assetClass,
      avgFlow: Math.round(assetFlowTotals[assetClass]),
    }))
    .sort((a, b) => b.avgFlow - a.avgFlow);

  const hottestGlobalAsset = sortedGlobalAssets[0];
  const weakestGlobalAsset = sortedGlobalAssets[sortedGlobalAssets.length - 1];

  // สรุปเฉพาะสำหรับประเทศไทย (เทียบสถานะปัจจุบัน -> แนวโน้มอีก 6 เดือน)
  const thNode = nodes.find((n) => n.id === 'th');
  let thailandSummary: ExecutiveHighlightData['thailandSummary'] = null;
  if (thNode) {
    const nowMap =
      horizon === 'NOW' ? forecastsActive : computeAllNodeForecasts(nodes, compass, 'NOW');
    const sixMonthMap =
      horizon === '6M' ? forecastsActive : computeAllNodeForecasts(nodes, compass, '6M');

    const thNow = nowMap['th'];
    const th6M = sixMonthMap['th'];
    if (thNow && th6M) {
      const actionHintTh =
        thNow.inflowProbabilityPct < 46 && th6M.inflowProbabilityPct >= 54
          ? 'ระยะสั้นเงินยังพักในเงินสด/ทองคำ แต่ระยะ 6 เดือนมีโอกาสฟื้นตัวชัดขึ้น'
          : th6M.inflowProbabilityPct >= 56
          ? 'โมเมนตัมกำลังฟื้นตัว เน้นสะสมสินทรัพย์เป้าหมายรับกระแสเงินไหลเข้า'
          : 'เน้นถือสินทรัพย์ปลอดภัยและกระจายพอร์ตไปตลาดโลกที่เงินไหลเข้าแรง';

      thailandSummary = {
        nowProb: thNow.inflowProbabilityPct,
        sixMonthProb: th6M.inflowProbabilityPct,
        nowTopAsset: thNow.projectedTopAsset,
        sixMonthTopAsset: th6M.projectedTopAsset,
        actionHintTh,
      };
    }
  }

  const timePrefix = isHistoricalMode
    ? `สรุปภาพรวมช่วง ${periodLabel}`
    : horizon === 'NOW'
    ? 'สรุปสั้นที่สุดตอนนี้'
    : `สรุปแนวโน้มอีก ${horizon} ข้างหน้า`;

  const winnerNames = topInflows.map((x) => getShortCountryName(x.node)).join(' และ ');
  const loserNames = topOutflows.map((x) => getShortCountryName(x.node)).join(' / ');
  const hotAssetName = ASSET_META[hottestGlobalAsset.assetClass].labelTh;

  const liquidityTone =
    compass.globalM2YoYPct >= 3
      ? `เงินในระบบโลกมีสูง ($${compass.globalM2TrillionUsd.toFixed(1)}T, +${compass.globalM2YoYPct}%)`
      : compass.globalM2YoYPct < 0
      ? `สภาพคล่องโลกกำลังหดตัว ($${compass.globalM2TrillionUsd.toFixed(1)}T, ${compass.globalM2YoYPct}%)`
      : `สภาพคล่องโลกทรงตัว ($${compass.globalM2TrillionUsd.toFixed(1)}T)`;

  const headlineTh = `${timePrefix}: ${liquidityTone} โดยกระแสเงินกำลังไหลออกจาก ${loserNames} มุ่งหน้าเข้าสู่ ${winnerNames} โดยมี "${hotAssetName}" เป็นสินทรัพย์รับเม็ดเงินเด่นที่สุดของโลก`;

  return {
    headlineTh,
    topInflows,
    topOutflows,
    hottestGlobalAsset,
    weakestGlobalAsset,
    thailandSummary,
  };
}

export const HighlightForNowBanner: React.FC<HighlightForNowBannerProps> = ({
  nodes,
  compass,
  forecastsCurrentView,
  horizon,
  isHistoricalMode,
  periodLabel,
  onSelectNode,
  onSelectAssetFilter,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);

  const highlight = useMemo(
    () =>
      buildExecutiveHighlight(
        nodes,
        compass,
        forecastsCurrentView,
        horizon,
        isHistoricalMode,
        periodLabel
      ),
    [nodes, compass, forecastsCurrentView, horizon, isHistoricalMode, periodLabel]
  );

  const hotMeta = ASSET_META[highlight.hottestGlobalAsset.assetClass];
  const weakMeta = ASSET_META[highlight.weakestGlobalAsset.assetClass];

  return (
    <section className="mx-auto max-w-[1480px] px-4 pt-3">
      <div className="overflow-hidden rounded-2xl border border-cyan-500/35 bg-gradient-to-r from-slate-900/95 via-cyan-950/25 to-slate-900/95 shadow-xl">
        {/* แถบหัวข้อสรุปบรรทัดเดียว (อ่านจบใน 5 วินาที + ปุ่มพับเก็บได้) */}
        <div className="flex items-start justify-between gap-3 px-4 py-3 sm:items-center">
          <div className="flex flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2.5">
            <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide text-cyan-300">
              <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
              <span>HIGHLIGHT FOR NOW</span>
            </span>
            <p className="text-xs font-medium leading-relaxed text-slate-100 sm:text-[13px]">
              {highlight.headlineTh}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/70 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-cyan-500/50 hover:text-white"
          >
            <span>{isExpanded ? 'ซ่อนการ์ดสรุป' : 'ดูการ์ดสรุป 4 ข้อ'}</span>
            {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* 4 การ์ดสรุปเข้าใจง่าย: เงินเข้าไหน | เงินออกจากไหน | สินทรัพย์เด่นโลก | สรุปสำหรับคนไทย */}
        {isExpanded && (
          <div className="grid grid-cols-1 gap-2.5 border-t border-slate-800/80 bg-slate-950/45 px-4 py-3 sm:grid-cols-2 xl:grid-cols-4">
            {/* 1. เงินกำลังไหลเข้าที่ไหนแรงสุด */}
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/15 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                <TrendingUp className="h-3.5 w-3.5" />
                <span>1. เป้าหมายเงินไหลเข้าอันดับต้น</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {highlight.topInflows.map((item) => (
                  <button
                    key={item.node.id}
                    type="button"
                    onClick={() => onSelectNode(item.node.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-slate-900/90 px-2.5 py-1 text-xs font-bold text-white transition hover:border-emerald-400 hover:bg-slate-800"
                  >
                    <CountryFlag nodeId={item.node.id} />
                    <span>{getShortCountryName(item.node)}</span>
                    <span className="text-emerald-400">{item.prob}%</span>
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">
                คลิกที่ชื่อเพื่อดูสัดส่วนสินทรัพย์ที่รับเม็ดเงิน
              </p>
            </div>

            {/* 2. เงินกำลังไหลออกจากที่ไหน */}
            <div className="rounded-xl border border-rose-500/25 bg-rose-950/15 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-300">
                <TrendingDown className="h-3.5 w-3.5" />
                <span>2. โซนระวังกระแสเงินไหลออก</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {highlight.topOutflows.map((item) => (
                  <button
                    key={item.node.id}
                    type="button"
                    onClick={() => onSelectNode(item.node.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-slate-900/90 px-2.5 py-1 text-xs font-bold text-white transition hover:border-rose-400 hover:bg-slate-800"
                  >
                    <CountryFlag nodeId={item.node.id} />
                    <span>{getShortCountryName(item.node)}</span>
                    <span className="text-rose-400">{item.prob}%</span>
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">
                เสียเปรียบด้านอัตราเติบโตหรือผลตอบแทนแท้จริง
              </p>
            </div>

            {/* 3. สินทรัพย์เด่นสุด vs อ่อนแอสุดของโลก */}
            <div className="rounded-xl border border-amber-500/25 bg-amber-950/15 p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                <Award className="h-3.5 w-3.5" />
                <span>3. สินทรัพย์โลก: เด่นสุด vs อ่อนแอสุด</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectAssetFilter(highlight.hottestGlobalAsset.assetClass)}
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-slate-900/90 px-2.5 py-1 text-xs font-bold text-white transition hover:border-amber-300"
                  title="คลิกเพื่อกรองดูเฉพาะสินทรัพย์นี้บนแผนที่"
                >
                  <span>{hotMeta.emoji}</span>
                  <span>เด่น: {hotMeta.shortTh}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectAssetFilter(highlight.weakestGlobalAsset.assetClass)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/60 px-2 py-1 text-[11px] font-medium text-slate-400 transition hover:text-slate-200"
                  title="คลิกเพื่อกรองดูสินทรัพย์ที่อ่อนแอ"
                >
                  <span>{weakMeta.emoji}</span>
                  <span>อ่อนแอ: {weakMeta.shortTh}</span>
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">
                คลิกปุ่มสินทรัพย์เพื่อกรองแผนที่โลกทันที
              </p>
            </div>

            {/* 4. สรุปเฉพาะสำหรับคนไทย (ตอนนี้ -> อีก 6 เดือน) */}
            {highlight.thailandSummary && (
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/20 p-3">
                <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-cyan-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Compass className="h-3.5 w-3.5" />
                    <span>4. โฟกัสประเทศไทย (ตอนนี้ → 6M)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectNode('th')}
                    className="underline decoration-cyan-400/60 underline-offset-2 hover:text-white"
                  >
                    ดูไทย
                  </button>
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-xs font-bold text-white">
                  <CountryFlag nodeId="th" />
                  <span>
                    ตอนนี้{' '}
                    <strong
                      className={
                        highlight.thailandSummary.nowProb >= 50
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                      }
                    >
                      {highlight.thailandSummary.nowProb}%
                    </strong>
                  </span>
                  <span className="text-slate-500">→</span>
                  <span>
                    อีก 6M{' '}
                    <strong
                      className={
                        highlight.thailandSummary.sixMonthProb >= 54
                          ? 'text-emerald-300'
                          : 'text-cyan-300'
                      }
                    >
                      {highlight.thailandSummary.sixMonthProb}%
                    </strong>{' '}
                    ({ASSET_META[highlight.thailandSummary.sixMonthTopAsset].emoji}{' '}
                    {ASSET_META[highlight.thailandSummary.sixMonthTopAsset].shortTh})
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">
                  {highlight.thailandSummary.actionHintTh}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
