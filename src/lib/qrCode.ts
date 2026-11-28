import QRCode from 'qrcode';

export interface QrMatrixResult {
  size: number;
  matrix: boolean[][];
}

/**
 * Builds a true, ISO/IEC 18004 standard QR Code boolean matrix synchronously
 * using the official QRCode library. Fully scannable by all UPI apps (GPay, PhonePe, Paytm, BHIM)
 * and smartphone camera barcode scanners.
 */
export function buildStandardQrMatrix(payload: string): QrMatrixResult {
  const safePayload = (payload || '').trim() || 'https://careerra.edu';
  try {
    const qr = QRCode.create(safePayload, {
      errorCorrectionLevel: 'M',
    });
    const size = qr.modules.size;
    const matrix: boolean[][] = [];
    for (let r = 0; r < size; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < size; c++) {
        row.push(Boolean(qr.modules.get(r, c)));
      }
      matrix.push(row);
    }
    return { size, matrix };
  } catch (err) {
    console.error('Failed to create standard QR matrix:', err);
    // Fallback: minimal valid QR code with low error correction level
    try {
      const qrFallback = QRCode.create(safePayload, {
        errorCorrectionLevel: 'L',
      });
      const size = qrFallback.modules.size;
      const matrix: boolean[][] = [];
      for (let r = 0; r < size; r++) {
        const row: boolean[] = [];
        for (let c = 0; c < size; c++) {
          row.push(Boolean(qrFallback.modules.get(r, c)));
        }
        matrix.push(row);
      }
      return { size, matrix };
    } catch {
      return { size: 0, matrix: [] };
    }
  }
}

/**
 * Generates high-resolution PNG data URL for downloading or rendering in standard <img> tags.
 */
export async function buildStandardQrDataUrl(payload: string, width = 360): Promise<string> {
  const safePayload = (payload || '').trim() || 'https://careerra.edu';
  try {
    return await QRCode.toDataURL(safePayload, {
      width,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
  } catch (err) {
    console.error('Failed to create QR Data URL:', err);
    return '';
  }
}

/**
 * Formats a valid, standard NPCI UPI Payment URI.
 */
export function buildUpiPaymentUri(options: {
  upiId: string;
  payeeName?: string;
  amount?: number;
  note?: string;
}): string {
  const cleanUpiId = (options.upiId || '').trim();
  if (!cleanUpiId) return '';

  const cleanPayee = (options.payeeName || 'Campus Event Desk')
    .replace(/[^\w\s.-]/g, '')
    .trim()
    .slice(0, 50);

  const cleanNote = (options.note || 'Event Registration Fee')
    .replace(/[^\w\s.-]/g, '')
    .trim()
    .slice(0, 45);

  const amount = Math.max(0, Number(options.amount || 0));

  const params = new URLSearchParams();
  params.set('pa', cleanUpiId);
  params.set('pn', cleanPayee || 'Event Organizer');
  if (amount > 0) {
    params.set('am', amount % 1 === 0 ? amount.toFixed(0) : amount.toFixed(2));
  }
  params.set('cu', 'INR');
  params.set('tn', cleanNote || 'Event Entry');

  return `upi://pay?${params.toString()}`;
}
