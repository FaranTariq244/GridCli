// UI smoke test: `npm run build && npm run preview -- --port 4173` in one
// terminal, then `node scripts/smoke.mjs`. Runs against the browser-mock
// backend. Set CHROMIUM_PATH if Chromium isn't on Playwright's default path.
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });

await page.goto("http://localhost:4173/", { waitUntil: "networkidle" });
await page.waitForTimeout(800);

const check = async (name, fn) => {
  try { await fn(); console.log("ok  -", name); }
  catch (e) { console.log("FAIL-", name, "→", e.message.split("\n")[0]); process.exitCode = 1; }
};

// Boot: titlebar + sidebar + default project
await check("titlebar renders", () => page.waitForSelector("text=GRIDCLI", { timeout: 5000 }));
await check("default project in sidebar", () => page.waitForSelector("text=my-project", { timeout: 3000 }));
await check("empty pane chips", () => page.waitForSelector("text=pick a shell to start a session", { timeout: 3000 }));

// Start a shell in pane 1 (mock PTY in browser)
await check("start bash pane", async () => {
  await page.click(".hv-chip:has-text('bash')");
  await page.waitForSelector("text=GridCLI dev mock", { timeout: 4000 });
});

// Pane header appeared with status
await check("pane header + running status", () => page.waitForSelector("text=● running", { timeout: 3000 }));

// Layout picker → 3×3
await check("layout picker 3×3", async () => {
  await page.click("text=Save as preset >> xpath=preceding-sibling::div[1]"); // the ⊞ layout button
  await page.waitForSelector("text=Split layout", { timeout: 3000 });
  await page.click("div:has-text('Split layout') >> .hv-chip:has-text('3×3')");
  await page.waitForSelector("text=3×3 · 1/9 panes", { timeout: 3000 });
});

// Command palette
await check("command palette via Ctrl+K", async () => {
  await page.keyboard.press("Control+k");
  await page.waitForSelector("input[placeholder*='Run a command']", { timeout: 3000 });
  await page.fill("input[placeholder*='Run a command']", "2×2");
  await page.keyboard.press("Enter");
  await page.waitForSelector("text=2×2 · 1/4 panes", { timeout: 3000 });
});

// Sidebar collapse via Ctrl+B
const sidebarWidth = () =>
  page.evaluate(() => {
    const el = [...document.querySelectorAll("div")].find((d) => d.style?.transition?.includes("width"));
    return el ? el.getBoundingClientRect().width : -1;
  });
await check("sidebar collapses with Ctrl+B", async () => {
  const before = await sidebarWidth();
  await page.keyboard.press("Control+b");
  await page.waitForTimeout(400);
  const after = await sidebarWidth();
  if (!(before > 200 && after === 0)) throw new Error(`width ${before} → ${after}`);
  await page.keyboard.press("Control+b");
  await page.waitForTimeout(400);
});

// Save preset flow
await check("save preset", async () => {
  await page.click("text=Save as preset");
  await page.waitForSelector("text=Save current layout", { timeout: 3000 });
  await page.keyboard.press("Enter");
  await page.waitForSelector("text=Saved preset", { timeout: 3000 });
});

// Pane settings drawer opens
await check("pane settings drawer", async () => {
  await page.click("text=⚙ Pane settings");
  await page.waitForSelector("text=FOLDER — THIS TERMINAL ONLY", { timeout: 3000 });
  await page.keyboard.press("Escape");
});

// Persistence: config written to localStorage
await check("config persisted", async () => {
  const raw = await page.evaluate(() => localStorage.getItem("gridcli-config"));
  if (!raw) throw new Error("no config in localStorage");
  const cfg = JSON.parse(raw);
  if (cfg.version !== 1 || !cfg.projects?.length) throw new Error("bad config shape");
  if (cfg.presets.length < 1) throw new Error("preset not persisted");
});

await page.screenshot({ path: "scripts/smoke.png" });

if (errors.length) {
  console.log("PAGE ERRORS:");
  for (const e of errors) console.log("  " + e);
  process.exitCode = 1;
}
await browser.close();
