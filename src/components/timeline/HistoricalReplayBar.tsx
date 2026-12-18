import React, { useMemo } from 'react';
import {
  History,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { QuarterlyHistoricalSnapshot } from '../../data/quarterlyTimeline';

interface HistoricalReplayBarProps {
  snapshots: QuarterlyHistoricalSnapshot[];
  activeIndex: number;
  onSelectIndex: (idx: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
}

export const HistoricalReplayBar: React.FC<HistoricalReplayBarProps> = ({
  snapshots,
  activeIndex,
  onSelectIndex,
  isPlaying,
  onTogglePlay,
}) => {
  const activeSnap = snapshots[activeIndex] ?? snapshots[snapshots.length - 1];
  const isLive = activeSnap.id === 'live-current';

  const years = useMemo(() => {
    const set = new Set<number>();
    snapshots.forEach((s) => set.add(s.year));
    return Array.from(set).sort((a, b) => a - b);
  }, [snapshots]);

  const quartersInSelectedYear = useMemo(() => {
    return snapshots
      .map((snap, idx) => ({ snap, idx }))
      .filter((item) => item.snap.year === activeSnap.year);
  }, [snapshots, activeSnap.year]);

  const handleSelectYear = (year: number) => {
    const matchSameQ = snapshots.findIndex(
      (s) => s.year === year && s.quarter === activeSnap.quarter
    );
    if (matchSameQ >= 0) {
      onSelectIndex(matchSameQ);
      return;
    }
    const firstInYear = snapshots.findIndex((s) => s.year === year);
    if (firstInYear >= 0) onSelectIndex(firstInYear);
  };

  return (
    <section className="shrink-0 rounded-2xl border border-slate-800/90 bg-slate-900/80 px-3 py-2 shadow-lg">
      {/* แถวควบคุมกะทัดรัด: เล่นอัตโนมัติ + ปี 2020-2026 + ไตรมาส Q1-Q4 + ปัจจุบัน (สด) ในแถวเดียว */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex h-6 w-6 items-center justify-center rounded-lg bg-cyan-500 text-slate-950 transition hover:bg-cyan-400"
            title={isPlaying ? 'หยุดเล่น' : 'เล่นย้อนดูทีละไตรมาสอัตโนมัติ'}
          >
            {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>

          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5">
            <button
              type="button"
              disabled={activeIndex <= 0}
              onClick={() => onSelectIndex(Math.max(0, activeIndex - 1))}
              className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30"
              title="ไตรมาสก่อนหน้า"
            >
              <ChevronLeft className="h-3 w-3" />
            </button>
            <button
              type="button"
              disabled={activeIndex >= snapshots.length - 1}
              onClick={() => onSelectIndex(Math.min(snapshots.length - 1, activeIndex + 1))}
              className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30"
              title="ไตรมาสถัดไป"
            >
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold text-slate-300">
            <History className="h-3 w-3 text-amber-400" />
            <span>ย้อนเวลา:</span>
          </span>

          {!isLive && (
            <span
              title="ข้อมูลรายไตรมาสย้อนหลังเป็นการจำลองพลวัตกระแสเงินตามเหตุการณ์มหภาคจริง (Historical Regime Simulation)"
              className="rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-200"
            >
              จำลองจากเหตุการณ์จริง
            </span>
          )}

          {/* ปุ่มปี */}
          <div className="flex flex-wrap items-center gap-1">
            {years.map((yr) => {
              const isSelectedYear = yr === activeSnap.year;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => handleSelectYear(yr)}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-extrabold transition ${
                    isSelectedYear
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-slate-800 bg-slate-950/75 text-slate-400 hover:text-white'
                  }`}
                >
                  {yr}
                </button>
              );
            })}
          </div>
        </div>

        {/* ปุ่ม Q1-Q4 + ปัจจุบัน (สด) */}
        <div className="flex flex-wrap items-center gap-1">
          {quartersInSelectedYear.map(({ snap, idx }) => {
            const selected = idx === activeIndex;
            return (
              <button
                key={snap.id}
                type="button"
                onClick={() => onSelectIndex(idx)}
                className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition ${
                  selected
                    ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                    : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:text-white'
                }`}
              >
                Q{snap.quarter}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onSelectIndex(snapshots.length - 1)}
            className={`ml-1 rounded-md border px-2 py-0.5 text-[11px] font-bold transition ${
              isLive
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                : 'border-slate-700 bg-slate-950 text-emerald-400 hover:border-emerald-400/60'
            }`}
          >
            🟢 สด
          </button>
        </div>
      </div>

      {/* แถบจุด Timeline 28 ไตรมาสแบบบางพิเศษ */}
      <div className="mt-1.5 flex items-center gap-0.5">
        {snapshots.map((snap, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={snap.id}
              type="button"
              onClick={() => onSelectIndex(idx)}
              title={snap.labelTh}
              className={`h-1.5 flex-1 rounded-full transition-all ${
                active
                  ? 'bg-amber-400 shadow-sm shadow-amber-400/50'
                  : idx < activeIndex
                  ? 'bg-cyan-500/40 hover:bg-amber-400/60'
                  : 'bg-slate-800 hover:bg-slate-600'
              }`}
            />
          );
        })}
      </div>

      {/* กล่องคำอธิบายสีเหลืองแบบกระชับ 2 บรรทัด อ่านได้ทันทีไม่ต้องเลื่อน */}
      <div className="mt-1.5 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-1.5 text-[11px] leading-snug text-amber-100">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 font-extrabold text-amber-300">
            <Sparkles className="h-3 w-3 shrink-0 text-amber-400" />
            <span>{activeSnap.labelTh}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-amber-200/85">
            <span>M2 <strong>${activeSnap.compass.globalM2TrillionUsd.toFixed(1)}T</strong></span>
            <span>• US10Y <strong>{activeSnap.compass.us10yYield}%</strong></span>
            <span>• ทอง <strong>${activeSnap.compass.goldPriceUsd.toLocaleString()}</strong></span>
            <span>• BTC <strong>${activeSnap.compass.btcPriceUsd.toLocaleString()}</strong></span>
            {activeSnap.compass.usdThbRate && (
              <span>• บาท <strong>{activeSnap.compass.usdThbRate}</strong></span>
            )}
          </div>
        </div>
        <p className="mt-0.5 line-clamp-2 text-amber-100/90" title={activeSnap.descriptionTh}>
          {activeSnap.descriptionTh}
        </p>
      </div>
    </section>
  );
};
