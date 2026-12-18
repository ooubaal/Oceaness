import React, { useEffect, useMemo, useRef, useState } from 'react';
import { group as d3Group } from 'd3-array';
import { hierarchy as d3Hierarchy, treemap as d3Treemap } from 'd3-hierarchy';
import { select as d3Select } from 'd3-selection';
import { zoom as d3Zoom, zoomIdentity, ZoomBehavior } from 'd3-zoom';
import 'd3-transition';
import { ZoomIn, ZoomOut, RotateCcw, Layers } from 'lucide-react';
import {
  AssetClassId,
  CountryLiquidityNode,
  ForecastHorizon,
  ForecastPrediction,
} from '../../types/liquidity';
import { ASSET_META, getFlowHeatColor } from '../../utils/colorScale';

interface AssetTreemapHeatmapProps {
  nodes: CountryLiquidityNode[];
  forecastsByNode: Record<string, ForecastPrediction>;
  horizon: ForecastHorizon;
  selectedAssetFilter: AssetClassId | 'ALL';
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
}

interface TreemapLeafData {
  name: string;
  nodeId: string;
  countryNameTh: string;
  assetClass: AssetClassId;
  valueUsdTrillion: number;
  shareInCountryPct: number;
  flowScore: number;
  isDominantInCountry: boolean;
  isWeakInCountry: boolean;
}

interface HierarchyGroup {
  name: string;
  children: Array<HierarchyGroup | TreemapLeafData>;
}

export const AssetTreemapHeatmap: React.FC<AssetTreemapHeatmapProps> = ({
  nodes,
  forecastsByNode,
  horizon,
  selectedAssetFilter,
  selectedNodeId,
  onSelectNode,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const gRef = useRef<SVGGElement | null>(null);
  const zoomBehaviorRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [groupBy, setGroupBy] = useState<'country' | 'asset'>('country');
  const [hoveredLeaf, setHoveredLeaf] = useState<TreemapLeafData | null>(null);

  const width = 960;
  const height = 500;

  const hierarchyRoot = useMemo(() => {
    const leaves: TreemapLeafData[] = [];

    nodes.forEach((node) => {
      const forecast = forecastsByNode[node.id];
      const activeAssets = node.assets
        .map((a) => {
          const pct =
            horizon === 'NOW'
              ? a.sharePct
              : forecast?.projectedAssetProbabilities[a.assetClass] ?? a.sharePct;
          const projectedFlow =
            horizon === 'NOW'
              ? a.flowScore
              : forecast?.projectedAssetFlows?.[a.assetClass] ?? a.flowScore;
          return {
            ...a,
            effectivePct: pct,
            effectiveFlow: projectedFlow,
          };
        })
        .filter((a) => a.effectivePct > 0)
        .filter((a) => (selectedAssetFilter === 'ALL' ? true : a.assetClass === selectedAssetFilter))
        .sort((a, b) => b.effectivePct - a.effectivePct);

      const topAssetId = activeAssets[0]?.assetClass;
      const weakAssetId =
        activeAssets.length > 2 ? activeAssets[activeAssets.length - 1]?.assetClass : undefined;

      activeAssets.forEach((a) => {
        const valueUsdTrillion = Math.max(
          0.08,
          Number(((node.m2AmountTrillionUsd * a.effectivePct) / 100).toFixed(2))
        );
        leaves.push({
          name: `${node.nameTh} • ${ASSET_META[a.assetClass].shortTh}`,
          nodeId: node.id,
          countryNameTh: node.nameTh,
          assetClass: a.assetClass,
          valueUsdTrillion,
          shareInCountryPct: a.effectivePct,
          flowScore: a.effectiveFlow,
          isDominantInCountry: a.assetClass === topAssetId,
          isWeakInCountry: a.assetClass === weakAssetId,
        });
      });
    });

    if (leaves.length === 0) return null;

    let groupedChildren: HierarchyGroup[] = [];
    if (groupBy === 'country') {
      const byCountry = d3Group(leaves, (d) => d.nodeId);
      groupedChildren = Array.from(byCountry.entries()).map(([, items]) => ({
        name: items[0].countryNameTh,
        children: items,
      }));
    } else {
      const byAsset = d3Group(leaves, (d) => d.assetClass);
      groupedChildren = Array.from(byAsset.entries()).map(([assetId, items]) => ({
        name: `${ASSET_META[assetId].emoji} ${ASSET_META[assetId].labelTh}`,
        children: items,
      }));
    }

    const data: HierarchyGroup = {
      name: 'Global Liquidity 100%',
      children: groupedChildren,
    };

    const root = d3Hierarchy<HierarchyGroup | TreemapLeafData>(data)
      .sum((d) => ('valueUsdTrillion' in d ? d.valueUsdTrillion : 0))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

    return d3Treemap<HierarchyGroup | TreemapLeafData>()
      .size([width, height])
      .paddingTop(24)
      .paddingRight(4)
      .paddingBottom(4)
      .paddingLeft(4)
      .paddingInner(3)
      .round(true)(root);
  }, [nodes, forecastsByNode, horizon, selectedAssetFilter, groupBy]);

  useEffect(() => {
    if (!svgRef.current || !gRef.current) return;
    const svg = d3Select(svgRef.current);
    const g = d3Select(gRef.current);

    const zoom = d3Zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 5])
      .on('zoom', (event) => {
        g.attr('transform', event.transform.toString());
      });

    svg.call(zoom);
    zoomBehaviorRef.current = zoom;

    return () => {
      svg.on('.zoom', null);
    };
  }, [hierarchyRoot]);

  const handleZoom = (factor: number) => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    d3Select(svgRef.current).transition().duration(300).call(zoomBehaviorRef.current.scaleBy, factor);
  };

  const handleResetZoom = () => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    d3Select(svgRef.current)
      .transition()
      .duration(350)
      .call(zoomBehaviorRef.current.transform, zoomIdentity);
  };

  const groupNodes = hierarchyRoot?.children ?? [];

  return (
    <div className="relative flex h-[420px] flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-950 shadow-2xl lg:h-full lg:min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/70 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-cyan-400" />
          <span className="text-xs font-semibold text-slate-200">การจัดกลุ่มตารางสัดส่วน:</span>
          <div className="inline-flex rounded-lg border border-slate-700/80 bg-slate-950 p-0.5">
            <button
              type="button"
              onClick={() => setGroupBy('country')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                groupBy === 'country'
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              แบ่งตามประเทศ → สินทรัพย์
            </button>
            <button
              type="button"
              onClick={() => setGroupBy('asset')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                groupBy === 'asset'
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              แบ่งตามสินทรัพย์โลก → ประเทศ
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="mr-1 hidden text-[11px] text-slate-400 md:inline">
            ขนาดพื้นที่ = ปริมาณเงิน ($T) • สี = ทิศทางเงินไหลเข้า/ออก
          </span>
          <button
            type="button"
            onClick={() => handleZoom(1.35)}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300"
            title="ซูมเข้า"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(0.75)}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300"
            title="ซูมออก"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetZoom}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300"
            title="รีเซ็ตซูม"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="relative flex-1 min-h-0 w-full bg-[#070f1d]">
        {!hierarchyRoot ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            ไม่มีข้อมูลสินทรัพย์ที่ตรงกับตัวกรองในภูมิภาคนี้
          </div>
        ) : (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            className="h-full w-full cursor-grab active:cursor-grabbing"
          >
            <g ref={gRef}>
              {groupNodes.map((group, gIdx) => {
                const gx0 = group.x0;
                const gy0 = group.y0;
                const gw = Math.max(0, group.x1 - group.x0);
                const gh = Math.max(0, group.y1 - group.y0);
                const groupTitle = (group.data as HierarchyGroup).name;

                return (
                  <g key={`group-${gIdx}`}>
                    <rect
                      x={gx0}
                      y={gy0}
                      width={gw}
                      height={gh}
                      rx={6}
                      fill="#0f172a"
                      stroke="#1e293b"
                      strokeWidth={1.5}
                    />
                    {gw > 55 && (
                      <text
                        x={gx0 + 7}
                        y={gy0 + 16}
                        fill="#e2e8f0"
                        fontSize={11}
                        fontWeight={700}
                      >
                        {groupTitle}
                      </text>
                    )}

                    {(group.children ?? []).map((leafNode, lIdx) => {
                      const leaf = leafNode.data as TreemapLeafData;
                      const x0 = leafNode.x0;
                      const y0 = leafNode.y0;
                      const w = Math.max(0, leafNode.x1 - leafNode.x0);
                      const h = Math.max(0, leafNode.y1 - leafNode.y0);
                      const meta = ASSET_META[leaf.assetClass];
                      const fill = getFlowHeatColor(leaf.flowScore);
                      const isSelected = selectedNodeId === leaf.nodeId;
                      const opacity = leaf.isDominantInCountry
                        ? 0.96
                        : leaf.isWeakInCountry
                        ? 0.45
                        : 0.78;

                      return (
                        <g
                          key={`leaf-${gIdx}-${lIdx}`}
                          onClick={() => onSelectNode(leaf.nodeId)}
                          onMouseEnter={() => setHoveredLeaf(leaf)}
                          onMouseLeave={() => setHoveredLeaf(null)}
                          className="cursor-pointer transition-opacity"
                        >
                          <rect
                            x={x0}
                            y={y0}
                            width={w}
                            height={h}
                            rx={4}
                            fill={fill}
                            fillOpacity={opacity}
                            stroke={
                              isSelected
                                ? '#22d3ee'
                                : leaf.isDominantInCountry
                                ? meta.accentColor
                                : '#0f172a'
                            }
                            strokeWidth={isSelected ? 2 : leaf.isDominantInCountry ? 1.4 : 0.8}
                          />
                          {w > 46 && h > 26 && (
                            <text
                              x={x0 + 6}
                              y={y0 + 16}
                              fill="#ffffff"
                              fillOpacity={leaf.isWeakInCountry ? 0.65 : 1}
                              fontSize={leaf.isDominantInCountry ? 11.5 : 10}
                              fontWeight={leaf.isDominantInCountry ? 700 : 500}
                            >
                              {groupBy === 'country'
                                ? `${meta.emoji} ${meta.shortTh}`
                                : leaf.countryNameTh}
                            </text>
                          )}
                          {w > 50 && h > 42 && (
                            <text
                              x={x0 + 6}
                              y={y0 + 31}
                              fill="#cbd5e1"
                              fillOpacity={leaf.isWeakInCountry ? 0.55 : 0.92}
                              fontSize={10}
                              fontWeight={600}
                            >
                              {leaf.shareInCountryPct}% (${leaf.valueUsdTrillion}T)
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </g>
          </svg>
        )}

        {hoveredLeaf && (
          <div className="pointer-events-none absolute bottom-3 right-3 z-20 rounded-xl border border-cyan-500/40 bg-slate-950/95 px-3.5 py-2.5 text-xs shadow-2xl backdrop-blur">
            <div className="font-bold text-white">
              {hoveredLeaf.countryNameTh} — {ASSET_META[hoveredLeaf.assetClass].emoji}{' '}
              {ASSET_META[hoveredLeaf.assetClass].labelTh}
            </div>
            <div className="mt-1 flex items-center gap-3 text-slate-300">
              <span>
                สัดส่วน: <strong className="text-cyan-300">{hoveredLeaf.shareInCountryPct}%</strong>
              </span>
              <span>
                มูลค่า: <strong className="text-white">${hoveredLeaf.valueUsdTrillion}T</strong>
              </span>
              <span>
                สถานะ:{' '}
                <strong
                  className={
                    hoveredLeaf.flowScore >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }
                >
                  {hoveredLeaf.flowScore >= 10
                    ? 'เงินไหลเข้า'
                    : hoveredLeaf.flowScore <= -10
                    ? 'เงินไหลออก'
                    : 'ทรงตัว'}
                </strong>
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
