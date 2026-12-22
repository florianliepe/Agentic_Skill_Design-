import { productMatrix } from "./product-matrix.mjs";

export const columns = [
  "Role",
  "Area",
  "Location",
  "Cohort",
  "FTE",
  "Capability",
  "Skill",
  "Current",
  "Target",
  "Weight",
];
const profileHeaders=columns;
export function demoRows() {
  return productMatrix.cases.flatMap((c, i) =>
    ["Berlin", "Munich", "Hamburg"].flatMap((location, j) =>
      c.requirements.map((r, k) => {
        const skill = productMatrix.skills[k];
        const level = c.baselines[k].current;
        const advantage =
          (j === 0 && skill.category === "Product") ||
          (j === 1 && skill.category === "AI") ||
          (j === 2 && skill.category === "Engineering");
        return [
          c.roleId,
          ["Digital products", "Customer services", "Digital products"][j],
          location,
          ["30-44", "45-59", "Under 30"][(i + j) % 3],
          String(6 + ((i * 3 + j * 5) % 14)),
          skill.category,
          r.skillId,
          (k + i + j * 4) % 29 === 0
            ? ""
            : String(
                Math.min(4, level + Number(advantage || (i + k + j) % 5 === 0)),
              ),
          String(r.target),
          String(r.target >= 3 ? 2 : 1),
        ];
      }),
    ),
  );
}
export function profiles(rows) {
  if (!rows.length || rows.length > 2000)
    throw Error("Provide 1 to 2,000 skill rows.");
  const groups = new Map(),
    families = new Map();
  rows.forEach((row, i) => {
    const fail = (msg) => {
      throw Error("Row " + (i + 2) + " - " + msg);
    };
    if (
      row.length !== columns.length ||
      row.some(
        (v, n) =>
          typeof v !== "string" ||
          (!v.trim() && n !== 7) ||
          v.length > 150 ||
          /[|\r\n\x00]/.test(v) ||
          /^\s*[=+@-]/.test(v),
      )
    )
      fail(
        "Use the template columns and plain single-line values. Only Current may be blank.",
      );
    const [role, area, location, cohort, f, capability, skill, c, t, w] =
      row.map((v) => v.trim());
    if (!/^\d+(\.\d+)?$/.test(f) || +f <= 0 || +f > 1e7)
      fail("Use a positive FTE total with a decimal point.");
    if ((c && !/^[1-4]$/.test(c)) || !/^[1-4]$/.test(t) || !/^[1-3]$/.test(w))
      fail("Levels must be 1-4 and weight 1-3.");
    const id = JSON.stringify([role, area, location, cohort]);
    if (!groups.has(id))
      groups.set(id, { id, role, area, location, cohort, fte: +f, skills: [] });
    const p = groups.get(id);
    if (p.fte !== +f || p.skills.some((x) => x.skill === skill))
      fail("Inconsistent group FTE or duplicate skill.");
    if (families.has(skill) && families.get(skill) !== capability)
      fail("Assign each skill to one capability.");
    families.set(skill, capability);
    p.skills.push({
      skill,
      capability,
      current: c ? +c : null,
      target: +t,
      weight: +w,
    });
  });
  return [...groups.values()];
}
export function parseMarkdown(text,columns=profileHeaders) {
  const lines = text.split(/\r?\n/).map((x) => x.trim());
  const cells = (x) =>
    x
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((v) => v.trim());
  const start = lines.findIndex(
    (x) => cells(x).join("|") === columns.join("|"),
  );
  if (
    start < 0 ||
    cells(lines[start + 1] || "").length !== columns.length ||
    !cells(lines[start + 1] || "").every((x) => /^:?-{3,}:?$/.test(x))
  )
    throw Error(
      "Expected the workforce Markdown table. Download the template for the column order.",
    );
  const rows = [];
  for (const x of lines.slice(start + 2)) {
    if (!x && rows.length) break;
    rows.push(cells(x));
  }
  return rows;
}
export function markdown(rows,columns=profileHeaders) {
  const line = (row) => "| " + row.join(" | ") + " |";
  return [
    "# Workforce intake",
    "",
    line(columns),
    line(columns.map(() => "---")),
    ...rows.map(line),
  ].join("\n");
}
// Proficiency anchors are ordinal. Compare against a threshold, never divide levels.
export function compare(profile, criteria, lift) {
  const byName = new Map(profile.skills.map((s) => [s.skill, s.current]));
  let known = 0,
    total = 0,
    now = 0,
    scenario = 0;
  const cells = criteria.map((c) => {
    const current = byName.get(c.skill) ?? null;
    const future =
      current === null
        ? null
        : Math.max(current, Math.min(c.target, current + lift));
    total += c.weight;
    if (current !== null) {
      known += c.weight;
      if (current >= c.target) now += c.weight;
      if (future >= c.target) scenario += c.weight;
    }
    return { ...c, current, future };
  });
  return {
    profile,
    cells,
    now: known ? Math.round((now * 100) / known) : null,
    scenario: known ? Math.round((scenario * 100) / known) : null,
    coverage: total ? Math.floor((known * 100) / total) : 0,
  };
}
export function reportFile(headers, rows, html, title) {
  if (!html)
    return (
      "\ufeff" +
      [headers, ...rows]
        .map((row) =>
          row
            .map((v) => {
              const s = String(v ?? "");
              return (
                '"' +
                (typeof v !== "number" && /^\s*[=+\-@]|^[\t\r\n]/.test(s)
                  ? "'"
                  : "") +
                s.replaceAll('"', '""') +
                '"'
              );
            })
            .join(";"),
        )
        .join("\r\n")
    );
  const esc = (v) =>
    String(v ?? "Unknown")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  const tr = (row, t) =>
    "<tr>" +
    row.map((v) => "<" + t + ">" + esc(v) + "</" + t + ">").join("") +
    "</tr>";
  let summary = "";
  if (headers[0] === "View" && rows.length) {
    const first = rows[0];
    const groups = new Map();
    for (const row of rows) {
      const key = JSON.stringify(row.slice(7, 11));
      if (!groups.has(key))
        groups.set(key, row.slice(7, 12).concat(row.slice(-3)));
    }
    const percent = (n) => (n == null ? "Unknown" : n + "%");
    summary =
      "<h2>" +
      esc(first[3] || "Profile comparison") +
      "</h2><p>Reference · " +
      esc(first[6]) +
      " · " +
      esc(first[2]) +
      "</p>" +
      (first[4]
        ? "<p>Scenario · " +
          esc(first[4]) +
          " months · +" +
          esc(first[5]) +
          " levels up to target</p>"
        : "") +
      "<table><thead>" +
      tr([...headers.slice(7, 12), ...headers.slice(-3)], "th") +
      "</thead><tbody>" +
      [...groups.values()]
        .map((row) =>
          tr([...row.slice(0, 5), ...row.slice(5).map(percent)], "td"),
        )
        .join("") +
      "</tbody></table><h2>Skill evidence</h2>";
    headers = headers.slice(7, -3);
    rows = rows.map((r) => r.slice(7, -3));
  }
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src ' +
    "'none'; style-src 'unsafe-inline'" +
    '"><title>Workforce intelligence</title><style>body{font:14px Arial;margin:32px;color:#242424}h1{border-left:6px solid coral;padding-left:14px}table{border-collapse:collapse;font-size:12px}th,td{padding:7px;border:1px solid #ddd}th{background:#242424;color:white;position:sticky;top:0}tr:nth-child(even){background:#faf4ef}</style><h1>' +
    esc(title) +
    "</h1>" +
    summary +
    "<p>Weighted share of known requirements met. Coverage shows known weight. Missing levels are excluded. FTE repeats per skill and must be counted once per group. Scenario assumptions are illustrative.</p><table><thead>" +
    tr(headers, "th") +
    "</thead><tbody>" +
    rows.map((r) => tr(r, "td")).join("") +
    "</tbody></table></html>"
  );
}
