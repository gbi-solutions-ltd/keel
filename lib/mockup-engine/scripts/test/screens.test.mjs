import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appSteps, mockupUrl } from '../lib/screens.mjs';

test('appSteps swaps a click name for its appName on the app side', () => {
  const steps = [
    { click: { role: 'link', name: 'INV-0406', appName: 'INV-000406' } },
    { click: { role: 'button', name: 'Save' } },
    { fill: { label: 'Search', value: 'CC-1' } },
  ];
  assert.deepEqual(appSteps(steps), [
    { click: { role: 'link', name: 'INV-000406' } },
    { click: { role: 'button', name: 'Save' } },
    { fill: { label: 'Search', value: 'CC-1' } },
  ]);
  assert.equal(steps[0].click.name, 'INV-0406', 'the mockup side keeps its steps');
});

test('appSteps takes no steps', () => {
  assert.deepEqual(appSteps(), []);
});

test('a click step reaches a control whose named element does not take the pointer (a kit field around its input)', { timeout: 240000 }, async () => {
  const { chromium } = await import('playwright');
  const { runSteps } = await import('../lib/screens.mjs');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<label id="l">Status</label>
      <div id="field" style="position:relative;width:200px;height:40px;border:1px solid">
        <input role="combobox" aria-labelledby="l" readonly style="position:absolute;inset:0;width:100%;pointer-events:none">
      </div>
      <ul id="menu" role="listbox" hidden><li role="option">Open</li></ul>
      <button id="gone" hidden>Gone</button>
      <script>document.getElementById('field').addEventListener('mousedown', () => { document.getElementById('menu').hidden = false; });</script>`);
    // The trial click finds the field. With no timeout, a normal click on it would never give up, so
    // this step ends only when the trial's answer was used.
    page.setDefaultTimeout(0);
    let guard;
    const ended = await Promise.race([
      runSteps(page, [{ click: { role: 'combobox', name: 'Status' } }]).then(() => true),
      new Promise((done) => { guard = setTimeout(done, 60000, false); }),
    ]);
    clearTimeout(guard);
    assert.equal(ended, true, 'the step waited for the normal click on a covered field');
    page.setDefaultTimeout(30000);
    assert.equal(await page.isVisible('#menu'), true, 'the field under the pointer opened the menu');
    // The trial click sees nothing covering a field that shows after its second is up, as on a slow
    // machine, so the normal click finds that out.
    await page.evaluate(() => {
      document.getElementById('menu').hidden = true;
      document.getElementById('field').hidden = true;
      setTimeout(() => { document.getElementById('field').hidden = false; }, 2500);
    });
    await runSteps(page, [{ click: { role: 'combobox', name: 'Status' } }]);
    assert.equal(await page.isVisible('#menu'), true, 'a field that shows late opened the menu too');
    // A step naming nothing visible still fails as before (no forced click on a hidden element).
    page.setDefaultTimeout(2000);
    await assert.rejects(runSteps(page, [{ click: { role: 'button', name: 'Nowhere' } }]).then(() => {}), /Timeout|waiting/);
  } finally {
    await browser.close();
  }
});

test('a click step fails on a button that was covered and is now disabled, and on one that never stops moving', { timeout: 120000 }, async () => {
  const { chromium } = await import('playwright');
  const { runSteps } = await import('../lib/screens.mjs');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    // A loading overlay covers the button, once from the start and once after the trial click's
    // second, then goes and leaves the button disabled
    for (const showsAt of [0, 1500]) {
      await page.setContent(`<div id="overlay" style="position:fixed;inset:0"></div><button id="pay" hidden>Pay</button>
        <script>
          setTimeout(() => { document.getElementById('pay').hidden = false; }, ${showsAt});
          setTimeout(() => { document.getElementById('overlay').remove(); document.getElementById('pay').disabled = true; }, ${showsAt + 700});
        </script>`);
      await assert.rejects(runSteps(page, [{ click: { role: 'button', name: 'Pay' } }]), /Timeout/, `shown at ${showsAt} ms`);
    }
    // Nothing covers a button that never stops moving, so it is not clicked with force either
    page.setDefaultTimeout(2000);
    await page.setContent(`<style>@keyframes slide { to { translate: 200px; } } button { animation: slide 1s linear infinite; }</style><button>Pay</button>`);
    await assert.rejects(runSteps(page, [{ click: { role: 'button', name: 'Pay' } }]), /not stable/);
  } finally {
    await browser.close();
  }
});

test('mockupUrl is an http URL from the served base (lib/serve.mjs); there is no file:// form', () => {
  const s = { name: 'tx', page: 'pages/tx.html?id=1', route: '/tx/1', role: 'support' };
  assert.equal(mockupUrl(s, 'empty', { base: 'http://127.0.0.1:1' }), 'http://127.0.0.1:1/pages/tx.html?id=1&state=empty&as=support');
  assert.throws(() => mockupUrl(s, 'default', { dir: '/tmp/m' }), /base/);
});
