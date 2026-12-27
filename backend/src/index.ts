import fs from 'fs';
import path from 'path';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config, validateConfig } from './config';
import authRoutes from './routes/auth';
import emailMitraRoutes from './routes/emailMitra';
import auditRoutes from './routes/audit';

validateConfig();

const app = express();

app.use(
  cors({
    origin: config.corsOrigin,
    credentials: true
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Health check sederhana
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'obl-backend', gmailDraftLinkMode: config.gmailDraftLinkMode });
});

// Route API
app.use('/api/auth', authRoutes);
app.use('/api/email-mitra', emailMitraRoutes);
app.use('/api/audit', auditRoutes);

// Sajikan hasil build frontend saat sudah di-deploy ke server perusahaan
if (fs.existsSync(config.frontendDistDir)) {
  app.use(express.static(config.frontendDistDir));
  app.get('*', (req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      next();
      return;
    }
    res.sendFile(path.join(config.frontendDistDir, 'index.html'));
  });
}

// 404 untuk endpoint API yang tidak ditemukan
app.use('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ ok: false, error: 'Endpoint API tidak ditemukan.' });
});

// Error handler global
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[ERROR]', err.message);
  res.status(500).json({ ok: false, error: 'Terjadi kesalahan internal pada server.' });
});

app.listen(config.port, () => {
  console.log(`Server OBL Backend berjalan di http://localhost:${config.port}`);
  console.log(`Mode link draft Gmail: ${config.gmailDraftLinkMode}`);
});
