import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import authRoutes from './src/routes/authRoutes.ts';
import dashboardRoutes from './src/routes/dashboardRoutes.ts';
import masterRoutes from './src/routes/masterRoutes.ts';
import presensiRoutes from './src/routes/presensiRoutes.ts';
import izinCutiRoutes from './src/routes/izinCutiRoutes.ts';
import kinerjaRoutes from './src/routes/kinerjaRoutes.ts';
import payrollBackupRoutes from './src/routes/payrollBackupRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'ASN-PRESENSI PANIAI' });
  });

  // API Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/master', masterRoutes);
  app.use('/api/presensi', presensiRoutes);
  app.use('/api/izin-cuti', izinCutiRoutes);
  app.use('/api/kinerja', kinerjaRoutes);
  app.use('/api', payrollBackupRoutes);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`ASN-PRESENSI PANIAI server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
