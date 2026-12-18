"use client";
import { useState } from "react";
import {
  assess,
  businessCase,
  defaultLimits,
  feasible,
  optimize,
  type Teams,
  type Limits,
} from "@/lib/roadmap";
import type { Portfolio } from "@/lib/transformation";
import { levers, names, priorities } from "@/lib/workforce-options";
import { reportFile } from "@/lib/workforce.mjs";
const eur = (n: number) => Math.round(n).toLocaleString("en-GB") + " €";
const num = (n: number) => Number(n.toFixed(2));
function Input({
  label,
  value,
  set,
}: {
  label: string;
  value: number;
  set: (n: number) => void;
}) {
  const [draft, type] = useState<string | null>(null);
  return (
    <input
      type="number"
      aria-label={label}
      min={0}
      max={1e9}
      step={1}
      value={draft ?? value}
      onChange={(e) => type(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      onBlur={(e) => {
        if (e.target.value && e.target.validity.valid) set(+e.target.value);
        type(null);
      }}
    />
  );
}
function Meter({ value, limit }: { value: number; limit: number }) {
  return (
    <div className="rm-meter">
      <span
        style={{ width: (limit ? Math.min(value / limit, 1) * 100 : 0) + "%" }}
      />
    </div>
  );
}
export default function Roadmap({
  p,
  teams,
  change,
  download,
}: {
  p: Portfolio;
  teams: Teams;
  change: (l: Limits) => void;
  download: (name: string, body: string) => void;
}) {
  const l = p.limits ?? defaultLimits(p.horizon);
  const result = optimize(teams, p, l);
  const current = assess(
    teams,
    p,
    l,
    teams.flatMap((t) =>
      t.chosen.mix.map((action) => ({ team: t.key, action, q: 0 })),
    ),
  );
  const bc = businessCase(result.plans, p),
    old = businessCase(current.plans, p);
  const launches = result.plans
    .flatMap((x) => x.starts)
    .sort((a, b) => a.q - b.q);
  const excess = current.days.flatMap((d, i) => [
    ...(d > l.days[i]
      ? ["Q" + (i + 1) + " exceeds capacity by " + (d - l.days[i]) + " days"]
      : []),
    ...(current.quarterly[i] > l.caps[i]
      ? [
          "Q" +
            (i + 1) +
            " exceeds budget by " +
            eur(current.quarterly[i] - l.caps[i]),
        ]
      : []),
  ]);
  if (current.spend > l.budget)
    excess.unshift("Total budget exceeded by " + eur(current.spend - l.budget));
  const qs = bc.quarters;
  const max = Math.max(1, ...qs.map((q) => Math.abs(q.cumulative)));
  const labels = qs.map((_, i) => "Q" + (i + 1));
  const qFields = (key: "caps" | "days", i: number, value: number) =>
    change({ ...l, [key]: l[key].map((x, j) => (i === j ? value : x)) });
  function exportFile(html: boolean) {
    const rows: (string | number)[][] = [
      [
        "Decision",
        "Objective",
        l.objective === "net" ? "Maximize net benefit" : "Prioritize coverage",
      ],
      ["Decision", "Priority", priorities[p.priority]],
      ["Decision", "Deadline month", p.deadline],
      ["Limits", "Measure budget EUR", l.budget],
      ["Baseline", "Cover without measures EUR", bc.baseline],
      ["Portfolio mix", "All-in EUR", old.total],
      ["Portfolio mix", "Fits limits", feasible(current, l) ? "Yes" : "No"],
      ["Roadmap", "Measures EUR", bc.spend],
      ["Roadmap", "External cover EUR", bc.cover],
      ["Roadmap", "All-in EUR", bc.total],
      ["Roadmap", "Net benefit EUR", bc.net],
      ["Roadmap", "ROI %", bc.roi === null ? "n/a" : num(bc.roi)],
      ["Roadmap", "Sustained payback", bc.payback ? "Q" + bc.payback : "None"],
      ["Roadmap", "Fit %", result.fit],
      ["Roadmap", "Deadline gap FTE", num(bc.due)],
    ];
    names.forEach((a) =>
      rows.push(
        [a, "Implementation days", l.effort[a]],
        [a, "Lead months", levers[a].lead],
      ),
    );
    qs.forEach((v, i) => {
      const label = labels[i];
      rows.push(
        [label, "Budget EUR", l.caps[i]],
        [label, "Capacity days", l.days[i]],
        [label, "Days used", result.days[i]],
        [label, "Setup EUR", v.setup],
        [label, "Operating EUR", v.operating],
        [label, "Spend EUR", v.spend],
        [label, "External cover EUR", v.cover],
        [label, "Baseline EUR", v.baseline],
        [label, "Net EUR", v.net],
        [label, "Cumulative EUR", v.cumulative],
        [label, "Closing gap FTE", num(v.gap)],
      );
    });
    launches.forEach((x) =>
      rows.push([
        labels[x.q],
        x.team,
        x.action + " · earliest M" + (3 * x.q + levers[x.action].lead + 1),
      ]),
    );
    const file = reportFile(
      ["Period", "Metric or team", "Value"],
      rows,
      html,
      "Quarterly transformation roadmap",
    );
    const intro =
      "<p>Illustrative plan. Effort and setup fall in the launch quarter. Net benefit equals avoided external cover less measure costs. The bounded search does not certify a global optimum.</p>" +
      qs
        .map(
          (v, i) =>
            "<p><b>" +
            labels[i] +
            "</b> · " +
            eur(v.spend) +
            " invested · " +
            eur(v.cumulative) +
            " cumulative benefit</p><div style='height:9px;background:" +
            (v.cumulative < 0 ? "#a34328" : "#356554") +
            ";width:" +
            (100 * Math.abs(v.cumulative)) / max +
            "%'></div>",
        )
        .join("");
    download(
      "investment-roadmap." + (html ? "html" : "csv"),
      html ? file.replace(/<p>Weighted share[^<]*<\/p>/, intro) : file,
    );
  }
  return (
    <div className="rm">
      <div className="wi-head">
        <h2>Quarterly roadmap</h2>
        <div className="actions">
          <button className="secondary" onClick={() => exportFile(true)}>
            Roadmap HTML
          </button>
          <button className="secondary" onClick={() => exportFile(false)}>
            Roadmap CSV
          </button>
        </div>
      </div>
      <p>
        Illustrative limits · {teams.length} teams · {priorities[p.priority]} ·
        coverage due M{p.deadline}. Edits recalculate on Enter or leaving a
        field.
      </p>
      <div className="rm-budget">
        <label>
          Objective
          <select
            value={l.objective ?? "coverage"}
            onChange={(e) =>
              change({
                ...l,
                objective: e.target.value === "net" ? "net" : "coverage",
              })
            }
          >
            <option value="coverage">Coverage first</option>
            <option value="net">Net benefit first</option>
          </select>
        </label>
        <label>
          Total budget €
          <Input
            label="Total budget EUR"
            value={l.budget}
            set={(budget) => change({ ...l, budget })}
          />
        </label>
        <div>
          <b>{eur(result.spend)} committed</b> · {eur(l.budget - result.spend)}{" "}
          available
          <Meter value={result.spend} limit={l.budget} />
        </div>
        <button
          className="text-button"
          onClick={() => change(defaultLimits(p.horizon))}
        >
          Reset limits
        </button>
      </div>
      <details>
        <summary>Implementation effort · person-days per launch</summary>
        <div className="rm-effort">
          {names.map((a) => (
            <label key={a}>
              {a}
              <Input
                label={a + " days"}
                value={l.effort[a]}
                set={(n) => change({ ...l, effort: { ...l.effort, [a]: n } })}
              />
            </label>
          ))}
        </div>
      </details>
      <div className="tp-kpis">
        <div>
          <small>Net benefit</small>
          <strong>{eur(bc.net)}</strong>
          <small>vs no measures</small>
        </div>
        <div>
          <small>ROI</small>
          <strong>{bc.roi === null ? "—" : num(bc.roi) + "%"}</strong>
          <small>After cover costs</small>
        </div>
        <div>
          <small>Sustained payback</small>
          <strong>{bc.payback ? "Q" + bc.payback : "—"}</strong>
          <small>Through Q{qs.length}</small>
        </div>
        <div>
          <small>Gap · M{p.deadline}</small>
          <strong>{num(bc.due)} FTE</strong>
          <small>{num(bc.end)} FTE at horizon</small>
        </div>
        <div>
          <small>Strategic fit</small>
          <strong>{result.fit}%</strong>
          <small>{launches.length} launches</small>
        </div>
      </div>
      <h3>Launch plan & constraints</h3>
      <p>
        Enter quarterly limits below. Each action starts once per team. M
        indicates the earliest benefit month, subject to task readiness.
      </p>
      {!launches.length && (
        <p className="callout">
          No launches selected. Check available days, recurring costs and task
          readiness.
        </p>
      )}
      <div className="rm-scroll">
        <table>
          <thead>
            <tr>
              <th>Launch quarter</th>
              {labels.map((q, i) => (
                <th key={q}>
                  {q}
                  {Math.floor((p.deadline - 1) / 3) === i ? " · Due" : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(["caps", "days"] as const).map((k) => (
              <tr key={k}>
                <th>{k === "caps" ? "Budget €" : "Capacity days"}</th>
                {qs.map((q, i) => (
                  <td key={i}>
                    <Input
                      label={
                        labels[i] +
                        (k === "caps" ? " budget EUR" : " capacity days")
                      }
                      value={l[k][i]}
                      set={(n) => qFields(k, i, n)}
                    />
                    <Meter
                      value={k === "caps" ? q.spend : result.days[i]}
                      limit={l[k][i]}
                    />
                    <small>
                      {k === "caps" ? eur(q.spend) : result.days[i] + " days"}{" "}
                      used
                    </small>
                  </td>
                ))}
              </tr>
            ))}
            {teams.map((t) => (
              <tr key={t.key}>
                <th>{t.key}</th>
                {qs.map((_, i) => {
                  const list = launches.filter(
                    (a) => a.team === t.key && a.q === i,
                  );
                  return (
                    <td key={i}>
                      {list.length
                        ? list.map((a) => (
                            <span className="rm-chip" key={a.action}>
                              {a.action} · M{3 * i + levers[a.action].lead + 1}
                            </span>
                          ))
                        : "—"}
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr>
              <th>Closing gap</th>
              {qs.map((v, i) => (
                <td key={i}>{num(v.gap)} FTE</td>
              ))}
            </tr>
            <tr>
              <th>External cover</th>
              {qs.map((v, i) => (
                <td key={i}>{eur(v.cover)}</td>
              ))}
            </tr>
            <tr>
              <th>Net benefit</th>
              {qs.map((v, i) => (
                <td key={i}>{eur(v.net)}</td>
              ))}
            </tr>
            <tr>
              <th>Cumulative</th>
              {qs.map((v, i) => (
                <td key={i}>
                  <b>{eur(v.cumulative)}</b>
                  <div className="rm-meter">
                    <span
                      style={{
                        background: v.cumulative < 0 ? "#a34328" : "#356554",
                        width: (100 * Math.abs(v.cumulative)) / max + "%",
                      }}
                    />
                  </div>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <h3>Business case · {p.horizon} months</h3>
      <div className="rm-scroll">
        <table>
          <thead>
            <tr>
              {[
                "Plan",
                "Measures",
                "External cover",
                "Total",
                "Net benefit",
                "Due gap",
              ].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>No measures</th>
              <td>€0</td>
              <td>{eur(bc.baseline)}</td>
              <td>{eur(bc.baseline)}</td>
              <td>€0</td>
              <td>{num(teams.reduce((s, t) => s + t.reference.due, 0))} FTE</td>
            </tr>
            {[old, bc].map((v, i) => (
              <tr key={i}>
                <th>
                  {i ? "Optimized roadmap" : "Portfolio mix · Q1"}
                  <small>
                    {i || feasible(current, l)
                      ? "Within limits"
                      : "Exceeds limits"}
                  </small>
                </th>
                <td>{eur(v.spend)}</td>
                <td>{eur(v.cover)}</td>
                <td>{eur(v.total)}</td>
                <td>{eur(v.net)}</td>
                <td>{num(v.due)} FTE</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!!excess.length && (
        <p className="callout">Portfolio mix · {excess.join(" · ")}</p>
      )}
      <details>
        <summary>Calculation & assumptions</summary>
        <p>
          The search considers all five actions and also evaluates the current
          mix if feasible. It keeps a limited set of competing schedules.
          Coverage first prioritizes smaller gaps at the deadline and horizon,
          then higher contribution-weighted fit, then lower cost. Net benefit
          first minimizes total cost. A global optimum is not guaranteed.
        </p>
        <p>
          Setup and all implementation days fall in the launch quarter. Running
          costs start after lead time. Monthly savings respect readiness and
          human review. External cover at €85 per uncovered hour is outside the
          budget. Net benefit is baseline cover less measures and residual
          cover. ROI divides net benefit by measure spend. Payback is the first
          positive quarter-end with no later deficit. Amounts are undiscounted.
          Changing the horizon resets limits.
        </p>
      </details>
    </div>
  );
}
