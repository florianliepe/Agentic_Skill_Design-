// Install with npm install --prefix .local/qa-library playwright-core@1.66.0
// Requires Chrome and a local NEXT_PUBLIC_SBO_ENABLED=true static build, or pass --published.
// Only static Pages requests go to the network. All workspace commands run in memory.
import {chromium} from '../.local/qa-library/node_modules/playwright-core/index.mjs';
import {applyAuth} from '../n8n/sbo-auth.mjs';
import {applyCommand} from '../n8n/sbo-logic.mjs';
import {demoWorkspace} from '../src/lib/sbo-demo.ts';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
let db={...demoWorkspace(),mode:'pilot',history:[],receipts:[]};
const members=['one','two'].map(n=>({email:'synthetic-reliability-'+n+'@eraneos.com',active:true,roles:['sme'],platformRole:'User'}));
let auth={authVersion:2,members,sessions:[],challenges:[],attempts:[]};
const pw=randomBytes(18).toString('hex')+'Ab!';
function invoke(b){
 let x=applyAuth(auth,b,randomBytes(32).toString('hex'));
 if(x.write)auth=x.store;
 if(x.forward){
  x=applyCommand(db,x.forward,undefined,x.forward.authContext);
  if(x.write)db=JSON.parse(x.payload);
 }
 if(x.status>=400)console.log(x.status,x.response.error);
 return x;
}
for(const {email} of members){
 const c=invoke({action:'request_code',email});
 assert.equal(invoke({action:'set_password',challengeId:c.response.challengeId,code:c.pendingMail.code,password:pw}).status,200);
}
const browser=await chromium.launch({channel:'chrome',headless:true});
let fault=0;
const published=process.argv.includes('--published');
const url=published?'https://florianliepe.github.io/Agentic_Skill_Design-/':'http://localhost:4132/';
async function tab(ctx){
 const p=await ctx.newPage();p.setDefaultTimeout(7500);
 p.on('pageerror',e=>console.log(e.message));
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin===new URL(url).origin){
   if(published)return r.continue();
   return r.fulfill({path:path.resolve('out',u.pathname==='/'?'index.html':u.pathname.slice(1))}).catch(()=>r.abort());
  }
  if(!u.pathname.includes('/webhook/'))return r.abort();
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'content-type'};
  if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
  if(fault){fault--;return r.fulfill({status:503,headers,body:'Unavailable'});}
  const x=invoke(r.request().postDataJSON());
  return r.fulfill({status:x.status,headers,json:x.response});
 });
 await p.goto(url);return p;
}
const click=(p,name)=>p.getByRole('button',{name,exact:true}).first().click({timeout:15000});
async function login(p,i){
 await p.locator('[name=username]').fill(members[i].email);
 await p.locator('[name=password]').fill(pw);
 await click(p,'Sign in');await p.getByText('Protected workspace',{exact:false}).first().waitFor();
}
async function edit(p,value){
 await click(p,'Edit details');await p.getByLabel('Case title',{exact:true}).fill(value);
 await p.locator('dialog').getByText(/Encrypted on device/).waitFor();
}
const profile=await mkdtemp(path.join(tmpdir(),'studio-recovery-'));
const launch=()=>chromium.launchPersistentContext(profile,{channel:'chrome',headless:true});
let a,b,ctx;
try{
 ctx=await launch();a=await tab(ctx);b=await tab(await browser.newContext());
 await login(a,0);await login(b,1);console.log('independent login OK');
 await edit(a,'Local change A');await click(a,'Close');
 await edit(b,'Saved change B');await click(b,'Save case details');
 await b.getByText(/Case saved/).first().waitFor();
 await click(a,'Save case');await a.getByText(/Compare and recover/).waitFor();
 await click(a,'Keep my value: Local change A');await click(a,'Use merged draft');await click(a,'Save case');
 await a.getByText(/Case saved/).first().waitFor();assert.equal(db.cases[0].version,3);console.log('collision and merge OK');
 await edit(a,'Private change');await click(a,'Close');
 await a.waitForTimeout(300);
 assert(!JSON.stringify((await ctx.storageState()).origins).includes('Private change'));
 fault=1;await a.reload();await a.getByText(/Recovered an unsaved/).waitFor();console.log('503 recovery and reload OK');
 auth.sessions=auth.sessions.filter(s=>s.email!==members[0].email);
 a.once('dialog',d=>d.accept());await click(a,'Refresh');await a.getByText(/session ended/).waitFor();
 await login(a,1);assert(!(await a.locator('body').innerText()).includes('Private change'));console.log('leaving account 2');await click(a,'Leave workspace');console.log('signed out');
 await login(a,0);console.log('returned');await a.getByText('Private change',{exact:true}).first().waitFor();
 console.log('revocation, isolation, reauthentication OK');
 await ctx.setOffline(true);await a.getByText('Offline',{exact:true}).first().waitFor();await ctx.setOffline(false);await a.getByText('Connected',{exact:true}).first().waitFor();console.log('offline recovery OK');

 await ctx.close();
 ctx=await launch();
 a=await tab(ctx);await login(a,0);
 await a.getByText('Private change',{exact:true}).first().waitFor();
 assert.equal(db.cases[0].title,'Local change A');
 console.log('browser restart without session storage recovered unsaved draft OK');
 await edit(b,'Independent user B');await click(b,'Close');
 await b.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 await b.getByText(/Another session saved version/).waitFor();
 console.log('early conflict detection OK');
} finally{await ctx?.close();await browser.close();if(path.dirname(profile)===tmpdir()&&path.basename(profile).startsWith('studio-recovery-'))await rm(profile,{recursive:true,force:true,maxRetries:3});}
