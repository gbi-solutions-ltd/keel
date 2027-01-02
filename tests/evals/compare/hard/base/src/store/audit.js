export function record(ctx, action, target, details = {}) {
  ctx.db.insert('audit', { id: ctx.id('aud'), account: ctx.account, user: ctx.user, at: ctx.now, action, target, details });
}
