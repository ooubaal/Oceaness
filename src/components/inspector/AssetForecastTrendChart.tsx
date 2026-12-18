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
  minGap = 14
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

  const focusedSeries = focusedAsset
    ? seriesList.find((s) => s.assetClass === focusedAsset) ?? null
    : null;

  // ขนาด SVG กะทัดรัดเพื่อให้พอดี 1 หน้าจอ
  const width = 390;
  const height = 162;
  const padLeft = 30;
  const padRight = 62;
  const padTop = 12;
  const padBottom = 22;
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
    const step = yMax <= 40 ? 10 : yMax <= 60 ? 20 : 25;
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
        padTop + 5,
        padTop + plotH - 2,
        13
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seriesList, yMax]
  );

  return (
    <div className="mt-1.5 flex flex-col gap-1.5">
      {/* แถบแนวโน้มโอกาสเงินไหลเข้าประเทศรวม 5 ช่วงเวลา */}
      <div className="grid grid-cols-5 gap-1 rounded-xl border border-slate-800 bg-slate-950/80 p-1">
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
              className={`flex flex-col items-center rounded-lg border py-0.5 transition ${
                isCurr
                  ? 'border-cyan-400/80 bg-cyan-500/20 text-white'
                  : 'border-transparent bg-slate-900/50 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="text-[9px] font-semibold">
                {h === 'NOW' ? 'ตอนนี้' : h}
              </span>
              <span
                className={`text-[11px] font-extrabold ${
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

      {/* กราฟเส้นแนวโน้มแยกตามสินทรัพย์ (NOW -> 12M) */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/85 p-2">
        <div className="mb-0.5 flex items-center justify-between text-[11px]">
          <span className="font-bold text-white">
            กราฟแนวโน้มสินทรัพย์ (ตอนนี้ → 12M)
          </span>
          {focusedAsset ? (
            <button
              type="button"
              onClick={() => setFocusedAsset(null)}
              className="text-[10px] font-semibold text-cyan-400 hover:underline"
            >
              แสดงทุกเส้น
            </button>
          ) : (
            <span className="text-[10px] text-slate-400">
              ณ {HORIZON_SHORT_LABELS[inspectHorizon]} • คลิกสินทรัพย์เพื่อเจาะลึก
            </span>
          )}
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[126px] w-full select-none overflow-visible xl:h-[144px]"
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
                  x={padLeft - 5}
                  y={y + 3}
                  textAnchor="end"
                  fill="#64748b"
                  fontSize={9}
                  fontWeight={600}
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          <line
            x1={getX(inspectIdx)}
            y1={padTop - 3}
            x2={getX(inspectIdx)}
            y2={padTop + plotH}
            stroke="#22d3ee"
            strokeWidth={1.3}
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
                  height={plotH + 20}
                  fill="transparent"
                />
                <text
                  x={x}
                  y={height - 4}
                  textAnchor="middle"
                  fill={isAct ? '#22d3ee' : '#94a3b8'}
                  fontSize={isAct ? 10 : 9}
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
                  strokeWidth={isHighlighted ? 3 : 2}
                  strokeLinecap="round"
                />
                {coords.map((pt, idx) => {
                  const isCurrentCol = idx === inspectIdx;
                  return (
                    <circle
                      key={idx}
                      cx={pt.x}
                      cy={pt.y}
                      r={isCurrentCol ? 3.8 : 2.3}
                      fill={isCurrentCol ? '#0f172a' : meta.accentColor}
                      stroke={meta.accentColor}
                      strokeWidth={isCurrentCol ? 2 : 1}
                    />
                  );
                })}
                <text
                  x={padLeft + plotW + 6}
                  y={labelY + 3}
                  fill={meta.accentColor}
                  fontSize={9.5}
                  fontWeight={700}
                >
                  {meta.emoji} {endPct}%
                </text>
              </g>
            );
          })}
        </svg>

        {/* กริดปุ่มสินทรัพย์ 2 คอลัมน์ (ประหยัดความสูง 60% เห็นครบทั้ง 6 ตัวในหน้าเดียว) */}
        <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-slate-800/80 pt-2">
          {seriesList.map((series) => {
            const meta = ASSET_META[series.assetClass];
            const valAtInspect = series.points[inspectIdx];
            const val12M = series.points[series.points.length - 1];
            const statusBadge = getFlowStatusBadge(series.flowAtActiveHorizon);
            const isFocused = focusedAsset === series.assetClass;
            const isDimmed = focusedAsset !== null && !isFocused;

            return (
              <button
                key={series.assetClass}
                type="button"
                onClick={() =>
                  setFocusedAsset((prev) =>
                    prev === series.assetClass ? null : series.assetClass
                  )
                }
                className={`flex items-center justify-between rounded-lg border px-2 py-1.5 text-left transition ${
                  isFocused
                    ? 'border-cyan-400 bg-slate-800/95 shadow'
                    : isDimmed
                    ? 'border-slate-800/50 bg-slate-950/30 opacity-50 hover:opacity-85'
                    : 'border-slate-800/80 bg-slate-900/65 hover:border-slate-600'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[11px] font-bold text-white truncate">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: meta.accentColor }}
                    />
                    <span className="truncate">
                      {meta.emoji} {meta.shortTh}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1 text-[9.5px]">
                    <span className={statusBadge.colorClass}>{statusBadge.labelTh}</span>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <div className="text-xs font-extrabold text-white">{valAtInspect}%</div>
                  <div className="text-[9.5px] text-slate-400">
                    12M:{val12M}%
                    {series.delta12MPct !== 0 && (
                      <strong
                        className={`ml-0.5 ${
                          series.delta12MPct > 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {series.delta12MPct > 0
                          ? `+${series.delta12MPct}`
                          : series.delta12MPct}
                      </strong>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* กล่องกางดู Top 3 กลุ่มย่อย + ปุ่มดูครบทุกกลุ่ม (แสดงเมื่อคลิกที่หมวดสินทรัพย์) */}
        {focusedSeries && (
          <div className="mt-2 rounded-xl border border-cyan-500/35 bg-slate-900/95 p-2 shadow-inner">
            {isHistoricalMode ? (
              <div className="text-[10.5px] text-amber-200/90">
                ข้อมูลกลุ่มย่อยอ้างอิงราคาตลาดปัจจุบัน (กดปุ่ม &ldquo;🟢 สด&rdquo; เพื่อดูอันดับล่าสุด)
              </div>
            ) : focusedSeries.subSectors.length === 0 ? (
              <div className="text-[10.5px] text-slate-400">
                กำลังโหลดข้อมูลกลุ่มย่อย...
              </div>
            ) : (
              <>
                <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
                  <span className="font-bold text-cyan-300">
                    {showAllSubSectors
                      ? `ทุกกลุ่มย่อยใน${ASSET_META[focusedSeries.assetClass].shortTh} (${focusedSeries.subSectors.length})`
                      : `Top ${Math.min(3, focusedSeries.subSectors.length)} กลุ่มย่อยเด่นสุด (${ASSET_META[focusedSeries.assetClass].shortTh})`}
                  </span>
                  {focusedSeries.subSectors.length > 3 && (
                    <button
                      type="button"
                      onClick={() => setShowAllSubSectors((v) => !v)}
                      className="inline-flex items-center gap-0.5 font-semibold text-cyan-400 hover:text-white"
                    >
                      <span>{showAllSubSectors ? 'ย่อ Top 3' : `ดูครบ ${focusedSeries.subSectors.length} กลุ่ม`}</span>
                      {showAllSubSectors ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                  )}
                </div>

                <div className="max-h-[155px] space-y-1 overflow-y-auto pr-0.5">
                  {(showAllSubSectors
                    ? focusedSeries.subSectors
                    : focusedSeries.subSectors.slice(0, 3)
                  ).map((sub, sIdx) => {
                    const subBadge = getFlowStatusBadge(sub.flowScore);
                    return (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-800 bg-slate-950/85 px-2 py-1 text-[10.5px]"
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9.5px] font-extrabold ${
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
                            <div className="flex items-center gap-1.5 text-[9.5px] text-slate-400">
                              <span className="font-mono text-slate-300">{sub.symbol}</span>
                              <span>
                                1M{' '}
                                <strong
                                  className={
                                    sub.change1mPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                  }
                                >
                                  {sub.change1mPct >= 0 ? `+${sub.change1mPct}%` : `${sub.change1mPct}%`}
                                </strong>
                              </span>
                              <span>
                                3M{' '}
                                <strong
                                  className={
                                    sub.change3mPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                  }
                                >
                                  {sub.change3mPct >= 0 ? `+${sub.change3mPct}%` : `${sub.change3mPct}%`}
                                </strong>
                              </span>
                            </div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded border px-1 py-0.2 text-[9px] font-bold ${subBadge.bgClass} ${subBadge.colorClass}`}
                        >
                          {subBadge.labelTh}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
