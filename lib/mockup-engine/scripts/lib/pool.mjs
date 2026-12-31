/**
 * pool.mjs: a worker pool for the checks that run their cases concurrently in one browser
 * (inventory.mjs, quality-check.mjs, check-behaviours.mjs), and for lib/check-pass.mjs, which runs the checks
 * themselves concurrently.
 */

// Runs fn over items with at most `workers` calls in flight; resolves to the results in items' order.
// A call that rejects rejects the whole run with its error, and no item starts after it; calls
// already in flight finish on their own.
export async function inOrder(items, workers, fn) { // fn(item, index) -> Promise<result>
  const results = new Array(items.length);
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < items.length) {
      const i = next++;
      try { results[i] = await fn(items[i], i); } catch (e) { failed = true; throw e; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(workers, items.length) }, worker));
  return results;
}
