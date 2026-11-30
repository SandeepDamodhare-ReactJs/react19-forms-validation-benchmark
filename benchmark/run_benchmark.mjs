import { chromium } from 'playwright';
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const ARCHS = ['controlled_zod', 'rhf_yup', 'action_zod', 'action_valibot'];
const CPU_RATES = [1, 4];
const FIELD_SCALES = [50, 125, 250];

function ensureBuild(distDir) {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    console.log('dist/ not found — running npm run build...');
    execSync('npm run build', { stdio: 'inherit' });
  }
}

function getBundleSizeKB(distDir) {
  const assetsDir = path.join(distDir, 'assets');
  if (!fs.existsSync(assetsDir)) return 0;
  let bytes = 0;
  for (const f of fs.readdirSync(assetsDir)) {
    if (f.endsWith('.js')) bytes += fs.statSync(path.join(assetsDir, f)).size;
  }
  return Number((bytes / 1024).toFixed(2));
}

function waitForPort(port, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs;
    const check = () => {
      const sock = net.connect(port, '127.0.0.1');
      sock.once('connect', () => {
        sock.destroy();
        resolve();
      });
      sock.once('error', () => {
        sock.destroy();
        if (Date.now() > deadline) reject(new Error(`Timeout waiting for port ${port}`));
        else setTimeout(check, 200);
      });
    };
    check();
  });
}

async function startServer(port) {
  const viteBin = path.resolve('node_modules', 'vite', 'bin', 'vite.js');
  const proc = spawn(
    process.execPath,
    [viteBin, 'preview', '--outDir', 'dist', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { stdio: 'ignore' }
  );
  await waitForPort(port);
  return proc;
}

function buildValidReplacement(currentVal, inputType) {
  const val = String(currentVal ?? '').trim();
  if (inputType === 'email' || val.includes('@')) {
    return 'ops_updated@enterprise.org';
  }
  if (inputType === 'number' || /^\d+(\.\d+)?$/.test(val)) {
    const num = Number(val || 10);
    return String(num + 1);
  }
  if (inputType === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(val)) {
    return '2026-11-30';
  }
  // Preserve exact format/pattern by re-typing the valid initial value
  return val.length > 0 ? val : 'valid_entry_01';
}

async function runTier(browser, port, arch, cpuRate, fieldCount, bundleKB) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);

  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  if (cpuRate > 1) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
  }

  await page.addInitScript(() => {
    window.__INP__ = [];
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.interactionId) window.__INP__.push(e.duration);
        }
      }).observe({ type: 'event', buffered: true, durationThreshold: 16 });
    } catch (_) {}
  });

  const url = `http://127.0.0.1:${port}/?arch=${arch}&fields=${fieldCount}`;
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="step-0"]', { timeout: 20000 });
  await page.waitForTimeout(300);

  await page.evaluate(() => {
    window.__INP__ = [];
    if (window.__FORM_PERF__) window.__FORM_PERF__.reset();
  });

  // Navigate across all 5 wizard steps and re-type a schema-compatible value per step
  for (let s = 0; s < 5; s++) {
    await page.click(`[data-testid="step-${s}"]`);
    const f1 = page.locator(`[data-testid="field_${s}"]`);
    const currentVal = await f1.inputValue();
    const inputType = await f1.getAttribute('type');
    const nextVal = buildValidReplacement(currentVal, inputType);

    await f1.click();
    await f1.fill('');
    await page.keyboard.type(nextVal);
    await page.waitForTimeout(25);
  }

  await page.click('[data-testid="submit-btn"]');

  try {
    await page.waitForFunction(
      () => {
        const status = document.querySelector('[data-testid="form-status"]')?.textContent || '';
        return /submitted|success/i.test(status);
      },
      null,
      { timeout: 45000 }
    );
  } catch (err) {
    const statusText = await page
      .locator('[data-testid="form-status"]')
      .textContent()
      .catch(() => '<missing>');
    throw new Error(
      `Submit wait failed for [${arch} | ${cpuRate}x | ${fieldCount} fields]. ` +
      `form-status="${statusText.trim()}", pageErrors=${JSON.stringify(pageErrors)}`
    );
  }

  await page.waitForTimeout(150);

  await cdp.send('HeapProfiler.enable');
  await cdp.send('HeapProfiler.collectGarbage');
  const heap = await cdp.send('Runtime.getHeapUsage');
  const heapMB = Number((heap.usedSize / (1024 * 1024)).toFixed(2));

  const metrics = await page.evaluate(() => {
    const inpSorted = [...window.__INP__].sort((a, b) => a - b);
    const p95Idx = inpSorted.length > 0 ? Math.min(inpSorted.length - 1, Math.floor(inpSorted.length * 0.95)) : 0;
    const p95Inp = inpSorted.length > 0 ? inpSorted[p95Idx] : 0;

    const perf = window.__FORM_PERF__ || { validationSamples: [], commits: 0, renderMs: 0 };
    const samples = perf.validationSamples || [];
    const meanVal = samples.length > 0 ? samples.reduce((a, b) => a + b, 0) / samples.length : 0;

    return {
      p95Inp: Number(p95Inp.toFixed(2)),
      meanValidationMs: Number(meanVal.toFixed(3)),
      validationRuns: samples.length,
      commits: perf.commits || 0,
      renderMs: Number((perf.renderMs || 0).toFixed(2))
    };
  });

  await context.close();
  return {
    Architecture: arch,
    CPU_Throttle: `${cpuRate}x`,
    FieldCount: fieldCount,
    Mean_Validation_ms: metrics.meanValidationMs,
    Validation_Runs: metrics.validationRuns,
    P95_INP_ms: metrics.p95Inp,
    ReactCommits: metrics.commits,
    Render_ms: metrics.renderMs,
    JSHeap_MB: heapMB,
    BundleSize_KB: bundleKB
  };
}

async function main() {
  ensureBuild('dist');
  const bundleKB = getBundleSizeKB('dist');
  const server = await startServer(4177);
  const browser = await chromium.launch({ headless: true });
  const rows = [];

  try {
    for (const arch of ARCHS) {
      for (const cpu of CPU_RATES) {
        for (const fc of FIELD_SCALES) {
          const r = await runTier(browser, 4177, arch, cpu, fc, bundleKB);
          rows.push(r);
          console.log(
            `[${r.Architecture.padEnd(14)} | CPU=${r.CPU_Throttle} | Fields=${String(r.FieldCount).padStart(3)}] ` +
            `Val=${r.Mean_Validation_ms.toFixed(2)}ms | P95_INP=${r.P95_INP_ms.toFixed(1)}ms | ` +
            `Commits=${r.ReactCommits} | Render=${r.Render_ms.toFixed(1)}ms`
          );
        }
      }
    }
  } finally {
    await browser.close();
    server.kill();
  }

  const headers = Object.keys(rows[0]);
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => r[h]).join(','));
  }
  fs.writeFileSync('results_react19_forms_validation.csv', lines.join('\n'), 'utf8');
  console.log('\nBenchmark complete! Saved to results_react19_forms_validation.csv');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});