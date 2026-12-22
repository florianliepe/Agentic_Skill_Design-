"use client";
import InterviewForm from "./planning-intake";
import Options from "./workforce-options";
import { useState } from "react";
import { scenarios, defaults, type Settings } from "@/lib/workforce-planner";
import { tasksFor, type WorkGroup, type WorkItem } from "@/lib/workforce-tasks";
import { reportFile } from "@/lib/workforce.mjs";

const n = (x: number) =>
  x.toLocaleString("en-GB", { maximumFractionDigits: 1 });
const eur = (x: number) =>
  (x < 0 ? "−" : "") + "€" + n(Math.round(Math.abs(x)));
const fmt = (x: number) => Math.round(x * 100) / 100;
type Props = {
  portfolio?: import("@/lib/transformation").Portfolio;
  transfer?: (group: WorkGroup, items: WorkItem[], settings: Settings) => void;
  voiceToken?: string;
  options: boolean;
  scope: { role: string; site: string; id?: string };
  setScope: (v: { role: string; site: string; id?: string }) => void;
  groups: WorkGroup[];
  tasks: boolean;
  go: (tab: string) => void;
  download: (name: string, body: string) => void;
};
const controls: [keyof Settings, string, number, number][] = [
  ["growth", "Demand change %", -50, 150],
  ["adoption", "AI adoption %", 0, 100],
  ["hours", "Productive h / FTE", 40, 200],
  ["spare", "Free at other sites %", 0, 50],
  ["rate", "External cover €/h", 0, 500],
  ["transferRate", "Transfer €/h", 0, 500],
  ["aiCost", "AI cost €/month", 0, 100000],
];
function NumberBox({
  value,
  label,
  min,
  max,
  set,
}: {
  value: number;
  label: string;
  min: number;
  max: number;
  set: (v: number) => void;
}) {
  const [raw, show] = useState<string | null>(null);
  return (
    <input
      type="number"
      aria-label={label}
      value={raw ?? value}
      min={min}
      max={max}
      onChange={(e) => {
        const text = e.target.value;
        show(text);
        if (text !== "" && e.target.validity.valid) set(+text);
      }}
      onBlur={() => show(null)}
    />
  );
}
export default function Planning({
  voiceToken,
  options,
  scope,
  setScope,
  transfer,
  portfolio,
  groups,
  tasks,
  go,
  download,
}: Props) {
  const { role, site } = scope;
  const [byGroup, setByGroup] = useState<Record<string, Settings>>({});
  const [common, setCommon] = useState(defaults),
    [changes, T] = useState<Record<string, WorkItem[]>>({});
  const [picked, pick] = useState(1),
    [indexSelected, select] = useState(0);
  const [rosters, setRosters] = useState<Record<string, number>>({});
  const original = groups.find(
    (g) =>
      g.role === role &&
      g.location === site &&
      (!scope.id || scope.id === g.id),
  )!;
  const key = original.tasks
    ? [role, site, original.area, original.cohort].join(" · ")
    : role + "/" + site;
  const rows =
    portfolio?.entries.filter((e) => e.active && e.groupId === original.id) ??
    [];
  const first = rows[0];
  const settings = portfolio
    ? (byGroup[key] ?? {
        ...defaults,
        horizon: portfolio.horizon,
        ...(first
          ? {
              growth: first.growth,
              hours: first.hours,
              adoption: first.adoption,
            }
          : {}),
      })
    : common;
  function S(next: Settings) {
    if (portfolio) setByGroup({ ...byGroup, [key]: next });
    else setCommon(next);
  }
  const group = {
    ...original,
    fte: rosters[key] ?? first?.fte ?? original.fte,
  };
  const items =
    changes[key] ||
    tasksFor(original).map((t, index) => {
      const e = rows.find((x) => x.task === index);
      return e
        ? {
            ...t,
            volume: e.volume,
            minutes: e.minutes,
            potential: e.potential,
            review: e.review,
            level: e.level,
            skill: e.skill ?? t.skill,
            transferable: e.transferable ?? t.transferable,
          }
        : t;
    });
  const selected = Math.min(indexSelected, items.length - 1);
  const list = scenarios(group, groups, items, settings);
  const plan = list[picked],
    redesign = list[2],
    growth = list[1],
    shared = list[3];
  const item = items[selected];
  function patch(edit: Partial<WorkItem>) {
    T({
      ...changes,
      [key]: items.map((t, i) => (i === selected ? { ...t, ...edit } : t)),
    });
  }
  function applyInterview(
    v: import("./planning-intake").Interview,
    edit: Partial<WorkItem> = {},
  ) {
    setRosters({ ...rosters, [key]: v.fte });
    patch({ volume: v.volume, minutes: v.minutes, ...edit });
    S({ ...settings, hours: v.hours, growth: v.growth, adoption: v.adoption });
  }
  const max = Math.max(1, ...list.map((x) => x.need));
  const settingsText = controls
    .map(([k, label]) => label + " " + settings[k])
    .join(" · ");
  function exportPlan(html: boolean) {
    const date = new Date().toISOString();
    const headers = [
      "Scenario",
      "Demand h",
      "Local h",
      "Transfer h",
      "Gap h",
      "Gap FTE",
      "Gross saved h",
      "Review h",
      "Skill gap h",
      "Cost EUR",
    ];
    const sums = list.map((x) => [
      x.name,
      ...[
        x.need,
        x.local,
        x.moved,
        x.gap,
        x.fte,
        x.gross,
        x.review,
        x.skillGap,
        x.cost,
      ].map(fmt),
    ]);
    const details = [
      "Task",
      "Skill",
      "Min level",
      "Local level",
      "Monthly units",
      "Minutes",
      "AI reduction %",
      "Review min",
      "Control",
      "Shareable",
      "Work h",
      "Task local h",
      "Task transfer h",
      "Task gap h",
      "Source sites",
    ];
    const rows = list.flatMap((x, i) =>
      x.rows.map((r) => [
        ...sums[i],
        r.t.name,
        r.t.skill,
        r.t.level,
        r.current,
        fmt(r.volume),
        r.t.minutes,
        r.t.potential,
        r.t.review,
        r.t.control,
        r.t.transferable ? "Yes" : "No",
        fmt(r.need),
        fmt(r.local),
        fmt(r.moved),
        fmt(r.gap),
        r.transfers.map((t) => t.from + " " + fmt(t.hours) + " h").join(", "),
      ]),
    );
    const title =
      (original.tasks ? "Imported · " : "Synthetic demo · ") +
      key +
      " · " +
      group.fte +
      " FTE · " +
      settings.horizon +
      " month outlook · " +
      date;
    if (!html) {
      download(
        "workforce-scenarios.csv",
        reportFile(
          [...headers, ...details, "Scope", "Assumptions"],
          rows.map((row) => [...row, title, settingsText]),
          false,
          "",
        ),
      );
      return;
    }
    const body = reportFile(headers, sums, true, "Workforce scenarios").replace(
      /<p>Weighted share.*?<\/p>/,
      "<p>" +
        title.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
        "</p><p>" +
        settingsText +
        "</p><p>Monthly run rates. Cost = external gap cover + internal transfers + AI. Existing payroll excluded. Unknown ratings cannot supply qualified hours.</p>",
    );
    const evidence = list
      .map(
        (x, i) =>
          "<h2>" +
          x.name +
          "</h2>" +
          reportFile(
            details,
            rows
              .slice(i * items.length, (i + 1) * items.length)
              .map((row) => row.slice(headers.length)),
            true,
            "",
          )
            .split("<table>")[1]
            .replace(/^/, "<table>")
            .replace("</html>", ""),
      )
      .join("");
    download(
      "workforce-scenarios.html",
      body.replace("</html>", evidence + "</html>"),
    );
  }
  return (
    <div className="wp">
      <div className="wi-box wp-scope">
        <label>
          Planning role
          <select
            value={role}
            onChange={(e) => {
              const g =
                groups.find(
                  (x) => x.role === e.target.value && x.location === site,
                ) ?? groups.find((x) => x.role === e.target.value)!;
              setScope({ role: g.role, site: g.location, id: g.id });
              select(0);
            }}
          >
            {Array.from(new Set(groups.map((g) => g.role))).map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label>
          Home location
          <select
            value={original.tasks ? original.id : site}
            onChange={(e) => {
              const g = groups.find(
                (x) =>
                  x.role === role &&
                  (x.tasks ? x.id : x.location) === e.target.value,
              )!;
              select(0);
              setScope({ role, site: g.location, id: g.id });
            }}
          >
            {groups
              .filter((g) => g.role === role)
              .map((g) => (
                <option
                  key={g.id ?? g.location}
                  value={g.tasks ? g.id : g.location}
                >
                  {g.tasks
                    ? [g.location, g.area, g.cohort].join(" · ")
                    : g.location}
                </option>
              ))}
          </select>
        </label>
        <label>
          Outlook
          <select
            value={settings.horizon}
            onChange={(e) => S({ ...settings, horizon: +e.target.value })}
          >
            {[12, 24, 60].map((h) => (
              <option value={h} key={h}>
                {h} months
              </option>
            ))}
          </select>
        </label>
        <div>
          <strong>
            {group.fte} FTE · {n(plan.capacity)} h/month
          </strong>
          <small>{group.area} · aggregate capacity</small>
        </div>
        {transfer && (
          <button
            className="primary"
            onClick={() => {
              if (
                confirm(
                  "Update active tasks for this group and the shared horizon? A changed horizon resets roadmap limits.",
                )
              )
                transfer(group, items, settings);
            }}
          >
            Update portfolio
          </button>
        )}
        {options ? (
          <button className="secondary" onClick={() => go("Scenario planning")}>
            View scenarios
          </button>
        ) : (
          <div className="actions">
            <button className="secondary" onClick={() => exportPlan(true)}>
              HTML report
            </button>
            <button className="secondary" onClick={() => exportPlan(false)}>
              CSV
            </button>
          </div>
        )}
        <InterviewForm
          profile={{
            role,
            site,
            area: group.area,
            horizon: settings.horizon,
            items,
            selected,
          }}
          voiceToken={voiceToken}
          key={key + selected + settings.horizon}
          scope={key + " · " + settings.horizon + " months"}
          task={item.name}
          baseline={{
            fte: group.fte,
            hours: settings.hours,
            growth: settings.growth,
            adoption: settings.adoption,
            volume: item.volume,
            minutes: item.minutes,
          }}
          download={download}
          apply={applyInterview}
          adopt={(v, edit) => {
            applyInterview(v, edit);
            pick(2);
          }}
        />
      </div>
      <div hidden={!options}>
        <Options
          group={group}
          groups={groups}
          settings={settings}
          items={items}
          base={picked}
          pick={pick}
          download={download}
        />
      </div>
      {!options && (
        <div className="wi-box">
          <div className="wi-head">
            <h2>{tasks ? "Task intelligence" : "Workforce scenarios"}</h2>
            {!tasks && (
              <button
                className="secondary"
                onClick={() => go("Workforce options")}
              >
                Compare measures →
              </button>
            )}
            <button
              className="primary"
              onClick={() =>
                go(tasks ? "Scenario planning" : "Task intelligence")
              }
            >
              {tasks ? "Compare scenarios →" : "Edit tasks"}
            </button>
          </div>
          {tasks ? (
            <>
              <p>
                Monthly workload at month {settings.horizon} · select a task to
                change its assumptions. The final decision stays local.
              </p>
              <div className="wp-tasks">
                <div>
                  <div className="wp-legend">
                    <span>After redesign</span>
                    <span>Review</span>
                    <span>Net hours released</span>
                  </div>
                  {redesign.rows.map((r, i) => {
                    const scale =
                      100 /
                      Math.max(
                        1,
                        ...redesign.rows.map((t) => Math.max(t.raw, t.need)),
                      );
                    return (
                      <button
                        key={i}
                        className="wp-task"
                        aria-pressed={selected === i}
                        onClick={() => select(i)}
                      >
                        <span>
                          <b>0{i + 1}</b> {r.t.name}
                        </span>
                        <strong>
                          {n(r.raw)} → {n(r.need)} h
                        </strong>
                        <div className="wp-bar">
                          <i
                            style={{ width: scale * (r.raw - r.gross) + "%" }}
                          />
                          <i style={{ width: scale * r.review + "%" }} />
                          <i
                            style={{
                              width: scale * Math.max(0, r.raw - r.need) + "%",
                            }}
                          />
                        </div>
                        <small>
                          {r.t.skill} · {r.current ?? "Unknown"} / {r.t.level}{" "}
                          required
                        </small>
                        <small>
                          {!r.qualified ? "Skill gap" : r.t.control}
                        </small>
                      </button>
                    );
                  })}
                </div>
                <div className="wp-editor" key={key + selected}>
                  <span className="small-label">
                    TASK 0{selected + 1} · {item.control}
                  </span>
                  <h3>{item.name}</h3>
                  <div className="wp-inputs">
                    {(
                      [
                        ["volume", "Units today / month", 0, 100000],
                        ["minutes", "Minutes / unit", 1, 1440],
                        ["potential", "AI time reduction %", 0, 100],
                        ["review", "Review min / AI unit", 0, 1440],
                      ] as const
                    ).map(([field, label, min, limit]) =>
                      (item.locked ?? selected === 4) &&
                      (field === "potential" || field === "review") ? null : (
                        <label key={field}>
                          {label}
                          <NumberBox
                            value={item[field]}
                            label={label}
                            min={min}
                            max={limit}
                            set={(v) => patch({ [field]: v })}
                          />
                        </label>
                      ),
                    )}
                    <label>
                      Required skill
                      <select
                        value={item.skill}
                        onChange={(e) => patch({ skill: e.target.value })}
                      >
                        {group.skills.map((s) => (
                          <option key={s.skill}>{s.skill}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Minimum level
                      <select
                        value={item.level}
                        onChange={(e) => patch({ level: +e.target.value })}
                      >
                        {[1, 2, 3, 4].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {!(item.locked ?? selected === 4) && (
                    <label>
                      Cross-staffing
                      <select
                        value={Number(item.transferable)}
                        onChange={(e) =>
                          patch({ transferable: !!+e.target.value })
                        }
                      >
                        <option value={1}>Eligible</option>
                        <option value={0}>Local only</option>
                      </select>
                    </label>
                  )}
                  <p>
                    {n(redesign.rows[selected].gross)} h gross reduction −{" "}
                    {n(redesign.rows[selected].review)} h review ={" "}
                    <strong>
                      {n(
                        redesign.rows[selected].raw -
                          redesign.rows[selected].need,
                      )}{" "}
                      h net
                    </strong>
                  </p>
                  <button
                    className="text-button"
                    onClick={() => patch(tasksFor(original)[selected])}
                  >
                    Reset this task
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <p>
                Monthly run rate at month {settings.horizon} versus today.
                Select a row to inspect the remaining work.
              </p>
              <div className="wp-legend">
                <span>Home team</span>
                <span>Other sites</span>
                <span>Uncovered demand</span>
              </div>
              <div className="wp-compare">
                <div className="wp-row wp-label">
                  <span>Scenario</span>
                  <span>Hours by source</span>
                  <span>Need</span>
                  <span>Gap</span>
                  <span>Gap FTE</span>
                  <span>Cost / mo</span>
                </div>
                {list.map((x, i) => (
                  <button
                    key={x.name}
                    className="wp-row"
                    aria-pressed={picked === i}
                    onClick={() => pick(i)}
                  >
                    <strong>{x.name}</strong>
                    <div className="wp-bar">
                      {[x.local, x.moved, x.gap].map((v, j) => (
                        <i key={j} style={{ width: (100 * v) / max + "%" }} />
                      ))}
                    </div>
                    <span>{n(x.need)} h</span>
                    <span>{n(x.gap)} h</span>
                    <b>{n(x.fte)}</b>
                    <span>{eur(x.cost)}</span>
                  </button>
                ))}
              </div>
              <div className="wp-outcome">
                <div>
                  AI net release
                  <strong>{n(growth.need - redesign.need)} h</strong>
                  <small>{n(redesign.review)} h review included</small>
                </div>
                <div>
                  Internal cover<strong>{n(shared.moved)} h</strong>
                  <small>
                    {shared.pools
                      .map(
                        (d) =>
                          d.p.location +
                          " " +
                          n(d.used) +
                          " / " +
                          n(d.free) +
                          " h",
                      )
                      .join(" · ")}
                  </small>
                </div>
                <div>
                  Remaining gap<strong>{n(shared.fte)} FTE</strong>
                  <small>
                    {n(shared.skillGap)} h require additional skills
                  </small>
                </div>
                <div>
                  Cost change vs growth
                  <strong>{eur(shared.cost - growth.cost)}</strong>
                  <small>AI + cross-staffing per month</small>
                </div>
              </div>
            </>
          )}
        </div>
      )}
      <div className="wi-box">
        <div className="wi-head">
          <h2>Scenario assumptions</h2>
          <button className="text-button" onClick={() => S(defaults)}>
            Reset assumptions
          </button>
        </div>
        <div className="wp-settings">
          {controls.map(([k, label, min, limit]) => (
            <label key={k}>
              {label}
              <NumberBox
                value={settings[k]}
                label={label}
                min={min}
                max={limit}
                set={(v) => S({ ...settings, [k]: v })}
              />
            </label>
          ))}
        </div>
        <details>
          <summary>How hours, transfers and costs are calculated</summary>
          <p>
            Monthly units × minutes ÷ 60. Demand change is cumulative by the
            selected horizon. AI reduction applies only to adopted units, plus
            their review time. Group ratings must meet the task minimum. Unknown
            ratings stay unassigned. Local work with fewer alternatives is
            covered first. Other sites of the same role lend only their assumed
            spare hours, once per site. This is a working allocation, not an
            optimisation.
          </p>
          <p>
            Monthly incremental cost assumes all remaining gaps are externally
            covered at the stated rate, plus transferred hours and the AI fee
            when adopted. Existing payroll is excluded. FTE gaps describe work
            capacity. All edits are temporary and stay in this tab.
          </p>
        </details>
      </div>
      {!tasks && !options && (
        <div className="wi-box">
          <h2>{plan.name} · task coverage</h2>
          <p>
            {n(plan.unused)} h unallocated locally · {n(plan.skillGap)} h
            uncovered due to skills. Ratings show current / minimum.
          </p>
          <div className="wp-compare">
            <table>
              <thead>
                <tr>
                  {[
                    "Task",
                    "Skill",
                    "Level",
                    "Home",
                    "Transferred from",
                    "Gap",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {plan.rows.map((r) => (
                  <tr key={r.t.name}>
                    <td>
                      <button
                        className="text-button"
                        onClick={() => {
                          select(items.indexOf(r.t));
                          go("Task intelligence");
                        }}
                      >
                        {r.t.name}
                      </button>
                    </td>
                    <td>{r.t.skill}</td>
                    <td
                      data-fit={
                        r.qualified
                          ? "met"
                          : r.current === null
                            ? "unknown"
                            : "near"
                      }
                    >
                      {r.current ?? "—"} / {r.t.level}
                    </td>
                    <td>{n(r.local)} h</td>
                    <td>
                      {r.transfers
                        .map((t) => t.from + " " + n(t.hours) + " h")
                        .join(", ") || "—"}
                    </td>
                    <td data-fit={r.gap > 0 ? "gap" : "met"}>{n(r.gap)} h</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
