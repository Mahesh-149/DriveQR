import type { IncomingMessage, ServerResponse } from 'node:http';
import QRCode from 'qrcode';

const UPI_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;
const TXN_REF_REGEX = /^DQR-[0-9]{13}-[A-Z0-9]{6}$/;

function buildNpciUpiUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  txnRef: string;
  note?: string;
}): string {
  const search = new URLSearchParams();
  search.set('pa', params.upiId);
  search.set('pn', params.payeeName);
  search.set('am', params.amount.toFixed(2));
  search.set('cu', 'INR');
  search.set('tr', params.txnRef);
  if (params.note && params.note.trim().length > 0) {
    search.set('tn', params.note.trim().slice(0, 100));
  }
  return `upi://pay?${search.toString()}`;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method && req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed.' }));
    return;
  }

  try {
    const url = new URL(req.url || '/api/qr/image', 'http://localhost');
    const upiId = (url.searchParams.get('upiId') || '').trim();
    const payeeName = (url.searchParams.get('payeeName') || '').trim().slice(0, 80);
    const amountRaw = Number(url.searchParams.get('amount') || '');
    const note = (url.searchParams.get('note') || '').trim().slice(0, 100);
    const txnRefRaw = (url.searchParams.get('txnRef') || '').trim();
    const sizeRaw = Number(url.searchParams.get('size') || '280');

    if (!UPI_REGEX.test(upiId) || upiId.length < 5 || upiId.length > 120) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Invalid UPI ID format.' }));
      return;
    }
    if (!payeeName) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Payee name is required.' }));
      return;
    }
    if (!Number.isFinite(amountRaw) || amountRaw <= 0 || amountRaw > 100000) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Amount must be between 0.01 and 100000 INR.' }));
      return;
    }

    const amount = Math.round(amountRaw * 100) / 100;
    const txnRef = TXN_REF_REGEX.test(txnRefRaw)
      ? txnRefRaw
      : `DQR-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0')}`;
    const size = Number.isFinite(sizeRaw) ? Math.min(Math.max(Math.round(sizeRaw), 160), 600) : 280;

    const upiUri = buildNpciUpiUri({ upiId, payeeName, amount, txnRef, note });
    const pngBuffer = await QRCode.toBuffer(upiUri, {
      type: 'png',
      width: size,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#14231c',
        light: '#ffffff',
      },
    });

    res.statusCode = 200;
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('X-DriveQR-Txn-Ref', txnRef);
    res.end(pngBuffer);
  } catch (error) {
    console.error('QR generation failed:', error);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Failed to render UPI QR code.' }));
  }
}
