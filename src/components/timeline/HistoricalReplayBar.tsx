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

const QUARTER_NAMES: Record<1 | 2 | 3 | 4, string> = {
  1: 'Q1 (ม.ค.–มี.ค.)',
  2: 'Q2 (เม.ย.–มิ.ย.)',
  3: 'Q3 (ก.ค.–ก.ย.)',
  4: 'Q4 (ต.ค.–ธ.ค.)',
};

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
    // คงไตรมาสเดิมไว้เมื่อเปลี่ยนปี (เช่น ดู Q3 ปี 2022 แล้วกดปี 2023 ก็จะไป 2023 Q3 ทันที)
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
    <section className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-4 shadow-xl">
      {/* แถวที่ 1: ปุ่มเล่นอัตโนมัติ + เลื่อนทีละไตรมาส + ปุ่มเลือกปี (ปุ่มล้วน ไม่มี Dropdown) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500 text-slate-950 shadow transition hover:bg-cyan-400"
            title={isPlaying ? 'หยุดเล่น' : 'เล่นย้อนดูทีละไตรมาสอัตโนมัติ'}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>

          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-0.5">
            <button
              type="button"
              disabled={activeIndex <= 0}
              onClick={() => onSelectIndex(Math.max(0, activeIndex - 1))}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30"
              title="ไตรมาสก่อนหน้า"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={activeIndex >= snapshots.length - 1}
              onClick={() => onSelectIndex(Math.min(snapshots.length - 1, activeIndex + 1))}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30"
              title="ไตรมาสถัดไป"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <span className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
            <History className="h-3.5 w-3.5 text-amber-400" />
            <span>เลือกดูย้อนหลังรายไตรมาส ({snapshots.length} ไตรมาส):</span>
          </span>
        </div>

        {/* ปุ่มเลือกปี + ปุ่มกลับสู่ปัจจุบัน */}
        <div className="flex flex-wrap items-center gap-1.5">
          {years.map((yr) => {
            const isSelectedYear = yr === activeSnap.year;
            return (
              <button
                key={yr}
                type="button"
                onClick={() => handleSelectYear(yr)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                  isSelectedYear
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200 shadow-sm'
                    : 'border-slate-800 bg-slate-950/75 text-slate-400 hover:border-slate-700 hover:text-white'
                }`}
              >
                {yr}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onSelectIndex(snapshots.length - 1)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
              isLive
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                : 'border-slate-700 bg-slate-950 text-emerald-400 hover:border-emerald-400/60 hover:bg-emerald-950/40'
            }`}
          >
            🟢 ปัจจุบัน (สด)
          </button>
        </div>
      </div>

      {/* แถวที่ 2: ปุ่มเลือกไตรมาส Q1 - Q4 ของปีที่เลือก */}
      <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {quartersInSelectedYear.map(({ snap, idx }) => {
          const selected = idx === activeIndex;
          const isCurrentLive = snap.id === 'live-current';
          return (
            <button
              key={snap.id}
              type="button"
              onClick={() => onSelectIndex(idx)}
              className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold transition ${
                selected
                  ? 'border-amber-400/90 bg-amber-500/20 text-amber-200 shadow-md shadow-amber-500/10'
                  : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <span>
                {snap.year} {QUARTER_NAMES[snap.quarter]}
              </span>
              {isCurrentLive && (
                <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] text-emerald-300">
                  LIVE
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* แถบจุด Timeline ทั้ง 28 ไตรมาส กดข้ามไปจุดไหนก็ได้ในคลิกเดียว */}
      <div className="mt-2.5 flex items-center gap-1">
        {snapshots.map((snap, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={snap.id}
              type="button"
              onClick={() => onSelectIndex(idx)}
              title={snap.labelTh}
              className={`h-2 flex-1 rounded-full transition-all ${
                active
                  ? 'h-2.5 bg-amber-400 shadow-sm shadow-amber-400/50'
                  : idx < activeIndex
                  ? 'bg-cyan-500/40 hover:bg-amber-400/60'
                  : 'bg-slate-800 hover:bg-slate-600'
              }`}
            />
          );
        })}
      </div>

      {/* แถวที่ 3: กล่องคำอธิบายสีเหลือง บอกเหตุการณ์สำคัญทางเศรษฐกิจและการเงินในไตรมาสที่กดเลือก */}
      <div className="mt-3 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-100 shadow-inner">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-extrabold text-amber-300">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>เหตุการณ์สำคัญ {activeSnap.labelTh}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-amber-200/85">
            <span className="rounded-md bg-slate-950/60 px-2 py-0.5">
              M2 โลก <strong>${activeSnap.compass.globalM2TrillionUsd.toFixed(1)}T</strong> (
              {activeSnap.compass.globalM2YoYPct >= 0
                ? `+${activeSnap.compass.globalM2YoYPct}%`
                : `${activeSnap.compass.globalM2YoYPct}%`}
              )
            </span>
            <span className="rounded-md bg-slate-950/60 px-2 py-0.5">
              US 10Y <strong>{activeSnap.compass.us10yYield}%</strong>
            </span>
            <span className="rounded-md bg-slate-950/60 px-2 py-0.5">
              ทองคำ <strong>${activeSnap.compass.goldPriceUsd.toLocaleString()}</strong>
            </span>
            <span className="rounded-md bg-slate-950/60 px-2 py-0.5">
              BTC <strong>${activeSnap.compass.btcPriceUsd.toLocaleString()}</strong>
            </span>
            {activeSnap.compass.usdThbRate && (
              <span className="rounded-md bg-slate-950/60 px-2 py-0.5">
                เงินบาท <strong>{activeSnap.compass.usdThbRate}</strong>
              </span>
            )}
          </div>
        </div>

        <p className="mt-1.5 text-amber-100/95">{activeSnap.descriptionTh}</p>
      </div>
    </section>
  );
};
