const parse=value=>{try{return JSON.parse(value)}catch{return null}};
const validStatus=value=>['open','resolved','dismissed'].includes(value);
const digest=async value=>{
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(value)));
  return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
};

async function requireAdmin(authorize){
  if(typeof authorize!=='function')throw new Error('Admin authorization is required');
  const ok=await authorize();
  if(!ok)throw new Error('FORBIDDEN');
}

export async function listReviewQueue(db,{authorize,status='open',limit=50,after=null}={}){
  await requireAdmin(authorize);
  if(!validStatus(status))throw new Error('Invalid review status');
  const pageSize=Math.max(1,Math.min(100,Number.isFinite(Number(limit))?Math.trunc(Number(limit)):50));
  const cursor=after?String(after):'';
  const result=await db.prepare(`
    SELECT id,batch_id,question_id,source_ref_json,payload_json,reasons_json,status,created_at,updated_at
    FROM universal_review_queue WHERE status=? AND (?='' OR id>?)
    ORDER BY id ASC LIMIT ?
  `).bind(status,cursor,cursor,pageSize).all();
  return (result.results||[]).map(row=>({...row,source:parse(row.source_ref_json)||{},payload:parse(row.payload_json)||{},reasons:parse(row.reasons_json)||[]}));
}

function validateQuestion(record){
  if(!record||typeof record!=='object'||Array.isArray(record))throw new Error('Corrected question is required');
  if(typeof record.question!=='string'||!record.question.trim())throw new Error('Question text is required');
  if(!record.options||['A','B','C','D'].some(k=>typeof record.options[k]!=='string'||!record.options[k].trim()))throw new Error('All four options are required');
  if(!['A','B','C','D'].includes(record.answer))throw new Error('Answer must be A, B, C, or D');
  if(typeof record.subjectId!=='string'||!record.subjectId.trim())throw new Error('Subject is required');
}

export async function decideReviewItem(db,{authorize,id,decision,correctedQuestion=null,reviewerId,now=new Date().toISOString()}={}){
  await requireAdmin(authorize);
  if(!id||typeof id!=='string')throw new Error('Review item ID is required');
  if(!['approve','dismiss'].includes(decision))throw new Error('Decision must be approve or dismiss');
  if(!reviewerId||typeof reviewerId!=='string')throw new Error('Reviewer identity is required');
  const row=await db.prepare('SELECT id,batch_id,question_id,payload_json,status FROM universal_review_queue WHERE id=?').bind(id).first();
  if(!row||row.status!=='open')throw new Error('Review item is missing or no longer open');
  const statements=[];
  let questionId=null;
  if(decision==='approve'){
    validateQuestion(correctedQuestion);
    const normalized=value=>String(value).normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
    const sortedOptions=['A','B','C','D'].map(k=>normalized(correctedQuestion.options[k])).sort();
    const identityHash=await digest(JSON.stringify([normalized(correctedQuestion.question),sortedOptions]));
    const record={...correctedQuestion,id:'q_'+identityHash,status:'draft',verificationStatus:'verified',verifiedAt:now,verifiedBy:reviewerId,reviewedAt:now,reviewedBy:reviewerId};
    questionId=record.id;
    statements.push(db.prepare(`INSERT INTO universal_questions(id,identity_hash,payload_json,status,created_at,updated_at)
      SELECT ?,?,?, 'draft',?,? WHERE EXISTS(
        SELECT 1 FROM universal_review_queue WHERE id=? AND status='open'
      ) ON CONFLICT(identity_hash) DO NOTHING`).bind(record.id,identityHash,JSON.stringify(record),now,now,id));
  }
  statements.push(db.prepare(`UPDATE universal_review_queue SET status=?,updated_at=? WHERE id=? AND status='open'`).bind(decision==='approve'?'resolved':'dismissed',now,id));
  const results=await db.batch(statements);
  const decisionResult=results?.[statements.length-1];
  if(!Number(decisionResult?.meta?.changes||0))throw new Error('Review item is missing or no longer open');
  if(decision==='approve'){
    // A matching canonical question may already exist under a legacy ID.
    // Resolve its real ID after the identity-hash upsert instead of failing
    // the entire approval on the UNIQUE(identity_hash) constraint.
    const canonical=await db.prepare('SELECT id FROM universal_questions WHERE identity_hash=?').bind(
      await digest(JSON.stringify([
        String(correctedQuestion.question).normalize('NFKC').trim().replace(/\\s+/g,' ').toLowerCase(),
        ['A','B','C','D'].map(k=>String(correctedQuestion.options[k]).normalize('NFKC').trim().replace(/\\s+/g,' ').toLowerCase()).sort()
      ]))
    ).first();
    if(canonical?.id)questionId=String(canonical.id);
  }
  return {id,status:decision==='approve'?'resolved':'dismissed',questionId};
}
