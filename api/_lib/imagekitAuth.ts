import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

export interface ApiRequestLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface ApiResponseLike {
  status(code: number): ApiResponseLike;
  json(payload: unknown): void;
  setHeader(name: string, value: string): void;
}

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

let cachedFirebaseConfig: FirebaseAppletConfig | null = null;

export function getFirebaseProjectConfig(): FirebaseAppletConfig {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;

  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const envDatabaseId = process.env.FIRESTORE_DATABASE_ID?.trim();
  if (envProjectId) {
    cachedFirebaseConfig = {
      projectId: envProjectId,
      firestoreDatabaseId: envDatabaseId || '(default)',
    };
    return cachedFirebaseConfig;
  }

  const candidatePaths = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(process.cwd(), '..', 'firebase-applet-config.json'),
  ];

  for (const configPath of candidatePaths) {
    if (fs.existsSync(configPath)) {
      const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<FirebaseAppletConfig>;
      if (raw.projectId) {
        cachedFirebaseConfig = {
          projectId: raw.projectId,
          firestoreDatabaseId: raw.firestoreDatabaseId || '(default)',
        };
        return cachedFirebaseConfig;
      }
    }
  }

  throw new Error('Firebase project configuration is missing on the server.');
}

function getFirebaseAdminAuth() {
  const { projectId } = getFirebaseProjectConfig();
  const app = getApps().length
    ? getApp()
    : initializeApp({
        projectId,
      });
  return getAuth(app);
}

const BOOTSTRAP_ADMIN_EMAIL = 'zaladhruv59@gmail.com';

export type AdminVerificationResult =
  | {
      ok: true;
      uid: string;
      email: string;
      token: string;
      decoded: DecodedIdToken;
    }
  | {
      ok: false;
      status: 401 | 403;
      error: string;
    };

function extractBearerHeader(headers: Record<string, string | string[] | undefined>): string {
  const raw = headers.authorization ?? headers.Authorization;
  if (Array.isArray(raw)) return raw[0] ?? '';
  return typeof raw === 'string' ? raw : '';
}

export async function verifyAdminRequest(
  headers: Record<string, string | string[] | undefined>,
): Promise<AdminVerificationResult> {
  const authHeader = extractBearerHeader(headers);
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { ok: false, status: 401, error: 'Missing bearer token.' };
  }

  try {
    const adminAuth = getFirebaseAdminAuth();
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').trim().toLowerCase();

    if (email === BOOTSTRAP_ADMIN_EMAIL && decoded.email_verified === true) {
      return {
        ok: true,
        uid: decoded.uid,
        email,
        token,
        decoded,
      };
    }

    const { projectId, firestoreDatabaseId } = getFirebaseProjectConfig();
    const dbId = firestoreDatabaseId || '(default)';
    const checkUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(decoded.uid)}`;

    const resp = await fetch(checkUrl, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(4000),
    });

    if (resp.ok) {
      return {
        ok: true,
        uid: decoded.uid,
        email,
        token,
        decoded,
      };
    }

    return { ok: false, status: 403, error: 'Admin privileges required.' };
  } catch (err) {
    console.error('Admin verification failed:', err);
    return {
      ok: false,
      status: 401,
      error: 'Invalid or expired authentication token.',
    };
  }
}

export interface ImageKitServerConfig {
  publicKey: string;
  privateKey: string;
  urlEndpoint: string;
}

export type ImageKitConfigResult =
  | { ok: true; config: ImageKitServerConfig }
  | { ok: false; missing: string[]; error: string };

export function getImageKitServerConfig(): ImageKitConfigResult {
  const publicKey = (process.env.IMAGEKIT_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.IMAGEKIT_PRIVATE_KEY || '').trim();
  const rawEndpoint = (process.env.IMAGEKIT_URL_ENDPOINT || '').trim().replace(/\/+$/, '');

  const missing: string[] = [];
  if (!publicKey) missing.push('IMAGEKIT_PUBLIC_KEY');
  if (!privateKey) missing.push('IMAGEKIT_PRIVATE_KEY');
  if (!rawEndpoint) missing.push('IMAGEKIT_URL_ENDPOINT');

  if (missing.length > 0) {
    return {
      ok: false,
      missing,
      error: `ImageKit is not configured on the server. Missing environment variable(s): ${missing.join(', ')}. Add them in Vercel Project Settings -> Environment Variables.`,
    };
  }

  let parsedEndpoint: URL;
  try {
    parsedEndpoint = new URL(rawEndpoint);
  } catch {
    return {
      ok: false,
      missing: ['IMAGEKIT_URL_ENDPOINT'],
      error: 'IMAGEKIT_URL_ENDPOINT must be a valid https://ik.imagekit.io/<id> URL.',
    };
  }

  if (parsedEndpoint.protocol !== 'https:') {
    return {
      ok: false,
      missing: ['IMAGEKIT_URL_ENDPOINT'],
      error: 'IMAGEKIT_URL_ENDPOINT must use HTTPS.',
    };
  }

  return {
    ok: true,
    config: {
      publicKey,
      privateKey,
      urlEndpoint: parsedEndpoint.toString().replace(/\/+$/, ''),
    },
  };
}

export interface ImageKitUploadAuthPayload {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  urlEndpoint: string;
}

export function createImageKitUploadSignature(
  token: string,
  expire: number,
  privateKey: string,
): string {
  return crypto
    .createHmac('sha1', privateKey)
    .update(`${token}${expire}`)
    .digest('hex');
}

export function buildImageKitAuthPayload(
  config: ImageKitServerConfig,
  ttlSeconds = 1800,
): ImageKitUploadAuthPayload {
  const safeTtl = Math.max(60, Math.min(3500, Math.floor(ttlSeconds)));
  const token = crypto.randomUUID();
  const expire = Math.floor(Date.now() / 1000) + safeTtl;
  const signature = createImageKitUploadSignature(token, expire, config.privateKey);

  return {
    token,
    expire,
    signature,
    publicKey: config.publicKey,
    urlEndpoint: config.urlEndpoint,
  };
}

export async function handleImageKitAuthHttp(
  req: ApiRequestLike,
  res: ApiResponseLike,
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');

  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use GET or POST.' });
    return;
  }

  const adminResult = await verifyAdminRequest(req.headers);
  if (!adminResult.ok) {
    res.status(adminResult.status).json({ error: adminResult.error });
    return;
  }

  const configResult = getImageKitServerConfig();
  if (!configResult.ok) {
    res.status(503).json({
      error: configResult.error,
      missingEnv: configResult.missing,
    });
    return;
  }

  const authParams = buildImageKitAuthPayload(configResult.config);
  res.status(200).json(authParams);
}

export async function handleImageKitDeleteHttp(
  req: ApiRequestLike,
  res: ApiResponseLike,
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

  const method = (req.method || 'POST').toUpperCase();
  if (method !== 'POST' && method !== 'DELETE') {
    res.status(405).json({ error: 'Method not allowed. Use POST or DELETE.' });
    return;
  }

  const adminResult = await verifyAdminRequest(req.headers);
  if (!adminResult.ok) {
    res.status(adminResult.status).json({ error: adminResult.error });
    return;
  }

  const configResult = getImageKitServerConfig();
  if (!configResult.ok) {
    res.status(200).json({ deleted: false, reason: 'ImageKit not configured' });
    return;
  }

  const body =
    typeof req.body === 'object' && req.body !== null
      ? (req.body as { url?: unknown; fileId?: unknown })
      : {};
  const targetUrl = typeof body.url === 'string' ? body.url.trim() : '';
  const explicitFileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';

  const endpointPrefix = `${configResult.config.urlEndpoint}/`;
  let resolvedFileId = explicitFileId;

  if (!resolvedFileId) {
    if (!targetUrl || !targetUrl.startsWith(endpointPrefix)) {
      res.status(200).json({ deleted: false });
      return;
    }

    try {
      const parsedTarget = new URL(targetUrl);
      const parsedEndpoint = new URL(configResult.config.urlEndpoint);
      const basePath = parsedEndpoint.pathname.replace(/\/+$/, '');
      let relPath = parsedTarget.pathname;
      if (basePath && relPath.startsWith(basePath)) {
        relPath = relPath.slice(basePath.length);
      }
      const cleanRelPath = relPath.startsWith('/') ? relPath : `/${relPath}`;
      const segments = cleanRelPath.split('/').filter(Boolean);
      const fileName = segments.pop();
      const folderPath = segments.length > 0 ? `/${segments.join('/')}` : '/';

      if (!fileName) {
        res.status(200).json({ deleted: false });
        return;
      }

      const escapedName = fileName.replace(/"/g, '\\"');
      const searchQuery = encodeURIComponent(`name="${escapedName}"`);
      const basicAuth = Buffer.from(`${configResult.config.privateKey}:`).toString('base64');

      const searchResp = await fetch(
        `https://api.imagekit.io/v1/files?searchQuery=${searchQuery}&path=${encodeURIComponent(folderPath)}&limit=5`,
        {
          headers: { Authorization: `Basic ${basicAuth}` },
          signal: AbortSignal.timeout(5000),
        },
      );

      if (searchResp.ok) {
        const files = (await searchResp.json()) as Array<{
          fileId?: string;
          filePath?: string;
          url?: string;
        }>;
        const match = files.find(
          (item) => item.filePath === cleanRelPath || item.url === targetUrl,
        ) || files[0];
        if (match?.fileId) {
          resolvedFileId = match.fileId;
        }
      }
    } catch {
      res.status(200).json({ deleted: false });
      return;
    }
  }

  if (!resolvedFileId || !/^[a-zA-Z0-9_-]{6,128}$/.test(resolvedFileId)) {
    res.status(200).json({ deleted: false });
    return;
  }

  try {
    const basicAuth = Buffer.from(`${configResult.config.privateKey}:`).toString('base64');
    const delResp = await fetch(
      `https://api.imagekit.io/v1/files/${encodeURIComponent(resolvedFileId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Basic ${basicAuth}` },
        signal: AbortSignal.timeout(5000),
      },
    );

    res.status(200).json({ deleted: delResp.ok || delResp.status === 404 });
  } catch {
    res.status(200).json({ deleted: false });
  }
}
