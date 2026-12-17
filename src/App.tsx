import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Globe2, LayoutGrid, Activity } from 'lucide-react';
import {
  AssetClassId,
  CountryLiquidityNode,
  ForecastHorizon,
  ForecastPrediction,
  GlobalMacroCompass,
  OceanCurrentArc,
  RegionId,
} from './types/liquidity';
import { QUARTERLY_SNAPSHOTS } from './data/quarterlyTimeline';
import { loadHybridLiquidityData } from './api/freeMarketPipeline';
import {
  computeAllNodeForecasts,
  detectLiquidityAnomalies,
} from './utils/probabilityEngine';
import { ASSET_META } from './utils/colorScale';
import { GlobalLiquidityCompassBar } from './components/compass/GlobalLiquidityCompassBar';
import { HighlightForNowBanner } from './components/highlight/HighlightForNowBanner';
import { CountryForecastInspector } from './components/inspector/CountryForecastInspector';
import { HistoricalReplayBar } from './components/timeline/HistoricalReplayBar';
import { SmartAlertsModal } from './components/alerts/SmartAlertsModal';

// Lazy-load heavy visualization views (Leaflet & D3) for fast initial load & clean chunking
const OceanWorldMap = lazy(() =>
  import('./components/map/OceanWorldMap').then((m) => ({ default: m.OceanWorldMap }))
);
const AssetTreemapHeatmap = lazy(() =>
  import('./components/map/AssetTreemapHeatmap').then((m) => ({
    default: m.AssetTreemapHeatmap,
  }))
);
const CycleBoardView = lazy(() =>
  import('./components/map/CycleBoardView').then((m) => ({ default: m.CycleBoardView }))
);

type ViewMode = 'map' | 'treemap' | 'cycle';

const REGION_OPTIONS: Array<{ id: RegionId | 'ALL'; labelTh: string }> = [
  { id: 'ALL', labelTh: 'ทั่วโลก' },
  { id: 'APAC', labelTh: 'เอเชีย' },
  { id: 'NA', labelTh: 'อเมริกา' },
  { id: 'EU', labelTh: 'ยุโรป' },
  { id: 'EM', labelTh: 'ตลาดเกิดใหม่' },
];

export const App: React.FC = () => {
  const liveDefault = QUARTERLY_SNAPSHOTS[QUARTERLY_SNAPSHOTS.length - 1];

  const [liveCompass, setLiveCompass] = useState<GlobalMacroCompass>(liveDefault.compass);
  const [liveNodes, setLiveNodes] = useState<CountryLiquidityNode[]>(liveDefault.nodes);
  const [liveCurrents, setLiveCurrents] = useState<OceanCurrentArc[]>(liveDefault.currents);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>('map');
  const [selectedRegion, setSelectedRegion] = useState<RegionId | 'ALL'>('ALL');
  const [selectedAssetFilter, setSelectedAssetFilter] = useState<AssetClassId | 'ALL'>('ALL');
  const [horizon, setHorizon] = useState<ForecastHorizon>('NOW');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('th');
  const [showCurrents, setShowCurrents] = useState(true);

  const [snapshotIdx, setSnapshotIdx] = useState<number>(QUARTERLY_SNAPSHOTS.length - 1);
  const [isPlayingHistory, setIsPlayingHistory] = useState(false);
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);

  const fetchLive = useCallback(async (force = false) => {
    setIsRefreshing(true);
    try {
      const bundle = await loadHybridLiquidityData(force);
      setLiveCompass(bundle.compass);
      setLiveNodes(bundle.nodes);
      setLiveCurrents(bundle.currents);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchLive(false);
    const timer = setInterval(() => fetchLive(false), 15 * 60 * 1000);
    return () => clearInterval(timer);
  }, [fetchLive]);

  useEffect(() => {
    if (!isPlayingHistory) return;
    const timer = setInterval(() => {
      setSnapshotIdx((prev) => (prev + 1) % QUARTERLY_SNAPSHOTS.length);
    }, 2600);
    return () => clearInterval(timer);
  }, [isPlayingHistory]);

  const effectiveSnapshots = useMemo(() => {
    return QUARTERLY_SNAPSHOTS.map((snap) =>
      snap.id === 'live-current'
        ? {
            ...snap,
            labelTh: `${snap.periodLabel} — ปัจจุบัน (สด) — M2 โลก $${liveCompass.globalM2TrillionUsd.toFixed(1)}T & เงินทุนหมุนเข้าตลาดเติบโต`,
            descriptionTh: `ภาพรวมไตรมาสปัจจุบัน (อัปเดตสดจาก FRED M2, World Bank, ECB FX และ Binance): สภาพคล่องโลกอยู่ที่ $${liveCompass.globalM2TrillionUsd.toFixed(1)}T (${liveCompass.globalM2YoYPct >= 0 ? '+' : ''}${liveCompass.globalM2YoYPct}% YoY) ทองคำอยู่ที่ $${liveCompass.goldPriceUsd.toLocaleString()} คู่กับกระแสเงินที่ไหลเข้าตลาดเติบโต ขณะที่ไทยอยู่ในระยะฟื้นตัวโดยมีเงินฝาก พันธบัตร และทองคำเป็นฐานสภาพคล่องหลัก`,
            compass: liveCompass,
            nodes: liveNodes,
            currents: liveCurrents,
          }
        : snap
    );
  }, [liveCompass, liveNodes, liveCurrents]);

  const currentSnapshot =
    effectiveSnapshots[snapshotIdx] ?? effectiveSnapshots[effectiveSnapshots.length - 1];
  const isHistoricalMode = currentSnapshot.id !== 'live-current';

  const filteredNodes = useMemo(() => {
    if (selectedRegion === 'ALL') return currentSnapshot.nodes;
    return currentSnapshot.nodes.filter((n) => n.region === selectedRegion);
  }, [currentSnapshot.nodes, selectedRegion]);

  // คำนวณพยากรณ์ Zero-Sum ครบทั้ง 5 กรอบเวลาล่วงหน้า (NOW, 1M, 3M, 6M, 12M) สำหรับวาดกราฟแนวโน้มทันทีเมื่อคลิกเลือกประเทศ
  const forecastsAllHorizons = useMemo(() => {
    const horizons: ForecastHorizon[] = ['NOW', '1M', '3M', '6M', '12M'];
    const result = {} as Record<ForecastHorizon, Record<string, ForecastPrediction>>;
    horizons.forEach((h) => {
      result[h] = computeAllNodeForecasts(
        currentSnapshot.nodes,
        currentSnapshot.compass,
        h
      );
    });
    return result;
  }, [currentSnapshot.nodes, currentSnapshot.compass]);

  const forecastsByNode = forecastsAllHorizons[horizon];

  const activeSelectedNode = useMemo(() => {
    return (
      currentSnapshot.nodes.find((n) => n.id === selectedNodeId) ??
      filteredNodes[0] ??
      currentSnapshot.nodes[0]
    );
  }, [currentSnapshot.nodes, filteredNodes, selectedNodeId]);

  const anomalies = useMemo(
    () =>
      detectLiquidityAnomalies(
        currentSnapshot.nodes,
        currentSnapshot.compass,
        forecastsByNode
      ),
    [currentSnapshot.nodes, currentSnapshot.compass, forecastsByNode]
  );

  const handleSelectRegion = useCallback(
    (regId: RegionId | 'ALL') => {
      setSelectedRegion(regId);
      if (regId === 'ALL') return;
      // หากประเทศที่เลือกอยู่ไม่ได้อยู่ในภูมิภาคใหม่ ให้สลับไปประเทศหลักของภูมิภาคนั้นอัตโนมัติเพื่อความสอดคล้อง
      const currentInRegion = currentSnapshot.nodes.some(
        (n) => n.id === selectedNodeId && n.region === regId
      );
      if (!currentInRegion) {
        const topInRegion = currentSnapshot.nodes
          .filter((n) => n.region === regId)
          .sort((a, b) => b.globalM2SharePct - a.globalM2SharePct)[0];
        if (topInRegion) setSelectedNodeId(topInRegion.id);
      }
    },
    [currentSnapshot.nodes, selectedNodeId]
  );

  const handleSelectCountry = useCallback(
    (nodeId: string) => {
      setSelectedNodeId(nodeId);
      const target = currentSnapshot.nodes.find((n) => n.id === nodeId);
      if (target && selectedRegion !== 'ALL' && target.region !== selectedRegion) {
        setSelectedRegion('ALL');
      }
    },
    [currentSnapshot.nodes, selectedRegion]
  );

  return (
    <div className="min-h-screen bg-[#040914] text-slate-100">
      <GlobalLiquidityCompassBar
        compass={currentSnapshot.compass}
        allNodes={currentSnapshot.nodes}
        selectedRegion={selectedRegion}
        selectedNode={activeSelectedNode}
        isRefreshing={isRefreshing}
        onRefresh={() => fetchLive(true)}
        alertCount={anomalies.length}
        onOpenAlerts={() => setIsAlertsOpen(true)}
        isHistoricalMode={isHistoricalMode}
        historicalLabel={currentSnapshot.periodLabel}
      />

      <HighlightForNowBanner
        nodes={currentSnapshot.nodes}
        compass={currentSnapshot.compass}
        forecastsCurrentView={forecastsByNode}
        horizon={horizon}
        isHistoricalMode={isHistoricalMode}
        periodLabel={currentSnapshot.periodLabel}
        onSelectNode={handleSelectCountry}
        onSelectAssetFilter={(asset) =>
          setSelectedAssetFilter((prev) => (prev === asset ? 'ALL' : asset))
        }
      />

      <div className="mx-auto max-w-[1480px] px-4 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800/90 bg-slate-900/65 px-3 py-2 shadow-lg">
          <div className="flex items-center gap-1 rounded-xl bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                viewMode === 'map'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Globe2 className="h-3.5 w-3.5" />
              <span>แผนที่โลก</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('treemap')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                viewMode === 'treemap'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>ตารางสัดส่วนเงิน</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cycle')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                viewMode === 'cycle'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span>กระดานวัฏจักร</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {REGION_OPTIONS.map((reg) => (
              <button
                key={reg.id}
                type="button"
                onClick={() => handleSelectRegion(reg.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  selectedRegion === reg.id
                    ? 'bg-slate-800 text-cyan-300 ring-1 ring-cyan-500/50'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {reg.labelTh}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedAssetFilter('ALL')}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                selectedAssetFilter === 'ALL'
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              ทุกสินทรัพย์
            </button>
            {(Object.keys(ASSET_META) as AssetClassId[]).map((assetId) => {
              const meta = ASSET_META[assetId];
              return (
                <button
                  key={assetId}
                  type="button"
                  onClick={() => setSelectedAssetFilter(assetId)}
                  className={`rounded-lg px-2 py-1 text-xs font-medium transition ${
                    selectedAssetFilter === assetId
                      ? 'bg-slate-800 text-white ring-1 ring-cyan-400'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {meta.emoji} {meta.shortTh}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <main className="mx-auto grid max-w-[1480px] grid-cols-1 gap-4 px-4 py-3.5 lg:grid-cols-12">
        <div className="flex flex-col gap-3 lg:col-span-8">
          <Suspense
            fallback={
              <div className="flex h-[560px] w-full items-center justify-center rounded-2xl border border-slate-800/90 bg-slate-950 text-xs text-slate-400">
                กำลังโหลดแผนภาพ...
              </div>
            }
          >
            {viewMode === 'map' && (
              <OceanWorldMap
                nodes={filteredNodes}
                allNodes={currentSnapshot.nodes}
                currents={currentSnapshot.currents}
                forecastsByNode={forecastsByNode}
                horizon={horizon}
                selectedRegion={selectedRegion}
                selectedAssetFilter={selectedAssetFilter}
                selectedNodeId={activeSelectedNode.id}
                onSelectNode={handleSelectCountry}
                showCurrents={showCurrents}
                onToggleCurrents={() => setShowCurrents((v) => !v)}
              />
            )}
            {viewMode === 'treemap' && (
              <AssetTreemapHeatmap
                nodes={filteredNodes}
                forecastsByNode={forecastsByNode}
                horizon={horizon}
                selectedAssetFilter={selectedAssetFilter}
                selectedNodeId={activeSelectedNode.id}
                onSelectNode={handleSelectCountry}
              />
            )}
            {viewMode === 'cycle' && (
              <CycleBoardView
                nodes={filteredNodes}
                forecastsByNode={forecastsByNode}
                horizon={horizon}
                selectedNodeId={activeSelectedNode.id}
                onSelectNode={handleSelectCountry}
              />
            )}
          </Suspense>

          <HistoricalReplayBar
            snapshots={effectiveSnapshots}
            activeIndex={snapshotIdx}
            onSelectIndex={(idx) => {
              setIsPlayingHistory(false);
              setSnapshotIdx(idx);
            }}
            isPlaying={isPlayingHistory}
            onTogglePlay={() => setIsPlayingHistory((p) => !p)}
          />
        </div>

        <div className="lg:col-span-4">
          <CountryForecastInspector
            node={activeSelectedNode}
            allNodes={currentSnapshot.nodes}
            forecastsAllHorizons={forecastsAllHorizons}
            compass={currentSnapshot.compass}
            horizon={horizon}
            isHistoricalMode={isHistoricalMode}
            onChangeHorizon={setHorizon}
            onSelectNode={handleSelectCountry}
          />
        </div>
      </main>

      <SmartAlertsModal
        isOpen={isAlertsOpen}
        onClose={() => setIsAlertsOpen(false)}
        alerts={anomalies}
        onJumpToNode={handleSelectCountry}
      />
    </div>
  );
};

export default App;
