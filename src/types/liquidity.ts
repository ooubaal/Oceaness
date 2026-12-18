export type RegionId = 'NA' | 'EU' | 'APAC' | 'EM' | 'GLOBAL';

export type MacroBlocId = 'ASEAN' | 'BRICS' | 'G7';

export type RegionFilterId = 'ALL' | RegionId | MacroBlocId;

export type AssetClassId =
  | 'equities'
  | 'bonds'
  | 'cash'
  | 'gold'
  | 'realestate'
  | 'crypto';

export type EconomicCyclePhase =
  | 'recovery'     // ฟื้นตัว (ดอกเบี้ยต่ำ สภาพคล่องเริ่มไหลเข้าหุ้น/สินทรัพย์เสี่ยง)
  | 'expansion'    // ขยายตัว (เศรษฐกิจโต เงินไหลเข้าหุ้น/อสังหา/โภคภัณฑ์)
  | 'slowdown'     // ชะลอตัว (เงินเฟ้อ/ดอกเบี้ยตึงตัว เงินเริ่มพักในพันธบัตรระยะสั้น/ทองคำ)
  | 'contraction'; // ถดถอย/ป้องกันความเสี่ยง (เงินไหลเข้า Cash / พันธบัตรรัฐบาล / Safe Haven)

export type ForecastHorizon = 'NOW' | '1M' | '3M' | '6M' | '12M';

export type DataFreshness = 'live-15m' | 'daily-close' | 'monthly-macro';

export interface SubSectorItem {
  id: string;
  nameTh: string;
  symbol: string;
  price?: number;
  currency?: string;
  change1mPct: number;
  change3mPct: number;
  relativeVolume: number;
  flowScore: number;
}

export interface AssetAllocationItem {
  assetClass: AssetClassId;
  sharePct: number;        // สัดส่วนเงินทุนในภูมิภาค/ประเทศนี้ (รวมกัน = 100%)
  flowScore: number;       // -100 (ไหลออกแรง) ถึง +100 (ไหลเข้าแรง)
  change24hPct: number;    // การเปลี่ยนแปลงระยะสั้น
  yieldOrReturnPct: number;// ผลตอบแทนอ้างอิง เช่น Bond Yield / Dividend / Momentum
  subSectors?: SubSectorItem[];
}

export interface CountryLiquidityNode {
  id: string;
  nameTh: string;
  nameEn: string;
  flag: string;
  region: RegionId;
  blocs?: MacroBlocId[];
  coordinates: [number, number]; // [lat, lng]
  globalM2SharePct: number;      // สัดส่วนต่อสภาพคล่องโลก (รวมทุกโหนด = 100%)
  m2AmountTrillionUsd: number;   // มูลค่าสภาพคล่องโดยประมาณ (ล้านล้านดอลลาร์)
  m2YoYGrowthPct: number;        // อัตราเติบโต M2 เทียบปีก่อน (%)
  liquidityScore: number;        // 0 - 100 (ความหนาแน่นของสภาพคล่อง)
  netFlowScore: number;          // -100 ถึง +100 (กระแสเงินไหลเข้า-ออกสุทธิ)
  policyRatePct: number;         // อัตราดอกเบี้ยนโยบาย (%)
  tenYearYieldPct: number;       // ผลตอบแทนพันธบัตร 10 ปี (%)
  currencyCode: string;
  fxChangePct: number;           // การแข็ง/อ่อนค่าของสกุลเงินเทียบ USD
  cyclePhase: EconomicCyclePhase;
  freshness: DataFreshness;
  summaryTh: string;
  assets: AssetAllocationItem[];
  realMacro?: {
    gdpGrowthPct: number | null;
    gdpYear: string | null;
    inflationPct: number | null;
    inflationYear: string | null;
    indexName: string;
    indexSymbol: string;
    indexPrice: number | null;
    indexChange1dPct: number | null;
    indexChange3mPct: number | null;
  };
}

export interface OceanCurrentArc {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  intensity: number; // 0 - 100 ความแรงของกระแสน้ำเงินทุน
  reasonTh: string;
  dominantAsset: AssetClassId;
}

export interface ForwardTestSummary {
  totalCohortsLogged: number;
  evaluatedPredictionsCount: number;
  realizedWinRate1MPct: number | null;
  realizedWinRate3MPct: number | null;
}

export interface GlobalMacroCompass {
  globalM2TrillionUsd: number;
  globalM2YoYPct: number;
  centralBankBalanceSheetTrend: 'expanding' | 'neutral' | 'contracting';
  riskSentimentScore: number; // 0 (Extreme Risk-Off) to 100 (Extreme Risk-On)
  globalCyclePhase: EconomicCyclePhase;
  dxyIndex: number;
  us10yYield: number;
  goldPriceUsd: number;
  btcPriceUsd: number;
  usdThbRate?: number;
  fredSourceMode?: string;
  forwardTestSummary?: ForwardTestSummary;
}

export interface HistoricalSnapshot {
  id: string;
  labelTh: string;
  periodLabel: string;
  descriptionTh: string;
  compass: GlobalMacroCompass;
  nodes: CountryLiquidityNode[];
  currents: OceanCurrentArc[];
}

export interface ForecastPrediction {
  horizon: ForecastHorizon;
  nodeId: string;
  inflowProbabilityPct: number;      // โอกาสเงินไหลเข้า (0-100%)
  projectedNetFlowScore: number;     // คาดการณ์ Net Flow Score (-100 ถึง +100)
  projectedTopAsset: AssetClassId;
  projectedAssetProbabilities: Record<AssetClassId, number>;
  projectedAssetFlows?: Record<AssetClassId, number>;
  confidenceIntervalPct: [number, number];
  backtestWinRatePct: number;        // ความแม่นยำย้อนหลัง (%)
  matchedHistoricalRegimes: number;  // จำนวนรอบวัฏจักรในอดีตที่คล้ายกัน
  rationaleTh: string;
  driversTh: string[];
}

export interface LiquidityAnomalyAlert {
  id: string;
  severity: 'high' | 'medium' | 'info';
  titleTh: string;
  detailTh: string;
  nodeId?: string;
  assetClass?: AssetClassId;
  timestamp: string;
  metricBadge: string;
}

export interface DataPipelineStatus {
  lastUpdatedIso: string;
  sourceMode: 'live-hybrid' | 'cached-fallback' | 'historical-replay';
  sources: {
    name: string;
    status: 'online' | 'cached' | 'fallback';
    latencyMs?: number;
    freshnessLabel: string;
  }[];
}
