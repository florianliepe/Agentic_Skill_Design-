"use client";
import Transformation, { PortfolioContext } from "./transformation";
import { empty, slot } from "@/lib/transformation";
import Planning from "./workforce-planning";
import { useState } from "react";
import {
  columns,
  compare,
  demoRows,
  markdown,
  parseMarkdown,
  profiles,
  reportFile,
} from "@/lib/workforce.mjs";
import { parseImportFile } from "@/lib/import-file";

type Skill = {
  skill: string;
  capability: string;
  target: number;
  weight: number;
  current: number | null;
};
type Group = {
  id: string;
  role: string;
  area: string;
  location: string;
  cohort: string;
  fte: number;
  skills: Skill[];
};
type Result = {
  profile: Group;
  cells: (Skill & { future: number | null })[];
  now: number | null;
  scenario: number | null;
  coverage: number;
};
const pct = (v: number | null) => (v === null ? "—" : v + "%");
const label = (p: Group) => [p.role, p.location, p.area, p.cohort].join(" · ");
const unique = (values: string[]) => Array.from(new Set(values));
const demo = demoRows();
const initial: Group[] = profiles(demo);
function download(name: string, text: string) {
  const url = URL.createObjectURL(
    new Blob([text], {
      type: name.endsWith(".json")
        ? "application/json"
        : name.endsWith("html")
          ? "text/html"
          : name.endsWith("md")
            ? "text/markdown"
            : "text/csv",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function Select({
  title,
  value,
  options,
  change,
}: {
  title: string;
  value: string;
  options: string[];
  change: (s: string) => void;
}) {
  return (
    <label>
      {title}
      <select value={value} onChange={(e) => change(e.target.value)}>
        <option value="">All</option>
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
}
export default function Workforce({ voiceToken }: { voiceToken?: string }) {
  const [portfolio, store] = useState(empty);
  const [scope, setScope] = useState({ role: "Product Owner", site: "Berlin" });
  const [tab, setTab] = useState("Role benchmark");
  const [data, setData] = useState({
    groups: initial,
    source: "Synthetic demo",
    rows: demo,
  });
  const [staged, stage] = useState<typeof data | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [generation, setGeneration] = useState(0);
  function switchDataset(next: typeof data) {
    setData(next);
    stage(null);
    setError("");
    setGeneration((g) => g + 1);
    setTab("Role benchmark");
  }
  async function intake(file: File) {
    setLoading(true);
    stage(null);
    setError("");
    try {
      if (file.size > 5000000) throw Error("Use a file up to 5 MB.");
      let rows: string[][];
      if (/\.md$/i.test(file.name)) rows = parseMarkdown(await file.text());
      else if (/\.csv$/i.test(file.name)) {
        const input = await parseImportFile(file);
        if (
          input.headers.length !== columns.length ||
          !columns.every((x) => input.headers.includes(x))
        )
          throw Error("Use the exact CSV headers shown in the template.");
        rows = input.rows.map((r) => columns.map((c) => r[c]));
      } else throw Error("Choose a .csv or .md file.");
      stage({ groups: profiles(rows), rows, source: file.name });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Cannot read this file.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <div className="wi">
      <div className="wi-head">
        <div className="wi-tabs">
          {[
            "Role benchmark",
            "Strategic fit",
            "Task intelligence",
            "Scenario planning",
            "Workforce options",
            "Transformation portfolio",
            "Intake",
          ].map((x) => (
            <button key={x} aria-pressed={x === tab} onClick={() => setTab(x)}>
              {x}
            </button>
          ))}
        </div>
        <span className="wi-source">
          {tab === "Transformation portfolio"
            ? "Local · synthetic baseline"
            : data.groups === initial
              ? "Synthetic demo"
              : "Local file · " + data.source}
        </span>
      </div>
      {tab === "Transformation portfolio" && (
        <Transformation
          p={portfolio}
          set={store}
          groups={initial}
          go={setTab}
          download={download}
        />
      )}
      <div hidden={tab !== "Intake"} className="wi-box">
        <h2>Bring in aggregate role profiles</h2>
        <p>
          One row per skill. Repeat the same FTE total for each role, area,
          location and age cohort combination. Use distinct groups and omit
          employee identifiers. Blank current levels remain unknown.
        </p>
        <div className="actions">
          <button
            className="secondary"
            onClick={() =>
              download(
                "sample.csv",
                reportFile(columns, demo.slice(60, 120), false, ""),
              )
            }
          >
            CSV template
          </button>
          <button
            className="secondary"
            onClick={() => download("sample.md", markdown(demo.slice(60, 120)))}
          >
            Markdown template
          </button>
        </div>
        <label>
          Choose a CSV or Markdown table
          <input
            type="file"
            accept=".csv,.md"
            disabled={loading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void intake(f);
              e.target.value = "";
            }}
          />
        </label>
        <p>
          Use the template columns. Levels 1–4 · weights 1–3 · up to 2,000 rows.
          Files stay in this tab. Reloading or signing out clears them.
        </p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {staged && (
          <div className="callout">
            <strong>
              {staged.source} · {staged.groups.length} groups ·{" "}
              {staged.rows.length} rows
            </strong>
            <p>{staged.groups.slice(0, 3).map(label).join(" / ")}</p>
            <button className="primary" onClick={() => switchDataset(staged)}>
              Use this dataset
            </button>{" "}
            <button className="secondary" onClick={() => stage(null)}>
              Cancel
            </button>
          </div>
        )}
        <hr />
        <div className="actions">
          <button
            className="secondary"
            onClick={() => download("workforce-intake.md", markdown(data.rows))}
          >
            Export active intake as Markdown
          </button>
          {data.groups !== initial && (
            <button
              className="text-button"
              onClick={() =>
                switchDataset({
                  groups: initial,
                  source: "Synthetic demo",
                  rows: demo,
                })
              }
            >
              Clear import and restore demo
            </button>
          )}
        </div>
      </div>
      <div
        hidden={
          ![
            "Task intelligence",
            "Scenario planning",
            "Workforce options",
          ].includes(tab)
        }
      >
        {data.groups === initial ? (
          <PortfolioContext.Provider
            value={(entry, horizon) => {
              if (portfolio.entries.length >= 100) {
                window.alert("Export or remove entries first. Limit 100.");
                return;
              }
              if (portfolio.entries.length && horizon !== portfolio.horizon) {
                window.alert(
                  "Select the same outlook as your portfolio (" +
                    portfolio.horizon +
                    " months).",
                );
                return;
              }
              const duplicate = portfolio.entries.some(
                (e) => e.active && slot(e) === slot(entry),
              );
              if (
                !window.confirm(
                  (duplicate
                    ? "Save as an inactive alternative for this task? "
                    : "Add to the local portfolio? ") +
                    "This closes the current interview. Export the profile first if needed.",
                )
              )
                return;
              store({
                ...portfolio,
                limits:
                  horizon === portfolio.horizon ? portfolio.limits : undefined,
                deadline: Math.min(horizon, portfolio.deadline),
                horizon,
                entries: [
                  ...portfolio.entries,
                  { ...entry, active: !duplicate },
                ],
              });
              setTab("Transformation portfolio");
              window.scrollTo(0, 0);
            }}
          >
            <Planning
              voiceToken={
                [
                  "Task intelligence",
                  "Scenario planning",
                  "Workforce options",
                ].includes(tab)
                  ? voiceToken
                  : undefined
              }
              options={tab === "Workforce options"}
              scope={scope}
              setScope={setScope}
              groups={initial}
              tasks={tab === "Task intelligence"}
              go={setTab}
              download={download}
            />
          </PortfolioContext.Provider>
        ) : (
          <div className="wi-box">
            <h2>Planning requires task data</h2>
            <p>
              This file contains role profiles only. Synthetic planning
              assumptions are kept separate. Clear the import under Intake to
              use the demo.
            </p>
            <button className="secondary" onClick={() => setTab("Intake")}>
              Open intake
            </button>
          </div>
        )}
      </div>
      <div hidden={!["Role benchmark", "Strategic fit"].includes(tab)}>
        <Analysis
          plan={(g) => {
            setScope({ role: g.role, site: g.location });
            setTab("Task intelligence");
            window.scrollTo(0, 0);
          }}
          key={generation}
          groups={data.groups}
          source={data.source}
          strategic={tab === "Strategic fit"}
        />
      </div>
    </div>
  );
}
function Analysis({
  plan,
  groups,
  source,
  strategic,
}: {
  groups: Group[];
  source: string;
  plan: (g: Group) => void;
  strategic: boolean;
}) {
  const start = groups.find((g) => g.role === "Product Owner") || groups[0];
  const [ref, setRef] = useState(start.id),
    [area, A] = useState(""),
    [location, L] = useState(""),
    [cohort, C] = useState(""),
    [family, F] = useState("");
  const [role, R] = useState(start.role),
    [lift, setLift] = useState(0),
    [months, M] = useState(24);
  const [goal, G] = useState(
    groups === initial
      ? "Strengthen product delivery"
      : "Define the strategic objective",
  );
  const [edits, set] = useState<Record<string, Partial<Skill>>>({});
  const [page, P] = useState(0);
  const target = groups.find((g) => g.id === ref)!;
  const criteria = target.skills
    .filter((s) => !family || s.capability === family)
    .map((s) => ({ ...s, ...edits["key:" + s.skill] }));
  const matches = groups.filter(
    (g) =>
      (!role || g.role === role) &&
      (!area || g.area === area) &&
      (!location || g.location === location) &&
      (!cohort || g.cohort === cohort),
  );
  const results: Result[] = matches.map((g) =>
    compare(g, criteria, strategic ? lift : 0),
  );
  if (strategic)
    results.sort(
      (a, b) =>
        Number(b.coverage === 100) - Number(a.coverage === 100) ||
        (b.scenario ?? -1) - (a.scenario ?? -1) ||
        b.coverage - a.coverage,
    );
  const visible = results.slice(page * 6, page * 6 + 6);
  const fte = matches.reduce((n, g) => n + g.fte, 0);
  const gaps = criteria
    .map((s, i) => ({
      ...s,
      count: results.filter((r) => {
        const v = r.cells[i].future;
        return v !== null && v < s.target;
      }).length,
      missing: results.filter((r) => r.cells[i].current === null).length,
    }))
    .sort((a, b) => b.count * b.weight - a.count * a.weight);
  const change = (fn: (v: string) => void) => (value: string) => {
    P(0);
    fn(value);
  };
  function exportView(html: boolean) {
    const title = strategic ? "Strategic fit" : "Role benchmark";
    const date = new Date().toISOString();
    const headers = [
      "View",
      "Source",
      "UTC",
      "Objective",
      "Horizon months",
      "Lift",
      "Reference",
      ...columns,
      "Scenario level",
      "Current fit %",
      "Scenario fit %",
      "Coverage %",
    ];
    const rows = results.flatMap(
      ({ profile: p, cells, now, scenario, coverage }) =>
        cells.map((s) => [
          title,
          source,
          date,
          strategic ? goal : "",
          strategic ? months : "",
          strategic ? lift : 0,
          label(target),
          p.role,
          p.area,
          p.location,
          p.cohort,
          p.fte,
          s.capability,
          s.skill,
          s.current,
          s.target,
          s.weight,
          s.future,
          now,
          scenario,
          coverage,
        ]),
    );
    download(
      "workforce-" +
        (strategic ? "fit" : "benchmark") +
        (html ? ".html" : ".csv"),
      reportFile(headers, rows, html, title + " · " + source),
    );
  }
  return (
    <>
      <div className="wi-box">
        <div className="wi-filters">
          <label>
            Target profile
            <select
              value={ref}
              onChange={(e) => {
                const g = groups.find((v) => v.id === e.target.value)!;
                setRef(g.id);
                R(g.role);
                A("");
                C("");
                L("");
                F("");
                P(0);
                set({});
              }}
            >
              {groups.map((g) => (
                <option value={g.id} key={g.id}>
                  {label(g)}
                </option>
              ))}
            </select>
          </label>
          <Select
            title="Compare role"
            options={unique(groups.map((g) => g.role))}
            value={role}
            change={change(R)}
          />
          <Select
            title="Business area"
            options={unique(groups.map((g) => g.area))}
            value={area}
            change={change(A)}
          />
          <Select
            title="Location"
            options={unique(groups.map((g) => g.location))}
            value={location}
            change={change(L)}
          />
          <Select
            title="Age cohort"
            options={unique(groups.map((g) => g.cohort))}
            value={cohort}
            change={change(C)}
          />
          <Select
            title="Capability"
            options={unique(target.skills.map((g) => g.capability))}
            value={family}
            change={change(F)}
          />
        </div>
        {strategic && groups === initial && (
          <div className="actions" style={{ marginTop: 12 }}>
            Objective presets{" "}
            {Object.entries({
              AI: "Scale responsible AI",
              Product: "Improve product discovery",
              Data: "Strengthen data quality",
              Delivery: "Accelerate delivery",
            }).map(([cap, name]) => (
              <button
                className="secondary"
                key={cap}
                onClick={() => {
                  G(name);
                  F(cap);
                  P(0);
                }}
              >
                {name}
              </button>
            ))}
          </div>
        )}
        {strategic && (
          <div className="wi-plan">
            <label>
              Strategic objective
              <input value={goal} onChange={(e) => G(e.target.value)} />
            </label>
            <label>
              Horizon
              <select value={months} onChange={(e) => M(+e.target.value)}>
                {[12, 24, 60].map((n) => (
                  <option value={n} key={n}>
                    {n} months
                  </option>
                ))}
              </select>
            </label>
            <label>
              Assumed gain by horizon
              <select value={lift} onChange={(e) => setLift(+e.target.value)}>
                {[0, 1, 2].map((n) => (
                  <option value={n} key={n}>
                    +{n} levels, capped at target
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>
      <div className="wi-stats">
        <div>
          Role groups<strong>{results.length}</strong>
        </div>
        <div>
          FTE in scope<strong>{+fte.toFixed(2)}</strong>
        </div>
        <div>
          Missing ratings
          <strong>{gaps.reduce((n, s) => n + s.missing, 0)}</strong>
        </div>
        <div>
          Top weighted gap
          <strong>{gaps[0]?.count ? gaps[0].skill : "No known gap"}</strong>
          {!!gaps[0]?.count && (
            <small>{gaps[0].count} groups below target</small>
          )}
        </div>
      </div>
      <div className="wi-box">
        <div className="wi-head">
          <h2>
            {strategic
              ? "Strategic fit · " + months + " months"
              : "Current levels vs target"}
          </h2>
          <div className="actions">
            <button
              className="secondary"
              disabled={!results.length}
              onClick={() => exportView(true)}
            >
              HTML report
            </button>
            <button
              className="secondary"
              disabled={!results.length}
              onClick={() => exportView(false)}
            >
              CSV
            </button>
          </div>
        </div>
        <details>
          <summary>Scoring and assumptions</summary>
          <p>
            Fit = weight of known skills meeting the target divided by all known
            skill weight. Coverage = known weight / total weight. Compare
            coverage alongside fit. Unknown is never zero. Each profile is a
            group, not an individual. FTE is counted once per group. Priority is
            gap count × weight.
          </p>
          <p>
            Choose an objective and its relevant capability, then adjust targets
            and weights below. These apply across both tabs until you change the
            reference or reset. The horizon labels a what-if assumption. No
            automatic gain is inferred from time. Levels 1 guided · 2
            independent · 3 advanced · 4 expert.
          </p>
        </details>
        {results.length === 0 ? (
          <button
            className="secondary"
            onClick={() => {
              A("");
              L("");
              C("");
              R(target.role);
              P(0);
            }}
          >
            No matching groups · reset filters
          </button>
        ) : (
          <>
            {results.length > 6 && (
              <div className="actions">
                <button
                  className="secondary"
                  disabled={!page}
                  onClick={() => P(page - 1)}
                >
                  Previous
                </button>
                {page * 6 + 1}–{page * 6 + visible.length} of {results.length}
                <button
                  className="secondary"
                  disabled={(page + 1) * 6 >= results.length}
                  onClick={() => P(page + 1)}
                >
                  Next
                </button>
              </div>
            )}
            {strategic && (
              <div className="wi-bars">
                {visible.map((r) => (
                  <div key={r.profile.id}>
                    <span>{label(r.profile)}</span>
                    <div className="wi-track">
                      <i style={{ width: pct(r.scenario ?? 0) }} />
                      <b style={{ width: pct(r.now ?? 0) }} />
                    </div>
                    <strong>
                      {pct(r.now)} → {pct(r.scenario)}
                    </strong>
                    <small>{pct(r.coverage)} known</small>
                  </div>
                ))}
              </div>
            )}
            <p>
              {strategic
                ? "Complete profiles first, then highest scenario fit. Dark bar = current fit · orange = gain. Edit target and weight to reflect the objective."
                : "Numbers show current proficiency. Select All under Compare role for alternatives."}{" "}
              <button className="text-button" onClick={() => set({})}>
                Reset targets and weights
              </button>
            </p>
            <div className="wi-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Skill / capability</th>
                    <th>Target</th>
                    <th>Weight</th>
                    {visible.map((r) => (
                      <th key={r.profile.id}>
                        {r.profile.role}
                        <br />
                        {r.profile.location} · {r.profile.cohort}
                        <small>
                          {r.profile.area} · {r.profile.fte} FTE
                        </small>
                        <strong>{pct(r.scenario)} fit</strong>
                        <small>{pct(r.coverage)} known</small>
                        {groups === initial && (
                          <button
                            className="text-button"
                            onClick={() => plan(r.profile)}
                          >
                            Plan tasks →
                          </button>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {criteria.map((s, i) => (
                    <tr key={s.skill}>
                      <th>
                        {s.skill}
                        <small>{s.capability}</small>
                      </th>
                      {(["target", "weight"] as const).map((k) => (
                        <td key={k}>
                          <select
                            aria-label={s.skill + " " + k}
                            value={s[k]}
                            onChange={(e) =>
                              set({
                                ...edits,
                                ["key:" + s.skill]: {
                                  ...edits[s.skill],
                                  [k]: +e.target.value,
                                },
                              })
                            }
                          >
                            {(k === "weight" ? [1, 2, 3] : [1, 2, 3, 4]).map(
                              (n) => (
                                <option key={n}>{n}</option>
                              ),
                            )}
                          </select>
                        </td>
                      ))}
                      {visible.map((r) => {
                        const v = r.cells[i].future;
                        return (
                          <td
                            key={r.profile.id}
                            data-fit={
                              v === null
                                ? "unknown"
                                : v >= s.target
                                  ? "met"
                                  : v === s.target - 1
                                    ? "near"
                                    : "gap"
                            }
                          >
                            {v === null ? "—" : v}
                            {v !== null && v < s.target
                              ? " (−" + (s.target - v) + ")"
                              : ""}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="wi-legend">
              <span data-fit="met">Target met</span>
              <span data-fit="near">One level short</span>
              <span data-fit="gap">Two or more short</span>
              <span data-fit="unknown">— Unknown</span>
            </div>
          </>
        )}
      </div>
    </>
  );
}
