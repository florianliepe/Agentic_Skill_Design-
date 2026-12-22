import { sessionHash } from "./sbo-auth.mjs";
import { unified } from "../src/lib/unified.mjs";
import { validate } from "../src/lib/transformation.ts";

export function projectCommand(
  vault,
  projects,
  input,
  entropy,
  now = Date.now(),
) {
  const error = (status, message) => ({
    status,
    response: { ok: false, message },
  });
  const token = input?.token;
  if (typeof token !== "string" || !token || token.length > 256)
    return error(401, "Sign in again.");
  const hash = sessionHash(token);
  const session = vault.sessions.find(
    (s) => s.hash === hash && s.expiresAt > now,
  );
  const active = (email) =>
    vault.members.some((m) => m.email === email && m.active !== false);
  if (!session || !active(session.email)) return error(401, "Sign in again.");
  const me = session.email;
  const { action, id, revision } = input;
  const ok = (data, write = false) => ({
    status: 200,
    response: { ok: true, ...data },
    ...(write ? { write: true, payload: JSON.stringify(projects) } : {}),
  });
  const summary = (p) => ({
    id: p.id,
    name: p.name,
    revision: p.revision,
    admin: p.owner === me,
  });
  const allowed = (p) => p.owner === me || p.editors.includes(me);
  const detail = (p) => ({
    ...summary(p),
    data: p.data,
    editors: p.owner === me ? p.editors : [],
  });
  if (action === "list")
    return ok({ projects: projects.filter(allowed).map(summary) });
  if (action === "create") {
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (
      !name ||
      name.length > 80 ||
      !entropy ||
      projects.some((p) => p.id === entropy)
    )
      return error(422, "Choose a project name up to 80 characters.");
    const p = {
      id: entropy,
      name,
      owner: me,
      editors: [],
      revision: 1,
      data: { roles: [], rows: [], portfolio: null },
    };
    projects.push(p);
    return ok({ project: detail(p) }, true);
  }
  const p = projects.find((x) => x.id === id);
  if (!p || !allowed(p)) return error(403, "Project access unavailable.");
  if (action === "open") return ok({ project: detail(p) });
  if (revision !== p.revision)
    return error(
      409,
      "Project changed. Export your work and reopen the project.",
    );
  if (action === "invite" || action === "remove") {
    if (p.owner !== me)
      return error(403, "Only the project admin can manage access.");
    const email = String(input.email || "")
      .trim()
      .toLowerCase();
    if (email === me || (action === "invite" && !active(email)))
      return error(422, "Choose another registered, active user.");
    p.editors = p.editors.filter((x) => x !== email);
    if (action === "invite") p.editors.push(email);
  } else if (action === "save") {
    try {
      const { roles, rows, portfolio } = input.data;
      if (
        JSON.stringify(input.data).length > 1500000 ||
        !Array.isArray(rows) ||
        !Array.isArray(roles) ||
        roles.length > 825 ||
        new Set(roles.map((r) => r.id)).size !== roles.length
      )
        throw Error();
      const clean = roles.map(({ id, title, description }) => {
        if (
          typeof id !== "string" ||
          !/^R-\d{4,6}$/.test(id) ||
          typeof title !== "string" ||
          !title.trim() ||
          title.length > 150 ||
          typeof description !== "string" ||
          description.length > 30000
        )
          throw Error();
        return { id, title, description };
      });
      const groups = rows.length ? unified(rows) : [];
      if (portfolio !== null) {
        if (!groups[0]?.tasks) throw Error();
        validate(portfolio, groups);
      }
      p.data = { roles: clean, rows, portfolio };
    } catch {
      return error(
        422,
        "Invalid roles, workforce data or portfolio. Check the 1.5M character limit.",
      );
    }
  } else return error(422, "Unknown project command.");
  p.revision++;
  return ok({ project: detail(p) }, true);
}
