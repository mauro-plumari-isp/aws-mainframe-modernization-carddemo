import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// eslint-disable-next-line no-control-regex
const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');

/** Shows a captured shell transcript as a scrolling terminal, line by line. */
export async function showTerminal(page: Page, title: string, file: string, opts: { tail?: number; delayMs?: number } = {}) {
  const lines = stripAnsi(readFileSync(file, 'utf8')).split('\n').slice(-(opts.tail ?? 60));
  await page.setContent(`<!doctype html><html><body style="margin:0;background:#0b0f14;color:#d6deeb;font:14px/1.35 'DejaVu Sans Mono',monospace">
    <div style="background:#1f2937;color:#9ca3af;padding:6px 12px">${esc(title)}</div>
    <pre id="t" style="margin:0;padding:12px;white-space:pre-wrap;height:740px;overflow:hidden"></pre></body></html>`);
  for (const line of lines) {
    await page.evaluate((l) => {
      const t = document.getElementById('t')!;
      t.textContent += l + '\n';
      t.scrollTop = t.scrollHeight;
    }, line);
    await page.waitForTimeout(opts.delayMs ?? 40);
  }
  await page.waitForTimeout(2500);
}

/** Overlays a caption banner on the current page. */
export async function caption(page: Page, text: string, ms = 1800) {
  await page.evaluate((t) => {
    let el = document.getElementById('__demo_caption');
    if (!el) {
      el = document.createElement('div');
      el.id = '__demo_caption';
      el.setAttribute('style', 'position:fixed;left:0;right:0;bottom:0;z-index:99999;padding:10px 16px;background:rgba(17,24,39,.88);color:#fde68a;font:600 18px system-ui,sans-serif;text-align:center');
      document.body.appendChild(el);
    }
    el.textContent = t;
  }, text);
  await page.waitForTimeout(ms);
}
