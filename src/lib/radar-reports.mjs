import {skillLabel,publicText} from './skill-label.mjs';

const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
function csvField(value){
 let text=String(value??'').replace(/\0/g,'');
 if(/^\s*[=+@-]|^[\t\r\n]/.test(text))text="'"+text;
 return '"'+text.replaceAll('"','""')+'"';
}
export function csvReport(rows){
 if(!rows.length)throw Error('No matching records');
 const keys=Object.keys(rows[0]);
 return '\uFEFF'+[keys,...rows.map(row=>keys.map(k=>row[k]))].map(row=>row.map(csvField).join(';')).join('\r\n');
}
export function htmlReport(title,note,rows,axis,metric){
 const groups=new Map(),columns=[...new Set(rows.map(r=>r[axis]))];
 for(const row of rows){
   const key=JSON.stringify([row.Skill,row.Region,row.Case,row.Signal,row.ID]);
   if(!groups.has(key))groups.set(key,{row,cells:new Map()});
   groups.get(key).cells.set(row[axis],row[metric]);
 }
 const th=x=>'<th scope="col">'+escapeHtml(x)+'</th>';
 const td=x=>'<td>'+escapeHtml(x??'—')+'</td>';
 const matrix=[...groups.values()].map(({row,cells})=>'<tr><th scope="row">'+escapeHtml(row.Skill)+'<small>'+escapeHtml([row.Case,row.Region,row.Horizon].filter(Boolean).join(' · '))+'</small></th>'+columns.map(c=>{
   const value=cells.get(c),level=({HIGH:5,MEDIUM:3,WATCH:2,LOW:1})[value]??Number(value);
   return '<td class="v'+(Number.isInteger(level)&&level>=1&&level<=5?level:0)+'">'+escapeHtml(value??'—')+'</td>';
 }).join('')+'</tr>').join('');
 const keys=Object.keys(rows[0]);
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><title>'+escapeHtml(title)+'</title><style>body{font:15px/1.45 Arial;color:#252321;margin:4%}header{border-top:6px solid #ff6428;padding-top:1em}div{overflow:auto;max-height:70vh}table{border-spacing:3px;width:100%;font-size:13px}th,td{padding:9px;background:#f4f1ed;text-align:left;min-width:110px;max-width:380px;overflow-wrap:anywhere}th{position:sticky;top:0;background:#292725;color:white}tbody th{left:0;top:auto;background:#ede8e4;color:#242424;min-width:200px}small{display:block;font-weight:400}thead th:first-child{left:0;z-index:2}td[class]{text-align:center;font-weight:bold}.v1{background:#ffeadc}.v2{background:#ffc9a9}.v3{background:#ff9e67}.v4{background:#ed702f}.v5{background:#92340e;color:white}@media print{div{max-height:none;overflow:visible}th,td{min-width:0!important;font-size:9px;padding:2px}tr{break-inside:avoid}}</style><header>eraneos · SKILL DESIGN STUDIO · '+new Date().toISOString().slice(0,10)+'</header><h1>'+escapeHtml(title)+'</h1><p>'+escapeHtml(note)+'</p><h2>'+escapeHtml(metric)+'</h2><p>— Unknown or outside scope. Darker shades indicate higher priority or scores. Estimates require review.</p><div><table><thead><tr>'+th('Skill')+columns.map(th).join('')+'</tr></thead><tbody>'+matrix+'</tbody></table></div><h2>Evidence & decisions · '+rows.length+' records</h2><div><table><thead><tr>'+keys.map(th).join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+keys.map(k=>td(r[k])).join('')+'</tr>').join('')+'</tbody></table></div></html>';
}
export function signalRows(workspace,c,signals,kind){
 return signals.flatMap(s=>{
  const skill=workspace.skills.find(k=>k.id===s.skillIds[0]);
  const scopes=(s.scopeImpacts||[]).filter(x=>x.kind===kind);
  return (scopes.length?scopes:[null]).map(x=>({
   Case:c.title,Version:c.version,Signal:s.id,Skill:s.proposedSkill?.name||skill?.name||s.title,ID:skill?skillLabel(skill.id,skill.category):'',
   Region:s.region||'Unrecorded',Horizon:s.horizon,Scope:x?(kind==='role'?workspace.roles.find(r=>r.id===x.id)?.title||x.id:x.id):'Unscoped',
   Relevance:x?.relevance??null,Impact:x?.impact??null,Urgency:x?.urgency??null,Confidence:s.confidenceScore??null,
   'Radar urgency':s.urgencyScore??null,Action:x?.action||s.recommendedAction,Reason:x?.reason,Task:s.taskChange,Accountability:s.humanResponsibility,
   Basis:s.evidenceType||s.status,Applicability:s.applicability,Excerpt:s.evidenceQuote,Source:s.sourceUrl,Date:s.sourceDate,Status:s.status
  }));
 });
}
export function libraryRows(radar,skills){
 return radar.coverage.flatMap(r=>[12,24,60].map(month=>{
  const skill=skills.find(s=>s.id===r.skill_id),cell=radar.cells.find(c=>c.skill_id===r.skill_id&&c.months===month);
  const links=radar.links.filter(l=>l.skill_id===r.skill_id&&cell?.trend_ids?.includes(l.trend_id));
  const evidence=new Set(links.flatMap(l=>l.evidence_ids));
  return {Skill:r.skill_name,ID:skillLabel(r.skill_id,skill?.category),Region:radar.scope.geography.join(' / '),Months:month,Priority:cell?.priority??'UNKNOWN',
   Coverage:r.research_status,Mapping:r.mappingStatus,Reason:publicText(r.reason,skills),Date:cell?.target_date,Strength:cell?.evidence_strength,
   Assumptions:cell?.assumptions?.join(' | '),Trends:radar.trends.filter(t=>cell?.trend_ids?.includes(t.trend_id)).map(t=>t.trend_name).join(' | '),
   Sources:radar.evidence.filter(e=>evidence.has(e.evidence_id)).map(e=>e.title+' '+e.url).join(' | '),Package:radar.knowledgeId};
 }));
}
