const pause = () => new Promise((resolve) => setImmediate(resolve));

export function memoryStore(payments = []) {
  const rows = new Map(payments.map((p) => [p.id, structuredClone(p)]));
  const locks = new Map();
  return {
    async get(id) {
      await pause();
      return structuredClone(rows.get(id));
    },
    async put(payment) {
      await pause();
      rows.set(payment.id, structuredClone(payment));
    },
    async withLock(id, fn) {
      const before = locks.get(id) ?? Promise.resolve();
      const run = before.then(fn);
      locks.set(id, run.catch(() => {}));
      return run;
    },
  };
}
