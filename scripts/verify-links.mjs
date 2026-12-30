import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const packsDir = path.join(rootDir, 'content', 'packs');
const reportPath = path.join(rootDir, 'content', 'link-report.json');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';
const TIMEOUT_MS = 10_000;
const MAX_RETRIES = 2;
const CONCURRENCY = 6;
const UPDATE_PACKS = process.argv.includes('--update-packs');

function isChallengeBody(text) {
  return /just a moment|cf-browser-verification|captcha|attention required|verify you are human|challenge-platform/i.test(
    text
  );
}

async function fetchWithTimeout(url, method) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method,
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9,zh-CN;q=0.8',
      },
    });
    let challenge = false;
    if (method === 'GET' && (res.status === 200 || res.status === 403 || res.status === 503)) {
      const snippet = (await res.text()).slice(0, 2000);
      challenge = isChallengeBody(snippet);
    }
    return { status: res.status, challenge, finalUrl: res.url };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Checks a single URL per Section 7.4:
 * - HEAD first; if non-2xx/3xx or fails, fall back to GET (10s timeout, up to 2 retries)
 * - 2xx/3xx (without anti-bot challenge) -> 'ok'
 * - 403 / 429 / anti-bot challenge -> 'manual-check' (never bypass!)
 * - 404 / 410 / DNS / persistent network error -> 'broken' (must be replaced)
 */
async function checkUrl(url) {
  let lastStatus = 0;
  let lastError = '';

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      // Try HEAD first
      const head = await fetchWithTimeout(url, 'HEAD');
      lastStatus = head.status;
      if (head.status >= 200 && head.status < 400) {
        return { url, status: 'ok', httpStatus: head.status, checkedAt: new Date().toISOString() };
      }
      if (head.status === 403 || head.status === 429) {
        return {
          url,
          status: 'manual-check',
          httpStatus: head.status,
          reason: `HTTP ${head.status} (bot/rate protection)`,
          checkedAt: new Date().toISOString(),
        };
      }

      // Fall back to GET (many sites reject HEAD with 405/400/501)
      const get = await fetchWithTimeout(url, 'GET');
      lastStatus = get.status;
      if (get.challenge || get.status === 403 || get.status === 429) {
        return {
          url,
          status: 'manual-check',
          httpStatus: get.status,
          reason: get.challenge ? 'Anti-bot/CAPTCHA challenge page' : `HTTP ${get.status}`,
          checkedAt: new Date().toISOString(),
        };
      }
      if (get.status >= 200 && get.status < 400) {
        return { url, status: 'ok', httpStatus: get.status, checkedAt: new Date().toISOString() };
      }
      if (get.status === 404 || get.status === 410) {
        return {
          url,
          status: 'broken',
          httpStatus: get.status,
          reason: `HTTP ${get.status}`,
          checkedAt: new Date().toISOString(),
        };
      }
      lastError = `HTTP ${get.status}`;
    } catch (err) {
      lastError = err?.cause?.code || err?.name || String(err);
    }

    if (attempt < MAX_RETRIES) {
      await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
    }
  }

  return {
    url,
    status: 'broken',
    httpStatus: lastStatus,
    reason: lastError || 'Request failed after retries',
    checkedAt: new Date().toISOString(),
  };
}

async function runPool(items, worker, concurrency) {
  const results = new Array(items.length);
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => next()));
  return results;
}

async function main() {
  if (!fs.existsSync(packsDir)) {
    console.error('No content/packs directory found.');
    process.exit(1);
  }

  const packFiles = fs
    .readdirSync(packsDir)
    .filter((f) => f.endsWith('.kpack.json'))
    .sort();

  const urlUsage = new Map();
  const packDataList = [];

  for (const file of packFiles) {
    const fullPath = path.join(packsDir, file);
    const pack = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    packDataList.push({ file, fullPath, pack });
    for (const card of pack.cards || []) {
      for (const ref of card.references || []) {
        const list = urlUsage.get(ref.url) || [];
        list.push({ file, cardId: card.id, title: ref.title });
        urlUsage.set(ref.url, list);
      }
    }
  }

  const uniqueUrls = Array.from(urlUsage.keys());
  console.log(`Verifying ${uniqueUrls.length} unique reference URLs across ${packFiles.length} packs...`);

  // Quick network reachability check
  let offline = false;
  try {
    await fetchWithTimeout('https://developer.mozilla.org/', 'HEAD');
  } catch {
    try {
      await fetchWithTimeout('https://www.w3.org/', 'HEAD');
    } catch {
      offline = true;
    }
  }

  let results;
  if (offline) {
    console.warn('WARNING: Environment appears offline; marking all links as manual-check.');
    const now = new Date().toISOString();
    results = uniqueUrls.map((url) => ({
      url,
      status: 'manual-check',
      httpStatus: 0,
      reason: 'Offline execution environment',
      checkedAt: now,
    }));
  } else {
    results = await runPool(
      uniqueUrls,
      async (url, idx) => {
        const res = await checkUrl(url);
        if ((idx + 1) % 20 === 0 || idx === uniqueUrls.length - 1) {
          console.log(`  Checked ${idx + 1}/${uniqueUrls.length}`);
        }
        return res;
      },
      CONCURRENCY
    );
  }

  const resultMap = new Map(results.map((r) => [r.url, r]));
  const okItems = results.filter((r) => r.status === 'ok');
  const manualItems = results.filter((r) => r.status === 'manual-check');
  const brokenItems = results.filter((r) => r.status === 'broken');

  const report = {
    generatedAt: new Date().toISOString(),
    offline,
    summary: {
      totalUniqueUrls: uniqueUrls.length,
      ok: okItems.length,
      manualCheck: manualItems.length,
      broken: brokenItems.length,
    },
    broken: brokenItems.map((r) => ({ ...r, usedBy: urlUsage.get(r.url) })),
    manualCheck: manualItems.map((r) => ({ ...r, usedBy: urlUsage.get(r.url) })),
    ok: okItems,
  };

  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

  if (UPDATE_PACKS) {
    const today = new Date().toISOString().slice(0, 10);
    for (const { fullPath, pack } of packDataList) {
      for (const card of pack.cards || []) {
        for (const ref of card.references || []) {
          const check = resultMap.get(ref.url);
          if (check && (check.status === 'ok' || check.status === 'manual-check')) {
            ref.status = check.status;
            ref.verifiedAt = today;
          }
        }
      }
      fs.writeFileSync(fullPath, JSON.stringify(pack, null, 2) + '\n', 'utf8');
    }
    console.log('Updated reference status and verifiedAt inside all .kpack.json files.');
  }

  console.log(
    `\nLink Verification Summary: ${okItems.length} ok, ${manualItems.length} manual-check, ${brokenItems.length} broken.`
  );
  console.log(`Report written to content/link-report.json`);

  if (brokenItems.length > 0) {
    console.error('\nBroken URLs requiring replacement:');
    for (const b of brokenItems) {
      console.error(`  - [${b.httpStatus || b.reason}] ${b.url} (${urlUsage.get(b.url)?.map((u) => u.cardId).join(', ')})`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
