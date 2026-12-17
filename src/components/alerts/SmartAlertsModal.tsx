import React, { useEffect, useState } from 'react';
import { Bell, X, Send, CheckCircle2, ExternalLink } from 'lucide-react';
import { LiquidityAnomalyAlert } from '../../types/liquidity';

interface SmartAlertsModalProps {
  isOpen: boolean;
  onClose: () => void;
  alerts: LiquidityAnomalyAlert[];
  onJumpToNode: (nodeId: string) => void;
}

function isValidHttpsWebhook(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && parsed.hostname.includes('.');
  } catch {
    return false;
  }
}

export const SmartAlertsModal: React.FC<SmartAlertsModalProps> = ({
  isOpen,
  onClose,
  alerts,
  onJumpToNode,
}) => {
  const [webhookUrl, setWebhookUrl] = useState('');
  const [sendStatus, setSendStatus] = useState<'idle' | 'sending' | 'sent' | 'invalid' | 'error'>(
    'idle'
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleTestWebhook = async () => {
    const trimmed = webhookUrl.trim();
    if (!isValidHttpsWebhook(trimmed)) {
      setSendStatus('invalid');
      return;
    }
    setSendStatus('sending');
    try {
      const summaryLines =
        alerts.length > 0
          ? alerts.map((a) => `• **${a.titleTh}** (${a.metricBadge})\n  ${a.detailTh}`).join('\n')
          : '• สภาพคล่องตลาดโลกอยู่ในเกณฑ์ปกติ';

      const res = await fetch(trimmed, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: `🌊 **Oceaness Smart Liquidity Alert**\nตรวจพบสัญญาณกระแสเงินทุนสำคัญ:\n${summaryLines}`,
        }),
      });
      setSendStatus(res.ok || res.status === 204 ? 'sent' : 'error');
    } catch {
      setSendStatus('error');
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900 p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="text-base font-bold text-white">
                สัญญาณกระแสเงินทุนเด่น (Smart Liquidity Alerts)
              </h3>
              <p className="text-xs text-slate-400">
                ตรวจจับการกักเก็บเงินสดสูง กระแสเงินไหลเข้าหลุมหลบภัย หรือการเคลื่อนย้ายเงินทุนผิดปกติ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 max-h-64 space-y-2.5 overflow-y-auto pr-1">
          {alerts.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-400">
              ยังไม่พบความผิดปกติรุนแรงของกระแสเงินในรอบเวลานี้
            </div>
          ) : (
            alerts.map((alert) => (
              <div
                key={alert.id}
                className={`rounded-xl border p-3 ${
                  alert.severity === 'high'
                    ? 'border-rose-500/40 bg-rose-950/25'
                    : alert.severity === 'medium'
                    ? 'border-amber-500/40 bg-amber-950/20'
                    : 'border-cyan-500/30 bg-cyan-950/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">{alert.titleTh}</span>
                  <span className="rounded-md bg-slate-950/80 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                    {alert.metricBadge}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-300">{alert.detailTh}</p>
                {alert.nodeId && (
                  <button
                    type="button"
                    onClick={() => {
                      onJumpToNode(alert.nodeId!);
                      onClose();
                    }}
                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-400 hover:text-cyan-300"
                  >
                    <span>เลือกดูประเทศนี้</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
          <div className="text-xs font-semibold text-slate-200">
            เชื่อมต่อแจ้งเตือนอัตโนมัติฟรีผ่าน HTTPS Webhook (เช่น Discord)
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            วาง HTTPS Webhook URL เพื่อทดสอบส่งรายงานสัญญาณกระแสเงินทุนได้ฟรีโดยไม่ต้องมีเซิร์ฟเวอร์
          </p>
          <div className="mt-2.5 flex gap-2">
            <input
              type="url"
              value={webhookUrl}
              onChange={(e) => {
                setWebhookUrl(e.target.value);
                setSendStatus('idle');
              }}
              placeholder="https://discord.com/api/webhooks/..."
              className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleTestWebhook}
              disabled={!webhookUrl.trim() || sendStatus === 'sending'}
              className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              <span>ทดสอบส่งฟรี</span>
            </button>
          </div>
          {sendStatus === 'sent' && (
            <div className="mt-2 flex items-center gap-1.5 text-xs text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>ส่งสัญญาณแจ้งเตือนเข้า Webhook สำเร็จ!</span>
            </div>
          )}
          {sendStatus === 'invalid' && (
            <div className="mt-2 text-xs text-amber-400">
              กรุณาระบุ URL ที่ขึ้นต้นด้วย https:// เท่านั้นเพื่อความปลอดภัย
            </div>
          )}
          {sendStatus === 'error' && (
            <div className="mt-2 text-xs text-rose-400">
              ไม่สามารถส่งไปยัง URL นี้ได้ กรุณาตรวจสอบความถูกต้องของ Webhook URL
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
