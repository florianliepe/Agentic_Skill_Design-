import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import {
  example,
  fullColumns,
  readTable,
  unified,
} from "../src/lib/unified.mjs";
import { markdown } from "../src/lib/workforce.mjs";
import { sessionHash } from "../n8n/sbo-auth.mjs";
const code = await build({
  stdin: {
    contents:
      'export * from "./src/lib/transformation.ts";export * from "./n8n/projects.mjs"',
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: "esm",
  write: false,
});
const { fromIntake, portfolio, validate, projectCommand } = await import(
  "data:text/javascript;base64," +
    Buffer.from(code.outputFiles[0].contents).toString("base64")
);
test("Task rows join once per cohort and preserve unknown levels and locked approvals", () => {
  const copy = example[0].slice();
  copy[10] = "Reschedule";
  const cohort = copy.slice();
  cohort[3] = "Other";
  const groups = unified(
    readTable(markdown([...example, copy, cohort], fullColumns)),
  );
  assert.equal(groups.length, 3);
  assert.equal(groups[0].skills.length, 2);
  assert.equal(groups[0].skills[1].current, null);
  const p = fromIntake(groups);
  assert.equal(portfolio(p, groups).teams.length, 3);
  assert.throws(() => unified([...example, copy, copy]));
  copy[4] = "7";
  assert.throws(() => unified([...example, copy]));
  const changed = structuredClone(groups);
  changed[0].tasks.reverse();
  assert.throws(() => validate(p, changed));
  p.entries[1].potential = 80;
  p.entries[1].review = 5;
  assert.throws(() => validate(p, groups));
});
test("Project admin, editor, unrelated account and revocation are checked server side", () => {
  const members = ["admin", "editor", "other"].map((x) => ({
    email: x + "@example.invalid",
  }));
  const sessions = members.map(({ email }) => ({
    email,
    hash: sessionHash(email),
    expiresAt: 200,
  }));
  let projects = [];
  function send(i, action, params = {}, status = 200) {
    const outcome = projectCommand(
      { members, sessions },
      structuredClone(projects),
      { action, id: "first", token: members[i].email, ...params },
      projects.length ? "second" : "first",
      100,
    );
    assert.equal(outcome.status, status);
    if (outcome.write) projects = JSON.parse(outcome.payload);
    return outcome.response;
  }
  assert.equal(send(0, "create", { name: "First" }).project.admin, true);
  send(1, "create", { name: "Second" });
  send(0, "invite", { revision: 1, email: members[1].email });
  const data = {
    roles: [],
    rows: example,
    portfolio: fromIntake(unified(example)),
  };
  send(1, "save", { revision: 2, data, owner: members[1].email });
  assert.equal(send(0, "open").project.data.portfolio.entries.length, 3);
  assert.equal(send(0, "list").projects.length, 1);
  assert.equal(send(2, "list").projects.length, 0);
  send(2, "open", {}, 403);
  send(1, "invite", { revision: 3, email: members[2].email }, 403);
  send(0, "save", { revision: 2, data }, 409);
  send(0, "remove", { revision: 3, email: members[1].email });
  send(1, "save", { revision: 4, data }, 403);
  members[0].active = false;
  send(0, "open", {}, 401);
});
