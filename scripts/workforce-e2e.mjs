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
  await wi.locator("table:visible").waitFor();
  assert.equal(await wi.locator("tbody:visible tr").count(), 20);
  assert.equal(await wi.locator("thead:visible th").count(), 6);
  assert.equal(await p.evaluate(() => window.scrollY), 0);
  await click("Plan tasks →");
  assert.equal(await wi.locator(".wp-task").count(), 5);
  await wi.getByLabel("Units today / month").fill("500");
  await wi.getByLabel("Units today / month").blur();
  await click("Compare scenarios →");
  await p.screenshot({ path: ".local/scenario.png" });
  const lines = wi.locator("button.wp-row");
  assert.equal(await lines.count(), 4);
  const old = await lines.last().innerText();
  await wi.getByLabel("Free at other sites %").fill("0");
  assert.notEqual(await lines.last().innerText(), old);
  await click("Reset assumptions");
  await lines.nth(1).click();
  await wi.getByText("Demand growth · task coverage").waitFor();
  await click("Edit tasks");
  assert.equal(await wi.getByLabel("Units today / month").inputValue(), "500");
  await click("Reset this task");
  await click("Scenario planning");
  for (const action of ["HTML report", "CSV"]) {
    const waiting = p.waitForEvent("download");
    await click(action);
    const file = await waiting;
    const raw = await (
      await import("node:fs/promises")
    ).readFile(await file.path(), "utf8");
    assert(
      raw.includes("AI + cross-staffing") &&
        raw.includes("Cluster discovery feedback") &&
        !raw.includes("Weighted share"),
    );
  }
  for (const width of [390, 1280]) {
    await p.setViewportSize({ width, height: 800 });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await click("Workforce options");
  await wi.locator(".wo-grid").waitFor();
  await p.screenshot({ path: ".local/options.png" });
  const combo = wi.locator(".wo-combo");
  const original = await combo.innerText();
  await wi.getByLabel("Include Bot").check();
  assert.notEqual(await combo.innerText(), original);
  await click("Buy");
  await wi.getByLabel("Lead months").fill("8");
  await wi.getByLabel("Starting scenario").selectOption("3");
  assert(await wi.getByLabel("Include Borrow").isDisabled());
  assert(await wi.getByLabel("Include Bot").isDisabled());
  await wi.getByLabel("Starting scenario").selectOption("1");
  await click("Reset options");
  for (const name of ["HTML report", "CSV"]) {
    const wait = p.waitForEvent("download");
    await click(name);
    const file = await wait;
    const raw = await (
      await import("node:fs/promises")
    ).readFile(await file.path(), "utf8");
    assert(
      raw.includes("Selected mix") &&
        raw.includes("Retain") &&
        raw.includes("Bridge EUR") &&
        !raw.includes("Weighted share"),
    );
  }
  await click("Guided intake");
  assert.equal(await p.locator(".voice-panel").count(), 0);
  assert.equal(
    await p.getByText("Interview agent", { exact: true }).count(),
    0,
  );
  await wi.locator("input[name=fte]").fill("8,5");
  await wi.locator("input[name=volume]").fill("550");
  await click("Review inputs");
  assert.equal(await combo.innerText(), original);
  await click("Confirm and apply");
  assert.notEqual(await combo.innerText(), original);
  await wi
    .getByText(/8.5 FTE ·/)
    .first()
    .waitFor();
  const md = p.waitForEvent("download");
  await click("Download interview Markdown");
  assert((await md).suggestedFilename().endsWith(".md"));
  await click("Close");
  for (const width of [390, 1280]) {
    await p.setViewportSize({ width, height: 800 });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await click("Strategic fit");
  await click("Scale responsible AI");
  await wi.getByLabel("Assumed gain").selectOption("1");
  await wi.getByLabel("Compare role").selectOption("Developer");
  assert.equal(await wi.locator("tbody:visible tr").count(), 3);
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
    await wi.locator("input[type=file]").setInputFiles({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(text),
    });
    if (name === "bad.md") {
      await wi.getByRole("alert").waitFor();
      continue;
    }
    await click("Use this dataset");
    assert.equal(await wi.locator("thead:visible th").count(), 5);
    await click("Scenario planning");
    await wi.getByText("Planning requires task data").waitFor();
    await click("Intake");
  }
  await click("Clear import and restore demo");
  assert.equal(await wi.locator("thead:visible th").count(), 6);
  for (const width of [390, 1280]) {
    await p.setViewportSize({ width, height: 800 });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await click("Transformation portfolio");
  await click("Load sample");
  const tp = wi.locator(".tp");
  assert.equal(await tp.locator("tbody tr").count(), 3);
  assert.equal(await tp.locator(".tp-list button").count(), 5);
  await tp.getByLabel("Block rollout").check();
  assert.match(
    await tp.locator(".tp-list button").nth(3).innerText(),
    /Blocked/,
  );
  await tp.getByLabel("Block rollout").uncheck();
  const prior = await tp.locator(".tp-kpis").innerText();
  await tp.locator("tbody input").first().click();
  assert.notEqual(prior, await tp.locator(".tp-kpis").innerText());
  await click("Restore recommendations");
  assert.equal(prior, await tp.locator(".tp-kpis").innerText());
  for (const width of [390, 1280]) {
    await p.setViewportSize({ width, height: 800 });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await click("Roadmap & investment");
  const rm = wi.locator(".rm");
  const budget = rm.getByLabel("Total budget EUR");
  assert((await rm.locator(".rm-chip").count()) > 0);
  await budget.fill("0");
  await budget.press("Enter");
  await rm.getByText(/No launches selected/).waitFor();
  await click("Reset limits");
  const cap = rm.getByLabel("Q1 capacity days");
  await cap.fill("0");
  await cap.blur();
  assert.equal(
    await rm.locator("tbody tr td:first-of-type .rm-chip").count(),
    0,
  );
  assert((await rm.locator(".rm-chip").count()) > 0);
  await click("Reset limits");
  for (const name of ["Roadmap HTML", "Roadmap CSV"]) {
    const d = p.waitForEvent("download");
    await click(name);
    const raw = await (
      await import("node:fs/promises")
    ).readFile(await (await d).path(), "utf8");
    assert(
      raw.includes("Net benefit EUR") &&
        raw.includes("Product Owner") &&
        !raw.includes("Weighted share"),
    );
  }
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
