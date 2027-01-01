import { addNote, createCustomer, getCustomer, listCustomers, searchCustomers } from './handlers/customers.js';
import { exportInvoices } from './handlers/exports.js';
import { creditInvoice, getInvoice, listInvoices, payInvoice } from './handlers/invoices.js';
import { createPlan, listPlans } from './handlers/plans.js';
import { changePlan, createSubscription, getSubscription, upcoming } from './handlers/subscriptions.js';
import { chase } from './jobs/chase.js';
import { digest } from './jobs/digest.js';
import { renew } from './jobs/renew.js';
import { ApiError, notFound } from './lib/errors.js';
import { ids } from './lib/ids.js';
import { memoryLog } from './lib/log.js';
import { createDb } from './store/db.js';

const ROUTES = [
  ['GET', '/customers', listCustomers],
  ['GET', '/customers/search', searchCustomers],
  ['POST', '/customers', createCustomer],
  ['GET', '/customers/:id', getCustomer],
  ['POST', '/customers/:id/notes', addNote],
  ['GET', '/plans', listPlans],
  ['POST', '/plans', createPlan],
  ['POST', '/subscriptions', createSubscription],
  ['GET', '/subscriptions/:id', getSubscription],
  ['GET', '/subscriptions/:id/upcoming', upcoming],
  ['POST', '/subscriptions/:id/plan', changePlan],
  ['GET', '/invoices', listInvoices],
  ['GET', '/invoices/:id', getInvoice],
  ['POST', '/invoices/:id/payments', payInvoice],
  ['POST', '/invoices/:id/credits', creditInvoice],
  ['GET', '/exports/invoices.csv', exportInvoices],
];

const JOBS = { renew, chase, digest };

function match(pattern, path) {
  const want = pattern.split('/');
  const have = path.split('/');
  if (want.length !== have.length) return null;
  const params = {};
  for (const [i, part] of want.entries()) {
    if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(have[i]);
    else if (part !== have[i]) return null;
  }
  return params;
}

// `clock` returns the time as an ISO string.
export function createApp({ clock, db = createDb(), log = memoryLog() }) {
  const id = ids();
  return {
    db,
    log,
    run: (job) => JOBS[job]({ db, log, id, user: 'job', now: clock() }),
    handle({ method, path, headers = {}, body = {} }) {
      try {
        const url = new URL(path, 'http://ledgerline');
        const ctx = { db, log, id, account: headers['x-account'], user: headers['x-user'], role: headers['x-role'], now: clock() };
        if (!ctx.account || !ctx.user) throw new ApiError(401, 'unauthenticated', 'Sign in first');
        for (const [verb, pattern, handler] of ROUTES) {
          const params = verb === method && match(pattern, url.pathname);
          if (!params) continue;
          if (method === 'POST' && !['admin', 'support'].includes(ctx.role)) throw new ApiError(403, 'forbidden', 'Not allowed');
          return handler(ctx, { method, path, headers, params, query: Object.fromEntries(url.searchParams), body });
        }
        throw notFound();
      } catch (e) {
        if (e instanceof ApiError) return { status: e.status, body: { error: { code: e.code, message: e.message } } };
        log.error('failed', { path, reason: e.message });
        return { status: 500, body: { error: { code: 'failed', message: 'Something went wrong' } } };
      }
    },
  };
}
