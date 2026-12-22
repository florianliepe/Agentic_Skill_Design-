"use client";
import { useState, useEffect } from "react";
import type { Role } from "@/lib/sbo-types";
import Workforce, { type Snapshot } from "./workforce";
import { personalApiUrl } from "@/lib/sbo-client";
type Template = { id: string; title: string; description: string };
type Summary = { id: string; name: string; admin: boolean; revision: number };
type Project = Summary & {
  editors: string[];
  data: Snapshot & { roles: Template[] };
};
async function api(token: string, body: Record<string, unknown>) {
  if (!personalApiUrl.endsWith("/agentic-skill-design-auth-v1"))
    throw Error("Projects unavailable for this organisation.");
  const res = await fetch(
    personalApiUrl.replace(
      /agentic-skill-design-auth-v1$/,
      "skill-design-projects-v1",
    ),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, token }),
      cache: "no-store",
      signal: AbortSignal.timeout(45000),
    },
  );
  const data = await res.json();
  if (!res.ok || !data.ok)
    throw Error(data.message || "Project service unavailable.");
  return data as { projects: Summary[]; project: Project };
}
function template(r: Role, i: number) {
  const code = String(i + 1).padStart(4, "0");
  const title = "Role " + code;
  const description = [
    r.purpose,
    r.knowledge,
    r.problemSolving,
    r.accountability,
  ]
    .filter(Boolean)
    .join("\n\n")
    .replaceAll(r.title, title)
    .replace(/\bdekra\b/gi, "the organisation")
    .replace(/\bG\d+-\d+\b/g, "[role]");
  return { id: "R-" + code, title, description };
}
export default function Projects({
  token,
  roles,
  exit,
}: {
  token: string;
  roles: Role[];
  exit: () => void;
}) {
  const [list, show] = useState<Summary[]>([]),
    [current, set] = useState<Project>(),
    [busy, wait] = useState(true),
    [error, warn] = useState(""),
    [notice, tell] = useState(""),
    [name, N] = useState(""),
    [email, E] = useState(""),
    [tab, T] = useState("Workforce"),
    [search, Q] = useState(""),
    [draft, D] = useState<Template>();
  useEffect(() => {
    let stale = false;
    api(token, { action: "list" })
      .then((x) => {
        if (!stale) show(x.projects);
      })
      .catch((e) => {
        if (!stale) warn(e.message);
      })
      .finally(() => {
        if (!stale) wait(false);
      });
    return () => {
      stale = true;
    };
  }, [token]);
  const canLeave = () =>
    !current ||
    confirm(
      "Leave this project? Unsaved edits and local scenarios will close.",
    );
  async function run(action: string, params: Record<string, unknown> = {}) {
    if (busy) return;
    wait(true);
    warn("");
    tell("");
    try {
      const result = await api(token, {
        action,
        id: current?.id,
        revision: current?.revision,
        ...params,
      });
      if (action === "list") {
        show(result.projects);
        return;
      }
      const p = result.project;
      set(p);
      show((prev) => [
        ...prev.filter((x) => x.id !== p.id),
        { id: p.id, name: p.name, revision: p.revision, admin: p.admin },
      ]);
      if (action === "open" || action === "create") {
        T("Workforce");
        N("");
        Q("");
        D(undefined);
        E("");
      } else {
        if (action === "save" && tab === "Role templates") D(undefined);
        E("");
        tell("Saved · version " + p.revision);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Request failed";
      warn(msg);
      if (/access unavailable|sign in again/i.test(msg)) {
        set(undefined);
        show([]);
        D(undefined);
      }
    } finally {
      wait(false);
    }
  }
  const templates =
    tab === "Role templates"
      ? roles
          .filter((r) => !r.importBatchId && r.status === "source_reference")
          .map(template)
          .filter((t) =>
            (t.title + " " + t.description + " " + t.id)
              .toLowerCase()
              .includes(search.toLowerCase()),
          )
      : [];
  return (
    <div className="studio">
      <aside className="sidebar">
        <strong className="wordmark">
          eraneos<span>■</span>
        </strong>
        <div className="workspace-label">
          SKILL DESIGN
          <br />
          <strong>Projects</strong>
        </div>
        <nav aria-label="Project navigation">
          <button
            disabled={busy}
            onClick={() => {
              if (canLeave()) {
                set(undefined);
                D(undefined);
                T("Workforce");
                tell("");
                void run("list");
              }
            }}
          >
            All projects
          </button>
          {current &&
            [
              "Workforce",
              "Role templates",
              ...(current.admin ? ["Access"] : []),
            ].map((x) => (
              <button
                key={x}
                disabled={busy}
                aria-current={x === tab ? "page" : undefined}
                onClick={() => {
                  T(x);
                  tell("");
                }}
              >
                {x}
              </button>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className="text-button"
            disabled={busy}
            onClick={() => {
              if (canLeave()) exit();
            }}
          >
            ← Original workspace
          </button>
        </div>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <strong>Skill Design Studio / {current?.name || "Projects"}</strong>
          <span>
            {current && (current.admin ? "Project admin" : "Editor")}{" "}
            {current && " · v" + current.revision}
          </span>
        </header>
        <main className="project-main wi">
          <div className="wi-head">
            <h1>{current ? tab : "Your projects"}</h1>
            <span role="status">{busy ? "Connecting…" : notice}</span>
          </div>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {!current ? (
            <>
              <form
                className="wi-box actions"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run("create", { name });
                }}
              >
                <label>
                  New project
                  <input
                    required
                    maxLength={80}
                    value={name}
                    onChange={(e) => N(e.target.value)}
                    placeholder="Client or engagement"
                  />
                </label>
                <button className="primary" disabled={busy || !name.trim()}>
                  Create project
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => run("list")}
                >
                  Refresh
                </button>
              </form>
              <p>
                New projects start empty. Only the creator and added editors
                have access.
              </p>
              <div className="project-grid">
                {list.map((p) => (
                  <button
                    key={p.id}
                    disabled={busy}
                    className="wi-box"
                    onClick={() => run("open", { id: p.id })}
                  >
                    <small>
                      {p.admin ? "Project admin" : "Editor"} · v{p.revision}
                    </small>
                    <h2>{p.name} →</h2>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div hidden={tab !== "Workforce"} inert={busy}>
                <Workforce
                  key={current.id}
                  voiceToken={tab === "Workforce" ? token : undefined}
                  saved={current.data}
                  roles={current.data.roles}
                  save={(value) =>
                    run("save", { data: { ...current.data, ...value } })
                  }
                />
              </div>
              {tab === "Access" && current.admin && (
                <section className="wi-box">
                  <h2>Project editors</h2>
                  <p>
                    Access is immediate for registered users. No notification
                    email is sent.
                  </p>
                  <form
                    className="actions"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void run("invite", { email });
                    }}
                  >
                    <label>
                      Registered email
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => E(e.target.value)}
                      />
                    </label>
                    <button className="primary" disabled={busy}>
                      Add editor
                    </button>
                  </form>
                  {current.editors.map((x) => (
                    <div className="wi-head" key={x}>
                      {x}
                      <button
                        className="text-button"
                        disabled={busy}
                        onClick={() => {
                          if (confirm("Remove editor access?"))
                            void run("remove", { email: x });
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </section>
              )}
              {tab === "Role templates" && (
                <>
                  <p>
                    Review and adapt descriptions before saving. Use the saved
                    role name in the intake Role column.
                  </p>
                  <div className="project-grid">
                    <section className="wi-box">
                      <h2>Project roles · {current.data.roles.length}</h2>
                      {current.data.roles.map((r) => (
                        <p key={r.id}>
                          <button className="text-button" onClick={() => D(r)}>
                            {r.id} · {r.title}
                          </button>
                        </p>
                      ))}
                      <label>
                        Search example descriptions
                        <input
                          value={search}
                          onChange={(e) => Q(e.target.value)}
                        />
                      </label>
                      <div className="project-list">
                        {templates.map((r) => (
                          <button
                            className="wi-box"
                            key={r.id}
                            onClick={() =>
                              D(
                                current.data.roles.find((t) => t.id === r.id) ??
                                  r,
                              )
                            }
                          >
                            <strong>
                              {r.id} · {r.title}
                            </strong>
                            <br />
                            {r.description.slice(0, 110)}…
                          </button>
                        ))}
                      </div>
                    </section>
                    {draft && (
                      <section className="wi-box">
                        <h2>{draft.id}</h2>
                        <label>
                          Client role name
                          <input
                            maxLength={150}
                            value={draft.title}
                            onChange={(e) =>
                              D({ ...draft, title: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          Role description
                          <textarea
                            rows={16}
                            maxLength={30000}
                            value={draft.description}
                            onChange={(e) =>
                              D({ ...draft, description: e.target.value })
                            }
                          />
                        </label>
                        <button
                          className="primary"
                          disabled={busy || !draft.title.trim()}
                          onClick={() =>
                            run("save", {
                              data: {
                                ...current.data,
                                roles: [
                                  ...current.data.roles.filter(
                                    (r) => r.id !== draft.id,
                                  ),
                                  draft,
                                ],
                              },
                            })
                          }
                        >
                          Save project role
                        </button>
                      </section>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
