import React, { useEffect, useMemo, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Polyline,
  Marker,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import { ZoomIn, ZoomOut, RotateCcw, Waves } from 'lucide-react';
import {
  AssetClassId,
  CountryLiquidityNode,
  ForecastHorizon,
  ForecastPrediction,
  OceanCurrentArc,
  RegionFilterId,
} from '../../types/liquidity';
import { ASSET_META, getFlowHeatColor } from '../../utils/colorScale';
import { getShortCountryName } from '../../utils/formatters';
import { getCountryFlagSvgHtml } from '../common/CountryFlag';

interface OceanWorldMapProps {
  nodes: CountryLiquidityNode[];
  allNodes: CountryLiquidityNode[];
  currents: OceanCurrentArc[];
  forecastsByNode: Record<string, ForecastPrediction>;
  horizon: ForecastHorizon;
  selectedRegion: RegionFilterId;
  selectedAssetFilter: AssetClassId | 'ALL';
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  showCurrents: boolean;
  onToggleCurrents: () => void;
}

const REGION_VIEWPORTS: Record<RegionFilterId, { center: [number, number]; zoom: number }> = {
  ALL: { center: [20, 18], zoom: 2 },
  ASEAN: { center: [8, 102], zoom: 4 },
  BRICS: { center: [8, 46], zoom: 2 },
  G7: { center: [24, 15], zoom: 2 },
  NA: { center: [39, -96], zoom: 4 },
  EU: { center: [50, 8], zoom: 4 },
  APAC: { center: [12, 118], zoom: 3 },
  EM: { center: [6, 38], zoom: 2 },
  GLOBAL: { center: [20, -25], zoom: 3 },
};

function MapViewportController({
  selectedRegion,
  selectedNode,
}: {
  selectedRegion: RegionFilterId;
  selectedNode: CountryLiquidityNode | null;
}) {
  const map = useMap();
  const isInitialMount = React.useRef(true);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (selectedNode) {
      map.flyTo(selectedNode.coordinates, Math.max(map.getZoom(), 3), {
        duration: 0.8,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNode?.id, map]);

  useEffect(() => {
    const vp = REGION_VIEWPORTS[selectedRegion] || REGION_VIEWPORTS.ALL;
    map.flyTo(vp.center, vp.zoom, { duration: 0.8 });
  }, [selectedRegion, map]);

  return null;
}

function MapZoomObserver({ onZoomChange }: { onZoomChange: (z: number) => void }) {
  useMapEvents({
    zoomend: (e) => {
      onZoomChange(e.target.getZoom());
    },
  });
  return null;
}

function CustomZoomButtons() {
  const map = useMap();
  return (
    <div className="absolute right-3 top-3 z-[500] flex flex-col gap-1.5">
      <button
        type="button"
        onClick={() => map.zoomIn()}
        title="ซูมเข้า"
        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/90 text-slate-200 shadow-lg hover:border-cyan-400 hover:text-cyan-300"
      >
        <ZoomIn className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => map.zoomOut()}
        title="ซูมออก"
        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/90 text-slate-200 shadow-lg hover:border-cyan-400 hover:text-cyan-300"
      >
        <ZoomOut className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => map.setView([24, 15], 2, { animate: true })}
        title="ดูแผนที่ทั้งโลก"
        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/90 text-slate-200 shadow-lg hover:border-cyan-400 hover:text-cyan-300"
      >
        <RotateCcw className="h-4 w-4" />
      </button>
    </div>
  );
}

function buildCurvedPositions(
  from: [number, number],
  to: [number, number],
  steps = 28
): [number, number][] {
  const midLat = (from[0] + to[0]) / 2;
  const midLng = (from[1] + to[1]) / 2;
  const dLat = to[0] - from[0];
  const dLng = to[1] - from[1];
  const offsetLat = midLat + Math.min(18, Math.max(-18, Math.abs(dLng) * 0.14));
  const offsetLng = midLng - dLat * 0.12;

  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const lat = (1 - t) * (1 - t) * from[0] + 2 * (1 - t) * t * offsetLat + t * t * to[0];
    const lng = (1 - t) * (1 - t) * from[1] + 2 * (1 - t) * t * offsetLng + t * t * to[1];
    pts.push([lat, lng]);
  }
  return pts;
}

/**
 * คำนวณพิกัดและมุมหมุนของหัวลูกศร (องศาตามแกนหน้าจอ Mercator) ณ จุด t บนเส้นโค้ง
 */
function getArrowPoseAt(curvePts: [number, number][], ratio: number): {
  pos: [number, number];
  angleDeg: number;
} {
  const idx = Math.max(1, Math.min(curvePts.length - 2, Math.round((curvePts.length - 1) * ratio)));
  const prev = curvePts[idx - 1];
  const curr = curvePts[idx];
  const next = curvePts[idx + 1];

  const latRad = (curr[0] * Math.PI) / 180;
  const dx = next[1] - prev[1];
  const dy = -(next[0] - prev[0]) / Math.max(0.2, Math.cos(latRad)); // แปลงเป็นแกน Y ลงล่างของหน้าจอ
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

  return { pos: curr, angleDeg };
}

export const OceanWorldMap: React.FC<OceanWorldMapProps> = ({
  nodes,
  allNodes,
  currents,
  forecastsByNode,
  horizon,
  selectedRegion,
  selectedAssetFilter,
  selectedNodeId,
  onSelectNode,
  showCurrents,
  onToggleCurrents,
}) => {
  const [currentZoom, setCurrentZoom] = useState<number>(2);

  const allNodeMap = useMemo(() => {
    const m = new Map<string, CountryLiquidityNode>();
    allNodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [allNodes]);

  const visibleIds = useMemo(() => new Set(nodes.map((n) => n.id)), [nodes]);
  const selectedNode = selectedNodeId ? allNodeMap.get(selectedNodeId) ?? null : null;

  return (
    <div className="relative h-[400px] w-full overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-950 shadow-2xl lg:h-full lg:min-h-0">
      {/* แถบคำแนะนำด้านบนซ้าย */}
      <div className="absolute left-3 top-3 z-[500] flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleCurrents}
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-lg backdrop-blur transition ${
            showCurrents
              ? 'border-cyan-500/60 bg-cyan-950/85 text-cyan-200'
              : 'border-slate-700 bg-slate-900/85 text-slate-400 hover:text-white'
          }`}
        >
          <Waves className="h-3.5 w-3.5 text-cyan-400" />
          <span>{showCurrents ? 'แสดงเส้นเงินไหล' : 'ซ่อนเส้นเงินไหล'}</span>
        </button>

        <div className="hidden sm:block rounded-xl border border-slate-800/90 bg-slate-950/85 px-3 py-1.5 text-xs text-slate-300 shadow-lg backdrop-blur">
          คลิกที่ประเทศใดก็ได้เพื่อดูคำทำนายด้านขวา
        </div>
      </div>

      <MapContainer
        center={[24, 15]}
        zoom={2}
        minZoom={2}
        maxZoom={7}
        scrollWheelZoom={true}
        zoomControl={false}
        worldCopyJump={true}
        className="h-full w-full bg-[#060d18]"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          className="ocean-dark-tiles"
        />

        <MapViewportController selectedRegion={selectedRegion} selectedNode={selectedNode} />
        <MapZoomObserver onZoomChange={setCurrentZoom} />
        <CustomZoomButtons />

        {/* วาดเส้นกระแสน้ำเงินทุน (คงเส้นข้ามภูมิภาคไว้แม้จะกรองดูเฉพาะทวีป) */}
        {showCurrents &&
          currents.map((arc) => {
            const fromNode = allNodeMap.get(arc.fromNodeId);
            const toNode = allNodeMap.get(arc.toNodeId);
            if (!fromNode || !toNode) return null;
            if (!visibleIds.has(arc.fromNodeId) && !visibleIds.has(arc.toNodeId)) {
              return null;
            }
            if (selectedAssetFilter !== 'ALL' && arc.dominantAsset !== selectedAssetFilter) {
              return null;
            }
            const curvePts = buildCurvedPositions(fromNode.coordinates, toNode.coordinates);
            const assetMeta = ASSET_META[arc.dominantAsset];
            const arrow1 = getArrowPoseAt(curvePts, 0.36);
            const arrow2 = getArrowPoseAt(curvePts, 0.72);

            const makeArrowIcon = (angleDeg: number, delaySec: number) =>
              L.divIcon({
                className: 'ocean-div-icon',
                iconSize: [20, 20],
                iconAnchor: [10, 10],
                html: `<div style="width:20px;height:20px;display:flex;align-items:center;justify-content:center;transform:rotate(${angleDeg.toFixed(
                  1
                )}deg);">
                  <svg class="ocean-arrow-head" style="animation-delay:${delaySec}s;filter:drop-shadow(0 0 5px ${
                  assetMeta.accentColor
                });" width="16" height="16" viewBox="0 0 16 16">
                    <path d="M2 2.5 L14 8 L2 13.5 L5.2 8 Z" fill="${
                      assetMeta.accentColor
                    }" stroke="#040914" stroke-width="1"/>
                  </svg>
                </div>`,
              });

            return (
              <React.Fragment key={arc.id}>
                <Polyline
                  positions={curvePts}
                  pathOptions={{
                    color: assetMeta.accentColor,
                    weight: 6,
                    opacity: 0.22,
                  }}
                />
                <Polyline
                  positions={curvePts}
                  pathOptions={{
                    color: assetMeta.accentColor,
                    weight: 3,
                    opacity: 0.95,
                    dashArray: '12 10',
                    className: 'ocean-current-line',
                  }}
                >
                  <Tooltip sticky>
                    <div className="text-xs">
                      <div className="font-bold text-slate-900">
                        {fromNode.nameTh} → {toNode.nameTh}
                      </div>
                      <div className="mt-0.5 text-slate-700">{arc.reasonTh}</div>
                    </div>
                  </Tooltip>
                </Polyline>
                <Marker position={arrow1.pos} icon={makeArrowIcon(arrow1.angleDeg, 0)} interactive={false} />
                <Marker position={arrow2.pos} icon={makeArrowIcon(arrow2.angleDeg, 0.55)} interactive={false} />
              </React.Fragment>
            );
          })}

        {/* วาดวงกลม Heatmap และกล่องข้อมูลประเทศแบบคลีน เข้าใจง่าย */}
        {nodes.map((node) => {
          const forecast = forecastsByNode[node.id];
          const activeFlow =
            horizon === 'NOW' ? node.netFlowScore : forecast?.projectedNetFlowScore ?? node.netFlowScore;

          const filteredAssetFlow =
            selectedAssetFilter !== 'ALL'
              ? horizon === 'NOW'
                ? node.assets.find((a) => a.assetClass === selectedAssetFilter)?.flowScore
                : forecast?.projectedAssetFlows?.[selectedAssetFilter]
              : undefined;

          const effectiveFlow = filteredAssetFlow ?? activeFlow;
          const heatColor = getFlowHeatColor(effectiveFlow);
          const outerRadius = Math.max(20, Math.sqrt(node.globalM2SharePct) * 11);
          const isSelected = selectedNodeId === node.id;

          const sortedAssets = [...node.assets]
            .filter((a) => a.sharePct > 0)
            .map((a) => ({
              ...a,
              displayPct:
                horizon === 'NOW'
                  ? a.sharePct
                  : forecast?.projectedAssetProbabilities[a.assetClass] ?? a.sharePct,
            }))
            .sort((a, b) => b.displayPct - a.displayPct);

          const dominantAsset = sortedAssets[0];
          const weakestAsset =
            sortedAssets.length > 1 ? sortedAssets[sortedAssets.length - 1] : null;

          const domMeta = dominantAsset ? ASSET_META[dominantAsset.assetClass] : ASSET_META.cash;
          const weakMeta = weakestAsset ? ASSET_META[weakestAsset.assetClass] : null;
          const flagSvg = getCountryFlagSvgHtml(node.id);
          const shortName = getShortCountryName(node);

          const isExpandedCard = isSelected || currentZoom >= 3;
          const metricText =
            horizon === 'NOW'
              ? `${node.globalM2SharePct}%`
              : `${forecast?.inflowProbabilityPct ?? 50}%`;

          const cardHtml = `
            <div class="ocean-node-card ${isExpandedCard ? 'is-expanded' : ''} ${
            isSelected ? 'ring-2 ring-cyan-400 scale-105' : ''
          }" style="border-color: ${isSelected ? '#22d3ee' : heatColor + '99'};">
              <div class="flex items-center justify-between gap-1.5">
                <span class="inline-flex items-center gap-1 font-bold text-[10.5px] text-white">
                  ${flagSvg}
                  <span>${shortName}</span>
                </span>
                <span class="inline-flex items-center gap-0.5 text-[10px] font-extrabold px-1 py-0.2 rounded shrink-0" style="background:${heatColor}33; color:${
            effectiveFlow >= 0 ? '#6ee7b7' : '#fda4af'
          }">
                  <span style="font-size:9.5px">${domMeta.emoji}</span>
                  <span>${metricText}</span>
                </span>
              </div>
              <div class="ocean-card-detail mt-1 items-center justify-between gap-1">
                <span class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold bg-slate-800/95 text-white" style="border: 1px solid ${domMeta.accentColor}88">
                  <span>${domMeta.emoji}</span>
                  <span>${domMeta.shortTh} ${dominantAsset?.displayPct ?? 0}%</span>
                </span>
                ${
                  weakMeta && weakestAsset
                    ? `<span class="inline-flex items-center rounded px-1 py-0.5 text-[9px] text-slate-400 opacity-55" title="สัดส่วนน้อยสุด: ${weakMeta.labelTh}">
                        ${weakMeta.emoji}${weakestAsset.displayPct}%
                      </span>`
                    : ''
                }
              </div>
            </div>
          `;

          // จัดมุมยึดป้าย (Anchor Offset) แยกทิศทางในโซนหนาแน่น (ยุโรป, ตะวันออกกลาง/อินเดีย, เอเชียตะวันออก/อาเซียน) เพื่อไม่ให้ป้ายทับกันที่ Zoom 2
          const compactAnchorOffsets: Record<string, [number, number]> = {
            us: [56, 14],
            latam: [58, 14],
            'global-digital': [68, 14],
            uk: [108, 32],
            eu: [-6, 28],
            ch: [98, -6],
            me: [142, 30],
            in: [86, 10],
            za: [54, 14],
            cn: [84, 34],
            'kr-tw': [-8, 12],
            jp: [44, 30],
            th: [28, 20],
            asean: [48, -10],
            'au-ca': [54, 14],
          };
          const [ax, ay] = compactAnchorOffsets[node.id] ?? [56, 14];

          const divIcon = L.divIcon({
            html: cardHtml,
            className: 'ocean-div-icon',
            iconSize: isExpandedCard ? [142, 48] : [116, 26],
            iconAnchor: [ax, ay],
          });

          return (
            <React.Fragment key={node.id}>
              <CircleMarker
                center={node.coordinates}
                radius={outerRadius * 1.4}
                pathOptions={{
                  fillColor: heatColor,
                  fillOpacity: 0.18,
                  stroke: false,
                }}
                eventHandlers={{ click: () => onSelectNode(node.id) }}
              />
              <CircleMarker
                center={node.coordinates}
                radius={outerRadius}
                pathOptions={{
                  fillColor: heatColor,
                  fillOpacity: 0.42,
                  color: isSelected ? '#22d3ee' : heatColor,
                  weight: isSelected ? 2.5 : 1.2,
                }}
                eventHandlers={{ click: () => onSelectNode(node.id) }}
              />
              <Marker
                position={node.coordinates}
                icon={divIcon}
                zIndexOffset={isSelected ? 900 : 0}
                eventHandlers={{ click: () => onSelectNode(node.id) }}
              >
                <Tooltip direction="top" offset={[0, -24]}>
                  <div className="max-w-[230px] text-xs">
                    <div className="font-bold text-slate-900">
                      {node.nameTh} (${node.m2AmountTrillionUsd} ล้านล้าน)
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-700">{node.summaryTh}</div>
                  </div>
                </Tooltip>
              </Marker>
            </React.Fragment>
          );
        })}
      </MapContainer>

      {/* คำอธิบายสั้นๆ เข้าใจง่าย */}
      <div className="absolute bottom-3 left-3 z-[500] flex flex-wrap items-center gap-3 rounded-xl border border-slate-800/90 bg-slate-950/90 px-3.5 py-2 text-xs text-slate-300 shadow-lg backdrop-blur">
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <span>สีเขียว = เงินไหลเข้า</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-rose-500" />
          <span>สีแดง = เงินไหลออก</span>
        </div>
        <span className="hidden sm:inline text-slate-600">|</span>
        <span className="hidden sm:inline text-slate-400">
          วงกลมใหญ่ = ปริมาณเงินมาก • ไอคอนจาง = สินทรัพย์อ่อนแอ
        </span>
      </div>
    </div>
  );
};
