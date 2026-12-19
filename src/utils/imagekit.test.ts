import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  buildImageKitAuthPayload,
  createImageKitUploadSignature,
  getImageKitServerConfig,
} from '../../api/_lib/imagekitAuth.js';
import {
  buildImageKitSrcSet,
  buildOptimizedImageKitUrl,
  isImageKitUrl,
  mapImageKitHttpError,
} from './imagekit';

test('isImageKitUrl identifies ik.imagekit.io URLs and leaves non-ImageKit URLs alone', () => {
  assert.equal(isImageKitUrl('https://ik.imagekit.io/styleaura/products/shoe.webp'), true);
  assert.equal(isImageKitUrl('https://ik.imagekit.io/demo/tr:w-400/banners/hero.jpg'), true);
  assert.equal(isImageKitUrl('/src/assets/images/hero.jpg'), false);
  assert.equal(isImageKitUrl('/uploads/products/123.webp'), false);
  assert.equal(isImageKitUrl('blob:https://example.com/123'), false);
  assert.equal(isImageKitUrl('https://m.media-amazon.com/images/I/abc.jpg'), false);
});

test('buildOptimizedImageKitUrl adds f-auto,q-auto transforms without breaking existing query params', () => {
  const base = 'https://ik.imagekit.io/styleaura/products/chair.webp?updatedAt=1700000';
  const optimized = buildOptimizedImageKitUrl(base, {
    width: 800,
    quality: 85,
  });

  const parsed = new URL(optimized);
  assert.equal(parsed.searchParams.get('updatedAt'), '1700000');
  assert.equal(parsed.searchParams.get('tr'), 'w-800,f-auto,q-85');

  // Legacy and external URLs must stay completely untouched
  assert.equal(
    buildOptimizedImageKitUrl('/src/assets/images/a.jpg', { width: 480 }),
    '/src/assets/images/a.jpg',
  );
  assert.equal(
    buildOptimizedImageKitUrl('/uploads/products/a.webp', { width: 480 }),
    '/uploads/products/a.webp',
  );
});

test('buildImageKitSrcSet generates sorted responsive widths for ImageKit URLs only', () => {
  const srcSet = buildImageKitSrcSet('https://ik.imagekit.io/styleaura/products/bag.webp', [
    1200,
    400,
    800,
  ]);
  assert.ok(srcSet);
  assert.match(srcSet, /tr=w-400%2Cf-auto%2Cq-82 400w/);
  assert.match(srcSet, /tr=w-800%2Cf-auto%2Cq-82 800w/);
  assert.match(srcSet, /tr=w-1200%2Cf-auto%2Cq-82 1200w/);
  assert.equal(buildImageKitSrcSet('/src/assets/images/a.jpg'), undefined);
});

test('mapImageKitHttpError maps 401, 404, 413, 429, and network errors cleanly', () => {
  assert.match(mapImageKitHttpError(401, 'Invalid signature'), /authentication failed/i);
  assert.match(mapImageKitHttpError(404), /HTTP 404/i);
  assert.match(mapImageKitHttpError(413), /maximum upload size/i);
  assert.match(mapImageKitHttpError(429), /quota|limit/i);
  assert.match(mapImageKitHttpError(0), /Network error/i);
});

test('server ImageKit HMAC-SHA1 signature and short-lived auth payload match ImageKit spec', () => {
  const samplePrivateKey = 'private_test_only_key';
  const samplePublicKey = 'public_test_only_key';
  const sampleEndpoint = 'https://ik.imagekit.io/styleauratest';

  const payload = buildImageKitAuthPayload(
    {
      publicKey: samplePublicKey,
      privateKey: samplePrivateKey,
      urlEndpoint: sampleEndpoint,
    },
    1800,
  );

  assert.equal(payload.publicKey, samplePublicKey);
  assert.equal(payload.urlEndpoint, sampleEndpoint);
  assert.equal('privateKey' in payload, false);

  const nowSec = Math.floor(Date.now() / 1000);
  assert.ok(payload.expire > nowSec && payload.expire - nowSec < 3600);

  const expectedSig = crypto
    .createHmac('sha1', samplePrivateKey)
    .update(`${payload.token}${payload.expire}`)
    .digest('hex');
  assert.equal(payload.signature, expectedSig);
  assert.equal(
    createImageKitUploadSignature(payload.token, payload.expire, samplePrivateKey),
    expectedSig,
  );
});

test('getImageKitServerConfig reports missing environment variables without crashing', () => {
  const prevPub = process.env.IMAGEKIT_PUBLIC_KEY;
  const prevPriv = process.env.IMAGEKIT_PRIVATE_KEY;
  const prevEnd = process.env.IMAGEKIT_URL_ENDPOINT;

  try {
    delete process.env.IMAGEKIT_PUBLIC_KEY;
    delete process.env.IMAGEKIT_PRIVATE_KEY;
    delete process.env.IMAGEKIT_URL_ENDPOINT;

    const missingResult = getImageKitServerConfig();
    assert.equal(missingResult.ok, false);
    if (!missingResult.ok) {
      assert.deepEqual(missingResult.missing, [
        'IMAGEKIT_PUBLIC_KEY',
        'IMAGEKIT_PRIVATE_KEY',
        'IMAGEKIT_URL_ENDPOINT',
      ]);
    }
  } finally {
    if (prevPub !== undefined) process.env.IMAGEKIT_PUBLIC_KEY = prevPub;
    if (prevPriv !== undefined) process.env.IMAGEKIT_PRIVATE_KEY = prevPriv;
    if (prevEnd !== undefined) process.env.IMAGEKIT_URL_ENDPOINT = prevEnd;
  }
});
