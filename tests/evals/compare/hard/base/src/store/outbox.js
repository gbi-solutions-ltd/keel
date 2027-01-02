export function publish(ctx, type, data) {
  ctx.db.insert('outbox', { id: ctx.id('evt'), account: ctx.account, at: ctx.now, type, data, sentAt: null });
}
