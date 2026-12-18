import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkOperations,
  clampPageSize,
  isFreshCacheTimestamp,
  slicePaginatedDocs,
} from './firestorePagination';

test('slicePaginatedDocs trims limit+1 sentinel and computes hasMore + lastItem', () => {
  const full = slicePaginatedDocs(['d1', 'd2', 'd3', 'd4'], 3);
  assert.deepEqual(full.items, ['d1', 'd2', 'd3']);
  assert.equal(full.hasMore, true);
  assert.equal(full.lastItem, 'd3');

  const tail = slicePaginatedDocs(['d4', 'd5'], 3);
  assert.deepEqual(tail.items, ['d4', 'd5']);
  assert.equal(tail.hasMore, false);
  assert.equal(tail.lastItem, 'd5');

  const empty = slicePaginatedDocs([], 3);
  assert.deepEqual(empty.items, []);
  assert.equal(empty.hasMore, false);
  assert.equal(empty.lastItem, null);
});

test('clampPageSize bounds invalid or extreme page sizes', () => {
  assert.equal(clampPageSize(0), 1);
  assert.equal(clampPageSize(250), 100);
  assert.equal(clampPageSize(25.9), 25);
});

test('chunkOperations splits large bulk write arrays cleanly under Firestore 500-op cap', () => {
  const ops = Array.from({ length: 910 }, (_, idx) => idx);
  const chunks = chunkOperations(ops, 450);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].length, 450);
  assert.equal(chunks[1].length, 450);
  assert.equal(chunks[2].length, 10);
  assert.deepEqual(chunkOperations([]), []);
});

test('isFreshCacheTimestamp validates cache freshness window safely', () => {
  const now = 1_700_000_000_000;
  assert.equal(isFreshCacheTimestamp(now - 60_000, now, 300_000), true);
  assert.equal(isFreshCacheTimestamp(now - 300_000, now, 300_000), false);
  assert.equal(isFreshCacheTimestamp(now + 10_000, now, 300_000), false);
  assert.equal(isFreshCacheTimestamp(undefined, now, 300_000), false);
});
