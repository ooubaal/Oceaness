import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Globe2, LayoutGrid, Activity } from 'lucide-react';
import {
  AssetClassId,
  CountryLiquidityNode,
  ForecastHorizon,
  ForecastPrediction,
  GlobalMacroCompass,
  OceanCurrentArc,
  RegionFilterId,
} from './types/liquidity';
import { QUARTERLY_SNAPSHOTS } from './data/quarterlyTimeline';
import { loadHybridLiquidityData } from './api/freeMarketPipeline';
import {
  computeAllNodeForecasts,
  detectLiquidityAnomalies,
} from './utils/probabilityEngine';
import { ASSET_META, CYCLE_META } from './utils/colorScale';
import { getShortCountryName, nodeMatchesRegionFilter } from './utils/formatters';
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

const REGION_OPTIONS: Array<{
  id: RegionFilterId;
  labelTh: string;
  titleTh: string;
  isBloc?: boolean;
}> = [
  { id: 'ALL', labelTh: 'ทั่วโลก', titleTh: 'ดูทุกภูมิภาคทั่วโลก (15 โหนด = 100% M2)' },
  { id: 'ASEAN', labelTh: 'ASEAN', titleTh: 'กลุ่มอาเซียน (ประเทศไทย + สิงคโปร์ & อาเซียน)', isBloc: true },
  { id: 'BRICS', labelTh: 'BRICS+', titleTh: 'ตัวแทนกลุ่มขั้วอำนาจ BRICS+ (จีน อินเดีย บราซิล แอฟริกาใต้ และ UAE/GCC)', isBloc: true },
  { id: 'G7', labelTh: 'G7+', titleTh: 'กลุ่ม G7 & พันธมิตรตลาดพัฒนาแล้วตะวันตก (สหรัฐฯ ยูโรโซน ญี่ปุ่น อังกฤษ แคนาดา และออสเตรเลีย)', isBloc: true },
  { id: 'APAC', labelTh: 'เอเชีย', titleTh: 'ภูมิภาคเอเชีย-แปซิฟิก' },
  { id: 'NA', labelTh: 'อเมริกา', titleTh: 'ทวีปอเมริกาเหนือ' },
  { id: 'EU', labelTh: 'ยุโรป', titleTh: 'ทวีปยุโรป & สวิตเซอร์แลนด์' },
  { id: 'EM', labelTh: 'เกิดใหม่', titleTh: 'ตลาดเกิดใหม่ (Emerging Markets)' },
];

export const App: React.FC = () => {
  const liveDefault = QUARTERLY_SNAPSHOTS[QUARTERLY_SNAPSHOTS.length - 1];

  const [liveCompass, setLiveCompass] = useState<GlobalMacroCompass>(liveDefault.compass);
  const [liveNodes, setLiveNodes] = useState<CountryLiquidityNode[]>(liveDefault.nodes);
  const [liveCurrents, setLiveCurrents] = useState<OceanCurrentArc[]>(liveDefault.currents);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>('map');
  const [selectedRegion, setSelectedRegion] = useState<RegionFilterId>('ALL');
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
    const topLiveNode = [...liveNodes].sort((a, b) => b.netFlowScore - a.netFlowScore)[0];
    const thLive = liveNodes.find((n) => n.id === 'th');
    const thCycleLabel = thLive ? CYCLE_META[thLive.cyclePhase].labelTh : 'ระยะฟื้นตัว';
    const thTopAssetsLabel = thLive
      ? [...thLive.assets]
          .sort((a, b) => b.sharePct - a.sharePct)
          .slice(0, 2)
          .map((a) => ASSET_META[a.assetClass].shortTh)
          .join('และ')
      : 'เงินสดและพันธบัตร';
    const topLeaderName = topLiveNode ? getShortCountryName(topLiveNode) : 'ตลาดเติบโต';

    return QUARTERLY_SNAPSHOTS.map((snap) =>
      snap.id === 'live-current'
        ? {
            ...snap,
            labelTh: `${snap.periodLabel} — ปัจจุบัน (สด) — M2 โลก $${liveCompass.globalM2TrillionUsd.toFixed(1)}T • กระแสเงินเด่นที่${topLeaderName}`,
            descriptionTh: `ภาพรวมไตรมาสปัจจุบัน (ข้อมูลสดจาก FRED, IMF/World Bank, Yahoo GC=F และ ECB): สภาพคล่องโลกอยู่ที่ $${liveCompass.globalM2TrillionUsd.toFixed(1)}T (${liveCompass.globalM2YoYPct >= 0 ? '+' : ''}${liveCompass.globalM2YoYPct}% YoY) DXY ${liveCompass.dxyIndex} ทองคำ $${liveCompass.goldPriceUsd.toLocaleString()} โดยมี${topLeaderName}นำกระแสเงินไหลเข้า ขณะที่ไทยอยู่ใน${thCycleLabel} และมี${thTopAssetsLabel}เป็นฐานสภาพคล่องหลัก`,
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
    return currentSnapshot.nodes.filter((n) => nodeMatchesRegionFilter(n, selectedRegion));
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
    (regId: RegionFilterId) => {
      setSelectedRegion(regId);
      if (regId === 'ALL') return;
      // หากประเทศที่เลือกอยู่ไม่ได้อยู่ในภูมิภาค/กลุ่มใหม่ ให้สลับไปประเทศหลักของกลุ่มนั้นอัตโนมัติ (ถ้าเป็น ASEAN ให้โฟกัสไทยก่อน)
      const currentInRegion = currentSnapshot.nodes.some(
        (n) => n.id === selectedNodeId && nodeMatchesRegionFilter(n, regId)
      );
      if (!currentInRegion) {
        if (regId === 'ASEAN') {
          setSelectedNodeId('th');
          return;
        }
        const topInRegion = currentSnapshot.nodes
          .filter((n) => nodeMatchesRegionFilter(n, regId))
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
      if (target && selectedRegion !== 'ALL' && !nodeMatchesRegionFilter(target, selectedRegion)) {
        setSelectedRegion('ALL');
      }
    },
    [currentSnapshot.nodes, selectedRegion]
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#040914] text-slate-100 lg:h-screen lg:overflow-hidden">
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

      {/* พื้นที่หลักแบบ Single-Screen Cockpit (เต็ม 100vh บนเดสก์ท็อป อ่านครบทุกอย่างไม่ต้องเลื่อน) */}
      <main className="mx-auto grid w-full max-w-[1680px] flex-1 min-h-0 grid-cols-1 gap-2.5 px-3 py-2 lg:grid-cols-12">
        <div className="flex min-h-0 flex-col gap-2 lg:col-span-7 xl:col-span-8">
          {/* แถบเครื่องมือมุมมอง + ภูมิภาค + สินทรัพย์ (แถวเดียวกะทัดรัด) */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 rounded-xl border border-slate-800/90 bg-slate-900/70 px-2.5 py-1.5 shadow">
            <div className="flex items-center gap-0.5 rounded-lg bg-slate-950 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                  viewMode === 'map'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Globe2 className="h-3 w-3" />
                <span>แผนที่โลก</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('treemap')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                  viewMode === 'treemap'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <LayoutGrid className="h-3 w-3" />
                <span>ตารางสัดส่วน</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cycle')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                  viewMode === 'cycle'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Activity className="h-3 w-3" />
                <span>กระดานวัฏจักร</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-0.5">
              {REGION_OPTIONS.map((reg) => (
                <button
                  key={reg.id}
                  type="button"
                  title={reg.titleTh}
                  onClick={() => handleSelectRegion(reg.id)}
                  className={`rounded-md px-1.5 py-1 text-[10.5px] font-semibold transition ${
                    selectedRegion === reg.id
                      ? reg.isBloc
                        ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/60'
                        : 'bg-slate-800 text-cyan-300 ring-1 ring-cyan-500/50'
                      : reg.isBloc
                      ? 'text-amber-200/80 hover:bg-slate-800/70 hover:text-amber-200'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {reg.labelTh}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-0.5">
              <button
                type="button"
                onClick={() => setSelectedAssetFilter('ALL')}
                className={`rounded-md px-1.5 py-1 text-[10.5px] font-semibold transition ${
                  selectedAssetFilter === 'ALL'
                    ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                ทั้งหมด
              </button>
              {(Object.keys(ASSET_META) as AssetClassId[]).map((assetId) => {
                const meta = ASSET_META[assetId];
                return (
                  <button
                    key={assetId}
                    type="button"
                    onClick={() => setSelectedAssetFilter(assetId)}
                    title={meta.labelTh}
                    className={`rounded-md px-1.5 py-1 text-[10.5px] font-medium transition ${
                      selectedAssetFilter === assetId
                        ? 'bg-slate-800 text-white ring-1 ring-cyan-400'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {meta.emoji} <span className="hidden 2xl:inline">{meta.shortTh}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* พื้นที่แผนที่ / ตาราง / กระดานวัฏจักร ยืดหยุ่นเต็มพื้นที่ที่เหลือ */}
          <div className="flex-1 min-h-0">
            <Suspense
              fallback={
                <div className="flex h-full min-h-[340px] w-full items-center justify-center rounded-2xl border border-slate-800/90 bg-slate-950 text-xs text-slate-400">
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
          </div>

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

        <div className="min-h-0 lg:col-span-5 xl:col-span-4">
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
