import fs from "node:fs/promises";
import { build } from "esbuild";
export async function voiceWorkflow(interview = false) {
  const scenario = interview === "scenario";
  const discovery = interview === "discovery";
  const { nodes: auth } = JSON.parse(
    await fs.readFile("n8n/sbo-personal-access.template.json", "utf8"),
  );
  const copy = (name) => structuredClone(auth.find((n) => n.name === name));
  const compile = async (src) =>
    (
      await build({
        stdin: { contents: src, resolveDir: process.cwd() },
        bundle: true,
        format: "esm",
        write: false,
        platform: "browser",
        target: "es2022",
      })
    ).outputFiles[0].text.replace(/\nexport\s*\{[^}]*\};?/g, "");
  const code = await compile(
    scenario
      ? "export {sessionHash} from './n8n/sbo-auth.mjs';export {scenarioBody} from './n8n/sbo-scenario.mjs';"
      : discovery
        ? "export {sessionHash} from './n8n/sbo-auth.mjs';export {discoveryBody} from './n8n/sbo-discovery.mjs';"
        : interview
          ? "export {sessionHash} from './n8n/sbo-auth.mjs';export {interviewBody} from './n8n/sbo-interview.mjs';"
          : "export {sessionHash} from './n8n/sbo-auth.mjs';export {bounds,validAudio,audioBody} from './n8n/sbo-voice.mjs';",
  );
  const result = await compile(
    scenario
      ? "export {scenarioResult} from './n8n/sbo-scenario.mjs';"
      : discovery
        ? "export {discoveryResult} from './n8n/sbo-discovery.mjs';"
        : interview
          ? "export {interviewResult} from './n8n/sbo-interview.mjs';"
          : "export {voiceResult} from './n8n/sbo-voice.mjs';",
  );
  const hook = copy("Personal access"),
    read = copy("Read sign-in state"),
    respond = copy("Respond personally"),
    gate = copy("Commit authentication");
  respond.parameters.options.responseHeaders.entries.find(
    (h) => h.name === "Access-Control-Allow-Origin",
  ).value = "https://florianliepe.github.io";
  hook.name = "Voice intake";
  hook.webhookId = hook.parameters.path = scenario
    ? "agentic-skill-design-scenario-v1"
    : discovery
      ? "agentic-skill-design-discovery-v1"
      : interview
        ? "agentic-skill-design-interview-v1"
        : "agentic-skill-design-voice-v1";
  hook.parameters.options.allowedOrigins = "https://florianliepe.github.io";
  gate.name = "Session and input valid";
  gate.parameters.conditions.conditions[0].leftValue =
    "={{ !!$json.gatewayBody }}";
  const validate = {
    name: "Validate voice",
    type: "n8n-nodes-base.code",
    typeVersion: 2,
    parameters: {
      jsCode:
        code +
        `
const input=$("Voice intake").first().json;
const body=input.body||{};
const fail=(status,error)=>[{json:{status,response:{ok:false,error}}}];
if(input.headers?.origin&&input.headers.origin!=='https://florianliepe.github.io')return fail(403,'Origin not allowed.');
if(typeof body.token!=='string'||body.token.length<16||body.token.length>256)return fail(401,'Sign in again.');
const state=JSON.parse($input.first().json.payload||'{}');
const digestV=sessionHash(body.token);
const s=state.sessions?.find(x=>x.expiresAt>Date.now()&&x.hash===digestV);
if(!s||!state.members?.some(m=>m.active!==false&&m.email===s.email))return fail(401,'Sign in again.');
` +
        (interview
          ? `const gatewayBody=${scenario ? "scenarioBody" : discovery ? "discoveryBody" : "interviewBody"}(body);if(!gatewayBody)return fail(422,'Invalid interview input.');return [{json:{gatewayBody}}];`
          : `if(!Object.hasOwn(bounds,body.field)||!['de','en'].includes(body.lang)||!validAudio(body.audio))return fail(422,'Invalid recording or question.');
return [{json:{gatewayBody:audioBody(body.field,body.lang,body.audio)}}];`),
    },
  };
  const gateway = {
    name: "Eraneos transcription",
    type: "n8n-nodes-base.httpRequest",
    typeVersion: 4.2,
    credentials: {
      openAiApi: { id: "GATEWAY_CREDENTIAL_ID", name: "Eraneos LLM Gateway" },
    },
    onError: "continueRegularOutput",
    parameters: {
      method: "POST",
      url: "https://ai-gateway.eraneos.com/v1/chat/completions",
      authentication: "predefinedCredentialType",
      nodeCredentialType: "openAiApi",
      sendHeaders: true,
      headerParameters: {
        parameters: [
          { name: "x-litellm-enable-message-redaction", value: "true" },
          { name: "Cache-Control", value: "no-store, no-cache" },
        ],
      },
      sendBody: true,
      specifyBody: "json",
      jsonBody: "={{ $json.gatewayBody }}",
      options: {
        timeout: 35000,
        redirect: { redirect: { followRedirects: false } },
        response: {
          response: {
            fullResponse: true,
            neverError: true,
            responseFormat: "json",
          },
        },
      },
    },
  };
  const parse = {
    name: "Check transcript",
    type: "n8n-nodes-base.code",
    typeVersion: 2,
    parameters: {
      jsCode:
        result +
        `
const field=$("Voice intake").first().json.body.field;
const data=$input.first().json;
if(data.statusCode!==200)return [{json:{status:503,response:{ok:false,error:'Transcription unavailable. Use the keyboard.'}}}];
${interview ? "const answer=" + (scenario ? "scenarioResult" : discovery ? "discoveryResult" : "interviewResult") + '($(\"Voice intake\").first().json.body,data.body?.choices?.[0]?.message?.content);' : "const answer=voiceResult(field,data.body?.choices?.[0]?.message?.content);"}
return [{json:{status:answer.ok?200:422,response:answer}}];`,
    },
  };
  const nodes = [hook, read, validate, gate, gateway, parse, respond];
  const connections = {};
  nodes.forEach((n, i) => {
    n.id = "voice-" + i;
    n.position = [i * 230, n === respond ? 450 : 260];
    if (i < nodes.length - 1)
      connections[n.name] = {
        main: (n === gate ? [gateway, respond] : [nodes[i + 1]]).map((next) => [
          { node: next.name, type: "main", index: 0 },
        ]),
      };
  });
  return {
    name: scenario
      ? "Skill Design Studio | discovery scenarios v1"
      : discovery
        ? "Skill Design Studio | workforce discovery v1"
        : interview
          ? "Skill Design Studio | conversational intake v1"
          : "Skill Design Studio | guided voice v1",
    nodes,
    connections,
    settings: {
      saveExecutionProgress: false,
      saveManualExecutions: false,
      saveDataErrorExecution: "none",
      saveDataSuccessExecution: "none",
      executionTimeout: 50,
      executionOrder: "v1",
    },
  };
}
