import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const orderValidationSchema = z.object({
  businessId: z.string().trim().min(1).max(128),
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(7).max(30),
  deliveryAddress: z.string().trim().min(3).max(300),
  city: z.string().trim().min(2).max(80),
  area: z.string().trim().max(100).optional().default(''),
  notes: z.string().trim().max(400).optional().default(''),
  paymentMethod: z.enum(['cod', 'cash_at_store', 'bank_transfer', 'easypaisa', 'jazzcash']),
  subtotal: z.number().nonnegative(),
  deliveryFee: z.number().nonnegative(),
  totalAmount: z.number().nonnegative(),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1).max(128),
        name: z.string().trim().min(1).max(160),
        unit: z.string().trim().min(1).max(20),
        quantity: z.number().positive(),
        unitPrice: z.number().nonnegative(),
        lineTotal: z.number().nonnegative(),
      }),
    )
    .min(1)
    .max(50),
});

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'smartmart-platform',
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/validate-order', (req, res) => {
    const parsed = orderValidationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'Invalid order payload.',
      });
      return;
    }

    const data = parsed.data;
    const computedSubtotal = Number(
      data.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0).toFixed(2),
    );
    if (Math.abs(computedSubtotal - data.subtotal) > 1) {
      res.status(400).json({
        ok: false,
        error: 'Order subtotal mismatch detected.',
      });
      return;
    }

    const computedGrandTotal = Number((computedSubtotal + data.deliveryFee).toFixed(2));
    if (Math.abs(computedGrandTotal - data.totalAmount) > 1) {
      res.status(400).json({
        ok: false,
        error: 'Order grand total mismatch detected.',
      });
      return;
    }

    const paymentStatus =
      data.paymentMethod === 'bank_transfer' ||
      data.paymentMethod === 'easypaisa' ||
      data.paymentMethod === 'jazzcash'
        ? 'pending_verification'
        : 'unpaid';

    res.json({
      ok: true,
      paymentStatus,
      verifiedSubtotal: computedSubtotal,
      verifiedTotal: computedGrandTotal,
    });
  });

  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`SmartMart server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
