import {createHash} from 'node:crypto';

const hash=value=>createHash('sha256').update(String(value)).digest('hex');
const json=value=>JSON.stringify(value??null);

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

export async function persistBcsBatch(db,{batchId,sourceFiles,results,now=new Date().toISOString()}){
  if(!batchId||!Array.isArray(sourceFiles)||sourceFiles.length!==41||!Array.isArray(results))
    throw new Error('BCS batch must contain exactly 41 source files and a results array');
  if(sourceFiles.some(file=>!String(file).startsWith('data/bcs_db/')||!String(file).endsWith('.json')))
    throw new Error('Only data/bcs_db/*.json sources are allowed');
  const counts={create:0,merge:0,review:0};
  for(const item of results){
    if(!['create','merge','review'].includes(item.action)) throw new Error('Unknown import action');
    counts[item.action]++;
  }
  const statements=[];
  statements.push(db.prepare(`INSERT INTO universal_import_batches
    (id,scope,source_files_json,total,created_count,merged_count,review_count,status,created_at)
    VALUES(?,'bcs-only',?,?,?,?,?,'completed',?)`)
    .bind(batchId,json([...sourceFiles].sort()),results.length,counts.create,counts.merge,counts.review,now));

  for(const item of results){
    const record=item.record??{};
    if(item.action==='create'||item.action==='merge'){
      if(!record.id||!record.question||!record.options||!record.answer)
        throw new Error('A persisted question is missing required canonical fields');
      const identityHash=String(record.id).replace(/^q_/,'');
      statements.push(db.prepare(`INSERT INTO universal_questions
        (id,identity_hash,payload_json,status,created_at,updated_at)
        VALUES(?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET
          payload_json=excluded.payload_json,
          status=CASE WHEN universal_questions.status='published' THEN 'published' ELSE excluded.status END,
          updated_at=excluded.updated_at`)
        .bind(record.id,identityHash,json(record),record.status==='published'?'published':'draft',now,now));
    }else{
      const sourceRef=item.source??record.sourceRefs?.[0]??{};
      const reviewId='r_'+hash(batchId+'|'+json(sourceRef)+'|'+json(item.reasons));
      statements.push(db.prepare(`INSERT OR IGNORE INTO universal_review_queue
        (id,batch_id,question_id,source_ref_json,payload_json,reasons_json,status,created_at,updated_at)
        VALUES(?,?,?,?,?,?, 'open',?,?)`)
        .bind(reviewId,batchId,record.id??null,json(sourceRef),json(record),json(item.reasons??[]),now,now));
    }
  }
  if(!statements.length) throw new Error('Empty BCS import batch');
  await db.batch(statements);
  return {batchId,scope:'bcs-only',total:results.length,...counts};
}
