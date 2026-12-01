import {importHash} from './bulk-import.mjs';
export const governance = {profileValidation:'HRBP',profileApproval:'Business SME lead',cataloguePublication:'CoE'};
export function binding(w,c){return {organizationId:w.organization?.id||'dekra',roleId:c.roleId,profileVersion:c.version,profileHash:importHash(c.requirements),catalogueHash:importHash(w.skills.map(s=>[s.id,s.name,s.definition,s.anchors])),knowledgeId:w.knowledge?.id||null};}
export function matchesBinding(w,c,b){return !!b&&JSON.stringify(binding(w,c))===JSON.stringify(b);}
export function knowledgeSummary(w){const k=w.knowledge;return k?.summary|| (k?{id:k.id,installedAt:k.installedAt,manifest:k.manifest,reconciliation:k.reconciliation,profileCount:Object.keys(k.profiles).length,radar:{assessed:k.radar.coverage.filter(c=>c.research_status==='RESEARCHED').length,total:k.radar.coverage.length,status:'PARTIAL'},governance}:null);}
export function profilePackage(w,roleId){const p=w.knowledge?.profiles?.[roleId];return p?{...p,knowledgeId:w.knowledge.id,organizationId:w.organization.id}:null;}
export function impactedRequirements(c,skillId){return c.requirements.filter(r=>r.skillId===skillId).map(r=>r.id);}
