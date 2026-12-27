import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const root=new URL('../../',import.meta.url);
const readJson=async path=>{const raw=await readFile(new URL(path,root),'utf8');return JSON.parse(path.endsWith('universal_admin_questions.json')?raw.replace(/\\\\n\\s*$/,''):raw)};
const hash=value=>createHash('sha256').update(value).digest('hex');
const norm=value=>String(value??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();

test('GitHub Admin master snapshot contains the complete approved BCS import',async()=>{
 const [snapshot,canonical]=await Promise.all([
  readJson('data/bcs_db/dataset/universal_admin_questions.json'),
  readJson('data/bcs_db/dataset/bcs_preliminary_question_bank.json')
 ]);
 assert.equal(snapshot.schemaVersion,1);
 assert.equal(snapshot.source.file,'data/bcs_db/dataset/bcs_preliminary_question_bank.json');
 assert.equal(snapshot.source.exams,41);
 assert.equal(snapshot.source.subjects,10);
 assert.equal(snapshot.source.totalRows,5350);
 assert.equal(snapshot.source.created,5314);
 assert.equal(snapshot.source.merged,24);
 assert.equal(snapshot.source.review,12);
 assert.equal(canonical.exams.length,41);
 assert.equal(canonical.taxonomy.length,10);
 assert.equal(canonical.questions.length,5350);
 assert.equal(snapshot.questions.length,5314);
 assert.equal(snapshot.reviewQueue.length,12);
 const ids=new Set();
 for(const item of snapshot.questions){
  assert.match(item.id,/^q_[a-f0-9]{64}$/);
  assert.equal(item.payload.id,item.id);
  assert.ok(['draft','review','published'].includes(item.status));
  assert.equal(item.deleted,false);
  assert.ok(item.payload.subjectId);
  for(const key of ['A','B','C','D'])assert.ok(String(item.payload.options?.[key]??'').trim());
  const question=norm(item.payload.question);
  const images=(item.payload.questionImages||[]).map(norm).filter(Boolean).sort();
  const identity=hash(JSON.stringify([question||{imageOnly:images},['A','B','C','D'].map(key=>norm(item.payload.options[key])).sort()]));
  assert.equal(item.id,'q_'+identity);
  assert.ok(!ids.has(item.id),'duplicate canonical question ID');
  ids.add(item.id);
 }
 const reviewIds=new Set();
 for(const item of snapshot.reviewQueue){
  assert.match(item.id,/^r_[a-f0-9]{64}$/);
  assert.ok(['open','resolved','dismissed'].includes(item.status));
  assert.ok(item.reasons.includes('answer_missing'));
  assert.ok(!item.payload.answer||!['A','B','C','D'].includes(item.payload.answer));
  const expected='r_'+hash(item.batchId+'|'+JSON.stringify(item.source)+'|'+JSON.stringify(item.reasons));
  assert.equal(item.id,expected);
  assert.ok(!reviewIds.has(item.id),'duplicate review ID');
  reviewIds.add(item.id);
 }
});
