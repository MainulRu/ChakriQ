import test from 'node:test';
import assert from 'node:assert/strict';
import {listReviewQueue,decideReviewItem} from './review-service.mjs';

function fakeDb({row={id:'r1',batch_id:'b1',question_id:null,payload_json:'{}',status:'open'},canonicalId=null}={}){
  const calls=[];
  return {calls,prepare(sql){return {sql,bind(...args){return {sql,args,first:async()=>sql.includes('SELECT id FROM universal_questions')?(canonicalId?{id:canonicalId}:null):row,all:async()=>({results:[{...row,source_ref_json:'{"file":"x.json"}',reasons_json:'["invalid_content"]'}]}),run:async()=>({success:true,meta:{changes:1}})}}}},async batch(items){calls.push(...items);return items.map(()=>({success:true,meta:{changes:1}}))}};
}
const question={id:'q_fixed',question:'প্রশ্ন',options:{A:'ক',B:'খ',C:'গ',D:'ঘ'},answer:'A',subjectId:'bn'};

test('review queue is admin-only and returns parsed fields',async()=>{
  const db=fakeDb();
  await assert.rejects(()=>listReviewQueue(db,{authorize:()=>false}),/FORBIDDEN/);
  const rows=await listReviewQueue(db,{authorize:()=>true,status:'open',limit:500});
  assert.equal(rows.length,1);
  assert.deepEqual(rows[0].reasons,['invalid_content']);
  assert.equal(rows[0].source.file,'x.json');
});

test('approval validates corrected question and writes isolated universal table',async()=>{
  const db=fakeDb();
  await assert.rejects(()=>decideReviewItem(db,{authorize:()=>true,id:'r1',decision:'approve',reviewerId:'admin'}),/Corrected question/);
  const result=await decideReviewItem(db,{authorize:()=>true,id:'r1',decision:'approve',correctedQuestion:question,reviewerId:'admin',now:'2026-12-27T00:00:00.000Z'});
  assert.equal(result.id,'r1');
  assert.equal(result.status,'resolved');
  assert.match(result.questionId,/^q_[a-f0-9]{64}$/);
  assert.match(db.calls[0].sql,/INSERT INTO universal_questions/);
  const stored=JSON.parse(db.calls[0].args[2]);
  assert.match(stored.id,/^q_[a-f0-9]{64}$/);
  assert.equal(stored.status,'draft');
  assert.match(db.calls[1].sql,/UPDATE universal_review_queue/);
  assert.ok(db.calls.every(x=>!/content_questions|dashboard_question_items/.test(x.sql)));
});

test('approval reuses an existing canonical question when identity hash already exists',async()=>{
  const db=fakeDb({canonicalId:'q_legacy_canonical'});
  const result=await decideReviewItem(db,{authorize:()=>true,id:'r1',decision:'approve',correctedQuestion:question,reviewerId:'admin'});
  assert.equal(result.questionId,'q_legacy_canonical');
  assert.match(db.calls[0].sql,/ON CONFLICT\(identity_hash\) DO NOTHING/);
});

test('concurrent review decision that loses the open-status race is not reported as successful',async()=>{
  const db=fakeDb();
  db.batch=async items=>{
    db.calls.push(...items);
    return items.map((_,index)=>({success:true,meta:{changes:index===items.length-1?0:1}}));
  };
  await assert.rejects(()=>decideReviewItem(db,{
    authorize:()=>true,id:'r1',decision:'approve',correctedQuestion:question,reviewerId:'admin'
  }),/no longer open/);
  assert.match(db.calls[0].sql,/WHERE EXISTS/);
  assert.deepEqual(db.calls[0].args.slice(-1),['r1']);
});

test('dismiss does not create a question',async()=>{
  const db=fakeDb();
  const result=await decideReviewItem(db,{authorize:()=>true,id:'r1',decision:'dismiss',reviewerId:'admin'});
  assert.equal(result.status,'dismissed');
  assert.equal(db.calls.length,1);
  assert.match(db.calls[0].sql,/UPDATE universal_review_queue/);
});

test('rejects non-admin, invalid decisions and already-closed rows',async()=>{
  const db=fakeDb();
  await assert.rejects(()=>decideReviewItem(db,{authorize:()=>false,id:'r1',decision:'dismiss',reviewerId:'x'}),/FORBIDDEN/);
  await assert.rejects(()=>decideReviewItem(db,{authorize:()=>true,id:'r1',decision:'publish',reviewerId:'x'}),/approve or dismiss/);
  const closed=fakeDb({row:{id:'r1',status:'resolved'}});
  await assert.rejects(()=>decideReviewItem(closed,{authorize:()=>true,id:'r1',decision:'dismiss',reviewerId:'x'}),/no longer open/);
});
