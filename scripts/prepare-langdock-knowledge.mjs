import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import Papa from 'papaparse';
import {importHash} from '../src/lib/bulk-import.mjs';
const root=process.argv[2];if(!root)throw new Error('Provide the private DEKRA outputs folder.');
const source=JSON.parse(await fs.readFile('.local/source-workspace.json','utf8'));
const base=path.join(root,'DEKRA_HRBP_Mapping_Agent_2026_11_30/Deployment/02_Knowledge');
const digest=x=>crypto.createHash('sha256').update(x).digest('hex');
const manifest=[];
async function text(file){const value=await fs.readFile(file,'utf8');manifest.push({file:path.basename(file),sha256:digest(value)});return value;}
async function csv(name){const parsed=Papa.parse(await text(path.join(base,name)),{header:true,delimiter:';',skipEmptyLines:true});if(parsed.errors.length)throw new Error(name+': invalid CSV');return parsed.data;}
const canonical=await csv('DEKRA_Skill_Competency_Catalogue_v2_0.csv'),sourceRoles=[...await csv('DEKRA_Group_1_JRD_List.csv'),...await csv('DEKRA_Group_2_JRD_List.csv')];
const equal=(a,b)=>a===b,skills=new Map(source.skills.map(s=>[s.id,s]));
const matched=new Set(canonical.filter(r=>{const s=skills.get(r.capability_id);return s&&equal(s.name,r.name)&&equal(s.category,r.category)&&equal(s.definition,r.definition)&&s.anchors.every((a,i)=>equal(a,r['level_'+(i+1)]));}).map(r=>r.capability_id));
const unresolved=canonical.filter(r=>!matched.has(r.capability_id)).map(r=>({id:r.capability_id,reason:'Identity, definition, category or own anchors differ; held for review.'}));
const roleMap=new Map();for(const r of sourceRoles){const target=source.roles.find(s=>s.id===r.role_id.replace(/-(0+)(\d+)/,'-$2'));if(target&&target.title===r['Global Job Role Title']&&target.purpose===r['Role Purpose']&&target.knowledge===r['Know-How & Collaboration']&&target.problemSolving===r['Problem Solving']&&target.accountability===r['Accountability & Impact'])roleMap.set(r.role_id,target);}
const rows=await csv('DEKRA_Role_Skill_Proposals_v1_4_29_P1.csv'),questions=await csv('DEKRA_Role_Clarification_Queue_v1_4_29_P1.csv');
const sections={'Role Purpose':'purpose','Know-How & Collaboration':'knowledge','Problem Solving':'problemSolving','Accountability & Impact':'accountability'};
const profiles={},heldProfiles=[];
for(const [id,role] of roleMap){const selected=rows.filter(r=>r.role_id===id&&r.record_type==='CURRENT');const req=[];for(const r of selected){const section=sections[r.source_section],level=Number(r.proficiency_level),s=skills.get(r.capability_id);if(!matched.has(r.capability_id)||!section||!role[section].includes(r.exact_source_quote)||!s?.anchors[level-1])break;req.push({id:'P1-'+id+'-'+r.item_order,skillId:s.id,section:'core',target:level,rationale:r.condition||'Prepared estimate requires SME clarification.',task:r.application,evidence:role.sourceRef+' / '+r.source_section+': '+r.exact_source_quote,critical:false,future:false,jrdChange:false,estimateState:'ESTIMATED_NOT_REVIEWED'});}
 if(!selected.length||req.length!==selected.length){heldProfiles.push(id);continue;}
 profiles[role.id]={sourceRoleId:id,requirements:req,questions:questions.filter(q=>q.role_id===id).map((q,i)=>({id:'P1Q-'+id+'-'+i,text:q.question,skillIds:matched.has(q.capability_id)?[q.capability_id]:[]}))};}
const radar=JSON.parse(await text(path.join(root,'DEKRA_Radar_Screening_2026_12_01/Integrated_Exports/DEKRA_Radar_FULL.json')));
const k={id:'dekra-langdock-P1-radar1.2-'+digest(JSON.stringify(manifest)).slice(0,12),organizationId:'dekra',studioCatalogueHash:importHash(source.skills.map(s=>[s.id,s.name,s.definition,s.anchors])),manifest,profiles,reconciliation:{sourceConcepts:source.skills.length,packageConcepts:canonical.length,exactMatches:matched.size,unresolved,studioOnly:source.skills.filter(s=>!canonical.some(r=>r.capability_id===s.id)).map(s=>s.id),rolesMatched:roleMap.size,profilesReady:Object.keys(profiles).length,heldProfiles},radar:{scope:radar.scope,assessed:135,status:radar.status,coverage:radar.coverage.ledger.map(r=>({...r,mappingStatus:matched.has(r.skill_id)?'EXACT':'HELD_IDENTITY_DIFFERENCE'})),screening:radar.screening_records,links:radar.skill_links.filter(l=>matched.has(l.skill_id)),cells:radar.horizon_cells,trends:radar.trends,evidence:radar.evidence,limitations:radar.limitations}};
await fs.writeFile('.local/langdock-knowledge.json',JSON.stringify(k));await fs.writeFile('.local/langdock-reconciliation.json',JSON.stringify(k.reconciliation,null,2));console.log(JSON.stringify({id:k.id,...k.reconciliation,radarCells:k.radar.cells.length}));
