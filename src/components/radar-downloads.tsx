'use client';
import {useState} from 'react';
import {csvReport,htmlReport,libraryRows,signalRows} from '@/lib/radar-reports.mjs';
import type {Case,Signal,Workspace,Response,LibraryRadar} from '@/lib/sbo-types';

function download(format:string,title:string,note:string,rows:Record<string,unknown>[],axis:string,metric:string){
 if(!rows.length)throw Error('No matching records');
 const html=format==='html';
 const file=new Blob([html?htmlReport(title,note,rows,axis,metric):csvReport(rows)],{type:html?'text/html;charset=utf-8':'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(file),a=document.createElement('a');
 a.href=url;a.download=title.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-'+new Date().toISOString().slice(0,10)+'.'+format;
 a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}

export function RadarDownloads({workspace,current,signals,kind,metric,note}:{workspace:Workspace;current:Case;signals:Signal[];kind?:string;metric?:string;note:string}){
 const [mode,setMode]=useState('heatmap');
 const [scope,setScope]=useState('role'),[score,setScore]=useState('Urgency');
 const axis=kind||scope,measure=metric?metric[0].toUpperCase()+metric.slice(1):score;
 function save(format:string){
  const portfolio=mode==='portfolio';
  const rows:Record<string,unknown>[]=portfolio?workspace.cases.filter(c=>!c.archivedAt).flatMap(c=>signalRows(workspace,c,c.signals,axis)):signalRows(workspace,current,signals,axis);
  if(mode==='radar'){
   const radar=signals.map(s=>signalRows(workspace,current,[s],axis)[0] as Record<string,unknown>).map(r=>({
    Case:r.Case,Version:r.Version,Signal:r.Signal,Skill:r.Skill,ID:r.ID,Region:r.Region,Horizon:r.Horizon,
    Urgency:r['Radar urgency'],Confidence:r.Confidence,Task:r.Task,Accountability:r.Accountability,
    Applicability:r.Applicability,Basis:r.Basis,Source:r.Source,Date:r.Date,Excerpt:r.Excerpt,Status:r.Status
   }));
   download(format,'Trend radar - case',note+' · '+current.title+' · Observed horizons only. Urgency 1–5.',radar,'Horizon','Urgency');
   return;
  }
  download(format,'Emerging skills - '+axis+' - '+measure,(portfolio?'All saved cases · excludes archived cases and unsaved edits':note+' · '+current.title)+'. Scores 1–5. Blank scores have no scoped estimate. Radar urgency is a separate overall estimate.',rows,'Scope',measure);
 }
 return <div className="radar-export"><select aria-label="Report type" value={mode} onChange={e=>setMode(e.target.value)}><option value="heatmap">Emerging skills · case</option><option value="radar">Trend radar · case</option>{!note.startsWith('Review proposal')&&<option value="portfolio">Heatmap · all saved cases</option>}</select>
 {mode!=="radar"&&!kind&&<select aria-label="Report scope" value={scope} onChange={e=>setScope(e.target.value)}><option value="role">Job roles</option><option value="business">Business areas</option></select>}
 {mode!=="radar"&&!metric&&<select aria-label="Report metric" value={score} onChange={e=>setScore(e.target.value)}>{['Urgency','Impact','Relevance'].map(v=><option key={v}>{v}</option>)}</select>}
 {['html','csv'].map(f=><button type="button" className="secondary" key={f} disabled={mode==='portfolio'?!workspace.cases.some(c=>!c.archivedAt&&c.signals.length):!signals.length} onClick={()=>save(f)}>↓ {f.toUpperCase()}</button>)}</div>
}

export function LibraryDownloads({workspace,onRead,query,filter}:{workspace:Workspace;onRead:(op:string,p:Record<string,unknown>)=>Promise<Response>;query:string;filter:string}){
 const [status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 async function save(format:string){
  setBusy(true);
  try{
   const rows:ReturnType<typeof libraryRows>=[],seen=new Set<string>();
   let total=-1,meta:LibraryRadar|undefined;
   for(let page=0;page===0||seen.size<total;page++){
    setStatus('Collecting page '+(page+1)+'…');
    const {radar}=await onRead('sbo.knowledge.radar.read',{query,disposition:filter,page});
    if(!radar||radar.page!==page||radar.knowledgeId!==workspace.knowledgeSummary?.id||(page&&radar.total!==total))throw Error('Research package changed. Refresh and retry.');
    total=radar.total;meta=radar;
    if(!total)throw Error('No matching skills.');
    if(!radar.coverage.length)throw Error('Missing page. Retry the export.');
    for(const r of radar.coverage){if(seen.has(r.skill_id))throw Error('Duplicate skill. Refresh and retry.');seen.add(r.skill_id)}
    rows.push(...libraryRows(radar,workspace.skills));
   }
   if(seen.size!==total)throw Error('Incomplete report.');
   download(format,'Trend radar',total+' skills · 12 / 24 / 60 months · '+(filter||'All coverage states')+' · '+(query||'All skills')+'. Screening does not establish local demand. '+(meta?.limitations||[]).join(' '),rows,'Months','Priority');
   setStatus(total+' skills · '+rows.length+' horizon records');
  }catch(e){setStatus(e instanceof Error?e.message:'Export failed. Retry.')}finally{setBusy(false)}
 }
 return <div className="radar-export"><strong>Trend radar · all matching pages</strong>{['html','csv'].map(f=><button type="button" className="secondary" disabled={busy} key={f} onClick={()=>save(f)}>↓ {f.toUpperCase()}</button>)}<small role="status">{status}</small></div>
}
