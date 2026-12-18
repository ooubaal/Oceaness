import React from 'react';
import { Activity } from 'lucide-react';
import {
  CountryLiquidityNode,
  EconomicCyclePhase,
  ForecastHorizon,
  ForecastPrediction,
} from '../../types/liquidity';
import { ASSET_META } from '../../utils/colorScale';
import { getShortCountryName } from '../../utils/formatters';
import { CountryFlag } from '../common/CountryFlag';

interface CycleBoardViewProps {
  nodes: CountryLiquidityNode[];
  forecastsByNode: Record<string, ForecastPrediction>;
  horizon: ForecastHorizon;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
}

const CYCLE_COLUMNS: Array<{
  phase: EconomicCyclePhase;
  stepNum: string;
  titleTh: string;
  subtitleTh: string;
  favoredTh: string;
  headerBg: string;
  borderClass: string;
  badgeClass: string;
}> = [
  {
    phase: 'recovery',
    stepNum: '1',
    titleTh: 'ระยะฟื้นตัว',
    subtitleTh: 'ดอกเบี้ยเริ่มหยุดขึ้น เงินเริ่มออกจากเงินสด',
    favoredTh: 'เด่น: หุ้นเติบโต, ทองคำ, อสังหาฯ',
    headerBg: 'bg-cyan-500/10',
    borderClass: 'border-cyan-500/35',
    badgeClass: 'bg-cyan-500/20 text-cyan-300',
  },
  {
    phase: 'expansion',
    stepNum: '2',
    titleTh: 'ระยะขยายตัว',
    subtitleTh: 'เศรษฐกิจโตดี เงินกล้ารับความเสี่ยงสูง',
    favoredTh: 'เด่น: หุ้น, คริปโต, ตลาดเกิดใหม่',
    headerBg: 'bg-emerald-500/10',
    borderClass: 'border-emerald-500/35',
    badgeClass: 'bg-emerald-500/20 text-emerald-300',
  },
  {
    phase: 'slowdown',
    stepNum: '3',
    titleTh: 'ระยะชะลอตัว',
    subtitleTh: 'ดอกเบี้ยตึงตัว เงินเริ่มล็อกกำไรพักตัว',
    favoredTh: 'เด่น: พันธบัตร, ทองคำ, เงินฝาก',
    headerBg: 'bg-amber-500/10',
    borderClass: 'border-amber-500/35',
    badgeClass: 'bg-amber-500/20 text-amber-300',
  },
  {
    phase: 'contraction',
    stepNum: '4',
    titleTh: 'ระยะหลบภัย',
    subtitleTh: 'ตลาดกลัวความเสี่ยง เงินไหลเข้า Safe Haven',
    favoredTh: 'เด่น: เงินสดดอลลาร์, พันธบัตร, ทองคำ',
    headerBg: 'bg-rose-500/10',
    borderClass: 'border-rose-500/35',
    badgeClass: 'bg-rose-500/20 text-rose-300',
  },
];

export const CycleBoardView: React.FC<CycleBoardViewProps> = ({
  nodes,
  forecastsByNode,
  horizon,
  selectedNodeId,
  onSelectNode,
}) => {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto rounded-2xl border border-slate-800/90 bg-slate-950 p-3 shadow-2xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">
            กระดานวัฏจักรเศรษฐกิจแยกตามประเทศ (แต่ละประเทศไม่ได้โตพร้อมกัน)
          </h2>
        </div>
        <span className="text-xs text-slate-400">
          คลิกที่ประเทศเพื่อดูรายละเอียดด้านขวา • ลองกดย้อนเวลาด้านล่างเพื่อดูธงชาติย้ายช่อง
        </span>
      </div>

      <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {CYCLE_COLUMNS.map((col) => {
          const colNodes = nodes
            .filter((n) => n.cyclePhase === col.phase)
            .sort((a, b) => b.globalM2SharePct - a.globalM2SharePct);

          return (
            <div
              key={col.phase}
              className={`flex flex-col rounded-2xl border bg-slate-900/50 ${col.borderClass}`}
            >
              {/* หัวคอลัมน์ */}
              <div className={`rounded-t-2xl border-b border-slate-800/80 p-3 ${col.headerBg}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-lg text-xs font-black ${col.badgeClass}`}
                    >
                      {col.stepNum}
                    </span>
                    <span className="text-sm font-extrabold text-white">
                      {col.titleTh}
                    </span>
                  </div>
                  <span className="rounded-full bg-slate-950/70 px-2 py-0.5 text-[11px] font-bold text-slate-300">
                    {colNodes.length} แห่ง
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-300">{col.subtitleTh}</p>
                <p className="mt-0.5 text-[10.5px] font-semibold text-slate-400">
                  {col.favoredTh}
                </p>
              </div>

              {/* รายชื่อประเทศในระยะวัฏจักรนี้ */}
              <div className="flex-1 space-y-2 p-2.5">
                {colNodes.length === 0 ? (
                  <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-500">
                    ไม่มีประเทศในระยะนี้
                  </div>
                ) : (
                  colNodes.map((n) => {
                    const forecast = forecastsByNode[n.id];
                    const prob = forecast?.inflowProbabilityPct ?? 50;
                    const topAsset =
                      [...n.assets].sort((a, b) => b.sharePct - a.sharePct)[0]?.assetClass ??
                      'cash';
                    const topMeta = ASSET_META[topAsset];
                    const isSelected = selectedNodeId === n.id;

                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => onSelectNode(n.id)}
                        className={`w-full rounded-xl border p-2.5 text-left transition ${
                          isSelected
                            ? 'border-cyan-400 bg-cyan-950/50 shadow-md shadow-cyan-500/15'
                            : 'border-slate-800 bg-slate-950/75 hover:border-slate-600 hover:bg-slate-900'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <CountryFlag nodeId={n.id} />
                            <span className="truncate text-xs font-bold text-white">
                              {getShortCountryName(n)}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-extrabold ${
                              prob >= 56
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : prob >= 46
                                ? 'bg-cyan-500/15 text-cyan-200'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {horizon === 'NOW' ? `M2 ${n.globalM2SharePct}%` : `${prob}%`}
                          </span>
                        </div>

                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                          <span>
                            หลัก: {topMeta.emoji} {topMeta.shortTh}
                          </span>
                          <span>
                            ดอกเบี้ย <strong className="text-slate-200">{n.policyRatePct}%</strong>
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
