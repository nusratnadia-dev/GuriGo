import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { db } from './src/server/db/client.ts';
import { seedDatabase } from './src/server/db/seed.ts';
import { adminRouter } from './src/server/routes/admin.routes.ts';
import { authRouter } from './src/server/routes/auth.routes.ts';
import { paymentRouter } from './src/server/routes/payment.routes.ts';
import { publicRouter } from './src/server/routes/public.routes.ts';
import { userRouter } from './src/server/routes/user.routes.ts';
import { isEmailGatewayConfiguredForProduction } from './src/server/services/email.service.ts';

async function validateProductionStartup(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    return;
  }

  const errors: string[] = [];
  if (process.env.EMAIL_VERIFICATION_ENABLED?.trim().toLowerCase() !== 'true') {
    errors.push('EMAIL_VERIFICATION_ENABLED must be explicitly set to "true" in production.');
  }

  const authSecret = (process.env.AUTH_SECRET || process.env.JWT_SECRET || '').trim();
  if (authSecret.length < 32) {
    errors.push('AUTH_SECRET (or JWT_SECRET) must be at least 32 characters in production.');
  }

  const encKey = (process.env.EMAIL_CONFIG_ENCRYPTION_KEY || '').trim();
  if (encKey.length < 32) {
    errors.push('EMAIL_CONFIG_ENCRYPTION_KEY must be at least 32 characters in production.');
  }

  const gatewayCheck = await isEmailGatewayConfiguredForProduction();
  if (!gatewayCheck.ok) {
    errors.push(gatewayCheck.reason || 'An active email gateway is required in production.');
  }

  if (errors.length > 0) {
    console.error('[GhuriGo] Production security validation failed:');
    for (const e of errors) {
      console.error(`  - ${e}`);
    }
    throw new Error('Refusing to start in production mode with incomplete verification or security configuration.');
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=()');
    next();
  });
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Initialize MySQL:3306 (or local preview SQLite fallback) and seed initial Bangladesh catalog + CMS
  await db.init();
  await seedDatabase();
  await validateProductionStartup();

  // Serve verified uploaded media assets safely
  const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use('/uploads', express.static(uploadsDir, { maxAge: '7d', dotfiles: 'deny' }));

  // Monolithic API routes
  app.use('/api/auth', authRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/user', userRouter);
  app.use('/api/payments', paymentRouter);
  app.use('/api/admin', adminRouter);

  // Clean JSON 404 for unknown API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Frontend mounting (Vite middleware in dev, static dist/ in production)
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  const HOST = process.env.HOST?.trim();
  const displayHost = HOST && HOST !== '0.0.0.0' ? HOST : 'localhost';
  const onListen = () => {
    console.log(`[GhuriGo] Monolithic server listening on http://${displayHost}:${PORT} (DB driver: ${db.driver})`);
  };

  if (HOST) {
    app.listen(PORT, HOST, onListen);
  } else {
    app.listen(PORT, onListen);
  }
}

startServer().catch((err) => {
  console.error('[GhuriGo] Fatal server startup error:', err);
  process.exit(1);
});
