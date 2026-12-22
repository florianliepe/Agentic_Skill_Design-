import { chromium } from "../.local/qa-library/node_modules/playwright-core/index.mjs";
import { demoWorkspace } from "../src/lib/sbo-demo.ts";
import { workflow } from "./project-workflow.mjs";
import { sessionHash } from "../n8n/sbo-auth.mjs";
import { example, fullColumns } from "../src/lib/unified.mjs";
import { markdown } from "../src/lib/workforce.mjs";
import path from "node:path";
import assert from "node:assert/strict";
const published = process.argv.includes("--published");
const site =
  "https://florianliepe.github.io/" +
  (published ? "Agentic_Skill_Design-/" : "");
const fn = new Function(
  "$",
  "$input",
  (await workflow("auth", "projects")).nodes[4].parameters.jsCode,
);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const p = await browser.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("dialog", (d) => d.accept());
p.setDefaultTimeout(6000);
const email = "user@example.invalid",
  token = crypto.randomUUID();
const vault = {
  members: [{ email }, { email: "editor@example.invalid" }],
  sessions: [
    { email, hash: sessionHash(token), expiresAt: Date.now() + 600000 },
  ],
};
let payload = "[]";
const first = (json) => ({ first: () => ({ json }) });
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
await p.route("**/*", async (r) => {
  const u = new URL(r.request().url());
  if (u.origin === new URL(site).origin)
    return published
      ? r.continue()
      : r
          .fulfill({
            path: path.resolve("out", u.pathname.slice(1) || "index.html"),
          })
          .catch(() => r.abort());
  if (!u.pathname.includes("/webhook/")) return r.abort();
  const headers = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type",
  };
  if (r.request().method() === "OPTIONS")
    return r.fulfill({ status: 204, headers });
  const body = r.request().postDataJSON();
  if (u.pathname.endsWith("projects-v1")) {
    const { json } = fn(
      (name) =>
        first(
          {
            "Personal access": { body },
            "Read sign-in state": { payload: JSON.stringify(vault) },
            "Fresh entropy": { entropy: crypto.randomUUID() },
          }[name],
        ),
      first({ payload, revision: 0 }),
    )[0];
    if (json.write) payload = json.payload;
    return r.fulfill({ headers, json: json.response, status: json.status });
  }
  const workspace = demoWorkspace();
  workspace.roles[0] = {
    ...workspace.roles[0],
    title: "Source title",
    status: "source_reference",
    purpose: "Source title verifies plans.",
  };
  return r.fulfill({
    headers,
    json:
      body.action === "login"
        ? {
            ok: true,
            session: {
              user: { email, platformRole: "User", roles: ["sme"] },
              token,
              expiresAt: Date.now() + 600000,
            },
          }
        : { ok: true, workspace: { ...workspace, mode: "pilot" } },
  });
});
try {
  await p.goto(site);
  await p.locator("[name=username]").fill(email);
  await p.locator("[name=password]").fill("synthetic-only");
  await click("Sign in");
  await click("Switch project ↗");
  await p.getByLabel("New project").fill("Northwind");
  await click("Create project");
  await click("Access");
  await p.getByLabel("Registered email").fill("editor@example.invalid");
  await click("Add editor");
  await click("Role templates");
  await p.locator(".project-list button").first().click();
  assert.match(
    await p.getByLabel("Role description").inputValue(),
    /^Role 0001 verifies plans/,
  );
  await p.getByLabel("Client role name").fill("Service lead");
  await click("Save project role");
  await click("Workforce");
  await p
    .locator(".project-main input[type=file]")
    .first()
    .setInputFiles({
      name: "tasks.md",
      mimeType: "text/plain",
      buffer: Buffer.from(markdown(example, fullColumns)),
    });
  await click("Use this dataset");
  await p.getByText("Project role links · 1 of 1 matched").waitFor();
  await click("Task intelligence");
  await p.getByLabel("Units today / month").fill("700");
  await p.getByLabel("Units today / month").blur();
  await click("Update portfolio");
  await click("Roadmap & investment");
  await click("Save intake & portfolio");
  await p.getByText("Saved · version 4").waitFor();
  assert.equal(JSON.parse(payload)[0].data.portfolio.entries[0].volume, 700);
  await click("All projects");
  await p.getByRole("button", { name: /Northwind/ }).click();
  await click("Task intelligence");
  assert.equal(await p.getByLabel("Units today / month").inputValue(), "700");
  await click("Transformation portfolio");
  assert.equal(await p.locator(".project-main .tp-list button").count(), 3);
  await click("Roadmap & investment");
  for (const width of [1440, 390]) {
    await p.setViewportSize({ width, height: 900 });
    await p.screenshot({ path: ".local/project-" + width + ".png" });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
  }
  await click("← Original workspace");
  await p.getByRole("button", { name: "Switch project ↗" }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Project UI passed with simulated session and bundled project command",
  );
} catch (e) {
  console.log(errors, (await p.locator("body").innerText()).slice(0, 600));
  throw e;
} finally {
  await browser.close();
}
