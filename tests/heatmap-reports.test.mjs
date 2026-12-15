import test from 'node:test';
import assert from 'node:assert/strict';
import {heatmapRequest,mergeHeatmap} from '../n8n/sbo-heatmap.mjs';
import {htmlReport,csvReport,libraryRows,signalRows} from '../src/lib/radar-reports.mjs';
const role={id:'R',title:'Developer'};
const workspace={skills:[],roles:[role],runs:[{id:'run',operation:'sbo.trend.scan.start',updatedAt:new Date().toISOString(),inputCase:{roleId:'R',unit:'Team'}}]};
const draft=()=>({runId:'run',validated:{valid:true,result:{residuals:[],signals:[{id:'a',title:'<script>alert(1)</script>',skillIds:[],urgencyScore:5,scopeImpacts:[{kind:'role',id:'R',impact:4,relevance:3},{kind:'business',id:'Team',impact:null,relevance:4}]}]}}});
const response=cells=>({choices:[{message:{content:JSON.stringify({cells})}}]});
test('heatmap joins by key, keeps unknowns and does not substitute radar urgency',()=>{
 const v=draft(),request=heatmapRequest(v,workspace);
 assert.equal(request.review,true);
 assert.equal(heatmapRequest(v,workspace,Date.now()+360000).review,false);
 const result=mergeHeatmap(v,response([{key:'0-1',urgency:5,action:'Check'},{key:'0-0',urgency:2,action:'Explore'}])).validated.result;
 assert.deepEqual(result.signals[0].scopeImpacts.map(x=>x.urgency),[2,null]);
 assert.equal(result.signals[0].urgencyScore,5);
});
test('unavailable or duplicate second pass preserves validated evidence atomically',()=>{
 const c={key:'0-0',action:'Check',urgency:2};
 for(const res of [null,response([c,c]),response([c]),response([c,{...c,key:'0-1',urgency:6}])]){
  const result=mergeHeatmap(draft(),res).validated.result;
  assert.deepEqual(result.signals,draft().validated.result.signals);assert.equal(result.residuals.length,1);
 }
});
test('HTML escapes text and CSV quotes delimiters and formula-like input',()=>{
 const rows=signalRows(workspace,{title:'=SUM(1;2)'},draft().validated.result.signals,'role');
 assert.equal(rows[0].Urgency,null);
 assert.ok(csvReport(rows).includes('"\'=SUM(1;2)"'));
 assert.ok(!htmlReport('Report','',rows,'Scope','Urgency').includes('<script>'));
});
test('all three horizons retained without inventing evidence',()=>{
 const rows=libraryRows({scope:{geography:['EU']},coverage:[{skill_id:'DEKRA-SK-0002',skill_name:'A'}],cells:[{skill_id:'DEKRA-SK-0002',months:24,priority:'HIGH'}],trends:[],links:[],evidence:[]},[{id:'DEKRA-SK-0002',category:'Functional'}]);
 assert.deepEqual(rows.map(r=>r.Priority),['UNKNOWN','HIGH','UNKNOWN']);assert.equal(rows[0].ID,'F-SK-0002');
});
