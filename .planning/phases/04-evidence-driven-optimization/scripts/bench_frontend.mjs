/**
 * Stage A frontend baseline (Phase 04 / 04-01, D-05).
 * Run:  node .planning/phases/04-evidence-driven-optimization/scripts/bench_frontend.mjs
 * Modes via env or flags:
 *   --mode inspect  (default) bundle/open-next/static inspection only; no build, no server.
 *   --mode build    runs npm run build + opennext build (or uses existing .open-next output
 *                   when BENCH_FRONTEND_SKIP_BUILD=1), records chunks/posthog/_headers.
 *   --mode timings  launches local next start + isolated Uvicorn (:8001), Playwright
 *                   Chromium Navigation Timing + LCP + API waterfall, desktop+mobile,
 *                   cold vs warm cache. Requires Playbook browsers installed.
 * Never edits frontend/src. NEXT_PUBLIC_API_URL handled by caller (build step) exactly
 * as the plan prescribes; timings mode uses the local :8001 backend.
 */
import { spawn } from "node:child_process";
import { createReadStream, existsSync, readdirSync, statSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..", "..");
const FRONT = join(ROOT, "frontend");
const EVIDENCE = join(HERE, "..", "evidence");

function arg(name, fallback) {
  const i = process.argv.indexOf("--" + name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const MODE = arg("mode", "inspect");

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else if (ent.isFile()) out.push({ path: p, size: statSync(p).size });
  }
  return out;
}
function rel(p) { return p.replace(ROOT + join(""), "").replace(/^\\/, ""); }
function sumSizes(list) { return list.reduce((a, f) => a + f.size, 0); }
function topFiles(list, n) {
  return [...list].sort((a, b) => b.size - a.size).slice(0, n).map((f) => ({ file: f.path.split("frontend").pop(), size: f.size }));
}
function contains(dir, needle) {
  const hits = [];
  for (const f of walk(dir)) {
    const lower = f.path.toLowerCase();
    if (!(lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".json") || lower.endsWith(".css"))) continue;
    try {
      const txt = readFileSync(f.path, "utf8");
      if (txt.includes(needle)) hits.push(f.path.split("frontend").pop());
    } catch { /* binary/unreadable: skip */ }
  }
  return hits;
}
function run(cmd, args, opts = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(cmd, args, { cwd: opts.cwd || FRONT, shell: true, env: { ...process.env, ...(opts.env || {}) } });
    let out = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { out += d; });
    child.on("close", (code) => (code === 0 ? resolvePromise(out) : rejectPromise(new Error(cmd + " " + args.join(" ") + " exited " + code + "\n" + out.slice(-3000)))));
  });
}
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function inspectBundles() {
  const openNextAssets = join(FRONT, ".open-next", "assets");
  const chunks = walk(join(openNextAssets, "_next", "static", "chunks")).filter((f) => f.path.endsWith(".js"));
  const css = walk(join(openNextAssets, "_next", "static", "css")).filter((f) => f.path.endsWith(".css"));
  const allAssets = walk(openNextAssets);
  const publicDir = join(FRONT, "public");
  const publicFiles = walk(publicDir);
  const headersPath = join(openNextAssets, "_headers");
  const workerJs = join(FRONT, ".open-next", "worker.js");
  const handlerMjs = join(FRONT, ".open-next", "server-functions", "default", "handler.mjs");
  const handlerMeta = join(FRONT, ".open-next", "server-functions", "default", "handler.mjs.meta.json");
  const nodeModules = join(FRONT, "node_modules");
  return {
    open_next_exists: existsSync(join(FRONT, ".open-next")),
    worker_js_bytes: existsSync(workerJs) ? statSync(workerJs).size : null,
    handler_mjs_bytes: existsSync(handlerMjs) ? statSync(handlerMjs).size : null,
    client_js_chunks_total_bytes: sumSizes(chunks),
    client_js_chunk_count: chunks.length,
    top_client_js: topFiles(chunks, 12),
    client_css_total_bytes: sumSizes(css),
    top_client_css: topFiles(css, 8),
    open_next_assets_total_bytes: sumSizes(allAssets),
    open_next_assets_file_count: allAssets.length,
    public_static_total_bytes: sumSizes(publicFiles),
    public_static_file_count: publicFiles.length,
    public_static_top: topFiles(publicFiles, 10),
    headers_rules: existsSync(headersPath) ? readFileSync(headersPath, "utf8") : null,
    posthog_in_client_chunks: contains(join(openNextAssets, "_next", "static", "chunks"), "posthog"),
    posthog_in_handler_meta: existsSync(handlerMeta) ? readFileSync(handlerMeta, "utf8").includes("posthog") : null,
    node_modules_bytes: existsSync(nodeModules) ? sumSizes(walk(nodeModules)) : null,
  };
}

async function runTimings() {
  const { chromium } = await import("file:///" + join(FRONT, "node_modules", "@playwright", "test", "index.mjs").split(String.fromCharCode(92)).join("/"));
  const venvScripts = join(ROOT, "backend", "venv", "Scripts");
  const backendDb = join(FRONT, "tests", ".bench-frontend-tmp.db");
  const env = {
    ...process.env,
    PATH: venvScripts + ";" + (process.env.PATH || ""),
    NEXT_PUBLIC_API_URL: "http://127.0.0.1:8001",
    NEXT_TELEMETRY_DISABLED: "1",
    E2E_API_URL: "http://127.0.0.1:8001",
  };
  const pythonCmd = join(venvScripts, "python.exe");
  const be = spawn(pythonCmd, ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8001"], {
    cwd: join(ROOT, "backend"),
    env: { ...env, DATABASE_URL: "sqlite:///" + backendDb.split("\\").join("/"), ALLOWED_ORIGINS: "http://127.0.0.1:3000,http://localhost:3000" },
    shell: true, // Win32 Node26 EINVAL without shell
  });
  const fe = spawn(process.platform === "win32" ? "npm.cmd" : "npm", ["start", "--", "-p", "3000", "-H", "127.0.0.1"], {
    cwd: FRONT,
    env,
    shell: true, // Win32 Node26 EINVAL without shell
  });
  const logs = [];
  be.stdout.on("data", (d) => logs.push("BE:" + d));
  be.stderr.on("data", (d) => logs.push("BE-ERR:" + d));
  fe.stdout.on("data", (d) => logs.push("FE:" + d));
  fe.stderr.on("data", (d) => logs.push("FE-ERR:" + d));
  async function waitFor(url, label, timeoutMs = 90000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      try {
        const r = await fetch(url);
        if (r.ok || r.status < 500) return true;
      } catch { /* not ready */ }
      await sleep(750);
    }
    throw new Error("timed out waiting for " + label + " " + url);
  }
  try {
    await waitFor("http://127.0.0.1:8001/health", "backend");
    await waitFor("http://127.0.0.1:3000/", "frontend");
    const browser = await chromium.launch();
    const version = browser.version();
    const pages = ["/", "/families", "/families/amber", "/fragrances/frag_elizabeth-arden_provocative-woman_2004", "/quiz", "/recommendations"];
    const viewports = [
      { label: "desktop-1280x720", viewport: { width: 1280, height: 720 } },
      { label: "mobile-375x812", viewport: { width: 375, height: 812 } },
    ];
    const results = {};
    for (const vp of viewports) {
      results[vp.label] = {};
      for (const cold of [true, false]) {
        const key = (cold ? "cold" : "warm") + "-cache";
        results[vp.label][key] = {};
        const ctx = await browser.newContext({ viewport: vp.viewport });
        const page = await ctx.newPage();
        for (const path of pages) {
          const timings = [];
          const failures = [];
          const waterfall = [];
          const onResp = (resp) => {
            try {
              const u = resp.url();
              if (u.includes(":8001") || u.includes("8001")) waterfall.push({ url: u.slice(0, 160), status: resp.status() });
            } catch { /* ignore */ }
          };
          const onFail = (req) => failures.push({ url: req.url().slice(0, 160), error: req.failure()?.errorText || "" });
          page.on("response", onResp);
          page.on("requestfailed", onFail);
          for (let rep = 0; rep < 3; rep++) {
            await page.goto("http://127.0.0.1:3000" + path, { waitUntil: "networkidle", timeout: 60000 }).catch(() => page.goto("http://127.0.0.1:3000" + path, { waitUntil: "domcontentloaded", timeout: 60000 }));
            const nav = await page.evaluate(() => {
              const n = performance.getEntriesByType("navigation")[0];
              const paints = performance.getEntriesByType("paint").map((p) => ({ name: p.name, startTime: Math.round(p.startTime) }));
              return n ? { responseStart: Math.round(n.responseStart), domContentLoaded: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), duration: Math.round(n.duration), paints } : null;
            }).catch(() => null);
            const lcp = await page.evaluate(() => new Promise((res) => {
              let val = null;
              try {
                const po = new PerformanceObserver((list) => { for (const e of list.getEntries()) val = Math.round(e.startTime); });
                po.observe({ type: "largest-contentful-paint", buffered: true });
                setTimeout(() => { po.disconnect(); res(val); }, 600);
              } catch { res(null); }
            })).catch(() => null);
            timings.push({ rep, nav, lcp_ms: lcp });
          }
          page.off("response", onResp);
          page.off("requestfailed", onFail);
          const loads = timings.map((t) => t.nav?.load).filter((v) => typeof v === "number");
          const lcps = timings.map((t) => t.lcp_ms).filter((v) => typeof v === "number");
          const med = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);
          results[vp.label][key][path] = { load_median_ms: med(loads), lcp_median_ms: med(lcps), timings, api_waterfall_sample: waterfall.slice(0, 10), request_failures: failures.slice(0, 10) };
        }
        await ctx.close();
      }
    }
    await browser.close();
    return { browser_version: version, servers: { backend: "uvicorn :8001 single worker (backend/venv python)", frontend: "next start :3000 (production build; local Node runtime, NOT Cloudflare Worker)" }, results, server_log_tail: logs.join("").slice(-3000) };
  } finally {
    try { be.kill(); } catch { /* already gone */ }
    try { fe.kill(); } catch { /* already gone */ }
    try { const { unlinkSync } = await import("node:fs"); unlinkSync(backendDb); } catch { /* no db to remove */ }
  }
}

async function main() {
  mkdirSync(EVIDENCE, { recursive: true });
  const payload = {
    mode: MODE,
    generated_at_utc: new Date().toISOString(),
    commit_note: "HEAD at collection time recorded by the caller in 04-BASELINES.md; this script does not shell out to git.",
    runtime_note: "Timings use local next start (Node) + local Uvicorn; Cloudflare Worker runtime is documented separately in the live probe.",
  };
  if (MODE === "inspect" || MODE === "build") {
    if (MODE === "build" && process.env.BENCH_FRONTEND_SKIP_BUILD !== "1") {
      payload.build_log_tail = "";
      try {
        await run("npm", ["run", "build"], { env: { NEXT_PUBLIC_API_URL: "https://scentrix-api.onrender.com" } });
        await run("npx", ["opennextjs-cloudflare", "build"], { env: { NEXT_PUBLIC_API_URL: "https://scentrix-api.onrender.com" } });
        payload.build_ok = true;
      } catch (e) {
        payload.build_ok = false;
        payload.build_error = String(e.message || e).slice(-4000);
      }
    }
    payload.bundles = await inspectBundles();
  }
  if (MODE === "timings") {
    payload.timings = await runTimings();
    payload.bundles = await inspectBundles();
  }
  const out = arg("json-out", join(EVIDENCE, "frontend_baseline.json"));
  writeFileSync(out, JSON.stringify(payload, null, 2), "utf8");
  console.log("wrote", out);
}

await main();
