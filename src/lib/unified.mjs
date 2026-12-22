import { columns, profiles, parseMarkdown } from "./workforce.mjs";
export const fullColumns = [
  ...columns,
  "Task",
  "Volume",
  "Minutes",
  "Automation",
  "Review",
  "Control",
  "Transferable",
];
export const example = [
  [
    "Service lead",
    "Operations",
    "North",
    "All",
    "3",
    "Delivery",
    "Planning",
    "2",
    "3",
    "2",
    "Plan shifts",
    "350",
    "45",
    "40",
    "4",
    "Verify coverage",
    "yes",
  ],
  [
    "Service lead",
    "Operations",
    "North",
    "All",
    "3",
    "Quality",
    "Review",
    "",
    "2",
    "1",
    "Approve changes",
    "200",
    "40",
    "0",
    "0",
    "Human approval",
    "no",
  ],
  [
    "Service lead",
    "Operations",
    "South",
    "All",
    "2",
    "Delivery",
    "Planning",
    "3",
    "3",
    "2",
    "Plan shifts",
    "300",
    "60",
    "30",
    "5",
    "Verify coverage",
    "yes",
  ],
];
export function readTable(text) {
  const headers = text.split(/\r?\n/).some((x) =>
    x
      .split("|")
      .map((v) => v.trim())
      .includes("Automation"),
  )
    ? fullColumns
    : columns;
  return parseMarkdown(text, headers);
}
export function unified(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 2000)
    throw Error("Provide 1 to 2,000 rows.");
  if (rows[0].length === columns.length) return profiles(rows);
  const skills = new Map(),
    tasks = new Map();
  for (const [i, row] of rows.entries()) {
    const fail = (msg) => {
      throw Error("Row " + (i + 2) + " - " + msg);
    };
    if (
      !Array.isArray(row) ||
      row.length !== fullColumns.length ||
      row.some((v) => typeof v !== "string")
    )
      fail("Check the extended headers.");
    const cells = row.map((x) => x.trim()),
      base = cells.slice(0, columns.length);
    if (base.slice(0, 4).some((v) => v.includes("·") || /[<>]/.test(v)))
      fail("Use plain group names without angle brackets or middle dots.");
    const id = JSON.stringify(base.slice(0, 4)),
      key = JSON.stringify([id, base[6]]);
    if (
      skills.has(key) &&
      JSON.stringify(skills.get(key)) !== JSON.stringify(base)
    )
      fail("Repeated skills must have identical profile values.");
    skills.set(key, base);
    const [name, v, m, a, r, control, transfer] = cells.slice(columns.length);
    if (!name && !v && !m && !a && !r && !control && !transfer) continue;
    const integer = (s, min, max) =>
      /^\d+$/.test(s) && Number(s) >= min && Number(s) <= max;
    if (
      [name, control].some(
        (s) => !s || s.length > 150 || /[|\r\n\x00]|^[=+@-]/.test(s),
      ) ||
      !integer(v, 0, 100000) ||
      !integer(m, 1, 1440) ||
      !integer(a, 0, 100) ||
      !integer(r, +a ? 1 : 0, 1440) ||
      !["yes", "no"].includes(transfer)
    )
      fail(
        "Check task, volume, minutes, automation %, review minutes, control and yes/no transfer.",
      );
    if (!tasks.has(id)) tasks.set(id, []);
    const list = tasks.get(id);
    if (list.some((t) => t.name.toLowerCase() === name.toLowerCase()))
      fail("Duplicate task in this group. Use one primary skill per task.");
    list.push({
      name,
      skill: base[6],
      level: +base[8],
      volume: +v,
      minutes: +m,
      potential: +a,
      review: +r,
      control,
      transferable: transfer === "yes",
      locked: +a === 0,
    });
  }
  const groups = profiles([...skills.values()]);
  if (
    groups.some((g) => !tasks.has(g.id) || g.fte > 10000) ||
    [...tasks.values()].flat().length > 100
  )
    throw Error(
      "Provide tasks for every group, up to 100 tasks overall and 10,000 FTE per group.",
    );
  return groups.map((g) => ({ ...g, tasks: tasks.get(g.id) }));
}
