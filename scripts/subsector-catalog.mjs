/**
 * แคตตาล็อกกลุ่มย่อย (Sub-Sectors) อ้างอิงจาก ETF และหุ้นแกนหลักสภาพคล่องสูงจริงบน Yahoo Finance
 * ใช้คำนวณ Sector Rotation & Money Flow Score (% Momentum x Relative Volume) ฟรี 100%
 */

export const GLOBAL_ASSET_SUBSECTORS = {
  bonds: [
    { id: 'us-tbill', nameTh: 'พันธบัตรสั้น 1–3 เดือน (พักสภาพคล่อง)', symbol: 'SHV' },
    { id: 'mid-bond', nameTh: 'พันธบัตรรัฐบาลระยะกลาง 3–7 ปี', symbol: 'IEI' },
    { id: 'bench-10y', nameTh: 'พันธบัตรรัฐบาลหลัก 7–10 ปี', symbol: 'IEF' },
    { id: 'long-20y', nameTh: 'พันธบัตรระยะยาว 20+ ปี (ล็อกดอกเบี้ย)', symbol: 'TLT' },
    { id: 'corp-hy', nameTh: 'หุ้นกู้เอกชนผลตอบแทนสูง (High Yield)', symbol: 'HYG' },
  ],
  gold: [
    { id: 'gold-bullion', nameTh: 'ทองคำแท่งมาตรฐานโลก (Gold Bullion)', symbol: 'GLD' },
    { id: 'gold-miners', nameTh: 'กลุ่มเหมืองทองคำ (Gold Miners)', symbol: 'GDX' },
    { id: 'silver', nameTh: 'แร่เงิน & โลหะโซลาร์เซลล์ (Silver)', symbol: 'SLV' },
    { id: 'copper-ai', nameTh: 'ทองแดงโครงสร้างพื้นฐาน AI & EV', symbol: 'COPX' },
    { id: 'crude-oil', nameTh: 'น้ำมันดิบ & พลังงานโลก', symbol: 'USO' },
  ],
  realestate: [
    { id: 'datacenter-reit', nameTh: 'Data Center & Cloud REITs', symbol: 'DLR' },
    { id: 'logistics-reit', nameTh: 'คลังสินค้า & โลจิสติกส์ (Industrial)', symbol: 'PLD' },
    { id: 'retail-reit', nameTh: 'ศูนย์การค้า & พื้นที่เช่าค้าปลีก', symbol: 'O' },
    { id: 'broad-us-reit', nameTh: 'กองทรัสต์อสังหาฯ รวมสหรัฐฯ', symbol: 'VNQ' },
    { id: 'global-reit', nameTh: 'กองทรัสต์อสังหาฯ นานาชาติ', symbol: 'RWO' },
  ],
  crypto: [
    { id: 'btc', nameTh: 'Bitcoin (ทองคำดิจิทัล & Spot ETF)', symbol: 'BTC-USD' },
    { id: 'eth', nameTh: 'Ethereum (Smart Contract & DeFi)', symbol: 'ETH-USD' },
    { id: 'sol', nameTh: 'Solana (High-Speed Layer 1)', symbol: 'SOL-USD' },
    { id: 'bnb', nameTh: 'BNB Chain Ecosystem', symbol: 'BNB-USD' },
    { id: 'xrp', nameTh: 'XRP (เครือข่ายโอนเงินข้ามพรมแดน)', symbol: 'XRP-USD' },
    { id: 'link', nameTh: 'Chainlink (Oracle & RWA Tokenization)', symbol: 'LINK-USD' },
  ],
};

// กลุ่มย่อยอสังหาฯ เฉพาะสำหรับประเทศไทย (ผสมกอง REIT ไทยสภาพคล่องสูง)
export const THAI_REALESTATE_SUBSECTORS = [
  { id: 'th-retail-reit', nameTh: 'กองทรัสต์ศูนย์การค้าไทย (CPNREIT)', symbol: 'CPNREIT.BK' },
  { id: 'th-ind-reit', nameTh: 'กองทรัสต์คลังสินค้า & โรงงานไทย (WHART)', symbol: 'WHART.BK' },
  { id: 'th-prop-dev', nameTh: 'กลุ่มพัฒนาอสังหาฯ ที่อยู่อาศัยไทย (AP/LH)', symbol: 'AP.BK' },
  { id: 'th-ind-estate', nameTh: 'กลุ่มนิคมอุตสาหกรรมรับย้ายฐาน (WHA)', symbol: 'WHA.BK' },
  { id: 'datacenter-reit', nameTh: 'Data Center REITs ระดับโลก (เทียบเคียง)', symbol: 'DLR' },
];

// กลุ่มอุตสาหกรรมหุ้น (Equities Sub-Sectors) แยกตามประเทศหลัก
export const COUNTRY_EQUITY_SUBSECTORS = {
  th: [
    { id: 'th-ict', nameTh: 'สื่อสาร & โครงข่าย Data Center (ICT)', symbol: 'ADVANC.BK' },
    { id: 'th-power', nameTh: 'โรงไฟฟ้า & โครงสร้างพื้นฐานดิจิทัล', symbol: 'GULF.BK' },
    { id: 'th-bank', nameTh: 'ธนาคารพาณิชย์ปันผลสูง (Banking)', symbol: 'KBANK.BK' },
    { id: 'th-health', nameTh: 'การแพทย์ & โรงพยาบาล (Healthcare)', symbol: 'BDMS.BK' },
    { id: 'th-comm', nameTh: 'ค้าปลีก & บริโภคในประเทศ (Commerce)', symbol: 'CPALL.BK' },
    { id: 'th-tour', nameTh: 'ท่องเที่ยว & สนามบิน (Tourism)', symbol: 'AOT.BK' },
    { id: 'th-energy', nameTh: 'พลังงานต้นน้ำ & ปิโตรเลียม (Energy)', symbol: 'PTTEP.BK' },
    { id: 'th-elec', nameTh: 'ชิ้นส่วนอิเล็กทรอนิกส์ส่งออก (Electronics)', symbol: 'DELTA.BK' },
  ],
  us: [
    { id: 'us-semi', nameTh: 'เซมิคอนดักเตอร์ & ชิป AI', symbol: 'SMH' },
    { id: 'us-tech', nameTh: 'ซอฟต์แวร์ & เทคโนโลยีหลัก', symbol: 'XLK' },
    { id: 'us-fin', nameTh: 'ธนาคาร & สถาบันการเงิน', symbol: 'XLF' },
    { id: 'us-comm', nameTh: 'แพลตฟอร์มสื่อสาร & โซเชียล', symbol: 'XLC' },
    { id: 'us-ind', nameTh: 'อุตสาหกรรม & อากาศยาน', symbol: 'XLI' },
    { id: 'us-health', nameTh: 'การแพทย์ & นวัตกรรมยา', symbol: 'XLV' },
    { id: 'us-cons', nameTh: 'ค้าปลีก & สินค้าผู้บริโภค', symbol: 'XLY' },
    { id: 'us-energy', nameTh: 'พลังงานน้ำมัน & ก๊าซธรรมชาติ', symbol: 'XLE' },
  ],
  cn: [
    { id: 'cn-tech', nameTh: 'อินเทอร์เน็ต & AI จีน (China Internet)', symbol: 'KWEB' },
    { id: 'cn-hardtech', nameTh: 'เทคโนโลยีฮาร์ดแวร์ & ชิปจีน', symbol: 'CQQQ' },
    { id: 'cn-large', nameTh: 'รัฐวิสาหกิจ & ธนาคารใหญ่ปันผลสูง', symbol: 'FXI' },
    { id: 'cn-ev', nameTh: 'ยานยนต์ไฟฟ้า & แบตเตอรี่ (EV/CleanTech)', symbol: 'LIT' },
    { id: 'cn-ashare', nameTh: 'ตลาดหุ้น A-Shares บริโภคในประเทศ', symbol: 'ASHR' },
  ],
  jp: [
    { id: 'jp-bank', nameTh: 'ธนาคารญี่ปุ่นรับดอกเบี้ยขาขึ้น (MUFG)', symbol: 'MUFG' },
    { id: 'jp-auto', nameTh: 'ยานยนต์ส่งออกระดับโลก (Toyota)', symbol: 'TM' },
    { id: 'jp-tech', nameTh: 'อิเล็กทรอนิกส์ & เกม/บันเทิง (Sony)', symbol: 'SONY' },
    { id: 'jp-broad', nameTh: 'กลุ่มบริษัทการค้า & อุตสาหกรรมหลัก', symbol: 'EWJ' },
    { id: 'jp-hedged', nameTh: 'หุ้นส่งออกได้ประโยชน์ค่าเงินเยน', symbol: 'DXJ' },
  ],
  eu: [
    { id: 'eu-semi', nameTh: 'เครื่องจักรผลิตชิป & เทคโนโลยียุโรป (ASML)', symbol: 'ASML' },
    { id: 'eu-fin', nameTh: 'ธนาคาร & การเงินยุโรป', symbol: 'EUFN' },
    { id: 'eu-health', nameTh: 'เวชภัณฑ์ & ยาลดน้ำหนัก (Novo Nordisk)', symbol: 'NVO' },
    { id: 'eu-ind', nameTh: 'อุตสาหกรรมหลักเยอรมนี (DAX Proxy)', symbol: 'EWG' },
    { id: 'eu-lux', nameTh: 'สินค้าแบรนด์หรู & บริโภคฝรั่งเศส', symbol: 'EWQ' },
  ],
  in: [
    { id: 'in-bank', nameTh: 'ธนาคารเอกชนอินเดีย (HDFC/ICICI)', symbol: 'HDB' },
    { id: 'in-it', nameTh: 'ซอฟต์แวร์ & บริการ IT ระดับโลก (Infosys)', symbol: 'INFY' },
    { id: 'in-cons', nameTh: 'บริโภคในประเทศเติบโตสูง (India Consumer)', symbol: 'INCO' },
    { id: 'in-small', nameTh: 'อุตสาหกรรมขนาดกลาง & โครงสร้างพื้นฐาน', symbol: 'SMIN' },
    { id: 'in-broad', nameTh: 'หุ้นขนาดใหญ่ Nifty/MSCI India', symbol: 'INDA' },
  ],
  asean: [
    { id: 'sg-bank', nameTh: 'กลุ่มธนาคาร & บริหารความมั่งคั่งสิงคโปร์ (DBS)', symbol: 'D05.SI' },
    { id: 'sg-sea', nameTh: 'อีคอมเมิร์ซ & ฟินเทคอาเซียน (Sea Ltd)', symbol: 'SE' },
    { id: 'sg-grab', nameTh: 'แพลตฟอร์มขนส่ง & เดลิเวอรีอาเซียน (Grab)', symbol: 'GRAB' },
    { id: 'sg-broad', nameTh: 'หุ้นปันผลและรีทส์สิงคโปร์ (MSCI SG)', symbol: 'EWS' },
    { id: 'my-vn', nameTh: 'กลุ่มรับย้ายฐานการผลิตเวียดนาม/มาเลเซีย', symbol: 'VNM' },
  ],
  uk: [
    { id: 'uk-bank', nameTh: 'ธนาคารระดับโลก & การเงินลอนดอน (HSBC)', symbol: 'HSBC' },
    { id: 'uk-pharma', nameTh: 'เวชภัณฑ์ & ไบโอเทคอังกฤษ (AstraZeneca)', symbol: 'AZN' },
    { id: 'uk-energy', nameTh: 'พลังงานน้ำมัน & ก๊าซระดับโลก (Shell)', symbol: 'SHEL' },
    { id: 'uk-mining', nameTh: 'เหมืองแร่ & โภคภัณฑ์อุตสาหกรรม (Rio Tinto)', symbol: 'RIO' },
    { id: 'uk-broad', nameTh: 'หุ้นปันผล FTSE / MSCI UK', symbol: 'EWU' },
  ],
  ch: [
    { id: 'ch-wealth', nameTh: 'ไพรเวทแบงก์ & บริหารความมั่งคั่งโลก (UBS)', symbol: 'UBS' },
    { id: 'ch-pharma', nameTh: 'เวชภัณฑ์ & เฮลท์แคร์สวิส (Novartis)', symbol: 'NVS' },
    { id: 'ch-tech', nameTh: 'อุปกรณ์เทคโนโลยี & ฮาร์ดแวร์สวิส (Logitech)', symbol: 'LOGI' },
    { id: 'ch-broad', nameTh: 'หุ้นบลูชิพสินค้าอุปโภคสวิส (MSCI Swiss)', symbol: 'EWL' },
    { id: 'ch-gold', nameTh: 'กลุ่มหลุมหลบภัยทองคำสวิส', symbol: 'GLD' },
  ],
  me: [
    { id: 'me-uae', nameTh: 'ตลาดหุ้นดูไบ & อาบูดาบี (MSCI UAE)', symbol: 'UAE' },
    { id: 'me-ksa', nameTh: 'ตลาดหุ้นซาอุดีอาระเบีย (MSCI Saudi)', symbol: 'KSA' },
    { id: 'me-qat', nameTh: 'กลุ่มพลังงานก๊าซ & การเงินกาตาร์', symbol: 'QAT' },
    { id: 'me-oil', nameTh: 'กลุ่มรายได้พลังงานน้ำมันดิบ GCC', symbol: 'XLE' },
    { id: 'me-infra', nameTh: 'กลุ่มโครงสร้างพื้นฐาน & AI ตะวันออกกลาง', symbol: 'SMH' },
  ],
  latam: [
    { id: 'la-fintech', nameTh: 'ฟินเทค & ธนาคารดิจิทัลละติน (Nubank)', symbol: 'NU' },
    { id: 'la-bank', nameTh: 'ธนาคารพาณิชย์บราซิล (Itaú Unibanco)', symbol: 'ITUB' },
    { id: 'la-mining', nameTh: 'เหมืองแร่เหล็ก & โลหะโลก (Vale)', symbol: 'VALE' },
    { id: 'la-energy', nameTh: 'พลังงาน & น้ำมันบราซิล (Petrobras)', symbol: 'PBR' },
    { id: 'la-mex', nameTh: 'อุตสาหกรรมย้ายฐานการผลิตเม็กซิโก', symbol: 'EWW' },
  ],
  'kr-tw': [
    { id: 'tw-tsmc', nameTh: 'ผลิตชิป AI & Foundry อันดับ 1 โลก (TSMC)', symbol: 'TSM' },
    { id: 'kr-semi', nameTh: 'หน่วยความจำ HBM & อิเล็กทรอนิกส์เกาหลี (MSCI Korea)', symbol: 'EWY' },
    { id: 'tw-tech', nameTh: 'ฮาร์ดแวร์เซิร์ฟเวอร์ AI & ซัพพลายเชนไต้หวัน (MSCI Taiwan)', symbol: 'EWT' },
    { id: 'kr-bank', nameTh: 'สถาบันการเงินเกาหลีใต้ Value-Up (KB Financial)', symbol: 'KB' },
    { id: 'global-semi', nameTh: 'ห่วงโซ่เซมิคอนดักเตอร์โลกเชื่อมเอเชีย', symbol: 'SOXX' },
  ],
  'au-ca': [
    { id: 'au-mining', nameTh: 'เหมืองแร่เหล็ก & ทองแดงอันดับ 1 โลก (BHP)', symbol: 'BHP' },
    { id: 'ca-bank', nameTh: 'ธนาคารพาณิชย์ใหญ่สุดแคนาดา (Royal Bank)', symbol: 'RY' },
    { id: 'ca-energy', nameTh: 'พลังงานน้ำมัน & ก๊าซธรรมชาติแคนาดา (CNQ)', symbol: 'CNQ' },
    { id: 'au-broad', nameTh: 'หุ้นปันผลและทรัพยากรออสเตรเลีย (MSCI Australia)', symbol: 'EWA' },
    { id: 'ca-broad', nameTh: 'หุ้นพลังงาน การเงิน & เหมืองแร่แคนาดา (MSCI Canada)', symbol: 'EWC' },
  ],
  za: [
    { id: 'za-gold', nameTh: 'เหมืองทองคำแอฟริกาใต้ (Gold Fields)', symbol: 'GFI' },
    { id: 'za-pgm', nameTh: 'เหมืองแพลทินัม & โลหะแบตเตอรี่ (Sibanye)', symbol: 'SBSW' },
    { id: 'za-broad', nameTh: 'ธนาคาร ค้าปลีก & สื่อสารแอฟริกาใต้ (MSCI SA)', symbol: 'EZA' },
    { id: 'af-pan', nameTh: 'ดัชนีตลาดหุ้นรวมทวีปแอฟริกา (Pan-Africa)', symbol: 'AFK' },
    { id: 'za-metals', nameTh: 'กลุ่มเหมืองแร่อุตสาหกรรมและทรัพยากรโลก', symbol: 'PICK' },
  ],
};
