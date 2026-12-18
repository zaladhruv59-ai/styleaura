import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json';

dotenv.config();

let cachedAiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  if (!ip) return true;
  const clean = ip.replace(/^::ffff:/i, '');
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

async function validateExternalAuditUrl(rawUrl: string): Promise<{ ok: boolean; reason?: string; url?: URL }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid URL syntax' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, reason: 'Unsupported protocol' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { ok: false, reason: 'Blocked local hostname' };
  }
  if (net.isIP(host)) {
    if (isPrivateOrLoopbackIp(host)) {
      return { ok: false, reason: 'Blocked private IP address' };
    }
    return { ok: true, url: parsed };
  }
  try {
    const records = await dns.lookup(host, { all: true });
    if (records.length === 0 || records.some((r) => isPrivateOrLoopbackIp(r.address))) {
      return { ok: false, reason: 'Resolved to restricted network address' };
    }
    return { ok: true, url: parsed };
  } catch {
    return { ok: false, reason: 'DNS resolution failed' };
  }
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });
const adminAuth = getAuth(adminApp);

const BOOTSTRAP_ADMIN_EMAIL = 'zaladhruv59@gmail.com';
const ALLOWED_FOLDERS = new Set([
  'products',
  'product-gallery',
  'banners',
  'categories',
  'collections',
]);
const ALLOWED_MIME_TYPES = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/jpg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');
for (const folder of ALLOWED_FOLDERS) {
  fs.mkdirSync(path.join(UPLOADS_ROOT, folder), { recursive: true });
}

interface AuthenticatedRequest extends Request {
  authUser?: DecodedIdToken;
  rawIdToken?: string;
}

function hasValidImageSignature(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

async function verifyAdminCaller(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing bearer token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.authUser = decoded;
    req.rawIdToken = token;

    if (
      decoded.email === BOOTSTRAP_ADMIN_EMAIL &&
      decoded.email_verified === true
    ) {
      next();
      return;
    }

    // Verify admin registry document via Firestore REST using the caller's ID token
    const checkUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/admins/${encodeURIComponent(decoded.uid)}`;
    const resp = await fetch(checkUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp.ok) {
      next();
      return;
    }

    res.status(403).json({ error: 'Admin privileges required.' });
  } catch (err) {
    console.error('Admin verification failed:', err);
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 8 * 1024 * 1024,
    files: 2,
  },
});

let cachedStorageStatus: { checkedAt: number; firebaseStorageReady: boolean } | null = null;

async function checkFirebaseStorageProvisioned(): Promise<boolean> {
  const bucket = firebaseConfig.storageBucket?.trim();
  if (!bucket) return false;
  if (cachedStorageStatus && Date.now() - cachedStorageStatus.checkedAt < 5 * 60 * 1000) {
    return cachedStorageStatus.firebaseStorageReady;
  }
  try {
    const resp = await fetch(
      `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o`,
      { signal: AbortSignal.timeout(2500) },
    );
    // 404 means Storage bucket does not exist / is not provisioned; 200/401/403 means bucket exists
    const ready = resp.status !== 404;
    cachedStorageStatus = { checkedAt: Date.now(), firebaseStorageReady: ready };
    return ready;
  } catch {
    cachedStorageStatus = { checkedAt: Date.now(), firebaseStorageReady: false };
    return false;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'styleaura-commerce' });
  });

  app.get('/api/storage-status', async (_req, res) => {
    const firebaseStorageReady = await checkFirebaseStorageProvisioned();
    res.json({
      firebaseStorageReady,
      serverStorageReady: true,
    });
  });

  app.use(
    '/uploads',
    express.static(UPLOADS_ROOT, {
      maxAge: '7d',
      immutable: true,
      setHeaders(res) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    }),
  );

  const uploadMiddleware = upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ]);

  app.post(
    '/api/upload',
    verifyAdminCaller,
    (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      uploadMiddleware(req, res, (err: unknown) => {
        if (err) {
          const message =
            err instanceof Error
              ? err.message
              : 'Uploaded image could not be processed (max 8 MB).';
          res.status(400).json({ error: message });
          return;
        }
        next();
      });
    },
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const files = req.files as Record<string, Express.Multer.File[]> | undefined;
        const mainFile = files?.file?.[0];
        if (!mainFile) {
          res.status(400).json({ error: 'Image file is required.' });
          return;
        }

        const rawFolder =
          typeof req.body?.folder === 'string' ? req.body.folder.trim() : 'products';
        const folder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : 'products';

        const ext = ALLOWED_MIME_TYPES.get(mainFile.mimetype.toLowerCase());
        if (!ext || !hasValidImageSignature(mainFile.buffer, mainFile.mimetype.toLowerCase())) {
          res.status(400).json({
            error: 'Invalid image format. Only JPG, JPEG, PNG, and WEBP are supported.',
          });
          return;
        }

        const id = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
        const folderDir = path.resolve(UPLOADS_ROOT, folder);
        if (!folderDir.startsWith(UPLOADS_ROOT + path.sep)) {
          res.status(400).json({ error: 'Invalid target folder.' });
          return;
        }

        const mainFilename = `${id}${ext}`;
        const mainPath = path.resolve(folderDir, mainFilename);
        if (!mainPath.startsWith(folderDir + path.sep)) {
          res.status(400).json({ error: 'Invalid file path.' });
          return;
        }
        fs.writeFileSync(mainPath, mainFile.buffer);

        let thumbnailUrl = `/uploads/${folder}/${mainFilename}`;
        const thumbFile = files?.thumbnail?.[0];
        if (thumbFile) {
          const thumbExt = ALLOWED_MIME_TYPES.get(thumbFile.mimetype.toLowerCase());
          if (
            thumbExt &&
            hasValidImageSignature(thumbFile.buffer, thumbFile.mimetype.toLowerCase())
          ) {
            const thumbFilename = `${id}-thumb${thumbExt}`;
            const thumbPath = path.resolve(folderDir, thumbFilename);
            if (thumbPath.startsWith(folderDir + path.sep)) {
              fs.writeFileSync(thumbPath, thumbFile.buffer);
              thumbnailUrl = `/uploads/${folder}/${thumbFilename}`;
            }
          }
        }

        res.json({
          url: `/uploads/${folder}/${mainFilename}`,
          thumbnailUrl,
          folder,
          filename: mainFilename,
          size: mainFile.size,
        });
      } catch (err) {
        console.error('Upload error:', err);
        res.status(500).json({ error: 'Image upload failed.' });
      }
    },
  );

  app.delete(
    '/api/upload',
    verifyAdminCaller,
    (req: AuthenticatedRequest, res: Response) => {
      try {
        const targetUrl =
          typeof req.body?.url === 'string' ? req.body.url.trim() : '';
        if (!targetUrl.startsWith('/uploads/')) {
          res.json({ deleted: false });
          return;
        }
        const rel = targetUrl.slice('/uploads/'.length);
        const resolved = path.resolve(UPLOADS_ROOT, rel);
        if (
          resolved.startsWith(UPLOADS_ROOT + path.sep) &&
          fs.existsSync(resolved) &&
          fs.statSync(resolved).isFile()
        ) {
          fs.unlinkSync(resolved);
          res.json({ deleted: true });
          return;
        }
        res.json({ deleted: false });
      } catch (err) {
        console.error('Delete upload error:', err);
        res.status(500).json({ error: 'Could not delete uploaded image.' });
      }
    },
  );

  app.post('/api/style-finder', async (req: Request, res: Response) => {
    try {
      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Style Finder AI is not configured on this server (missing GEMINI_API_KEY).',
        });
        return;
      }

      const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 400) : '';
      if (rawQuery.length < 3) {
        res.status(400).json({ error: 'Please describe what you are looking for (at least 3 characters).' });
        return;
      }

      const occasion = typeof req.body?.occasion === 'string' ? req.body.occasion.trim().slice(0, 80) : '';
      const budgetMax =
        typeof req.body?.budgetMax === 'number' && Number.isFinite(req.body.budgetMax) && req.body.budgetMax > 0
          ? req.body.budgetMax
          : undefined;
      const preferredPlatform =
        typeof req.body?.preferredPlatform === 'string' ? req.body.preferredPlatform.trim().slice(0, 30) : '';

      const rawProducts: unknown[] = Array.isArray(req.body?.products)
        ? (req.body.products as unknown[])
        : [];
      const compactCatalog = rawProducts
        .slice(0, 40)
        .filter((p: unknown): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .map((p: Record<string, unknown>) => ({
          id: String(p.id || '').slice(0, 80),
          name: String(p.name || '').slice(0, 120),
          brand: String(p.brand || '').slice(0, 60),
          category: String(p.category || '').slice(0, 60),
          platform: String(p.platform || '').slice(0, 30),
          price: Number(p.price || 0),
          originalPrice: typeof p.originalPrice === 'number' ? p.originalPrice : undefined,
        }))
        .filter((p) => p.id && p.name);

      if (compactCatalog.length === 0) {
        res.status(400).json({ error: 'No catalog items available to match.' });
        return;
      }

      const validIdSet = new Set(compactCatalog.map((c) => c.id));

      const responseSchema = {
        type: 'object',
        properties: {
          assistantSummary: { type: 'string' },
          recommendations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                productId: { type: 'string' },
                reason: { type: 'string' },
              },
              required: ['productId', 'reason'],
            },
          },
        },
        required: ['assistantSummary', 'recommendations'],
      };

      const systemInstruction =
        'You are the StyleAura Editorial Concierge. Help visitors discover products from ONLY the supplied catalog items. Never invent products, prices, or IDs. Every productId MUST match an id from the supplied catalog JSON. Keep recommendations practical, concise, and tailored to the user request and budget.';

      const userPrompt = [
        `Shopper request: ${rawQuery}`,
        occasion ? `Occasion / theme: ${occasion}` : '',
        budgetMax ? `Target maximum budget: INR ${budgetMax}` : '',
        preferredPlatform && preferredPlatform !== 'all'
          ? `Preferred retailer: ${preferredPlatform}`
          : '',
        `Available catalog (${compactCatalog.length} items): ${JSON.stringify(compactCatalog)}`,
        'Return up to 4 best matching products with concise styling/fit reasons.',
      ]
        .filter(Boolean)
        .join('\n');

      const runModel = (model: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite', timeoutMs: number) =>
        new Promise<{ output_text?: string }>((resolve, reject) => {
          const controller = new AbortController();
          const timer = setTimeout(() => {
            controller.abort();
            reject(Object.assign(new Error(`${model} timed out`), { status: 504 }));
          }, timeoutMs);
          ai.interactions
            .create(
              {
                model,
                store: false,
                stream: false,
                system_instruction: systemInstruction,
                input: userPrompt,
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: responseSchema,
                },
              },
              { signal: controller.signal, timeout: timeoutMs },
            )
            .then((res) => {
              clearTimeout(timer);
              resolve(res as { output_text?: string });
            })
            .catch((err) => {
              clearTimeout(timer);
              reject(err);
            });
        });

      let interaction: { output_text?: string } | null = null;
      let lastError: unknown = null;

      try {
        interaction = await runModel('gemini-4-hydrogen', 8000);
      } catch (err: unknown) {
        lastError = err;
        const status =
          typeof err === 'object' && err !== null && 'status' in err
            ? Number((err as { status?: unknown }).status)
            : 0;
        const isTransient = status === 503 || status === 504 || status === 429;
        if (!isTransient) {
          throw err;
        }
        interaction = await runModel('gemini-3.5-flash-lite', 12000);
      }

      if (!interaction) {
        throw lastError || new Error('Style Finder AI model unavailable.');
      }

      const rawText = interaction.output_text || '{}';
      let parsed: {
        assistantSummary?: unknown;
        recommendations?: Array<{ productId?: unknown; reason?: unknown }>;
      } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: 'Received malformed AI response. Please try again.' });
        return;
      }

      const recommendations = (Array.isArray(parsed.recommendations) ? parsed.recommendations : [])
        .map((r) => ({
          productId: typeof r.productId === 'string' ? r.productId : '',
          reason: typeof r.reason === 'string' ? r.reason.slice(0, 240) : 'Matches your criteria',
        }))
        .filter((r) => r.productId && validIdSet.has(r.productId))
        .slice(0, 4);

      res.json({
        assistantSummary:
          typeof parsed.assistantSummary === 'string'
            ? parsed.assistantSummary.slice(0, 600)
            : 'Here are the closest catalog selections matching your brief.',
        recommendations,
      });
    } catch (err) {
      console.error('Style Finder AI error:', err);
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      res.status(status === 503 || status === 429 ? status : 502).json({
        error:
          status === 429
            ? 'Style Finder AI quota is temporarily busy. Please wait a moment and try again.'
            : 'Unable to reach Style Finder AI right now. Please try again in a moment.',
      });
    }
  });

  app.post(
    '/api/admin/audit-links',
    verifyAdminCaller,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 40) : [];
        const results = await Promise.all(
          items.map(
            async (rawItem: {
              productId?: string;
              label?: string;
              url?: string;
              kind?: 'link' | 'image';
            }) => {
              const productId = String(rawItem?.productId || '').slice(0, 128);
              const label = String(rawItem?.label || 'URL').slice(0, 80);
              const url = String(rawItem?.url || '').trim().slice(0, 1500);
              const kind = rawItem?.kind === 'image' ? 'image' : 'link';
              const started = Date.now();

              if (!url) {
                return {
                  productId,
                  label,
                  url,
                  kind,
                  ok: false,
                  status: 0,
                  latencyMs: 0,
                  note: 'Empty URL',
                };
              }

              // Check local project asset paths directly on disk without outbound requests
              if (url.startsWith('/uploads/') || url.startsWith('/src/assets/')) {
                const rel = url.slice(1);
                const resolved = path.resolve(process.cwd(), rel);
                const allowedRoot = url.startsWith('/uploads/')
                  ? UPLOADS_ROOT
                  : path.resolve(process.cwd(), 'src/assets');
                const exists =
                  resolved.startsWith(allowedRoot + path.sep) &&
                  fs.existsSync(resolved) &&
                  fs.statSync(resolved).isFile();
                return {
                  productId,
                  label,
                  url,
                  kind,
                  ok: exists,
                  status: exists ? 200 : 404,
                  latencyMs: Date.now() - started,
                  note: exists ? 'Local asset verified' : 'Local asset file missing on disk',
                };
              }

              const ssrfCheck = await validateExternalAuditUrl(url);
              if (!ssrfCheck.ok || !ssrfCheck.url) {
                return {
                  productId,
                  label,
                  url,
                  kind,
                  ok: false,
                  status: 0,
                  latencyMs: Date.now() - started,
                  note: ssrfCheck.reason || 'Blocked URL',
                };
              }

              try {
                let response = await fetch(ssrfCheck.url.toString(), {
                  method: 'HEAD',
                  redirect: 'manual',
                  signal: AbortSignal.timeout(4500),
                  headers: {
                    'User-Agent': 'StyleAura-LinkAuditor/1.0',
                  },
                });
                if (response.status === 405 || response.status === 403) {
                  response = await fetch(ssrfCheck.url.toString(), {
                    method: 'GET',
                    redirect: 'manual',
                    signal: AbortSignal.timeout(4500),
                    headers: {
                      'User-Agent': 'StyleAura-LinkAuditor/1.0',
                      Range: 'bytes=0-1023',
                    },
                  });
                }
                const latencyMs = Date.now() - started;
                const isRedirect = response.status >= 300 && response.status < 400;
                const ok = response.status >= 200 && response.status < 400;
                const location = response.headers.get('location');
                return {
                  productId,
                  label,
                  url,
                  kind,
                  ok,
                  status: response.status,
                  latencyMs,
                  note: isRedirect
                    ? `Redirect HTTP ${response.status}${location ? ` -> ${location.slice(0, 80)}` : ''}`
                    : `HTTP ${response.status}`,
                };
              } catch (fetchErr) {
                return {
                  productId,
                  label,
                  url,
                  kind,
                  ok: false,
                  status: 0,
                  latencyMs: Date.now() - started,
                  note:
                    fetchErr instanceof Error && fetchErr.name === 'TimeoutError'
                      ? 'Timed out after 4.5s'
                      : 'Network unreachable',
                };
              }
            },
          ),
        );

        res.json({ results });
      } catch (err) {
        console.error('Audit links error:', err);
        res.status(500).json({ error: 'Failed to audit URLs.' });
      }
    },
  );

  app.get('/robots.txt', (req, res) => {
    const base = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL
      : `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${base}/sitemap.xml\n`,
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const base = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL
      : `${req.protocol}://${req.get('host')}`;
    const staticPaths = [
      '/',
      '/explore',
      '/categories',
      '/products',
      '/collections',
      '/style-finder',
      '/search',
      '/compare',
      '/about',
      '/legal',
      '/contact',
      '/privacy-policy',
      '/terms',
      '/affiliate-disclosure',
      '/disclaimer',
      '/cookie-policy',
      '/grievance-policy',
      '/copyright-policy',
      '/purchases-shipping-returns',
    ];
    const urls = staticPaths
      .map(
        (p) =>
          `  <url><loc>${base}${p}</loc><changefreq>daily</changefreq><priority>${p === '/' ? '1.0' : '0.8'}</priority></url>`,
      )
      .join('\n');
    res
      .type('application/xml')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`,
      );
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distAssets = path.resolve(distDir, 'src/assets');
    if (fs.existsSync(distAssets)) {
      app.use('/src/assets', express.static(distAssets, { maxAge: '30d' }));
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`StyleAura Commerce server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
