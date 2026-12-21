/**
 * pool.test.mjs: lib/pool.mjs inOrder, the worker pool quality-check.mjs and check-behaviours.mjs
 * run their cases on. Results come back in the items' order, at most `workers` calls are in flight,
 * and a rejection stops new items from starting. No browser.
 * Run: node --test test/pool.test.mjs   (from scripts/)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { inOrder } from '../lib/pool.mjs';

test('inOrder resolves to the results in the items\' order, not the order they finish in', async () => {
  assert.deepEqual(await inOrder([30, 10, 20], 2, async (ms) => { await sleep(ms); return ms; }), [30, 10, 20]);
});

test('inOrder keeps at most `workers` calls in flight: 5 items on 2 workers peak at 2', async () => {
  let inFlight = 0, peak = 0;
  await inOrder([1, 2, 3, 4, 5], 2, async () => {
    inFlight++;
    peak = Math.max(peak, inFlight);
    await sleep(10);
    inFlight--;
  });
  assert.equal(peak, 2);
});

test('inOrder rejects with the error of a call that rejects, and starts no new item after it', async () => {
  const started = [];
  const boom = new Error('boom');
  await assert.rejects(inOrder(['a', 'b', 'c', 'd', 'e'], 2, async (item, index) => {
    started.push(index);
    if (item === 'b') { await sleep(10); throw boom; }
    await sleep(50);
  }), (e) => e === boom);
  await sleep(100); // long enough for 'a' to finish and a worker to look for more
  assert.deepEqual(started, [0, 1]);
});
