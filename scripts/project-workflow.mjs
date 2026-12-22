import fs from "node:fs/promises";
import { build } from "esbuild";
export async function workflow(auth, table, path = "skill-design-projects-v1") {
  const template = JSON.parse(
    await fs.readFile("n8n/sbo-personal-access.template.json", "utf8"),
  );
  const nodes = [],
    connections = {};
  const copy = (from, name = from) => {
    const node = structuredClone(template.nodes.find((n) => n.name === from));
    node.name = name;
    node.id = name.replaceAll(" ", "-");
    node.position = [200 * nodes.length, 300];
    nodes.push(node);
    return node;
  };
  const hook = copy("Personal access");
  hook.parameters.path = hook.webhookId = path;
  copy("Fresh entropy");
  copy("Read sign-in state").parameters.dataTableId.value = auth;
  const read = copy("Read sign-in state", "Read projects");
  read.parameters.dataTableId.value = table;
  read.parameters.filters.conditions[0].keyValue = "projects";
  const bundle = (
    await build({
      entryPoints: ["n8n/projects.mjs"],
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
      target: "es2022",
    })
  ).outputFiles[0].text.replace(/\nexport\s*\{[^}]*\};?/g, "");
  const check = copy("Validate personal access", "Project command");
  check.parameters.jsCode =
    bundle +
    `
const row=$input.first().json,input=$("Personal access").first().json,vault=$("Read sign-in state").first().json;
if(input.headers?.origin&&!['http://localhost:3000','http://127.0.0.1:3000','https://florianliepe.github.io'].includes(input.headers.origin))return [{json:{status:403,response:{ok:false}}}];
if(!row.payload||!vault.payload)return [{json:{status:503,response:{ok:false}}}];
const result=projectCommand(JSON.parse(vault.payload),JSON.parse(row.payload),input.body,$("Fresh entropy").first().json.entropy);
return [{json:{...result,previousRevision:row.revision,revision:row.revision+1}}];`;
  new Function(check.parameters.jsCode);
  copy("Commit authentication", "Commit project");
  const save = copy("Save unchanged sign-in revision", "Write project");
  save.parameters.dataTableId.value = table;
  save.parameters.filters.conditions[0].keyValue = "projects";
  copy("Authentication commit receipt", "Check revision").parameters.jsCode =
    'return [{json:$input.first().json.payload?$("Project command").first().json:{status:409,response:{ok:false,message:"Concurrent update. Please retry."}}}];';
  copy("Respond personally");
  for (let i = 0; i < nodes.length - 1; i++) {
    const link = (n) => [{ node: n.name, type: "main", index: 0 }];
    connections[nodes[i].name] = {
      main: [
        link(nodes[i + 1]),
        ...(nodes[i].name === "Commit project" ? [link(nodes.at(-1))] : []),
      ],
    };
  }
  return {
    name: "Skill Design Studio | " + path,
    nodes,
    connections,
    settings: template.settings,
  };
}
