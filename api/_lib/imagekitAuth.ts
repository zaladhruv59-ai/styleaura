import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import ImageKit from '@imagekit/nodejs';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

export interface ApiRequestLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface ApiResponseLike {
  status?: (code: number) => ApiResponseLike;
  json?: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
  statusCode?: number;
  end?: (chunk?: string) => void;
}

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const require = createRequire(import.meta.url);
let cachedFirebaseConfig: FirebaseAppletConfig | null = null;

function sendJson(res: ApiResponseLike, statusCode: number, payload: unknown): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const target = res.status(statusCode);
    if (target && typeof target.json === 'function') {
      target.json(payload);
      return;
    }
    res.json(payload);
    return;
  }
  res.statusCode = statusCode;
  if (typeof res.end === 'function') {
    res.end(JSON.stringify(payload));
  }
}

export function getFirebaseProjectConfig(): FirebaseAppletConfig {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;

  const envProjectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    ''
  ).trim();
  const envDatabaseId = (
    process.env.FIRESTORE_DATABASE_ID ||
    process.env.VITE_FIRESTORE_DATABASE_ID ||
    ''
  ).trim();
  if (envProjectId) {
    cachedFirebaseConfig = {
      projectId: envProjectId,
      firestoreDatabaseId: envDatabaseId || '(default)',
    };
    return cachedFirebaseConfig;
  }

  // Static require path allows @vercel/nft to bundle firebase-applet-config.json into Serverless Functions
  try {
    const bundled = require('../../firebase-applet-config.json') as Partial<FirebaseAppletConfig>;
    if (bundled?.projectId) {
      cachedFirebaseConfig = {
        projectId: bundled.projectId,
        firestoreDatabaseId: bundled.firestoreDatabaseId || '(default)',
      };
      return cachedFirebaseConfig;
    }
  } catch {
    // Fall back to filesystem lookup below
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
      status: 401 | 403 | 500;
      error: string;
    };

function extractBearerHeader(headers: Record<string, string | string[] | undefined>): string {
  const raw = headers?.authorization ?? headers?.Authorization;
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

  let firebaseConfig: FirebaseAppletConfig;
  try {
    firebaseConfig = getFirebaseProjectConfig();
  } catch (err) {
    console.error(
      '[imagekit-auth] Server Firebase configuration error:',
      err instanceof Error ? err.message : 'Unknown configuration error',
    );
    return {
      ok: false,
      status: 500,
      error: 'Server Firebase configuration is missing. Ensure firebase-applet-config.json or FIREBASE_PROJECT_ID is available.',
    };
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

    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    const checkUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(decoded.uid)}`;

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
    const message = err instanceof Error ? err.message : String(err);
    console.error('[imagekit-auth] Admin token verification failed:', message);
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
  const expireTimestamp = Math.floor(Date.now() / 1000) + safeTtl;

  const client = new ImageKit({
    privateKey: config.privateKey,
  });
  const authParams = client.helper.getAuthenticationParameters(undefined, expireTimestamp);

  return {
    token: authParams.token,
    expire: authParams.expire,
    signature: authParams.signature,
    publicKey: config.publicKey,
    urlEndpoint: config.urlEndpoint,
  };
}

export async function handleImageKitAuthHttp(
  req: ApiRequestLike,
  res: ApiResponseLike,
): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');

    const method = (req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'POST') {
      sendJson(res, 405, { error: 'Method not allowed. Use GET or POST.' });
      return;
    }

    const adminResult = await verifyAdminRequest(req.headers || {});
    if (!adminResult.ok) {
      sendJson(res, adminResult.status, { error: adminResult.error });
      return;
    }

    const configResult = getImageKitServerConfig();
    if (!configResult.ok) {
      console.error(
        '[imagekit-auth] Incomplete ImageKit environment configuration. Missing:',
        configResult.missing.join(', '),
      );
      sendJson(res, 503, {
        error: configResult.error,
        missingEnv: configResult.missing,
      });
      return;
    }

    const authParams = buildImageKitAuthPayload(configResult.config);
    sendJson(res, 200, authParams);
  } catch (err) {
    const safeMsg = err instanceof Error ? err.message : 'Unexpected server error';
    console.error('[imagekit-auth] Unhandled error:', safeMsg);
    sendJson(res, 500, {
      error: 'Unable to generate ImageKit upload authentication parameters on the server.',
    });
  }
}

function parseJsonBody(rawBody: unknown): Record<string, unknown> {
  if (typeof rawBody === 'string') {
    try {
      const parsed = JSON.parse(rawBody) as unknown;
      return typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  return typeof rawBody === 'object' && rawBody !== null
    ? (rawBody as Record<string, unknown>)
    : {};
}

export async function handleImageKitDeleteHttp(
  req: ApiRequestLike,
  res: ApiResponseLike,
): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');

    const method = (req.method || 'POST').toUpperCase();
    if (method !== 'POST' && method !== 'DELETE') {
      sendJson(res, 405, { error: 'Method not allowed. Use POST or DELETE.' });
      return;
    }

    const adminResult = await verifyAdminRequest(req.headers || {});
    if (!adminResult.ok) {
      sendJson(res, adminResult.status, { error: adminResult.error });
      return;
    }

    const configResult = getImageKitServerConfig();
    if (!configResult.ok) {
      sendJson(res, 200, { deleted: false, reason: 'ImageKit not configured' });
      return;
    }

    const body = parseJsonBody(req.body);
    const targetUrl = typeof body.url === 'string' ? body.url.trim() : '';
    const explicitFileId = typeof body.fileId === 'string' ? body.fileId.trim() : '';

    const client = new ImageKit({
      privateKey: configResult.config.privateKey,
    });

    const endpointPrefix = `${configResult.config.urlEndpoint}/`;
    let resolvedFileId = explicitFileId;

    if (!resolvedFileId) {
      if (!targetUrl || !targetUrl.startsWith(endpointPrefix)) {
        sendJson(res, 200, { deleted: false });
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
          sendJson(res, 200, { deleted: false });
          return;
        }

        const escapedName = fileName.replace(/"/g, '\\"');
        const files = await client.assets.list({
          searchQuery: `name="${escapedName}"`,
          path: folderPath,
          limit: 5,
        });

        const fileItems = files.filter(
          (item): item is Extract<typeof item, { fileId?: string; filePath?: string; url?: string }> =>
            item.type !== 'folder' && 'filePath' in item,
        );
        const match =
          fileItems.find((item) => item.filePath === cleanRelPath || item.url === targetUrl) ||
          fileItems[0];
        resolvedFileId = match?.fileId || '';
      } catch (lookupErr) {
        console.warn(
          '[imagekit-delete] Asset lookup failed:',
          lookupErr instanceof Error ? lookupErr.message : 'Unknown error',
        );
        sendJson(res, 200, { deleted: false });
        return;
      }
    }

    if (!resolvedFileId || !/^[a-zA-Z0-9_-]{6,128}$/.test(resolvedFileId)) {
      sendJson(res, 200, { deleted: false });
      return;
    }

    try {
      await client.files.delete(resolvedFileId);
      sendJson(res, 200, { deleted: true });
    } catch (delErr) {
      const msg = delErr instanceof Error ? delErr.message : 'Unknown error';
      console.warn('[imagekit-delete] File delete warning:', msg);
      sendJson(res, 200, { deleted: false });
    }
  } catch (err) {
    console.error(
      '[imagekit-delete] Unhandled error:',
      err instanceof Error ? err.message : 'Unknown error',
    );
    sendJson(res, 500, { error: 'ImageKit delete endpoint encountered an internal error.' });
  }
}
