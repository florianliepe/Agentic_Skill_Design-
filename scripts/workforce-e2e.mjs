import { chromium } from "../.local/qa-library/node_modules/playwright-core/index.mjs";
import {
  demoRows,
  markdown,
  columns,
  reportFile,
} from "../src/lib/workforce.mjs";
import assert from "node:assert/strict";
import path from "node:path";
const b = await chromium.launch({ channel: "chrome", headless: true });
const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
const live = process.argv.includes("--published");
p.setDefaultTimeout(7500);
const url = live
  ? "https://florianliepe.github.io/Agentic_Skill_Design-/"
  : "http://localhost:4132/";
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
await p.route("**/*", (r) => {
  const u = new URL(r.request().url());
  if (u.origin !== new URL(url).origin) return r.abort();
  return live
    ? r.continue()
    : r.fulfill({
        path: path.resolve(
          "out",
          u.pathname === "/" ? "index.html" : u.pathname.slice(1),
        ),
      });
});
const click = (s) =>
  p.getByRole("button", { name: s, exact: true }).first().click();
const nav = (s) => p.locator("nav button").filter({ hasText: s }).click();
try {
  await p.goto(url);
  await click("Explore an example");
  await nav("Workforce intelligence");
  const wi = p.locator(".wi");
  await wi.locator("table").waitFor();
  assert.equal(await wi.locator("tbody tr").count(), 20);
  assert.equal(await wi.locator("thead th").count(), 6);
  assert.equal(await p.evaluate(() => window.scrollY), 0);
  await click("Strategic fit");
  await click("Scale responsible AI");
  await wi.getByLabel("Assumed gain").selectOption("1");
  await wi.getByLabel("Compare role").selectOption("Developer");
  assert.equal(await wi.locator("tbody tr").count(), 3);
  for (const s of ["HTML report", "CSV"]) {
    const d = p.waitForEvent("download");
    await click(s);
    const file = await d;
    const raw = await (
      await import("node:fs/promises")
    ).readFile(await file.path(), "utf8");
    assert(raw.includes("Scale responsible AI") && raw.includes("Developer"));
  }
  await click("Intake");
  const rows = demoRows().slice(0, 40);
  for (const [name, text] of [
    ["bad.md", "Invalid"],
    ["case.csv", reportFile(columns, rows, false, "")],
    ["case.md", markdown(rows)],
  ]) {
    await wi
      .locator("input[type=file]")
      .setInputFiles({
        name,
        mimeType: "text/plain",
        buffer: Buffer.from(text),
      });
    if (name === "bad.md") {
      await wi.getByRole("alert").waitFor();
      continue;
    }
    await click("Use this dataset");
    assert.equal(await wi.locator("thead th").count(), 5);
    await click("Intake");
  }
  await click("Clear import and restore demo");
  assert.equal(await wi.locator("thead th").count(), 6);
  for (const width of [390, 1280]) {
    await p.setViewportSize({ width, height: 800 });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await nav("Roles");
  await click("Role evolution");
  await nav("Skills & trends");
  await click("Emerging skills");
  await nav("Resources");
  await click("Imports");
  await nav("Review");
  await nav("Overview");
  assert.deepEqual(errors, []);
  console.log("Workforce checks passed");
} catch (e) {
  console.error(errors, (await p.locator("body").innerText()).slice(0, 750));
  throw e;
} finally {
  await b.close();
}
