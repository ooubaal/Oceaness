# Oceaness — Global Financial Liquidity & Ocean Currents Heatmap

เว็บแอปพลิเคชันติดตาม **กระแสน้ำสภาพคล่องทางการเงินโลก (Global M2 100%)** ข้ามภูมิภาคและกลุ่มสินทรัพย์ พร้อม **กระดานวัฏจักรเศรษฐกิจแยกตามประเทศ** และ **ระบบพยากรณ์ความน่าจะเป็นสมดุล Zero-Sum (1M / 3M / 6M / 12M)** บนสถาปัตยกรรม **Zero-Cost (ฟรี 100%)**

## สถาปัตยกรรม & ฟีเจอร์หลัก
1. **3 มุมมองหลัก (Lazy-Loaded & Code-Split):**
   - **แผนที่โลก (Leaflet Ocean Map):** แสดงรัศมี M2 เส้นกระแสน้ำเงินทุนไหลข้ามภูมิภาค และการ์ดสินทรัพย์หลัก (สว่าง) เทียบสินทรัพย์อ่อนแอ (จาง)
   - **ตารางสัดส่วนเงิน (D3.js Modular Treemap):** ซูมและสลับจัดกลุ่มได้ทั้ง `ประเทศ → สินทรัพย์` และ `สินทรัพย์โลก → ประเทศ`
   - **กระดานวัฏจักร (4-Phase Cycle Board):** จัดกลุ่มทั้ง 12 ประเทศลงใน 4 ระยะ (`1. ฟื้นตัว`, `2. ขยายตัว`, `3. ชะลอตัว`, `4. หลบภัย`) อัตโนมัติ
2. **Data Pipeline ข้อมูลจริงฟรี 100%:**
   - **FRED (ธนาคารกลางสหรัฐฯ):** ดึง `US M2 (M2SL)`, `งบดุล Fed (WALCL)` และ `US 10Y (DGS10)` สด รองรับทั้ง `FRED_API_KEY` (ใส่ใน `.env` หรือ GitHub Secrets) และ **FRED Public CSV Fallback (ไม่ต้องใช้คีย์)** พร้อมคำนวณ `Global M2 ($T)` จากเรตแลกเปลี่ยนสดของ ECB
   - **World Bank Open Data API v2:** ดึง GDP Growth (%) และเงินเฟ้อ CPI (%) จริงของทั้ง 11 ประเทศ/ภูมิภาค
   - **Global Market Indices & 83 Sub-Sectors (Yahoo Public Chart):** ดึงดัชนีหุ้นจริง 11 ตลาด และข้อมูลราคา + Relative Volume ของ 83 กลุ่มอุตสาหกรรมย่อย/ETF (เช่น 8 กลุ่มอุตสาหกรรม SET50 ไทย `.BK`, กองทรัสต์ REITs ไทย, 8 กลุ่ม S&P 500 Sectors, พันธบัตรแยกอายุ `SHV/IEI/IEF/TLT/HYG`, โภคภัณฑ์ `GLD/GDX/SLV/COPX/USO` และคริปโตหลัก) เพื่อแสดง **Top 3 กลุ่มย่อยเด่นสุด + ปุ่มกางดูครบ 5–8 กลุ่มหลัก** เมื่อคลิกหมวดสินทรัพย์
   - **ECB Frankfurter FX & Binance Public Stream:** ดึงอัตราแลกเปลี่ยนสด (`USD/THB`, `EUR`, `JPY` ฯลฯ) ราคาทองคำ (`PAXG`) และ `Bitcoin` พร้อม Versioned LocalStorage Cache
3. **Live Forward-Testing Ledger (`public/cache/forecast-history.json`):**
   - บันทึกสัญญาณพยากรณ์รายสัปดาห์สะสมสูงสุด 52 สัปดาห์ และคำนวณ **Realized Win Rate** เทียบกับผลลัพธ์ตลาดจริงเมื่อครบกำหนด 1–3 เดือนอัตโนมัติ
4. **Automated Financial Invariant Tests (`Vitest`):**
   - ตรวจสอบความถูกต้องของผลรวม M2 โลก (`100%`), สัดส่วนสินทรัพย์รายประเทศครบทั้ง 1,680 กรณี (`28 ไตรมาส × 12 ประเทศ × 5 กรอบเวลา`), สมดุล Zero-Sum และการป้องกันกับดักดอกเบี้ยเงินเฟ้อ (Real Yield)

## คำสั่งใช้งาน
```bash
npm install
npm run refresh-cache   # ดึงข้อมูลจริงจาก FRED + World Bank + ตลาดหุ้น 11 แห่ง และอัปเดตสมุด Forward-Test
npm test                # รันชุดทดสอบสมการการเงินอัตโนมัติด้วย Vitest
npm run dev             # รันเซิร์ฟเวอร์พัฒนาที่ http://localhost:5173/
npm run build           # ตรวจสอบ TypeScript และบิลด์ Production Bundle (พร้อม Deploy ขึ้น Vercel / GitHub)
```
