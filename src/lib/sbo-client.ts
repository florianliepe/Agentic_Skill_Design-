import {report} from './reliability';
import type { Response, Workspace } from './sbo-types';
import {mergeTransportWorkspace,retryableTransportStatus} from './sbo-transport.mjs';
import {organisationRegistry} from './organisations.mjs';
let workspaceCache:{access:string;workspace:Workspace}|null=null;
export function clearWorkspaceCache(){workspaceCache=null;activeSession='';}
export const apiUrl=process.env.NEXT_PUBLIC_SBO_API_URL || 'https://eraneos-agentic-platform.azurewebsites.net/webhook/agentic-skill-design-v1';
export class WorkspaceError extends Error {constructor(message:string,public code:string,public status:number){super(message);this.name='WorkspaceError';}}
export const organisations:{id:string;label:string;personalApiUrl:string}[]=organisationRegistry(process.env.NEXT_PUBLIC_SBO_ORGANIZATIONS,process.env.NEXT_PUBLIC_SBO_PERSONAL_API_URL||'https://eraneos-agentic-platform.azurewebsites.net/webhook/agentic-skill-design-auth-v1');
export let selectedOrganisation=organisations[0].id;
export let personalApiUrl=organisations[0].personalApiUrl;
export function selectOrganisation(id:string){if(id===selectedOrganisation)return;const org=organisations.find(o=>o.id===id);if(!org)throw new Error('Unknown organisation');selectedOrganisation=id;personalApiUrl=org.personalApiUrl;clearWorkspaceCache();}
export type PlatformRole='Owner'|'Developer'|'User';
export type AdminSnapshot={canEdit:boolean;platformRole:PlatformRole;email:string;revision:number;members:{email:string;platformRole:PlatformRole;active:boolean;passwordConfigured:boolean;activeSessions:number}[];audit:{at:string;actor:string;action:string;target:string}[]};
export type PersonalSession={token:string;expiresAt:number;user:{email:string;roles:string[];platformRole:PlatformRole}};
type PersonalResponse=Response&{challengeId?:string;message?:string;admin?:AdminSnapshot;session?:PersonalSession};
export async function personalAccess(body:Record<string,unknown>,attempt=0):Promise<PersonalResponse>{
 const started=performance.now(),workspace=body.action==='workspace';
 const timeout=workspace?[30000,45000,60000][attempt]:60000;
 let response:globalThis.Response,result:PersonalResponse;
 try{
   response=await fetch(personalApiUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(timeout)});
   try{result=await response.json();}
   catch(e){
     if(e instanceof DOMException||e instanceof TypeError)throw e;
     if(workspace)report('Unavailable',response.status,performance.now()-started);
     throw new WorkspaceError('The service returned an unreadable response. Retry shortly.','AUTH_UNAVAILABLE',response.status);
   }
 }catch(e){
   if(e instanceof WorkspaceError)throw e;
   const state=!navigator.onLine?'Offline':e instanceof DOMException&&e.name==='TimeoutError'?'Timed out':'Unavailable';
   if(workspace)report(state,0,performance.now()-started);
   throw new WorkspaceError(state==='Offline'?'You are offline. Reconnect before saving.':state==='Timed out'?'The service took too long. Check the latest saved version before retrying.':'The service could not be reached. Check your connection and retry.','CONNECTION_UNAVAILABLE',0);
 }
 if(workspace){
   const session='session:'+body.token;
   if(response.status===401&&session===activeSession)report('Expired',401);
   else if(session===activeSession)report(response.status>=500?'Unavailable':'Connected',response.status,performance.now()-started);
 }
 if(!response.ok||!result.ok)throw new WorkspaceError(result.error?.message||'Unable to process personal access.',result.error?.code||'AUTH_ERROR',response.status);return result;
}
let activeSession='';
async function commandOnce(password:string,operation:string,payload:Record<string,unknown>={},revision?:number,requestId=crypto.randomUUID(),attempt=0):Promise<Response>{
  if(password.startsWith('session:'))return personalAccess({action:'workspace',token:password.slice(8),request:{contractVersion:'sbo.case.v1',command:operation,requestId,idempotencyKey:requestId,expectedVersion:revision,payload,responseMode:operation==='sbo.workspace.read'?undefined:'compact'}},attempt);
  const response=await fetch(apiUrl,{method:'POST',headers:{'Content-Type':'application/json','x-n8n-webhook-secret':password},body:JSON.stringify({contractVersion:'sbo.case.v1',command:operation,requestId,idempotencyKey:requestId,expectedVersion:revision,payload}),cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(response.status===401||response.status===403)throw new Error('Access was not accepted. Check your team access or contact the workspace owner.');
  let data:Response;
  try{data=await response.json();}catch{throw new Error('The workspace did not return a valid response. Your local draft is still available.');}
  if(!response.ok||!data.ok)throw new WorkspaceError(data.error?.message||`Workspace request failed (${response.status}).`,data.error?.code||'REQUEST_FAILED',response.status);
  return data;
}
export async function command(password:string,operation:string,payload:Record<string,unknown>={},revision?:number,requestId=crypto.randomUUID()):Promise<Response>{
 if(operation==='sbo.workspace.read')activeSession=password;
 const read=['sbo.workspace.read','sbo.workspace.status','sbo.run.status','sbo.run.result'].includes(operation);
 for(let attempt=0;attempt<(read?3:2);attempt++){
  try{const result=await commandOnce(password,operation,payload,revision,requestId,attempt);if(password.startsWith('session:')&&activeSession!==password)throw new Error('Session changed.');if(result.workspace){const merged=mergeTransportWorkspace(workspaceCache?.access===password?workspaceCache.workspace:null,result.workspace);workspaceCache={access:password,workspace:merged};result.workspace=merged;}return result;}
  catch(error){
    if(attempt>=(read?2:1)||!(error instanceof WorkspaceError)||!retryableTransportStatus(error.status)||error.status===429||!navigator.onLine||activeSession!==password)throw error;
    report('Retrying',error.status);
    await new Promise(resolve=>setTimeout(resolve,700*3**attempt+Math.random()*300));
    if(activeSession!==password)throw error;
  }
 }
 throw new Error('Request did not complete.');
}
export function downloadSnapshot(value:unknown,name:string){
  const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function cloneWorkspace(workspace:Workspace):Workspace{return structuredClone(workspace);}
