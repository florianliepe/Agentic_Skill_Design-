import {binding,matchesBinding,profilePackage} from '../src/lib/knowledge-contract.mjs';
export function knowledgeCommand(w,op,p,actor,now){
 const c=w.cases.find(c=>c.id===p.caseId),fail=message=>({error:message});
 if(!c||p.caseVersion!==c.version)return fail('Refresh this exact case before applying a prepared profile or clarification.');
 if(c.archivedAt||w.runs.some(r=>r.caseId===c.id&&['queued','running'].includes(r.status)))return fail('Restore the case and finish its active analysis first.');
 if(op==='sbo.knowledge.profile.apply'){
  const pack=profilePackage(w,c.roleId);if(!pack)return fail('No reconciled source proposal exists for this role.');
  if(p.knowledgeId!==w.knowledge.id||c.requirements.length)return fail('Prepared proposals can initialise an empty saved profile only; existing work is preserved.');
  w.history=[...(w.history||[]),{caseId:c.id,version:c.version,snapshot:JSON.parse(JSON.stringify(c))}];
  c.requirements=JSON.parse(JSON.stringify(pack.requirements));c.preparedProfile={knowledgeId:w.knowledge.id,sourceRoleId:pack.sourceRoleId,status:'ESTIMATED_NOT_REVIEWED'};
  c.clarifications=pack.questions.map(q=>{const linked=c.requirements.filter(r=>q.skillIds.includes(r.skillId)).map(r=>r.id);return {...q,state:'open',answer:'',scope:linked.length?'linked_requirements':'role_scope',affectedRequirementIds:linked.length?linked:c.requirements.map(r=>r.id)};});
 }else{
  if(!matchesBinding(w,c,p.binding))return fail('The profile or knowledge version changed. Review the question against the latest profile.');
  const q=c.clarifications?.find(q=>q.id===p.questionId);if(!q||!['answered','parked'].includes(p.state)||typeof p.answer!=='string'||p.answer.trim().length<12||p.answer.length>4000)return fail('Answer or park an existing question with a concrete reason.');
  w.history=[...(w.history||[]),{caseId:c.id,version:c.version,snapshot:JSON.parse(JSON.stringify(c))}];
  q.state=p.state;q.answer=p.answer;q.actor=actor;q.at=now;q.sourceBinding=p.binding;
  q.whatChanged=p.state==='parked'?'Question parked; estimates remain unresolved.':'SME fact recorded; linked requirements need review. No target level was changed automatically.';
  for(const r of c.requirements.filter(r=>q.affectedRequirementIds.includes(r.id)))r.reviewState='needs_review';
 }
 c.version++;c.updatedAt=now;c.status='draft';c.decisions=[];
 return {caseId:c.id,version:c.version,binding:binding(w,c)};
}
