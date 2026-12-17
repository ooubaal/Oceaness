import React, { useMemo } from 'react';
import { RefreshCw, Bell, Waves } from 'lucide-react';
import {
  CountryLiquidityNode,
  EconomicCyclePhase,
  GlobalMacroCompass,
  RegionId,
} from '../../types/liquidity';
import { CountryFlag } from '../common/CountryFlag';
import { getShortCountryName } from '../../utils/formatters';

interface GlobalLiquidityCompassBarProps {
  compass: GlobalMacroCompass;
  allNodes: CountryLiquidityNode[];
  selectedRegion: RegionId | 'ALL';
  selectedNode: CountryLiquidityNode;
  isRefreshing: boolean;
  onRefresh: () => void;
  alertCount: number;
  onOpenAlerts: () => void;
  isHistoricalMode: boolean;
  historicalLabel?: string;
}

const SIMPLE_PHASES: Array<{ id: EconomicCyclePhase; labelTh: string }> = [
  { id: 'recovery', labelTh: '1. ฟื้นตัว' },
  { id: 'expansion', labelTh: '2. ขยายตัว' },
  { id: 'slowdown', labelTh: '3. ชะลอตัว' },
  { id: 'contraction', labelTh: '4. หลบภัย' },
];

const REGION_TITLES: Record<RegionId | 'ALL', string> = {
  ALL: 'โลก',
  APAC: 'เอเชีย-แปซิฟิก',
  NA: 'อเมริกาเหนือ',
  EU: 'ยุโรป',
  EM: 'ตลาดเกิดใหม่',
  GLOBAL: 'พูลไร้พรมแดน',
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
    () =>
      selectedRegion === 'ALL'
        ? allNodes
        : allNodes.filter((n) => n.region === selectedRegion),
    [allNodes, selectedRegion]
  );

  const scopeTitle = REGION_TITLES[selectedRegion];

  const scopeM2Trillion = useMemo(() => {
    if (selectedRegion === 'ALL') return compass.globalM2TrillionUsd;
    return Number(
      regionNodes.reduce((acc, n) => acc + n.m2AmountTrillionUsd, 0).toFixed(2)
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

  const sentimentText =
    compass.riskSentimentScore >= 56
      ? 'เงินไหลหาผลตอบแทน (กล้าเสี่ยง)'
      : compass.riskSentimentScore <= 42
      ? 'เงินไหลเข้าที่ปลอดภัย (หลบภัย)'
      : 'กระจายตัวสมดุล';

  return (
    <header className="border-b border-slate-800/80 bg-slate-950/95">
      <div className="mx-auto max-w-[1480px] px-4 py-3">
        {/* แถวบน: ชื่อแอปสั้นกระชับ + ปุ่มรีเฟรช & แจ้งเตือน */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950 shadow-md">
              <Waves className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-white">
                  OCEANESS
                </h1>
                <span className="text-xs text-slate-400">
                  แผนที่ติดตามกระแสเงินโลก & พยากรณ์การลงทุน
                </span>
                {isHistoricalMode && (
                  <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                    ย้อนเวลา: {historicalLabel}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-500/50 hover:text-white disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-cyan-400' : ''}`}
              />
              <span>อัปเดตข้อมูลสด</span>
            </button>

            <button
              type="button"
              onClick={onOpenAlerts}
              className="flex items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-950/40 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-900/50"
            >
              <Bell className="h-3.5 w-3.5 text-cyan-400" />
              <span>สัญญาณเด่น</span>
              {alertCount > 0 && (
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {alertCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* 3 การ์ดสรุปภาพรวม: ปรับตามภูมิภาคที่กดเลือก + เทียบประเทศที่โฟกัส */}
        <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {/* 1. ปริมาณเงิน M2 (เปลี่ยนตามภูมิภาคที่เลือก) */}
          <div className="flex items-center justify-between rounded-xl border border-slate-800/90 bg-slate-900/55 px-4 py-2.5">
            <div>
              <div className="text-xs text-slate-400">
                ปริมาณเงินในระบบ{scopeTitle} (M2)
              </div>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="text-lg font-extrabold text-white">
                  ${scopeM2Trillion.toFixed(1)} ล้านล้าน
                </span>
                <span
                  className={`text-xs font-bold ${
                    scopeM2YoY >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {scopeM2YoY >= 0 ? `+${scopeM2YoY}%` : `${scopeM2YoY}%`}
                </span>
              </div>
            </div>
            <span
              className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                compass.centralBankBalanceSheetTrend === 'expanding'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : compass.centralBankBalanceSheetTrend === 'contracting'
                  ? 'bg-rose-500/15 text-rose-300'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {compass.centralBankBalanceSheetTrend === 'expanding'
                ? 'เงินในตลาดเพิ่มขึ้น'
                : compass.centralBankBalanceSheetTrend === 'contracting'
                ? 'เงินถูกดึงออก'
                : 'ปริมาณเงินทรงตัว'}
            </span>
          </div>

          {/* 2. วัฏจักรเศรษฐกิจ (ปรับตามภูมิภาคที่เลือก + แสดงเทียบประเทศที่กำลังดูอยู่) */}
          <div className="flex flex-col justify-center rounded-xl border border-slate-800/90 bg-slate-900/55 px-4 py-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-400">
                วัฏจักรเศรษฐกิจ<strong className="text-slate-200">{scopeTitle}</strong>
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-950/50 px-2 py-0.5 text-[11px] font-bold text-cyan-200">
                <CountryFlag nodeId={selectedNode.id} />
                <span>
                  {getShortCountryName(selectedNode)}: {selectedNodePhaseLabel}
                </span>
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-4 gap-1">
              {SIMPLE_PHASES.map((p) => {
                const isRegionPhase = scopeCyclePhase === p.id;
                const isCountryPhase = selectedNode.cyclePhase === p.id;
                return (
                  <div
                    key={p.id}
                    className={`rounded-lg py-1 text-center text-[11px] font-bold transition ${
                      isRegionPhase && isCountryPhase
                        ? 'bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/70'
                        : isRegionPhase
                        ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
                        : isCountryPhase
                        ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/60'
                        : 'bg-slate-950/60 text-slate-500'
                    }`}
                  >
                    {p.labelTh}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. เข็มทิศกระแสเงิน + ราคาตลาดสด */}
          <div className="flex flex-col justify-center rounded-xl border border-slate-800/90 bg-slate-900/55 px-4 py-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">ทิศทางเงินโลก:</span>
              <span className="font-bold text-cyan-300">{sentimentText}</span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 via-cyan-400 to-emerald-400 transition-all duration-500"
                style={{ width: `${compass.riskSentimentScore}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
              {compass.usdThbRate && (
                <span>
                  บาท <strong className="text-emerald-300">{compass.usdThbRate}</strong>
                </span>
              )}
              <span>
                ทองคำ <strong className="text-amber-300">${compass.goldPriceUsd.toLocaleString()}</strong>
              </span>
              <span>
                Bitcoin <strong className="text-cyan-300">${compass.btcPriceUsd.toLocaleString()}</strong>
              </span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
