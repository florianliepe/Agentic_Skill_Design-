import test from 'node:test';
import assert from 'node:assert/strict';
import {applyCommand} from '../n8n/sbo-logic.mjs';
import {prepareMapping,validateMapping,completeRun,claimNextRun} from '../n8n/sbo-agent.mjs';
import {assessRequirement,priority,reviewBlockers} from '../src/lib/sbo-rules.mjs';
const skill={id:'S1',name:'Evidence verification',definition:'Verify evidence against requirements',anchors:['Guided','Independent','Complex','Standards'],identityHash:'canonical-1',status:'approved'};
const req={id:'R1',skillId:'S1',section:'core',target:2,rationale:'The work verifies evidence.',evidence:'JRD purpose: Verify evidence against requirements',task:'Verify evidence',critical:false,future:false,jrdChange:false};
const c={id:'C1',version:1,title:'Evidence review',unit:'Example unit',question:'Which capabilities are needed?',owner:'SME',targetDate:'2027-06-30',roleId:'J1',relevance:'high',status:'draft',requirements:[req],baselines:[],signals:[],measures:[],contributions:[],decisions:[],updatedAt:'2026-11-23T10:00:00Z'};
const base=()=>({schemaVersion:1,revision:1,skills:[structuredClone(skill)],roles:[{id:'J1',title:'Analyst',purpose:'Verify evidence against requirements',knowledge:'Find source evidence',problemSolving:'Resolve contradictory evidence',accountability:'Own verification quality',sourceRef:'Synthetic JRD / row 2'}],cases:[structuredClone(c)],runs:[],audit:[],sourceManifest:[],runtimeCapabilities:{profileDraft:true}});
const request=(command,payload,key='op-1',version=1)=>({contractVersion:'sbo.case.v1',command,payload,idempotencyKey:key,expectedVersion:version});
test('unknown and context mismatch never become zero gaps',()=>{const r=assessRequirement(req,undefined,skill,'high');assert.equal(r.priority,'Clarify');assert.equal(r.coverage,'unknown');assert.equal(r.proficiency,'not_comparable');assert.equal(priority('unknown','high'),'Clarify');});
test('proficiency and coverage stay independent',()=>{const r=assessRequirement(req,{current:2,coverage:'insufficient',context:req.task,demandConfirmed:true},skill,'high');assert.equal(r.proficiency,'meets');assert.equal(r.coverage,'insufficient');assert.equal(r.priority,'P1');});
test('catalogue and JRD proposal gates are separate from proficiency',()=>{const r={...req,jrdChange:true};assert.equal(assessRequirement(r,{current:2,coverage:'sufficient',context:req.task,demandConfirmed:true},{...skill,status:'proposed'},'high').catalogue,'pending_review');assert.equal(reviewBlockers({...c,requirements:[r]},[skill]).length,1);});
test('two writers based on one revision cannot overwrite after first commit',()=>{const w=base();const a=applyCommand(w,request('sbo.case.save',{case:{...c,title:'A'}}));assert.equal(a.write,true);const committed=JSON.parse(a.payload);const b=applyCommand(committed,request('sbo.case.save',{case:{...c,title:'B'}},'op-2'));assert.equal(b.status,409);assert.equal(committed.cases[0].title,'A');});
test('ambiguous transport retry with same operation is idempotent',()=>{const r=request('sbo.case.save',{case:c});const first=applyCommand(base(),r);const repeated=applyCommand(JSON.parse(first.payload),r);assert.equal(repeated.write,false);assert.equal(repeated.response.workspace.cases[0].version,2);assert.equal(repeated.response.workspace.audit.length,1);});
test('idempotency key reuse with different content is rejected',()=>{const a=applyCommand(base(),request('sbo.case.save',{case:c}));assert.equal(applyCommand(JSON.parse(a.payload),request('sbo.case.save',{case:{...c,title:'Changed'}})).response.error.code,'IDEMPOTENCY_CONFLICT');});
test('shared access cannot self-approve or inject approval via save',()=>{assert.equal(applyCommand(base(),request('sbo.coe.decide',{caseId:'C1'})).status,403);const result=applyCommand(base(),request('sbo.case.save',{case:{...c,status:'approved',decisions:[{role:'CoE'}],identityVerified:true}}));const saved=JSON.parse(result.payload).cases[0];assert.equal(saved.status,'draft');assert.deepEqual(saved.decisions,[]);assert.equal(saved.identityVerified,undefined);});
test('malformed arrays and unknown anchors fail before mutation',()=>{for(const changed of [{...c,signals:{}},{...c,signals:[{skillIds:null}]},{...c,requirements:[{...req,target:5}]}]){assert.equal(applyCommand(base(),request('sbo.case.save',{case:changed})).write,false);}});
test('original input is immutable',()=>{const w=base();const copy=structuredClone(w);applyCommand(w,request('sbo.case.save',{case:{...c,title:'Changed'}}));assert.deepEqual(w,copy);});
test('agent start blocked until integration enabled',()=>{const w=base();delete w.runtimeCapabilities;assert.equal(applyCommand(w,request('sbo.profile.draft.start',{caseId:'C1'})).status,503);});
test('active run exclusion and interrupted result cannot commit',()=>{const first=applyCommand(base(),request('sbo.profile.draft.start',{caseId:'C1'}));const w=JSON.parse(first.payload);assert.equal(applyCommand(w,request('sbo.profile.draft.start',{caseId:'C1'},'op-2',2)).status,409);const stopped=applyCommand(w,request('sbo.run.interrupt',{runId:'op-1'},'op-3',2));assert.equal(completeRun(JSON.parse(stopped.payload),'op-1',{valid:true,result:{}}).write,false);});
test('stale run adoption cannot overwrite later SME work',()=>{const w=base();w.runs.push({id:'run',caseId:'C1',inputVersion:0,status:'succeeded',result:{requirements:[]}});assert.equal(applyCommand(w,request('sbo.run.adopt',{runId:'run'})).status,409);});
const prepared=()=>prepareMapping(base(),{id:'run',inputCase:c,inputVersion:1});
const answer=()=>({requirements:[{skillId:'S1',identityHash:'canonical-1',canonicalName:skill.name,section:'core',target:2,rationale:'Verification is explicitly required',task:'Verify evidence',evidenceSection:'purpose',evidenceQuote:'Verify evidence against requirements',critical:true}],questions:[],residuals:[]});
test('canonical binding rejects neighbouring ID/name/hash mismatches',()=>{for(const field of ['skillId','identityHash','canonicalName']){const a=answer();a.requirements[0][field]='wrong';assert.equal(validateMapping(a,prepared()).valid,false);}});
test('fabricated or wrong-section evidence is rejected',()=>{const a=answer();a.requirements[0].evidenceSection='knowledge';assert.equal(validateMapping(a,prepared()).valid,false);});
test('valid structural output remains subject to SME semantic review',()=>{const r=validateMapping(answer(),prepared());assert.equal(r.valid,true);assert.equal(r.quality,'structurally_valid_needs_sme_review');assert.equal(r.result.requirements[0].skillId,'S1');});
test('no forced profile quota and no invented future entries',()=>{const r=validateMapping({requirements:[],questions:['Which evidence is missing?'],residuals:['Insufficient source evidence']},prepared());assert.equal(r.valid,true);assert.equal(r.quality,'partial_with_residuals');});
test('duplicate review event changes case once',()=>{const one=applyCommand(base(),request('sbo.review.trigger',{caseId:'C1',eventId:'event'}));const two=applyCommand(JSON.parse(one.payload),request('sbo.review.trigger',{caseId:'C1',eventId:'event'},'op-2',2));assert.equal(JSON.parse(two.payload).cases[0].version,2);});
test('shared access cannot store individual assessments without subject-level identity',()=>{const person={id:'A1',personRef:'EX-P1',skillId:'S1',task:req.task,kind:'self',current:2,reason:'Synthetic observed example',assessedBy:'EX-P1',assessedAt:'2026-11-23',profileVersion:1,status:'draft'};const r=applyCommand(base(),request('sbo.case.save',{case:{...c,individualAssessments:[person]}}));assert.equal(r.status,403);assert.equal(r.response.error.code,'IDENTITY_REQUIRED');});
test('worker claim pins input sources and excludes another claim',()=>{const queued=applyCommand(base(),request('sbo.profile.draft.start',{caseId:'C1'}));const claimed=claimNextRun(JSON.parse(queued.payload),'2026-11-23T10:00:00Z');assert.equal(claimed.runId,'op-1');const w=JSON.parse(claimed.payload);assert.equal(w.runs[0].status,'running');assert.equal(w.runs[0].leaseUntil,'2026-11-23T10:04:00.000Z');assert.equal(claimNextRun(w,'2026-11-23T10:01:00Z').write,false);});
test('expired lease becomes explicit timeout, never a synthetic success',()=>{const w=base();w.runs.push({id:'run',status:'running',leaseUntil:'2026-11-23T09:00:00Z'});const expired=claimNextRun(w,'2026-11-23T10:00:00Z');assert.equal(expired.runId,null);assert.equal(JSON.parse(expired.payload).runs[0].status,'timed_out');assert.equal(completeRun(JSON.parse(expired.payload),'run',{valid:true,result:{}}).write,false);});

test('gateway failures stay distinct from invalid model output',()=>{const w=base();w.runs.push({id:'run',status:'running'});const result=JSON.parse(completeRun(w,'run',{valid:false,errors:['GATEWAY_ERROR']}).payload).runs[0];assert.equal(result.status,'failed');assert.equal(result.quality,'incomplete');assert.equal(result.stage,'Gateway request failed');});

test('one JSON code fence is accepted but surrounding prose is rejected',()=>{const fenced='```json\n'+JSON.stringify(answer())+'\n```';assert.equal(validateMapping(fenced,prepared()).valid,true);assert.equal(validateMapping('Here is a suggestion: '+fenced,prepared()).valid,false);});

test('refinement sends answered facts only and preserves a second task for the same skill',()=>{
 const inputCase={...c,requirements:[req,{...req,id:'R2',task:'Review exceptions'}],clarifications:[
 {id:'A',state:'answered',text:'Which evidence?',answer:'Verify original records',affectedRequirementIds:['R1']},
 {id:'P',state:'parked',text:'When?',answer:'Do not treat as evidence',affectedRequirementIds:['R2']}]};
 const p=prepareMapping(base(),{id:'review',operation:'sbo.profile.refine.start',inputCase});
 const context=JSON.parse(p.messages[1].content).reviewContext;
 assert.equal(context.clarifications[0].answer,'Verify original records');
 assert.equal(context.clarifications[1].answer,undefined);
 assert.deepEqual(context.requirements.map(r=>r.affected),[true,false]);
 const validated=validateMapping(answer(),p);
 assert.equal(validated.quality,'partial_with_residuals');
 assert.equal(validated.result.requirements.length,2);
 assert.equal(validated.result.requirements[0].id,'R2');
});
