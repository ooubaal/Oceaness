import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  AssetClassId,
  CountryLiquidityNode,
  ForecastHorizon,
  ForecastPrediction,
  SubSectorItem,
} from '../../types/liquidity';
import { ASSET_META } from '../../utils/colorScale';
import { getFlowStatusBadge } from '../../utils/probabilityEngine';

export const ORDERED_HORIZONS: ForecastHorizon[] = ['NOW', '1M', '3M', '6M', '12M'];

const HORIZON_SHORT_LABELS: Record<ForecastHorizon, string> = {
  NOW: 'ตอนนี้',
  '1M': '1 เดือน',
  '3M': '3 เดือน',
  '6M': '6 เดือน',
  '12M': '12 เดือน',
};

export interface AssetTrendSeries {
  assetClass: AssetClassId;
  points: number[];
  delta12MPct: number;
  flowAtActiveHorizon: number;
  subSectors: SubSectorItem[];
}

export function resolveNonOverlappingY(
  rawYs: Array<{ id: AssetClassId; y: number }>,
  minY: number,
  maxY: number,
  minGap = 15
): Record<AssetClassId, number> {
  const sorted = [...rawYs].sort((a, b) => a.y - b.y);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].y - sorted[i - 1].y < minGap) {
      sorted[i].y = sorted[i - 1].y + minGap;
    }
  }
  if (sorted.length > 0 && sorted[sorted.length - 1].y > maxY) {
    sorted[sorted.length - 1].y = maxY;
    for (let i = sorted.length - 2; i >= 0; i--) {
      if (sorted[i + 1].y - sorted[i].y < minGap) {
        sorted[i].y = Math.max(minY, sorted[i + 1].y - minGap);
      }
    }
  }
  const out = {} as Record<AssetClassId, number>;
  sorted.forEach((item) => {
    out[item.id] = item.y;
  });
  return out;
}

function buildSmoothSvgPath(coords: Array<{ x: number; y: number }>): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const midX = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${midX} ${p0.y.toFixed(1)}, ${midX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

interface AssetForecastTrendChartProps {
  node: CountryLiquidityNode;
  trajectoryByHorizon: Record<ForecastHorizon, ForecastPrediction>;
  activeHorizon: ForecastHorizon;
  isHistoricalMode?: boolean;
  onSelectHorizon: (h: ForecastHorizon) => void;
}

export const AssetForecastTrendChart: React.FC<AssetForecastTrendChartProps> = ({
  node,
  trajectoryByHorizon,
  activeHorizon,
  isHistoricalMode = false,
  onSelectHorizon,
}) => {
  const [focusedAsset, setFocusedAsset] = useState<AssetClassId | null>(null);
  const [showAllSubSectors, setShowAllSubSectors] = useState(false);
  const [hoveredHorizon, setHoveredHorizon] = useState<ForecastHorizon | null>(null);

  // รีเซ็ตการกางดูครบทุกกลุ่มย่อยเมื่อเปลี่ยนหมวดสินทรัพย์หรือเปลี่ยนประเทศ
  useEffect(() => {
    setShowAllSubSectors(false);
  }, [focusedAsset, node.id]);

  const inspectHorizon = hoveredHorizon ?? activeHorizon;
  const inspectIdx = ORDERED_HORIZONS.indexOf(inspectHorizon);

  const seriesList: AssetTrendSeries[] = useMemo(() => {
    const activePrediction = trajectoryByHorizon[inspectHorizon];
    return node.assets
      .map((a) => {
        const pts = ORDERED_HORIZONS.map((h) => {
          const pred = trajectoryByHorizon[h];
          return pred?.projectedAssetProbabilities[a.assetClass] ?? a.sharePct;
        });
        const maxVal = Math.max(...pts);
        if (maxVal <= 0) return null;
        return {
          assetClass: a.assetClass,
          points: pts,
          delta12MPct: pts[pts.length - 1] - pts[0],
          flowAtActiveHorizon:
            inspectHorizon === 'NOW'
              ? a.flowScore
              : activePrediction?.projectedAssetFlows?.[a.assetClass] ?? a.flowScore,
          subSectors: a.subSectors ?? [],
        };
      })
      .filter((x): x is AssetTrendSeries => x !== null)
      .sort((a, b) => b.points[inspectIdx] - a.points[inspectIdx]);
  }, [node.assets, trajectoryByHorizon, inspectHorizon, inspectIdx]);

  const countryInflowPoints = useMemo(
    () =>
      ORDERED_HORIZONS.map(
        (h) => trajectoryByHorizon[h]?.inflowProbabilityPct ?? 50
      ),
    [trajectoryByHorizon]
  );

  const width = 390;
  const height = 215;
  const padLeft = 32;
  const padRight = 64;
  const padTop = 18;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yMax = useMemo(() => {
    const highest = Math.max(25, ...seriesList.flatMap((s) => s.points));
    return Math.min(100, Math.ceil((highest + 6) / 10) * 10);
  }, [seriesList]);

  const getX = (idx: number) => padLeft + (idx / (ORDERED_HORIZONS.length - 1)) * plotW;
  const getY = (pct: number) =>
    padTop + plotH - (Math.min(yMax, Math.max(0, pct)) / yMax) * plotH;

  const yTicks = useMemo(() => {
    const step = yMax <= 40 ? 10 : yMax <= 60 ? 15 : 20;
    const ticks: number[] = [];
    for (let v = 0; v <= yMax; v += step) ticks.push(v);
    return ticks;
  }, [yMax]);

  const endLabelYs = useMemo(
    () =>
      resolveNonOverlappingY(
        seriesList.map((s) => ({
          id: s.assetClass,
          y: getY(s.points[s.points.length - 1]),
        })),
        padTop + 6,
        padTop + plotH - 2,
        14
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seriesList, yMax]
  );

  return (
    <div className="mt-3.5">
      {/* แถบแนวโน้มโอกาสเงินไหลเข้าประเทศรวม (ตอนนี้ -> 12M) */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-400">
            แนวโน้มโอกาสเงินไหลเข้า{node.nameTh} (ตอนนี้ → 12M):
          </span>
          <span
            className={`font-bold ${
              countryInflowPoints[4] - countryInflowPoints[0] >= 3
                ? 'text-emerald-400'
                : countryInflowPoints[4] - countryInflowPoints[0] <= -3
                ? 'text-rose-400'
                : 'text-cyan-300'
            }`}
          >
            {countryInflowPoints[0]}% → {countryInflowPoints[4]}%
          </span>
        </div>
        <div className="mt-1.5 grid grid-cols-5 gap-1">
          {ORDERED_HORIZONS.map((h, i) => {
            const val = countryInflowPoints[i];
            const isCurr = h === inspectHorizon;
            return (
              <button
                key={h}
                type="button"
                onClick={() => onSelectHorizon(h)}
                onMouseEnter={() => setHoveredHorizon(h)}
                onMouseLeave={() => setHoveredHorizon(null)}
                className={`flex flex-col items-center rounded-lg border py-1 transition ${
                  isCurr
                    ? 'border-cyan-400/80 bg-cyan-500/20 text-white'
                    : 'border-slate-800/80 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <span className="text-[9.5px] font-semibold">
                  {h === 'NOW' ? 'ตอนนี้' : h}
                </span>
                <span
                  className={`text-xs font-extrabold ${
                    val >= 56
                      ? 'text-emerald-400'
                      : val >= 46
                      ? 'text-cyan-300'
                      : 'text-rose-400'
                  }`}
                >
                  {val}%
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* กราฟเส้นแนวโน้มแยกตามสินทรัพย์ (NOW -> 1M -> 3M -> 6M -> 12M) */}
      <div className="mt-3 rounded-2xl border border-slate-800 bg-slate-950/85 p-3">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs font-bold text-white">
            กราฟแนวโน้มสัดส่วนแต่ละสินทรัพย์ (ตอนนี้ → 12 เดือน)
          </span>
          {focusedAsset && (
            <button
              type="button"
              onClick={() => setFocusedAsset(null)}
              className="text-[10.5px] font-semibold text-cyan-400 hover:underline"
            >
              แสดงทุกเส้น
            </button>
          )}
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[205px] w-full select-none overflow-visible"
        >
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={`ytick-${tick}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  stroke="#1e293b"
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize={9.5}
                  fontWeight={600}
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          <line
            x1={getX(inspectIdx)}
            y1={padTop - 4}
            x2={getX(inspectIdx)}
            y2={padTop + plotH}
            stroke="#22d3ee"
            strokeWidth={1.4}
            strokeDasharray="4 3"
            opacity={0.75}
          />

          {ORDERED_HORIZONS.map((h, i) => {
            const x = getX(i);
            const isAct = h === inspectHorizon;
            return (
              <g
                key={`xtick-${h}`}
                onClick={() => onSelectHorizon(h)}
                onMouseEnter={() => setHoveredHorizon(h)}
                onMouseLeave={() => setHoveredHorizon(null)}
                className="cursor-pointer"
              >
                <rect
                  x={x - 22}
                  y={padTop}
                  width={44}
                  height={plotH + 24}
                  fill="transparent"
                />
                <text
                  x={x}
                  y={height - 6}
                  textAnchor="middle"
                  fill={isAct ? '#22d3ee' : '#94a3b8'}
                  fontSize={isAct ? 10.5 : 9.5}
                  fontWeight={isAct ? 800 : 600}
                >
                  {h === 'NOW' ? 'ตอนนี้' : h}
                </text>
              </g>
            );
          })}

          {seriesList.map((series) => {
            const meta = ASSET_META[series.assetClass];
            const isDimmed = focusedAsset !== null && focusedAsset !== series.assetClass;
            const isHighlighted = focusedAsset === series.assetClass;
            const coords = series.points.map((pct, idx) => ({
              x: getX(idx),
              y: getY(pct),
            }));
            const pathD = buildSmoothSvgPath(coords);
            const endPct = series.points[series.points.length - 1];
            const labelY =
              endLabelYs[series.assetClass] ?? coords[coords.length - 1].y;

            return (
              <g
                key={series.assetClass}
                onClick={() =>
                  setFocusedAsset((prev) =>
                    prev === series.assetClass ? null : series.assetClass
                  )
                }
                className="cursor-pointer transition-opacity"
                opacity={isDimmed ? 0.18 : 1}
              >
                <path
                  d={pathD}
                  fill="none"
                  stroke={meta.accentColor}
                  strokeWidth={isHighlighted ? 3.2 : 2.2}
                  strokeLinecap="round"
                />
                {coords.map((pt, idx) => {
                  const isCurrentCol = idx === inspectIdx;
                  return (
                    <circle
                      key={idx}
                      cx={pt.x}
                      cy={pt.y}
                      r={isCurrentCol ? 4.2 : 2.6}
                      fill={isCurrentCol ? '#0f172a' : meta.accentColor}
                      stroke={meta.accentColor}
                      strokeWidth={isCurrentCol ? 2.2 : 1}
                    />
                  );
                })}
                <text
                  x={padLeft + plotW + 7}
                  y={labelY + 3.5}
                  fill={meta.accentColor}
                  fontSize={10}
                  fontWeight={700}
                >
                  {meta.emoji} {endPct}%
                </text>
              </g>
            );
          })}
        </svg>

        {/* รายการสินทรัพย์ + ระบบคลิกเจาะลึกกลุ่มย่อย (Top 3 เด่นสุด + ปุ่มดูครบ 5-8 กลุ่ม) */}
        <div className="mt-2 space-y-1.5 border-t border-slate-800/80 pt-2.5">
          <div className="flex items-center justify-between text-[10.5px] text-slate-400">
            <span>
              คลิกหมวดสินทรัพย์เพื่อเจาะลึก <strong className="text-cyan-300">Top 3 กลุ่มย่อย</strong> • ณ{' '}
              {HORIZON_SHORT_LABELS[inspectHorizon]}
            </span>
            <span>ตอนนี้ → 12M</span>
          </div>

          {seriesList.map((series) => {
            const meta = ASSET_META[series.assetClass];
            const valAtInspect = series.points[inspectIdx];
            const valNow = series.points[0];
            const val12M = series.points[series.points.length - 1];
            const statusBadge = getFlowStatusBadge(series.flowAtActiveHorizon);
            const isFocused = focusedAsset === series.assetClass;
            const isDimmed = focusedAsset !== null && !isFocused;
            const hasSubSectors = !isHistoricalMode && series.subSectors.length > 0;
            const displayedSubs = showAllSubSectors
              ? series.subSectors
              : series.subSectors.slice(0, 3);

            return (
              <div key={series.assetClass} className="space-y-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setFocusedAsset((prev) =>
                      prev === series.assetClass ? null : series.assetClass
                    )
                  }
                  className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-1.5 text-left transition ${
                    isFocused
                      ? 'border-cyan-400 bg-slate-800/95 shadow'
                      : isDimmed
                      ? 'border-slate-800/50 bg-slate-950/30 opacity-50 hover:opacity-85'
                      : 'border-slate-800/80 bg-slate-900/60 hover:border-slate-700 hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: meta.accentColor }}
                    />
                    <span className="truncate text-xs font-bold text-white">
                      {meta.emoji} {meta.shortTh}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.2 text-[9.5px] font-semibold ${statusBadge.bgClass} ${statusBadge.colorClass}`}
                    >
                      {statusBadge.labelTh}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 text-xs">
                    <span className="font-extrabold text-white">{valAtInspect}%</span>
                    <span className="min-w-[64px] text-right text-[10.5px] text-slate-400">
                      ({valNow}→{val12M}%{' '}
                      {series.delta12MPct !== 0 && (
                        <strong
                          className={
                            series.delta12MPct > 0 ? 'text-emerald-400' : 'text-rose-400'
                          }
                        >
                          {series.delta12MPct > 0
                            ? `+${series.delta12MPct}`
                            : series.delta12MPct}
                        </strong>
                      )}
                      )
                    </span>
                    {hasSubSectors && (
                      <span className="text-slate-400">
                        {isFocused ? (
                          <ChevronUp className="h-3.5 w-3.5 text-cyan-400" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </span>
                    )}
                  </div>
                </button>

                {/* กล่องกางดูกลุ่มย่อย (Top 3 เด่นสุด + ปุ่มกางดูครบทุกกลุ่ม 5-8 กลุ่ม) */}
                {isFocused && (
                  <div className="rounded-xl border border-cyan-500/30 bg-slate-900/90 p-2.5 shadow-inner">
                    {isHistoricalMode ? (
                      <div className="text-[11px] text-amber-200/90">
                        ข้อมูลกลุ่มย่อยอ้างอิงราคาและ Volume ตลาดจริง ณ ปัจจุบัน (กดปุ่ม &ldquo;ปัจจุบัน (สด)&rdquo; ด้านล่างเพื่อดูอันดับกลุ่มย่อยล่าสุด)
                      </div>
                    ) : series.subSectors.length === 0 ? (
                      <div className="text-[11px] text-slate-400">
                        กำลังโหลดข้อมูลกลุ่มย่อยของหมวดนี้...
                      </div>
                    ) : (
                      <>
                        <div className="mb-2 flex items-center justify-between text-[11px]">
                          <span className="font-bold text-cyan-300">
                            {showAllSubSectors
                              ? `ครบทุกกลุ่มย่อยในหมวด${meta.shortTh} (${series.subSectors.length} กลุ่ม)`
                              : `Top ${Math.min(3, series.subSectors.length)} กลุ่มย่อยที่กระแสเงินเด่นสุด`}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            วัดจาก Momentum × Volume จริง
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          {displayedSubs.map((sub, sIdx) => {
                            const subBadge = getFlowStatusBadge(sub.flowScore);
                            return (
                              <div
                                key={sub.id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 text-[11px]"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                                      sub.flowScore >= 10
                                        ? 'bg-emerald-500/20 text-emerald-300'
                                        : sub.flowScore <= -10
                                        ? 'bg-rose-500/20 text-rose-300'
                                        : 'bg-slate-800 text-slate-300'
                                    }`}
                                  >
                                    {sIdx + 1}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="truncate font-semibold text-slate-100">
                                      {sub.nameTh}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                                      <span className="rounded bg-slate-800 px-1 py-0.2 font-mono text-slate-300">
                                        {sub.symbol}
                                      </span>
                                      <span>
                                        1M{' '}
                                        <strong
                                          className={
                                            sub.change1mPct >= 0
                                              ? 'text-emerald-400'
                                              : 'text-rose-400'
                                          }
                                        >
                                          {sub.change1mPct >= 0
                                            ? `+${sub.change1mPct}%`
                                            : `${sub.change1mPct}%`}
                                        </strong>
                                      </span>
                                      <span>
                                        3M{' '}
                                        <strong
                                          className={
                                            sub.change3mPct >= 0
                                              ? 'text-emerald-400'
                                              : 'text-rose-400'
                                          }
                                        >
                                          {sub.change3mPct >= 0
                                            ? `+${sub.change3mPct}%`
                                            : `${sub.change3mPct}%`}
                                        </strong>
                                      </span>
                                      {sub.relativeVolume >= 1.1 && (
                                        <span className="text-amber-300">
                                          Vol {sub.relativeVolume}x
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <span
                                  className={`shrink-0 rounded border px-1.5 py-0.5 text-[9.5px] font-bold ${subBadge.bgClass} ${subBadge.colorClass}`}
                                >
                                  {subBadge.labelTh}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        {series.subSectors.length > 3 && (
                          <button
                            type="button"
                            onClick={() => setShowAllSubSectors((v) => !v)}
                            className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950 py-1 text-[11px] font-semibold text-cyan-300 transition hover:border-cyan-500/50 hover:text-white"
                          >
                            <span>
                              {showAllSubSectors
                                ? 'ย่อเหลือเฉพาะ Top 3 กลุ่มเด่น'
                                : `ดูครบทุกกลุ่มย่อย (${series.subSectors.length} กลุ่ม) — เช็กกลุ่มเงินไหลออก`}
                            </span>
                            {showAllSubSectors ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
