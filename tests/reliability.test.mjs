import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeCaseDraft} from '../src/lib/sbo-merge.mjs';

test('merge preserves independent evolution, clarifications and assessment edits',()=>{
 const base={title:'Old',version:1,individualAssessments:[]};
 const local={...base,individualAssessments:[{personRef:'Example'}],clarifications:['Q'],evolution:{status:'draft'}};
 const remote={...base,title:'Updated',version:2};
 const {merged,conflicts}=mergeCaseDraft(base,local,remote);
 assert.deepEqual(conflicts,[]);
 assert.equal(merged.version,2);
 assert.equal(merged.title,'Updated');
 for(const k of ['individualAssessments','clarifications','evolution'])assert.deepEqual(merged[k],local[k]);
});
test('competing assessment edits require explicit selection',()=>{
 const base={individualAssessments:[]};
 const a={individualAssessments:[1]},b={individualAssessments:[2]};
 assert.equal(mergeCaseDraft(base,a,b).conflicts.length,1);
 for(const [choice,expected] of [['local',a],['remote',b]]){
  const result=mergeCaseDraft(base,a,b,{individualAssessments:choice});
  assert.equal(result.conflicts.length,0);
  assert.deepEqual(result.merged.individualAssessments,expected.individualAssessments);
 }
});
