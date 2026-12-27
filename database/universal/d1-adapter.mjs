import {createHash} from 'node:crypto';

const hash=value=>createHash('sha256').update(String(value)).digest('hex');
const json=value=>JSON.stringify(value??null);
const uniqueUnion=(a,b)=>{
  const values=new Map();
  for(const item of [...(Array.isArray(a)?a:[]),...(Array.isArray(b)?b:[])])
    values.set(JSON.stringify(item),item);
  return [...values.values()];
};

export function assertBcsProductionGate({sourceFiles,approval}={}){
  if(!approval||approval.enabled!==true)throw new Error('Production import is disabled');
  if(approval.includeBangla!==true)throw new Error('All 10 BCS subjects, including Bangla Language & Literature, must be included');
  if(approval.confirmation!=='IMPORT-BCS-DATASET-5350')throw new Error('Explicit 5,350-question BCS dataset confirmation is required');
  const report=approval.dryRunSummary;
  const expected='data/bcs_db/dataset/bcs_preliminary_question_bank.json';
  if(!report||report.scope!=='bcs-only'||!Array.isArray(report.sourceFiles)||!report.stats)
    throw new Error('A successful merged BCS dataset dry-run summary is required');
  const files=[...sourceFiles].sort(),reported=[...report.sourceFiles].sort();
  if(files.length!==1||files[0]!==expected||reported.length!==1||reported[0]!==expected)
    throw new Error('Production import requires the single canonical merged BCS dataset');
  if(report.examCount!==41||report.subjectCount!==10||report.total!==5350)
    throw new Error('Dry-run must cover all 41 exams, all 10 subjects and exactly 5,350 questions');
  const {total,create,merge,review}=report.stats;
  if(![total,create,merge,review].every(Number.isInteger)||total!==5350||create<0||merge<0||review<0||create+merge+review!==total)
    throw new Error('Dry-run summary counts are invalid');
  return true;
}

export async function ensureUniversalSchema(db){
  const statements=[
    `CREATE TABLE IF NOT EXISTS universal_questions (
      id TEXT PRIMARY KEY, identity_hash TEXT NOT NULL UNIQUE, payload_json TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('draft','review','published')),
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS idx_universal_questions_status ON universal_questions(status)',
    `CREATE TABLE IF NOT EXISTS universal_import_batches (
      id TEXT PRIMARY KEY, scope TEXT NOT NULL CHECK(scope = 'bcs-only'),
      source_files_json TEXT NOT NULL, total INTEGER NOT NULL, created_count INTEGER NOT NULL,
      merged_count INTEGER NOT NULL, review_count INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('completed','failed')), created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS universal_review_queue (
      id TEXT PRIMARY KEY, batch_id TEXT NOT NULL REFERENCES universal_import_batches(id),
      question_id TEXT, source_ref_json TEXT NOT NULL, payload_json TEXT NOT NULL,
      reasons_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open'
      CHECK(status IN ('open','resolved','dismissed')), created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS idx_universal_review_queue_status ON universal_review_queue(status, created_at)'
  ];
  for(const sql of statements) await db.prepare(sql).run();
}

export async function persistBcsBatch(db,{batchId,sourceFiles,results,approval,now=new Date().toISOString()}){
  assertBcsProductionGate({sourceFiles,approval});
  if(!batchId||!Array.isArray(results)||results.length!==5350)
    throw new Error('The complete 5,350-question dataset batch is required');
  const counts={create:0,merge:0,review:0};
  for(const item of results){
    if(!['create','merge','review'].includes(item.action))throw new Error('Unknown import action');
    counts[item.action]++;
  }
  const expected=approval.dryRunSummary.stats;
  if(counts.create!==expected.create||counts.merge!==expected.merge||counts.review!==expected.review||results.length!==expected.total)
    throw new Error('Production results do not match the approved dry-run counts');

  const statements=[];
  statements.push(db.prepare(`INSERT INTO universal_import_batches
    (id,scope,source_files_json,total,created_count,merged_count,review_count,status,created_at)
    VALUES(?,'bcs-only',?,?,?,?,?,'failed',?)
    ON CONFLICT(id) DO UPDATE SET status='failed'`)
    .bind(batchId,json([...sourceFiles].sort()),results.length,counts.create,counts.merge,counts.review,now));

  for(const item of results){
    const record=item.record??{};
    if(item.action==='create'||item.action==='merge'){
      if(!record.id||(!String(record.question??'').trim()&&!(Array.isArray(record.questionImages)&&record.questionImages.length))||!record.options||!['A','B','C','D'].every(k=>String(record.options[k]??'').trim())||(record.answer!==''&&record.answer!=null&&!['A','B','C','D'].includes(record.answer)))
        throw new Error('A persisted question is missing required canonical fields');
      if(!/^q_[a-f0-9]{64}$/.test(record.id))throw new Error('A persisted question has a non-canonical ID');
      const identityHash=record.id.slice(2);
      let payload={...record,status:'draft'};
      let status='draft',expectedPayload=null;
      if(item.action==='merge'){
        const existing=await db.prepare('SELECT identity_hash,payload_json,status FROM universal_questions WHERE id=?').bind(record.id).first();
        if(existing){
          expectedPayload=existing.payload_json;
          if(existing.identity_hash!==identityHash)throw new Error('Existing question identity hash does not match its canonical ID');
          let original;
          try{original=JSON.parse(existing.payload_json)}catch{throw new Error('Existing question payload is invalid JSON')}
          const fill=(a,b)=>a==null||a===''?b:a;
          const questionImages=uniqueUnion(original.questionImages,record.questionImages);
          const explanationImages=uniqueUnion(original.explanationImages,record.explanationImages);
          payload={...original,subjectEn:fill(original.subjectEn,record.subjectEn),subjectBn:fill(original.subjectBn,record.subjectBn),chapterId:fill(original.chapterId,record.chapterId),chapterNo:fill(original.chapterNo,record.chapterNo),chapterName:fill(original.chapterName,record.chapterName),topicNo:fill(original.topicNo,record.topicNo),topicName:fill(original.topicName,record.topicName),topic:fill(original.topic,record.topic),explanation:fill(original.explanation,record.explanation),chapterIds:uniqueUnion(original.chapterIds,record.chapterIds),topicIds:uniqueUnion(original.topicIds,record.topicIds),questionImages,explanationImages,hasQuestionImage:questionImages.length>0,hasExplanationImage:explanationImages.length>0,hasImage:questionImages.length+explanationImages.length>0,sources:uniqueUnion(original.sources,record.sources),examHistory:uniqueUnion(original.examHistory,record.examHistory),sourceRefs:uniqueUnion(original.sourceRefs,record.sourceRefs)};
          status=existing.status;
          payload.status=status;
        }
      }
      if(item.action==='create'||expectedPayload===null){
        statements.push(db.prepare(`INSERT INTO universal_questions
          (id,identity_hash,payload_json,status,created_at,updated_at)
          VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING`)
          .bind(record.id,identityHash,json(payload),status,now,now));
      }else{
        statements.push(db.prepare(`UPDATE universal_questions SET payload_json=?,updated_at=?
          WHERE id=? AND identity_hash=? AND payload_json=?`)
          .bind(json(payload),now,record.id,identityHash,expectedPayload));
      }
    }else{
      const sourceRef=item.source??record.sourceRefs?.[0]??{};
      const reviewId='r_'+hash(batchId+'|'+json(sourceRef)+'|'+json(item.reasons));
      statements.push(db.prepare(`INSERT OR IGNORE INTO universal_review_queue
        (id,batch_id,question_id,source_ref_json,payload_json,reasons_json,status,created_at,updated_at)
        VALUES(?,?,?,?,?,?, 'open',?,?)`)
        .bind(reviewId,batchId,record.id??null,json(sourceRef),json(record),json(item.reasons??[]),now,now));
    }
  }
  for(let offset=0;offset<statements.length;offset+=100){
    await db.batch(statements.slice(offset,offset+100));
  }
  await db.prepare("UPDATE universal_import_batches SET status='completed' WHERE id=?").bind(batchId).run();
  return {batchId,scope:'bcs-only',total:results.length,...counts};
}
