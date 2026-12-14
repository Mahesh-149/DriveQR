import 'dotenv/config';
import express from 'express';
import path from 'path';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';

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

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'driveqr' });
  });

  app.get('/api/qr/image', async (req, res) => {
    try {
      const upiId = typeof req.query.upiId === 'string' ? req.query.upiId.trim() : '';
      const payeeName = typeof req.query.payeeName === 'string' ? req.query.payeeName.trim().slice(0, 80) : '';
      const amountRaw = typeof req.query.amount === 'string' ? Number(req.query.amount) : NaN;
      const note = typeof req.query.note === 'string' ? req.query.note.trim().slice(0, 100) : '';
      const txnRefRaw = typeof req.query.txnRef === 'string' ? req.query.txnRef.trim() : '';
      const sizeRaw = typeof req.query.size === 'string' ? Number(req.query.size) : 280;

      if (!UPI_REGEX.test(upiId) || upiId.length < 5 || upiId.length > 120) {
        res.status(400).json({ error: 'Invalid UPI ID format.' });
        return;
      }
      if (!payeeName) {
        res.status(400).json({ error: 'Payee name is required.' });
        return;
      }
      if (!Number.isFinite(amountRaw) || amountRaw <= 0 || amountRaw > 100000) {
        res.status(400).json({ error: 'Amount must be between 0.01 and 100000 INR.' });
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

      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('X-DriveQR-Txn-Ref', txnRef);
      res.send(pngBuffer);
    } catch (error) {
      console.error('QR generation failed:', error);
      res.status(500).json({ error: 'Failed to render UPI QR code.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const viteClientShim = `
const sheetsMap = new Map();

export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}

export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}

export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}

export function injectQuery(url, queryToInject) {
  if (!url || (!url.startsWith('.') && !url.startsWith('/'))) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + hash;
}

export class ErrorOverlay extends HTMLElement {}
`;

    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(viteClientShim);
    });

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DriveQR server listening on http://localhost:${PORT}`);
  });
}

startServer();
