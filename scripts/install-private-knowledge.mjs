import fs from 'node:fs/promises';
import {knowledgeSummary} from '../src/lib/knowledge-contract.mjs';
import {importHash} from '../src/lib/bulk-import.mjs';
import {api} from './n8n-client.mjs';
import {readAllRows} from './data-table-pages.mjs';
const config=JSON.parse(await fs.readFile('.local/deployment.json','utf8')),knowledge=JSON.parse(await fs.readFile('.local/langdock-knowledge.json','utf8'));
if(!config.knowledgeTableId)throw new Error('Provision the isolated knowledge table first');
const table=await api('/data-tables/'+config.knowledgeTableId);if(table.name!=='Skill Design Studio knowledge dekra v1')throw new Error('Unexpected knowledge table');
const existing=await readAllRows(config.knowledgeTableId,api);const keys=new Set(existing.map(r=>r.workspace));
const parts=[...Object.entries(knowledge.profiles).map(([id,p])=>({workspace:knowledge.id+':profile:'+id,revision:1,payload:JSON.stringify({profiles:{[id]:p}})})),{workspace:knowledge.id+':radar',revision:1,payload:JSON.stringify({radar:knowledge.radar})}].filter(p=>!keys.has(p.workspace));
for(let i=0;i<parts.length;i+=50)await api('/data-tables/'+config.knowledgeTableId+'/rows','POST',{data:parts.slice(i,i+50)});
for(let attempt=0;attempt<3;attempt++){
 const rows=await api('/data-tables/'+config.tableId+'/rows?limit=2');if(rows.data.length!==1||rows.data[0].workspace!=='main')throw new Error('Unexpected workspace');
 const row=rows.data[0],w=JSON.parse(row.payload);
 if(importHash(w.skills.filter(s=>!s.importBatchId).map(s=>[s.id,s.name,s.definition,s.anchors]))!==knowledge.studioCatalogueHash)throw new Error('Current source catalogue differs from reconciliation snapshot');
 if(w.organization&&w.organization.id!==knowledge.organizationId)throw new Error('Organisation mismatch');
 if(w.runs.some(r=>['queued','running'].includes(r.status)))throw new Error('Wait for analyses to finish before changing the knowledge binding');
 if(w.knowledge?.id===knowledge.id&&w.knowledge.summary){console.log('Separated knowledge package already installed.');break;}
 const original=JSON.stringify({skills:w.skills,roles:w.roles,cases:w.cases});
 await fs.writeFile('.local/workspace-before-knowledge.json',row.payload);
 w.organization={id:'dekra',label:'DEKRA'};const installedAt=w.knowledge?.installedAt||new Date().toISOString();w.knowledge={id:knowledge.id,installedAt,summary:knowledgeSummary({knowledge:{...knowledge,installedAt}}),researchScope:knowledge.radar.scope,researchHints:knowledge.radar.links};w.revision++;
 await api('/data-tables/'+config.tableId+'/rows/update','PATCH',{filter:{type:'and',filters:[{columnName:'workspace',condition:'eq',value:'main'},{columnName:'revision',condition:'eq',value:row.revision}]},data:{revision:w.revision,payload:JSON.stringify(w)}});
 const check=JSON.parse((await api('/data-tables/'+config.tableId+'/rows?limit=1')).data[0].payload);
 if(check.knowledge?.id!==knowledge.id){if(attempt===2)throw new Error('Knowledge installation conflicted');continue;}
 if(original!==JSON.stringify({skills:check.skills,roles:check.roles,cases:check.cases}))throw new Error('Business/source data changed during installation; inspect backup');
 console.log(JSON.stringify({organizationId:check.organization.id,packageId:knowledge.id,profiles:Object.keys(knowledge.profiles).length,sourceAndCasesPreserved:true}));break;
}
