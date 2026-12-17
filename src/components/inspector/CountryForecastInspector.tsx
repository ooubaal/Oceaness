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

  // ดึงข้อมูลพยากรณ์ครบทั้ง 5 ช่วงเวลา (NOW, 1M, 3M, 6M, 12M) ของประเทศที่เลือกสำหรับวาดกราฟเส้น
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
    <aside className="flex flex-col gap-3">
      {/* แท็บสลับโหมด: กราฟทำนายรายประเทศ vs จัดอันดับเปรียบเทียบทุกประเทศ */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-800 bg-slate-900/90 p-1.5 shadow-lg">
        <button
          type="button"
          onClick={() => setPanelTab('single')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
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
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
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
        <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-4 shadow-xl">
          {/* ปุ่มธงชาติเลือกประเทศทั้ง 12 แห่ง (ไม่มี Dropdown) */}
          <div>
            <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-400">
              <span>คลิกเลือกประเทศเพื่อดูกราฟแนวโน้ม ({allNodes.length} แห่ง):</span>
              <span className="inline-flex items-center gap-1.5 text-white">
                <CountryFlag nodeId={node.id} />
                <span>{node.nameTh}</span>
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {orderedPickerNodes.map((n) => {
                const active = n.id === node.id;
                const shortLabel = getShortCountryName(n);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onSelectNode(n.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/25 text-white shadow-sm shadow-cyan-500/20'
                        : 'border-slate-800 bg-slate-950/75 text-slate-300 hover:border-slate-600 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <CountryFlag nodeId={n.id} />
                    <span>{shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* กล่องสรุปสถานะและคำทำนายสั้นกระชับ */}
          <div className="mt-3.5 rounded-2xl border border-slate-700/80 bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950/30 p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium text-slate-400">
                  {horizon === 'NOW'
                    ? `กำลังกระแสเงินใน${node.nameTh} (ตอนนี้)`
                    : `โอกาสเงินไหลเข้า${node.nameTh} (อีก ${horizon})`}
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span
                    className={`text-2xl font-black ${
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
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      prob >= 56
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : prob >= 46
                        ? 'bg-cyan-500/15 text-cyan-200'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {prob >= 56 ? 'เงินไหลเข้าสุทธิ' : prob >= 46 ? 'ทรงตัว / สมดุล' : 'เงินไหลออกสุทธิ'}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-right">
                <div className="text-[10px] text-slate-400">เป้าเงินไหลเข้า</div>
                <div className="mt-0.5 text-xs font-extrabold text-white">
                  {topAssetMeta.emoji} {topAssetMeta.shortTh}
                </div>
              </div>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {activeForecast.rationaleTh}
            </p>

            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10.5px]">
              <span
                className={`rounded-md border px-2 py-0.5 font-semibold ${cycleMeta.badgeBg} ${cycleMeta.badgeText} ${cycleMeta.borderColor}`}
              >
                {cycleMeta.labelTh}
              </span>
              {node.id === 'th' && compass.usdThbRate && (
                <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-300">
                  บาท <strong className="text-emerald-300">{compass.usdThbRate}</strong>
                </span>
              )}
              {node.realMacro && (
                <span className="rounded-md border border-emerald-500/30 bg-emerald-950/40 px-2 py-0.5 text-emerald-200">
                  GDP{' '}
                  {node.realMacro.gdpGrowthPct != null
                    ? `${node.realMacro.gdpGrowthPct > 0 ? '+' : ''}${node.realMacro.gdpGrowthPct}%`
                    : '-'}{' '}
                  • CPI {node.realMacro.inflationPct != null ? `${node.realMacro.inflationPct}%` : '-'}
                  {node.realMacro.indexChange3mPct != null && (
                    <>
                      {' '}• {node.realMacro.indexName}{' '}
                      <strong
                        className={
                          node.realMacro.indexChange3mPct >= 0
                            ? 'text-emerald-300'
                            : 'text-rose-300'
                        }
                      >
                        {node.realMacro.indexChange3mPct >= 0
                          ? `+${node.realMacro.indexChange3mPct}%`
                          : `${node.realMacro.indexChange3mPct}%`}{' '}
                        (3M)
                      </strong>
                    </>
                  )}
                </span>
              )}
            </div>
          </div>

          {/* กราฟเส้นแนวโน้ม ตอนนี้ -> 1M -> 3M -> 6M -> 12M แยกตามสินทรัพย์ */}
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
            className="mt-3 flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs font-medium text-slate-400 hover:text-slate-200"
          >
            <span>
              ข้อมูลเชิงลึก & ความแม่นยำย้อนหลัง (
              {horizon === '1M' && compass.forwardTestSummary?.realizedWinRate1MPct != null
                ? `วัดผลจริง ${compass.forwardTestSummary.realizedWinRate1MPct}%`
                : horizon === '3M' && compass.forwardTestSummary?.realizedWinRate3MPct != null
                ? `วัดผลจริง ${compass.forwardTestSummary.realizedWinRate3MPct}%`
                : `${activeForecast.backtestWinRatePct}%`}
              )
            </span>
            {showAdvanced ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showAdvanced && (
            <div className="mt-2 space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/90 p-3 text-xs text-slate-400">
              <div>
                • ช่วงความเชื่อมั่นทางสถิติ:{' '}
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
                  {compass.forwardTestSummary.evaluatedPredictionsCount > 0
                    ? ` (ตรวจผลจริงแล้ว ${compass.forwardTestSummary.evaluatedPredictionsCount} รายการ)`
                    : ' (จะคำนวณ Win Rate จริงอัตโนมัติเมื่อครบรอบ 1–3 เดือน)'}
                </div>
              )}
              <div className="pt-1 text-[11px] text-amber-300/80">
                * คำนวณจากข้อมูล FRED + World Bank + สถิติวัฏจักรในอดีตเพื่อช่วยวางแผนจัดพอร์ต ไม่ใช่การรับประกันผลตอบแทน
              </div>
            </div>
          )}
        </div>
      ) : (
        /* แท็บจัดอันดับเปรียบเทียบทุกประเทศทั่วโลก */
        <div className="rounded-2xl border border-slate-800 bg-slate-900/85 p-4 shadow-xl">
          {/* ปุ่มเลือกช่วงเวลาเปรียบเทียบทุกประเทศ */}
          <div className="mb-3 rounded-xl border border-slate-800 bg-slate-950/80 p-2">
            <div className="mb-1.5 flex items-center justify-between px-1 text-[11px]">
              <span className="flex items-center gap-1 font-bold text-slate-300">
                <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                <span>เลือกช่วงเวลาจัดอันดับ:</span>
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
                  className={`rounded-lg py-1.5 text-xs font-bold transition ${
                    horizon === h.id
                      ? 'bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {h.labelTh}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-3">
            <h3 className="text-sm font-bold text-white">
              สมดุลกระแสน้ำเงินทุน 12 ภูมิภาค ({horizon === 'NOW' ? 'ปัจจุบัน' : `อีก ${horizon}`})
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-400">
              เงินที่ไหลเข้าภูมิภาคหนึ่ง ต้องไหลออกจากอีกภูมิภาคหนึ่งเสมอ (50% = ทรงตัว)
            </p>
            <div className="mt-2 grid grid-cols-3 gap-1.5 text-center text-[11px] font-bold">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 py-1 text-emerald-300">
                ไหลเข้า {rankedCountries.filter((x) => x.forecast.inflowProbabilityPct >= 56).length} แห่ง
              </div>
              <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 py-1 text-cyan-200">
                ทรงตัว{' '}
                {
                  rankedCountries.filter(
                    (x) =>
                      x.forecast.inflowProbabilityPct >= 46 &&
                      x.forecast.inflowProbabilityPct < 56
                  ).length
                }{' '}
                แห่ง
              </div>
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 py-1 text-rose-300">
                ไหลออก {rankedCountries.filter((x) => x.forecast.inflowProbabilityPct < 46).length} แห่ง
              </div>
            </div>
          </div>

          <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
            {rankedCountries.map(({ node: itemNode, forecast }, idx) => {
              const topMeta = ASSET_META[forecast.projectedTopAsset];
              const isCurrent = itemNode.id === node.id;
              const p = forecast.inflowProbabilityPct;
              const statusText = p >= 56 ? 'ไหลเข้าสุทธิ' : p >= 46 ? 'ทรงตัว' : 'ไหลออกสุทธิ';

              return (
                <button
                  key={itemNode.id}
                  type="button"
                  onClick={() => {
                    onSelectNode(itemNode.id);
                    setPanelTab('single');
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${
                    isCurrent
                      ? 'border-cyan-400 bg-cyan-950/40'
                      : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-900'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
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
                      <div className="text-[11px] text-slate-400">
                        เป้าเงินไหลเข้า: {topMeta.emoji} {topMeta.shortTh}
                      </div>
                    </div>
                  </div>

                  <div className="ml-2 shrink-0 text-right">
                    <div
                      className={`text-sm font-black ${
                        p >= 56 ? 'text-emerald-400' : p >= 46 ? 'text-cyan-300' : 'text-rose-400'
                      }`}
                    >
                      {p}%
                    </div>
                    <div
                      className={`text-[10px] font-semibold ${
                        p >= 56
                          ? 'text-emerald-400/80'
                          : p >= 46
                          ? 'text-slate-400'
                          : 'text-rose-400/80'
                      }`}
                    >
                      {statusText}
                    </div>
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
