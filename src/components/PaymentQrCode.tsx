import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  buildStandardQrDataUrl,
  buildStandardQrMatrix,
  buildUpiPaymentUri,
} from '../lib/qrCode';

interface PaymentQrCodeProps {
  upiId: string;
  payeeName?: string;
  amount: number;
  note?: string;
  eventName?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showDirectPayLink?: boolean;
  showDownloadButton?: boolean;
  showUpiIdCopy?: boolean;
}

export const PaymentQrCode: React.FC<PaymentQrCodeProps> = ({
  upiId,
  payeeName,
  amount,
  note,
  eventName,
  className = '',
  size = 'md',
  showDirectPayLink = true,
  showDownloadButton = true,
  showUpiIdCopy = true,
}) => {
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [dataUrl, setDataUrl] = useState<string>('');

  const cleanUpiId = (upiId || '').trim();
  const isFree = amount === 0;

  const upiUri = useMemo(() => {
    if (!cleanUpiId) return '';
    return buildUpiPaymentUri({
      upiId: cleanUpiId,
      payeeName: payeeName || 'Campus Event Desk',
      amount,
      note: note || (eventName ? `Reg: ${eventName.slice(0, 30)}` : 'Event Fee'),
    });
  }, [cleanUpiId, payeeName, amount, note, eventName]);

  // Synchronously generate standard ISO/IEC QR Matrix
  const { size: matrixSize, matrix } = useMemo(() => {
    return buildStandardQrMatrix(upiUri || `careerra://pass?name=${encodeURIComponent(eventName || 'Event')}`);
  }, [upiUri, eventName]);

  // Asynchronously generate high-res PNG for download
  useEffect(() => {
    let isMounted = true;
    if (upiUri) {
      buildStandardQrDataUrl(upiUri, 500).then((url) => {
        if (isMounted) setDataUrl(url);
      });
    }
    return () => {
      isMounted = false;
    };
  }, [upiUri]);

  const handleCopyUpi = () => {
    if (!cleanUpiId) return;
    navigator.clipboard?.writeText(cleanUpiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  const qrDimensions =
    size === 'sm' ? 'w-32 h-32' : size === 'lg' ? 'w-56 h-56' : 'w-44 h-44';

  return (
    <div
      className={`flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-4 shadow-xs ${className}`}
    >
      {/* QR Code Container with guaranteed White Quiet-Zone Margin for Phone Scanners */}
      <div className="rounded-xl border-2 border-slate-900 bg-white p-3.5 shadow-sm">
        {matrix.length > 0 ? (
          <svg
            viewBox={`0 0 ${matrixSize} ${matrixSize}`}
            className={`${qrDimensions} transition-all`}
            shapeRendering="crispEdges"
            role="img"
            aria-label={`Official Payment QR code for ${cleanUpiId}`}
          >
            {/* White background / quiet zone */}
            <rect width={matrixSize} height={matrixSize} fill="#ffffff" />
            {/* Standard QR modules */}
            {matrix.map((row, rIdx) =>
              row.map((cell, cIdx) =>
                cell ? (
                  <rect
                    key={`${rIdx}-${cIdx}`}
                    x={cIdx}
                    y={rIdx}
                    width={1}
                    height={1}
                    fill="#0f172a"
                  />
                ) : null
              )
            )}
          </svg>
        ) : (
          <div className={`${qrDimensions} flex items-center justify-center text-xs text-slate-400`}>
            Generating QR...
          </div>
        )}
      </div>

      {/* Payee Details & Linked UPI ID */}
      <div className="w-full mt-3.5 space-y-2 text-center">
        {showUpiIdCopy && cleanUpiId && (
          <div className="flex items-center justify-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg py-1 px-2.5 text-xs font-mono text-slate-800">
            <span className="text-slate-500 font-sans font-medium text-[11px]">Pay to UPI:</span>
            <span className="font-bold text-blue-700 select-all">{cleanUpiId}</span>
            <button
              type="button"
              onClick={handleCopyUpi}
              title="Copy UPI ID"
              className="p-1 rounded hover:bg-slate-200/70 text-slate-500 hover:text-slate-900 transition-colors"
            >
              {copiedUpi ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        )}

        <div className="text-[11px] text-slate-500">
          Fee:{' '}
          <span className="font-semibold text-slate-900 font-mono">
            {isFree ? '₹0 (Free Pass)' : `₹${amount}`}
          </span>
          {!isFree && ' · Scan with GPay, PhonePe, Paytm, BHIM or any camera'}
        </div>

        {/* Quick actions: Direct Open in UPI App (Mobile) & Download QR image */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {showDirectPayLink && upiUri && !isFree && (
            <a
              href={upiUri}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-1 rounded-md transition-colors"
            >
              <Smartphone className="w-3 h-3" />
              <span>Open in UPI App</span>
              <ExternalLink className="w-2.5 h-2.5 opacity-70" />
            </a>
          )}

          {showDownloadButton && dataUrl && (
            <a
              href={dataUrl}
              download={`payment-qr-${cleanUpiId || 'event'}.png`}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 px-2.5 py-1 rounded-md transition-colors"
            >
              <Download className="w-3 h-3 text-slate-500" />
              <span>Save QR Code</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
