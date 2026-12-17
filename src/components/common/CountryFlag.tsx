import React from 'react';

/**
 * สร้าง SVG ธงชาติแบบคมชัด (แก้ปัญหา Windows Chrome ไม่แสดง Emoji ธงชาติ แต่แสดงเป็นตัวอักษร TH, US, CN)
 */
const FLAG_SVG_MAP: Record<string, string> = {
  th: `<svg viewBox="0 0 36 24" width="22" height="15" style="border-radius:3px;display:inline-block;vertical-align:middle"><rect width="36" height="24" fill="#EF3340"/><rect y="4" width="36" height="16" fill="#fff"/><rect y="8" width="36" height="8" fill="#00247D"/></svg>`,
  us: `<svg viewBox="0 0 36 24" width="22" height="15" style="border-radius:3px;display:inline-block;vertical-align:middle"><rect width="36" height="24" fill="#B22234"/><rect y="3.5" width="36" height="2.8" fill="#fff"/><rect y="9" width="36" height="2.8" fill="#fff"/><rect y="14.5" width="36" height="2.8" fill="#fff"/><rect y="20" width="36" height="2.8" fill="#fff"/><rect width="16" height="13" fill="#3C3B6E"/></svg>`,
  cn: `<svg viewBox="0 0 36 24" width="22" height="15" style="border-radius:3px;display:inline-block;vertical-align:middle"><rect width="36" height="24" fill="#DE2910"/><circle cx="8" cy="7" r="3.2" fill="#FFDE00"/><circle cx="14" cy="3.5" r="1" fill="#FFDE00"/><circle cx="16" cy="6" r="1" fill="#FFDE00"/><circle cx="15.5" cy="9.5" r="1" fill="#FFDE00"/><circle cx="13.5" cy="11.5" r="1" fill="#FFDE00"/></svg>`,
  eu: `<svg viewBox="0 0 36 24" width="22" height="15" style="border-radius:3px;display:inline-block;vertical-align:middle"><rect width="36" height="24" fill="#003399"/><circle cx="18" cy="12" r="7" fill="none" stroke="#FFCC00" stroke-width="2" stroke-dasharray="2 3.5"/></svg>`,
  jp: `<svg viewBox="0 0 36 24" width="22" height="15" style="border-radius:3px;display:inline-block;vertical-align:middle"><rect width="36" height="24" fill="#fff"/><circle cx="18" cy="12" r="6.5" fill="#BC002D"/></svg>`,
  uk: `<svg viewBox="0 0 36 24" width="22" height="15" style="border-radius:3px;display:inline-block;vertical-align:middle"><rect width="36" height="24" fill="#012169"/><path d="M0,0 L36,24 M36,0 L0,24" stroke="#fff" stroke-width="4"/><path d="M0,0 L36,24 M36,0 L0,24" stroke="#C8102E" stroke-width="2"/><rect x="15" width="6" height="24" fill="#fff"/><rect y="9" width="36" height="6" fill="#fff"/><rect x="16.2" width="3.6" height="24" fill="#C8102E"/><rect y="10.2" width="36" height="3.6" fill="#C8102E"/></svg>`,
  ch: `<svg viewBox="0 0 36 24" width="22" height="15" style="border-radius:3px;display:inline-block;vertical-align:middle"><rect width="36" height="24" fill="#DA291C"/><rect x="15.5" y="5" width="5" height="14" fill="#fff"/><rect x="11" y="9.5" width="14" height="5" fill="#fff"/></svg>`,
  in: `<svg viewBox="0 0 36 24" width="22" height="15" style="border-radius:3px;display:inline-block;vertical-align:middle"><rect width="36" height="8" fill="#FF9933"/><rect y="8" width="36" height="8" fill="#fff"/><rect y="16" width="36" height="8" fill="#138808"/><circle cx="18" cy="12" r="2.8" fill="none" stroke="#000080" stroke-width="1.2"/></svg>`,
  asean: `<svg viewBox="0 0 36 24" width="22" height="15" style="border-radius:3px;display:inline-block;vertical-align:middle"><rect width="36" height="12" fill="#EF3340"/><rect y="12" width="36" height="12" fill="#fff"/><circle cx="9" cy="6" r="3.6" fill="#fff"/><circle cx="10.4" cy="6" r="3.2" fill="#EF3340"/></svg>`,
  me: `<svg viewBox="0 0 36 24" width="22" height="15" style="border-radius:3px;display:inline-block;vertical-align:middle"><rect width="36" height="8" fill="#00732F"/><rect y="8" width="36" height="8" fill="#fff"/><rect y="16" width="36" height="8" fill="#000"/><rect width="9" height="24" fill="#FF0000"/></svg>`,
  latam: `<svg viewBox="0 0 36 24" width="22" height="15" style="border-radius:3px;display:inline-block;vertical-align:middle"><rect width="36" height="24" fill="#009B3A"/><polygon points="18,3 32,12 18,21 4,12" fill="#FEDF00"/><circle cx="18" cy="12" r="4.5" fill="#002776"/></svg>`,
  'global-digital': `<svg viewBox="0 0 36 24" width="22" height="15" style="border-radius:3px;display:inline-block;vertical-align:middle"><rect width="36" height="24" fill="#1e1b4b"/><circle cx="18" cy="12" r="7" fill="none" stroke="#38bdf8" stroke-width="1.8"/><ellipse cx="18" cy="12" rx="3.5" ry="7" fill="none" stroke="#a78bfa" stroke-width="1.3"/><line x1="11" y1="12" x2="25" y2="12" stroke="#38bdf8" stroke-width="1.3"/></svg>`,
};

export function getCountryFlagSvgHtml(nodeId: string): string {
  return FLAG_SVG_MAP[nodeId] || FLAG_SVG_MAP['global-digital'];
}

export const CountryFlag: React.FC<{ nodeId: string; className?: string }> = ({
  nodeId,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex shrink-0 items-center overflow-hidden rounded-[3px] shadow-sm ring-1 ring-white/15 ${className}`}
      dangerouslySetInnerHTML={{ __html: getCountryFlagSvgHtml(nodeId) }}
    />
  );
};
