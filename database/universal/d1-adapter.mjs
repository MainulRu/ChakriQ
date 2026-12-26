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
  if(approval.banglaCleanupComplete!==true)throw new Error('Bangla cleanup must be explicitly completed before production import');
  if(approval.confirmation!=='IMPORT-41-BCS-ONLY')throw new Error('Explicit BCS-only production confirmation is required');
  const report=approval.dryRunSummary;
  if(!report||report.scope!=='bcs-only'||!Array.isArray(report.sourceFiles)||!report.stats)
    throw new Error('A successful BCS-only dry-run summary is required');
  const files=[...sourceFiles].sort(),reported=[...report.sourceFiles].sort();
  if(files.length!==41||new Set(files).size!==41||files.some(file=>!/^data\/bcs_db\/[^/]+\.json$/.test(file)))
    throw new Error('Production import requires exactly 41 unique canonical BCS JSON files');
  if(JSON.stringify(files)!==JSON.stringify(reported))
    throw new Error('Dry-run source manifest does not match production source manifest');
  const {total,create,merge,review}=report.stats;
  if(![total,create,merge,review].every(Number.isInteger)||total<=0||create<0||merge<0||review<0||create+merge+review!==total)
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
  if(!batchId||!Array.isArray(results)||!results.length)
    throw new Error('A batch ID and non-empty results array are required');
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
    VALUES(?,'bcs-only',?,?,?,?,?,'completed',?)`)
    .bind(batchId,json([...sourceFiles].sort()),results.length,counts.create,counts.merge,counts.review,now));

  for(const item of results){
    const record=item.record??{};
    if(item.action==='create'||item.action==='merge'){
      if(!record.id||(!String(record.question??'').trim()&&!(Array.isArray(record.questionImages)&&record.questionImages.length))||!record.options||!['A','B','C','D'].every(k=>String(record.options[k]??'').trim())||!['A','B','C','D'].includes(record.answer))
        throw new Error('A persisted question is missing required canonical fields');
      if(!/^q_[a-f0-9]{64}$/.test(record.id))throw new Error('A persisted question has a non-canonical ID');
      const identityHash=record.id.slice(2);
      let payload={...record,status:'draft'};
      let status='draft';
      if(item.action==='merge'){
        const existing=await db.prepare('SELECT identity_hash,payload_json,status FROM universal_questions WHERE id=?').bind(record.id).first();
        if(existing){
          if(existing.identity_hash!==identityHash)throw new Error('Existing question identity hash does not match its canonical ID');
          let original;
          try{original=JSON.parse(existing.payload_json)}catch{throw new Error('Existing question payload is invalid JSON')}
          // Preserve original question, options, answer, explanation and taxonomy.
          // Only exam history and source provenance may be extended by a merge.
          payload={...original,examHistory:uniqueUnion(original.examHistory,record.examHistory),sourceRefs:uniqueUnion(original.sourceRefs,record.sourceRefs)};
          status=existing.status;
          payload.status=status;
        }
      }
      statements.push(db.prepare(`INSERT INTO universal_questions
        (id,identity_hash,payload_json,status,created_at,updated_at)
        VALUES(?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET
          payload_json=excluded.payload_json,
          status=universal_questions.status,
          updated_at=excluded.updated_at`)
        .bind(record.id,identityHash,json(payload),status,now,now));
    }else{
      const sourceRef=item.source??record.sourceRefs?.[0]??{};
      const reviewId='r_'+hash(batchId+'|'+json(sourceRef)+'|'+json(item.reasons));
      statements.push(db.prepare(`INSERT OR IGNORE INTO universal_review_queue
        (id,batch_id,question_id,source_ref_json,payload_json,reasons_json,status,created_at,updated_at)
        VALUES(?,?,?,?,?,?, 'open',?,?)`)
        .bind(reviewId,batchId,record.id??null,json(sourceRef),json(record),json(item.reasons??[]),now,now));
    }
  }
  await db.batch(statements);
  return {batchId,scope:'bcs-only',total:results.length,...counts};
}
