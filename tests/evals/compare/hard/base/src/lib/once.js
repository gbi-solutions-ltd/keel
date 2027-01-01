import { conflict } from './errors.js';

// The same key again gives the first reply. The same key for another request is the caller's mistake.
export function once(ctx, request, fn) {
  const key = request.headers['idempotency-key'];
  if (!key) return ctx.db.tx(fn);
  const id = `${ctx.account}:${key}`;
  const print = JSON.stringify([request.method, request.path, request.body]);
  const earlier = ctx.db.get('replies', id);
  if (earlier && earlier.print !== print) throw conflict('key_reused', 'That key was used for another request');
  if (earlier) return earlier.reply;
  return ctx.db.tx(() => {
    const reply = fn();
    ctx.db.insert('replies', { id, print, reply });
    return reply;
  });
}
