import test from 'node:test';
import assert from 'node:assert/strict';
import {persistBcsBatch,assertBcsProductionGate} from './d1-adapter.mjs';

const file='data/bcs_db/dataset/bcs_preliminary_question_bank.json';
const summary={scope:'bcs-only',sourceFiles:[file],examCount:41,subjectCount:10,total:5350,stats:{total:5350,create:5337,merge:1,review:12}};
const approval={enabled:true,includeBangla:true,confirmation:'IMPORT-BCS-DATASET-5350',dryRunSummary:summary};
function fakeDb(existing=null){
 const calls=[];
 return {calls,prepare(sql){return {sql,bind(...args){return {sql,args,first:async()=>existing,run:async()=>{calls.push({sql,args});return {success:true}}}}}},async batch(items){calls.push(...items);return items.map(()=>({success:true}))}};
}
const results=Array.from({length:5350},(_,i)=>{const record={id:'q_'+i.toString(16).padStart(64,'0'),question:'Q '+i,options:{A:'a',B:'b',C:'c',D:'d'},answer:i===0?'':'A',subjectId:'bn',questionImages:[],examHistory:[],sourceRefs:[]};return i<5337?{action:'create',record}:i===5337?{action:'merge',record}:{action:'review',record,reasons:['answer_missing'],source:{type:'bcs_dataset',file,sourceId:String(i+1)}};});

test('requires the complete merged dataset and explicit inclusion of Bangla',()=>{
 assert.equal(assertBcsProductionGate({sourceFiles:[file],approval}),true);
 assert.throws(()=>assertBcsProductionGate({sourceFiles:[file],approval:{...approval,enabled:false}}),/disabled/);
 assert.throws(()=>assertBcsProductionGate({sourceFiles:[file],approval:{...approval,includeBangla:false}}),/including Bangla/);
 assert.throws(()=>assertBcsProductionGate({sourceFiles:[file],approval:{...approval,confirmation:''}}),/confirmation/);
 assert.throws(()=>assertBcsProductionGate({sourceFiles:['data/bcs_db/10th_bcs.json'],approval}),/single canonical/);
 assert.throws(()=>assertBcsProductionGate({sourceFiles:[file],approval:{...approval,dryRunSummary:{...summary,total:4342}}}),/all 41 exams/);
});

test('persists only the complete dataset into isolated universal tables',async()=>{
 const db=fakeDb();
 const result=await persistBcsBatch(db,{batchId:'bcs-dataset-5350',sourceFiles:[file],approval,now:'2026-12-27T00:00:00.000Z',results});
 assert.deepEqual(result,{batchId:'bcs-dataset-5350',scope:'bcs-only',total:5350,create:5337,merge:1,review:12});
 assert.equal(db.calls.length,5352);
 assert.match(db.calls[0].sql,/universal_import_batches/);
 assert.equal(db.calls.filter(x=>/universal_questions/.test(x.sql)).length,5338);
 const firstQuestion=db.calls.find(x=>/INSERT INTO universal_questions/.test(x.sql));
 assert.equal(JSON.parse(firstQuestion.args[2]).answer,'');
 assert.equal(JSON.parse(firstQuestion.args[2]).status,'draft');
 assert.equal(db.calls.filter(x=>/universal_review_queue/.test(x.sql)).length,12);
 assert.match(db.calls.at(-1).sql,/UPDATE universal_import_batches/);
 assert.ok(db.calls.every(x=>!/content_questions|content_answers|dashboard_question_items/.test(x.sql)));
});

test('rejects partial dataset and count mismatch before writes',async()=>{
 const db=fakeDb();
 await assert.rejects(()=>persistBcsBatch(db,{batchId:'partial',sourceFiles:[file],approval,results:results.slice(0,100)}),/complete 5,350/);
 assert.equal(db.calls.length,0);
 const mismatch={...approval,dryRunSummary:{...summary,stats:{...summary.stats,create:5350,merge:0,review:0}}};
 await assert.rejects(()=>persistBcsBatch(db,{batchId:'mismatch',sourceFiles:[file],approval:mismatch,results}),/do not match/);
 assert.equal(db.calls.length,0);
});

test('create conflicts never overwrite and stale merges use an exact payload precondition',async()=>{
 const db=fakeDb();
 await persistBcsBatch(db,{batchId:'guard-test',sourceFiles:[file],approval,now:'2026-12-28T00:00:00Z',results});
 const creates=db.calls.filter(x=>/INSERT INTO universal_questions/.test(x.sql));
 assert.ok(creates.length>0);
 assert.ok(creates.every(x=>/ON CONFLICT DO NOTHING/.test(x.sql)));
 assert.ok(db.calls.every(x=>!/ON CONFLICT\(id\) DO UPDATE SET\s+payload_json/.test(x.sql)));
 const merge=results[5337].record;
 const original={...merge,explanation:'Existing explanation',status:'published'};
 const existing={identity_hash:merge.id.slice(2),payload_json:JSON.stringify(original),status:'published'};
 const existingDb=fakeDb(existing);
 await persistBcsBatch(existingDb,{batchId:'guard-merge',sourceFiles:[file],approval,now:'2026-12-28T00:00:00Z',results});
 const update=existingDb.calls.find(x=>/UPDATE universal_questions SET payload_json/.test(x.sql));
 assert.ok(update);
 assert.match(update.sql,/identity_hash=\? AND payload_json=\?/);
 assert.equal(update.args[4],existing.payload_json);
 assert.equal(JSON.parse(update.args[0]).status,'published');
 assert.equal(JSON.parse(update.args[0]).explanation,'Existing explanation');
});
