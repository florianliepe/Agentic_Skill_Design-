"use client";
import {publicText} from '@/lib/skill-label.mjs';
import { SkillGrid } from "./skill-grid";
import { useState } from "react";
import type { Case, Role, Workspace } from "@/lib/sbo-types";
import { SearchPicker } from "./search-picker";
export function ProfileVisuals({
  current,
  workspace,
}: {
  current: Case;
  workspace: Workspace;
}) {
  const rows = current.requirements.map((r) => ({
    r,
    s: workspace.skills.find((s) => s.id === r.skillId),
    b: current.baselines.find(
      (b) =>
        b.skillId === r.skillId && b.context === r.task && b.demandConfirmed,
    ),
  }));
  const chart = rows.slice(0, 8),
    point = (i: number, level: number) => {
      const a = (i / Math.max(chart.length, 3)) * Math.PI * 2 - Math.PI / 2;
      return `${180 + Math.cos(a) * level * 29},${160 + Math.sin(a) * level * 29}`;
    };
  return (
    <section className="panel">
      <div className="section-title">
        <h2>Skill profile at a glance</h2>
        <span className="muted">
          {rows.length} requirements · skill-specific anchors
        </span>
      </div>
      <div className="profile-visual-grid">
        <div>
          <div className="change-strip">
            {(["core", "emerging", "declining"] as const).map((state) => (
              <div className={`change-${state}`} key={state}>
                <b>
                  {
                    rows.filter(
                      ({ r }) =>
                        (r.trendStatus || (r.future ? "emerging" : "core")) ===
                        state,
                    ).length
                  }
                </b>
                <span>{state}</span>
              </div>
            ))}
          </div>
          <p className="small">
            Status estimates describe changing demand. Declining demand does not
            mean an employee has lost a skill.
          </p>
          <div className="skill-bars">
            {rows.map(({ r, s, b }) => (
              <div key={r.id}>
                <span>{s?.name}</span>
                <div className="bar-track">
                  <i
                    className="target-bar"
                    style={{ width: r.target ? `${r.target * 25}%` : "0%" }}
                  />
                  <i
                    className="current-bar"
                    style={{ width: b?.current ? `${b.current * 25}%` : "0%" }}
                  />
                </div>
                <small>
                  Target {r.target ?? "unknown"} · Assessed{" "}
                  {b?.current ?? "unknown"} ·{" "}
                  {r.trendStatus || (r.future ? "emerging" : "core")}
                </small>
              </div>
            ))}
          </div>
        </div>
        <div>
          {chart.length >= 3 ? (
            <svg
              viewBox="0 0 360 325"
              role="img"
              aria-label="Skill profile radar. Orange shows target anchors; dark points show comparable assessed anchors. Missing values are omitted."
            >
              {[1, 2, 3, 4].map((n) => (
                <polygon
                  key={n}
                  points={chart.map((_, i) => point(i, n)).join(" ")}
                  fill="none"
                  stroke="#ddd5cc"
                />
              ))}
              {chart.every((x) => x.r.target !== null) && (
                <polygon
                  points={chart.map((x, i) => point(i, x.r.target!)).join(" ")}
                  fill="#f76a2d22"
                  stroke="#ed642c"
                  strokeWidth="1.5"
                />
              )}
              {chart.map(({ r, s, b }, i) => (
                <g key={r.id}>
                  <line
                    x1="180"
                    y1="160"
                    x2={point(i, 4).split(",")[0]}
                    y2={point(i, 4).split(",")[1]}
                    stroke="#e1d9d1"
                  />
                  {r.target && (
                    <circle
                      cx={point(i, r.target).split(",")[0]}
                      cy={point(i, r.target).split(",")[1]}
                      r="5"
                      fill="#f76a2d"
                    />
                  )}
                  {b?.current && (
                    <circle
                      cx={point(i, b.current).split(",")[0]}
                      cy={point(i, b.current).split(",")[1]}
                      r="3"
                      fill="#242424"
                    />
                  )}
                  <text
                    x={point(i, 5).split(",")[0]}
                    y={point(i, 5).split(",")[1]}
                    textAnchor="middle"
                    fontSize="10"
                  >
                    {s?.name.slice(0, 18)}
                  </text>
                </g>
              ))}
            </svg>
          ) : (
            <p className="quiet-empty">
              The spider view appears with three or more requirements. All
              values remain available below.
            </p>
          )}
          <p className="small">
            Ordinal levels 1–4, not percentages. Orange: target · Black:
            assessed. First eight requirements shown; unknown values are
            omitted.
          </p>
        </div>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Skill / category</th>
              <th>Profile</th>
              <th>Target</th>
              <th>Assessed</th>
              <th>Demand estimate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ r, s, b }) => (
              <tr key={r.id}>
                <td>
                  {s?.name}
                  <small className="block">
                    {s?.category} · {s?.family}
                  </small>
                </td>
                <td>{r.section}</td>
                <td>{r.target ?? "Unknown"}</td>
                <td>{b?.current ?? "Unknown"}</td>
                <td>{r.trendStatus || (r.future ? "emerging" : "core")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
export function ProfileExplorer({
  workspace,
  current,
  onInspect,
}: {
  workspace: Workspace;
  current: Case;
  onInspect: (role: Role) => void;
}) {
  const [view, setView] = useState<"roles" | "compare">("roles"),
    [query, setQuery] = useState(""),
    [family, setFamily] = useState("All"),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState<string[]>([current.id]),
    [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const roles = workspace.roles.filter(
    (r) =>
      !workspace.archivedRoleIds?.includes(r.id) &&
      (family === "All" || r.family === family) &&
      `${r.title} ${r.id} ${r.purpose}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const profileCases = selected
    .map((id) => workspace.cases.find((c) => c.id === id))
    .filter((c): c is Case => !!c);
  const sourceRoles = selectedRoles
    .map((id) => workspace.roles.find((r) => r.id === id))
    .filter((r): r is Role => !!r)
    .map((r) => ({
      id: "jrd:" + r.id,
      title: r.title + " · source JRD",
      roleId: r.id,
      version: r.version,
      status: r.status,
      requirements: [] as Case["requirements"],
    }));
  const compared = [...profileCases, ...sourceRoles].slice(0, 8);
  const ids = [
    ...new Set(compared.flatMap((c) => c.requirements.map((r) => r.skillId))),
  ];
  return (
    <section className="panel">
      <div className="section-title">
        <h2>Global roles & profile comparison</h2>
        <div className="segmented">
          <button
            type="button"
            aria-pressed={view === "roles"}
            onClick={() => setView("roles")}
          >
            Role library
          </button>
          <button
            type="button"
            aria-pressed={view === "compare"}
            onClick={() => setView("compare")}
          >
            Compare side by side
          </button>
        </div>
      </div>
      {view === "roles" ? (
        <>
          <div className="toolbar search-toolbar">
            <input
              aria-label="Search job role descriptions"
              placeholder="Search role name, ID or purpose…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
            <select
              aria-label="Job family"
              value={family}
              onChange={(e) => {
                setFamily(e.target.value);
                setPage(0);
              }}
            >
              {["All", ...new Set(workspace.roles.map((r) => r.family))].map(
                (f) => (
                  <option key={f}>{f}</option>
                ),
              )}
            </select>
            <span>{roles.length} roles</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Global role</th>
                  <th>Family / group</th>
                  <th>Purpose</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {roles.slice(page * 12, page * 12 + 12).map((r) => (
                  <tr key={r.id}>
                    <td>
                      <b>{r.title}</b>
                      <small className="block">
                        {r.id} · v{r.version}
                      </small>
                    </td>
                    <td>
                      {r.family}
                      <small className="block">{r.group}</small>
                    </td>
                    <td>
                      {r.purpose.slice(0, 200)}
                      {r.purpose.length > 200 ? "…" : ""}
                    </td>
                    <td>
                      <button
                        className="text-button"
                        onClick={() => onInspect(r)}
                      >
                        Read JRD
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="toolbar">
            <span className="small">
              Page {page + 1} of {Math.max(1, Math.ceil(roles.length / 12))}
            </span>
            <div className="actions">
              <button
                className="secondary"
                disabled={!page}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <button
                className="secondary"
                disabled={(page + 1) * 12 >= roles.length}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <p className="small">
            Compare up to eight global JRDs or saved profiles, using the same
            dimensions. Role columns in the heatmap use linked profiles only. The table below shows the source JRD.
          </p>
          <SearchPicker
            label="Profile to compare"
            value=""
            options={workspace.cases
              .filter(
                (c) =>
                  !c.archivedAt &&
                  !selected.includes(c.id) &&
                  compared.length < 8,
              )
              .map((c) => ({
                id: c.id,
                label: c.title,
                detail: workspace.roles.find((r) => r.id === c.roleId)?.title,
              }))}
            onChange={(id) => setSelected((s) => [...s, id].slice(-8))}
          />
          <SearchPicker
            label="Global JRD to compare"
            value=""
            options={workspace.roles
              .filter(
                (r) =>
                  !workspace.archivedRoleIds?.includes(r.id) &&
                  !selectedRoles.includes(r.id) &&
                  compared.length < 8,
              )
              .map((r) => ({ id: r.id, label: r.title, detail: r.family }))}
            onChange={(id) => setSelectedRoles((s) => [...s, id])}
          />
          <div className="tags">
            {compared.map((c) => (
              <button
                className="secondary"
                key={c.id}
                onClick={() =>
                  c.id.startsWith("jrd:")
                    ? setSelectedRoles((s) => s.filter((id) => id !== c.roleId))
                    : setSelected((s) => s.filter((id) => id !== c.id))
                }
              >
                {c.title} ×
              </button>
            ))}
          </div>
          {compared.length > 0 && (
            <SkillGrid
              workspace={workspace}
              pinned={compared.map((c) => ({
                id: c.id,
                label: c.id.startsWith("jrd:") ? c.title.replace("source JRD","linked profiles") : c.title + " · v" + c.version,
              }))}
            />
          )}
          <div className="table-wrap compare-table">
            <table>
              <thead>
                <tr>
                  <th>Dimension</th>
                  {compared.map((c) => (
                    <th key={c.id}>
                      {c.title}
                      <small className="block">
                        v{c.version} · {c.status}
                      </small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    "title",
                    "purpose",
                    "knowledge",
                    "problemSolving",
                    "accountability",
                  ] as const
                ).map((key) => (
                  <tr key={key}>
                    <th>
                      {
                        {
                          title: "Global role",
                          purpose: "Purpose",
                          knowledge: "Know-how",
                          problemSolving: "Problem-solving",
                          accountability: "Accountability",
                        }[key]
                      }
                    </th>
                    {compared.map((c) => (
                      <td key={c.id}>
                        {workspace.roles.find((r) => r.id === c.roleId)?.[
                          key
                        ] || "No role selected"}
                      </td>
                    ))}
                  </tr>
                ))}
                {ids.map((id) => (
                  <tr key={id}>
                    <th>
                      {workspace.skills.find((s) => s.id === id)?.name || publicText(id,workspace.skills)}
                    </th>
                    {compared.map((c) => {
                      const rs = c.requirements.filter((r) => r.skillId === id);
                      return (
                        <td key={c.id}>
                          {rs.length
                            ? rs.map((r) => (
                                <div key={r.id}>
                                  <b>Target {r.target ?? "unknown"}</b> ·{" "}
                                  {r.section}
                                  <p>{r.task}</p>
                                  <small>
                                    {r.trendStatus ||
                                      (r.future ? "emerging" : "core")}
                                  </small>
                                </div>
                              ))
                            : c.id.startsWith("jrd:")
                              ? "JRD only — no profile"
                              : "Not in profile"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {!ids.length && (
                  <tr>
                    <td colSpan={compared.length + 1}>
                      No skill requirements in the selected profiles.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
