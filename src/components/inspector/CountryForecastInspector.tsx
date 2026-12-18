import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Trophy,
  ChevronDown,
  ChevronUp,
  TrendingUp,
} from 'lucide-react';
import {
  CountryLiquidityNode,
  ForecastHorizon,
  ForecastPrediction,
  GlobalMacroCompass,
} from '../../types/liquidity';
import { ASSET_META, CYCLE_META } from '../../utils/colorScale';
import { getShortCountryName } from '../../utils/formatters';
import { CountryFlag } from '../common/CountryFlag';
import {
  AssetForecastTrendChart,
  ORDERED_HORIZONS,
} from './AssetForecastTrendChart';

interface CountryForecastInspectorProps {
  node: CountryLiquidityNode;
  allNodes: CountryLiquidityNode[];
  forecastsAllHorizons: Record<ForecastHorizon, Record<string, ForecastPrediction>>;
  compass: GlobalMacroCompass;
  horizon: ForecastHorizon;
  isHistoricalMode: boolean;
  onChangeHorizon: (h: ForecastHorizon) => void;
  onSelectNode: (nodeId: string) => void;
}

const HORIZON_BUTTONS: Array<{ id: ForecastHorizon; labelTh: string }> = [
  { id: 'NOW', labelTh: 'ตอนนี้' },
  { id: '1M', labelTh: '1 เดือน' },
  { id: '3M', labelTh: '3 เดือน' },
  { id: '6M', labelTh: '6 เดือน' },
  { id: '12M', labelTh: '12 เดือน' },
];

export const CountryForecastInspector: React.FC<CountryForecastInspectorProps> = ({
  node,
  allNodes,
  forecastsAllHorizons,
  compass,
  horizon,
  isHistoricalMode,
  onChangeHorizon,
  onSelectNode,
}) => {
  const [panelTab, setPanelTab] = useState<'single' | 'ranking'>('single');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const forecastsByNode = forecastsAllHorizons[horizon];
  const activeForecast = forecastsByNode[node.id];

  const nodeTrajectory = useMemo(() => {
    const out = {} as Record<ForecastHorizon, ForecastPrediction>;
    ORDERED_HORIZONS.forEach((h) => {
      out[h] = forecastsAllHorizons[h][node.id];
    });
    return out;
  }, [forecastsAllHorizons, node.id]);

  const rankedCountries = useMemo(
    () =>
      allNodes
        .map((n) => ({
          node: n,
          forecast: forecastsByNode[n.id],
        }))
        .filter(
          (item): item is { node: CountryLiquidityNode; forecast: ForecastPrediction } =>
            Boolean(item.forecast)
        )
        .sort((a, b) => b.forecast.inflowProbabilityPct - a.forecast.inflowProbabilityPct),
    [allNodes, forecastsByNode]
  );

  const orderedPickerNodes = useMemo(() => {
    const th = allNodes.find((n) => n.id === 'th');
    const others = allNodes.filter((n) => n.id !== 'th');
    return th ? [th, ...others] : allNodes;
  }, [allNodes]);

  const cycleMeta = CYCLE_META[node.cyclePhase];
  const prob = activeForecast.inflowProbabilityPct;
  const topAssetMeta = ASSET_META[activeForecast.projectedTopAsset];

  return (
    <aside className="flex h-full min-h-0 flex-col gap-2">
      {/* แท็บสลับโหมดกะทัดรัด */}
      <div className="grid shrink-0 grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-900/90 p-1 shadow">
        <button
          type="button"
          onClick={() => setPanelTab('single')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
            panelTab === 'single'
              ? 'bg-cyan-500 text-slate-950 shadow'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <TrendingUp className="h-3.5 w-3.5" />
          <span>กราฟทำนายรายประเทศ</span>
        </button>
        <button
          type="button"
          onClick={() => setPanelTab('ranking')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
            panelTab === 'ranking'
              ? 'bg-cyan-500 text-slate-950 shadow'
              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <Trophy className="h-3.5 w-3.5" />
          <span>เทียบทุกประเทศ ({allNodes.length})</span>
        </button>
      </div>

      {panelTab === 'single' ? (
        <div className="flex flex-1 min-h-0 flex-col overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900/85 p-2.5 shadow-xl">
          {/* ปุ่มธงชาติเลือกประเทศทั้ง 15 แห่งแบบตาราง 5x3 กะทัดรัด (รองรับทั้งจอ 1366x768 และ 1440x860) */}
          <div className="grid grid-cols-5 gap-1">
            {orderedPickerNodes.map((n) => {
              const active = n.id === node.id;
              const shortLabel = getShortCountryName(n);
              return (
                <button
                  key={n.id}
                  type="button"
                  title={`${n.nameTh} ($${n.m2AmountTrillionUsd}T • M2 ${n.globalM2SharePct}%)`}
                  onClick={() => onSelectNode(n.id)}
                  className={`inline-flex min-w-0 items-center gap-1 rounded-md border px-1 py-0.5 text-[9.5px] font-semibold transition ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/25 text-white'
                      : 'border-slate-800 bg-slate-950/75 text-slate-300 hover:border-slate-600 hover:text-white'
                  }`}
                >
                  <CountryFlag nodeId={n.id} />
                  <span className="truncate">{shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* กล่องสรุปประเทศแบบกระชับ บรรทัดเดียวจบ */}
          <div className="mt-1.5 rounded-xl border border-slate-700/80 bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950/30 px-2.5 py-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span
                  className={`text-xl font-black ${
                    prob >= 56
                      ? 'text-emerald-400'
                      : prob >= 46
                      ? 'text-cyan-300'
                      : 'text-rose-400'
                  }`}
                >
                  {prob}%
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    prob >= 56
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : prob >= 46
                      ? 'bg-cyan-500/15 text-cyan-200'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {prob >= 56 ? 'ไหลเข้าสุทธิ' : prob >= 46 ? 'ทรงตัว' : 'ไหลออกสุทธิ'}
                </span>
              </div>

              <div className="text-right text-[11px] font-bold text-white">
                <span className="text-slate-400 font-normal">เป้าหลัก: </span>
                {topAssetMeta.emoji} {topAssetMeta.shortTh}
              </div>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
              <span
                className={`rounded border px-1.5 py-0.2 font-semibold ${cycleMeta.badgeBg} ${cycleMeta.badgeText} ${cycleMeta.borderColor}`}
              >
                {cycleMeta.labelTh}
              </span>
              {node.id === 'th' && compass.usdThbRate && (
                <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.2 text-slate-300">
                  บาท <strong className="text-emerald-300">{compass.usdThbRate}</strong>
                </span>
              )}
              {node.realMacro && (
                <span className="rounded border border-emerald-500/30 bg-emerald-950/40 px-1.5 py-0.2 text-emerald-200">
                  GDP{' '}
                  {node.realMacro.gdpGrowthPct != null
                    ? `${node.realMacro.gdpGrowthPct > 0 ? '+' : ''}${node.realMacro.gdpGrowthPct}%`
                    : '-'}{' '}
                  • CPI {node.realMacro.inflationPct != null ? `${node.realMacro.inflationPct}%` : '-'}
                  {node.realMacro.indexChange3mPct != null && (
                    <>
                      {' '}•{' '}
                      <strong
                        className={
                          node.realMacro.indexChange3mPct >= 0
                            ? 'text-emerald-300'
                            : 'text-rose-300'
                        }
                      >
                        {node.realMacro.indexChange3mPct >= 0
                          ? `+${node.realMacro.indexChange3mPct}%`
                          : `${node.realMacro.indexChange3mPct}%`}
                      </strong>
                    </>
                  )}
                </span>
              )}
            </div>
          </div>

          {/* กราฟเส้นแนวโน้ม + 6 ปุ่มสินทรัพย์ + Top 3 กลุ่มย่อย */}
          <AssetForecastTrendChart
            node={node}
            trajectoryByHorizon={nodeTrajectory}
            activeHorizon={horizon}
            isHistoricalMode={isHistoricalMode}
            onSelectHorizon={onChangeHorizon}
          />

          {/* ข้อมูลเชิงลึกพับเก็บได้ */}
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="mt-2 flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-[11px] font-medium text-slate-400 hover:text-slate-200"
          >
            <span>
              ข้อมูลเชิงลึก & ความสอดคล้องโมเดล (
              {horizon === '1M' && compass.forwardTestSummary?.realizedWinRate1MPct != null
                ? `วัดผลจริง ${compass.forwardTestSummary.realizedWinRate1MPct}%`
                : horizon === '3M' && compass.forwardTestSummary?.realizedWinRate3MPct != null
                ? `วัดผลจริง ${compass.forwardTestSummary.realizedWinRate3MPct}%`
                : `จำลอง 28 ไตรมาส ${activeForecast.backtestWinRatePct}%`}
              )
            </span>
            {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {showAdvanced && (
            <div className="mt-1.5 space-y-1 rounded-xl border border-slate-800 bg-slate-950/90 p-2.5 text-[11px] text-slate-400">
              <div className="text-slate-200">{activeForecast.rationaleTh}</div>
              <div>
                • ช่วงความเชื่อมั่น:{' '}
                <strong className="text-slate-200">
                  {activeForecast.confidenceIntervalPct[0]}% –{' '}
                  {activeForecast.confidenceIntervalPct[1]}%
                </strong>
              </div>
              {activeForecast.driversTh.map((d, i) => (
                <div key={i}>• {d}</div>
              ))}
              {compass.forwardTestSummary && (
                <div className="text-cyan-300/90">
                  • สมุดบันทึกวัดผลจริง (Forward-Test): สะสมแล้ว{' '}
                  <strong>{compass.forwardTestSummary.totalCohortsLogged} สัปดาห์</strong>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* แท็บจัดอันดับเปรียบเทียบทุกประเทศทั่วโลก */
        <div className="flex flex-1 min-h-0 flex-col rounded-2xl border border-slate-800 bg-slate-900/85 p-3 shadow-xl">
          <div className="mb-2 shrink-0 rounded-xl border border-slate-800 bg-slate-950/80 p-1.5">
            <div className="mb-1 flex items-center justify-between px-1 text-[10.5px]">
              <span className="flex items-center gap-1 font-bold text-slate-300">
                <Sparkles className="h-3 w-3 text-cyan-400" />
                <span>จัดอันดับสมดุล 12 ภูมิภาค:</span>
              </span>
              <span className="font-semibold text-cyan-300">
                {horizon === 'NOW' ? 'ปัจจุบัน' : `อีก ${horizon}`}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {HORIZON_BUTTONS.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onChangeHorizon(h.id)}
                  className={`rounded-md py-1 text-[11px] font-bold transition ${
                    horizon === h.id
                      ? 'bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {h.labelTh}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-2 grid shrink-0 grid-cols-3 gap-1 text-center text-[10.5px] font-bold">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 py-1 text-emerald-300">
              ไหลเข้า {rankedCountries.filter((x) => x.forecast.inflowProbabilityPct >= 56).length}
            </div>
            <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 py-1 text-cyan-200">
              ทรงตัว{' '}
              {
                rankedCountries.filter(
                  (x) =>
                    x.forecast.inflowProbabilityPct >= 46 &&
                    x.forecast.inflowProbabilityPct < 56
                ).length
              }
            </div>
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 py-1 text-rose-300">
              ไหลออก {rankedCountries.filter((x) => x.forecast.inflowProbabilityPct < 46).length}
            </div>
          </div>

          <div className="flex-1 min-h-0 space-y-1.5 overflow-y-auto pr-1">
            {rankedCountries.map(({ node: itemNode, forecast }, idx) => {
              const topMeta = ASSET_META[forecast.projectedTopAsset];
              const isCurrent = itemNode.id === node.id;
              const p = forecast.inflowProbabilityPct;

              return (
                <button
                  key={itemNode.id}
                  type="button"
                  onClick={() => {
                    onSelectNode(itemNode.id);
                    setPanelTab('single');
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left transition ${
                    isCurrent
                      ? 'border-cyan-400 bg-cyan-950/40'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-900'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                        p >= 56
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : p >= 46
                          ? 'bg-slate-800 text-cyan-200'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <CountryFlag nodeId={itemNode.id} />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">
                        {itemNode.nameTh}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        เป้าหลัก: {topMeta.emoji} {topMeta.shortTh}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`ml-2 shrink-0 text-sm font-black ${
                      p >= 56 ? 'text-emerald-400' : p >= 46 ? 'text-cyan-300' : 'text-rose-400'
                    }`}
                  >
                    {p}%
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
};
