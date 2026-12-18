import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  TrendingUp,
  TrendingDown,
  Award,
  ChevronDown,
  ChevronUp,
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
          ? 'ระยะสั้นพักเงินสด/ทองคำ แต่ 6M มีโอกาสฟื้นตัว'
          : th6M.inflowProbabilityPct >= 56
          ? 'โมเมนตัมฟื้นตัว จับตาสินทรัพย์รับเงินไหลเข้า'
          : 'เน้นถือสินทรัพย์ปลอดภัยและกระจายไปตลาดเติบโต';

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
    ? `ช่วง ${periodLabel}`
    : horizon === 'NOW'
    ? 'สรุปตอนนี้'
    : `แนวโน้ม ${horizon}`;

  const winnerNames = topInflows.map((x) => getShortCountryName(x.node)).join(' & ');
  const loserNames = topOutflows.map((x) => getShortCountryName(x.node)).join(' / ');
  const hotAssetName = ASSET_META[hottestGlobalAsset.assetClass].labelTh;

  const liquidityTone =
    compass.globalM2YoYPct >= 3
      ? `M2 โลกสูง ($${compass.globalM2TrillionUsd.toFixed(1)}T, +${compass.globalM2YoYPct}%)`
      : compass.globalM2YoYPct < 0
      ? `สภาพคล่องโลกหดตัว ($${compass.globalM2TrillionUsd.toFixed(1)}T)`
      : `สภาพคล่องโลกทรงตัว ($${compass.globalM2TrillionUsd.toFixed(1)}T)`;

  const headlineTh = `${timePrefix}: ${liquidityTone} เงินไหลออกจาก ${loserNames} เข้าสู่ ${winnerNames} โดยมี "${hotAssetName}" เด่นที่สุด`;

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
  const [showHeadline, setShowHeadline] = useState(false);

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
    <section className="shrink-0 border-b border-slate-800/80 bg-gradient-to-r from-slate-950 via-cyan-950/20 to-slate-950 px-3 py-1.5">
      <div className="mx-auto max-w-[1680px]">
        {/* แถวเดียวกะทัดรัด: Highlight 4 ประเด็นสำคัญจบในบรรทัดเดียว */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-extrabold text-cyan-300">
              <Sparkles className="h-3 w-3 text-cyan-400" />
              <span>HIGHLIGHT</span>
            </span>

            {/* 1. ไหลเข้าเด่นสุด */}
            <div className="flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-950/25 px-2 py-0.5">
              <TrendingUp className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-300 font-semibold">เข้าแรง:</span>
              {highlight.topInflows.map((item) => (
                <button
                  key={item.node.id}
                  type="button"
                  onClick={() => onSelectNode(item.node.id)}
                  className="inline-flex items-center gap-1 rounded bg-slate-900/90 px-1.5 py-0.2 font-bold text-white hover:bg-slate-800"
                >
                  <CountryFlag nodeId={item.node.id} />
                  <span>{getShortCountryName(item.node)}</span>
                  <span className="text-emerald-400">{item.prob}%</span>
                </button>
              ))}
            </div>

            {/* 2. ไหลออก */}
            <div className="flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-950/20 px-2 py-0.5">
              <TrendingDown className="h-3 w-3 text-rose-400" />
              <span className="text-rose-300 font-semibold">ออก:</span>
              {highlight.topOutflows.map((item) => (
                <button
                  key={item.node.id}
                  type="button"
                  onClick={() => onSelectNode(item.node.id)}
                  className="inline-flex items-center gap-1 rounded bg-slate-900/90 px-1.5 py-0.2 font-bold text-white hover:bg-slate-800"
                >
                  <CountryFlag nodeId={item.node.id} />
                  <span>{getShortCountryName(item.node)}</span>
                  <span className="text-rose-400">{item.prob}%</span>
                </button>
              ))}
            </div>

            {/* 3. สินทรัพย์โลก */}
            <div className="hidden lg:flex items-center gap-1 rounded-lg border border-amber-500/25 bg-amber-950/20 px-2 py-0.5">
              <Award className="h-3 w-3 text-amber-400" />
              <button
                type="button"
                onClick={() => onSelectAssetFilter(highlight.hottestGlobalAsset.assetClass)}
                className="font-bold text-amber-200 hover:underline"
              >
                เด่น: {hotMeta.emoji} {hotMeta.shortTh}
              </button>
              <span className="text-slate-600">|</span>
              <button
                type="button"
                onClick={() => onSelectAssetFilter(highlight.weakestGlobalAsset.assetClass)}
                className="text-slate-400 hover:text-slate-200"
              >
                อ่อนแอ: {weakMeta.emoji} {weakMeta.shortTh}
              </button>
            </div>

            {/* 4. โฟกัสไทย */}
            {highlight.thailandSummary && (
              <button
                type="button"
                onClick={() => onSelectNode('th')}
                className="flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-950/30 px-2 py-0.5 font-semibold text-white hover:border-cyan-400"
              >
                <CountryFlag nodeId="th" />
                <span>
                  ไทย{' '}
                  <strong
                    className={
                      highlight.thailandSummary.nowProb >= 50
                        ? 'text-emerald-300'
                        : 'text-rose-300'
                    }
                  >
                    {highlight.thailandSummary.nowProb}%
                  </strong>
                  {' → 6M '}
                  <strong className="text-cyan-300">
                    {highlight.thailandSummary.sixMonthProb}%
                  </strong>{' '}
                  ({ASSET_META[highlight.thailandSummary.sixMonthTopAsset].emoji})
                </span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowHeadline((v) => !v)}
            className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-cyan-300 hover:text-white"
          >
            <span>{showHeadline ? 'ย่อข้อความ' : 'อ่านสรุปเต็ม'}</span>
            {showHeadline ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>

        {showHeadline && (
          <p className="mt-1.5 rounded-lg border border-cyan-500/20 bg-slate-900/80 px-3 py-1.5 text-xs text-slate-200">
            {highlight.headlineTh}
          </p>
        )}
      </div>
    </section>
  );
};
