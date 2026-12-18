import React, { useMemo } from 'react';
import { RefreshCw, Bell, Waves } from 'lucide-react';
import {
  CountryLiquidityNode,
  EconomicCyclePhase,
  GlobalMacroCompass,
  RegionFilterId,
} from '../../types/liquidity';
import { CountryFlag } from '../common/CountryFlag';
import { getShortCountryName, nodeMatchesRegionFilter } from '../../utils/formatters';

interface GlobalLiquidityCompassBarProps {
  compass: GlobalMacroCompass;
  allNodes: CountryLiquidityNode[];
  selectedRegion: RegionFilterId;
  selectedNode: CountryLiquidityNode;
  isRefreshing: boolean;
  onRefresh: () => void;
  alertCount: number;
  onOpenAlerts: () => void;
  isHistoricalMode: boolean;
  historicalLabel?: string;
}

const SIMPLE_PHASES: Array<{ id: EconomicCyclePhase; labelTh: string }> = [
  { id: 'recovery', labelTh: '1.ฟื้นตัว' },
  { id: 'expansion', labelTh: '2.ขยายตัว' },
  { id: 'slowdown', labelTh: '3.ชะลอตัว' },
  { id: 'contraction', labelTh: '4.หลบภัย' },
];

const REGION_TITLES: Record<RegionFilterId, string> = {
  ALL: 'โลก',
  ASEAN: 'อาเซียน',
  BRICS: ' BRICS+',
  G7: ' G7+',
  APAC: 'เอเชีย',
  NA: 'อเมริกา',
  EU: 'ยุโรป',
  EM: 'ตลาดเกิดใหม่',
  GLOBAL: 'พูลโลก',
};

function computeDominantCycle(
  nodes: CountryLiquidityNode[],
  fallback: EconomicCyclePhase
): EconomicCyclePhase {
  if (nodes.length === 0) return fallback;
  const weights: Record<EconomicCyclePhase, number> = {
    recovery: 0,
    expansion: 0,
    slowdown: 0,
    contraction: 0,
  };
  nodes.forEach((n) => {
    weights[n.cyclePhase] += n.m2AmountTrillionUsd;
  });
  return (Object.keys(weights) as EconomicCyclePhase[]).sort(
    (a, b) => weights[b] - weights[a]
  )[0];
}

export const GlobalLiquidityCompassBar: React.FC<GlobalLiquidityCompassBarProps> = ({
  compass,
  allNodes,
  selectedRegion,
  selectedNode,
  isRefreshing,
  onRefresh,
  alertCount,
  onOpenAlerts,
  isHistoricalMode,
  historicalLabel,
}) => {
  const regionNodes = useMemo(
    () => allNodes.filter((n) => nodeMatchesRegionFilter(n, selectedRegion)),
    [allNodes, selectedRegion]
  );

  const scopeTitle = REGION_TITLES[selectedRegion];

  const scopeM2Trillion = useMemo(() => {
    if (selectedRegion === 'ALL') return compass.globalM2TrillionUsd;
    return Number(
      regionNodes.reduce((acc, n) => acc + n.m2AmountTrillionUsd, 0).toFixed(1)
    );
  }, [selectedRegion, compass.globalM2TrillionUsd, regionNodes]);

  const scopeM2YoY = useMemo(() => {
    if (selectedRegion === 'ALL') return compass.globalM2YoYPct;
    const total = regionNodes.reduce((acc, n) => acc + n.m2AmountTrillionUsd, 0) || 1;
    const weighted = regionNodes.reduce(
      (acc, n) => acc + n.m2YoYGrowthPct * n.m2AmountTrillionUsd,
      0
    );
    return Number((weighted / total).toFixed(1));
  }, [selectedRegion, compass.globalM2YoYPct, regionNodes]);

  const scopeCyclePhase = useMemo(
    () =>
      selectedRegion === 'ALL'
        ? compass.globalCyclePhase
        : computeDominantCycle(regionNodes, compass.globalCyclePhase),
    [selectedRegion, compass.globalCyclePhase, regionNodes]
  );

  const selectedNodePhaseLabel =
    SIMPLE_PHASES.find((p) => p.id === selectedNode.cyclePhase)?.labelTh ?? '';

  return (
    <header className="shrink-0 border-b border-slate-800/90 bg-slate-950/95 px-3 py-1.5">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2">
        {/* แบรนด์ + ป้ายย้อนเวลา */}
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950 shadow">
            <Waves className="h-4 w-4 stroke-[2.5]" />
          </div>
          <span className="text-sm font-black tracking-tight text-white">OCEANESS</span>
          {isHistoricalMode && (
            <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
              ย้อนเวลา {historicalLabel}
            </span>
          )}
        </div>

        {/* แถบตัวเลขมหภาคสำคัญแบบบรรทัดเดียวครบจบ */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {/* M2 โลก / ภูมิภาค */}
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1">
            <span className="text-slate-400">M2{scopeTitle}:</span>
            <strong className="text-white">${scopeM2Trillion.toFixed(1)}T</strong>
            <span className={scopeM2YoY >= 0 ? 'font-bold text-emerald-400' : 'font-bold text-rose-400'}>
              {scopeM2YoY >= 0 ? `+${scopeM2YoY}%` : `${scopeM2YoY}%`}
            </span>
          </div>

          {/* วัฏจักรเศรษฐกิจ 4 ระยะแบบกะทัดรัด */}
          <div className="hidden md:flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/80 px-2 py-0.5">
            <span className="mr-1 text-[10px] text-slate-400">วัฏจักร{scopeTitle}:</span>
            {SIMPLE_PHASES.map((p) => {
              const isReg = scopeCyclePhase === p.id;
              const isCountry = selectedNode.cyclePhase === p.id;
              return (
                <span
                  key={p.id}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    isReg && isCountry
                      ? 'bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/70'
                      : isReg
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : isCountry
                      ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/50'
                      : 'text-slate-500'
                  }`}
                >
                  {p.labelTh}
                </span>
              );
            })}
            <span className="ml-1 inline-flex items-center gap-1 rounded bg-slate-950 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200">
              <CountryFlag nodeId={selectedNode.id} />
              <span>
                {getShortCountryName(selectedNode)} {selectedNodePhaseLabel}
              </span>
            </span>
          </div>

          {/* ราคาตลาดสด */}
          <div className="hidden xl:flex items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-slate-400">
            {compass.usdThbRate && (
              <span>
                บาท <strong className="text-emerald-300">{compass.usdThbRate}</strong>
              </span>
            )}
            <span>
              ทอง <strong className="text-amber-300">${compass.goldPriceUsd.toLocaleString()}</strong>
            </span>
            <span>
              BTC <strong className="text-cyan-300">${compass.btcPriceUsd.toLocaleString()}</strong>
            </span>
            <span>
              US10Y <strong className="text-slate-200">{compass.us10yYield}%</strong>
            </span>
          </div>
        </div>

        {/* ปุ่มรีเฟรช + แจ้งเตือน */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-cyan-500/50 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin text-cyan-400' : ''}`} />
            <span className="hidden sm:inline">อัปเดตสด</span>
          </button>

          <button
            type="button"
            onClick={onOpenAlerts}
            className="flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-950/50 px-2.5 py-1 text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-900/60"
          >
            <Bell className="h-3 w-3 text-cyan-400" />
            <span>สัญญาณเด่น</span>
            {alertCount > 0 && (
              <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9.5px] font-bold text-white">
                {alertCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
