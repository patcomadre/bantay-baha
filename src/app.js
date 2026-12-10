// Builds the Express app: middleware, API routes, static pages and error handling.
// The request-response cycle runs top to bottom through this file.
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import path from 'node:path';
import { ROOT_DIR, config } from './config.js';
import { requestLogger } from './middleware/requestLogger.js';
import { authenticate } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import barangayRoutes from './routes/barangayRoutes.js';
import weatherRoutes from './routes/weatherRoutes.js';
import advisoryRoutes from './routes/advisoryRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import userRoutes from './routes/userRoutes.js';
import { getDb } from './db/database.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.env === 'production') app.set('trust proxy', 1); // Render sits behind a proxy

  // 1. Third-party security middleware: helmet sets safe HTTP headers (incl. Content-Security-Policy).
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://cdn.jsdelivr.net', 'https://unpkg.com'],
        styleSrc: ["'self'", 'https://unpkg.com', 'https://fonts.googleapis.com', "'unsafe-inline'"],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'https://tile.openstreetmap.org', 'https://unpkg.com'],
        connectSrc: ["'self'"]
      }
    },
    // OpenStreetMap blocks map tiles that arrive without a Referer, so send our origin (never the full URL).
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
  }));
  // 2. Third-party CORS middleware: only our own origin by default.
  app.use('/api', cors({ origin: false }));
  // 3. Built-in middleware: parse JSON request bodies (max 100 kB).
  app.use(express.json({ limit: '100kb' }));
  // 4. Custom middleware: request logger and token authentication.
  app.use(requestLogger);
  app.use('/api', authenticate);

  // REST API
  app.get('/api/health', (req, res) => {
    getDb();
    res.json({ status: 'ok', time: new Date().toISOString(), uptimeSeconds: Math.round(process.uptime()) });
  });
  app.use('/api/auth', authRoutes);
  app.use('/api/barangays', barangayRoutes);
  app.use('/api/weather', weatherRoutes);
  app.use('/api/advisories', advisoryRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api', notFoundHandler);

  // Pages
  const publicDir = path.join(ROOT_DIR, 'public');
  app.get('/architecture', (req, res) => res.sendFile(path.join(ROOT_DIR, 'docs', 'architecture.html')));
  app.get('/compare', (req, res) => res.sendFile(path.join(publicDir, 'compare.html')));
  app.get('/dashboard', (req, res) => res.sendFile(path.join(publicDir, 'dashboard.html')));
  app.use(express.static(publicDir, { extensions: ['html'] }));
  app.use((req, res) => res.status(404).sendFile(path.join(publicDir, '404.html')));

  // Error-handling middleware (must be last).
  app.use(errorHandler);
  return app;
}
