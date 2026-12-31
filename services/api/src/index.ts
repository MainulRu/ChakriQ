import { applyUniversalGitHubStatus, canonicalBcsQuestionId } from "./universal-github.ts";
import { universalRetryDelayMs } from "./universal-sync-retry.ts";
// Keep upstream provider diagnostics redacted at every Admin sync API response boundary.
import { canManuallyRetryGitHubSync, safeSyncError } from "./sync-monitor.ts";
import { canPerformUniversalReviewAction, isVerifiedForPublish } from "./universal-review-permissions.ts";
export interface Env{APP_ENV:string;OTP_DB:D1Database;CONTENT_DB:D1Database;UNIVERSAL_STATUS?:DurableObjectNamespace;BREVO_API_KEY:string;BREVO_SENDER_EMAIL:string;FIREBASE_SERVICE_ACCOUNT:string;GITHUB_TOKEN?:string;OPENAI_API_KEY?:string;OPENAI_MODEL?:string;GROQ_API_KEY?:string;GEMINI_API_KEY?:string;AI?:{run:(model:string,input:unknown)=>Promise<any>}}
const TTL=300,WAIT=60,MAX=5,TOKEN_TTL=600;
const ALLOWED_ORIGINS=["https://mainulru.github.io","https://appassets.androidplatform.net"];
const ALLOWED_ORIGIN=ALLOWED_ORIGINS[0];
const out=(d:unknown,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{"content-type":"application/json","access-control-allow-origin":ALLOWED_ORIGIN,"access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":"Content-Type, Authorization","vary":"Origin","cache-control":"no-store"}});
function respond(req:Request,d:unknown,status=200){const r=out(d,status),headers=new Headers(r.headers),origin=req.headers.get("Origin");if(origin&&ALLOWED_ORIGINS.includes(origin))headers.set("access-control-allow-origin",origin);headers.set("vary","Origin");return new Response(r.body,{status:r.status,headers})}
const b64=(a:Uint8Array)=>{let s="";for(const x of a)s+=String.fromCharCode(x);return btoa(s).replaceAll("+","-").replaceAll("/","_").replace(/=+$/g,"")};
const b64s=(s:string)=>b64(new TextEncoder().encode(s));
async function hash(s:string){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return [...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,"0")).join("")}
function otp(){const a=new Uint32Array(1),m=Math.floor(0x100000000/1e6)*1e6;do{crypto.getRandomValues(a)}while(a[0]>=m);return String(a[0]%1e6).padStart(6,"0")}
function token(){const a=new Uint8Array(32);crypto.getRandomValues(a);return b64(a)}
function pem(p:string){const s=p.replaceAll("-----BEGIN PRIVATE KEY-----","").replaceAll("-----END PRIVATE KEY-----","").replace(/\s/g,""),v=atob(s),a=new Uint8Array(v.length);for(let i=0;i<v.length;i++)a[i]=v.charCodeAt(i);return a.buffer}
let cached:string|null=null,expires=0;
const schemaReady=new WeakSet<D1Database>();
async function schema(db:D1Database){
 if(schemaReady.has(db))return;
 {
   const steps=[
    ["password_reset_otps","CREATE TABLE IF NOT EXISTS password_reset_otps(email TEXT PRIMARY KEY,uid TEXT NOT NULL,otp_hash TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,last_sent_at INTEGER NOT NULL,reset_token_hash TEXT,reset_token_expires_at INTEGER)"],
    ["password_reset_rate_limits","CREATE TABLE IF NOT EXISTS password_reset_rate_limits(bucket_key TEXT PRIMARY KEY,window_start INTEGER NOT NULL,request_count INTEGER NOT NULL)"],
    ["mcq_daily_usage","CREATE TABLE IF NOT EXISTS mcq_daily_usage(uid TEXT NOT NULL,usage_day TEXT NOT NULL,used INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(uid,usage_day))"],
    ["mcq_entitlement_cache","CREATE TABLE IF NOT EXISTS mcq_entitlement_cache(uid TEXT PRIMARY KEY,is_premium INTEGER NOT NULL,expires_at TEXT,updated_at INTEGER NOT NULL)"],
    ["mcq_policy_cache","CREATE TABLE IF NOT EXISTS mcq_policy_cache(id INTEGER PRIMARY KEY CHECK(id=1),policy_json TEXT NOT NULL,updated_at INTEGER NOT NULL)"],
    ["mcq_practice_attempts","CREATE TABLE IF NOT EXISTS mcq_practice_attempts(id TEXT PRIMARY KEY,uid TEXT NOT NULL,question_id TEXT NOT NULL,subject_id TEXT NOT NULL,chapter TEXT NOT NULL,selected_option TEXT NOT NULL,correct_option TEXT NOT NULL,is_correct INTEGER NOT NULL,attempted_at TEXT NOT NULL,created_at INTEGER NOT NULL)"],
    ["idx_mcq_practice_attempts_uid_time","CREATE INDEX IF NOT EXISTS idx_mcq_practice_attempts_uid_time ON mcq_practice_attempts(uid,attempted_at)"],
    ["student_progress_recovery_conflicts","CREATE TABLE IF NOT EXISTS student_progress_recovery_conflicts(id TEXT PRIMARY KEY,uid TEXT NOT NULL,attempt_id TEXT NOT NULL,question_id TEXT NOT NULL,reason TEXT NOT NULL,existing_json TEXT NOT NULL,created_at INTEGER NOT NULL)"],
    ["idx_student_progress_recovery_conflicts_uid","CREATE INDEX IF NOT EXISTS idx_student_progress_recovery_conflicts_uid ON student_progress_recovery_conflicts(uid,created_at DESC)"],
    ["student_progress_recovery_actions","CREATE TABLE IF NOT EXISTS student_progress_recovery_actions(id TEXT PRIMARY KEY,conflict_id TEXT NOT NULL,uid TEXT NOT NULL,attempt_id TEXT NOT NULL,decision TEXT NOT NULL,actor_uid TEXT NOT NULL,before_json TEXT NOT NULL,after_json TEXT NOT NULL,status TEXT NOT NULL,error TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,completed_at INTEGER)"],
    ["idx_student_progress_recovery_actions_conflict","CREATE INDEX IF NOT EXISTS idx_student_progress_recovery_actions_conflict ON student_progress_recovery_actions(conflict_id,created_at DESC)"],
    ["student_bookmarks","CREATE TABLE IF NOT EXISTS student_bookmarks(uid TEXT NOT NULL,question_id TEXT NOT NULL,question_text TEXT NOT NULL DEFAULT '',subject_id TEXT NOT NULL DEFAULT '',chapter TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at INTEGER NOT NULL,is_saved INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(uid,question_id))"],
    ["idx_student_bookmarks_uid_time","CREATE INDEX IF NOT EXISTS idx_student_bookmarks_uid_time ON student_bookmarks(uid,updated_at DESC)"]
   ] as const;
   for(const [name,sql] of steps){try{await db.prepare(sql).run()}catch(error){const detail=error instanceof Error?{name:error.name,message:error.message,stack:error.stack}:String(error);console.error("D1_SCHEMA_STEP_FAILED",JSON.stringify({step:name,error:detail}));throw error}}
   const attemptColumns=await db.prepare("PRAGMA table_info(mcq_practice_attempts)").all<any>();
   const recoveryConflictColumns=await db.prepare("PRAGMA table_info(student_progress_recovery_conflicts)").all<any>();const recoveryConflictNames=new Set((recoveryConflictColumns.results||[]).map((x:any)=>String(x.name)));if(!recoveryConflictNames.has("reviewed_at"))await db.prepare("ALTER TABLE student_progress_recovery_conflicts ADD COLUMN reviewed_at INTEGER").run();if(!recoveryConflictNames.has("reviewed_by"))await db.prepare("ALTER TABLE student_progress_recovery_conflicts ADD COLUMN reviewed_by TEXT NOT NULL DEFAULT ''").run();if(!recoveryConflictNames.has("resolution"))await db.prepare("ALTER TABLE student_progress_recovery_conflicts ADD COLUMN resolution TEXT NOT NULL DEFAULT ''").run();if(!recoveryConflictNames.has("resolved_at"))await db.prepare("ALTER TABLE student_progress_recovery_conflicts ADD COLUMN resolved_at INTEGER").run();if(!recoveryConflictNames.has("resolved_by"))await db.prepare("ALTER TABLE student_progress_recovery_conflicts ADD COLUMN resolved_by TEXT NOT NULL DEFAULT ''").run();if(!recoveryConflictNames.has("resolution_note"))await db.prepare("ALTER TABLE student_progress_recovery_conflicts ADD COLUMN resolution_note TEXT NOT NULL DEFAULT ''").run();
   const bookmarkColumns=await db.prepare("PRAGMA table_info(student_bookmarks)").all<any>();const bookmarkColumnNames=new Set((bookmarkColumns.results||[]).map((x:any)=>String(x.name)));if(!bookmarkColumnNames.has("is_saved"))await db.prepare("ALTER TABLE student_bookmarks ADD COLUMN is_saved INTEGER NOT NULL DEFAULT 1").run();
    const columnNames=new Set((attemptColumns.results||[]).map((x:any)=>String(x.name)));
   if(!columnNames.has("topic_id"))await db.prepare("ALTER TABLE mcq_practice_attempts ADD COLUMN topic_id TEXT NOT NULL DEFAULT ''").run();
   if(!columnNames.has("subtopic_id"))await db.prepare("ALTER TABLE mcq_practice_attempts ADD COLUMN subtopic_id TEXT NOT NULL DEFAULT ''").run();
  schemaReady.add(db);
 }
}
async function admin(env:Env){const now=Math.floor(Date.now()/1000);if(cached&&expires>now+60)return cached;const sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT||"{}") as any;if(!sa.client_email||!sa.private_key||!sa.project_id)throw Error("Firebase service account missing");const h=b64s(JSON.stringify({alg:"RS256",typ:"JWT"})),c=b64s(JSON.stringify({iss:sa.client_email,scope:"https://www.googleapis.com/auth/cloud-platform",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600})),u=h+"."+c,k=await crypto.subtle.importKey("pkcs8",pem(sa.private_key),{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]),sig=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",k,new TextEncoder().encode(u)),r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:u+"."+b64(new Uint8Array(sig))})}),d=await r.json() as any;if(!r.ok||!d.access_token)throw Error("Firebase Admin token failed");cached=d.access_token;expires=now+Number(d.expires_in||3600);return cached}
async function userFor(env:Env,email:string){const t=await admin(env),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT) as any,r=await fetch("https://identitytoolkit.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/accounts:lookup",{method:"POST",headers:{authorization:"Bearer "+t,"content-type":"application/json"},body:JSON.stringify({email:[email]})}),d=await r.json() as any;if(!r.ok)throw Error("Firebase lookup failed");const u=d.users?.find((x:any)=>String(x.email||"").trim().toLowerCase()===email);return u?.localId?{uid:u.localId}:null}
async function send(env:Env,email:string,code:string){if(!env.BREVO_API_KEY||!env.BREVO_SENDER_EMAIL)throw Error("Brevo secrets missing");const html='<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#263247"><h2 style="color:#102a56">ChakriQ</h2><p>Your password reset verification code is:</p><div style="font-size:32px;font-weight:bold;letter-spacing:8px;padding:16px 0;color:#102a56">'+code+'</div><p>This code expires in 5 minutes.</p><p>If you did not request a password reset, ignore this email. Do not share this code with anyone.</p></div>',r=await fetch("https://api.brevo.com/v3/smtp/email",{method:"POST",headers:{accept:"application/json","api-key":env.BREVO_API_KEY,"content-type":"application/json"},body:JSON.stringify({sender:{name:"ChakriQ",email:env.BREVO_SENDER_EMAIL},to:[{email}],subject:"ChakriQ - Password Reset Code",htmlContent:html})});if(!r.ok){console.error("Brevo error",r.status,await r.text());throw Error("Brevo send failed")}}
export function rateLimitBuckets(scope:"send"|"verify"|"answer"|"import"|"content"|"questionlist"){if(scope==="questionlist")return[{s:"questionlist",n:180}];return[{s:"all",n:60},{s:scope,n:scope==="send"?5:scope==="verify"?20:scope==="import"?8:scope==="content"?60:30}]}
async function limited(req:Request,env:Env,scope:"send"|"verify"|"answer"|"import"|"content"|"questionlist"){await schema(env.OTP_DB);const ip=req.headers.get("CF-Connecting-IP")||"unknown",k=await hash("chakriq-reset:"+ip),now=Math.floor(Date.now()/1000),w=Math.floor(now/60)*60;for(const x of rateLimitBuckets(scope)){const r=await env.OTP_DB.prepare("INSERT INTO password_reset_rate_limits(bucket_key,window_start,request_count) VALUES(?,?,1) ON CONFLICT(bucket_key) DO UPDATE SET request_count=CASE WHEN password_reset_rate_limits.window_start=excluded.window_start THEN password_reset_rate_limits.request_count+1 ELSE 1 END,window_start=excluded.window_start RETURNING request_count").bind(k+":"+x.s,w).first<{request_count:number}>();if(!r||Number(r.request_count)>x.n)return false}return true}
async function body(req:Request){if(Number(req.headers.get("content-length")||0)>8192)throw Error("BODY_SIZE");const s=await req.text();if(s.length>8192)throw Error("BODY_SIZE");try{const d=JSON.parse(s||"{}");if(!d||typeof d!=="object"||Array.isArray(d))throw 0;return d as Record<string,unknown>}catch{throw Error("BAD_JSON")}}
async function largeBody(req:Request){if(Number(req.headers.get("content-length")||0)>120000)throw Error("BODY_SIZE");const s=await req.text();if(s.length>120000)throw Error("BODY_SIZE");try{const d=JSON.parse(s||"{}");if(!d||typeof d!=="object"||Array.isArray(d))throw 0;return d as Record<string,unknown>}catch{throw Error("BAD_JSON")}}
const generic=(req:Request)=>respond(req,{success:true,message:"If an account exists for this email, a password reset code has been sent."});
async function sendOtp(req:Request,env:Env){const b=await body(req),email=String(b.email||"").trim().toLowerCase();if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return respond(req,{success:false,message:"Enter a valid email address."},400);await schema(env.OTP_DB);const u=await userFor(env,email);if(!u)return generic(req);const now=Math.floor(Date.now()/1000),code=otp(),h=await hash(u.uid+":password-reset:"+email+":"+code),reserved=await env.OTP_DB.prepare("INSERT INTO password_reset_otps(email,uid,otp_hash,created_at,expires_at,attempts,last_sent_at,reset_token_hash,reset_token_expires_at) VALUES(?,?,?,?,?,0,?,NULL,NULL) ON CONFLICT(email) DO UPDATE SET uid=excluded.uid,otp_hash=excluded.otp_hash,created_at=excluded.created_at,expires_at=excluded.expires_at,attempts=0,last_sent_at=excluded.last_sent_at,reset_token_hash=NULL,reset_token_expires_at=NULL WHERE password_reset_otps.last_sent_at<=excluded.last_sent_at-? RETURNING email").bind(email,u.uid,h,now,now+TTL,now,WAIT).first();if(!reserved)return generic(req);try{await send(env,email,code)}catch(e){console.error("Brevo send failed",e);await env.OTP_DB.prepare("DELETE FROM password_reset_otps WHERE email=? AND otp_hash=?").bind(email,h).run();return respond(req,{success:false,message:"Email service is temporarily unavailable. Please try again later."},502)}return generic()}
async function verifyOtp(req:Request,env:Env){const b=await body(req),email=String(b.email||"").trim().toLowerCase(),code=String(b.otp||"").trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!/^\d{6}$/.test(code))return respond(req,{success:false,message:"Enter the email and 6-digit code."},400);await schema(env.OTP_DB);const row=await env.OTP_DB.prepare("SELECT uid,otp_hash,expires_at,attempts FROM password_reset_otps WHERE email=?").bind(email).first<{uid:string;otp_hash:string;expires_at:number;attempts:number}>(),now=Math.floor(Date.now()/1000);if(!row||Number(row.expires_at)<=now||!row.otp_hash){await env.OTP_DB.prepare("DELETE FROM password_reset_otps WHERE email=?").bind(email).run();return respond(req,{success:false,message:"Code is invalid or has expired. Request a new code."},400)}if(Number(row.attempts)>=MAX){await env.OTP_DB.prepare("DELETE FROM password_reset_otps WHERE email=?").bind(email).run();return respond(req,{success:false,message:"Too many attempts. Request a new code."},429)}const h=await hash(row.uid+":password-reset:"+email+":"+code);if(h!==row.otp_hash){const a=await env.OTP_DB.prepare("UPDATE password_reset_otps SET attempts=attempts+1 WHERE email=? AND otp_hash=? AND attempts<? AND expires_at>? RETURNING attempts").bind(email,row.otp_hash,MAX,now).first<{attempts:number}>();if(!a)return respond(req,{success:false,message:"Too many attempts. Request a new code."},429);const left=MAX-Number(a.attempts);if(left<=0){await env.OTP_DB.prepare("DELETE FROM password_reset_otps WHERE email=? AND otp_hash=?").bind(email,row.otp_hash).run();return respond(req,{success:false,message:"Too many incorrect attempts. Request a new code."},429)}return respond(req,{success:false,message:"Incorrect verification code.",attemptsRemaining:left},400)}const t=token(),th=await hash(row.uid+":password-reset-token:"+email+":"+t),ok=await env.OTP_DB.prepare("UPDATE password_reset_otps SET otp_hash='',reset_token_hash=?,reset_token_expires_at=? WHERE email=? AND uid=? AND otp_hash=? AND expires_at>? RETURNING uid").bind(th,now+TOKEN_TTL,email,row.uid,row.otp_hash,now).first();if(!ok)return respond(req,{success:false,message:"Code is invalid or has expired. Request a new code."},400);return respond(req,{success:true,verified:true,resetToken:t,expiresIn:TOKEN_TTL})}
async function complete(req:Request,env:Env){const b=await body(req),email=String(b.email||"").trim().toLowerCase(),t=String(b.resetToken||""),password=String(b.newPassword||"");if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||t.length<32||password.length<6||password.length>128)return respond(req,{success:false,message:"Invalid reset request. Password must be at least 6 characters."},400);await schema(env.OTP_DB);const row=await env.OTP_DB.prepare("SELECT uid,reset_token_hash,reset_token_expires_at FROM password_reset_otps WHERE email=?").bind(email).first<{uid:string;reset_token_hash:string|null;reset_token_expires_at:number|null}>(),now=Math.floor(Date.now()/1000);if(!row?.reset_token_hash||!row.reset_token_expires_at||Number(row.reset_token_expires_at)<=now)return respond(req,{success:false,message:"Password reset session is invalid or expired. Verify a new code."},400);const h=await hash(row.uid+":password-reset-token:"+email+":"+t),used=await env.OTP_DB.prepare("UPDATE password_reset_otps SET reset_token_hash=NULL,reset_token_expires_at=NULL WHERE email=? AND uid=? AND reset_token_hash=? AND reset_token_expires_at>? RETURNING uid").bind(email,row.uid,h,now).first<{uid:string}>();if(!used)return respond(req,{success:false,message:"Password reset session is invalid or expired. Verify a new code."},400);const access=await admin(env),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT) as any,r=await fetch("https://identitytoolkit.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/accounts:update",{method:"POST",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({localId:used.uid,password})}),d=await r.json().catch(()=>({})) as any;if(!r.ok){console.error("Firebase password update failed",r.status,d.error?.message);return respond(req,{success:false,message:"Firebase password could not be updated. Request a new code and try again."},502)}await env.OTP_DB.prepare("DELETE FROM password_reset_otps WHERE email=? AND uid=?").bind(email,used.uid).run();return respond(req,{success:true,message:"Password updated successfully."})}

async function firebaseUser(env:Env,idToken:string){if(!idToken||idToken.length>5000)return null;const key=(env as any).FIREBASE_WEB_API_KEY;if(!key)return null;const r=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key="+encodeURIComponent(key),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({idToken})}),d=await r.json().catch(()=>({})) as any;if(!r.ok)return null;const u=d.users?.[0];let claims:any={};try{claims=JSON.parse(u?.customAttributes||"{}")}catch{}return u?.localId?{uid:String(u.localId),email:String(u.email||"").toLowerCase(),admin:claims.admin===true,role:String(claims.role||"")}:null}
async function firestoreGet(env:Env,path:string){
 const access=await admin(env),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT) as any,
 url="https://firestore.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/databases/(default)/documents/"+path,
 r=await fetch(url,{headers:{authorization:"Bearer "+access}});
 if(r.status===404)return null;
 if(!r.ok){
  const raw=await r.text().catch(()=>"");
  let detail:any={};
  try{detail=JSON.parse(raw)}catch{}
  const googleError=detail?.error||{};
  console.error("FIRESTORE_READ_FAILED",JSON.stringify({
   resource:path.split("/")[0]||"unknown",
   status:r.status,
   statusText:r.statusText,
   googleStatus:String(googleError.status||""),
   googleCode:Number(googleError.code||0),
   message:String(googleError.message||raw||"").slice(0,300)
  }));
  throw Error("FIRESTORE_READ_FAILED:"+r.status);
 }
 return await r.json() as any
}
function fsString(doc:any,key:string){return doc?.fields?.[key]?.stringValue||""}
async function firestoreListDocuments(env:Env,path:string,limit=1000){
 const access=await admin(env),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT) as any;
 const base="https://firestore.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/databases/(default)/documents/"+path;
 const documents:any[]=[];let pageToken="";
 while(documents.length<limit){
  const url=base+"?pageSize="+Math.min(1000,limit-documents.length)+(pageToken?"&pageToken="+encodeURIComponent(pageToken):"");
  const response=await fetch(url,{headers:{authorization:"Bearer "+access}});
  if(response.status===404)return documents;
  if(!response.ok)throw Error("FIRESTORE_LIST_FAILED:"+response.status);
  const payload=await response.json() as any;
  documents.push(...(Array.isArray(payload.documents)?payload.documents:[]));
  pageToken=String(payload.nextPageToken||"");
  if(!pageToken)break;
 }
 return documents;
}
function firestoreTimestampString(doc:any,key:string){
 const value=doc?.fields?.[key];
 return String(value?.timestampValue||value?.stringValue||"");
}
function mapPracticeAttemptDocument(doc:any){
 const fields=doc?.fields||{},id=String(doc?.name||"").split("/").pop()||"";
 return {id,questionId:fsString(doc,"questionId"),subjectId:fsString(doc,"subjectId"),chapter:fsString(doc,"chapter"),topicId:fsString(doc,"topicId"),subtopicId:fsString(doc,"subtopicId"),selectedOption:fsString(doc,"selectedOption"),correctOption:fsString(doc,"correctOption"),isCorrect:fields.isCorrect?.booleanValue===true,attemptedAt:firestoreTimestampString(doc,"attemptedAt"),historyStore:"firebase"};
}
export function sameProgressRecoverySnapshot(a:any,b:any):boolean{
 if(!a||!b||typeof a!=="object"||typeof b!=="object")return false;
 const strings=["questionId","subjectId","chapter","topicId","subtopicId","selectedOption","correctOption"];
 if(strings.some(key=>typeof a[key]!=="string"||typeof b[key]!=="string"||a[key]!==b[key]))return false;
 if(typeof a.isCorrect!=="boolean"||typeof b.isCorrect!=="boolean"||a.isCorrect!==b.isCorrect)return false;
 if(typeof a.attemptedAt!=="string"||typeof b.attemptedAt!=="string")return false;
 const x=Date.parse(a.attemptedAt),y=Date.parse(b.attemptedAt);
 return Number.isFinite(x)&&Number.isFinite(y)&&x===y;
}

function isFirestoreQuotaError(error:unknown){
 const message=error instanceof Error?error.message:String(error??"");
 return /FIRESTORE[^:]*:429|RESOURCE_EXHAUSTED|quota.{0,40}(exceed|limit)|resource.?exhausted/i.test(message);
}
export function isFirestoreAvailabilityError(error:unknown){const message=error instanceof Error?error.message:String(error??"");return isFirestoreQuotaError(error)||/FIRESTORE[^:]*:(408|429|5\d\d)|fetch failed|network|connection reset|temporarily unavailable|timeout|deadline exceeded/i.test(message)}
const contentSchemaReady=new WeakSet<D1Database>();
async function ensureContentSchema(env:Env){
 if(contentSchemaReady.has(env.CONTENT_DB))return;
 {
  await env.CONTENT_DB.prepare("CREATE TABLE IF NOT EXISTS content_questions (id TEXT PRIMARY KEY,question_json TEXT NOT NULL,status TEXT NOT NULL,updated_at TEXT NOT NULL)").run();
  await env.CONTENT_DB.prepare("CREATE TABLE IF NOT EXISTS content_answers (question_id TEXT PRIMARY KEY REFERENCES content_questions(id) ON DELETE CASCADE,correct_option_key TEXT NOT NULL CHECK(correct_option_key IN ('A','B','C','D')),updated_at TEXT NOT NULL)").run();
  await env.CONTENT_DB.prepare("CREATE INDEX IF NOT EXISTS idx_content_questions_status ON content_questions(status)").run();
  await env.CONTENT_DB.prepare("CREATE TABLE IF NOT EXISTS dashboard_content_items (collection_name TEXT NOT NULL CHECK(collection_name IN ('modelTests','jobCirculars','notices')), document_id TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('draft','published')), payload_json TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(collection_name,document_id))").run();
  await env.CONTENT_DB.prepare("CREATE INDEX IF NOT EXISTS idx_dashboard_content_status ON dashboard_content_items(collection_name,status)").run();
  await env.CONTENT_DB.prepare("CREATE TABLE IF NOT EXISTS dashboard_content_sync_state (collection_name TEXT PRIMARY KEY CHECK(collection_name IN ('questions','modelTests','jobCirculars','notices')), complete INTEGER NOT NULL DEFAULT 0, synced_at TEXT NOT NULL, document_count INTEGER NOT NULL DEFAULT 0)").run();
  await env.CONTENT_DB.prepare("CREATE TABLE IF NOT EXISTS dashboard_student_count_cache (id INTEGER PRIMARY KEY CHECK(id=1),total_students INTEGER NOT NULL,updated_at TEXT NOT NULL)").run();
  const syncStateSql=await env.CONTENT_DB.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='dashboard_content_sync_state'").first<{sql:string}>();
  if(syncStateSql?.sql&&!syncStateSql.sql.includes("'questions'")){
   await env.CONTENT_DB.prepare("ALTER TABLE dashboard_content_sync_state RENAME TO dashboard_content_sync_state_legacy").run();
   await env.CONTENT_DB.prepare("CREATE TABLE dashboard_content_sync_state (collection_name TEXT PRIMARY KEY CHECK(collection_name IN ('questions','modelTests','jobCirculars','notices')), complete INTEGER NOT NULL DEFAULT 0, synced_at TEXT NOT NULL, document_count INTEGER NOT NULL DEFAULT 0)").run();
   await env.CONTENT_DB.prepare("INSERT OR IGNORE INTO dashboard_content_sync_state(collection_name,complete,synced_at,document_count) SELECT collection_name,complete,synced_at,document_count FROM dashboard_content_sync_state_legacy WHERE collection_name IN ('modelTests','jobCirculars','notices')").run();
   await env.CONTENT_DB.prepare("DROP TABLE dashboard_content_sync_state_legacy").run();
  }
  await env.CONTENT_DB.prepare("CREATE TABLE IF NOT EXISTS dashboard_question_items (document_id TEXT PRIMARY KEY,status TEXT NOT NULL CHECK(status IN ('draft','review','published')),payload_json TEXT NOT NULL,updated_at TEXT NOT NULL)").run();
  // Read-through cache for app configuration; existing D1 rows remain untouched.
  await env.CONTENT_DB.prepare("CREATE TABLE IF NOT EXISTS app_config_cache (document_id TEXT PRIMARY KEY,payload_json TEXT NOT NULL,updated_at TEXT NOT NULL)").run();
  await env.CONTENT_DB.prepare("CREATE TABLE IF NOT EXISTS model_test_sessions (uid TEXT NOT NULL,test_id TEXT NOT NULL,started_at TEXT NOT NULL,expires_at TEXT NOT NULL,submitted_at TEXT,session_json TEXT NOT NULL,PRIMARY KEY(uid,test_id))").run();
  await env.CONTENT_DB.prepare("CREATE TABLE IF NOT EXISTS model_test_attempts (uid TEXT NOT NULL,test_id TEXT NOT NULL,result_json TEXT NOT NULL,submitted_at TEXT NOT NULL,PRIMARY KEY(uid,test_id))").run();
  await env.CONTENT_DB.prepare("CREATE INDEX IF NOT EXISTS idx_dashboard_question_status ON dashboard_question_items(status)").run();

  contentSchemaReady.add(env.CONTENT_DB);
 }
}
function decodeFirestoreValue(value:any):any{
 if(!value||typeof value!=="object")return value;
 if(Object.prototype.hasOwnProperty.call(value,"stringValue"))return value.stringValue;
 if(Object.prototype.hasOwnProperty.call(value,"integerValue"))return Number(value.integerValue);
 if(Object.prototype.hasOwnProperty.call(value,"doubleValue"))return Number(value.doubleValue);
 if(Object.prototype.hasOwnProperty.call(value,"booleanValue"))return value.booleanValue;
 if(Object.prototype.hasOwnProperty.call(value,"timestampValue"))return value.timestampValue;
 if(Object.prototype.hasOwnProperty.call(value,"nullValue"))return null;
 if(value.arrayValue)return (value.arrayValue.values||[]).map(decodeFirestoreValue);
 if(value.mapValue)return decodeFirestoreFields(value.mapValue.fields||{});
 return value;
}
function decodeFirestoreFields(fields:any):any{
 if(!fields||typeof fields!=="object"||Array.isArray(fields))return {};
 return Object.fromEntries(Object.entries(fields).map(([key,value])=>[key,decodeFirestoreValue(value)]));
}
async function publicContentListRequest(req:Request,env:Env){
 const b=await body(req),collection=String(b.collection||"");
 if(!["jobCirculars","notices","modelTests"].includes(collection))return respond(req,{success:false,message:"কনটেন্টের ধরন সঠিক নয়।"},400);
 try{
  await ensureContentSchema(env);
  if(collection==="modelTests"||collection==="notices"){const state=await env.CONTENT_DB.prepare("SELECT complete FROM dashboard_content_sync_state WHERE collection_name=?").bind(collection).first<{complete:number}>();if(Number(state?.complete)!==1)return respond(req,{success:false,message:collection==="modelTests"?"Model Test-এর D1 ব্যাকফিল সম্পূর্ণ নয়।":"Notice-এর D1 ব্যাকফিল সম্পূর্ণ নয়।"},503)}
  const result=await env.CONTENT_DB.prepare("SELECT document_id,payload_json FROM dashboard_content_items WHERE collection_name=? AND status='published' ORDER BY updated_at DESC LIMIT 100").bind(collection).all<any>();
  const items=(result.results||[]).map((row:any)=>{let payload:any={};try{payload=JSON.parse(row.payload_json)}catch{return null}const data=payload?.fields?decodeFirestoreFields(payload.fields):payload;return {id:String(row.document_id),...data,status:"published"}}).filter(Boolean);
  return respond(req,{success:true,source:"cloudflare-d1",items});
 }catch(error){
  console.error("PUBLIC_CONTENT_D1_READ_FAILED",collection,error instanceof Error?error.message:String(error));
  return respond(req,{success:false,message:"Cloudflare কনটেন্ট পাওয়া যায়নি।"},503);
 }
}
async function syncContent(req:Request,env:Env){
 const who=await firebaseUser(env,bearerToken(req.headers.get("Authorization")||"")||"");
 if(!who)return respond(req,{success:false,message:"লগইন সেশন মেয়াদোত্তীর্ণ।"},401);
 if(!who.admin)return respond(req,{success:false,message:"শুধু অনুমোদিত Admin প্রশ্ন সিঙ্ক করতে পারবেন।"},403);
 const b=await largeBody(req),action=String(b.action||"upsert"),items=Array.isArray(b.items)?b.items:[b];
 if(!items.length||items.length>25)return respond(req,{success:false,message:"একবারে ১–২৫টি প্রশ্ন সিঙ্ক করা যাবে।"},400);
 await ensureContentSchema(env);
 const statements:any[]=[];
 for(const item of items as any[]){
  const id=String(item?.id||"");
  if(!id||id!==id.trim()||id.includes("/")||/[\u0000-\u001f\u007f]/.test(id)||new TextEncoder().encode(id).length>1500)return respond(req,{success:false,message:"প্রশ্নের ID সঠিক নয়।"},400);
  if(action==="delete"||action==="unpublish"){
   statements.push(env.CONTENT_DB.prepare("DELETE FROM content_questions WHERE id=?").bind(id));
   continue;
  }
  const q=item.question,key=String(item.correctOptionKey||"");
  if(!q||typeof q!=="object"||Array.isArray(q)||q.status!=="published"||q.answerKeySeparated!==true||Object.prototype.hasOwnProperty.call(q,"correctOptionKey")||!["A","B","C","D"].includes(key)||typeof q.questionText!=="string"||!q.questionText.trim()||typeof q.subjectId!=="string"||typeof q.chapter!=="string"||!q.options||!["A","B","C","D"].every(k=>typeof q.options[k]==="string"&&q.options[k].trim()))return respond(req,{success:false,message:"প্রকাশিত প্রশ্ন বা আলাদা উত্তরমালার তথ্য সঠিক নয়।"},400);
  const updatedAt=new Date().toISOString(),safeQuestion={questionText:q.questionText,subjectId:q.subjectId,subject:String(q.subject||""),chapter:q.chapter,topicId:String(q.topicId||""),topic:String(q.topic||""),subtopicId:String(q.subtopicId||""),subtopic:String(q.subtopic||""),options:q.options,explanation:String(q.explanation||""),questionImages:Array.isArray(q.questionImages)?q.questionImages:(Array.isArray(q.question_image_paths)?q.question_image_paths:[]),explanationImages:Array.isArray(q.explanationImages)?q.explanationImages:(Array.isArray(q.solve_note_image_paths)?q.solve_note_image_paths:[]),difficulty:String(q.difficulty||""),exam:q.exam&&typeof q.exam==="object"?q.exam:null,examCategory:String(q.examCategory||""),examAppearances:Array.isArray(q.examAppearances)?q.examAppearances:[],questionNumber:String(q.questionNumber||""),status:"published",answerKeySeparated:true};
  statements.push(env.CONTENT_DB.prepare("INSERT INTO content_questions(id,question_json,status,updated_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET question_json=excluded.question_json,status=excluded.status,updated_at=excluded.updated_at").bind(id,JSON.stringify(safeQuestion),"published",updatedAt));
  statements.push(env.CONTENT_DB.prepare("INSERT INTO content_answers(question_id,correct_option_key,updated_at) VALUES(?,?,?) ON CONFLICT(question_id) DO UPDATE SET correct_option_key=excluded.correct_option_key,updated_at=excluded.updated_at").bind(id,key,updatedAt));
 }
 await env.CONTENT_DB.batch(statements);
 return respond(req,{success:true,action,count:items.length});
}
async function d1Question(env:Env,id:string){
 await ensureContentSchema(env);
 const row=await env.CONTENT_DB.prepare("SELECT question_json FROM content_questions WHERE id=? AND status='published'").bind(id).first<{question_json:string}>();
 if(!row)return null;
 const q=JSON.parse(row.question_json);
 return {fields:{status:{stringValue:"published"},answerKeySeparated:{booleanValue:true},subjectId:{stringValue:q.subjectId||""},chapter:{stringValue:q.chapter||""},topicId:{stringValue:q.topicId||""},subtopicId:{stringValue:q.subtopicId||""}}};
}
async function d1Answer(env:Env,id:string){
 await ensureContentSchema(env);
 const row=await env.CONTENT_DB.prepare("SELECT correct_option_key FROM content_answers WHERE question_id=?").bind(id).first<{correct_option_key:string}>();
 return row?.correct_option_key||"";
}

async function publishedUniversalQuestion(env:Env,id:string){
 if(!/^q_[a-f0-9]{64}$/.test(id))return null;
 const row=await env.CONTENT_DB.prepare("SELECT payload_json FROM universal_questions WHERE id=? AND status='published'").bind(id).first<{payload_json:string}>();
 if(!row)return null;
 let payload:any;
 try{payload=JSON.parse(row.payload_json)}catch{throw Error("UNIVERSAL_QUESTION_INVALID_JSON")}
 if(!payload||typeof payload!=="object"||!["A","B","C","D"].includes(String(payload.answer||"")))return null;
 return payload;
}

export function mapUniversalQuestionForStudent(id:string,payload:any){
 const source=payload?.sourceMetadata||{},history=(Array.isArray(payload?.examHistory)?payload.examHistory:[]).map((item:any)=>{
  const exam=item?.exam||{},slug=String(item?.examSlug||item?.examId||exam.slug||exam.id||"");
  const institutionId=String(item?.institutionId||exam.institutionId||payload?.institutionId||"");
  const institutionName=String(item?.institutionName||exam.institutionName||payload?.institutionName||"");
  const name=String(item?.examName||exam.title||exam.name||slug.replace(/_/g," ")||"");
  const date=String(item?.examDate||exam.date||exam.examDate||"");
  return {appearanceId:String(item?.appearanceId||[institutionId,slug,String(item?.questionNumber??"")].filter(Boolean).join(":")),categoryId:String(item?.categoryId||exam.categoryId||payload?.categoryId||(slug.toLowerCase().includes("bcs")?"bcs":institutionId||"other")),institutionId,institutionName,name,year:String(item?.year||exam.year||date.match(/^\d{4}/)?.[0]||""),stage:String(item?.stage||exam.stage||(slug.toLowerCase().includes("bcs")?"প্রিলিমিনারি":"")),set:String(item?.setCode||exam.setCode||exam.set_code||""),date,questionNumber:String(item?.questionNumber??item?.sourceId??"")};
 }).sort((a:any,b:any)=>String(b.date).localeCompare(String(a.date))||String(b.name).localeCompare(String(a.name),"bn",{numeric:true}));
 const latest=history[0]||null,subjectId=String(payload?.subjectId||"");
 const subjectLabels:Record<string,string>={bn:"বাংলা",bangla:"বাংলা",en:"English",english:"English",math:"গণিত",mathematics:"গণিত",gk:"সাধারণ জ্ঞান",science:"সাধারণ বিজ্ঞান",ict:"কম্পিউটার ও তথ্যপ্রযুক্তি",computer:"কম্পিউটার ও তথ্যপ্রযুক্তি",mental:"মানসিক দক্ষতা",mental_ability:"মানসিক দক্ষতা",ethics:"নৈতিকতা, মূল্যবোধ ও সুশাসন",geography:"ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা",other:"অন্যান্য"};
 const subjectName=String(payload?.subjectBn||source.sourceSubjectBn||payload?.subjectName||payload?.subjectEn||subjectLabels[subjectId.toLowerCase()]||subjectId);
 const questionImages=Array.isArray(payload?.questionImages)?payload.questionImages:(Array.isArray(payload?.question_image_paths)?payload.question_image_paths:[]);
 const explanationImages=Array.isArray(payload?.explanationImages)?payload.explanationImages:(Array.isArray(payload?.solve_note_image_paths)?payload.solve_note_image_paths:[]);
 return {id:String(id),subjectId,subjectName,chapter:String(payload?.chapterName||payload?.chapter||payload?.subjectBn||subjectName),topicId:String(payload?.topicId||payload?.topicIds?.[0]||""),topic:String(payload?.topicName||payload?.topic||""),subtopicId:String(payload?.subtopicId||payload?.subtopicIds?.[0]||""),subtopic:String(payload?.subtopicName||payload?.subtopic||""),question:String(payload?.question||payload?.questionText||""),options:{A:String(payload?.options?.A||""),B:String(payload?.options?.B||""),C:String(payload?.options?.C||""),D:String(payload?.options?.D||"")},explanation:String(payload?.explanation||payload?.solve_note||payload?.solveNote||""),questionImages,explanationImages,difficulty:String(payload?.difficulty||""),exam:latest,examCategory:String(latest?.categoryId||payload?.categoryId||payload?.institutionId||"other"),examAppearances:history,questionNumber:String(latest?.questionNumber||source.sourceQuestionNumber||"")};
}

/** Keep every recorded exam appearance of a published canonical MCQ. */
/** Expand each explicitly published exam appearance into its own exam-bank row.
 * Keep the complete appearance list on every copy so question history remains intact.
 * Common Questions is built separately from the unexpanded canonical rows.
 */
export function expandPublishedExamOccurrences(rows:any[]){
 const expanded:any[]=[];
 for(const row of rows){
  const appearances=Array.isArray(row?.publishedExamAppearances)&&row.publishedExamAppearances.length
   ?row.publishedExamAppearances
   :(row?.publishedExam?[row.publishedExam]:[]);
  for(const appearance of appearances){
   if(!appearance||typeof appearance!=="object"||!String(appearance.name||"").trim())continue;
   expanded.push({
    ...row,
    publishedExam:{...appearance},
    exam:{...appearance},
    examAppearances:(Array.isArray(row.examAppearances)?row.examAppearances:[]).map((item:any)=>({...item})),
    publishedExamAppearances:(Array.isArray(row.publishedExamAppearances)?row.publishedExamAppearances:appearances).map((item:any)=>({...item})),
    examCategory:String(appearance.categoryId||row.examCategory||"other"),
    questionNumber:String(appearance.questionNumber||row.questionNumber||"")
   });
  }
 }
 return expanded;
}

/** Collapse published duplicate records that differ only by question punctuation, while preserving their exam appearances. */
export function mergePublishedDuplicateExamHistory(rows:any[],_payloadById:Map<string,any>){
 const normalizeText=(value:any)=>String(value??"").normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}\s]/gu," ").replace(/\s+/g," ").trim();
 const groups:any[]=[];
 const byCanonicalMcq=new Map<string,any>();
 const mergeAppearances=(target:any,source:any)=>{
  const appearances=[...(Array.isArray(target.examAppearances)?target.examAppearances:[]),...(Array.isArray(source.examAppearances)?source.examAppearances:[])],seen=new Set<string>();
  target.examAppearances=appearances.filter((item:any)=>{const id=[item.categoryId||"",item.name||"",item.year||"",item.stage||""].map(value=>String(value).normalize("NFKC").replace(/\s+/g," ").trim().toLocaleLowerCase()).join("|");if(seen.has(id))return false;seen.add(id);return true}).sort((a:any,b:any)=>String(b.date||"").localeCompare(String(a.date||""))||String(b.name||"").localeCompare(String(a.name||""),"bn",{numeric:true}));
  target.exam=target.examAppearances[0]||target.exam||source.exam||null;
  target.examCategory=String(target.exam?.categoryId||target.examCategory||source.examCategory||"other");
  target.questionNumber=String(target.exam?.questionNumber||target.questionNumber||"");
 };
 for(const row of rows){
  const question=normalizeText(row?.question),subject=String(row?.subjectId||"");
  const payload=_payloadById.get(String(row?.id||""))||{};
  const options=payload.options||row?.options||{};
  const choices=["A","B","C","D"].map(key=>normalizeText(options[key]??options[key.toLowerCase()]??"")).sort();
  const canonicalKey=question&&subject&&choices.every(Boolean)?JSON.stringify([subject,question,choices]):"";
  const target=canonicalKey?byCanonicalMcq.get(canonicalKey):null;
  if(!target){
   groups.push(row);
   if(canonicalKey)byCanonicalMcq.set(canonicalKey,row);
  }else mergeAppearances(target,row);
 }
 // Different option sets can still be exam variants of one Common MCQ.
 // Preserve every row's own options and answer key for its exam bank.
 const commonGroups=new Map<string,any[]>();
 const genericStems=new Set(["choose the correct sentence","choose correct sentence","choose the correct option","select the correct answer","select the correct option","fill in the blank","fill in the blanks","choose the right sentence","which sentence is correct","শুদ্ধ বাক্য কোনটি","নিচের কোন বাক্যটি শুদ্ধ"]);
 for(const row of groups){
  const payload=_payloadById.get(String(row?.id||""))||{};
  const subject=String(row?.subjectId||"");
  const question=normalizeText(row?.question);
  const answerKey=String(payload.answer||"").toUpperCase();
  const options=payload.options||row?.options||{};
  const correctAnswer=normalizeText(options[answerKey]??options[answerKey.toLowerCase()]??"");
  if(!subject||!question||!correctAnswer||genericStems.has(question))continue;
  const key=JSON.stringify([subject,question,correctAnswer]);
  if(!commonGroups.has(key))commonGroups.set(key,[]);
  commonGroups.get(key)!.push(row);
 }
 for(const [key,variants] of commonGroups){
  const appearances=variants.flatMap(row=>Array.isArray(row.examAppearances)?row.examAppearances:[]);
  const seen=new Set<string>();
  const commonAppearances=appearances.filter((item:any)=>{
   const examKey=[item.categoryId||"",item.name||"",item.year||"",item.stage||""].map((v:any)=>String(v).normalize("NFKC").replace(/\s+/g," ").trim().toLocaleLowerCase()).join("|");
   if(seen.has(examKey))return false;seen.add(examKey);return true;
  }).sort((a:any,b:any)=>String(b.date||"").localeCompare(String(a.date||""))||String(b.name||"").localeCompare(String(a.name||""),"bn",{numeric:true}));
  if(commonAppearances.length<2)continue;
  for(const row of variants){
   row.commonMcqKey=key;
   row.commonExamAppearances=commonAppearances.map((item:any)=>({...item}));
  }
 }
 return groups;
}

/** Group Common Questions by subject, normalized stem, and normalized correct-answer text. */
export function groupCommonPublishedQuestions(rows:any[],payloadById:Map<string,any>){
 const normalizeText=(value:any)=>String(value??"").normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}\s]/gu," ").replace(/\s+/g," ").trim();
 const groups:any[]=[];
 const byCommonKey=new Map<string,any>();
 const genericStems=new Set(["choose the correct sentence","choose correct sentence","choose the correct option","select the correct answer","select the correct option","fill in the blank","fill in the blanks","choose the right sentence","which sentence is correct","শুদ্ধ বাক্য কোনটি","নিচের কোন বাক্যটি শুদ্ধ"]);
 const mergeAppearances=(target:any,source:any)=>{
  const appearances=[...(Array.isArray(target.examAppearances)?target.examAppearances:[]),...(Array.isArray(source.examAppearances)?source.examAppearances:[])],seen=new Set<string>();
  target.examAppearances=appearances.filter((item:any)=>{
   const key=[item.categoryId||"",item.name||"",item.year||"",item.stage||""].map(value=>String(value).normalize("NFKC").replace(/\s+/g," ").trim().toLocaleLowerCase()).join("|");
   if(seen.has(key))return false;seen.add(key);return true;
  }).sort((a:any,b:any)=>String(b.date||"").localeCompare(String(a.date||""))||String(b.name||"").localeCompare(String(a.name||""),"bn",{numeric:true}));
  target.exam=target.examAppearances[0]||target.exam||source.exam||null;
  target.examCategory=String(target.exam?.categoryId||target.examCategory||source.examCategory||"other");
  target.questionNumber=String(target.exam?.questionNumber||target.questionNumber||"");
 };
 for(const row of rows){
  const payload=payloadById.get(String(row?.id||""))||{};
  const subject=String(row?.subjectId||"");
  const question=normalizeText(row?.question);
  const answerKey=String(payload.answer||"").toUpperCase();
  const options=payload.options||row?.options||{};
  const correctAnswer=normalizeText(options[answerKey]??options[answerKey.toLowerCase()]??"");
  const commonKey=subject&&question&&correctAnswer&&!genericStems.has(question)?JSON.stringify([subject,question,correctAnswer]):"";
  const target=commonKey?byCommonKey.get(commonKey):null;
  if(!target){
   const copy={...row,examAppearances:[...(Array.isArray(row?.examAppearances)?row.examAppearances:[])]};
   groups.push(copy);
   if(commonKey)byCommonKey.set(commonKey,copy);
  }else mergeAppearances(target,row);
 }
 return groups.filter(group=>Array.isArray(group.examAppearances)&&group.examAppearances.length>=2);
}

export function filterPublishedExamAppearances(mapped:any,publishedExams:any,sourceMetadata:any={}){
 const appearances=Array.isArray(mapped.examAppearances)?mapped.examAppearances:[];
 const normalize=(value:any)=>String(value??"").normalize("NFKC").trim().replace(/\s+/g," ").replace(/(\d+)(?:st|nd|rd|th)\b/gi,"$1th").toLocaleLowerCase();
 // One MCQ must list a given exam identity only once, even if duplicate published records carry different question numbers or sets.
 const identityFields=["name","year","stage","categoryId"];
 const selectedList:any[]=[];
 const selectedKeys=new Set<string>();
 for(const item of (Array.isArray(publishedExams)?publishedExams:[publishedExams])){
  if(!item||typeof item!=="object"||!String(item.name||"").trim())continue;
  const key=identityFields.map(field=>normalize(item[field])).join("|");
  if(selectedKeys.has(key))continue;
  selectedKeys.add(key);
  selectedList.push(item);
 }
 const fields=["name","year","stage","set","categoryId"];
 const matches=(appearance:any,expected:any)=>!!expected&&fields.every(field=>{
  const wanted=normalize(expected[field]);
  if(!wanted)return true;
  const actual=normalize(appearance[field]);
  return !!actual&&actual===wanted;
 });
 const allowed:any[]=[];
 for(const selected of selectedList){
  const match=appearances.find((appearance:any)=>matches(appearance,selected));
  const item=match||selected;
  const key=fields.map(field=>normalize(item[field])).join("|");
  if(!allowed.some(existing=>fields.map(field=>normalize(existing[field])).join("|")===key))allowed.push(item);
 }
 const sourceName=String(sourceMetadata?.sourceExamTitle||"").trim();
 if(!allowed.length&&!selectedList.length&&sourceName){
  const sourceAppearance=appearances.find((appearance:any)=>normalize(appearance.name)===normalize(sourceName));
  if(sourceAppearance&&appearances.length===1)allowed.push(sourceAppearance);
 }
 if(!allowed.length&&!selectedList.length&&appearances.length===1)allowed.push(appearances[0]);
 mapped.examAppearances=allowed;
 mapped.exam=allowed[0]||null;
 mapped.publishedExamAppearances=selectedList;
 mapped.examCategory=String(mapped.exam?.categoryId||mapped.examCategory||"other");
 mapped.questionNumber=String(mapped.exam?.questionNumber||mapped.questionNumber||"");
 return mapped;
}


function firestoreValueToJs(value:any):any{
 if(!value||typeof value!=="object")return value??null;
 if(Object.prototype.hasOwnProperty.call(value,"stringValue"))return value.stringValue;
 if(Object.prototype.hasOwnProperty.call(value,"integerValue"))return Number(value.integerValue);
 if(Object.prototype.hasOwnProperty.call(value,"doubleValue"))return Number(value.doubleValue);
 if(Object.prototype.hasOwnProperty.call(value,"booleanValue"))return value.booleanValue;
 if(Object.prototype.hasOwnProperty.call(value,"timestampValue"))return value.timestampValue;
 if(Object.prototype.hasOwnProperty.call(value,"nullValue"))return null;
 if(value.arrayValue)return(value.arrayValue.values||[]).map(firestoreValueToJs);
 if(value.mapValue)return Object.fromEntries(Object.entries(value.mapValue.fields||{}).map(([k,v])=>[k,firestoreValueToJs(v)]));
 return null;
}
function firestoreDocData(doc:any){return Object.fromEntries(Object.entries(doc?.fields||{}).map(([k,v])=>[k,firestoreValueToJs(v)]))}
function bcsHomeSubjectId(label:string){
 const value=String(label||"").normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
 if(["বাংলা ভাষা ও সাহিত্য","বাংলা","bangla","bengali"].includes(value))return"bn";
 if(["english language & literature","english","ইংরেজি","ইংরেজি ভাষা ও সাহিত্য"].includes(value))return"en";
 if(["বাংলাদেশ বিষয়াবলি","বাংলাদেশ বিষয়াবলি","আন্তর্জাতিক বিষয়াবলি","আন্তর্জাতিক বিষয়াবলি","ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা","geography, environment & disaster management","bangladesh affairs","international affairs","ethics, values & good governance","নৈতিকতা, মূল্যবোধ ও সুশাসন"].includes(value))return"gk";
 if(["গাণিতিক যুক্তি","mathematical reasoning","গণিত","mathematics"].includes(value))return"math";
 if(["সাধারণ বিজ্ঞান","general science","বিজ্ঞান"].includes(value))return"science";
 if(["কম্পিউটার ও তথ্যপ্রযুক্তি","computer & information technology","কম্পিউটার","computer","ict"].includes(value))return"ict";
 if(["মানসিক দক্ষতা","mental ability"].includes(value))return"mental";
 return"other";
}
let cachedBcsDataset:any=null,cachedBcsDatasetUntil=0,bcsDatasetLoad:Promise<any>|null=null;
async function fetchCanonicalUniversalDataset(){
 if(cachedBcsDataset&&cachedBcsDatasetUntil>Date.now())return cachedBcsDataset;
 if(bcsDatasetLoad)return bcsDatasetLoad;
 bcsDatasetLoad=(async()=>{
  const url="https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/bcs_db/dataset/universal_admin_questions.json";
  const response=await fetch(url,{headers:{accept:"application/json","cache-control":"no-cache"},cache:"no-store"});
  if(!response.ok)throw Error("GITHUB_UNIVERSAL_DATASET_READ_FAILED:"+response.status);
  const dataset=await response.json() as any;
  if(Number(dataset?.schemaVersion)!==1||!Array.isArray(dataset?.questions))throw Error("GITHUB_UNIVERSAL_DATASET_INVALID");
  const ids=new Set<string>();
  for(const item of dataset.questions){
   const id=String(item?.id||item?.payload?.id||"");
   if(!/^q_[a-f0-9]{64}$/.test(id)||!item?.payload||typeof item.payload!=="object"||ids.has(id))throw Error("GITHUB_UNIVERSAL_DATASET_RECORD_INVALID");
   ids.add(id);
  }
  cachedBcsDataset=dataset;cachedBcsDatasetUntil=Date.now()+300000;
  return dataset;
 })();
 try{return await bcsDatasetLoad}catch(error){cachedBcsDataset=null;cachedBcsDatasetUntil=0;throw error}finally{bcsDatasetLoad=null}
}
async function fetchChapterPracticeCatalogForStudent(){
 const url="https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/chapterSubjects/catalog.json";
 const response=await fetch(url,{headers:{accept:"application/json","cache-control":"no-cache"},cache:"no-store"});
 if(!response.ok)throw Error("GITHUB_CHAPTER_PRACTICE_CATALOG_READ_FAILED:"+response.status);
 const catalog=await response.json() as any;
 if(catalog?.sourceOfTruth!=="github"||!Array.isArray(catalog.groups))throw Error("GITHUB_CHAPTER_PRACTICE_CATALOG_INVALID");
 return catalog;
}
let cachedBcsUniversalIndex:{dataset:any;statusUpdatedAt:string;deletionUpdatedAt:string;catalogFingerprint:string;rows:any[];commonRows:any[];byId:Map<string,any>}|null=null;
async function githubUniversalIndex(){
 const dataset=await fetchCanonicalUniversalDataset();
 const catalog=await fetchChapterPracticeCatalogForStudent().catch(error=>{console.error("CHAPTER_PRACTICE_CATALOG_ENRICHMENT_UNAVAILABLE",error instanceof Error?error.message:String(error));return null;});
 const catalogFingerprint=catalog?JSON.stringify(catalog):"";
 // Student MCQ reads remain GitHub-only: apply the canonical status-only snapshot
 // so Publish actions become visible without rewriting the master question dataset.
 const [statusSnapshot,deletionSnapshot]=await Promise.all([readUniversalQuestionStatusSnapshot(),readUniversalQuestionDeletionSnapshot()]);
 const studentDataset={...dataset,questions:dataset.questions.map((record:any)=>({...record}))};
 overlayUniversalQuestionStatuses(studentDataset,statusSnapshot);
 const deletedIds=new Set((deletionSnapshot.questionDeletions||[]).filter(item=>item.deleted===true).map(item=>String(item.id)));
 const publishedExamById=new Map((statusSnapshot.questionStatuses||[]).map(item=>[String(item.id),Array.isArray(item.publishedExamAppearances)&&item.publishedExamAppearances.length?item.publishedExamAppearances:(item.publishedExam?[item.publishedExam]:[])]));
 const statusUpdatedAt=String(statusSnapshot.updatedAt||""),deletionUpdatedAt=String(deletionSnapshot.updatedAt||"");
 if(cachedBcsUniversalIndex?.dataset===dataset&&cachedBcsUniversalIndex.statusUpdatedAt===statusUpdatedAt&&cachedBcsUniversalIndex.deletionUpdatedAt===deletionUpdatedAt&&cachedBcsUniversalIndex.catalogFingerprint===catalogFingerprint)return cachedBcsUniversalIndex;
 const chapterPracticeMappingByQuestion=new Map<string,any>();
 for(const group of catalog?.groups||[]){
  const visit=(node:any,parentChapter:any)=>{
   const mapping=node?.questionMapping,ids=Array.isArray(mapping?.questionIds)?mapping.questionIds:[];
   const chapterNode=parentChapter||node;
   for(const questionId of ids){
    const id=String(questionId||"");
    if(/^q_[a-f0-9]{64}$/.test(id))chapterPracticeMappingByQuestion.set(id,{subjectId:String(group.subjectId||"bn"),chapter:String(chapterNode.title||""),topicId:String(node.id||""),topic:parentChapter?String(node.title||""):"",subtopicId:"",subtopic:""});
   }
   for(const child of Array.isArray(node?.topics)?node.topics:[])visit(child,chapterNode);
   for(const child of Array.isArray(node?.subtopics)?node.subtopics:[])visit(child,parentChapter||node);
  };
  for(const chapter of Array.isArray(group?.chapters)?group.chapters:[])visit(chapter,null);
 }
 const byId=new Map<string,any>(),rows:any[]=[];
 for(const record of studentDataset.questions){
  const id=String(record?.id||record?.payload?.id||"");
  const payload=record?.payload||{};
  const status=String(record?.status||payload?.status||"").toLowerCase();
  if(record?.deleted===true||deletedIds.has(id)||status!=="published")continue;
  if(!/^q_[a-f0-9]{64}$/.test(id))continue;
  const answer=String(payload.answer||"").toUpperCase();
  if(!["A","B","C","D"].includes(answer))continue;
  const mapped:{[key:string]:any}=mapUniversalQuestionForStudent(id,payload);
  const chapterMapping=chapterPracticeMappingByQuestion.get(id);
  if(chapterMapping){
   mapped.subjectId=chapterMapping.subjectId||mapped.subjectId;
   mapped.chapter=chapterMapping.chapter||mapped.chapter;
   mapped.topicId=chapterMapping.topicId||mapped.topicId;
   mapped.topic=chapterMapping.topic||mapped.topic;
   mapped.subtopicId=chapterMapping.subtopicId||"";
   mapped.subtopic=chapterMapping.subtopic||"";
  }
  // The canonical payload can contain appearances from exams that are not published.
  // Never expose those appearances in the student-facing Published MCQ history.
  const publishedExams=publishedExamById.get(id)||[];
  filterPublishedExamAppearances(mapped,publishedExams,payload.sourceMetadata);
  mapped.publishedExam=publishedExams[0]?.name?{...publishedExams[0]}:null;
  if(!mapped.subjectId||!mapped.chapter||(!mapped.question&&!mapped.questionImages?.length)||!["A","B","C","D"].every(key=>mapped.options?.[key]))continue;
  byId.set(id,payload);rows.push(mapped);
 }
 const studentRows=expandPublishedExamOccurrences(rows);
 const commonRows=groupCommonPublishedQuestions(rows,byId);
 const index={dataset,statusUpdatedAt,deletionUpdatedAt,catalogFingerprint,rows:studentRows,commonRows,byId};
 cachedBcsUniversalIndex=index;
 return index;
}
async function githubPublishedQuestionsFallback(filters:{subjectId:string;chapter:string;topicId:string;subtopicId:string;commonOnly?:boolean}){
 const index=await githubUniversalIndex();
 const sourceRows=filters.commonOnly?index.commonRows:index.rows;
 return sourceRows.filter((mapped:any)=>
  (!filters.subjectId||mapped.subjectId===filters.subjectId)&&
  (!filters.chapter||mapped.chapter===filters.chapter)&&
  (!filters.topicId||mapped.topicId===filters.topicId)&&
  (!filters.subtopicId||mapped.subtopicId===filters.subtopicId)&&
  mapped.subjectId&&mapped.chapter&&(mapped.question||mapped.questionImages?.length)&&["A","B","C","D"].every(k=>mapped.options?.[k])
 );
}
async function publishedGitHubUniversalQuestion(id:string){
 if(!/^q_[a-f0-9]{64}$/.test(id))return null;
 const index=await githubUniversalIndex(),payload=index.byId.get(id);
 if(!payload||!["A","B","C","D"].includes(String(payload.answer||"")))return null;
 return payload;
}


async function publishedFirestoreAnswer(env:Env,id:string){
 const question=await firestoreGet(env,"questions/"+encodeURIComponent(id));
 if(!question||fsString(question,"status")!=="published"||question.fields?.answerKeySeparated?.booleanValue!==true)return null;
 const answer=await firestoreGet(env,"questionAnswers/"+encodeURIComponent(id)),correct=fsString(answer,"correctOptionKey");
 return["A","B","C","D"].includes(correct)?{question,correct}:null;
}

/** Conservative audit classification: a server or transport failure cannot prove no write occurred. */
export function classifyProgressRecoveryWriteFailure(dispatched:boolean,httpStatus:number|null):"failed"|"unknown"{
 if(!dispatched)return "failed";
 if(httpStatus!==null&&httpStatus>=400&&httpStatus<500&&httpStatus!==408&&httpStatus!==429)return "failed";
 return "unknown";
}

export function bearerToken(header:string){const match=header.match(/^Bearer\s+(.+)$/i);return match?.[1]||null}



async function publishedQuestionsRequest(req:Request,env:Env){
 const b=await body(req),subjectId=String(b.subjectId||""),chapter=String(b.chapter||""),topicId=String(b.topicId||""),subtopicId=String(b.subtopicId||""),commonOnly=b.commonOnly===true;
 // Only the published Common Questions catalogue is public; personal practice and answer endpoints remain authenticated.
 if(!commonOnly){
  const idToken=bearerToken(req.headers.get("Authorization")||"");
  if(!idToken)return respond(req,{success:false,message:"প্রশ্ন দেখতে লগইন করুন।"},401);
  const who=await firebaseUser(env,idToken);
  if(!who)return respond(req,{success:false,message:"লগইন সেশন মেয়াদোত্তীর্ণ। আবার লগইন করুন।"},401);
 }
 if(subjectId.length>100||chapter.length>200||topicId.length>100||subtopicId.length>100)return respond(req,{success:false,message:"বিষয়, অধ্যায় বা টপিকের নাম সঠিক নয়।"},400);
 const matches=(q:any)=>(
  (!subjectId||q.subjectId===subjectId)&&(!chapter||q.chapter===chapter)&&
  (!topicId||q.topicId===topicId)&&(!subtopicId||q.subtopicId===subtopicId)&&
  q.subjectId&&q.chapter&&(q.question||q.questionImages?.length)&&["A","B","C","D"].every(k=>q.options?.[k])
 );
 // GitHub is the exclusive read source for MCQ content and Publish status.
 try{
  const rows=await githubPublishedQuestionsFallback({subjectId,chapter,topicId,subtopicId,commonOnly});
  const response=respond(req,{success:true,rows,source:"github-json"});
  // Published MCQ history is status-dependent; never let browser/CDN caches
  // keep an older unfiltered examAppearances payload.
  const headers=new Headers(response.headers);
  headers.set("cache-control","no-store, no-cache, must-revalidate, max-age=0");
  headers.set("cdn-cache-control","no-store");
  headers.set("pragma","no-cache");
  return new Response(response.body,{status:response.status,headers});
 }catch(error){
  console.error("QUESTION_LIST_GITHUB_READ_FAILED",error instanceof Error?error.message:String(error));
  return respond(req,{success:false,message:"GitHub থেকে প্রশ্নের তালিকা পড়া যাচ্ছে না। কিছুক্ষণ পর আবার চেষ্টা করুন।"},503);
 }
}

async function practiceHistoryRequest(req:Request,env:Env){
 const token=bearerToken(req.headers.get("Authorization")||"");
 if(!token)return respond(req,{success:false,message:"লগইন প্রয়োজন।"},401);
 const who=await firebaseUser(env,token);
 if(!who)return respond(req,{success:false,message:"লগইন সেশন মেয়াদোত্তীর্ণ। আবার লগইন করুন।"},401);
 const limit=Math.min(200,Math.max(1,Number((await body(req)).limit)||100));
 let rows:any[]=[],historyStore="firebase";
 try{
  const documents=await firestoreListDocuments(env,"users/"+encodeURIComponent(who.uid)+"/practiceAttempts",5000);
  rows=documents.map(mapPracticeAttemptDocument).sort((a:any,b:any)=>Date.parse(b.attemptedAt||"")-Date.parse(a.attemptedAt||"")).slice(0,limit);
 }catch(error){
  if(!isFirestoreAvailabilityError(error))throw error;
  console.warn("PRACTICE_HISTORY_FIREBASE_FALLBACK",error instanceof Error?error.message:String(error));
  await schema(env.OTP_DB);
  const result=await env.OTP_DB.prepare("SELECT id,question_id,subject_id,chapter,topic_id,subtopic_id,selected_option,correct_option,is_correct,attempted_at FROM mcq_practice_attempts WHERE uid=? ORDER BY created_at DESC LIMIT ?").bind(who.uid,limit).all<any>();
  rows=(result.results||[]).map((x:any)=>({id:x.id,questionId:x.question_id,subjectId:x.subject_id,chapter:x.chapter,topicId:x.topic_id||"",subtopicId:x.subtopic_id||"",selectedOption:x.selected_option,correctOption:x.correct_option,isCorrect:Number(x.is_correct)===1,attemptedAt:x.attempted_at,historyStore:"cloudflare"}));
  historyStore="cloudflare";
 }
 let modelTestRows:any[]=[];
 try{await ensureContentSchema(env);const tests=await env.CONTENT_DB.prepare("SELECT test_id,result_json,submitted_at FROM model_test_attempts WHERE uid=? ORDER BY submitted_at DESC LIMIT ?").bind(who.uid,Math.min(100,limit)).all<any>();modelTestRows=(tests.results||[]).map((x:any)=>{let fields:any={};try{fields=JSON.parse(x.result_json)}catch{}return {id:x.test_id,testId:x.test_id,title:"মডেল টেস্ট",submittedAt:x.submitted_at,...modelResultFields(fields),historyStore:"cloudflare-d1"}})}catch(error){console.warn("Model test history D1 read unavailable",error instanceof Error?error.message:String(error))}
 return respond(req,{success:true,rows,modelTestRows,historyStore});
}

async function recoverStudentProgressRequest(req:Request,env:Env){
 const token=bearerToken(req.headers.get("Authorization")||"");
 if(!token)return respond(req,{success:false,message:"লগইন প্রয়োজন।"},401);
 const who=await firebaseUser(env,token);
 if(!who)return respond(req,{success:false,message:"লগইন সেশন মেয়াদোত্তীর্ণ। আবার লগইন করুন।"},401);
 const b=await body(req),afterCreatedAt=Math.max(0,Number(b.afterCreatedAt)||0),afterId=String(b.afterId||"").slice(0,100),limit=Math.min(100,Math.max(1,Number(b.limit)||50));
 await schema(env.OTP_DB);
 const batch=await env.OTP_DB.prepare("SELECT id,question_id,subject_id,chapter,selected_option,correct_option,is_correct,attempted_at,created_at,topic_id,subtopic_id FROM mcq_practice_attempts WHERE uid=? AND (created_at>? OR (created_at=? AND id>?)) ORDER BY created_at ASC,id ASC LIMIT ?").bind(who.uid,afterCreatedAt,afterCreatedAt,afterId,limit).all<any>();
 const rows=batch.results||[];if(!rows.length)return respond(req,{success:true,synced:0,alreadyPresent:0,conflicts:0,hasMore:false});
 const access=await admin(env),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT||"{}") as any,base="https://firestore.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/databases/(default)/documents/users/"+encodeURIComponent(who.uid)+"/practiceAttempts/";
 let synced=0,alreadyPresent=0,conflicts=0,last=rows[rows.length-1];
 for(const row of rows){
  const docUrl=base+encodeURIComponent(String(row.id)),existing=await fetch(docUrl,{headers:{authorization:"Bearer "+access}});
  if(existing.ok){
   const doc=await existing.json() as any,fields=doc.fields||{};
   const same=String(fields.questionId?.stringValue||"")===String(row.question_id)&&String(fields.selectedOption?.stringValue||"")===String(row.selected_option)&&String(fields.correctOption?.stringValue||"")===String(row.correct_option)&&fields.isCorrect?.booleanValue===(Number(row.is_correct)===1);
   if(same)alreadyPresent++;else{conflicts++;await env.OTP_DB.prepare("INSERT OR IGNORE INTO student_progress_recovery_conflicts(id,uid,attempt_id,question_id,reason,existing_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(who.uid+":"+String(row.id),who.uid,String(row.id),String(row.question_id),"existing_firebase_record_differs",JSON.stringify({questionId:fields.questionId?.stringValue||"",selectedOption:fields.selectedOption?.stringValue||"",correctOption:fields.correctOption?.stringValue||"",isCorrect:fields.isCorrect?.booleanValue??null}),Date.now()).run()}
   continue;
  }
  if(existing.status!==404)return respond(req,{success:false,message:"Firebase recovery sync সাময়িকভাবে বন্ধ হয়েছে।",synced,alreadyPresent,conflicts,hasMore:true,next:{createdAt:Number(last.created_at),id:String(last.id)}},503);
  const fields={questionId:{stringValue:String(row.question_id)},subjectId:{stringValue:String(row.subject_id||"")},chapter:{stringValue:String(row.chapter||"")},topicId:{stringValue:String(row.topic_id||"")},subtopicId:{stringValue:String(row.subtopic_id||"")},selectedOption:{stringValue:String(row.selected_option)},correctOption:{stringValue:String(row.correct_option)},isCorrect:{booleanValue:Number(row.is_correct)===1},attemptedAt:{timestampValue:String(row.attempted_at)}};
  const write=await fetch(docUrl+"?currentDocument.exists=false",{method:"PATCH",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({fields})});
  if(write.ok){synced++;continue}
  const detail=await write.text().catch(()=>"");
  if(write.status===409||/ALREADY_EXISTS|FAILED_PRECONDITION/i.test(detail)){conflicts++;await env.OTP_DB.prepare("INSERT OR IGNORE INTO student_progress_recovery_conflicts(id,uid,attempt_id,question_id,reason,existing_json,created_at) VALUES(?,?,?,?,?,?,?)").bind(who.uid+":"+String(row.id),who.uid,String(row.id),String(row.question_id),"firebase_create_precondition_conflict",JSON.stringify({writeStatus:write.status}),Date.now()).run();continue}
  return respond(req,{success:false,message:"Firebase recovery sync সাময়িকভাবে বন্ধ হয়েছে।",synced,alreadyPresent,conflicts,hasMore:true,next:{createdAt:Number(last.created_at),id:String(last.id)}},503);
 }
 return respond(req,{success:true,synced,alreadyPresent,conflicts,hasMore:rows.length===limit,next:rows.length===limit?{createdAt:Number(last.created_at),id:String(last.id)}:null,progressStore:"firebase"});
}

async function adminProgressRecoveryStatsRequest(req:Request,env:Env){
 const token=bearerToken(req.headers.get("Authorization")||"");
 if(!token)return respond(req,{success:false,message:"প্রশাসনিক সেশন প্রয়োজন।"},401);
 const actor=await firebaseUser(env,token);
 if(!actor?.admin||!(actor.role==="super_admin"||actor.role==="admin"||actor.email==="mainul.ru.ac.bd@gmail.com"))return respond(req,{success:false,message:"Recovery statistics দেখার অনুমতি নেই।"},403);
 try{
  await schema(env.OTP_DB);
  const [attempts,conflicts,latest]=await Promise.all([
   env.OTP_DB.prepare("SELECT COUNT(*) AS total,COUNT(DISTINCT uid) AS students FROM mcq_practice_attempts").first<any>(),
   env.OTP_DB.prepare("SELECT COUNT(*) AS total,COUNT(DISTINCT uid) AS students FROM student_progress_recovery_conflicts").first<any>(),
   env.OTP_DB.prepare("SELECT MAX(created_at) AS latest FROM student_progress_recovery_conflicts").first<any>()
  ]);
  return respond(req,{success:true,source:"Cloudflare D1",d1Attempts:Number(attempts?.total||0),studentsWithD1Progress:Number(attempts?.students||0),conflicts:Number(conflicts?.total||0),studentsWithConflicts:Number(conflicts?.students||0),latestConflictAt:latest?.latest?Number(latest.latest):null});
 }catch(error){console.error("ADMIN_PROGRESS_RECOVERY_STATS_FAILED",error);return respond(req,{success:false,message:"Recovery statistics এখন পাওয়া যাচ্ছে না।"},503)}
}

async function adminProgressRecoveryConflictListRequest(req:Request,env:Env){
 const token=bearerToken(req.headers.get("Authorization")||"");
 if(!token)return respond(req,{success:false,message:"প্রশাসনিক সেশন প্রয়োজন।"},401);
 const actor=await firebaseUser(env,token);
 if(!actor?.admin||!(actor.role==="super_admin"||actor.role==="admin"||actor.email==="mainul.ru.ac.bd@gmail.com"))return respond(req,{success:false,message:"Conflict report দেখার অনুমতি নেই।"},403);
 await schema(env.OTP_DB);
 const body=await req.json().catch(()=>({})) as any;
 if(body.action==="history"){
  const id=String(body.id||"").trim();if(!id||id.length>512)return respond(req,{success:false,message:"সঠিক Conflict ID দিন।"},400);
  const conflict=await env.OTP_DB.prepare("SELECT id FROM student_progress_recovery_conflicts WHERE id=?").bind(id).first<any>();
  if(!conflict)return respond(req,{success:false,message:"Conflict পাওয়া যায়নি।"},404);
  const audit=await env.OTP_DB.prepare("SELECT id,decision,actor_uid,before_json,after_json,status,error,created_at,completed_at FROM student_progress_recovery_actions WHERE conflict_id=? ORDER BY created_at DESC LIMIT 20").bind(id).all<any>();
  return respond(req,{success:true,rows:audit.results||[],source:"Cloudflare D1 audit ledger",limit:20});
 }
 if(body.action==="compare"){
  const id=String(body.id||"").trim();if(!id||id.length>512)return respond(req,{success:false,message:"সঠিক Conflict ID দিন।"},400);
  try{
   const conflict=await env.OTP_DB.prepare("SELECT id,uid,attempt_id,question_id,reason,existing_json FROM student_progress_recovery_conflicts WHERE id=?").bind(id).first<any>();
   if(!conflict)return respond(req,{success:false,message:"Conflict পাওয়া যায়নি।"},404);
   const d1=await env.OTP_DB.prepare("SELECT question_id,subject_id,chapter,topic_id,subtopic_id,selected_option,correct_option,is_correct,attempted_at FROM mcq_practice_attempts WHERE uid=? AND id=?").bind(conflict.uid,conflict.attempt_id).first<any>();
   let firebase:any=null;
   if(conflict.reason==="existing_firebase_record_differs"||conflict.reason==="firebase_create_precondition_conflict"){
    firebase=await firestoreGet(env,"users/"+encodeURIComponent(String(conflict.uid))+"/practiceAttempts/"+encodeURIComponent(String(conflict.attempt_id)));
   }
   const ff=firebase?.fields||{};
   const firebaseRecord=firebase?{questionId:fsString(firebase,"questionId"),subjectId:fsString(firebase,"subjectId"),chapter:fsString(firebase,"chapter"),topicId:fsString(firebase,"topicId"),subtopicId:fsString(firebase,"subtopicId"),selectedOption:fsString(firebase,"selectedOption"),correctOption:fsString(firebase,"correctOption"),isCorrect:ff.isCorrect?.booleanValue??null,attemptedAt:ff.attemptedAt?.timestampValue||null}:null;
   const d1Record=d1?{questionId:String(d1.question_id),subjectId:String(d1.subject_id||""),chapter:String(d1.chapter||""),topicId:String(d1.topic_id||""),subtopicId:String(d1.subtopic_id||""),selectedOption:String(d1.selected_option),correctOption:String(d1.correct_option),isCorrect:Number(d1.is_correct)===1,attemptedAt:String(d1.attempted_at)}:null;
   const keys=["questionId","subjectId","chapter","topicId","subtopicId","selectedOption","correctOption","isCorrect"];
   const differences=d1Record&&firebaseRecord?keys.filter(key=>String((d1Record as any)[key]??"")!==String((firebaseRecord as any)[key]??"")):[];
   return respond(req,{success:true,attemptId:String(conflict.attempt_id),questionId:String(conflict.question_id),reason:String(conflict.reason),d1:d1Record,firebase:firebaseRecord,differences,source:"Cloudflare D1 + Firebase"});
  }catch(error){console.error("ADMIN_PROGRESS_RECOVERY_COMPARE_FAILED",error);return respond(req,{success:false,message:"দুই ডাটাবেসের তথ্য তুলনা করা যাচ্ছে না।"},503)}
 }

 if(body.action==="verify_unknown"){
  const id=String(body.id||"").trim();
  if(!id||id.length>512)return respond(req,{success:false,message:"সঠিক Conflict ID দিন।"},400);
  const audit=await env.OTP_DB.prepare("SELECT id,uid,attempt_id,before_json,after_json FROM student_progress_recovery_actions WHERE conflict_id=? AND status='unknown' ORDER BY created_at DESC LIMIT 1").bind(id).first<any>();
  if(!audit)return respond(req,{success:false,message:"যাচাইযোগ্য Unknown Action নেই।"},404);
  try{
   const current=await firestoreGet(env,"users/"+encodeURIComponent(String(audit.uid))+"/practiceAttempts/"+encodeURIComponent(String(audit.attempt_id)));
   if(!current)return respond(req,{success:false,message:"Firebase রেকর্ড অনুপস্থিত; স্বয়ংক্রিয় সিদ্ধান্ত নেওয়া হয়নি।"},409);
   const before=JSON.parse(audit.before_json),target=JSON.parse(audit.after_json),fields=current.fields||{};
   const observed:any={};
   const keys=["questionId","subjectId","chapter","topicId","subtopicId","selectedOption","correctOption","isCorrect","attemptedAt"];
   for(const key of keys)observed[key]=key==="isCorrect"?(fields[key]?.booleanValue??null):key==="attemptedAt"?(fields[key]?.timestampValue||null):fsString(current,key);
   const matches=(value:any)=>sameProgressRecoverySnapshot(value,observed);
   const status=matches(target)?"completed":matches(before)?"failed":null;
   if(!status)return respond(req,{success:false,message:"বর্তমান Firebase রেকর্ড দুই Snapshot-এর কোনোটির সঙ্গে মেলেনি; Manual Review প্রয়োজন।"},409);
   const result=await env.OTP_DB.prepare("UPDATE student_progress_recovery_actions SET status=?,error=?,completed_at=? WHERE id=? AND status='unknown'").bind(status,"Verified against current Firebase snapshot",Date.now(),audit.id).run();
   if(!Number(result.meta?.changes||0))return respond(req,{success:false,message:"Audit অবস্থা ইতিমধ্যে বদলেছে; আবার যাচাই করুন।"},409);
   return respond(req,{success:true,actionId:audit.id,auditStatus:status,message:status==="completed"?"Firebase-এ প্রত্যাশিত তথ্য পাওয়া গেছে।":"Firebase-এ আগের তথ্য পাওয়া গেছে; নতুন তুলনা করে প্রয়োজনে পুনরায় Apply করুন।"});
  }catch(error){console.error("ADMIN_PROGRESS_RECOVERY_VERIFY_UNKNOWN_FAILED",error);return respond(req,{success:false,message:"Firebase যাচাই করা যায়নি; Audit অবস্থা অপরিবর্তিত।"},503);}
 }
 if(body.action==="apply_resolution"){
  const id=String(body.id||"").trim(),expected=body.expectedFirebase&&typeof body.expectedFirebase==="object"?body.expectedFirebase:null;
  if(!id||id.length>512||body.confirm!==true)return respond(req,{success:false,message:"স্পষ্ট Admin confirmation প্রয়োজন।"},400);
  const conflict=await env.OTP_DB.prepare("SELECT id,uid,attempt_id,question_id,reason,resolution FROM student_progress_recovery_conflicts WHERE id=?").bind(id).first<any>();
  if(!conflict)return respond(req,{success:false,message:"Conflict পাওয়া যায়নি।"},404);
  const decision=String(conflict.resolution||"");
  if(!canApplyProgressRecoveryConflict(String(conflict.reason||""),decision))return respond(req,{success:false,message:"এই Conflict-এর ধরন বা সংরক্ষিত সিদ্ধান্ত Apply করার জন্য অনুমোদিত নয়।"},409);
  const d1=await env.OTP_DB.prepare("SELECT question_id,subject_id,chapter,topic_id,subtopic_id,selected_option,correct_option,is_correct,attempted_at FROM mcq_practice_attempts WHERE uid=? AND id=?").bind(conflict.uid,conflict.attempt_id).first<any>();
  if(!d1)return respond(req,{success:false,message:"D1-এর মূল Attempt পাওয়া যায়নি; কোনো পরিবর্তন হয়নি।"},404);
  const path="users/"+encodeURIComponent(String(conflict.uid))+"/practiceAttempts/"+encodeURIComponent(String(conflict.attempt_id));
  const current=await firestoreGet(env,path);
  if(!current)return respond(req,{success:false,message:"Firebase রেকর্ড অনুপস্থিত; কোনো পরিবর্তন হয়নি।"},409);
  const flds=current.fields||{};
  const before={questionId:fsString(current,"questionId"),subjectId:fsString(current,"subjectId"),chapter:fsString(current,"chapter"),topicId:fsString(current,"topicId"),subtopicId:fsString(current,"subtopicId"),selectedOption:fsString(current,"selectedOption"),correctOption:fsString(current,"correctOption"),isCorrect:flds.isCorrect?.booleanValue??null,attemptedAt:flds.attemptedAt?.timestampValue||null};
  const target={questionId:String(d1.question_id),subjectId:String(d1.subject_id||""),chapter:String(d1.chapter||""),topicId:String(d1.topic_id||""),subtopicId:String(d1.subtopic_id||""),selectedOption:String(d1.selected_option),correctOption:String(d1.correct_option),isCorrect:Number(d1.is_correct)===1,attemptedAt:String(d1.attempted_at)};
  const keys=["questionId","subjectId","chapter","topicId","subtopicId","selectedOption","correctOption","isCorrect","attemptedAt"];
  if(decision==="keep_d1"){
   if(!expected)return respond(req,{success:false,message:"তুলনা পুনরায় খুলে সর্বশেষ Firebase snapshot দিন।"},400);
   if(keys.some(key=>String(expected[key]??"")!==String(before[key]??"")))return respond(req,{success:false,message:"তুলনার পর Firebase রেকর্ড বদলেছে। আবার তুলনা করুন; কোনো পরিবর্তন হয়নি।"},409);
  }
  const actionId="recovery_"+crypto.randomUUID(),now=Date.now();
  const reservation=await env.OTP_DB.prepare("INSERT INTO student_progress_recovery_actions(id,conflict_id,uid,attempt_id,decision,actor_uid,before_json,after_json,status,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM student_progress_recovery_actions WHERE conflict_id=? AND status IN ('started','unknown','completed'))").bind(actionId,id,String(conflict.uid),String(conflict.attempt_id),decision,actor.uid,JSON.stringify(before),JSON.stringify(decision==="keep_d1"?target:before),"started",now,id).run();
  if(!Number(reservation.meta?.changes||0))return respond(req,{success:false,message:"এই Conflict-এর Apply ইতিমধ্যে চলছে, সম্পন্ন হয়েছে অথবা ফল অনিশ্চিত। Audit History যাচাই করুন; পুনরায় লেখা হয়নি।"},409);
  if(decision==="keep_firebase"){
   await env.OTP_DB.prepare("UPDATE student_progress_recovery_actions SET status='completed',completed_at=? WHERE id=?").bind(Date.now(),actionId).run();
   return respond(req,{success:true,applied:false,decision,actionId,message:"Firebase তথ্য রাখা হয়েছে। মূল ডেটা পরিবর্তন হয়নি; Audit Record তৈরি হয়েছে।"});
  }
  let writeDispatched=false;
  let writeHttpStatus:number|null=null;
  let writeConfirmed=false;
  try{
   const access=await admin(env),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT) as any;
   const url=new URL("https://firestore.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/databases/(default)/documents/"+path);
   for(const key of keys)url.searchParams.append("updateMask.fieldPaths",key);
   if(!current.updateTime)throw Error("FIRESTORE_UPDATE_TIME_MISSING");
   url.searchParams.set("currentDocument.updateTime",String(current.updateTime));
   const firestoreFields={questionId:{stringValue:target.questionId},subjectId:{stringValue:target.subjectId},chapter:{stringValue:target.chapter},topicId:{stringValue:target.topicId},subtopicId:{stringValue:target.subtopicId},selectedOption:{stringValue:target.selectedOption},correctOption:{stringValue:target.correctOption},isCorrect:{booleanValue:target.isCorrect},attemptedAt:{timestampValue:target.attemptedAt}};
   writeDispatched=true;
   const write=await fetch(url.toString(),{method:"PATCH",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({fields:firestoreFields})});
   writeHttpStatus=write.status;
   if(!write.ok){throw Error("FIRESTORE_UPDATE_FAILED:"+write.status);}
   writeConfirmed=true;
   await env.OTP_DB.prepare("UPDATE student_progress_recovery_actions SET status='completed',completed_at=? WHERE id=?").bind(Date.now(),actionId).run();
   return respond(req,{success:true,applied:true,decision,actionId,message:"D1-এর Attempt Firebase-এ প্রয়োগ হয়েছে। D1 মূল রেকর্ড অপরিবর্তিত আছে।"});
  }catch(error){
   const message=error instanceof Error?error.message:String(error);
   const auditStatus=classifyProgressRecoveryWriteFailure(writeDispatched,writeHttpStatus);
   const uncertain=auditStatus==="unknown";
   try{await env.OTP_DB.prepare("UPDATE student_progress_recovery_actions SET status=?,error=?,completed_at=? WHERE id=?").bind(auditStatus,message.slice(0,500),Date.now(),actionId).run();}catch(auditError){console.error("ADMIN_PROGRESS_RECOVERY_AUDIT_FINALIZE_FAILED",actionId,auditError);}
   console.error("ADMIN_PROGRESS_RECOVERY_APPLY_FAILED",message);
   return respond(req,{success:false,actionId,auditStatus,message:writeConfirmed?"Firebase write নিশ্চিত হয়েছে, কিন্তু audit চূড়ান্ত করা যায়নি। আবার তুলনা করুন।":uncertain?"Firebase write-এর ফল নিশ্চিত নয়। আবার তুলনা করে যাচাই করুন।":"Firebase-এ প্রয়োগ সম্পন্ন হয়নি। Audit Record রাখা হয়েছে; আবার তুলনা করে চেষ্টা করুন।"},503);
  }
 }
 if(body.action==="resolve"){
  const id=String(body.id||"").trim(),resolution=String(body.resolution||"").trim(),note=String(body.note||"").trim();
  const allowed=["keep_firebase","keep_d1","needs_investigation"];
  if(!id||id.length>512||!allowed.includes(resolution)||note.length>1000)return respond(req,{success:false,message:"সিদ্ধান্ত বা নোট সঠিক নয়।"},400);
  const result=await env.OTP_DB.prepare("UPDATE student_progress_recovery_conflicts SET resolution=?,resolved_at=?,resolved_by=?,resolution_note=? WHERE id=?").bind(resolution,Math.floor(Date.now()/1000),actor.uid,note,id).run();
  if(!Number(result.meta?.changes||0))return respond(req,{success:false,message:"Conflict পাওয়া যায়নি।"},404);
  return respond(req,{success:true,message:"সিদ্ধান্তের রেকর্ড সংরক্ষিত হয়েছে। মূল Firebase/D1 ডেটা অপরিবর্তিত আছে।"});
 }
 if(body.action==="review"){
  const id=String(body.id||"").trim();if(!id||id.length>512)return respond(req,{success:false,message:"সঠিক Conflict ID দিন।"},400);
  const result=await env.OTP_DB.prepare("UPDATE student_progress_recovery_conflicts SET reviewed_at=?,reviewed_by=? WHERE id=? AND reviewed_at IS NULL").bind(Math.floor(Date.now()/1000),actor.uid,id).run();
  return respond(req,{success:true,reviewed:Number(result.meta?.changes||0)>0,message:Number(result.meta?.changes||0)>0?"Conflict পর্যালোচিত হিসেবে চিহ্নিত হয়েছে।":"Conflict আগে থেকেই পর্যালোচিত অথবা পাওয়া যায়নি।"});
 }
 const rows=await env.OTP_DB.prepare("SELECT id,attempt_id AS attemptId,question_id AS questionId,reason,created_at AS createdAt,reviewed_at AS reviewedAt,reviewed_by AS reviewedBy,resolution,resolved_at AS resolvedAt,resolved_by AS resolvedBy,resolution_note AS resolutionNote,(SELECT status FROM student_progress_recovery_actions a WHERE a.conflict_id=student_progress_recovery_conflicts.id ORDER BY a.created_at DESC LIMIT 1) AS lastActionStatus,(SELECT decision FROM student_progress_recovery_actions a WHERE a.conflict_id=student_progress_recovery_conflicts.id ORDER BY a.created_at DESC LIMIT 1) AS lastActionDecision,(SELECT created_at FROM student_progress_recovery_actions a WHERE a.conflict_id=student_progress_recovery_conflicts.id ORDER BY a.created_at DESC LIMIT 1) AS lastActionAt,(SELECT actor_uid FROM student_progress_recovery_actions a WHERE a.conflict_id=student_progress_recovery_conflicts.id ORDER BY a.created_at DESC LIMIT 1) AS lastActionActor,(SELECT error FROM student_progress_recovery_actions a WHERE a.conflict_id=student_progress_recovery_conflicts.id ORDER BY a.created_at DESC LIMIT 1) AS lastActionError,(SELECT completed_at FROM student_progress_recovery_actions a WHERE a.conflict_id=student_progress_recovery_conflicts.id ORDER BY a.created_at DESC LIMIT 1) AS lastActionCompletedAt FROM student_progress_recovery_conflicts ORDER BY CASE WHEN reviewed_at IS NULL THEN 0 ELSE 1 END,created_at DESC LIMIT 50").all<any>();
 return respond(req,{success:true,rows:rows.results||[],source:"Cloudflare D1",limit:50});
}

async function studentProgressRecoveryReportRequest(req:Request,env:Env){
 const token=bearerToken(req.headers.get("Authorization")||"");
 if(!token)return respond(req,{success:false,message:"লগইন প্রয়োজন।"},401);
 const who=await firebaseUser(env,token);
 if(!who)return respond(req,{success:false,message:"লগইন সেশন মেয়াদোত্তীর্ণ।"},401);
 await schema(env.OTP_DB);
 const total=await env.OTP_DB.prepare("SELECT COUNT(*) AS total FROM student_progress_recovery_conflicts WHERE uid=?").bind(who.uid).first<any>();
 const rows=await env.OTP_DB.prepare("SELECT attempt_id AS attemptId,question_id AS questionId,reason,created_at AS createdAt FROM student_progress_recovery_conflicts WHERE uid=? ORDER BY created_at DESC LIMIT 100").bind(who.uid).all<any>();
 return respond(req,{success:true,totalConflicts:Number(total?.total||0),rows:rows.results||[],reportStore:"cloudflare-d1"});
}

async function studentProgressRequest(req:Request,env:Env){
 const token=bearerToken(req.headers.get("Authorization")||"");
 if(!token)return respond(req,{success:false,message:"লগইন প্রয়োজন।"},401);
 const who=await firebaseUser(env,token);
 if(!who)return respond(req,{success:false,message:"লগইন সেশন মেয়াদোত্তীর্ণ। আবার লগইন করুন।"},401);
 let attempts:any[]=[],progressStore="firebase";
 try{
  const documents=await firestoreListDocuments(env,"users/"+encodeURIComponent(who.uid)+"/practiceAttempts",5000);
  attempts=documents.map(mapPracticeAttemptDocument);
 }catch(error){
  if(!isFirestoreAvailabilityError(error))throw error;
  console.warn("STUDENT_PROGRESS_FIREBASE_FALLBACK",error instanceof Error?error.message:String(error));
  await schema(env.OTP_DB);
  const result=await env.OTP_DB.prepare("SELECT subject_id, is_correct FROM mcq_practice_attempts WHERE uid=?").bind(who.uid).all<any>();
  attempts=(result.results||[]).map((x:any)=>({subjectId:x.subject_id||"",isCorrect:Number(x.is_correct)===1}));
  progressStore="cloudflare-d1";
 }
 const total=attempts.length,correct=attempts.filter((x:any)=>x.isCorrect).length,subjectsMap=new Map<string,{total:number;correct:number}>();
 for(const item of attempts){const id=String(item.subjectId||"");const current=subjectsMap.get(id)||{total:0,correct:0};current.total++;if(item.isCorrect)current.correct++;subjectsMap.set(id,current)}
 const subjects=Array.from(subjectsMap.entries()).map(([subjectId,x])=>({subjectId,totalAttempts:x.total,correctAnswers:x.correct,accuracy:x.total?Math.round(x.correct/x.total*100):0})).sort((a,b)=>b.totalAttempts-a.totalAttempts).slice(0,50);
 return respond(req,{success:true,progress:{totalAttempts:total,correctAnswers:correct,accuracy:total?Math.round(correct/total*100):0,subjects,updatedAt:new Date().toISOString(),progressStore}});
}

async function studentBookmarksRequest(req:Request,env:Env){
 const token=bearerToken(req.headers.get("Authorization")||"");
 if(!token)return respond(req,{success:false,message:"লগইন প্রয়োজন।"},401);
 const who=await firebaseUser(env,token);
 if(!who)return respond(req,{success:false,message:"লগইন সেশন মেয়াদোত্তীর্ণ। আবার লগইন করুন।"},401);
 const b=await body(req),action=String(b.action||"list"),path="users/"+encodeURIComponent(who.uid)+"/bookmarks";
 await schema(env.OTP_DB);
 if(action==="list"){
  const limit=Math.min(200,Math.max(1,Number(b.limit)||100));
  try{
   const documents=await firestoreListDocuments(env,path,1000);
   const rows=documents.map((doc:any)=>({id:String(doc.name||"").split("/").pop()||"",questionId:fsString(doc,"questionId"),questionText:fsString(doc,"questionText"),subjectId:fsString(doc,"subjectId"),chapter:fsString(doc,"chapter"),createdAt:firestoreTimestampString(doc,"createdAt"),updatedAt:firestoreTimestampString(doc,"createdAt"),saved:true,historyStore:"firebase"})).sort((a:any,b:any)=>Date.parse(b.createdAt||"")-Date.parse(a.createdAt||"")).slice(0,limit);
   return respond(req,{success:true,rows,bookmarkStore:"firebase"});
  }catch(error){
   if(!isFirestoreAvailabilityError(error))throw error;
   console.warn("STUDENT_BOOKMARKS_FIREBASE_FALLBACK",error instanceof Error?error.message:String(error));
   const result=await env.OTP_DB.prepare("SELECT question_id,question_text,subject_id,chapter,created_at,updated_at,is_saved FROM student_bookmarks WHERE uid=? AND is_saved=1 ORDER BY updated_at DESC LIMIT ?").bind(who.uid,limit).all<any>();
   const rows=(result.results||[]).map((x:any)=>({id:x.question_id,questionId:x.question_id,questionText:x.question_text,subjectId:x.subject_id,chapter:x.chapter,createdAt:x.created_at,updatedAt:x.updated_at,saved:true,historyStore:"cloudflare-d1"}));
   return respond(req,{success:true,rows,bookmarkStore:"cloudflare-d1"});
  }
 }
 if(action==="backfill"){
  const items=Array.isArray(b.items)?b.items.slice(0,100):[],access=await admin(env),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT||"{}") as any;
  let copied=0,alreadyPresent=0;
  for(const item of items){
   const qid=String(item?.questionId||"");if(!/^[A-Za-z0-9_-]{1,150}$/.test(qid))continue;
   const docPath=path+"/"+encodeURIComponent(qid),existing=await firestoreGet(env,docPath);
   if(existing){alreadyPresent++;continue}
   const fields={questionId:{stringValue:qid},questionText:{stringValue:String(item.questionText||"").slice(0,4000)},subjectId:{stringValue:String(item.subjectId||"").slice(0,120)},chapter:{stringValue:String(item.chapter||"").slice(0,240)},createdAt:{timestampValue:new Date().toISOString()}};
   const url="https://firestore.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/databases/(default)/documents/"+docPath+"?currentDocument.exists=false";
   const write=await fetch(url,{method:"PATCH",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({fields})});
   if(write.ok)copied++;else if(write.status===409)alreadyPresent++;else throw Error("FIRESTORE_BOOKMARK_BACKFILL_FAILED:"+write.status);
  }
  return respond(req,{success:true,copied,alreadyPresent,bookmarkStore:"firebase"});
 }
 const id=String(b.questionId||"");
 if(!/^[A-Za-z0-9_-]{1,150}$/.test(id))return respond(req,{success:false,message:"প্রশ্নের ID সঠিক নয়।"},400);
 const docPath=path+"/"+encodeURIComponent(id),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT||"{}") as any;
 const firestoreUrl="https://firestore.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/databases/(default)/documents/"+docPath;
 if(action==="save"){
  const questionText=String(b.questionText||"").slice(0,4000),subjectId=String(b.subjectId||"").slice(0,120),chapter=String(b.chapter||"").slice(0,240),now=new Date().toISOString();
  try{
   const existing=await firestoreGet(env,docPath);
   if(existing)return respond(req,{success:true,saved:true,bookmarkStore:"firebase"});
   const access=await admin(env),fields={questionId:{stringValue:id},questionText:{stringValue:questionText},subjectId:{stringValue:subjectId},chapter:{stringValue:chapter},createdAt:{timestampValue:now}};
   const write=await fetch(firestoreUrl+"?currentDocument.exists=false",{method:"PATCH",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({fields})});
   if(write.ok||write.status===409)return respond(req,{success:true,saved:true,bookmarkStore:"firebase"});
   if(!isFirestoreAvailabilityError(new Error("FIRESTORE_WRITE_FAILED:"+write.status)))return respond(req,{success:false,message:"দাগান সংরক্ষণ করা যায়নি।"},503);
   throw Error("FIRESTORE_WRITE_FAILED:"+write.status);
  }catch(error){
   if(!isFirestoreAvailabilityError(error))throw error;
   const nowMs=Date.now();
   await env.OTP_DB.prepare("INSERT INTO student_bookmarks(uid,question_id,question_text,subject_id,chapter,created_at,updated_at,is_saved) VALUES(?,?,?,?,?,?,?,1) ON CONFLICT(uid,question_id) DO UPDATE SET question_text=excluded.question_text,subject_id=excluded.subject_id,chapter=excluded.chapter,updated_at=excluded.updated_at,is_saved=1").bind(who.uid,id,questionText,subjectId,chapter,now,nowMs).run();
   return respond(req,{success:true,saved:true,bookmarkStore:"cloudflare-d1",fallback:true});
  }
 }
 if(action==="remove"||action==="clear"){
  try{
   const access=await admin(env),response=await fetch(firestoreUrl,{method:"DELETE",headers:{authorization:"Bearer "+access}});
   if(response.ok||response.status===404){
    await env.OTP_DB.prepare("DELETE FROM student_bookmarks WHERE uid=? AND question_id=?").bind(who.uid,id).run();
    return respond(req,{success:true,saved:false,bookmarkStore:"firebase"});
   }
   if(!isFirestoreAvailabilityError(new Error("FIRESTORE_DELETE_FAILED:"+response.status)))return respond(req,{success:false,message:"দাগান সরানো যায়নি।"},503);
   throw Error("FIRESTORE_DELETE_FAILED:"+response.status);
  }catch(error){
   if(!isFirestoreAvailabilityError(error))throw error;
   await env.OTP_DB.prepare("INSERT INTO student_bookmarks(uid,question_id,question_text,subject_id,chapter,created_at,updated_at,is_saved) VALUES(?,?, '', '', '',?,?,0) ON CONFLICT(uid,question_id) DO UPDATE SET updated_at=excluded.updated_at,is_saved=0").bind(who.uid,id,new Date().toISOString(),Date.now()).run();
   return respond(req,{success:true,saved:false,bookmarkStore:"cloudflare-d1",fallback:true});
  }
 }
 return respond(req,{success:false,message:"দাগানের অনুরোধ সঠিক নয়।"},400);
}

async function questionAnswerKeyRequest(req:Request,env:Env){
 const token=bearerToken(req.headers.get("Authorization")||"");
 if(!token)return respond(req,{success:false,message:"উত্তর দেখতে লগইন করুন।"},401);
 const who=await firebaseUser(env,token);
 if(!who)return respond(req,{success:false,message:"লগইন সেশন মেয়াদোত্তীর্ণ। আবার লগইন করুন।"},401);
 const id=String((await body(req)).questionId||"");
 if(!/^[A-Za-z0-9_-]{1,150}$/.test(id))return respond(req,{success:false,message:"প্রশ্নের ID সঠিক নয়।"},400);
 const chargeQuota=async()=>{if(await premiumState(env,who.uid))return true;const policy=await featurePolicy(env),quota=await consumeFreeMcq(env,who.uid,policy.dailyMcqLimit);return quota.allowed};
 const limitResponse=()=>respond(req,{success:false,code:"DAILY_LIMIT_REACHED",message:"আজকের Free MCQ সীমা শেষ। Premium নিলে আনলিমিটেড অনুশীলন করতে পারবেন।"},429);
 if(/^q_[a-f0-9]{64}$/.test(id)){
  try{
   const firebaseQuestion=await publishedFirestoreAnswer(env,id);
   if(firebaseQuestion){if(!(await chargeQuota()))return limitResponse();return respond(req,{success:true,correctOption:firebaseQuestion.correct,source:"firebase"})}
  }catch(error){
   if(!isFirestoreAvailabilityError(error))throw error;
   console.error("UNIVERSAL_ANSWER_FIREBASE_AVAILABILITY_FALLBACK",error instanceof Error?error.message:String(error));
  }
  try{
   const universal=await publishedUniversalQuestion(env,id);
   if(universal){if(!(await chargeQuota()))return limitResponse();return respond(req,{success:true,correctOption:String(universal.answer),source:"cloudflare-d1",fallback:true})}
  }catch(error){console.error("UNIVERSAL_ANSWER_D1_READ_FAILED",error instanceof Error?error.message:String(error))}
  const githubQuestion=await publishedGitHubUniversalQuestion(id).catch(error=>{console.error("UNIVERSAL_ANSWER_GITHUB_READ_FAILED",error instanceof Error?error.message:String(error));return null});
  if(githubQuestion){if(!(await chargeQuota()))return limitResponse();return respond(req,{success:true,correctOption:String(githubQuestion.answer),source:"github-json",fallback:true})}
  return respond(req,{success:false,message:"প্রকাশিত প্রশ্নটি পাওয়া যায়নি।"},404);
 }
 let question:any;
 try{question=await firestoreGet(env,"questions/"+encodeURIComponent(id))}
 catch(error){if(!isFirestoreAvailabilityError(error))throw error;question=await d1Question(env,id)}
 if(!question||fsString(question,"status")!=="published"||question.fields?.answerKeySeparated?.booleanValue!==true)return respond(req,{success:false,message:"প্রকাশিত প্রশ্নটি পাওয়া যায়নি।"},404);
 let answer:any,correct="";
 try{answer=await firestoreGet(env,"questionAnswers/"+encodeURIComponent(id));correct=fsString(answer,"correctOptionKey")}
 catch(error){if(!isFirestoreAvailabilityError(error))throw error;correct=await d1Answer(env,id)}
 if(!["A","B","C","D"].includes(correct))return respond(req,{success:false,message:"এই প্রশ্নের উত্তর এখনো পাওয়া যায়নি।"},404);
 if(!(await chargeQuota()))return limitResponse();
 return respond(req,{success:true,correctOption:correct});
}

async function checkAnswer(req:Request,env:Env){
 let stage="auth";
 try{
  const auth=req.headers.get("Authorization")||"",idToken=bearerToken(auth);
  if(!idToken)return respond(req,{success:false,message:"উত্তর যাচাই করতে লগইন করুন।"},401);
  const who=await firebaseUser(env,idToken);
  if(!who)return respond(req,{success:false,message:"লগইন সেশন মেয়াদোত্তীর্ণ। আবার লগইন করুন।"},401);
  stage="request-validation";
  const b=await body(req),id=String(b.questionId||""),selected=String(b.selectedOption||""),attemptId=String(b.attemptId||crypto.randomUUID());
  if(!/^[A-Za-z0-9_-]{1,150}$/.test(id)||!["A","B","C","D"].includes(selected)||!/^[A-Za-z0-9_-]{16,80}$/.test(attemptId))return respond(req,{success:false,message:"প্রশ্ন, উত্তর বা attempt ID সঠিক নয়।"},400);
  stage="practice-attempt-idempotency-check";
  await schema(env.OTP_DB);
  const d1Previous=await env.OTP_DB.prepare("SELECT question_id,selected_option,correct_option,is_correct FROM mcq_practice_attempts WHERE id=? AND uid=?").bind(attemptId,who.uid).first<any>();
  if(d1Previous){if(String(d1Previous.question_id)!==id||String(d1Previous.selected_option)!==selected)return respond(req,{success:false,message:"এই attempt ID অন্য উত্তরের জন্য ব্যবহৃত হয়েছে।"},409);return respond(req,{success:true,isCorrect:Number(d1Previous.is_correct)===1,correctOption:String(d1Previous.correct_option||""),historyStore:"cloudflare",attemptId})}
  let previous:any=null;
  try{previous=await firestoreGet(env,"users/"+encodeURIComponent(who.uid)+"/practiceAttempts/"+encodeURIComponent(attemptId))}
  catch(error){if(!isFirestoreAvailabilityError(error))throw error}
  if(previous){if(fsString(previous,"questionId")!==id||fsString(previous,"selectedOption")!==selected)return respond(req,{success:false,message:"এই attempt ID অন্য উত্তরের জন্য ব্যবহৃত হয়েছে।"},409);return respond(req,{success:true,isCorrect:previous.fields?.isCorrect?.booleanValue===true,correctOption:fsString(previous,"correctOption"),historyStore:"firebase",attemptId})}
  stage="question-read";
  let question:any,universalPayload:any=null;
  if(/^q_[a-f0-9]{64}$/.test(id)){
    try{
     const firebaseQuestion=await publishedFirestoreAnswer(env,id);
     if(firebaseQuestion){
      const live=firestoreDocData(firebaseQuestion.question);
      universalPayload={answer:firebaseQuestion.correct,subjectId:String(live.subjectId||""),chapter:String(live.chapter||""),topicId:String(live.topicId||""),subtopicId:String(live.subtopicId||"")};
      question=firebaseQuestion.question;
     }
    }catch(error){
     if(!isFirestoreAvailabilityError(error))throw error;
     console.error("UNIVERSAL_CHECK_FIREBASE_AVAILABILITY_FALLBACK",error instanceof Error?error.message:String(error));
    }
    if(!universalPayload)try{universalPayload=await publishedUniversalQuestion(env,id)}catch(error){console.error("UNIVERSAL_ANSWER_D1_READ_FAILED",error instanceof Error?error.message:String(error))}
    if(!universalPayload)universalPayload=await publishedGitHubUniversalQuestion(id).catch(error=>{console.error("UNIVERSAL_CHECK_GITHUB_READ_FAILED",error instanceof Error?error.message:String(error));return null});
    if(!question&&universalPayload)question={fields:{status:{stringValue:"published"},answerKeySeparated:{booleanValue:true},subjectId:{stringValue:String(universalPayload.subjectId||"")},chapter:{stringValue:String(universalPayload.chapter||universalPayload.sourceMetadata?.sourceSubjectBn||"")},topicId:{stringValue:String(universalPayload.topicId||"")},subtopicId:{stringValue:String(universalPayload.subtopicId||"")}}};
    if(!question)question=await firestoreGet(env,"questions/"+encodeURIComponent(id));
   }else{
   try{question=await firestoreGet(env,"questions/"+encodeURIComponent(id))}
   catch(error){if(!isFirestoreAvailabilityError(error))throw error;question=await d1Question(env,id);if(!question)return respond(req,{success:false,message:"প্রশ্নটি Cloudflare বিকল্প ডেটাবেসেও পাওয়া যায়নি।"},404)}
  }

  if(!question||fsString(question,"status")!=="published"||question.fields?.answerKeySeparated?.booleanValue!==true)return respond(req,{success:false,message:"প্রশ্নটি পাওয়া যায়নি বা এখনো নিরাপদভাবে প্রস্তুত নয়।"},404);
  stage="answer-key-read";
  let answer:any,correct="";
  if(universalPayload)correct=String(universalPayload.answer||"");
  else{
   try{answer=await firestoreGet(env,"questionAnswers/"+encodeURIComponent(id));correct=fsString(answer,"correctOptionKey")}
   catch(error){if(!isFirestoreAvailabilityError(error))throw error;correct=await d1Answer(env,id)}
  }

  if(!["A","B","C","D"].includes(correct))return respond(req,{success:false,message:"এই প্রশ্নের উত্তর এখনো নিরাপদভাবে সংরক্ষিত হয়নি।"},409);
  stage="subscription-read";
  const premium=await premiumState(env,who.uid);
  stage="feature-policy-read";
  const policy=await featurePolicy(env);
  if(!premium){
   stage="daily-quota-write";
   const quota=await consumeFreeMcq(env,who.uid,policy.dailyMcqLimit);
   if(!quota.allowed)return respond(req,{success:false,code:"DAILY_LIMIT_REACHED",message:"আজকের Free MCQ সীমা শেষ। Premium নিলে আনলিমিটেড অনুশীলন করতে পারবেন।"},429);
  }
  const isCorrect=selected===correct;
  stage="practice-attempt-auth";
  const access=await admin(env),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT) as any;
  stage="practice-attempt-write";
  const attemptedAt=new Date().toISOString(),subjectId=fsString(question,"subjectId"),chapter=fsString(question,"chapter"),topicId=fsString(question,"topicId"),subtopicId=fsString(question,"subtopicId"),base="https://firestore.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/databases/(default)/documents/users/"+encodeURIComponent(who.uid)+"/practiceAttempts/"+encodeURIComponent(attemptId),fields={questionId:{stringValue:id},subjectId:{stringValue:subjectId},chapter:{stringValue:chapter},topicId:{stringValue:topicId},subtopicId:{stringValue:subtopicId},selectedOption:{stringValue:selected},correctOption:{stringValue:correct},isCorrect:{booleanValue:isCorrect},attemptedAt:{timestampValue:attemptedAt}};
  let write:any=null,writeError:unknown=null;try{write=await fetch(base,{method:"PATCH",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({fields})})}catch(error){writeError=error}
  let historyStore="firebase";
  if(writeError||!write?.ok){
   const status=Number(write?.status||0),detail=write?await write.text().catch(()=> ""):String(writeError||"");
   console.error("Practice attempt write failed",status,detail.slice(0,500));
   if(!(status===408||status===429||status>=500||(!status&&isFirestoreAvailabilityError(writeError))))return respond(req,{success:false,message:"উত্তর যাচাই হয়েছে, কিন্তু অনুশীলনের ইতিহাস সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।"},503);
   stage="practice-attempt-d1-fallback";
   await schema(env.OTP_DB);
   await env.OTP_DB.prepare("INSERT INTO mcq_practice_attempts(id,uid,question_id,subject_id,chapter,selected_option,correct_option,is_correct,attempted_at,created_at,topic_id,subtopic_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING").bind(attemptId,who.uid,id,subjectId,chapter,selected,correct,isCorrect?1:0,attemptedAt,Date.now(),topicId,subtopicId).run();
   historyStore="cloudflare";
  }
  return respond(req,{success:true,isCorrect,correctOption:correct,historyStore,attemptId});
 }catch(error){
  const requestId=req.headers.get("cf-ray")||req.headers.get("cf-request-id")||"unknown";
  const detail=error instanceof Error?error.message:String(error??"Unknown error");
  console.error("CHECK_ANSWER_FAILED",JSON.stringify({requestId,stage,error:detail.slice(0,400)}));
  throw error;
 }
}

export function canApplyProgressRecoveryConflict(reason:string,decision:string){return (reason==="existing_firebase_record_differs"||reason==="firebase_create_precondition_conflict")&&(decision==="keep_firebase"||decision==="keep_d1")}
function fsTimestamp(doc:any,key:string){const value=doc?.fields?.[key]?.timestampValue;return value?Date.parse(value):NaN}
function testSessionPath(uid:string,testId:string){return "users/"+encodeURIComponent(uid)+"/modelTestSessions/"+encodeURIComponent(testId)}
async function premiumState(env:Env,uid:string){
 try{
  const sub=await firestoreGet(env,"users/"+encodeURIComponent(uid)+"/subscription/current"),expires=fsTimestamp(sub,"expiresAt"),active=!!sub&&fsString(sub,"status")==="active"&&Number.isFinite(expires)&&expires>Date.now();
  await env.OTP_DB.prepare("INSERT INTO mcq_entitlement_cache(uid,is_premium,expires_at,updated_at) VALUES(?,?,?,?) ON CONFLICT(uid) DO UPDATE SET is_premium=excluded.is_premium,expires_at=excluded.expires_at,updated_at=excluded.updated_at").bind(uid,active?1:0,Number.isFinite(expires)?new Date(expires).toISOString():null,Date.now()).run();
  return active;
 }catch(error){
  if(!isFirestoreAvailabilityError(error))throw error;
  const cached=await env.OTP_DB.prepare("SELECT is_premium,expires_at FROM mcq_entitlement_cache WHERE uid=?").bind(uid).first<{is_premium:number;expires_at:string|null}>();
  return !!cached&&Number(cached.is_premium)===1&&!!cached.expires_at&&Date.parse(cached.expires_at)>Date.now();
 }
}
async function featurePolicy(env:Env){
 const fallback={dailyMcqLimit:20,freeTestIds:[],freePapersEnabled:true,adsEnabled:true,premiumCoursesEnabled:false};
 try{
  const d=await firestoreGet(env,"appConfig/paymentSettings"),root=d?.fields||{},nested=root.featurePolicy?.mapValue?.fields||{},field=(key:string)=>nested[key]??root[key],n=(k:string,def:number)=>Math.max(0,Math.min(10000,Number(field(k)?.integerValue??field(k)?.doubleValue??def))),ids=(field("freeTestIds")?.arrayValue?.values||[]).map((x:any)=>String(x.stringValue||"")).filter(Boolean);
  const policy={dailyMcqLimit:n("dailyMcqLimit",20),freeTestIds:ids,freePapersEnabled:field("freePapersEnabled")?.booleanValue!==false,adsEnabled:field("adsEnabled")?.booleanValue!==false,premiumCoursesEnabled:field("premiumCoursesEnabled")?.booleanValue===true};
  await env.OTP_DB.prepare("INSERT INTO mcq_policy_cache(id,policy_json,updated_at) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET policy_json=excluded.policy_json,updated_at=excluded.updated_at").bind(JSON.stringify(policy),Date.now()).run();
  return policy;
 }catch(error){
  if(!isFirestoreAvailabilityError(error))throw error;
  const row=await env.OTP_DB.prepare("SELECT policy_json,updated_at FROM mcq_policy_cache WHERE id=1").first<{policy_json:string;updated_at:number}>();
  if(!row||Date.now()-Number(row.updated_at)>6*60*60*1000)return fallback;
  try{const cached=JSON.parse(row.policy_json);if(!cached||!Number.isInteger(cached.dailyMcqLimit)||cached.dailyMcqLimit<1||cached.dailyMcqLimit>10000||!Array.isArray(cached.freeTestIds))return fallback;return cached}catch{return fallback}
 }
}
async function consumeFreeMcq(env:Env,uid:string,limit:number){const day=new Date().toISOString().slice(0,10);const r=await env.OTP_DB.prepare("INSERT INTO mcq_daily_usage(uid,usage_day,used) VALUES(?,?,1) ON CONFLICT(uid,usage_day) DO UPDATE SET used=used+1 WHERE used<? RETURNING used").bind(uid,day,limit).first<{used:number}>();if(r)return{allowed:true,used:Number(r.used)};const current=await env.OTP_DB.prepare("SELECT used FROM mcq_daily_usage WHERE uid=? AND usage_day=?").bind(uid,day).first<{used:number}>();return{allowed:false,used:Number(current?.used||limit)}}
async function d1ModelTest(env:Env,testId:string){
 await ensureContentSchema(env);
 const state=await env.CONTENT_DB.prepare("SELECT complete FROM dashboard_content_sync_state WHERE collection_name='modelTests'").first<{complete:number}>();
 if(Number(state?.complete)!==1)return null;
 const row=await env.CONTENT_DB.prepare("SELECT payload_json,status FROM dashboard_content_items WHERE collection_name='modelTests' AND document_id=?").bind(testId).first<{payload_json:string;status:string}>();
 if(!row||row.status!=="published")return null;
 const p=JSON.parse(row.payload_json),raw=p?.fields||p||{},fields:any={};
 for(const [k,v] of Object.entries(raw) as [string,any][]){
  if(v&&typeof v==="object"&&("stringValue" in v||"integerValue" in v||"arrayValue" in v||"mapValue" in v||"booleanValue" in v)){fields[k]=v;continue}
  if(typeof v==="string")fields[k]={stringValue:v};
  else if(typeof v==="number")fields[k]={integerValue:String(v)};
  else if(typeof v==="boolean")fields[k]={booleanValue:v};
  else if(Array.isArray(v))fields[k]={arrayValue:{values:v.map((x:any)=>typeof x==="string"?{stringValue:x}:typeof x==="number"?{integerValue:String(x)}:{mapValue:{fields:{}}})}};
  else if(v&&typeof v==="object")fields[k]={mapValue:{fields:Object.fromEntries(Object.entries(v).map(([a,z]:[string,any])=>[a,typeof z==="string"?{stringValue:z}:typeof z==="number"?{integerValue:String(z)}:typeof z==="boolean"?{booleanValue:z}:{nullValue:null}]))}};
 }
 return {fields};
}
async function d1ModelSession(env:Env,uid:string,testId:string){
 await ensureContentSchema(env);
 const row=await env.CONTENT_DB.prepare("SELECT session_json,submitted_at FROM model_test_sessions WHERE uid=? AND test_id=?").bind(uid,testId).first<{session_json:string;submitted_at:string|null}>();
 if(!row)return null;const fields=JSON.parse(row.session_json);if(row.submitted_at)fields.submittedAt={timestampValue:row.submitted_at};return {fields};
}
async function saveD1ModelSession(env:Env,uid:string,testId:string,start:string,end:string){
 await ensureContentSchema(env);
 await env.CONTENT_DB.prepare("INSERT OR IGNORE INTO model_test_sessions(uid,test_id,started_at,expires_at,submitted_at,session_json) VALUES(?,?,?,?,NULL,?)").bind(uid,testId,start,end,JSON.stringify({testId:{stringValue:testId},startedAt:{timestampValue:start},expiresAt:{timestampValue:end}})).run();
 return d1ModelSession(env,uid,testId);
}
async function mirrorFirebaseModelSessionToD1(env:Env,uid:string,testId:string,started:string,expires:string){
 await ensureContentSchema(env);
 await env.CONTENT_DB.prepare("INSERT INTO model_test_sessions(uid,test_id,started_at,expires_at,submitted_at,session_json) VALUES(?,?,?,?,NULL,?) ON CONFLICT(uid,test_id) DO UPDATE SET started_at=excluded.started_at,expires_at=excluded.expires_at,session_json=excluded.session_json WHERE model_test_sessions.submitted_at IS NULL AND NOT EXISTS (SELECT 1 FROM model_test_attempts WHERE uid=? AND test_id=?)").bind(uid,testId,started,expires,JSON.stringify({testId:{stringValue:testId},startedAt:{timestampValue:started},expiresAt:{timestampValue:expires}}),uid,testId).run();
 const session=await d1ModelSession(env,uid,testId);
 return !!session&&!session.fields?.submittedAt?.timestampValue&&fsTimestamp(session,"startedAt")===Date.parse(started)&&fsTimestamp(session,"expiresAt")===Date.parse(expires);
}
async function saveD1ModelAttempt(env:Env,uid:string,testId:string,fields:any,submittedAt:string){
 await ensureContentSchema(env);
 // D1 batch executes in a transaction. Only an existing unsubmitted session may
 // produce a result; the second statement is gated on that exact result timestamp.
 const results=await env.CONTENT_DB.batch([
  env.CONTENT_DB.prepare("INSERT INTO model_test_attempts(uid,test_id,result_json,submitted_at) SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM model_test_sessions WHERE uid=? AND test_id=? AND submitted_at IS NULL) ON CONFLICT(uid,test_id) DO NOTHING").bind(uid,testId,JSON.stringify(fields),submittedAt,uid,testId),
  env.CONTENT_DB.prepare("UPDATE model_test_sessions SET submitted_at=? WHERE uid=? AND test_id=? AND submitted_at IS NULL AND EXISTS (SELECT 1 FROM model_test_attempts WHERE uid=? AND test_id=? AND submitted_at=?)").bind(submittedAt,uid,testId,uid,testId,submittedAt)
 ]);
 if(results.some((r:any)=>!r.success))throw new Error("D1_MODEL_ATTEMPT_TRANSACTION_FAILED");
 return Number(results[0]?.meta?.changes||0)===1&&Number(results[1]?.meta?.changes||0)===1;
}
function modelResultFields(f:any) {const raw=f?.details?.mapValue?.fields||{};return {correctAnswers:Number(f?.correctAnswers?.integerValue||0),totalQuestions:Number(f?.totalQuestions?.integerValue||0),answeredQuestions:Number(f?.answeredQuestions?.integerValue||0),scorePercent:Number(f?.scorePercent?.doubleValue||0),details:Object.fromEntries(Object.entries(raw).map(([id,v]:[string,any])=>[id,{selectedOption:v?.mapValue?.fields?.selectedOption?.stringValue||"",correctOption:v?.mapValue?.fields?.correctOption?.stringValue||"",isCorrect:v?.mapValue?.fields?.isCorrect?.booleanValue===true}]))};}

async function startModelTest(req:Request,env:Env){
 const token=bearerToken(req.headers.get("Authorization")||"");if(!token)return respond(req,{success:false,message:"পরীক্ষা শুরু করতে লগইন করুন।"},401);
 const who=await firebaseUser(env,token);if(!who)return respond(req,{success:false,message:"লগইন সেশন মেয়াদোত্তীর্ণ। আবার লগইন করুন।"},401);
 const b=await body(req),testId=String(b.testId||"");if(!/^[A-Za-z0-9_-]{1,150}$/.test(testId))return respond(req,{success:false,message:"পরীক্ষার তথ্য সঠিক নয়।"},400);
 let test=null,source="firebase";try{test=await firestoreGet(env,"modelTests/"+encodeURIComponent(testId))}catch(e){if(!isFirestoreAvailabilityError(e))throw e;test=await d1ModelTest(env,testId);source="cloudflare-d1"}
 if(!test||fsString(test,"status")!=="published")return respond(req,{success:false,message:"পরীক্ষাটি পাওয়া যায়নি বা প্রকাশিত নয়।"},404);
 const premium=await premiumState(env,who.uid),policy=await featurePolicy(env);if(!premium&&!policy.freeTestIds.includes(testId))return respond(req,{success:false,code:"PREMIUM_REQUIRED",message:"এই মডেল টেস্টটি Premium শিক্ষার্থীদের জন্য। Premium নিলে সব মডেল টেস্ট দিতে পারবেন।"},403);
 const ids=(test.fields?.questionIds?.arrayValue?.values||[]).map((x:any)=>String(x.stringValue||"")).filter((x:string)=>/^[A-Za-z0-9_-]{1,150}$/.test(x)),duration=Number(test.fields?.durationMinutes?.integerValue||0);
 if(!ids.length||ids.length>100||duration<1||duration>240)return respond(req,{success:false,message:"পরীক্ষার সেটিংস সঠিক নয়।"},409);
 // A published model-test document is not enough: every linked MCQ must also exist in the canonical Published GitHub index.
 let publishedIndex:any;try{publishedIndex=await githubUniversalIndex()}catch(error){console.error("MODEL_TEST_PUBLISHED_QUESTION_CHECK_FAILED",error instanceof Error?error.message:String(error));return respond(req,{success:false,message:"প্রকাশিত প্রশ্নভাণ্ডার যাচাই করা যাচ্ছে না। কিছুক্ষণ পর আবার চেষ্টা করুন।"},503)}
 const unavailableIds=ids.filter((id:string)=>!publishedIndex.byId.has(id));
 if(unavailableIds.length)return respond(req,{success:false,code:"MODEL_TEST_HAS_UNPUBLISHED_QUESTIONS",message:"এই মডেল টেস্টের "+unavailableIds.length+"টি প্রশ্ন প্রকাশিত প্রশ্নভাণ্ডারে নেই। Admin থেকে সব প্রশ্ন প্রকাশ করে আবার চেষ্টা করুন।"},409);
 const path=testSessionPath(who.uid,testId),now=Date.now();let existing=null;
 if(source==="firebase"){try{existing=await firestoreGet(env,path)}catch(e){if(!isFirestoreAvailabilityError(e))throw e;existing=await d1ModelSession(env,who.uid,testId);source="cloudflare-d1"}}else existing=await d1ModelSession(env,who.uid,testId);
 if(existing){if(existing.fields?.submittedAt?.timestampValue)return respond(req,{success:false,message:"এই পরীক্ষার ফলাফল আগেই জমা দেওয়া হয়েছে।"},409);const end=fsTimestamp(existing,"expiresAt");if(!Number.isFinite(end)||now>end+30000)return respond(req,{success:false,message:"পরীক্ষার সময় শেষ হয়েছে।"},410);return respond(req,{success:true,remainingSeconds:Math.max(0,Math.ceil((end-now)/1000)),resumed:true,source})}
 const started=new Date(now).toISOString(),expires=new Date(now+duration*60000).toISOString();
 if(source==="cloudflare-d1"){const saved=await saveD1ModelSession(env,who.uid,testId,started,expires);return respond(req,{success:true,remainingSeconds:Math.max(0,Math.ceil((fsTimestamp(saved,"expiresAt")-Date.now())/1000)),resumed:false,source})}
 const access=await admin(env),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT) as any,url="https://firestore.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/databases/(default)/documents/"+path+"?currentDocument.exists=false",fields={testId:{stringValue:testId},startedAt:{timestampValue:started},expiresAt:{timestampValue:expires}};
 let w:Response|null=null,writeError:unknown=null;try{w=await fetch(url,{method:"PATCH",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({fields})})}catch(error){writeError=error}
 if(w?.status===409){const raced=await firestoreGet(env,path),end=fsTimestamp(raced,"expiresAt");if(raced&&Number.isFinite(end)&&Date.now()<=end+30000)return respond(req,{success:true,remainingSeconds:Math.max(0,Math.ceil((end-Date.now())/1000)),resumed:true});return respond(req,{success:false,message:"পরীক্ষা শুরু করা যায়নি। আবার চেষ্টা করুন।"},409)}
 if(writeError||!w?.ok){const status=Number(w?.status||0),err=w?await w.text().catch(()=> ""):String(writeError||"");if(status===408||status===429||status>=500||(!status&&isFirestoreAvailabilityError(writeError))||/RESOURCE_EXHAUSTED|quota/i.test(err)){const saved=await saveD1ModelSession(env,who.uid,testId,started,expires);return respond(req,{success:true,remainingSeconds:Math.max(0,Math.ceil((fsTimestamp(saved,"expiresAt")-Date.now())/1000)),resumed:false,source:"cloudflare-d1"})}console.error("Model test session write failed",status,err.slice(0,400));return respond(req,{success:false,message:"পরীক্ষা শুরু করা যায়নি। আবার চেষ্টা করুন।"},503)}
 return respond(req,{success:true,remainingSeconds:duration*60,resumed:false,source:"firebase"});
}

async function submitModelTest(req:Request,env:Env){
 const token=bearerToken(req.headers.get("Authorization")||"");if(!token)return respond(req,{success:false,message:"পরীক্ষার ফল জমা দিতে লগইন করুন।"},401);
 const who=await firebaseUser(env,token);if(!who)return respond(req,{success:false,message:"লগইন সেশন মেয়াদোত্তীর্ণ। আবার লগইন করুন।"},401);
 const b=await body(req),testId=String(b.testId||""),answers=b.answers;if(!/^[A-Za-z0-9_-]{1,150}$/.test(testId)||!answers||typeof answers!=="object"||Array.isArray(answers))return respond(req,{success:false,message:"পরীক্ষার তথ্য সঠিক নয়।"},400);
 // A previous quota fallback may have committed the result to D1 while the Firebase session still exists. Never submit it to Firebase again after recovery.
 await ensureContentSchema(env);
 const d1Saved=await env.CONTENT_DB.prepare("SELECT result_json FROM model_test_attempts WHERE uid=? AND test_id=?").bind(who.uid,testId).first<any>();
 if(d1Saved){let saved:any;try{saved=JSON.parse(d1Saved.result_json)}catch{return respond(req,{success:false,message:"সংরক্ষিত ফলাফল পড়া যাচ্ছে না। সহায়তায় যোগাযোগ করুন।"},503)}return respond(req,{success:true,alreadySubmitted:true,...modelResultFields(saved.fields||saved),premium:await premiumState(env,who.uid),source:"cloudflare-d1"})}
 let session=null,test=null,source="firebase";try{session=await firestoreGet(env,testSessionPath(who.uid,testId))}catch(e){if(!isFirestoreAvailabilityError(e))throw e;session=await d1ModelSession(env,who.uid,testId);source="cloudflare-d1"}
 if(!session)return respond(req,{success:false,message:"পরীক্ষার সেশন পাওয়া যায়নি।"},409);
 if(session.fields?.submittedAt?.timestampValue){let saved=null;if(source==="firebase"){try{saved=await firestoreGet(env,"users/"+encodeURIComponent(who.uid)+"/modelTestAttemptSummaries/"+encodeURIComponent(testId))}catch(e){if(!isFirestoreAvailabilityError(e))throw e;saved=await (async()=>{const r=await env.CONTENT_DB.prepare("SELECT result_json FROM model_test_attempts WHERE uid=? AND test_id=?").bind(who.uid,testId).first<any>();return r?JSON.parse(r.result_json):null})();source="cloudflare-d1"}}else{const r=await env.CONTENT_DB.prepare("SELECT result_json FROM model_test_attempts WHERE uid=? AND test_id=?").bind(who.uid,testId).first<any>();saved=r?JSON.parse(r.result_json):null}if(!saved)return respond(req,{success:false,message:"ফলাফল আগে জমা হয়েছে, কিন্তু সংরক্ষিত সারাংশ পাওয়া যায়নি।"},409);return respond(req,{success:true,alreadySubmitted:true,...modelResultFields(saved.fields||saved),premium:await premiumState(env,who.uid),source})}
 const expiry=fsTimestamp(session,"expiresAt");if(!Number.isFinite(expiry)||Date.now()>expiry+30000)return respond(req,{success:false,message:"পরীক্ষার সময় শেষ হয়েছে। ফলাফল আর জমা দেওয়া যাবে না।"},410);
 if(source==="firebase"){try{test=await firestoreGet(env,"modelTests/"+encodeURIComponent(testId))}catch(e){if(!isFirestoreAvailabilityError(e))throw e;test=await d1ModelTest(env,testId);source="cloudflare-d1"}}else test=await d1ModelTest(env,testId);
 if(!test||fsString(test,"status")!=="published")return respond(req,{success:false,message:"পরীক্ষাটি পাওয়া যায়নি বা প্রকাশিত নয়।"},404);
 const ids=(test.fields?.questionIds?.arrayValue?.values||[]).map((x:any)=>String(x.stringValue||"")).filter((x:string)=>/^[A-Za-z0-9_-]{1,150}$/.test(x));if(!ids.length||ids.length>100)return respond(req,{success:false,message:"পরীক্ষার প্রশ্ন তালিকা সঠিক নয়।"},409);
 const keys=Object.keys(answers);if(keys.some(k=>!ids.includes(k))||keys.some(k=>!["A","B","C","D"].includes(String(answers[k])))||keys.length>ids.length)return respond(req,{success:false,message:"উত্তরের তালিকা সঠিক নয়।"},400);
 let correct=0;const detail:any={};
 // One canonical GitHub snapshot per submission; no MCQ database fallback.
 let githubIndex:any;try{githubIndex=await githubUniversalIndex()}catch(error){console.error("MODEL_TEST_GITHUB_READ_FAILED",error instanceof Error?error.message:String(error));return respond(req,{success:false,message:"GitHub প্রশ্নভাণ্ডার এখন পাওয়া যাচ্ছে না। আবার চেষ্টা করুন।"},503)}
 for(const id of ids){const q=githubIndex.byId.get(id),key=String(q?.answer||"").toUpperCase();
 if(!q||!["A","B","C","D"].includes(key))return respond(req,{success:false,message:"পরীক্ষার একটি প্রকাশিত প্রশ্ন বা উত্তর GitHub-এ পাওয়া যায়নি।"},409);
 const selected=String(answers[id]||""),isCorrect=selected===key&&selected!=="";if(isCorrect)correct++;detail[id]={selectedOption:selected,correctOption:key,isCorrect}}
 const submittedAt=new Date().toISOString(),fields={testId:{stringValue:testId},title:{stringValue:fsString(test,"title")},totalQuestions:{integerValue:String(ids.length)},answeredQuestions:{integerValue:String(keys.length)},correctAnswers:{integerValue:String(correct)},scorePercent:{doubleValue:Math.round(correct/ids.length*10000)/100},submittedAt:{timestampValue:submittedAt},details:{mapValue:{fields:Object.fromEntries(ids.map(id=>[id,{mapValue:{fields:{selectedOption:{stringValue:String(answers[id]||"")},correctOption:{stringValue:detail[id].correctOption},isCorrect:{booleanValue:detail[id].isCorrect}}}}]))}}};
 let resultSource=source;if(source==="cloudflare-d1"){const ok=await saveD1ModelAttempt(env,who.uid,testId,fields,submittedAt);if(!ok)return respond(req,{success:false,message:"এই মডেল টেস্টের ফলাফল আগেই জমা হয়েছে।"},409)}
 else{const access=await admin(env),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT) as any,project="projects/"+encodeURIComponent(sa.project_id)+"/databases/(default)/documents/",url="https://firestore.googleapis.com/v1/"+project+"documents:commit",writes=[{update:{name:project+"users/"+encodeURIComponent(who.uid)+"/modelTestAttempts/"+encodeURIComponent(testId),fields},currentDocument:{exists:false}},{update:{name:project+"users/"+encodeURIComponent(who.uid)+"/modelTestAttemptSummaries/"+encodeURIComponent(testId),fields},currentDocument:{exists:false}},{update:{name:project+testSessionPath(who.uid,testId),fields:{submittedAt:{timestampValue:submittedAt}}},updateMask:{fieldPaths:["submittedAt"]},currentDocument:{exists:true}}];let w:Response|null=null,commitError:unknown=null;try{w=await fetch(url,{method:"POST",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({writes})})}catch(error){commitError=error}if(commitError||!w?.ok){const status=Number(w?.status||0),err=w?await w.text().catch(()=> ""):String(commitError||"");if(status===408||status===429||status>=500||(!status&&isFirestoreAvailabilityError(commitError))||/RESOURCE_EXHAUSTED|quota/i.test(err)){if(source==="firebase"){const started=fsTimestamp(session,"startedAt"),expires=fsTimestamp(session,"expiresAt");if(!Number.isFinite(started)||!Number.isFinite(expires)||!await mirrorFirebaseModelSessionToD1(env,who.uid,testId,new Date(started).toISOString(),new Date(expires).toISOString()))return respond(req,{success:false,message:"Firebase সেশনটি D1-এ নিরাপদে সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।"},503)}const ok=await saveD1ModelAttempt(env,who.uid,testId,fields,submittedAt);if(!ok)return respond(req,{success:false,message:"এই মডেল টেস্টের ফলাফল আগেই জমা হয়েছে।"},409);resultSource="cloudflare-d1"}else{if(status===409||/FAILED_PRECONDITION|ALREADY_EXISTS/i.test(err))return respond(req,{success:false,message:"এই মডেল টেস্টের ফলাফল আগেই জমা হয়েছে বা সেশন পরিবর্তিত হয়েছে।"},409);console.error("Model test atomic commit failed",status,err.slice(0,500));return respond(req,{success:false,message:"পরীক্ষার ফল সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।"},503)}}}
 let premium=false;try{premium=await premiumState(env,who.uid)}catch(error){console.error("MODEL_TEST_POST_SAVE_PREMIUM_FAILED",error instanceof Error?error.message:String(error))}return respond(req,{success:true,premium,totalQuestions:ids.length,answeredQuestions:keys.length,correctAnswers:correct,scorePercent:Math.round(correct/ids.length*10000)/100,details:premium?detail:null,source:resultSource});
}

async function adminDashboardStatsRequest(req:Request,env:Env){
 const idToken=bearerToken(req.headers.get("Authorization")||"");
 if(!idToken)return respond(req,{success:false,message:"প্রশাসনিক সেশন প্রয়োজন।"},401);
 const actor=await firebaseUser(env,idToken);
 if(!actor?.admin||!(actor.role==="super_admin"||actor.role==="admin"||actor.email==="mainul.ru.ac.bd@gmail.com"))return respond(req,{success:false,message:"Dashboard statistics দেখার অনুমতি নেই।"},403);
 await ensureContentSchema(env);
 const stats:any={dashPublishedQuestions:null,dashDraftQuestions:null,dashReviewQuestions:null,dashPublishedTests:null,dashDraftTests:null,dashPublishedCirculars:null,dashDraftCirculars:null,dashPublishedNotices:null,dashDraftNotices:null,dashSubjects:null,dashChapters:null,dashStudents:null};
 const unavailable:string[]=[];
 try{
  const urls=["universal_admin_questions.json","universal_question_statuses.json","bcs_preliminary_question_bank.json"];
  const responses=await Promise.all(urls.map(file=>fetch("https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/bcs_db/dataset/"+file,{headers:{accept:"application/json","cache-control":"no-cache"}})));
  if(responses.some(r=>!r.ok))throw Error("GitHub JSON read failed");
  const [master,statusSnapshot,subjectDataset]=await Promise.all(responses.map(r=>r.json())) as any[];
  if(!Array.isArray(master?.questions)||!Array.isArray(statusSnapshot?.questionStatuses)||!Array.isArray(subjectDataset?.taxonomy))throw Error("GitHub JSON schema invalid");
  const deletionResponse=await fetch("https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/bcs_db/dataset/universal_question_deletions.json",{headers:{accept:"application/json","cache-control":"no-cache"}});
  if(!deletionResponse.ok)throw Error("GitHub deletion JSON read failed");
  const deletionSnapshot=await deletionResponse.json() as any;
  if(!Array.isArray(deletionSnapshot?.questionDeletions))throw Error("GitHub deletion JSON schema invalid");
  const deletedIds=new Set(deletionSnapshot.questionDeletions.filter((x:any)=>x.deleted===true).map((x:any)=>String(x.id)));
  const statusById=new Map(statusSnapshot.questionStatuses.map((x:any)=>[String(x.id),x]));
  for(const record of master.questions){
   const status=statusById.get(String(record?.id||""));
   if(!status)continue;
   const newer=Number(status.version||0)>Number(record.version||0)||(Number(status.version||0)===Number(record.version||0)&&String(status.updatedAt||"")>String(record.updatedAt||""));
   if(newer){record.status=status.status;record.version=Number(status.version||0);record.updatedAt=status.updatedAt;record.deleted=false;}
  }
  await ensureUniversalReviewSchema(env.CONTENT_DB);
  // Do not use a transiently empty sync queue as the completeness signal:
  // the initial backfill inserts rows in batches, so the queue can briefly
  // reach zero between batches. Require the backfill cursor to be complete
  // and the GitHub snapshot to cover every current master question instead.
  const backfillState=await env.CONTENT_DB.prepare("SELECT complete FROM universal_github_sync_state WHERE id=1").first<any>();
  const snapshotIds=new Set(statusSnapshot.questionStatuses.map((item:any)=>String(item?.id||"")).filter(Boolean));
  const snapshotComplete=Number(backfillState?.complete)===1&&master.questions.every((record:any)=>record?.id&&snapshotIds.has(String(record.id)));
  if(snapshotComplete){
   const counts:any={published:0,draft:0,review:0};
   for(const record of master.questions){
    if(record?.deleted===true||deletedIds.has(String(record.id||"")))continue;
    const state=String(record?.status||record?.payload?.status||"").toLowerCase();
    if(state==="published"||state==="draft"||state==="review")counts[state]++;
   }
   stats.dashPublishedQuestions=counts.published;stats.dashDraftQuestions=counts.draft;stats.dashReviewQuestions=counts.review;
  }else unavailable.push("প্রশ্নের অবস্থা (প্রাথমিক GitHub Status Snapshot সম্পূর্ণ হয়নি)");
  stats.dashSubjects=subjectDataset.taxonomy.length;
 }catch(error){console.error("DASHBOARD_GITHUB_SOURCE_FAILED",error instanceof Error?error.message:String(error));unavailable.push("প্রশ্ন, বিষয় (GitHub JSON পড়া যায়নি)")}
 try{
  const docs=await firestoreListDocuments(env,"modelTests",10000);
  if(docs.length>=10000)throw Error("FIRESTORE_MODEL_TEST_COUNT_LIMIT_REACHED");
  stats.dashPublishedTests=docs.filter((doc:any)=>fsString(doc,"status")==="published").length;
  stats.dashDraftTests=docs.filter((doc:any)=>fsString(doc,"status")==="draft").length;
 }catch(error){
  if(isFirestoreAvailabilityError(error)){
   try{
    const [rows,state]=await Promise.all([
     env.CONTENT_DB.prepare("SELECT status,COUNT(*) AS total FROM dashboard_content_items WHERE collection_name='modelTests' GROUP BY status").all<any>(),
     env.CONTENT_DB.prepare("SELECT complete FROM dashboard_content_sync_state WHERE collection_name='modelTests'").first<any>()
    ]);
    if(Number(state?.complete)===1){const list=rows.results||[];stats.dashPublishedTests=Number(list.find((x:any)=>x.status==="published")?.total||0);stats.dashDraftTests=Number(list.find((x:any)=>x.status==="draft")?.total||0)}
    else unavailable.push("মডেল টেস্ট (Firebase unavailable; D1 Mirror backfill অসম্পূর্ণ)");
   }catch{unavailable.push("মডেল টেস্ট (Firebase ও D1 fallback অনুপলব্ধ)")}
  }else unavailable.push("মডেল টেস্ট (Firebase থেকে গণনা করা যায়নি)");
 }
 try{
  const sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT||"{}") as any;
  if(!sa.project_id)throw Error("Firebase project configuration missing");
  const access=await admin(env),base="https://identitytoolkit.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/accounts";
  let pageToken="",total=0;
  do{
   const url=base+":batchGet?maxResults=1000"+(pageToken?"&nextPageToken="+encodeURIComponent(pageToken):"");
   const response=await fetch(url,{headers:{authorization:"Bearer "+access}});
   const payload=await response.json().catch(()=>({})) as any;
   if(!response.ok)throw Error("FIREBASE_AUTH_COUNT_FAILED:"+response.status);
   for(const authUser of (Array.isArray(payload.users)?payload.users:[])){let claims:any={};try{claims=JSON.parse(authUser.customAttributes||"{}")}catch{}if(claims.admin!==true)total++}
   pageToken=String(payload.nextPageToken||"");
  }while(pageToken);
  stats.dashStudents=total;
  await env.CONTENT_DB.prepare("INSERT INTO dashboard_student_count_cache(id,total_students,updated_at) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET total_students=excluded.total_students,updated_at=excluded.updated_at").bind(total,new Date().toISOString()).run();
 }catch(error){
  try{const cached=await env.CONTENT_DB.prepare("SELECT total_students FROM dashboard_student_count_cache WHERE id=1").first<any>();if(cached&&Number.isFinite(Number(cached.total_students))){stats.dashStudents=Number(cached.total_students);unavailable.push("শিক্ষার্থী (Firebase Auth unavailable; সর্বশেষ যাচাইকৃত D1 cache দেখানো হয়েছে)")}else unavailable.push("শিক্ষার্থী (Firebase Auth unavailable; D1-এ পূর্বের যাচাইকৃত count নেই)")}catch{unavailable.push("শিক্ষার্থী (Firebase Auth ও D1 fallback অনুপলব্ধ)")}
 }
 unavailable.push("চাকরির বিজ্ঞপ্তি (GitHub JSON সোর্স পরে যোগ হবে)","নোটিশ (GitHub JSON সোর্স পরে যোগ হবে)","অধ্যায় (পূর্ণাঙ্গ GitHub Chapter Catalog পরে যোগ হবে)");
 return respond(req,{success:true,source:"github-firebase",sourceLabel:"GitHub · Firebase Authentication · Firebase/D1 Mirror",stats,unavailable,message:"নির্ধারিত সোর্স থেকে তথ্য গণনা করা হয়; অনুপলব্ধ তথ্য 0 না দেখিয়ে ফাঁকা রাখা হয়।"});
}

async function syncDashboardContentRequest(req:Request,env:Env){
 const idToken=bearerToken(req.headers.get("Authorization")||"");
 if(!idToken)return respond(req,{success:false,message:"প্রশাসনিক সেশন প্রয়োজন।"},401);
 const actor=await firebaseUser(env,idToken);
 if(!actor?.admin)return respond(req,{success:false,message:"শুধু অনুমোদিত Admin সিঙ্ক করতে পারবেন।"},403);
 const b=await largeBody(req),collection=String(b.collection||""),id=String(b.id||""),action=String(b.action||"upsert");
 if(!["questions","modelTests","jobCirculars","notices"].includes(collection)||!/^[A-Za-z0-9_-]{1,150}$/.test(id)||!["upsert","delete"].includes(action))return respond(req,{success:false,message:"সিঙ্কের তথ্য সঠিক নয়।"},400);
 await ensureContentSchema(env);
 if(action==="delete"){
  if(collection==="questions")await env.CONTENT_DB.prepare("DELETE FROM dashboard_question_items WHERE document_id=?").bind(id).run();
  else await env.CONTENT_DB.prepare("DELETE FROM dashboard_content_items WHERE collection_name=? AND document_id=?").bind(collection,id).run();
  return respond(req,{success:true});
 }
 const data=b.data;
 if(!data||typeof data!=="object"||Array.isArray(data))return respond(req,{success:false,message:"ডকুমেন্টের তথ্য পাওয়া যায়নি।"},400);
 const status=String(data.status||"draft");
 if(collection==="questions"){
  if(!["draft","review","published"].includes(status))return respond(req,{success:false,message:"প্রশ্নের অবস্থা সঠিক নয়।"},400);
  await env.CONTENT_DB.prepare("INSERT INTO dashboard_question_items(document_id,status,payload_json,updated_at) VALUES(?,?,?,?) ON CONFLICT(document_id) DO UPDATE SET status=excluded.status,payload_json=excluded.payload_json,updated_at=excluded.updated_at").bind(id,status,JSON.stringify(data),new Date().toISOString()).run();
  return respond(req,{success:true});
 }
 if(!["draft","published"].includes(status))return respond(req,{success:false,message:"প্রকাশের অবস্থা সঠিক নয়।"},400);
 const updatedAt=new Date().toISOString();
 await env.CONTENT_DB.prepare("INSERT INTO dashboard_content_items(collection_name,document_id,status,payload_json,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(collection_name,document_id) DO UPDATE SET status=excluded.status,payload_json=excluded.payload_json,updated_at=excluded.updated_at").bind(collection,id,status,JSON.stringify(data),updatedAt).run();
 return respond(req,{success:true});
}
async function backfillDashboardContentRequest(req:Request,env:Env){
 // Import is intentionally additive: existing D1 rows are immutable during backfill.
 // Re-running the import is safe and never replaces or deletes previously stored data.
 const idToken=bearerToken(req.headers.get("Authorization")||"");
 if(!idToken)return respond(req,{success:false,message:"প্রশাসনিক সেশন প্রয়োজন।"},401);
 const actor=await firebaseUser(env,idToken);
 if(!actor?.admin||!(actor.role==="super_admin"||actor.email==="mainul.ru.ac.bd@gmail.com"))return respond(req,{success:false,message:"পূর্ণ ব্যাকফিলের অনুমতি নেই।"},403);
 await ensureContentSchema(env);
 const sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT||"{}") as any;
 if(!sa.project_id)return respond(req,{success:false,message:"Firebase project configuration পাওয়া যায়নি।"},500);
 const access=await admin(env),base="https://firestore.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/databases/(default)/documents/";
 const totals:any={},failures:any[]=[];
 for(const collection of ["questions","modelTests","jobCirculars","notices"]){
  let pageToken="",count=0,done=false;
  try{
   while(!done){
    const url=base+collection+"?pageSize=100"+(pageToken?"&pageToken="+encodeURIComponent(pageToken):"");
    const response=await fetch(url,{headers:{authorization:"Bearer "+access}});
    const payload=await response.json().catch(()=>({})) as any;
    if(!response.ok)throw Error("Firestore HTTP "+response.status);
    const docs=Array.isArray(payload.documents)?payload.documents:[];
    const statements:any[]=[];
    for(const doc of docs){
     const id=String(doc.name||"").split("/").pop()||"";
     const fields=doc.fields||{},status=String(fields.status?.stringValue||"draft");
     if(!/^[A-Za-z0-9_-]{1,150}$/.test(id))continue;
     if(collection==="questions"){
      if(!["draft","review","published"].includes(status))continue;
      statements.push(env.CONTENT_DB.prepare("INSERT OR IGNORE INTO dashboard_question_items(document_id,status,payload_json,updated_at) VALUES(?,?,?,?)").bind(id,status,JSON.stringify(fields),new Date().toISOString()));
     }else{
      if(!["draft","published"].includes(status))continue;
      statements.push(env.CONTENT_DB.prepare("INSERT OR IGNORE INTO dashboard_content_items(collection_name,document_id,status,payload_json,updated_at) VALUES(?,?,?,?,?)").bind(collection,id,status,JSON.stringify(fields),new Date().toISOString()));
     }
    }
    for(let i=0;i<statements.length;i+=50)await env.CONTENT_DB.batch(statements.slice(i,i+50));
    count+=docs.length;pageToken=String(payload.nextPageToken||"");done=!pageToken;
   }
   await env.CONTENT_DB.prepare("INSERT INTO dashboard_content_sync_state(collection_name,complete,synced_at,document_count) VALUES(?,1,?,?) ON CONFLICT(collection_name) DO UPDATE SET complete=1,synced_at=excluded.synced_at,document_count=excluded.document_count").bind(collection,new Date().toISOString(),count).run();
   totals[collection]=count;
  }catch(error){
   const reason=error instanceof Error?error.message:"ব্যাকফিল ব্যর্থ";
   failures.push({collection,partialCount:count,message:reason});
   console.error("DASHBOARD_BACKFILL_COLLECTION_FAILED",JSON.stringify({collection,count,message:reason}));
   // A collection is marked complete only after every page is imported successfully.
  }
 }
 const complete=Object.keys(totals).length===4;
 return respond(req,{success:true,source:"cloudflare-d1",complete,counts:totals,failures,message:complete?"পূর্ণ ব্যাকফিল সম্পন্ন হয়েছে।":"যে Collection-গুলো সফল হয়েছে সেগুলো D1-এ সংরক্ষিত; ব্যর্থ Collection-গুলো অসম্পূর্ণ হিসেবেই রাখা হয়েছে।"});
}
async function adminStudentRequest(req:Request,env:Env){
 const idToken=bearerToken(req.headers.get("Authorization")||"");
 if(!idToken)return respond(req,{success:false,message:"প্রশাসনিক সেশন প্রয়োজন।"},401);
 const actor=await firebaseUser(env,idToken);
 if(!actor?.admin||!(actor.role==="super_admin"||actor.role==="admin"||actor.email==="mainul.ru.ac.bd@gmail.com"))return respond(req,{success:false,message:"শিক্ষার্থী ব্যবস্থাপনার অনুমতি নেই।"},403);
 const b=await body(req),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT||"{}") as any;
 if(!sa.project_id)return respond(req,{success:false,message:"Firebase project configuration পাওয়া যায়নি।"},500);
 const access=await admin(env),base="https://identitytoolkit.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/accounts";
 if(b.action==="statusCounts"){
  const master=await readUniversalGitHubAdminSnapshot(env);
  if(master.sourceMissing||!Array.isArray(master.questions))throw new Error("GITHUB_ADMIN_QUESTION_SNAPSHOT_MISSING");
  const [statuses,deletions]=await Promise.all([readUniversalQuestionStatusSnapshot(),readUniversalQuestionDeletionSnapshot()]);
  const deletedIds=new Set((deletions.questionDeletions||[]).filter(item=>item.deleted===true).map(item=>String(item.id)));
  const dataset={questions:(master.questions||[]).map((record:any)=>({...record}))};
  overlayUniversalQuestionStatuses(dataset,statuses);
  const counts={draft:0,review:0,published:0};
  for(const record of dataset.questions){
   const status=String(record.status||"draft");
   if(!deletedIds.has(String(record.id))&&(status==="draft"||status==="review"||status==="published"))counts[status]++;
  }
  return respond(req,{success:true,counts,total:counts.draft+counts.review+counts.published,source:"GitHub Master JSON + Question Status JSON"});
 }
 if(b.action==="list"){
  const pageToken=String(b.pageToken||"");
  if(pageToken.length>2000)return respond(req,{success:false,message:"পৃষ্ঠা তথ্য সঠিক নয়।"},400);
  const url=base+":batchGet?maxResults=100"+(pageToken?"&nextPageToken="+encodeURIComponent(pageToken):"");
  const r=await fetch(url,{headers:{authorization:"Bearer "+access}});
  const d=await r.json().catch(()=>({})) as any;
  if(!r.ok){console.error("Student list failed",r.status,JSON.stringify(d).slice(0,500));return respond(req,{success:false,message:"শিক্ষার্থী তালিকা আনা যায়নি। Firebase Auth permission যাচাই করুন।"},502)}
  const students=(Array.isArray(d.users)?d.users:[]).map((u:any)=>{let claims:any={};try{claims=JSON.parse(u.customAttributes||"{}")}catch{}return{uid:String(u.localId||""),email:String(u.email||""),displayName:String(u.displayName||""),disabled:u.disabled===true,emailVerified:u.emailVerified===true,createdAt:String(u.createdAt||""),lastLoginAt:String(u.lastLoginAt||""),admin:claims.admin===true}}).filter((u:any)=>u.uid);
  return respond(req,{success:true,students,nextPageToken:String(d.nextPageToken||"")});
 }
 if(b.action==="status"){
  const uid=String(b.uid||""),disabled=b.disabled;
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(uid)||typeof disabled!=="boolean")return respond(req,{success:false,message:"শিক্ষার্থী বা অবস্থা সঠিক নয়।"},400);
  if(uid===actor.uid)return respond(req,{success:false,message:"নিজের প্রশাসনিক অ্যাকাউন্ট Block করা যাবে না।"},400);
  const lookup=await fetch(base+":lookup",{method:"POST",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({localId:[uid]})});
  const found=await lookup.json().catch(()=>({})) as any,userRecord=found.users?.[0];
  if(!lookup.ok||!userRecord)return respond(req,{success:false,message:"অ্যাকাউন্টটি পাওয়া যায়নি।"},404);
  let claims:any={};try{claims=JSON.parse(userRecord.customAttributes||"{}")}catch{}
  if(claims.admin===true)return respond(req,{success:false,message:"অন্য প্রশাসকের অ্যাকাউন্ট এই প্যানেল থেকে পরিবর্তন করা যাবে না।"},403);
  const update=await fetch(base+":update",{method:"POST",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({localId:uid,disable:disabled})});
  if(!update.ok){const detail=await update.text().catch(()=>"");console.error("Student status update failed",update.status,detail.slice(0,500));return respond(req,{success:false,message:"অ্যাকাউন্টের অবস্থা পরিবর্তন করা যায়নি।"},502)}
  return respond(req,{success:true,uid,disabled});
 }
 return respond(req,{success:false,message:"অনুরোধের ধরন সঠিক নয়।"},400);
}


async function adminRoleRequest(req:Request,env:Env){
 const idToken=bearerToken(req.headers.get("Authorization")||"");
 if(!idToken)return respond(req,{success:false,message:"প্রশাসনিক সেশন প্রয়োজন।"},401);
 const actor=await firebaseUser(env,idToken);
 if(!actor?.admin||actor.email!=="mainul.ru.ac.bd@gmail.com")return respond(req,{success:false,message:"শুধু নির্ধারিত Super Admin এই কাজ করতে পারবেন।"},403);
 const b=await body(req),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT||"{}") as any;
 const roles=["super_admin","admin","question_editor","moderator"];
 if(!sa.project_id)return respond(req,{success:false,message:"Firebase configuration পাওয়া যায়নি।"},500);
 const access=await admin(env),base="https://identitytoolkit.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/accounts";
 if(b.action==="list"){
  const r=await fetch(base+":batchGet?maxResults=100",{headers:{authorization:"Bearer "+access}}),d=await r.json().catch(()=>({})) as any;
  if(!r.ok)return respond(req,{success:false,message:"অ্যাকাউন্ট তালিকা আনা যায়নি।"},502);
  const admins=(d.users||[]).map((u:any)=>{let x:any={};try{x=JSON.parse(u.customAttributes||"{}")}catch{}return{uid:String(u.localId||""),email:String(u.email||""),displayName:String(u.displayName||""),role:String(x.role||(String(u.email||"").toLowerCase()==="mainul.ru.ac.bd@gmail.com"?"super_admin":x.admin?"unassigned":"student"))}}).filter((x:any)=>x.uid&&x.role!=="student");
  return respond(req,{success:true,admins});
 }
 if(b.action==="set"){
  const uid=String(b.uid||""),role=String(b.role||"");
  if(!/^[A-Za-z0-9_-]{1,128}$/.test(uid)||!roles.includes(role))return respond(req,{success:false,message:"অ্যাকাউন্ট বা দায়িত্ব সঠিক নয়।"},400);
  if(uid===actor.uid&&role!=="super_admin")return respond(req,{success:false,message:"নিজের Super Admin দায়িত্ব সরানো যাবে না।"},400);
  const look=await fetch(base+":lookup",{method:"POST",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({localId:[uid]})}),found=await look.json().catch(()=>({})) as any,u=found.users?.[0];
  if(!look.ok||!u)return respond(req,{success:false,message:"অ্যাকাউন্ট পাওয়া যায়নি।"},404);
  let old:any={};try{old=JSON.parse(u.customAttributes||"{}")}catch{}
  if(uid!==actor.uid&&old.role==="super_admin")return respond(req,{success:false,message:"অন্য Super Admin-এর দায়িত্ব পরিবর্তন করা যাবে না।"},403);
  const customAttributes=JSON.stringify({admin:true,role});
  const update=await fetch(base+":update",{method:"POST",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({localId:uid,customAttributes})});
  if(!update.ok){console.error("Admin role update failed",update.status);return respond(req,{success:false,message:"দায়িত্ব সংরক্ষণ করা যায়নি।"},502)}
  const audit={actorUid:actor.uid,targetUid:uid,role,action:"role_changed",createdAt:{timestampValue:new Date().toISOString()}};
  const auditUrl="https://firestore.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/databases/(default)/documents/adminAuditLogs";
  await fetch(auditUrl,{method:"POST",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({fields:{actorUid:{stringValue:actor.uid},targetUid:{stringValue:uid},role:{stringValue:role},action:{stringValue:"role_changed"},createdAt:{timestampValue:new Date().toISOString()}}})});
  return respond(req,{success:true,uid,role,message:"দায়িত্ব পরিবর্তন হয়েছে। সংশ্লিষ্ট ব্যবহারকারীকে sign out করে আবার sign in করতে হবে।"});
 }
 return respond(req,{success:false,message:"অনুরোধ সঠিক নয়।"},400);
}



async function ensureUniversalReviewSchema(db:D1Database){
 const sql=[
 `CREATE TABLE IF NOT EXISTS universal_questions(id TEXT PRIMARY KEY,identity_hash TEXT NOT NULL UNIQUE,payload_json TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('draft','review','published')),created_at TEXT NOT NULL,updated_at TEXT NOT NULL)`,
 `CREATE INDEX IF NOT EXISTS idx_universal_questions_status ON universal_questions(status)`,
 `CREATE TABLE IF NOT EXISTS universal_import_batches(id TEXT PRIMARY KEY,scope TEXT NOT NULL CHECK(scope='bcs-only'),source_files_json TEXT NOT NULL,total INTEGER NOT NULL,created_count INTEGER NOT NULL,merged_count INTEGER NOT NULL,review_count INTEGER NOT NULL,status TEXT NOT NULL CHECK(status IN ('completed','failed')),created_at TEXT NOT NULL)`,
 `CREATE TABLE IF NOT EXISTS universal_review_queue(id TEXT PRIMARY KEY,batch_id TEXT NOT NULL REFERENCES universal_import_batches(id),question_id TEXT,source_ref_json TEXT NOT NULL,payload_json TEXT NOT NULL,reasons_json TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved','dismissed')),reviewer_id TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)`,
 `CREATE INDEX IF NOT EXISTS idx_universal_review_queue_status ON universal_review_queue(status,created_at)`,
 `CREATE TABLE IF NOT EXISTS universal_firebase_sync(id TEXT PRIMARY KEY,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','synced','failed')),attempts INTEGER NOT NULL DEFAULT 0,last_error TEXT,next_attempt_at TEXT NOT NULL,updated_at TEXT NOT NULL)`,
 `CREATE INDEX IF NOT EXISTS idx_universal_firebase_sync_status ON universal_firebase_sync(status,updated_at)`,
 `CREATE TABLE IF NOT EXISTS universal_github_sync(id TEXT PRIMARY KEY,source_refs_json TEXT NOT NULL DEFAULT '[]',question_status TEXT NOT NULL CHECK(question_status IN ('draft','review','published','deleted')),version INTEGER NOT NULL DEFAULT 1,source_updated_at TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','synced','retry','conflict','failed')),attempts INTEGER NOT NULL DEFAULT 0,last_error TEXT,next_attempt_at TEXT NOT NULL,synced_sha TEXT,updated_at TEXT NOT NULL)`,
 `CREATE INDEX IF NOT EXISTS idx_universal_github_sync_due ON universal_github_sync(status,next_attempt_at,updated_at)`,
 `CREATE TABLE IF NOT EXISTS universal_github_sync_state(id INTEGER PRIMARY KEY CHECK(id=1),cursor TEXT NOT NULL DEFAULT '',complete INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL)`
 ];
 for(const statement of sql)await db.prepare(statement).run();
 const reviewColumns=await db.prepare("PRAGMA table_info(universal_review_queue)").all<{name:string}>();
 if(!(reviewColumns.results||[]).some(column=>column.name==="reviewer_id"))await db.prepare("ALTER TABLE universal_review_queue ADD COLUMN reviewer_id TEXT").run();
 await db.prepare("CREATE INDEX IF NOT EXISTS idx_universal_review_queue_reviewer ON universal_review_queue(reviewer_id,status)").run();
 const firebaseColumns=await db.prepare("PRAGMA table_info(universal_firebase_sync)").all<{name:string}>();
 if(!(firebaseColumns.results||[]).some(column=>column.name==="next_attempt_at"))await db.prepare("ALTER TABLE universal_firebase_sync ADD COLUMN next_attempt_at TEXT").run();
 await db.prepare("UPDATE universal_firebase_sync SET next_attempt_at=updated_at WHERE next_attempt_at IS NULL OR next_attempt_at=''").run();
 await db.prepare("CREATE INDEX IF NOT EXISTS idx_universal_firebase_sync_due ON universal_firebase_sync(status,next_attempt_at,updated_at)").run();
}
function firestoreValue(value:any):any{
 if(value===null||value===undefined)return {nullValue:null};
 if(typeof value==="string")return {stringValue:value};
 if(typeof value==="boolean")return {booleanValue:value};
 if(typeof value==="number")return Number.isInteger(value)?{integerValue:String(value)}:{doubleValue:value};
 if(Array.isArray(value))return {arrayValue:{values:value.map(firestoreValue)}};
 if(typeof value==="object")return {mapValue:{fields:Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).map(([k,v])=>[k,firestoreValue(v)]))}};
 return {stringValue:String(value)};
}
function firestoreFields(value:any){return Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).map(([k,v])=>[k,firestoreValue(v)]))}
async function recordUniversalFirebaseReplica(env:Env,id:string,version:number,status:string,error=""){
 if(!env.UNIVERSAL_STATUS||!Number.isFinite(version)||version<1)return;
 try{await universalStatusCall(env,"/replica","POST",{store:"firebase",id,version,status,error:error.slice(0,300)})}
 catch(cause){console.error("Universal Firebase replica status update deferred",id,cause)}
}
async function syncUniversalPublishedToFirebase(env:Env,limit=25){
 if(!env.UNIVERSAL_STATUS)return {synced:0,failed:0,paused:false,lastError:"",skipped:true,source:"Durable Object unavailable"};
 const batchSize=Math.max(1,Math.min(100,Math.trunc(limit)||25));
 // Backfill the DO from the GitHub Admin snapshot, never from D1.
 let backfill:any={complete:true};
 try{backfill=await backfillUniversalStatusStore(env,250)}catch(error){console.error("Universal Firebase GitHub backfill deferred",error);return {synced:0,failed:0,paused:true,lastError:"GitHub/Status Store backfill unavailable",backfill}}
 let rebuild:any={complete:false,queued:0};
 try{rebuild=await universalStatusCall(env,"/firebase-outbox/rebuild","POST",{limit:250})}catch(error){console.error("Universal Firebase outbox rebuild deferred",error);return {synced:0,failed:0,paused:true,lastError:"Firebase outbox rebuild unavailable",backfill}}
 const page=await universalStatusCall(env,"/firebase-outbox?limit="+batchSize),pending=Array.isArray(page.items)?page.items:[];
 let synced=0,failed=0,paused=false,lastError="";
 if(pending.length){
  const access=await admin(env),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT||"{}") as any,base="projects/"+encodeURIComponent(sa.project_id)+"/databases/(default)/documents/";
  for(const row of pending){
   const id=String(row.id||""),version=Number(row.version||0);
   try{
    if(!/^q_[a-f0-9]{64}$/.test(id)||!Number.isFinite(version)||row.deleted===true||row.status!=="published")throw Error("INVALID_PUBLISHED_FIREBASE_OUTBOX_ITEM");
    const payload=row.payload&&typeof row.payload==="object"?row.payload as any:{},answer=String(payload.answer||"");
    if(!["A","B","C","D"].includes(answer))throw Error("সঠিক উত্তর A/B/C/D নয়");
    const mapped=mapUniversalQuestionForStudent(id,payload);
    if((!mapped.question.trim()&&!mapped.questionImages.length)||!mapped.subjectId.trim()||!mapped.chapter.trim()||!["A","B","C","D"].every(k=>mapped.options[k].trim()))throw Error("প্রশ্নের লেখা বা ছবি, বিষয়, অধ্যায় এবং চারটি অপশন সম্পূর্ণ থাকতে হবে");
    const question={questionText:mapped.question,subjectId:mapped.subjectId,subject:mapped.subjectName,chapter:mapped.chapter,topicId:mapped.topicId,topic:mapped.topic,subtopicId:mapped.subtopicId,subtopic:mapped.subtopic,options:mapped.options,explanation:mapped.explanation,questionImages:mapped.questionImages,explanationImages:mapped.explanationImages,difficulty:mapped.difficulty,exam:mapped.exam,examCategory:mapped.examCategory,examAppearances:mapped.examAppearances,questionNumber:mapped.questionNumber,status:"published",answerKeySeparated:true,...(payload.verificationStatus?{verificationStatus:String(payload.verificationStatus)}:{}),...(payload.verifiedBy||payload.reviewedBy?{verifiedBy:String(payload.verifiedBy||payload.reviewedBy)}:{}),source:String(payload.sourceMetadata?.title||payload.sourceMetadata?.file||"Universal DB"),sourceMetadata:payload.sourceMetadata&&typeof payload.sourceMetadata==="object"?payload.sourceMetadata:{sourceType:"universal-db",title:"Universal DB import"},createdBy:String(payload.createdBy||"universal-db-import")};
    const fields=firestoreFields(question),syncTime=new Date().toISOString();
    fields.updatedAt={timestampValue:syncTime};
    fields.createdAt={timestampValue:String(payload.createdAt||payload.importedAt||syncTime)};
    if(payload.verifiedAt||payload.reviewedAt)fields.verifiedAt={timestampValue:String(payload.verifiedAt||payload.reviewedAt)};
    const writes=[{update:{name:base+"questions/"+encodeURIComponent(id),fields}},{update:{name:base+"questionAnswers/"+encodeURIComponent(id),fields:{correctOptionKey:{stringValue:answer}}}}];
    const response=await fetch("https://firestore.googleapis.com/v1/"+base+"documents:commit",{method:"POST",headers:{authorization:"Bearer "+access,"content-type":"application/json"},body:JSON.stringify({writes})});
    if(!response.ok){
     const raw=await response.text().catch(()=>"");let detail:any={};try{detail=JSON.parse(raw)}catch{}
     const reason=String(detail?.error?.status||detail?.error?.message||raw||"Firestore write failed").slice(0,500);
     const quota=response.status===429||String(detail?.error?.status||"")==="RESOURCE_EXHAUSTED"||/quota|resource.?exhausted/i.test(reason);
     const transient=quota||response.status>=500||response.status===408;
     lastError="Firestore HTTP "+response.status+": "+reason;
     await universalStatusCall(env,"/firebase-outbox/fail","POST",{id,version,error:lastError,permanent:!transient});
     await recordUniversalFirebaseReplica(env,id,version,transient?"retry":"failed",lastError);
     if(transient){paused=true;break}
     failed++;
    }else{
     await recordUniversalFirebaseReplica(env,id,version,"synced","");
     await universalStatusCall(env,"/firebase-outbox/ack","POST",{id,version});
     synced++;
    }
   }catch(error){
    lastError=error instanceof Error?error.message:String(error);
    try{await universalStatusCall(env,"/firebase-outbox/fail","POST",{id,version,error:lastError,permanent:true})}catch{}
    await recordUniversalFirebaseReplica(env,id,version,"failed",lastError);
    failed++;
   }
  }
 }
 return {synced,failed,paused,lastError,source:"GitHub snapshot + Durable Object outbox",backfill,rebuild,hasMore:page.hasMore===true};
}

async function universalStatusCall(env:Env,path:string,method:"GET"|"POST"="GET",data?:unknown){
 const id=env.UNIVERSAL_STATUS.idFromName("universal-status-v1"),stub=env.UNIVERSAL_STATUS.get(id);
 const response=await stub.fetch("https://universal-status.internal"+path,{method,headers:{"content-type":"application/json"},...(data===undefined?{}:{body:JSON.stringify(data)})});
 const result=await response.json() as any;
 if(!response.ok||result?.success===false)throw new Error(String(result?.error||result?.message||"UNIVERSAL_STATUS_FAILED"));
 return result;
}
function extractUniversalSourceRefs(payload:any){
 const refs=new Map<string,any>();
 const sourceRefs=Array.isArray(payload?.sourceRefs)?payload.sourceRefs:[];
 const examHistory=Array.isArray(payload?.examHistory)?payload.examHistory:[];
 for(const ref of [...sourceRefs,...examHistory]){
  const institutionId=String(ref?.institutionId||ref?.institution_id||"").trim();
  const examId=String(ref?.examId||ref?.exam_id||ref?.exam?.id||"").trim();
  const examSlug=String(ref?.examSlug||ref?.exam_slug||ref?.exam?.slug||ref?.slug||"").trim();
  const sourceId=String(ref?.sourceId??ref?.source_id??"").trim();
  const questionNumber=String(ref?.questionNumber??ref?.question_number??ref?.sourceMetadata?.sourceQuestionNumber??"").trim();
  const identity=institutionId&&examId&&sourceId?"institution|"+institutionId+"|exam|"+examId+"|source|"+sourceId:examId&&sourceId?"exam|"+examId+"|source|"+sourceId:examSlug&&(sourceId||questionNumber)?"slug|"+examSlug+"|question|"+(sourceId||questionNumber):"";
  if(identity)refs.set(identity,{institutionId,examId,examSlug,sourceId,questionNumber:questionNumber||sourceId});
 }
 return [...refs.values()];
}
async function enqueueUniversalGitHubStatus(env:Env,id:string,questionStatus:"draft"|"review"|"published"|"deleted",sourceUpdatedAt:string,payload?:unknown){
 let value:any=payload;
 if(value===undefined){
  const row=await env.CONTENT_DB.prepare("SELECT payload_json FROM universal_questions WHERE id=?").bind(id).first<{payload_json:string}>();
  try{value=row?JSON.parse(row.payload_json):{}}catch{value={}}
 }
 const refs=JSON.stringify(extractUniversalSourceRefs(value));
 const now=new Date().toISOString();
 await env.CONTENT_DB.prepare("INSERT INTO universal_github_sync(id,source_refs_json,question_status,version,source_updated_at,status,attempts,last_error,next_attempt_at,synced_sha,updated_at) VALUES(?,?,?,1,?,'pending',0,NULL,?,NULL,?) ON CONFLICT(id) DO UPDATE SET source_refs_json=excluded.source_refs_json,question_status=excluded.question_status,version=universal_github_sync.version+1,source_updated_at=excluded.source_updated_at,status='pending',attempts=0,last_error=NULL,next_attempt_at=excluded.next_attempt_at,synced_sha=NULL,updated_at=excluded.updated_at WHERE excluded.source_updated_at>=universal_github_sync.source_updated_at").bind(id,refs,questionStatus,sourceUpdatedAt,now,now).run();
}
async function queueUniversalGitHubBackfill(env:Env,limit=250){
 await ensureUniversalReviewSchema(env.CONTENT_DB);
 const now=new Date().toISOString();
 await env.CONTENT_DB.prepare("INSERT OR IGNORE INTO universal_github_sync_state(id,cursor,complete,updated_at) VALUES(1,'',0,?)").bind(now).run();
 const state=await env.CONTENT_DB.prepare("SELECT cursor,complete FROM universal_github_sync_state WHERE id=1").first<{cursor:string;complete:number}>();
 if(state?.complete)return {processed:0,complete:true,cursor:String(state.cursor||"")};
 const after=String(state?.cursor||""),batchSize=Math.max(1,Math.min(500,Math.trunc(limit)||250));
 const rows=await env.CONTENT_DB.prepare("SELECT id,status,updated_at,payload_json FROM universal_questions WHERE id>? ORDER BY id LIMIT ?").bind(after,batchSize).all<{id:string;status:string;updated_at:string;payload_json:string}>();
 const source=rows.results||[],statements=source.map(row=>{
  let payload:any={};try{payload=JSON.parse(row.payload_json)}catch{}
  return env.CONTENT_DB.prepare("INSERT INTO universal_github_sync(id,source_refs_json,question_status,version,source_updated_at,status,attempts,last_error,next_attempt_at,synced_sha,updated_at) VALUES(?,?,?,1,?,'pending',0,NULL,?,NULL,?) ON CONFLICT(id) DO NOTHING").bind(row.id,JSON.stringify(extractUniversalSourceRefs(payload)),row.status,row.updated_at,now,now);
 });
 const complete=source.length<batchSize,nextCursor=source.length?source[source.length-1].id:after;
 for(let i=0;i<statements.length;i+=50)await env.CONTENT_DB.batch(statements.slice(i,i+50));
 await env.CONTENT_DB.prepare("UPDATE universal_github_sync_state SET cursor=?,complete=?,updated_at=? WHERE id=1").bind(nextCursor,complete?1:0,now).run();
 return {processed:source.length,complete,cursor:nextCursor};
}
async function recordUniversalGitHubReplica(env:Env,item:any,status:string,error=""){
 if(!env.UNIVERSAL_STATUS)return;
 try{await universalStatusCall(env,"/replica","POST",{store:"github",id:item.id,version:Number(item.version),status,error})}
 catch(cause){console.error("Universal GitHub replica status update deferred",item.id,cause)}
}
type UniversalQuestionStatusSnapshot={schemaVersion:number;updatedAt:string;questionStatuses:Array<{id:string;status:"draft"|"review"|"published"|"deleted";version:number;updatedAt:string;updatedBy?:string;publishedExam?:{name:string;year:string;stage:string;set:string;categoryId:string;date:string}} >};
let universalQuestionStatusCache:{expiresAt:number;snapshot:UniversalQuestionStatusSnapshot}|null=null;
async function readUniversalQuestionStatusSnapshot():Promise<UniversalQuestionStatusSnapshot>{
 const now=Date.now();
 if(universalQuestionStatusCache&&universalQuestionStatusCache.expiresAt>now)return universalQuestionStatusCache.snapshot;
 const response=await fetch("https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/bcs_db/dataset/universal_question_statuses.json?v="+Date.now(),{headers:{"cache-control":"no-cache"},cache:"no-store"});
 if(response.status===404)return {schemaVersion:1,updatedAt:"",questionStatuses:[]};
 if(!response.ok)throw new Error("GITHUB_QUESTION_STATUS_SNAPSHOT_READ_FAILED:"+response.status);
 const snapshot=await response.json() as UniversalQuestionStatusSnapshot;
 if(!snapshot||snapshot.schemaVersion!==1||!Array.isArray(snapshot.questionStatuses))throw new Error("GITHUB_QUESTION_STATUS_SNAPSHOT_INVALID");
 universalQuestionStatusCache={expiresAt:Date.now()+5000,snapshot};
 return snapshot;
}
async function readUniversalQuestionStatusSnapshotFromGitHub(env:Env):Promise<UniversalQuestionStatusSnapshot>{
 if(!env.GITHUB_TOKEN)throw new Error("GITHUB_TOKEN_MISSING");
 const repo="MainulRu/ChakriQ",path="data/bcs_db/dataset/universal_question_statuses.json";
 const headers={authorization:"Bearer "+env.GITHUB_TOKEN,accept:"application/vnd.github+json","x-github-api-version":"2022-11-28","user-agent":"ChakriQ-Verified-Status-Read"};
 const response=await fetch("https://api.github.com/repos/"+repo+"/contents/"+path+"?ref=main",{headers});
 if(response.status===404)return {schemaVersion:1,updatedAt:"",questionStatuses:[]};
 if(!response.ok)throw new Error("GITHUB_STATUS_VERIFY_READ_FAILED:"+response.status);
 const file=await response.json() as any;
 let encoded=String(file.content||"");
 if(!encoded.trim()){
  const blobResponse=await fetch("https://api.github.com/repos/"+repo+"/git/blobs/"+String(file.sha||""),{headers});
  if(!blobResponse.ok)throw new Error("GITHUB_STATUS_VERIFY_BLOB_FAILED:"+blobResponse.status);
  const blob=await blobResponse.json() as any;
  if(blob.encoding!=="base64"||typeof blob.content!=="string")throw new Error("GITHUB_STATUS_VERIFY_BLOB_INVALID");
  encoded=blob.content;
 }
 const bytes=Uint8Array.from(atob(encoded.replace(/\s/g,"")),c=>c.charCodeAt(0));
 const snapshot=JSON.parse(new TextDecoder().decode(bytes)) as UniversalQuestionStatusSnapshot;
 if(!snapshot||snapshot.schemaVersion!==1||!Array.isArray(snapshot.questionStatuses))throw new Error("GITHUB_STATUS_VERIFY_SNAPSHOT_INVALID");
 return snapshot;
}

type UniversalQuestionDeletionSnapshot={schemaVersion:number;updatedAt:string;questionDeletions:Array<{id:string;deleted:true;priorStatus:"draft"|"review"|"published";version:number;deletedAt:string;deletedBy:string;publishedExam?:any}>};
let universalQuestionDeletionCache:{expiresAt:number;snapshot:UniversalQuestionDeletionSnapshot}|null=null;
async function readUniversalQuestionDeletionSnapshot():Promise<UniversalQuestionDeletionSnapshot>{
 const now=Date.now();if(universalQuestionDeletionCache&&universalQuestionDeletionCache.expiresAt>now)return universalQuestionDeletionCache.snapshot;
 const response=await fetch("https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/bcs_db/dataset/universal_question_deletions.json?v="+Date.now(),{headers:{"cache-control":"no-cache"},cache:"no-store"});
 if(response.status===404)return {schemaVersion:1,updatedAt:"",questionDeletions:[]};
 if(!response.ok)throw new Error("GITHUB_QUESTION_DELETION_SNAPSHOT_READ_FAILED:"+response.status);
 const snapshot=await response.json() as UniversalQuestionDeletionSnapshot;
 if(!snapshot||snapshot.schemaVersion!==1||!Array.isArray(snapshot.questionDeletions))throw new Error("GITHUB_QUESTION_DELETION_SNAPSHOT_INVALID");
 universalQuestionDeletionCache={expiresAt:Date.now()+5000,snapshot};return snapshot;
}
async function readUniversalQuestionDeletionSnapshotFromGitHub(env:Env):Promise<UniversalQuestionDeletionSnapshot>{
 if(!env.GITHUB_TOKEN)throw new Error("GITHUB_TOKEN_MISSING");
 const repo="MainulRu/ChakriQ",path="data/bcs_db/dataset/universal_question_deletions.json",headers={authorization:"Bearer "+env.GITHUB_TOKEN,accept:"application/vnd.github+json","x-github-api-version":"2022-11-28","user-agent":"ChakriQ-Deletion-Read"};
 const response=await fetch("https://api.github.com/repos/"+repo+"/contents/"+path+"?ref=main",{headers});
 if(!response.ok)throw new Error("GITHUB_DELETION_READ_FAILED:"+response.status);
 const file=await response.json() as any;let encoded=String(file.content||"");
 if(!encoded.trim()){const blob=await fetch("https://api.github.com/repos/"+repo+"/git/blobs/"+String(file.sha||""),{headers});if(!blob.ok)throw new Error("GITHUB_DELETION_BLOB_READ_FAILED:"+blob.status);const value=await blob.json() as any;if(value.encoding!=="base64"||typeof value.content!=="string")throw new Error("GITHUB_DELETION_BLOB_INVALID");encoded=value.content}
 const bytes=Uint8Array.from(atob(encoded.replace(/\s/g,"")),c=>c.charCodeAt(0)),snapshot=JSON.parse(new TextDecoder().decode(bytes)) as UniversalQuestionDeletionSnapshot;
 if(!snapshot||snapshot.schemaVersion!==1||!Array.isArray(snapshot.questionDeletions))throw new Error("GITHUB_DELETION_SNAPSHOT_INVALID");return snapshot;
}
async function writeUniversalQuestionDeletions(env:Env,entries:Array<{id:string;priorStatus:"draft"|"review"|"published";deletedBy:string;publishedExam?:any}>){
 if(!env.GITHUB_TOKEN)throw new Error("GITHUB_TOKEN_MISSING");
 const repo="MainulRu/ChakriQ",path="data/bcs_db/dataset/universal_question_deletions.json",api="https://api.github.com",headers={authorization:"Bearer "+env.GITHUB_TOKEN,accept:"application/vnd.github+json","content-type":"application/json","x-github-api-version":"2022-11-28","user-agent":"ChakriQ-Question-Deletion"};
 for(let attempt=0;attempt<3;attempt++){
  const get=await fetch(api+"/repos/"+repo+"/contents/"+path+"?ref=main",{headers});if(!get.ok)throw new Error("GITHUB_DELETION_READ_FAILED:"+get.status);
  const file=await get.json() as any;let encoded=String(file.content||"");
  if(!encoded.trim()){const blob=await fetch(api+"/repos/"+repo+"/git/blobs/"+file.sha,{headers});if(!blob.ok)throw new Error("GITHUB_DELETION_BLOB_READ_FAILED:"+blob.status);const value=await blob.json() as any;if(value.encoding!=="base64"||typeof value.content!=="string")throw new Error("GITHUB_DELETION_BLOB_INVALID");encoded=value.content}
  const bytes=Uint8Array.from(atob(encoded.replace(/\s/g,"")),c=>c.charCodeAt(0)),snapshot=JSON.parse(new TextDecoder().decode(bytes)) as UniversalQuestionDeletionSnapshot;
  if(!snapshot||snapshot.schemaVersion!==1||!Array.isArray(snapshot.questionDeletions))throw new Error("GITHUB_DELETION_SNAPSHOT_INVALID");
  const byId=new Map(snapshot.questionDeletions.map(item=>[String(item.id),item])),now=new Date().toISOString(),saved:any[]=[];
  for(const entry of entries){const prior=byId.get(entry.id);if(prior?.deleted===true){saved.push(prior);continue}const record={id:entry.id,deleted:true as const,priorStatus:entry.priorStatus,version:Number(prior?.version||0)+1,deletedAt:now,deletedBy:entry.deletedBy,...(entry.publishedExam?{publishedExam:entry.publishedExam}:{})};byId.set(entry.id,record);saved.push(record)}
  snapshot.questionDeletions=[...byId.values()].sort((a,b)=>String(a.id).localeCompare(String(b.id)));snapshot.updatedAt=now;
  const content=JSON.stringify(snapshot)+"\n",contentBytes=new TextEncoder().encode(content);let binary="";for(const byte of contentBytes)binary+=String.fromCharCode(byte);
  const put=await fetch(api+"/repos/"+repo+"/contents/"+path,{method:"PUT",headers,body:JSON.stringify({message:"Record Universal MCQ deletions separately from lifecycle status",content:btoa(binary),sha:file.sha,branch:"main"})});
  if(!put.ok){const detail=(await put.text()).slice(0,300);if((put.status===409||put.status===422)&&attempt<2)continue;throw new Error("GITHUB_DELETION_WRITE_FAILED:"+put.status+":"+detail)}
  universalQuestionDeletionCache=null;universalAdminSnapshotCache=null;universalAdminShardCache.clear();cachedBcsUniversalIndex=null;
  const verified=await readUniversalQuestionDeletionSnapshotFromGitHub(env),verifiedById=new Map(verified.questionDeletions.map(item=>[String(item.id),item]));
  const missing=entries.filter(item=>verifiedById.get(item.id)?.deleted!==true);if(missing.length)throw new Error("GITHUB_DELETION_VERIFY_FAILED:"+missing.length);
  return saved;
 }
 throw new Error("GITHUB_DELETION_WRITE_CONFLICT");
}


async function writeDraftStatusBatch(env:Env,entries:Array<{id:string,baseVersion?:number}>,actor:string){
 if(!env.GITHUB_TOKEN)throw new Error("GITHUB_TOKEN_MISSING");
 if(!entries.length||entries.some(x=>!/^q_[a-f0-9]{64}$/.test(x.id)))throw new Error("DRAFT_STATUS_INVALID_IDS");
 const api="https://api.github.com/repos/MainulRu/ChakriQ",path="data/bcs_db/dataset/universal_question_statuses.json";
 const headers={authorization:"Bearer "+env.GITHUB_TOKEN,accept:"application/vnd.github+json","content-type":"application/json","x-github-api-version":"2022-11-28","user-agent":"ChakriQ-Unpublish-MCQ"};
 for(let attempt=0;attempt<3;attempt++){
  const get=await fetch(api+"/contents/"+path+"?ref=main",{headers,cache:"no-store"});
  if(!get.ok)throw new Error("DRAFT_STATUS_READ:"+get.status);
  const file=await get.json() as any;let encoded=String(file.content||"");
  if(!encoded.trim()){
   const blob=await fetch(api+"/git/blobs/"+file.sha,{headers});
   if(!blob.ok)throw new Error("DRAFT_STATUS_BLOB:"+blob.status);
   const value=await blob.json() as any;
   if(value.encoding!=="base64"||typeof value.content!=="string")throw new Error("DRAFT_STATUS_BLOB_INVALID");
   encoded=value.content;
  }
  const snapshot=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded.replace(/\s/g,"")),c=>c.charCodeAt(0)))) as UniversalQuestionStatusSnapshot;
  if(snapshot.schemaVersion!==1||!Array.isArray(snapshot.questionStatuses))throw new Error("DRAFT_STATUS_SCHEMA");
  const map=new Map(snapshot.questionStatuses.map(x=>[String(x.id),x]));
  const now=new Date().toISOString();
  for(const entry of entries){
   const prior=map.get(entry.id);
   map.set(entry.id,{id:entry.id,status:"draft",version:Math.max(Number(prior?.version||0),Number(entry.baseVersion||0))+1,updatedAt:now,updatedBy:actor,...(prior?.publishedExam?{publishedExam:prior.publishedExam}:{})});
  }
  snapshot.questionStatuses=[...map.values()].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  snapshot.updatedAt=now;
  const bytes=new TextEncoder().encode(JSON.stringify(snapshot)+"\n");let binary="";
  for(const byte of bytes)binary+=String.fromCharCode(byte);
  const put=await fetch(api+"/contents/"+path,{method:"PUT",headers,body:JSON.stringify({message:"Return deleted Published Universal MCQs to Draft",content:btoa(binary),sha:file.sha,branch:"main"})});
  if([409,422].includes(put.status)&&attempt<2)continue;
  if(!put.ok)throw new Error("DRAFT_STATUS_WRITE:"+put.status+":"+((await put.text()).slice(0,250)));
  const verified=await readUniversalQuestionStatusSnapshotFromGitHub(env),byId=new Map(verified.questionStatuses.map(x=>[String(x.id),x]));
  for(const entry of entries)if(byId.get(entry.id)?.status!=="draft")throw new Error("DRAFT_STATUS_VERIFY:"+entry.id);
  universalQuestionStatusCache=null;universalAdminSnapshotCache=null;universalAdminShardCache.clear();cachedBcsUniversalIndex=null;
  return entries.map(entry=>byId.get(entry.id));
 }
 throw new Error("DRAFT_STATUS_CONFLICT");
}

async function writeUniversalQuestionStatus(env:Env,id:string,status:"draft"|"review"|"published",updatedBy:string,baseVersion=0,publishedExam?:any){
 if(!env.GITHUB_TOKEN)throw new Error("GITHUB_TOKEN_MISSING");
 const repo="MainulRu/ChakriQ",path="data/bcs_db/dataset/universal_question_statuses.json",api="https://api.github.com";
 const headers={authorization:"Bearer "+env.GITHUB_TOKEN,accept:"application/vnd.github+json","content-type":"application/json","x-github-api-version":"2022-11-28","user-agent":"ChakriQ-Direct-GitHub-Status"};
 for(let attempt=0;attempt<3;attempt++){
  const get=await fetch(api+"/repos/"+repo+"/contents/"+path+"?ref=main",{headers});
  if(!get.ok)throw new Error("GITHUB_STATUS_READ_FAILED:"+get.status);
  const file=await get.json() as any;
  if(!file.sha)throw new Error("GITHUB_STATUS_FILE_SHA_MISSING");
  let encoded=String(file.content||"");
  if(!encoded.trim()){
   const blobResponse=await fetch(api+"/repos/"+repo+"/git/blobs/"+file.sha,{headers});
   if(!blobResponse.ok)throw new Error("GITHUB_STATUS_BLOB_READ_FAILED:"+blobResponse.status);
   const blob=await blobResponse.json() as any;
   if(blob.encoding!=="base64"||typeof blob.content!=="string")throw new Error("GITHUB_STATUS_BLOB_INVALID");
   encoded=blob.content;
  }
  const bytes=Uint8Array.from(atob(encoded.replace(/\s/g,"")),c=>c.charCodeAt(0));
  const snapshot=JSON.parse(new TextDecoder().decode(bytes)) as UniversalQuestionStatusSnapshot;
  if(!snapshot||snapshot.schemaVersion!==1||!Array.isArray(snapshot.questionStatuses))throw new Error("GITHUB_STATUS_SNAPSHOT_INVALID");
  const byId=new Map(snapshot.questionStatuses.map(item=>[String(item.id),item]));
  const prior=byId.get(id);
  const priorPublished=Array.isArray(prior?.publishedExamAppearances)?prior.publishedExamAppearances:(prior?.publishedExam?[prior.publishedExam]:[]);
  const nextPublished=status==="published"?(publishedExam?[...priorPublished.filter((item:any)=>JSON.stringify(item)!==JSON.stringify(publishedExam)),publishedExam]:priorPublished):[];
  const samePublished=JSON.stringify(priorPublished)===JSON.stringify(nextPublished);
  if(prior&&prior.status===status&&samePublished){
   universalQuestionStatusCache=null;
   universalAdminSnapshotCache=null;
   universalAdminShardCache.clear();
   return prior;
  }
  const record={id,status,version:Math.max(Number(prior?.version||0),Number(baseVersion)||0)+1,updatedAt:new Date().toISOString(),updatedBy,...(nextPublished.length?{publishedExam:nextPublished[nextPublished.length-1],publishedExamAppearances:nextPublished}:{})};
  byId.set(id,record);
  snapshot.questionStatuses=[...byId.values()].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  snapshot.updatedAt=new Date().toISOString();
  const content=JSON.stringify(snapshot)+"\n",contentBytes=new TextEncoder().encode(content);
  let binary="";for(const byte of contentBytes)binary+=String.fromCharCode(byte);
  const put=await fetch(api+"/repos/"+repo+"/contents/"+path,{method:"PUT",headers,body:JSON.stringify({message:"Update Universal MCQ status directly in GitHub",content:btoa(binary),sha:file.sha,branch:"main"})});
  if(!put.ok){
   const detail=(await put.text()).slice(0,300);
   if((put.status===409||put.status===422)&&attempt<2)continue;
   throw new Error("GITHUB_STATUS_WRITE_FAILED:"+put.status+":"+detail);
  }
  universalQuestionStatusCache=null;
  universalAdminSnapshotCache=null;
  universalAdminShardCache.clear();
  return record;
 }
 throw new Error("GITHUB_STATUS_WRITE_CONFLICT");
}

/** Publish validation uses the existing manifest as a range index; never downloads the Master. */
async function writePublishedStatusBatch(env:Env,entries:Array<{id:string,publishedExam?:any}>,actor:string){
 if(!env.GITHUB_TOKEN)throw new Error("GITHUB_TOKEN_MISSING");
 const api="https://api.github.com/repos/MainulRu/ChakriQ",path="data/bcs_db/dataset/universal_question_statuses.json";
 const headers={authorization:"Bearer "+env.GITHUB_TOKEN,accept:"application/vnd.github+json","content-type":"application/json","x-github-api-version":"2022-11-28","user-agent":"ChakriQ-Bulk-Publish"};
 for(let attempt=0;attempt<3;attempt++){
  const get=await fetch(api+"/contents/"+path+"?ref=main",{headers,cache:"no-store"});
  if(!get.ok)throw new Error("STATUS_READ:"+get.status);
  const file=await get.json() as any;
  let encoded=String(file.content||"");
  if(!encoded.trim()){
   const blob=await fetch(api+"/git/blobs/"+file.sha,{headers});
   if(!blob.ok)throw new Error("STATUS_BLOB:"+blob.status);
   encoded=String((await blob.json() as any).content||"");
  }
  const snapshot=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded.replace(/\s/g,"")),c=>c.charCodeAt(0)))) as UniversalQuestionStatusSnapshot;
  if(snapshot.schemaVersion!==1||!Array.isArray(snapshot.questionStatuses))throw new Error("STATUS_SCHEMA");
  const map=new Map(snapshot.questionStatuses.map(x=>[String(x.id),x]));
  const now=new Date().toISOString();let changed=false;
  for(const e of entries){
   const prior=map.get(e.id);
   const priorPublished=Array.isArray(prior?.publishedExamAppearances)?prior.publishedExamAppearances:(prior?.publishedExam?[prior.publishedExam]:[]);
   const nextPublished=e.publishedExam?[...priorPublished.filter((item:any)=>JSON.stringify(item)!==JSON.stringify(e.publishedExam)),e.publishedExam]:priorPublished;
   const alreadyPublished=prior?.status==="published"&&!prior.deleted;
   if(alreadyPublished&&JSON.stringify(priorPublished)===JSON.stringify(nextPublished))continue;
   map.set(e.id,{id:e.id,status:"published",version:Number(prior?.version||0)+1,updatedAt:now,updatedBy:actor,...(nextPublished.length?{publishedExam:nextPublished[nextPublished.length-1],publishedExamAppearances:nextPublished}:{})});changed=true;
  }
  if(changed){
   snapshot.questionStatuses=[...map.values()].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
   snapshot.updatedAt=now;
   const bytes=new TextEncoder().encode(JSON.stringify(snapshot)+"\n");let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);
   const put=await fetch(api+"/contents/"+path,{method:"PUT",headers,body:JSON.stringify({message:"Batch publish verified Universal MCQ statuses",content:btoa(binary),sha:file.sha,branch:"main"})});
   if([409,422].includes(put.status)&&attempt<2)continue;
   if(!put.ok)throw new Error("STATUS_WRITE:"+put.status);
  }
  const verified=await readUniversalQuestionStatusSnapshotFromGitHub(env);
  const vm=new Map(verified.questionStatuses.map(x=>[String(x.id),x]));
  for(const e of entries){const x=vm.get(e.id);if(!x||x.status!=="published"||x.deleted)throw new Error("STATUS_VERIFY:"+e.id);}
  universalQuestionStatusCache=null;universalAdminSnapshotCache=null;universalAdminShardCache.clear();
  return entries.map(e=>vm.get(e.id));
 }
 throw new Error("STATUS_CONFLICT");
}
async function validatePublishShardRecords(env:Env,ids:string[]){
 const manifest=await readUniversalAdminShardFile("manifest.json") as UniversalAdminDraftShardManifest|null;
 if(!manifest||manifest.schemaVersion!==1||!Array.isArray(manifest.shards))throw new Error("MANIFEST_UNAVAILABLE");
 const groups=new Map<string,string[]>(),missing:string[]=[];
 for(const id of ids){
  const entry=manifest.shards.find(x=>id>=String(x.firstId)&&id<=String(x.lastId));
  if(!entry){missing.push(id);continue;}
  if(!/^drafts-\d{4}\.json$/.test(entry.file))throw new Error("MANIFEST_ENTRY_INVALID");
  groups.set(entry.file,[...(groups.get(entry.file)||[]),id]);
 }
 const records=new Map<string,any>();
 // Bounded parallelism avoids GitHub burst limits and preserves fail-closed validation.
 const files=[...groups.keys()];
 for(let i=0;i<files.length;i+=4){
  const loaded=await Promise.all(files.slice(i,i+4).map(async file=>({file,data:await readUniversalAdminShardFile(file,String(manifest.snapshotUpdatedAt||""))})));
  for(const {file,data} of loaded){
   if(!data||data.schemaVersion!==1||!Array.isArray(data.records)||String(data.snapshotUpdatedAt||"")!==String(manifest.snapshotUpdatedAt||""))throw new Error("SHARD_INVALID:"+file);
   const wanted=new Set(groups.get(file));
   for(const record of data.records)if(wanted.has(String(record.id)))records.set(String(record.id),record);
  }
 }
 return {records,missing,shardCount:groups.size};
}

async function restoreUniversalQuestionDeletion(env:Env,id:string,updatedBy:string){
 // Restore is explicit: first move the lifecycle status out of "deleted",
 // then remove the independent deletion-registry entry.
 await writeUniversalQuestionStatus(env,id,"draft",updatedBy);
 if(!env.GITHUB_TOKEN)throw new Error("GITHUB_TOKEN_MISSING");
 const repo="MainulRu/ChakriQ",path="data/bcs_db/dataset/universal_question_deletions.json",api="https://api.github.com";
 const headers={authorization:"Bearer "+env.GITHUB_TOKEN,accept:"application/vnd.github+json","content-type":"application/json","x-github-api-version":"2022-11-28","user-agent":"ChakriQ-Question-Restore"};
 for(let attempt=0;attempt<3;attempt++){
  const get=await fetch(api+"/repos/"+repo+"/contents/"+path+"?ref=main",{headers});
  if(get.status===404)break;
  if(!get.ok)throw new Error("GITHUB_RESTORE_DELETION_READ_FAILED:"+get.status);
  const file=await get.json() as any;let encoded=String(file.content||"");
  if(!encoded.trim()){
   const blob=await fetch(api+"/repos/"+repo+"/git/blobs/"+file.sha,{headers});
   if(!blob.ok)throw new Error("GITHUB_RESTORE_DELETION_BLOB_READ_FAILED:"+blob.status);
   const value=await blob.json() as any;
   if(value.encoding!=="base64"||typeof value.content!=="string")throw new Error("GITHUB_RESTORE_DELETION_BLOB_INVALID");
   encoded=value.content;
  }
  const bytes=Uint8Array.from(atob(encoded.replace(/\s/g,"")),c=>c.charCodeAt(0));
  const snapshot=JSON.parse(new TextDecoder().decode(bytes)) as UniversalQuestionDeletionSnapshot;
  if(!snapshot||snapshot.schemaVersion!==1||!Array.isArray(snapshot.questionDeletions))throw new Error("GITHUB_RESTORE_DELETION_SNAPSHOT_INVALID");
  const priorCount=snapshot.questionDeletions.length;
  snapshot.questionDeletions=snapshot.questionDeletions.filter(item=>String(item.id)!==id);
  if(snapshot.questionDeletions.length===priorCount)break;
  snapshot.updatedAt=new Date().toISOString();
  const data=new TextEncoder().encode(JSON.stringify(snapshot)+"\n");let binary="";
  for(const byte of data)binary+=String.fromCharCode(byte);
  const put=await fetch(api+"/repos/"+repo+"/contents/"+path,{method:"PUT",headers,body:JSON.stringify({message:"Restore Universal MCQ after review approval",content:btoa(binary),sha:file.sha,branch:"main"})});
  if(!put.ok){if((put.status===409||put.status===422)&&attempt<2)continue;throw new Error("GITHUB_RESTORE_DELETION_WRITE_FAILED:"+put.status+":"+(await put.text()).slice(0,300))}
  universalQuestionDeletionCache=null;
  const verified=await readUniversalQuestionDeletionSnapshotFromGitHub(env);
  if(verified.questionDeletions.some(item=>String(item.id)===id&&item.deleted===true))throw new Error("GITHUB_RESTORE_DELETION_VERIFY_FAILED");
  break;
 }
 universalQuestionDeletionCache=null;universalQuestionStatusCache=null;universalAdminSnapshotCache=null;universalAdminShardCache.clear();cachedBcsUniversalIndex=null;
 const [statuses,deletions]=await Promise.all([readUniversalQuestionStatusSnapshotFromGitHub(env),readUniversalQuestionDeletionSnapshotFromGitHub(env)]);
 const status=statuses.questionStatuses.find(item=>String(item.id)===id);
 if(!status||status.status!=="draft"||deletions.questionDeletions.some(item=>String(item.id)===id&&item.deleted===true))throw new Error("GITHUB_RESTORE_READBACK_FAILED");
 return {id,status:"draft",restored:true};
}
async function writeUniversalDeletedStatuses(env:Env,entries:Array<{id:string;priorStatus:"draft"|"review"|"published";deletedBy:string;publishedExam?:any}>){
 if(!env.GITHUB_TOKEN)throw new Error("GITHUB_TOKEN_MISSING");
 const repo="MainulRu/ChakriQ",path="data/bcs_db/dataset/universal_question_statuses.json",api="https://api.github.com";
 const headers={authorization:"Bearer "+env.GITHUB_TOKEN,accept:"application/vnd.github+json","content-type":"application/json","x-github-api-version":"2022-11-28","user-agent":"ChakriQ-Verified-Deletion-Status"};
 for(let attempt=0;attempt<3;attempt++){
  const get=await fetch(api+"/repos/"+repo+"/contents/"+path+"?ref=main",{headers});if(!get.ok)throw new Error("GITHUB_STATUS_READ_FAILED:"+get.status);
  const file=await get.json() as any;let encoded=String(file.content||"");
  if(!encoded.trim()){const blob=await fetch(api+"/repos/"+repo+"/git/blobs/"+file.sha,{headers});if(!blob.ok)throw new Error("GITHUB_STATUS_BLOB_READ_FAILED:"+blob.status);const value=await blob.json() as any;if(value.encoding!=="base64"||typeof value.content!=="string")throw new Error("GITHUB_STATUS_BLOB_INVALID");encoded=value.content}
  const snapshot=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded.replace(/\s/g,"")),c=>c.charCodeAt(0)))) as UniversalQuestionStatusSnapshot;
  if(!snapshot||snapshot.schemaVersion!==1||!Array.isArray(snapshot.questionStatuses))throw new Error("GITHUB_STATUS_SNAPSHOT_INVALID");
  const byId=new Map(snapshot.questionStatuses.map(item=>[String(item.id),item])),now=new Date().toISOString();
  for(const entry of entries){
   const prior=byId.get(entry.id);
   if(prior?.status==="deleted")continue;
   if(prior&&prior.status!==entry.priorStatus)throw new Error("GITHUB_DELETE_STATUS_CONFLICT:"+entry.id);
   byId.set(entry.id,{id:entry.id,status:"deleted",version:Number(prior?.version||0)+1,updatedAt:now,updatedBy:entry.deletedBy,...(prior?.publishedExam?{publishedExam:prior.publishedExam}:entry.publishedExam?{publishedExam:entry.publishedExam}:{})});
  }
  snapshot.questionStatuses=[...byId.values()].sort((a,b)=>String(a.id).localeCompare(String(b.id)));snapshot.updatedAt=now;
  const bytes=new TextEncoder().encode(JSON.stringify(snapshot)+"\n");let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);
  const put=await fetch(api+"/repos/"+repo+"/contents/"+path,{method:"PUT",headers,body:JSON.stringify({message:"Record verified Universal MCQ lifecycle deletions",content:btoa(binary),sha:file.sha,branch:"main"})});
  if(!put.ok){if((put.status===409||put.status===422)&&attempt<2)continue;throw new Error("GITHUB_DELETE_STATUS_WRITE_FAILED:"+put.status)}
  universalQuestionStatusCache=null;universalAdminSnapshotCache=null;universalAdminShardCache.clear();cachedBcsUniversalIndex=null;
  const [statuses,deletions]=await Promise.all([readUniversalQuestionStatusSnapshotFromGitHub(env),readUniversalQuestionDeletionSnapshotFromGitHub(env)]);
  const statusIds=new Set(statuses.questionStatuses.filter(x=>x.status==="deleted").map(x=>String(x.id))),deletionIds=new Set(deletions.questionDeletions.filter(x=>x.deleted===true).map(x=>String(x.id)));
  if(entries.some(x=>!statusIds.has(x.id)||!deletionIds.has(x.id)))throw new Error("GITHUB_DELETE_DUAL_VERIFY_FAILED");
  return;
 }
 throw new Error("GITHUB_DELETE_STATUS_WRITE_CONFLICT");
}
async function recordUniversalQuestionDeletes(env:Env,entries:Array<{id:string;priorStatus:"draft"|"review"|"published";deletedBy:string;publishedExam?:any}>){
 await writeUniversalQuestionDeletions(env,entries);
 await writeUniversalDeletedStatuses(env,entries);
}
function overlayUniversalQuestionStatuses(dataset:any,statuses:UniversalQuestionStatusSnapshot){
 const byId=new Map((statuses.questionStatuses||[]).map(item=>[String(item.id),item]));
 let applied=0;
 for(const record of dataset.questions||[]){
  const status=byId.get(String(record?.id||""));
  if(!status)continue;
  // The compact snapshot is authoritative for lifecycle status only. Its
  // timestamps can predate a later master-content refresh, so never reject a
  // Publish/Draft transition based on the master content's updatedAt value.
  record.status=status.status;
  record.version=Math.max(Number(record.version||0),Number(status.version||0));
  if(String(status.updatedAt||"")>String(record.updatedAt||""))record.updatedAt=status.updatedAt;
  if(status.updatedBy)record.updatedBy=status.updatedBy;
  record.deleted=false;
  applied++;
 }
 return applied;
}
async function syncUniversalGitHubStatus(env:Env,limit=25){
 if(!env.GITHUB_TOKEN)return {processed:0,synced:0,retry:0,conflict:0,failed:0,skipped:true};
 await ensureUniversalReviewSchema(env.CONTENT_DB);
 const batchSize=Math.max(1,Math.min(250,Math.trunc(limit)||25)),now=new Date().toISOString();
 const rows=await env.CONTENT_DB.prepare("SELECT id,source_refs_json,question_status,version,source_updated_at,attempts FROM universal_github_sync WHERE status IN ('pending','retry') AND attempts<8 AND next_attempt_at<=? ORDER BY CASE question_status WHEN 'published' THEN 0 WHEN 'deleted' THEN 1 WHEN 'review' THEN 2 ELSE 3 END,updated_at,id LIMIT ?").bind(now,batchSize).all<{id:string;source_refs_json:string;question_status:"draft"|"review"|"published"|"deleted";version:number;source_updated_at:string;attempts:number}>();
 const items=rows.results||[];
 if(!items.length)return {processed:0,synced:0,retry:0,conflict:0,failed:0};
 const repo="MainulRu/ChakriQ",path="data/bcs_db/dataset/universal_question_statuses.json",api="https://api.github.com";
 const headers={authorization:"Bearer "+env.GITHUB_TOKEN,accept:"application/vnd.github+json","content-type":"application/json","x-github-api-version":"2022-11-28","user-agent":"ChakriQ-Status-Snapshot-Sync"};
 const defer=async(message:string,permanent=false)=>{
  let retry=0,failed=0;
  for(const item of items){
   const attempts=Number(item.attempts||0)+1,status=permanent||attempts>=8?"failed":"retry";
   const delay=universalRetryDelayMs(attempts),updatedAt=new Date().toISOString();
   await env.CONTENT_DB.prepare("UPDATE universal_github_sync SET status=?,attempts=?,last_error=?,next_attempt_at=?,updated_at=? WHERE id=? AND version=?").bind(status,attempts,message.slice(0,500),new Date(Date.now()+delay).toISOString(),updatedAt,item.id,item.version).run();
   await recordUniversalGitHubReplica(env,item,status,message.slice(0,300));
   if(status==="failed")failed++;else retry++;
  }
  return {retry,failed};
 };
 let synced=0,retry=0,failed=0,lastError="";
 for(let attempt=0;attempt<3;attempt++){
  try{
   const fileResponse=await fetch(api+"/repos/"+repo+"/contents/"+path+"?ref=main",{headers});
   if(!fileResponse.ok)throw Object.assign(new Error("GitHub status snapshot read HTTP "+fileResponse.status+": "+(await fileResponse.text()).slice(0,300)),{status:fileResponse.status});
   const file=await fileResponse.json() as any;
   if(!file.sha)throw Error("GitHub status snapshot response did not include a file SHA");
   let encoded=String(file.content||"");
   if(!encoded.trim()){
    const blobResponse=await fetch(api+"/repos/"+repo+"/git/blobs/"+file.sha,{headers});
    if(!blobResponse.ok)throw Object.assign(new Error("GitHub status snapshot blob read HTTP "+blobResponse.status),{status:blobResponse.status});
    const blob=await blobResponse.json() as any;
    if(blob.encoding!=="base64"||typeof blob.content!=="string")throw Error("GitHub status snapshot blob is not base64");
    encoded=blob.content;
   }
   const bytes=Uint8Array.from(atob(encoded.replace(/\s/g,"")),c=>c.charCodeAt(0));
   const original=new TextDecoder().decode(bytes),snapshot=JSON.parse(original) as UniversalQuestionStatusSnapshot;
   if(!snapshot||snapshot.schemaVersion!==1||!Array.isArray(snapshot.questionStatuses))throw Error("GitHub status snapshot schema is invalid");
   const byId=new Map(snapshot.questionStatuses.map(item=>[String(item.id),item]));
   const syncedItems:any[]=[];
   for(const item of items){
    const id=String(item.id||"");
    if(!/^q_[a-f0-9]{64}$/.test(id))continue;
    const incoming={id,status:item.question_status,version:Number(item.version)||1,updatedAt:String(item.source_updated_at||now)};
    const prior=byId.get(id);
    if(!prior||Number(prior.version||0)<incoming.version||(Number(prior.version||0)===incoming.version&&String(prior.updatedAt||"")<=incoming.updatedAt)){
     byId.set(id,incoming);
    }
    syncedItems.push(item);
   }
   snapshot.questionStatuses=[...byId.values()].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
   snapshot.updatedAt=new Date().toISOString();
   const serialized=JSON.stringify(snapshot)+"\n",encodedBytes=new TextEncoder().encode(serialized);
   let binary="";for(const byte of encodedBytes)binary+=String.fromCharCode(byte);
   const put=await fetch(api+"/repos/"+repo+"/contents/"+path,{method:"PUT",headers,body:JSON.stringify({message:"Sync Universal question status snapshot",content:btoa(binary),sha:file.sha,branch:"main"})});
   if(!put.ok){
    const status=put.status,detail=(await put.text()).slice(0,400);
    if((status===409||status===422)&&attempt<2)continue;
    throw Object.assign(new Error("GitHub status snapshot write HTTP "+status+": "+detail),{status});
   }
   const result=await put.json() as any,savedSha=String(result.content?.sha||""),syncedAt=new Date().toISOString();
   for(const item of syncedItems){
    await env.CONTENT_DB.prepare("UPDATE universal_github_sync SET status='synced',attempts=attempts+1,last_error=NULL,synced_sha=?,updated_at=? WHERE id=? AND version=?").bind(savedSha,syncedAt,item.id,item.version).run();
    await recordUniversalGitHubReplica(env,item,"synced");
    synced++;
   }
   break;
  }catch(error){
   lastError=error instanceof Error?error.message:String(error);
   const status=Number((error as any)?.status||0),result=await defer(lastError,status===401||status===403);
   retry+=result.retry;failed+=result.failed;
   break;
  }
 }
 universalQuestionStatusCache=null;
 return {processed:items.length,synced,retry,conflict:0,failed,lastError:safeSyncError(lastError),snapshot:"universal_question_statuses.json"};
}
function universalStatusPayloadIsStale(record:any,payload:any,updatedAt:string,status?:string){
 return !!record&&(String(record.updatedAt||"")!==String(updatedAt||"")||String(record.status||"")!==String(status||record.status||"")||JSON.stringify(record.payload??null)!==JSON.stringify(payload??null));
}
async function ensureUniversalStatusRecord(env:Env,id:string,payload:unknown,status:"draft"|"review"|"published",updatedAt:string,updatedBy:string){
 if(!env.UNIVERSAL_STATUS)return null;
 let current=await universalStatusCall(env,"/record?id="+encodeURIComponent(id));
 if(!current.record){
  await universalStatusCall(env,"/import","POST",{items:[{id,payload,status,updatedAt,updatedBy,version:1}]});
  current=await universalStatusCall(env,"/record?id="+encodeURIComponent(id));
 }
 return current;
}
async function syncUniversalStatusOutbox(env:Env,limit=25){
 if(!env.UNIVERSAL_STATUS)return {processed:0,failed:0,skipped:true};
 await ensureUniversalReviewSchema(env.CONTENT_DB);
 const page=await universalStatusCall(env,"/outbox?limit="+Math.max(1,Math.min(100,limit)));
 const items=Array.isArray(page.items)?page.items:[];
 let synced=0,failed=0;
 for(const item of items){
  const id=String(item.id||""),status=String(item.status||""),version=Number(item.version),updatedAt=String(item.updatedAt||""),deleted=item.deleted===true;
  if(!/^q_[a-f0-9]{64}$/.test(id)||(!deleted&&!["draft","review","published"].includes(status))||!Number.isFinite(version)||!updatedAt)continue;
  try{
   let githubStatus:"draft"|"review"|"published"|"deleted"=deleted?"deleted":status as "draft"|"review"|"published";let githubUpdatedAt=updatedAt,githubPayload=item.payload;
   if(deleted){
    await env.CONTENT_DB.prepare("DELETE FROM universal_questions WHERE id=? AND updated_at<=?").bind(id,updatedAt,updatedAt).run();
    const current=await env.CONTENT_DB.prepare("SELECT status,updated_at,payload_json FROM universal_questions WHERE id=?").bind(id).first<{status:string;updated_at:string;payload_json:string}>();
    if(current&&String(current.updated_at)>updatedAt){
     githubStatus=current.status as "draft"|"review"|"published";githubUpdatedAt=String(current.updated_at);
     try{githubPayload=JSON.parse(current.payload_json)}catch{githubPayload={}}
    }
   }else{
    const payload=item.payload&&typeof item.payload==="object"?item.payload:{};
    const identityHash=id.slice(2),payloadJson=JSON.stringify(payload);
    await env.CONTENT_DB.prepare("INSERT INTO universal_questions(id,identity_hash,payload_json,status,created_at,updated_at) VALUES(?,?,?,?,COALESCE((SELECT created_at FROM universal_questions WHERE id=?),?),?) ON CONFLICT(id) DO UPDATE SET identity_hash=excluded.identity_hash,payload_json=excluded.payload_json,status=excluded.status,updated_at=excluded.updated_at WHERE universal_questions.updated_at<=excluded.updated_at").bind(id,identityHash,payloadJson,status,id,updatedAt,updatedAt).run();
    const current=await env.CONTENT_DB.prepare("SELECT status,updated_at,payload_json FROM universal_questions WHERE id=?").bind(id).first<{status:string;updated_at:string;payload_json:string}>();
    if(!current)throw new Error("D1 mirror record is missing after upsert");
    if(String(current.updated_at)>updatedAt){
     githubStatus=current.status;githubUpdatedAt=String(current.updated_at);
     try{githubPayload=JSON.parse(current.payload_json)}catch{githubPayload={}}
    }else if(String(current.updated_at)===updatedAt&&(current.status!==status||current.payload_json!==payloadJson)){
     throw new Error("D1 mirror does not match the Durable Object payload");
    }
   }
   if(item.syncGitHub!==false)await enqueueUniversalGitHubStatus(env,id,githubStatus,githubUpdatedAt,githubPayload);
   await universalStatusCall(env,"/replica","POST",{store:"d1",id,version,status:githubStatus,error:""});
   await universalStatusCall(env,"/outbox/ack","POST",{id,version});
   synced++;
  }catch(error){
   failed++;
   const message=error instanceof Error?error.message:String(error);
   try{await universalStatusCall(env,"/outbox/fail","POST",{id,version,error:message})}catch{}
   console.error("Universal status D1 outbox retry deferred",id,message);
  }
 }
 return {processed:items.length,synced,failed};
}
async function backfillUniversalStatusStore(env:Env,limit=200){
 if(!env.UNIVERSAL_STATUS)return {processed:0,skipped:true};
 const meta=await universalStatusCall(env,"/meta");if(meta.backfillComplete)return {processed:0,complete:true,source:"GitHub Admin snapshot"};
 const batchSize=Math.max(1,Math.min(250,limit)),after=String(meta.backfillCursor||"");
 const snapshot=await readUniversalGitHubAdminSnapshot(env);
 if(snapshot.sourceMissing||!Array.isArray(snapshot.questions))throw new Error("GITHUB_ADMIN_QUESTION_SNAPSHOT_MISSING");
 const all=(snapshot.questions||[]).filter((item:any)=>!item.deleted&&["draft","review","published"].includes(String(item.status))&&String(item.id)>after).sort((a:any,b:any)=>String(a.id).localeCompare(String(b.id)));
 const source=all.slice(0,batchSize),complete=all.length<=batchSize&&snapshot.backfillComplete===true;
 const items=source.map((row:any)=>({id:row.id,payload:row.payload??{},status:row.status,updatedAt:row.updatedAt,updatedBy:row.updatedBy||"github-backfill",version:Number(row.version)||1}));
 const result=await universalStatusCall(env,"/import","POST",{items,complete,advanceCursor:true});
 return {processed:source.length,complete:!!result.backfillComplete,source:"GitHub Admin snapshot",cursor:source.length?source[source.length-1].id:after};
}
async function readUniversalGitHubReviewSnapshot(){
 const url="https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/bcs_db/dataset/universal_admin_review_queue.json";
 const response=await fetch(url,{headers:{"cache-control":"no-cache"}});
 if(response.status===404)return {schemaVersion:1,reviewQueue:[],sourceMissing:true};
 if(!response.ok)throw new Error("GITHUB_ADMIN_REVIEW_SNAPSHOT_READ_FAILED:"+response.status);
 const snapshot=await response.json() as any;
 if(!snapshot||!Array.isArray(snapshot.reviewQueue))throw new Error("GITHUB_ADMIN_REVIEW_SNAPSHOT_INVALID");
 return snapshot;
}
async function backfillUniversalReviewQueue(env:Env,limit=100){
 if(!env.UNIVERSAL_STATUS)return {processed:0,skipped:true};
 const meta=await universalStatusCall(env,"/meta");if(meta.reviewQueue?.backfillComplete)return {processed:0,complete:true,source:"GitHub Review snapshot"};
 const batchSize=Math.max(1,Math.min(250,limit)),after=String(meta.reviewQueue?.cursor||"");
 const snapshot=await readUniversalGitHubReviewSnapshot();
 if(snapshot.sourceMissing||!Array.isArray(snapshot.reviewQueue))throw new Error("GITHUB_ADMIN_REVIEW_SNAPSHOT_MISSING");
 const all=(snapshot.reviewQueue||[]).filter((item:any)=>String(item.id)>after).sort((a:any,b:any)=>String(a.id).localeCompare(String(b.id)));
 const source=all.slice(0,batchSize);
 const items=source.map((item:any)=>({id:item.id,batch_id:item.batchId||item.batch_id||"",question_id:item.questionId||item.question_id||null,source:item.source||{},payload:item.payload||{},reasons:Array.isArray(item.reasons)?item.reasons:[],status:item.status||"open",created_at:item.createdAt||item.created_at||"",updated_at:item.updatedAt||item.updated_at||""}));
 const complete=all.length<=batchSize,cursor=source.length?source[source.length-1].id:after;
 const result=await universalStatusCall(env,"/reviews/import","POST",{items,complete,cursor});
 return {processed:source.length,complete:!!result.backfillComplete,cursor,source:"GitHub Review snapshot"};
}
type UniversalAdminSnapshotCache={expiresAt:number;snapshot:any;draftRecords:any[]};
let universalAdminSnapshotCache:UniversalAdminSnapshotCache|null=null;
let universalAdminSnapshotPending:Promise<any>|null=null;
async function readUniversalGitHubAdminSnapshot(env:Env){
 const now=Date.now();
 if(universalAdminSnapshotCache&&universalAdminSnapshotCache.expiresAt>now)return universalAdminSnapshotCache.snapshot;
 if(universalAdminSnapshotPending)return universalAdminSnapshotPending;
 universalAdminSnapshotPending=(async()=>{
  const url="https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/bcs_db/dataset/universal_admin_questions.json";
  const response=await fetch(url,{headers:{"cache-control":"no-cache"}});
  if(response.status===404){
   const snapshot={schemaVersion:1,questions:[],reviewQueue:[],sourceMissing:true};
   universalAdminSnapshotCache={expiresAt:Date.now()+10000,snapshot,draftRecords:[]};
   return snapshot;
  }
  if(!response.ok)throw new Error("GITHUB_ADMIN_SNAPSHOT_READ_FAILED:"+response.status);
  const raw=await response.text();
  const snapshot=JSON.parse(raw.replace(/\\n\s*$/,"")) as any;
  if(!snapshot||!Array.isArray(snapshot.questions))throw new Error("GITHUB_ADMIN_SNAPSHOT_INVALID");
  // Apply the compact status-only overlay in memory; never rewrite or mirror MCQ content.
  const [statusSnapshot,deletionSnapshot]=await Promise.all([readUniversalQuestionStatusSnapshot(),readUniversalQuestionDeletionSnapshot()]);
  overlayUniversalQuestionStatuses(snapshot,statusSnapshot);
  const deletedIds=new Set((deletionSnapshot.questionDeletions||[]).filter(item=>item.deleted===true).map(item=>String(item.id)));
  for(const record of snapshot.questions||[])if(deletedIds.has(String(record.id)))record.deleted=true;
  const draftRecords=(snapshot.questions||[])
   .filter((record:any)=>!record.deleted&&["draft","review"].includes(String(record.status)))
   .map((record:any)=>({id:String(record.id),payload:record.payload,status:record.status,createdAt:record.updatedAt,updatedAt:record.updatedAt,version:record.version,source:"GitHub Master Dataset"}))
   .sort((a:any,b:any)=>a.id.localeCompare(b.id));
  universalAdminSnapshotCache={expiresAt:Date.now()+10000,snapshot,draftRecords};
  return snapshot;
 })();
 try{return await universalAdminSnapshotPending}
 finally{universalAdminSnapshotPending=null}
}
function getUniversalAdminDraftRecords(snapshot:any){
 // Publication Review contains only active Draft/Review records.
 // Deleted questions are managed separately in MCQ Management and must never
 // appear here, regardless of their previous lifecycle status.
 return (snapshot.questions||[])
  .filter((record:any)=>record.deleted!==true&&!["deleted","Deleted"].includes(String(record.status))&&["draft","review"].includes(String(record.status)))
  .map((record:any)=>({id:String(record.id),payload:record.payload,status:record.status,createdAt:record.updatedAt,updatedAt:record.updatedAt,version:record.version,source:"GitHub Master Dataset"}))
  .sort((a:any,b:any)=>a.id<b.id?-1:a.id>b.id?1:0);
}
type UniversalAdminDraftShardManifest={schemaVersion:number;snapshotUpdatedAt:string;totalDrafts:number;shards:Array<{file:string;firstId:string;lastId:string;count:number}>};
const universalAdminShardCache=new Map<string,{expiresAt:number;value:any}>();
const universalAdminShardPending=new Map<string,Promise<any>>();
async function readUniversalAdminShardFile(file:string,versionKey=""){
 const cacheKey=file+"|"+versionKey;
 const now=Date.now(),cached=universalAdminShardCache.get(cacheKey);
 if(cached&&cached.expiresAt>now)return cached.value;
 const pending=universalAdminShardPending.get(cacheKey);
 if(pending)return pending;
 const request=(async()=>{
  const url="https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/bcs_db/dataset/admin-shards/"+file;
  let value:any=null,lastError:unknown=null;
  for(let attempt=0;attempt<3;attempt++){
   try{
    const response=await fetch(url,{headers:{"cache-control":"max-age=30"}});
    if(response.status===404)return null;
    if(!response.ok){if(![429,500,502,503,504].includes(response.status)||attempt===2)throw new Error("GITHUB_ADMIN_SHARD_READ_FAILED:"+file+":"+response.status);lastError=new Error("GITHUB_ADMIN_SHARD_READ_FAILED:"+file+":"+response.status);}
    else{value=await response.json();break;}
   }catch(error){lastError=error;if(attempt===2)throw error;}
   await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));
  }
  if(!value)throw lastError||new Error("GITHUB_ADMIN_SHARD_READ_FAILED:"+file);
  universalAdminShardCache.set(cacheKey,{expiresAt:Date.now()+30000,value});
  return value;
 })();
 universalAdminShardPending.set(cacheKey,request);
 try{return await request}
 finally{universalAdminShardPending.delete(cacheKey)}
}
async function readUniversalGitHubAdminDraftPage(after:string,limit:number){
 const manifest=await readUniversalAdminShardFile("manifest.json") as UniversalAdminDraftShardManifest|null;
 if(!manifest)return null;
 if(manifest.schemaVersion!==1||!Array.isArray(manifest.shards)||!Number.isFinite(Number(manifest.totalDrafts)))throw new Error("GITHUB_ADMIN_SHARD_MANIFEST_INVALID");
 const [statuses,deletions]=await Promise.all([readUniversalQuestionStatusSnapshot(),readUniversalQuestionDeletionSnapshot()]);
 // Exclude every deleted record from Publication Review. Deletion is
 // managed in MCQ Management; this page lists only active Draft/Review items.
 const deletedIds=new Set((deletions.questionDeletions||[]).filter(item=>item.deleted===true).map(item=>String(item.id)));
 const statusById=new Map((statuses.questionStatuses||[]).map(item=>[String(item.id),String(item.status)]));
 const excludedIds=new Set([
  ...deletedIds,
  ...[...statusById.entries()].filter(([,status])=>!["draft","review"].includes(status)).map(([id])=>id)
 ]);
 const isInDraftShards=(id:string)=>manifest.shards.some(shard=>id>=String(shard.firstId||"")&&id<=String(shard.lastId||""));
 const excludedCount=[...excludedIds].filter(isInDraftShards).length;
 const total=Math.max(0,Number(manifest.totalDrafts)-excludedCount);
 let shardIndex=manifest.shards.findIndex(shard=>String(shard.lastId)>after);
 if(shardIndex<0)return {records:[],hasMore:false,total};
 const records:any[]=[];
 while(shardIndex<manifest.shards.length&&records.length<=limit){
  const entry=manifest.shards[shardIndex];
  if(!entry||!/^drafts-\d{4}\.json$/.test(String(entry.file||"")))throw new Error("GITHUB_ADMIN_SHARD_ENTRY_INVALID");
  const shard=await readUniversalAdminShardFile(String(entry.file),String(manifest.snapshotUpdatedAt||""));
  if(!shard||shard.schemaVersion!==1||!Array.isArray(shard.records))throw new Error("GITHUB_ADMIN_SHARD_INVALID:"+entry.file);
  if(String(shard.snapshotUpdatedAt||"")!==String(manifest.snapshotUpdatedAt||""))throw new Error("GITHUB_ADMIN_SHARD_VERSION_MISMATCH:"+entry.file);
  // Apply lifecycle status only. Delete/Restore is not part of this page.
  const pageRecords=(shard.records||[]).map((record:any)=>({...record}));
  overlayUniversalQuestionStatuses({questions:pageRecords},statuses);
  for(const record of pageRecords){
   const id=String(record?.id||"");
   if(id>after&&!deletedIds.has(id)&&record.deleted!==true&&!["deleted","Deleted"].includes(String(record.status))&&["draft","review"].includes(String(record.status)))records.push(record);
   if(records.length>limit)break;
  }
  shardIndex++;
 }
 return {records:records.slice(0,limit),hasMore:records.length>limit||shardIndex<manifest.shards.length,total};
}
async function syncUniversalStatusGitHubOutbox(env:Env,limit=25){
 if(!env.UNIVERSAL_STATUS||!env.GITHUB_TOKEN)return {processed:0,synced:0,failed:0,skipped:true};
 const page=await universalStatusCall(env,"/github-outbox?limit="+Math.max(1,Math.min(100,limit))),items=Array.isArray(page.items)?page.items:[];
 if(!items.length)return {processed:0,synced:0,failed:0};
 const repo="MainulRu/ChakriQ",path="data/bcs_db/dataset/universal_admin_questions.json",api="https://api.github.com";
 const headers={authorization:"Bearer "+env.GITHUB_TOKEN,accept:"application/vnd.github+json","content-type":"application/json","x-github-api-version":"2022-11-28","user-agent":"ChakriQ-Admin-Snapshot"};
 let synced=0,failed=0,lastError="";
 for(let attempt=0;attempt<3;attempt++){
  try{
   const get=await fetch(api+"/repos/"+repo+"/contents/"+path+"?ref=main",{headers});
   let file:any=null,snapshot:any={schemaVersion:1,updatedAt:new Date().toISOString(),questions:[]};
   if(get.status!==404){
    if(!get.ok)throw new Error("GitHub admin snapshot read HTTP "+get.status);
    file=await get.json() as any;let encoded=String(file.content||"");
    if(!encoded.trim()){
     const blobResponse=await fetch(api+"/repos/"+repo+"/git/blobs/"+file.sha,{headers});
     if(!blobResponse.ok)throw new Error("GitHub admin snapshot blob read HTTP "+blobResponse.status);
     const blob=await blobResponse.json() as any;
     if(blob.encoding!=="base64"||typeof blob.content!=="string")throw new Error("GitHub admin snapshot blob is invalid");
     encoded=blob.content;
    }
    const bytes=Uint8Array.from(atob(encoded.replace(/\s/g,"")),c=>c.charCodeAt(0));
    snapshot=JSON.parse(new TextDecoder().decode(bytes));
    if(!snapshot||!Array.isArray(snapshot.questions))throw new Error("GitHub admin snapshot schema is invalid");
   }
   const byId=new Map<string,any>((snapshot.questions||[]).map((x:any)=>[String(x.id),x]));
   for(const item of items){
    const id=String(item.id||""),version=Number(item.version||0),prior=byId.get(id);
    if(!/^q_[a-f0-9]{64}$/.test(id)||!Number.isFinite(version))continue;
    if(prior&&(Number(prior.version||0)>version||(Number(prior.version||0)===version&&String(prior.updatedAt||"")>String(item.updatedAt||""))))continue;
    byId.set(id,{id,status:item.deleted?"deleted":String(item.status),version,updatedAt:String(item.updatedAt||new Date().toISOString()),updatedBy:String(item.updatedBy||"system"),deleted:item.deleted===true,payload:item.payload??prior?.payload??null});
   }
   const backfillMeta=await universalStatusCall(env,"/meta");
   snapshot={schemaVersion:1,updatedAt:new Date().toISOString(),backfillComplete:backfillMeta.backfillComplete===true,reviewQueueBackfillComplete:backfillMeta.reviewQueue?.backfillComplete===true,questions:[...byId.values()].sort((a:any,b:any)=>String(a.id).localeCompare(String(b.id))),reviewQueue:Array.isArray(snapshot.reviewQueue)?snapshot.reviewQueue:[]};
   const serialized=JSON.stringify(snapshot,null,2)+"\n",bytes=new TextEncoder().encode(serialized);let binary="";
   for(const byte of bytes)binary+=String.fromCharCode(byte);
   const put=await fetch(api+"/repos/"+repo+"/contents/"+path,{method:"PUT",headers,body:JSON.stringify({message:"Sync Universal Admin question payload snapshot",content:btoa(binary),...(file?.sha?{sha:file.sha}:{}),branch:"main"})});
   if(!put.ok){const status=put.status,detail=(await put.text()).slice(0,300);if((status===409||status===422)&&attempt<2)continue;throw new Error("GitHub admin snapshot write HTTP "+status+": "+detail)}
   for(const item of items){
    try{await universalStatusCall(env,"/github-outbox/ack","POST",{id:item.id,version:item.version});await universalStatusCall(env,"/replica","POST",{store:"github",id:item.id,version:item.version,status:"synced",error:""});synced++}
    catch(error){failed++;console.error("Universal GitHub snapshot ack deferred",item.id,error)}
   }
   return {processed:items.length,synced,failed};
  }catch(error){lastError=error instanceof Error?error.message:String(error);if(attempt===2)break}
 }
 for(const item of items){try{await universalStatusCall(env,"/github-outbox/fail","POST",{id:item.id,version:item.version,error:lastError})}catch{}failed++}
 console.error("Universal GitHub full-payload snapshot sync deferred",lastError);
 return {processed:items.length,synced,failed,lastError:safeSyncError(lastError)};
}
async function syncUniversalReviewD1Outbox(env:Env,limit=25){
 if(!env.UNIVERSAL_STATUS)return {processed:0,synced:0,failed:0,skipped:true};
 const page=await universalStatusCall(env,"/d1-review-outbox?limit="+Math.max(1,Math.min(100,limit))),items=Array.isArray(page.items)?page.items:[];
 let synced=0,failed=0;
 for(const item of items){
  const id=String(item.id||""),record=item.record||{},version=Number(item.version||0);
  try{
   await ensureUniversalReviewSchema(env.CONTENT_DB);
   const targetStatus=String(record.status||"");
   if(!["resolved","dismissed"].includes(targetStatus))throw new Error("INVALID_REVIEW_REPLICA_STATUS");
   const result=await env.CONTENT_DB.prepare("UPDATE universal_review_queue SET status=?,updated_at=? WHERE id=? AND status='open'").bind(targetStatus,String(record.updatedAt||item.updatedAt||new Date().toISOString()),id).run();
   if(!Number(result.meta?.changes||0)){
    const current=await env.CONTENT_DB.prepare("SELECT status FROM universal_review_queue WHERE id=?").bind(id).first<{status:string}>();
    if(current?.status!==targetStatus)throw new Error("D1 Review record is missing or has a conflicting decision");
   }
   await universalStatusCall(env,"/d1-review-outbox/ack","POST",{id,version});
   synced++;
  }catch(error){
   failed++;const message=error instanceof Error?error.message:String(error);
   try{await universalStatusCall(env,"/d1-review-outbox/fail","POST",{id,version,error:message})}catch{}
   console.error("Universal Review D1 reconciliation deferred",id,message);
  }
 }
 return {processed:items.length,synced,failed};
}
async function syncUniversalReviewGitHubOutbox(env:Env,limit=25){
 if(!env.UNIVERSAL_STATUS||!env.GITHUB_TOKEN)return {processed:0,synced:0,failed:0,skipped:true};
 const page=await universalStatusCall(env,"/github-review-outbox?limit="+Math.max(1,Math.min(100,limit))),items=Array.isArray(page.items)?page.items:[];
 if(!items.length)return {processed:0,synced:0,failed:0};
 const repo="MainulRu/ChakriQ",path="data/bcs_db/dataset/universal_admin_review_queue.json",api="https://api.github.com";
 const headers={authorization:"Bearer "+env.GITHUB_TOKEN,accept:"application/vnd.github+json","content-type":"application/json","x-github-api-version":"2022-11-28","user-agent":"ChakriQ-Review-Snapshot"};
 let synced=0,failed=0,lastError="";
 for(let attempt=0;attempt<3;attempt++){
  try{
   const get=await fetch(api+"/repos/"+repo+"/contents/"+path+"?ref=main",{headers});
   let file:any=null,snapshot:any={schemaVersion:1,reviewQueue:[]};
   if(get.status!==404){
    if(!get.ok)throw new Error("GitHub review snapshot read HTTP "+get.status);
    file=await get.json() as any;let encoded=String(file.content||"");
    if(!encoded.trim()){const blob=await fetch(api+"/repos/"+repo+"/git/blobs/"+file.sha,{headers});if(!blob.ok)throw new Error("GitHub review snapshot blob read HTTP "+blob.status);const data=await blob.json() as any;encoded=String(data.content||"")}
    const bytes=Uint8Array.from(atob(encoded.replace(/\s/g,"")),c=>c.charCodeAt(0));snapshot=JSON.parse(new TextDecoder().decode(bytes));if(!snapshot||!Array.isArray(snapshot.reviewQueue))throw new Error("GitHub review snapshot schema is invalid");
   }
   const byId=new Map<string,any>((snapshot.reviewQueue||[]).map((x:any)=>[String(x.id),x]));
   for(const item of items){const id=String(item.id||""),version=Number(item.version||0),record=item.record||{},prior=byId.get(id);if(!/^r_[a-f0-9]{64}$/.test(id))continue;if(prior&&Number(prior.version||0)>version)continue;byId.set(id,{...record,id,version,updatedAt:String(item.updatedAt||record.updatedAt||new Date().toISOString())})}
   snapshot={...snapshot,schemaVersion:1,updatedAt:new Date().toISOString(),reviewQueue:[...byId.values()].sort((a:any,b:any)=>String(a.id).localeCompare(String(b.id)))};
   const serialized=JSON.stringify(snapshot,null,2)+"\n",bytes=new TextEncoder().encode(serialized);let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);
   const put=await fetch(api+"/repos/"+repo+"/contents/"+path,{method:"PUT",headers,body:JSON.stringify({message:"Sync Universal Admin Review queue snapshot",content:btoa(binary),...(file?.sha?{sha:file.sha}:{}),branch:"main"})});
   if(!put.ok){const status=put.status,detail=(await put.text()).slice(0,300);if((status===409||status===422)&&attempt<2)continue;throw new Error("GitHub review snapshot write HTTP "+status+": "+detail)}
   for(const item of items){try{await universalStatusCall(env,"/github-review-outbox/ack","POST",{id:item.id,version:item.version});synced++}catch(error){failed++;console.error("GitHub review snapshot ack deferred",item.id,error)}}
   return {processed:items.length,synced,failed};
  }catch(error){lastError=error instanceof Error?error.message:String(error);if(attempt===2)break}
 }
 for(const item of items){try{await universalStatusCall(env,"/github-review-outbox/fail","POST",{id:item.id,version:item.version,error:lastError})}catch{}failed++}
 console.error("Universal GitHub Review snapshot sync deferred",lastError);
 return {processed:items.length,synced,failed,lastError:safeSyncError(lastError)};
}
// Universal Admin Draft/Review CRUD reads the GitHub Master snapshot and uses the Durable Object GitHub outbox; it does not read or mirror question records through D1.
async function readUniversalAdminQuestion(env:Env,id:string,statuses:("draft"|"review"|"published")[]=["draft","review"]){
 let masterRecord:any=null;
 const snapshot=await readUniversalGitHubAdminSnapshot(env);
 if(!snapshot.sourceMissing)masterRecord=(snapshot.questions||[]).find((item:any)=>String(item.id)===id)||null;
 let selected=masterRecord;
 if(env.UNIVERSAL_STATUS){
  try{
   const current=await universalStatusCall(env,"/record?id="+encodeURIComponent(id)),record=current.record;
   if(record&&(!selected||Number(record.version||0)>Number(selected.version||0)||(Number(record.version||0)===Number(selected.version||0)&&String(record.updatedAt||"")>String(selected.updatedAt||""))))selected=record;
  }catch(error){console.error("Universal Durable Object question overlay deferred",id,error)}
 }
 if(!selected||selected.deleted||!statuses.includes(selected.status))return null;
 return {id:String(selected.id||id),payload_json:JSON.stringify(selected.payload??{}),status:String(selected.status),created_at:String(selected.updatedAt||""),updated_at:String(selected.updatedAt||""),statusRecord:selected===masterRecord?null:selected,statusSource:selected===masterRecord?"github":"durable-object"};
}

async function banglaTopicReviewRequest(req:Request,env:Env){
 const idToken=bearerToken(req.headers.get("Authorization")||"");
 if(!idToken)return respond(req,{success:false,message:"প্রশাসনিক লগইন প্রয়োজন।"},401);
 const actor=await firebaseUser(env,idToken);
 if(!actor)return respond(req,{success:false,message:"সেশন মেয়াদোত্তীর্ণ।"},401);
 const b=await body(req),action=String(b.action||"");
 if(!canPerformUniversalReviewAction(actor,action)||!["listBanglaTopicCandidates","decideBanglaTopicCandidate","publishConfirmedBanglaTopicCandidates"].includes(action))
  return respond(req,{success:false,message:"এই কাজের জন্য Super Admin অনুমতি প্রয়োজন।"},403);
 if(!env.GITHUB_TOKEN)return respond(req,{success:false,message:"GitHub write configuration পাওয়া যায়নি।"},503);
 const repo="MainulRu/ChakriQ",path="data/chapterSubjects/bangla-completed-review/manual-review-candidates.json";
 const api="https://api.github.com",headers={authorization:"Bearer "+env.GITHUB_TOKEN,accept:"application/vnd.github+json","content-type":"application/json","x-github-api-version":"2022-11-28","user-agent":"ChakriQ-Bangla-Topic-Review"};
 const readSnapshot=async()=>{
  const response=await fetch(api+"/repos/"+repo+"/contents/"+path+"?ref=main",{headers,cache:"no-store"});
  if(!response.ok)throw new Error("BANGLA_REVIEW_READ_FAILED:"+response.status);
  const file=await response.json() as any;let encoded=String(file.content||"");
  if(!encoded.trim()){
   const blob=await fetch(api+"/repos/"+repo+"/git/blobs/"+String(file.sha||""),{headers});
   if(!blob.ok)throw new Error("BANGLA_REVIEW_BLOB_FAILED:"+blob.status);
   const value=await blob.json() as any;
   if(value.encoding!=="base64"||typeof value.content!=="string")throw new Error("BANGLA_REVIEW_BLOB_INVALID");
   encoded=value.content;
  }
  const decoded=new TextDecoder().decode(Uint8Array.from(atob(encoded.replace(/\s/g,"")),c=>c.charCodeAt(0)));
  const snapshot=JSON.parse(decoded);
  if(!snapshot||!Array.isArray(snapshot.records))throw new Error("BANGLA_REVIEW_SCHEMA_INVALID");
  return {snapshot,file};
 };
 try{
  if(action==="listBanglaTopicCandidates"){
   const {snapshot}=await readSnapshot();
   const records=snapshot.records.map((item:any)=>({
    reviewId:String(item.reviewId||""),reviewStatus:String(item.reviewStatus||"pending_human"),
    reason:String(item.reason||""),source:item.source||{},candidate:item.candidate||null,
    candidates:Array.isArray(item.candidates)?item.candidates:[],comparison:item.comparison||{},
    reviewAssessment:item.reviewAssessment||{}
   }));
   const statuses=await readUniversalQuestionStatusSnapshotFromGitHub(env);
   const statusById=new Map((statuses.questionStatuses||[]).map((item:any)=>[String(item.id),String(item.status)]));
   const published=records.filter((item:any)=>item.reviewStatus==="human_confirmed"&&statusById.get(String(item.reviewAssessment?.humanReview?.candidateId||""))==="published").length;
   return respond(req,{success:true,records,summary:{total:records.length,pending:records.filter((x:any)=>x.reviewStatus==="pending_human").length,confirmed:records.filter((x:any)=>x.reviewStatus==="human_confirmed").length,rejected:records.filter((x:any)=>x.reviewStatus==="human_rejected").length,needsMoreReview:records.filter((x:any)=>x.reviewStatus==="needs_more_review").length,published},source:"GitHub Main"});
  }
  if(action==="publishConfirmedBanglaTopicCandidates"){
   const {snapshot:reviewSnapshot}=await readSnapshot();
   const confirmed=reviewSnapshot.records.filter((item:any)=>item.reviewStatus==="human_confirmed"&&item.reviewAssessment?.humanReview?.decision==="confirmed"&&/^q_[a-f0-9]{64}$/.test(String(item.reviewAssessment?.humanReview?.candidateId||"")));
   if(reviewSnapshot.records.length!==28||confirmed.length!==28)return respond(req,{success:false,message:"প্রকাশের আগে ২৮টি রিভিউ আইটেমই Confirmed থাকতে হবে।"},409);
   const readJsonFile=async(filePath:string)=>{
    const response=await fetch(api+"/repos/"+repo+"/contents/"+filePath+"?ref=main",{headers,cache:"no-store"});
    if(!response.ok)throw new Error("BANGLA_PUBLISH_READ_FAILED:"+filePath+":"+response.status);
    const file=await response.json() as any;let encoded=String(file.content||"");
    if(!encoded.trim()){
     const blob=await fetch(api+"/repos/"+repo+"/git/blobs/"+String(file.sha||""),{headers});
     if(!blob.ok)throw new Error("BANGLA_PUBLISH_BLOB_FAILED:"+filePath+":"+blob.status);
     const value=await blob.json() as any;
     if(value.encoding!=="base64"||typeof value.content!=="string")throw new Error("BANGLA_PUBLISH_BLOB_INVALID:"+filePath);
     encoded=value.content;
    }
    const bytes=Uint8Array.from(atob(encoded.replace(/\s/g,"")),ch=>ch.charCodeAt(0));
    return {value:JSON.parse(new TextDecoder().decode(bytes)),file};
   };
   const [catalogDoc,mappingDoc,deletions]=await Promise.all([
    readJsonFile("data/chapterSubjects/catalog.json"),
    readJsonFile("data/chapterSubjects/bangla-completed-review/canonical-topic-mapping.json"),
    readUniversalQuestionDeletionSnapshotFromGitHub(env)
   ]);
   const catalog=catalogDoc.value,mapping=mappingDoc.value;
   if(catalog?.sourceOfTruth!=="github"||!Array.isArray(catalog.groups)||!Array.isArray(mapping.acceptedMatches))return respond(req,{success:false,message:"GitHub-এর Topic Catalog বা Canonical Mapping কাঠামো সঠিক নয়।"},422);
   const targetByReview=new Map<string,string>(),ids=confirmed.map((item:any)=>String(item.reviewAssessment.humanReview.candidateId));
   if(new Set(ids).size!==28)return respond(req,{success:false,message:"২৮টি রিভিউতে Duplicate Candidate ID পাওয়া গেছে।"},409);
   for(const item of confirmed){
    const topicNumber=String(item.source?.topic||"").match(/^(\d+(?:\.\d+)?)/)?.[1]||"";
    const targets=[...new Set(mapping.acceptedMatches.filter((match:any)=>String(match.pdfTopicNumber)===topicNumber).map((match:any)=>String(match.targetCatalogId||"")).filter(Boolean))];
    if(topicNumber==="4.1"&&!targets.length)targets.push("bn-chapter-2-3"); // পত্রিকা ও সম্পাদক: বিদ্যমান পত্রপত্রিকা-সাহিত্য অধ্যায়।
    if(!topicNumber||targets.length!==1)return respond(req,{success:false,message:"রিভিউ "+String(item.reviewId)+"-এর Topic Catalog target এককভাবে নির্ধারণ করা যায়নি।"},422);
    targetByReview.set(String(item.reviewId),targets[0]);
    const candidates=[item.candidate,...(Array.isArray(item.candidates)?item.candidates:[])].filter(Boolean);
    if(!candidates.some((candidate:any)=>String(candidate.id)===String(item.reviewAssessment.humanReview.candidateId)))return respond(req,{success:false,message:"রিভিউ "+String(item.reviewId)+"-এর নির্বাচিত Candidate পাওয়া যায়নি।"},409);
   }
   const deletedIds=new Set((deletions.questionDeletions||[]).filter((item:any)=>item.deleted===true).map((item:any)=>String(item.id)));
   const shardLookup=await validatePublishShardRecords(env,ids);
   const invalid:any[]=[];
   for(const id of ids){
    const record=shardLookup.records.get(id),payload=record?.payload||{},options=payload.options||{};
    if(deletedIds.has(id)||!record||record.deleted||!["draft","review","published"].includes(String(record.status))||(!String(payload.question||payload.questionText||"").trim()&&!(Array.isArray(payload.questionImages)&&payload.questionImages.some(Boolean)))||!String(payload.subjectId||"").trim()||!["A","B","C","D"].includes(String(payload.answer||""))||!["A","B","C","D"].every((key:string)=>String(options[key]||"").trim()))invalid.push(id);
   }
   if(invalid.length)return respond(req,{success:false,message:"কিছু Candidate প্রশ্নের প্রকাশযোগ্য মূল রেকর্ড পাওয়া যায়নি বা অসম্পূর্ণ।",invalidIds:invalid},422);
   const findNode=(nodes:any[],id:string):any=>{
    for(const node of nodes||[]){
     if(String(node.id)===id)return node;
     const nested=findNode(node.topics||node.subtopics||[],id);
     if(nested)return nested;
    }
    return null;
   };
   const additions=new Map<string,string[]>();
   for(const item of confirmed){
    const target=targetByReview.get(String(item.reviewId))||"";
    additions.set(target,[...(additions.get(target)||[]),String(item.reviewAssessment.humanReview.candidateId)]);
   }
   let addedToCatalog=0,alreadyMapped=0;
   for(const [target,questionIds] of additions){
    const node=findNode(catalog.groups.flatMap((group:any)=>Array.isArray(group.chapters)?group.chapters:[]),target);
    if(!node)return respond(req,{success:false,message:"Catalog-এ "+target+" node পাওয়া যায়নি।"},422);
    const questionMapping=node.questionMapping&&typeof node.questionMapping==="object"?node.questionMapping:{};
    const existing=Array.isArray(questionMapping.questionIds)?questionMapping.questionIds.map((id:any)=>String(id)):[];
    const merged=[...new Set([...existing,...questionIds])];
    addedToCatalog+=merged.length-existing.length;alreadyMapped+=questionIds.length-(merged.length-existing.length);
    questionMapping.questionIds=merged;
    questionMapping.verifiedMatchCount=merged.length;
    questionMapping.humanConfirmedMatchCount=Number(questionMapping.humanConfirmedMatchCount||0)+(merged.length-existing.length);
    questionMapping.status=merged.length?"partial":"not_mapped";
    node.questionMapping=questionMapping;
   }
   const now=new Date().toISOString();
   catalog.updatedAt=now;
   const catalogBytes=new TextEncoder().encode(JSON.stringify(catalog,null,2)+"\n");let catalogBinary="";
   for(const byte of catalogBytes)catalogBinary+=String.fromCharCode(byte);
   const catalogPut=await fetch(api+"/repos/"+repo+"/contents/data/chapterSubjects/catalog.json",{method:"PUT",headers,body:JSON.stringify({message:"Publish 28 human-confirmed Bangla topic mappings",content:btoa(catalogBinary),sha:catalogDoc.file.sha,branch:"main"})});
   if(!catalogPut.ok){
    const detail=(await catalogPut.text()).slice(0,240);
    return respond(req,{success:false,message:"Topic Catalog GitHub-এ সংরক্ষণ করা যায়নি ("+catalogPut.status+")। "+detail},catalogPut.status===409||catalogPut.status===422?409:503);
   }
   const catalogReadback=await readJsonFile("data/chapterSubjects/catalog.json");
   for(const [target,questionIds] of additions){
    const savedNode=findNode(catalogReadback.value.groups.flatMap((group:any)=>Array.isArray(group.chapters)?group.chapters:[]),target);
    const savedIds=new Set((savedNode?.questionMapping?.questionIds||[]).map((id:any)=>String(id)));
    if(!savedNode||!questionIds.every((id:string)=>savedIds.has(id)))return respond(req,{success:false,message:"GitHub Catalog Mapping Read-back যাচাই হয়নি। Publish আবার চেষ্টা করুন।",catalogUpdated:true},503);
   }
   try{
    await writePublishedStatusBatch(env,ids.map((id:string)=>({id})),actor.uid);
   }catch(error){
    console.error("Bangla confirmed mappings Catalog saved but status publish failed",error);
    return respond(req,{success:false,message:"Catalog Mapping সংরক্ষিত হয়েছে, কিন্তু Published Status সম্পন্ন হয়নি। একই Publish বোতাম আবার চাপলে বাকি কাজ সম্পন্ন হবে।",catalogUpdated:true,published:0},503);
   }
   cachedBcsUniversalIndex=null;
   const verifyStatuses=await readUniversalQuestionStatusSnapshotFromGitHub(env);
   const verifyById=new Map((verifyStatuses.questionStatuses||[]).map((item:any)=>[String(item.id),String(item.status)]));
   const publishedCount=ids.filter((id:string)=>verifyById.get(id)==="published").length;
   if(publishedCount!==28)return respond(req,{success:false,message:"Publish Status-এর GitHub Read-back অসম্পূর্ণ।",published:publishedCount},503);
   return respond(req,{success:true,published:publishedCount,total:28,addedToCatalog,alreadyMapped,source:"GitHub Main",catalogUpdated:true,questionContentChanged:false});
  }
  const reviewId=String(b.reviewId||""),decision=String(b.decision||""),candidateId=String(b.candidateId||""),note=String(b.note||"").trim().slice(0,1000);
  if(!/^(?:conflict|ambiguous)-\d+$/.test(reviewId)||!["confirmed","rejected","needs_more_review"].includes(decision))
   return respond(req,{success:false,message:"রিভিউ আইডি বা সিদ্ধান্ত সঠিক নয়।"},400);
  if(decision==="confirmed"&&!/^q_[a-f0-9]{64}$/.test(candidateId))
   return respond(req,{success:false,message:"নিশ্চিত করার জন্য একটি Canonical Candidate নির্বাচন করুন।"},400);
  for(let attempt=0;attempt<3;attempt++){
   const {snapshot,file}=await readSnapshot();
   const record=snapshot.records.find((item:any)=>String(item.reviewId)===reviewId);
   if(!record)return respond(req,{success:false,message:"রিভিউ আইটেম পাওয়া যায়নি।"},404);
   const candidates=[record.candidate,...(Array.isArray(record.candidates)?record.candidates:[])].filter(Boolean);
   if(decision==="confirmed"&&!candidates.some((item:any)=>String(item.id)===candidateId))
    return respond(req,{success:false,message:"নির্বাচিত Candidate এই রিভিউ আইটেমের নয়।"},400);
   const now=new Date().toISOString(),status=decision==="confirmed"?"human_confirmed":decision==="rejected"?"human_rejected":"needs_more_review";
   record.reviewStatus=status;
   const previousHumanReview=record.reviewAssessment?.humanReview;
   const humanReviewHistory=Array.isArray(record.reviewAssessment?.humanReviewHistory)?record.reviewAssessment.humanReviewHistory:[];
   if(previousHumanReview?.reviewedAt)humanReviewHistory.push({...previousHumanReview, supersededAt:now});
   record.reviewAssessment={...(record.reviewAssessment||{}),reviewStatus:status,humanReviewHistory,humanReview:{decision,candidateId:decision==="confirmed"?candidateId:null,note,reviewedBy:actor.email||actor.uid,reviewedAt:now}};
   snapshot.updatedAt=now;
   const content=JSON.stringify(snapshot,null,2)+"\n",bytes=new TextEncoder().encode(content);let binary="";for(const byte of bytes)binary+=String.fromCharCode(byte);
   const put=await fetch(api+"/repos/"+repo+"/contents/"+path,{method:"PUT",headers,body:JSON.stringify({message:"Record human decision for Bangla topic mapping candidate",content:btoa(binary),sha:file.sha,branch:"main"})});
   if(!put.ok){
    const detail=(await put.text()).slice(0,240);
    if((put.status===409||put.status===422)&&attempt<2)continue;
    throw new Error("BANGLA_REVIEW_WRITE_FAILED:"+put.status+":"+detail);
   }
   const {snapshot:verified}=await readSnapshot();
   const saved=verified.records.find((item:any)=>String(item.reviewId)===reviewId);
   if(!saved||saved.reviewStatus!==status||saved.reviewAssessment?.humanReview?.reviewedAt!==now)
    throw new Error("BANGLA_REVIEW_WRITE_VERIFY_FAILED");
   return respond(req,{success:true,reviewId,reviewStatus:status,candidateId:decision==="confirmed"?candidateId:null,reviewedAt:now,source:"GitHub Main",mappingChanged:false,questionDataChanged:false});
  }
  throw new Error("BANGLA_REVIEW_WRITE_CONFLICT");
 }catch(error){
  console.error("Bangla topic review request failed",error instanceof Error?error.message:String(error));
  return respond(req,{success:false,message:"বাংলা টপিক রিভিউ GitHub-এ সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।"},503);
 }
}

async function universalReviewRequest(req:Request,env:Env){
 const idToken=bearerToken(req.headers.get("Authorization")||"");
 if(!idToken)return respond(req,{success:false,message:"লগইন প্রয়োজন।"},401);
 const actor=await firebaseUser(env,idToken);
 if(!actor)return respond(req,{success:false,message:"সেশন মেয়াদোত্তীর্ণ।"},401);
 const b=await body(req);
 const action=String(b.action||"");
 if(!canPerformUniversalReviewAction(actor,action))return respond(req,{success:false,message:"এই কাজটি করার জন্য আপনার নির্দিষ্ট Role Permission নেই।"},403);
 if(!["list","decide","listPublished","listDrafts","statusCounts","backfillStatusStore","setStatus","syncStatus","retryStatusMirror","retryGitHubSync","retryFirebaseSync","retryReviewGitHubSync","updateDraft","deleteDraft","verifyDraft","verifyPublished","publishDraft","publishDraftBulk","createPublished","updatePublished","reviewPublished","deletePublished","deletePublishedBulk"].includes(action))await ensureUniversalReviewSchema(env.CONTENT_DB);
 // GitHub is the source of truth. Durable Object is only the transactional decision/outbox layer.
 if(b.action==="statusCounts"){
  const master=await readUniversalGitHubAdminSnapshot(env);
  if(master.sourceMissing||!Array.isArray(master.questions))throw new Error("GITHUB_ADMIN_QUESTION_SNAPSHOT_MISSING");
  const [statuses,deletions]=await Promise.all([readUniversalQuestionStatusSnapshot(),readUniversalQuestionDeletionSnapshot()]);
  const dataset={questions:(master.questions||[]).map((record:any)=>({...record}))};
  overlayUniversalQuestionStatuses(dataset,statuses);
  const deletedIds=new Set((deletions.questionDeletions||[]).filter(item=>item.deleted===true).map(item=>String(item.id)));
  const counts={draft:0,review:0,published:0,deleted:deletedIds.size};
  for(const record of dataset.questions){
   const status=String(record.status||"draft");
   if(status==="draft"||status==="review"||status==="published")counts[status]++;
  }
  // Count active lifecycle states separately from the deletion overlay; never double-count hidden records.
  return respond(req,{success:true,counts,total:counts.draft+counts.review+counts.published,source:"GitHub Master JSON + Question Status JSON"});
 }
 if(b.action==="list"){
  const status=String(b.status||"open"),limit=Math.max(1,Math.min(100,Number(b.limit)||50)),after=b.after?String(b.after):"";
  if(!["open","resolved","dismissed"].includes(status))return respond(req,{success:false,message:"Review status সঠিক নয়।"},400);
  // GitHub JSON is the canonical list. Do not require a full Durable Object backfill just to render it.
  const snapshot=await readUniversalGitHubReviewSnapshot();
  if(snapshot.sourceMissing||!Array.isArray(snapshot.reviewQueue))throw new Error("GITHUB_ADMIN_REVIEW_SNAPSHOT_MISSING");
  const source=[...snapshot.reviewQueue].filter((item:any)=>/^r_[a-f0-9]{64}$/.test(String(item.id||""))).sort((x:any,y:any)=>String(x.id).localeCompare(String(y.id)));
  const merged=await Promise.all(source.map(async(item:any)=>{
   let current=item;
   if(env.UNIVERSAL_STATUS){
    try{
     const overlay=await universalStatusCall(env,"/review?id="+encodeURIComponent(String(item.id)));
     if(overlay.item&&String(overlay.item.updatedAt||"")>=String(item.updatedAt||""))current={...item,...overlay.item};
    }catch(error){console.error("Universal review DO overlay unavailable; using GitHub snapshot",item.id,error)}
   }
   return {...current,id:String(current.id),batchId:current.batchId||current.batch_id||"",questionId:current.questionId||current.question_id||null,source:current.source||{},payload:current.payload||{},reasons:Array.isArray(current.reasons)?current.reasons:[],reviewNote:current.reviewNote||current.review_note||null,status:current.status||"open",createdAt:current.createdAt||current.created_at||"",updatedAt:current.updatedAt||current.updated_at||"",reviewedBy:current.reviewedBy||current.reviewed_by||null,decision:current.decision||null,version:Number(current.version||1)};
  }));
  const visible=merged.filter((item:any)=>item.status===status&&item.id>after);
  const selected=visible.slice(0,limit),nextCursor=visible.length>limit&&selected.length?selected[selected.length-1].id:null;
  return respond(req,{success:true,items:selected,nextCursor,total:visible.length,resolvedCount:merged.filter((item:any)=>item.status==="resolved").length,statusStore:"GitHub Review JSON + Durable Object decision overlay",source:"github-json"});
 }
 if(b.action==="listPublished"){
  // Keep list reads lightweight: pending status writes are flushed by the
  // scheduled GitHub sync. Doing the full outbox drain in this request can
  // exceed the Worker's CPU budget and surface as a browser "Failed to fetch".
  // Never merge the legacy Published Overlay; it may contain stale records.
  const master=await readUniversalGitHubAdminSnapshot(env);
  if(master.sourceMissing||!Array.isArray(master.questions))throw new Error("GITHUB_ADMIN_QUESTION_SNAPSHOT_MISSING");
  // Use the public GitHub status snapshot for this read-only Admin listing,
  // matching Draft listing behavior. Do not require the Worker write token for
  // a list request; all mutation paths still require GITHUB_TOKEN.
  // MCQ Management must reflect explicit Publish/Restore immediately, not a stale public-cache read.
  const [statusSnapshot,deletionSnapshot]=await Promise.all([readUniversalQuestionStatusSnapshotFromGitHub(env),readUniversalQuestionDeletionSnapshotFromGitHub(env)]);
  const statusById=new Map((statusSnapshot.questionStatuses||[]).map(item=>[String(item.id),item]));
  const deletedIds=new Set((deletionSnapshot.questionDeletions||[]).filter(item=>item.deleted===true).map(item=>String(item.id)));
  const masterIds=new Set((master.questions||[]).map((record:any)=>String(record?.id||"")));
  const publishedStatusIds=[...statusById.values()].filter((item:any)=>item.status==="published").map((item:any)=>String(item.id));
  const diagnostics={publishedStatusCount:publishedStatusIds.length,missingMasterCount:publishedStatusIds.filter(id=>!masterIds.has(id)).length,deletedPublishedCount:publishedStatusIds.filter(id=>deletedIds.has(id)).length};
  const items=(master.questions||[]).flatMap((record:any)=>{
   const id=String(record?.id||""),status=statusById.get(id);
   if(!id||!status||status.status!=="published"||deletedIds.has(id))return [];
   return [{id,payload:record.payload||{},status:"published",version:Number(status.version||record.version||0),updatedAt:String(status.updatedAt||record.updatedAt||""),publishedExam:status.publishedExam||null,source:"GitHub Question Status Snapshot"}];
  }).sort((x:any,y:any)=>String(x.id).localeCompare(String(y.id)));
  return respond(req,{success:true,items,total:items.length,diagnostics,statusStore:"GitHub Question Status Snapshot",source:"universal"});
 }
 if(b.action==="listDrafts"){
  // Read the versioned GitHub shard index first. This avoids downloading and
  // parsing the full 17 MB Master JSON for every 100-question page.
  // Shards contain question content; the current GitHub Status Snapshot is
  // overlaid on every page so published/deleted records are never actionable.
  // D1 and Firebase are deliberately not queried for this Admin list.
  const limit=Math.max(1,Math.min(100,Number(b.limit)||50)),after=b.after?String(b.after):"";
  let shardPage:any=null;
  try{
   shardPage=b.forceMaster===true?null:await readUniversalGitHubAdminDraftPage(after,limit);
  }catch(error){
   // A single missing/stale shard must not stop the complete Admin list.
   // Fall back to the canonical Master JSON for this page, using the same
   // cursor so records already loaded by the browser are not repeated.
   console.error("Universal Admin shard page failed; using Master JSON fallback",JSON.stringify({after,limit,error:error instanceof Error?error.message:String(error)}));
  }
  if(shardPage){
   const items=(shardPage.records||[]).map((record:any)=>({
    id:String(record.id),
    payload:record.payload||{},
    status:String(record.status||"draft"),
    createdAt:String(record.createdAt||record.updatedAt||""),
    updatedAt:String(record.updatedAt||record.createdAt||""),
    version:Number(record.version||1),
    source:"GitHub Master Dataset Shards"
   }));
   const nextCursor=shardPage.hasMore&&items.length?String(items[items.length-1].id):null;
   return respond(req,{success:true,items,nextCursor,total:Number(shardPage.total||0),statusStore:"GitHub Master Dataset Shards + Status Snapshot",source:"github-json-shards",backfillComplete:true});
  }
  // Compatibility fallback while shard files are unavailable. Keep the
  // canonical Master JSON + status overlay as the source of truth.
  const snapshot=await readUniversalGitHubAdminSnapshot(env);
  if(snapshot.sourceMissing||!Array.isArray(snapshot.questions))throw new Error("GITHUB_ADMIN_QUESTION_SNAPSHOT_MISSING");
  const all=getUniversalAdminDraftRecords(snapshot);
  const rows=all.filter((record:any)=>String(record.id)>after);
  const selected=rows.slice(0,limit),hasMore=rows.length>limit;
  const items=selected.map((record:any)=>({
   id:String(record.id),payload:record.payload||{},status:String(record.status||"draft"),
   createdAt:String(record.createdAt||record.updatedAt||""),
   updatedAt:String(record.updatedAt||record.createdAt||""),version:Number(record.version||1),
   source:"GitHub Master Dataset"
  }));
  const nextCursor=hasMore&&selected.length?String(selected[selected.length-1].id):null;
  return respond(req,{success:true,items,nextCursor,total:all.length,statusStore:"GitHub Master Dataset JSON + Status Snapshot (fallback)",source:"github-json",backfillComplete:true});
 }
 if(b.action==="backfillStatusStore"){
  if(!env.UNIVERSAL_STATUS)return respond(req,{success:false,message:"Status Store এখনো চালু হয়নি।"},503);
  const limit=Math.max(1,Math.min(200,Number(b.limit)||100)),meta=await universalStatusCall(env,"/meta"),after=String(meta.backfillCursor||"");
  if(meta.backfillComplete)return respond(req,{success:true,processed:0,backfillComplete:true,nextCursor:null,source:"GitHub Master Dataset"});
  let source:any[]=[],complete=false;
  const snapshot=await readUniversalGitHubAdminSnapshot(env);
  if(snapshot.sourceMissing||!Array.isArray(snapshot.questions))return respond(req,{success:false,message:"GitHub Master Dataset পাওয়া যাচ্ছে না; D1 থেকে MCQ status backfill করা হবে না।"},503);
  const all=(snapshot.questions||[]).filter((item:any)=>!item.deleted&&["draft","review","published"].includes(String(item.status))&&String(item.id)>after).sort((a:any,b:any)=>String(a.id).localeCompare(String(b.id)));
  source=all.slice(0,limit).map((item:any)=>({id:item.id,payload_json:JSON.stringify(item.payload??{}),status:item.status,updated_at:item.updatedAt,updatedBy:item.updatedBy||"github-backfill",version:item.version||1}));
  complete=all.length<=limit;
  const items=source.map((row:any)=>({id:row.id,payload:typeof row.payload_json==="string"?JSON.parse(row.payload_json):row.payload,status:row.status,updatedAt:row.updated_at||row.updatedAt,updatedBy:row.updatedBy||"github-backfill",version:Number(row.version)||1}));
  const imported=await universalStatusCall(env,"/import","POST",{items,complete,advanceCursor:true});
  return respond(req,{success:true,...imported,processed:source.length,nextCursor:source.length===limit?source[source.length-1].id:null,backfillComplete:complete,source:sourceName});
 }
 if(action==="deletePublishedBulk"){
  const ids=[...new Set((Array.isArray(b.ids)?b.ids:[]).map((value:any)=>String(value||"").trim()))];
  if(!ids.length||ids.length>200||ids.some((id:string)=>!/^q_[a-f0-9]{64}$/.test(id)))return respond(req,{success:false,message:"Bulk Delete-এর প্রশ্ন ID সঠিক নয় (সর্বোচ্চ ২০০টি)।"},400);
  try{
   const shardCheck=await validatePublishShardRecords(env,ids);
   if(shardCheck.missing.length||ids.some(id=>!shardCheck.records.has(id)))throw new Error("DRAFT_SHARD_RECORD_MISSING:"+[...shardCheck.missing,...ids.filter(id=>!shardCheck.records.has(id))].join(","));
   const prepared:Array<{id:string,baseVersion:number,payload:any}>=[];
   for(const id of ids){
    const row=await readUniversalAdminQuestion(env,id,["published"]);
    if(!row)throw new Error("PUBLISHED_QUESTION_NOT_FOUND:"+id);
    const payload=JSON.parse(row.payload_json);
    const current=await ensureUniversalStatusRecord(env,id,payload,"published",row.updated_at,actor.uid);
    if(universalStatusPayloadIsStale(current?.record,payload,row.updated_at,"published"))throw new Error("QUESTION_VERSION_STALE:"+id);
    prepared.push({id,baseVersion:Number(current?.record?.version||0),payload});
   }
   for(const item of prepared){
    await universalStatusCall(env,"/record","POST",{id:item.id,payload:{...item.payload,status:"draft"},status:"draft",mutationId:crypto.randomUUID(),expectedVersion:item.baseVersion,updatedBy:actor.uid,syncD1:false,syncGitHub:false,syncFirebase:false});
   }
   await writeDraftStatusBatch(env,prepared.map(x=>({id:x.id,baseVersion:x.baseVersion})),actor.uid);
   return respond(req,{success:true,status:"draft",requested:ids.length,restoredIds:ids,restoredCount:ids.length,source:"GitHub question status snapshot + Durable Object"});
  }catch(error){console.error("Bulk Universal MCQ unpublish failed",error);return respond(req,{success:false,message:"Draft-এ ফেরত পাঠানো সম্পন্ন হয়নি: "+(error instanceof Error?error.message:String(error))},503)}
 }
 if(["createPublished","updatePublished","reviewPublished","deletePublished"].includes(action)){
  if(!env.UNIVERSAL_STATUS)return respond(req,{success:false,message:"GitHub Status Store unavailable"},503);
  const create=action==="createPublished",edit=action==="updatePublished";
  let id=String(b.id||""),row:any=null,prior:any={};
  if(!create){
   if(!/^q_[a-f0-9]{64}$/.test(id))return respond(req,{success:false,message:"Invalid question ID"},400);
   row=await readUniversalAdminQuestion(env,id,["published"]);
   if(!row)return respond(req,{success:false,message:"প্রকাশিত প্রশ্নটি পাওয়া যায়নি।"},404);
   prior=JSON.parse(row.payload_json);
  }
  let payload=prior;
  if(create||edit){
   const e=b.question||{},o=e.options||{},subject=String(e.subjectBn||e.subjectName||"").trim();
   if(!String(e.question||"").trim()||!String(e.subjectId||"").trim()||!["A","B","C","D"].includes(String(e.answer||""))||!["A","B","C","D"].every(k=>String(o[k]||"").trim()))return respond(req,{success:false,message:"বিষয়, প্রশ্ন, চারটি অপশন ও সঠিক উত্তর পূরণ করুন।"},422);
   const normalized=(v:string)=>String(v).normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
   const calculated="q_"+await hash(JSON.stringify([normalized(e.question),["A","B","C","D"].map(k=>normalized(o[k])).sort()]));
   if(create)id=calculated;
   if(!/^q_[a-f0-9]{64}$/.test(id))return respond(req,{success:false,message:"Invalid question identity"},400);
   payload={...prior,question:String(e.question).trim(),subjectId:String(e.subjectId).trim(),subjectName:subject,subjectBn:subject,chapter:String(e.chapter||""),chapterName:String(e.chapter||""),topicId:String(e.topicId||""),topicName:String(e.topic||prior.topicName||""),subtopicId:String(e.subtopicId||""),subtopicName:String(e.subtopic||prior.subtopicName||""),options:{A:String(o.A).trim(),B:String(o.B).trim(),C:String(o.C).trim(),D:String(o.D).trim()},answer:String(e.answer),explanation:String(e.explanation||""),difficulty:String(e.difficulty||prior.difficulty||"medium"),...(create?{id,examHistory:Array.isArray(e.examHistory)?e.examHistory:[],verificationStatus:"pending"}:{})};
  }
  try{
   const master=await readUniversalGitHubAdminSnapshot(env);
   if(master.sourceMissing)return respond(req,{success:false,message:"GitHub master unavailable"},503);
   let current:any;
   if(create){
    if((master.questions||[]).some((x:any)=>String(x.id)===id&&!x.deleted)|| (await universalStatusCall(env,"/record?id="+encodeURIComponent(id))).record)return respond(req,{success:false,message:"এই প্রশ্নটি আগে থেকেই আছে।"},409);
    current={record:null};
   }else{
    current=await ensureUniversalStatusRecord(env,id,prior,"published",row.updated_at,actor.uid);
    if(universalStatusPayloadIsStale(current?.record,prior,row.updated_at,"published"))return respond(req,{success:false,message:"প্রশ্নের নতুন সংস্করণ আছে। রিফ্রেশ করুন।"},409);
   }
   const status=action==="reviewPublished"?"review":action==="deletePublished"?"draft":"published",mutationId=crypto.randomUUID(),expectedVersion=Number(current?.record?.version||0);
   await universalStatusCall(env,"/record","POST",{id,payload:{...payload,status},status,mutationId,expectedVersion,updatedBy:actor.uid,syncD1:false,syncGitHub:action!=="deletePublished",syncFirebase:false});
   await writeUniversalQuestionStatus(env,id,status as "draft"|"review"|"published",actor.uid,expectedVersion);
   return respond(req,{success:true,id,status,returnedToReview:action==="deletePublished",statusStore:"GitHub question status snapshot",githubSync:"synced",d1Sync:"disabled"});
  }catch(error){console.error("GitHub published mutation failed",id,error);return respond(req,{success:false,message:"GitHub পরিবর্তন সংরক্ষণ করা যায়নি। রিফ্রেশ করে আবার চেষ্টা করুন।"},503)}
 }
 if(b.action==="updateDraft"){
  const id=String(b.id||"");
  if(!/^q_[a-f0-9]{64}$/.test(id))return respond(req,{success:false,message:"প্রশ্ন ID সঠিক নয়।"},400);
  if(!env.UNIVERSAL_STATUS)return respond(req,{success:false,message:"GitHub Admin Status Store এখনো চালু হয়নি।"},503);
  const row=await readUniversalAdminQuestion(env,id,["draft","review"]);
  if(!row)return respond(req,{success:false,message:"প্রশ্নটি Draft/Review তালিকায় নেই।"},404);
  let prior:any;try{prior=JSON.parse(row.payload_json)}catch{return respond(req,{success:false,message:"প্রশ্নের তথ্য পড়া যাচ্ছে না।"},422)}
  const edited=b.question||{},options=edited.options||{};
  if(!String(edited.question||"").trim()||!String(edited.subjectId||"").trim()||!String(edited.chapter||"").trim()||!["A","B","C","D"].includes(String(edited.answer||""))||!["A","B","C","D"].every(k=>String(options[k]||"").trim()))return respond(req,{success:false,message:"বিষয়, অধ্যায়, প্রশ্ন, চারটি অপশন ও সঠিক উত্তর পূরণ করুন।"},422);
  const subjectBn=String(edited.subjectBn||edited.subjectName||"").trim();
  const payload={...prior,question:String(edited.question).trim(),subjectId:String(edited.subjectId).trim(),subjectName:subjectBn,subjectBn,chapter:String(edited.chapter).trim(),topicId:String(edited.topicId||""),subtopicId:String(edited.subtopicId||""),options:{A:String(options.A).trim(),B:String(options.B).trim(),C:String(options.C).trim(),D:String(options.D).trim()},answer:String(edited.answer),explanation:String(edited.explanation||""),difficulty:String(edited.difficulty||prior.difficulty||"medium"),verificationStatus:"pending",verifiedBy:null,verifiedAt:null,sourceMetadata:{...(prior.sourceMetadata||{}),sourceSubjectBn:subjectBn}};
  const normalized=(value:string)=>String(value).normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
  const sortedOptions=["A","B","C","D"].map(k=>normalized(payload.options[k])).sort();
  const identityHash=await hash(JSON.stringify([normalized(payload.question),sortedOptions])),nextId="q_"+identityHash,updatedAt=new Date().toISOString();
  if(nextId!==id){
   const snapshot=await readUniversalGitHubAdminSnapshot(env);
   const duplicate=(snapshot.questions||[]).find((item:any)=>String(item.id)===nextId&&!item.deleted&&["draft","review","published"].includes(String(item.status)));
   const target=await universalStatusCall(env,"/record?id="+encodeURIComponent(nextId));
   if(duplicate||target.record&&!target.record.deleted)return respond(req,{success:false,message:"এই প্রশ্ন ও অপশন Universal DB-তে আগে থেকেই আছে। সম্ভাব্য ডুপ্লিকেট হিসেবে সংরক্ষণ করা হয়নি।"},409);
  }
  payload.id=nextId;payload.status=row.status;
  try{
   const priorStatusRecord=await ensureUniversalStatusRecord(env,id,prior,row.status as any,row.updated_at,actor.uid);
   if(priorStatusRecord?.record?.status==="published")return respond(req,{success:false,message:"প্রশ্নটি ইতিমধ্যে প্রকাশিত; Draft হিসেবে সম্পাদনা করা যাবে না।"},409);
   if(universalStatusPayloadIsStale(priorStatusRecord?.record,prior,row.updated_at,row.status))return respond(req,{success:false,message:"প্রশ্নটির নতুন সংস্করণ আছে। তালিকা রিফ্রেশ করে আবার সম্পাদনা করুন।"},409);
   const target=nextId===id?priorStatusRecord:await ensureUniversalStatusRecord(env,nextId,payload,row.status as any,updatedAt,actor.uid);
   await universalStatusCall(env,"/record","POST",{id:nextId,payload,status:row.status,mutationId:crypto.randomUUID(),expectedVersion:Number(target?.record?.version||0),updatedBy:actor.uid,syncD1:false});
   if(nextId!==id)await universalStatusCall(env,"/delete","POST",{id,mutationId:crypto.randomUUID(),expectedVersion:Number(priorStatusRecord?.record?.version||0),updatedBy:actor.uid,syncD1:false});
  }catch(error){console.error("Universal GitHub draft update failed",id,error);return respond(req,{success:false,message:"GitHub Status Store-এ সম্পাদনা সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।"},503)}
  return respond(req,{success:true,id:nextId,previousId:id,status:row.status,statusStore:"GitHub/Durable Object",githubSync:"queued"});
 }
 if(b.action==="setStatus"){
  const id=String(b.id||""),status=String(b.status||"");
  if(!/^q_[a-f0-9]{64}$/.test(id)||!["draft","review"].includes(status))return respond(req,{success:false,message:"প্রশ্নের ID বা অবস্থা সঠিক নয়।"},400);
  if(!env.UNIVERSAL_STATUS)return respond(req,{success:false,message:"GitHub Admin Status Store এখনো চালু হয়নি।"},503);
  const row=await readUniversalAdminQuestion(env,id,["draft","review"]);
  if(!row)return respond(req,{success:false,message:"প্রশ্নটি Draft/Review তালিকায় পাওয়া যায়নি।"},404);
  try{
   const current=await ensureUniversalStatusRecord(env,id,JSON.parse(row.payload_json),row.status as any,row.updated_at,actor.uid);
   if(current?.record?.status==="published")return respond(req,{success:false,message:"প্রকাশিত প্রশ্নের অবস্থা পরিবর্তন করা যাবে না।"},409);
   const saved=await writeUniversalQuestionStatus(env,id,status as "draft"|"review",actor.uid,Number(current?.record?.version||0));
   try{await universalStatusCall(env,"/status","POST",{id,status,mutationId:crypto.randomUUID(),expectedVersion:Number(current?.record?.version||0),updatedBy:actor.uid,syncD1:false,syncGitHub:false,syncFirebase:false})}catch(error){console.error("Universal status cache update deferred after GitHub commit",id,error)}
   return respond(req,{success:true,id,status,version:saved.version,statusStore:"GitHub question status snapshot",githubSync:"synced",d1Sync:"disabled"});
  }catch(error){console.error("Universal GitHub status update failed",id,error);return respond(req,{success:false,message:"GitHub-এ অবস্থা সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।"},503)}
 }
 if(b.action==="deleteDraft"){
  const id=String(b.id||"");
  if(!/^q_[a-f0-9]{64}$/.test(id))return respond(req,{success:false,message:"প্রশ্ন ID সঠিক নয়।"},400);
  if(!env.UNIVERSAL_STATUS)return respond(req,{success:false,message:"GitHub Admin Status Store এখনো চালু হয়নি।"},503);
  const row=await readUniversalAdminQuestion(env,id,["draft","review"]);
  if(!row)return respond(req,{success:false,message:"প্রশ্নটি Draft/Review তালিকায় নেই।"},404);
  try{
   const statusSnapshot=await readUniversalQuestionStatusSnapshotFromGitHub(env),prior=statusSnapshot.questionStatuses.find(x=>String(x.id)===id);
   const priorStatus=prior?.status==="review"?"review":"draft";
   if(prior&&(prior.status==="published"||prior.status==="deleted"))return respond(req,{success:false,message:"প্রশ্নটি Draft/Review অবস্থায় নেই।"},409);
   const existing=await readUniversalQuestionDeletionSnapshotFromGitHub(env);
   const alreadyDeleted=existing.questionDeletions.some(x=>String(x.id)===id&&x.deleted===true);
   await recordUniversalQuestionDeletes(env,[{id,priorStatus,deletedBy:actor.uid}]);
   return respond(req,{success:true,id,deleted:true,alreadyDeleted,statusStore:"GitHub Question Deletions + Status JSON",lifecycleStatusUnchanged:false});
  }catch(error){console.error("Universal GitHub draft delete failed",id,error);return respond(req,{success:false,message:"GitHub deletion registry write/যাচাই করা যায়নি।"},503)}
 }
 if(b.action==="verifyDraft"){
  const id=String(b.id||"");
  if(!/^q_[a-f0-9]{64}$/.test(id))return respond(req,{success:false,message:"প্রশ্ন ID সঠিক নয়।"},400);
  if(!env.UNIVERSAL_STATUS)return respond(req,{success:false,message:"GitHub Admin Status Store এখনো চালু হয়নি।"},503);
  const row=await readUniversalAdminQuestion(env,id,["draft","review"]);
  if(!row)return respond(req,{success:false,message:"Draft/Review প্রশ্নটি পাওয়া যায়নি।"},404);
  let payload:any;try{payload=JSON.parse(row.payload_json)}catch{return respond(req,{success:false,message:"প্রশ্নের তথ্য পড়া যাচ্ছে না।"},422)}
  const options=payload?.options||{},mapped=mapUniversalQuestionForStudent(id,payload);
  if(!mapped.question.trim()||!mapped.subjectId.trim()||!mapped.chapter.trim()||!["A","B","C","D"].includes(String(payload?.answer||""))||!["A","B","C","D"].every(k=>String(options[k]||"").trim()))return respond(req,{success:false,message:"মানব যাচাইয়ের আগে প্রশ্ন, বিষয়, অধ্যায়, চারটি অপশন ও সঠিক উত্তর পূরণ করুন।"},422);
  payload.subjectName=String(payload.subjectName||mapped.subjectName);payload.chapter=String(payload.chapter||"");
  payload.verificationStatus="verified";payload.verifiedBy=actor.uid;payload.verifiedAt=new Date().toISOString();payload.reviewedBy=actor.uid;payload.reviewedAt=payload.verifiedAt;
  try{
   const current=await ensureUniversalStatusRecord(env,id,JSON.parse(row.payload_json),row.status as any,row.updated_at,actor.uid);
   if(current?.record?.status==="published")return respond(req,{success:false,message:"প্রশ্নটি প্রকাশিত; Draft verification ব্যবহার করা যাবে না।"},409);
   if(universalStatusPayloadIsStale(current?.record,JSON.parse(row.payload_json),row.updated_at,row.status))return respond(req,{success:false,message:"প্রশ্নটির নতুন সংস্করণ আছে। রিফ্রেশ করে আবার যাচাই করুন।"},409);
   await universalStatusCall(env,"/record","POST",{id,payload,status:row.status,mutationId:crypto.randomUUID(),expectedVersion:Number(current?.record?.version||0),updatedBy:actor.uid,syncD1:false});
  }catch(error){console.error("Universal GitHub draft verification failed",id,error);return respond(req,{success:false,message:"GitHub Status Store-এ যাচাইয়ের তথ্য সংরক্ষণ করা যায়নি।"},503)}
  return respond(req,{success:true,id,verificationStatus:"verified",statusStore:"GitHub/Durable Object",githubSync:"queued"});
 }
 if(b.action==="verifyPublished"){
  const id=String(b.id||"");
  if(!/^q_[a-f0-9]{64}$/.test(id))return respond(req,{success:false,message:"প্রশ্ন ID সঠিক নয়।"},400);
  const row=await readUniversalAdminQuestion(env,id,["published"]);
  if(!row)return respond(req,{success:false,message:"প্রকাশিত প্রশ্নটি পাওয়া যায়নি।"},404);
  let payload:any;try{payload=JSON.parse(row.payload_json)}catch{return respond(req,{success:false,message:"প্রশ্নের তথ্য পড়া যাচ্ছে না।"},422)}
  const options=payload?.options||{};
  const mapped=mapUniversalQuestionForStudent(id,payload);
  if(!mapped.question.trim()||!mapped.subjectId.trim()||!mapped.chapter.trim()||!["A","B","C","D"].includes(String(payload?.answer||""))||!["A","B","C","D"].every(k=>String(options[k]||"").trim()))return respond(req,{success:false,message:"মানব যাচাইয়ের আগে প্রশ্ন, বিষয়, অধ্যায়, চারটি অপশন ও সঠিক উত্তর পূরণ করুন।"},422);
  payload.subjectName=String(payload.subjectName||mapped.subjectName);
  payload.chapter=String(payload.chapter||"");
  payload.verificationStatus="verified";payload.verifiedBy=actor.uid;payload.verifiedAt=new Date().toISOString();payload.reviewedBy=actor.uid;payload.reviewedAt=payload.verifiedAt;
  let updatedAt=payload.verifiedAt;
  if(env.UNIVERSAL_STATUS){
   try{
    const current=await ensureUniversalStatusRecord(env,id,JSON.parse(row.payload_json),"published",row.updated_at,actor.uid);
    if(universalStatusPayloadIsStale(current?.record,JSON.parse(row.payload_json),row.updated_at,"published"))return respond(req,{success:false,message:"Status Store-এ প্রশ্নটির নতুন সংস্করণ আছে। তালিকা রিফ্রেশ করে আবার যাচাই করুন।"},409);
    const saved=await universalStatusCall(env,"/record","POST",{id,payload,status:"published",mutationId:crypto.randomUUID(),expectedVersion:Number(current?.record?.version||0),updatedBy:actor.uid,syncD1:false});
    updatedAt=String(saved.record.updatedAt||updatedAt);
   }catch(error){
    console.error("Universal published verification status-store update failed",id,error);
    return respond(req,{success:false,message:"Status Store-এ যাচাইয়ের তথ্য সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।"},503);
   }
  }
  try{
   const saved=await writeUniversalQuestionStatus(env,id,"published",actor.uid,Number(row.version||0));
   updatedAt=String(saved.updatedAt||updatedAt);
  }catch(error){console.error("Universal published verification GitHub write failed",id,error);return respond(req,{success:false,message:"GitHub-এ যাচাইয়ের তথ্য সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।"},503)}
  let firebaseSync:any={status:"pending"};
  try{firebaseSync=await syncUniversalPublishedToFirebase(env,1)}catch(error){console.error("Universal Firebase sync deferred",id,error);firebaseSync={status:"pending",message:error instanceof Error?error.message:String(error)}}
  return respond(req,{success:true,id,verificationStatus:"verified",statusStoreSync:env.UNIVERSAL_STATUS?"synced":"not_configured",firebaseSync});
 }

 if(b.action==="publishDraftBulk"){
  const ids=Array.isArray(b.ids)?[...new Set(b.ids.map((x:any)=>String(x)))]:[];
  if(!ids.length||ids.length>100||ids.some(id=>!/^q_[a-f0-9]{64}$/.test(id)))return respond(req,{success:false,message:"১–১০০টি সঠিক Question ID দিন।"},400);
  let lookup:any,deletions:any;
  try{[lookup,deletions]=await Promise.all([validatePublishShardRecords(env,ids),readUniversalQuestionDeletionSnapshotFromGitHub(env)]);}
  catch(error){console.error("Bulk publish shard/deletion read failed",error);return respond(req,{success:false,message:"GitHub Draft Shard বা Delete Registry পড়া যায়নি। কোনো প্রশ্ন প্রকাশ করা হয়নি। আবার চেষ্টা করুন।"},503);}
  const deleted=new Set((deletions.questionDeletions||[]).filter((x:any)=>x.deleted).map((x:any)=>String(x.id)));
  const exam=String(b.publishExamName||"").trim(),ready:any[]=[],failed:any[]=[];
  for(const id of ids){
   const record=lookup.records.get(id);
   if(deleted.has(id)){failed.push({id,message:"প্রশ্নটি Deleted; আগে Restore করুন।"});continue;}
   if(!record||record.deleted||!["draft","review","published"].includes(String(record.status))){failed.push({id,message:"সংশ্লিষ্ট Shard-এ প্রকাশযোগ্য প্রশ্ন পাওয়া যায়নি।"});continue;}
   const p=record.payload||{},opts=p.options||{};
   if((!String(p.question||p.questionText||"").trim()&&!(Array.isArray(p.questionImages)&&p.questionImages.some(Boolean)))||!String(p.subjectId||"").trim()||!["A","B","C","D"].includes(String(p.answer||""))||!["A","B","C","D"].every(k=>String(opts[k]||"").trim())){failed.push({id,message:"প্রশ্ন, বিষয়, অপশন বা উত্তর অসম্পূর্ণ।"});continue;}
   const matches=(Array.isArray(p.examHistory)?p.examHistory:[]).filter((h:any)=>{const e=h.exam||{};return exam&&String(e.title||e.name||h.examTitle||h.examName||h.examSlug||"").trim()===exam});
   if(exam&&matches.length!==1){failed.push({id,message:"নির্বাচিত পরীক্ষার নির্দিষ্ট Exam History পাওয়া যায়নি।"});continue;}
   const h=matches[0],e=h?.exam||{};
   ready.push({id,...(h?{publishedExam:{name:exam,year:String(e.year||h.year||""),stage:String(e.stage||h.stage||""),set:String(e.set||e.set_code||h.set||h.setCode||""),categoryId:String(e.categoryId||h.institutionId||(/bcs|বিসিএস/i.test(exam)?"bcs":"other")),date:String(e.date||h.examDate||h.date||"")}}:{})});
  }
  if(!ready.length)return respond(req,{success:true,published:[],failed,shardCount:lookup.shardCount});
  try{
   const verified=await writePublishedStatusBatch(env,ready,actor.uid);
   return respond(req,{success:true,published:verified.map(x=>({id:x?.id,status:x?.status,version:x?.version})),failed,shardCount:lookup.shardCount});
  }catch(error){console.error("Bulk GitHub status write/readback failed",error);return respond(req,{success:false,message:"GitHub Batch Status Write বা Read-back যাচাই সম্পন্ন হয়নি। তালিকা রিফ্রেশ করে আবার চেষ্টা করুন।"},503);}
 }
 if(b.action==="publishDraft"){
  const id=String(b.id||"");
  if(!/^q_[a-f0-9]{64}$/.test(id))return respond(req,{success:false,message:"প্রশ্নের ID সঠিক নয়।"},400);
  // A question deleted from MCQ Management remains available here for an
  // explicit restore-and-publish action using the same Question ID.
  try{
   const deletions=await readUniversalQuestionDeletionSnapshotFromGitHub(env);
   if((deletions.questionDeletions||[]).some((item:any)=>String(item.id)===id&&item.deleted===true)){
    await restoreUniversalQuestionDeletion(env,id,actor.uid);
   }
  }catch(error){
   console.error("Universal deleted Draft restore before publish failed",id,error);
   return respond(req,{success:false,message:"প্রশ্নটি Publish করার আগে Delete অবস্থা ফিরিয়ে আনা যায়নি। আবার চেষ্টা করুন।"},503);
  }
  // GitHub Master Dataset + its compact status snapshot remain authoritative.
  let masterRecord:any=null,currentRecord:any=null;
  try{
   const master=await readUniversalGitHubAdminSnapshot(env);
   if(!master.sourceMissing&&Array.isArray(master.questions))masterRecord=(master.questions||[]).find((item:any)=>String(item.id)===id)||null;
  }catch(error){
   console.error("Universal publish GitHub master read failed",id,error);
   return respond(req,{success:false,message:"GitHub Master Dataset থেকে Draft প্রশ্নটি পড়া যায়নি। আবার চেষ্টা করুন।"},503);
  }
  if(!masterRecord||masterRecord.deleted||!["draft","review"].includes(String(masterRecord.status))){
   return respond(req,{success:false,message:"GitHub Master Dataset-এ Draft প্রশ্নটি পাওয়া যায়নি; তালিকা রিফ্রেশ করুন।"},404);
  }
  let payload:any=masterRecord.payload??{};
  try{payload=JSON.parse(JSON.stringify(payload))}catch{return respond(req,{success:false,message:"প্রশ্নের তথ্য পড়া যাচ্ছে না।"},422)}
  // GitHub question-status JSON is authoritative. Durable Object is a cache/mirror,
  // so a missing or stale DO record must never block a valid GitHub publication.
  const currentVersion=0;
  const options=payload?.options||{};
  const hasQuestionText=!!String(payload?.question||payload?.questionText||"").trim(),hasQuestionImage=Array.isArray(payload?.questionImages)&&payload.questionImages.some((image:any)=>String(image||"").trim());
  if((!hasQuestionText&&!hasQuestionImage)||!String(payload?.subjectId||"").trim()||!["A","B","C","D"].includes(String(payload?.answer||""))||!["A","B","C","D"].every(k=>String(options[k]||"").trim())){
   return respond(req,{success:false,message:"প্রশ্ন, বিষয়, চারটি অপশন ও সঠিক উত্তর যাচাই না হওয়া পর্যন্ত প্রকাশ করা যাবে না।"},422);
  }
  const requestedExam=String(b.publishExamName||"").trim();
  const history=Array.isArray(payload.examHistory)?payload.examHistory:[];
  const matches=history.filter((h:any)=>{const e=h.exam||{};return requestedExam&&String(e.title||e.name||h.examTitle||h.examName||h.examSlug||"").trim()===requestedExam});
  if(requestedExam&&matches.length!==1)return respond(req,{success:false,message:"নির্বাচিত পরীক্ষার সঙ্গে এই প্রশ্নের একটি নির্দিষ্ট Exam History পাওয়া যায়নি; প্রকাশ বন্ধ করা হয়েছে।"},422);
  const h=matches.length===1?matches[0]:null,e=h?.exam||{};
  const publishedExam=h?{name:requestedExam,year:String(e.year||h.year||""),stage:String(e.stage||h.stage||""),set:String(e.set||e.set_code||h.set||h.setCode||""),categoryId:String(e.categoryId||h.institutionId||(/bcs|বিসিএস/i.test(requestedExam)?"bcs":"other")),date:String(e.date||h.examDate||h.date||"")}:undefined;
  let githubStatus:any;
  try{
   githubStatus=await writeUniversalQuestionStatus(env,id,"published",actor.uid,currentVersion,publishedExam);
   // Count this question as published only after reading the canonical GitHub file back.
   const verifiedSnapshot=await readUniversalQuestionStatusSnapshotFromGitHub(env);
   const verifiedRecord=(verifiedSnapshot.questionStatuses||[]).find(item=>String(item.id)===id);
   if(!verifiedRecord||verifiedRecord.status!=="published"||verifiedRecord.deleted===true)throw new Error("GITHUB_STATUS_READBACK_NOT_PUBLISHED");
   githubStatus=verifiedRecord;
  }catch(error){
   console.error("Universal direct GitHub publish/verification failed",id,error);
   return respond(req,{success:false,message:"GitHub-এ Publish সংরক্ষণ ও যাচাই সম্পন্ন হয়নি। সফল হিসেবে গণনা করা হয়নি; আবার চেষ্টা করুন।"},503);
  }
  if(env.UNIVERSAL_STATUS){
   try{
    const current=await universalStatusCall(env,"/record?id="+encodeURIComponent(id));
    await universalStatusCall(env,"/record","POST",{
     id,payload,status:"published",mutationId:crypto.randomUUID(),
     expectedVersion:Number(current.record?.version||0),updatedBy:actor.uid,
     syncD1:false,syncGitHub:false,syncFirebase:false
    });
   }catch(error){console.error("Universal DO cache update deferred after GitHub publish",id,error)}
  }
  return respond(req,{success:true,id,status:"published",statusStore:"GitHub question status snapshot",githubSync:"synced",d1Sync:"disabled",version:githubStatus.version});

 }
 if(b.action==="decide"){
  const reviewId=String(b.id||""),decision=String(b.decision||""),correctedQuestion=b.correctedQuestion||null;
  if(!/^r_[a-f0-9]{64}$/.test(reviewId)||!["approve","dismiss"].includes(decision))return respond(req,{success:false,message:"Review ID বা সিদ্ধান্ত সঠিক নয়।"},400);
  if(!env.UNIVERSAL_STATUS||!env.GITHUB_TOKEN)return respond(req,{success:false,message:"GitHub snapshot ও Durable Object sync configuration পাওয়া যায়নি।"},503);
  try{
   const sourceReviewSnapshot=await readUniversalGitHubReviewSnapshot();
   if(sourceReviewSnapshot.sourceMissing||!Array.isArray(sourceReviewSnapshot.reviewQueue))throw new Error("GITHUB_ADMIN_REVIEW_SNAPSHOT_MISSING");
   const sourceReview=(sourceReviewSnapshot.reviewQueue||[]).find((item:any)=>String(item.id)===reviewId);
   if(!sourceReview)throw new Error("GITHUB_REVIEW_ITEM_NOT_FOUND");
   await universalStatusCall(env,"/reviews/import","POST",{items:[{id:sourceReview.id,batch_id:sourceReview.batchId||sourceReview.batch_id||"",question_id:sourceReview.questionId||sourceReview.question_id||null,source:sourceReview.source||{},payload:sourceReview.payload||{},reasons:Array.isArray(sourceReview.reasons)?sourceReview.reasons:[],status:sourceReview.status||"open",created_at:sourceReview.createdAt||sourceReview.created_at||"",updated_at:sourceReview.updatedAt||sourceReview.updated_at||""}],complete:false});
   let questionId:string|null=null,verifiedQuestion:any=null;
   if(decision==="approve"){
    const options=correctedQuestion?.options||{};
    if(!correctedQuestion||typeof correctedQuestion!=="object"||!String(correctedQuestion.question||"").trim()||!String(correctedQuestion.subjectId||"").trim()||!["A","B","C","D"].includes(String(correctedQuestion.answer||""))||!["A","B","C","D"].every(k=>String(options[k]||"").trim()))return respond(req,{success:false,message:"প্রশ্ন, বিষয়, চারটি অপশন ও সঠিক উত্তর যাচাই করুন।"},422);
    const normalized=(value:string)=>String(value).normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
    const sortedOptions=["A","B","C","D"].map(k=>normalized(options[k])).sort();
    questionId="q_"+await hash(JSON.stringify([normalized(correctedQuestion.question),sortedOptions]));
    const now=new Date().toISOString();
    verifiedQuestion={...correctedQuestion,id:questionId,status:"draft",verificationStatus:"verified",verifiedAt:now,verifiedBy:actor.uid,reviewedAt:now,reviewedBy:actor.uid};
   }
   const saved=await universalStatusCall(env,"/reviews/decision","POST",{id:reviewId,mutationId:crypto.randomUUID(),decision,reviewerId:actor.uid,questionId,correctedQuestion:verifiedQuestion});
   let reviewSync:any={processed:0,synced:0,failed:0},questionSync:any={processed:0,synced:0,failed:0};
   for(let page=0;page<20;page++){reviewSync=await syncUniversalReviewGitHubOutbox(env,100);if(reviewSync.failed||!reviewSync.processed)break}
   if(decision==="approve")for(let page=0;page<20;page++){questionSync=await syncUniversalStatusGitHubOutbox(env,100);if(questionSync.failed||!questionSync.processed)break}
   if(decision==="approve"&&questionId){
    const [deletionSnapshot,statusSnapshot]=await Promise.all([readUniversalQuestionDeletionSnapshotFromGitHub(env),readUniversalQuestionStatusSnapshotFromGitHub(env)]);
    const wasDeleted=deletionSnapshot.questionDeletions.some(item=>String(item.id)===questionId&&item.deleted===true)||statusSnapshot.questionStatuses.some(item=>String(item.id)===questionId&&item.status==="deleted");
    if(wasDeleted){
     // Approval of a question whose ID was previously deleted is an explicit
     // restore: keep the same ID, clear the deletion registry, and return it as Draft.
     await restoreUniversalQuestionDeletion(env,questionId,actor.uid);
    }
   }
   const reviewSnapshot=await readUniversalGitHubReviewSnapshot();
   const reviewRecord=(reviewSnapshot.reviewQueue||[]).find((item:any)=>String(item.id)===reviewId);
   if(!reviewRecord||String(reviewRecord.status)!==(decision==="approve"?"resolved":"dismissed"))throw new Error("GITHUB_REVIEW_DECISION_READBACK_FAILED");
   if(decision==="approve"){
    universalAdminSnapshotCache=null;
    const questionSnapshot=await readUniversalGitHubAdminSnapshot(env);
    verifiedQuestion=(questionSnapshot.questions||[]).find((item:any)=>String(item.id)===questionId);
    if(!verifiedQuestion||verifiedQuestion.deleted||String(verifiedQuestion.status)!=="draft"||verifiedQuestion.payload?.verificationStatus!=="verified")throw new Error("GITHUB_APPROVED_DRAFT_READBACK_FAILED");
   }
   return respond(req,{success:true,id:reviewId,status:saved.status,questionId,source:"github-json",statusStore:"Durable Object + GitHub JSON",githubSync:"synced",questionAddedToAdminDataset:decision==="approve"&&!!questionId,reviewSync,questionSync});
  }catch(error){
   console.error("GitHub/DO Review decision failed",reviewId,error);
   return respond(req,{success:false,message:"সিদ্ধান্ত Durable Object-এ সংরক্ষণ বা GitHub JSON-এ যাচাই সম্পন্ন হয়নি। Sync queue-তে থাকলে স্বয়ংক্রিয়ভাবে আবার চেষ্টা হবে। আবার তালিকা রিফ্রেশ করুন।"},503);
  }
 }
 if(b.action==="syncStatus"){
  const [firebaseState,questionStatuses,reviewGitHubState]=await Promise.all([
   env.UNIVERSAL_STATUS?universalStatusCall(env,"/firebase-outbox/status"):Promise.resolve({counts:{pending:0,failed:0},issues:[],backfillComplete:false}),
   readUniversalQuestionStatusSnapshot(),
   env.UNIVERSAL_STATUS?universalStatusCall(env,"/github-review-outbox/status"):Promise.resolve({counts:{pending:0,retry:0},issues:[],total:0})
  ]);
  const questionStatusCounts:Record<string,number>={draft:0,review:0,published:0,deleted:0};
  for(const item of questionStatuses.questionStatuses||[])questionStatusCounts[item.status]=(questionStatusCounts[item.status]||0)+1;
  const statusStore:any={configured:true,source:"GitHub question status snapshot",pendingD1Mirror:0,d1Mirror:"disabled"};
  const githubSync={source:"GitHub direct write",counts:{pending:0,synced:questionStatuses.questionStatuses.length,retry:0,failed:0},questionStatusCounts,backfillComplete:true,issues:[]};
  const firebaseSync={counts:firebaseState.counts||{pending:0,failed:0},issues:(firebaseState.issues||[]).map((x:any)=>({...x,error:safeSyncError(x.error||"")})),source:"Durable Object outbox",backfillComplete:firebaseState.backfillComplete===true};
  const reviewGitHubSync={counts:reviewGitHubState.counts||{pending:0,retry:0},issues:(reviewGitHubState.issues||[]).map((x:any)=>({...x,error:safeSyncError(x.error||"")})),total:Number(reviewGitHubState.total||0)};
  return respond(req,{success:true,counts:firebaseSync.counts,firebaseSync,statusStore,githubSync,reviewGitHubSync});
 }
 if(b.action==="retryStatusMirror"||b.action==="retryGitHubSync"){
  return respond(req,{success:true,disabled:true,processed:0,synced:0,statusStore:"GitHub direct",d1Sync:"disabled",message:"MCQ Status সরাসরি GitHub-এ সংরক্ষিত হয়; পুরোনো D1 Sync Queue ব্যবহার করা হয় না।"});
 }
 if(b.action==="retryReviewGitHubSync"){
  if(!env.UNIVERSAL_STATUS)return respond(req,{success:false,message:"Review Queue Sync Store চালু নেই।"},503);
  const retry=await universalStatusCall(env,"/github-review-outbox/retry","POST",b.id?{id:String(b.id)}:{});
  // A clean Pending item has retried=0 too; always drain the outbox after
  // resetting failed entries so the manual action also processes first attempts.
  const result=await syncUniversalReviewGitHubOutbox(env,Math.min(100,Number(retry.retried)||25));
  return respond(req,{success:true,...result,retried:Number(retry.retried||0)});
 }
 if(b.action==="retryFirebaseSync"){
  const id=String(b.id||"");
  if(id&&!/^q_[a-f0-9]{64}$/.test(id))return respond(req,{success:false,message:"প্রশ্ন ID সঠিক নয়।"},400);
  if(!env.UNIVERSAL_STATUS)return respond(req,{success:false,message:"Firebase Sync Queue চালু নেই।"},503);
  const retry=await universalStatusCall(env,"/firebase-outbox/retry","POST",id?{id}:{});
  if(!Number(retry.retried||0))return respond(req,{success:false,message:"Retry করার মতো Failed Firebase Sync পাওয়া যায়নি।"},409);
  const result=await syncUniversalPublishedToFirebase(env,id?1:25);
  return respond(req,{success:true,...result,retried:retry.retried});
 }
 return respond(req,{success:false,message:"অনুরোধের ধরন সঠিক নয়।"},400);
}

async function paymentRequest(req:Request,env:Env){
 const idToken=bearerToken(req.headers.get("Authorization")||"");if(!idToken)return respond(req,{success:false,message:"লগইন প্রয়োজন।"},401);
 const actor=await firebaseUser(env,idToken);if(!actor)return respond(req,{success:false,message:"সেশন মেয়াদোত্তীর্ণ।"},401);
 const b=await body(req),sa=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT||"{}") as any,base="https://firestore.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/databases/(default)/documents",access=await admin(env),headers={authorization:"Bearer "+access,"content-type":"application/json"};
 const url=(p:string)=>base+"/"+p,get=async(p:string)=>{let x:Response;try{x=await fetch(url(p),{headers})}catch{throw Error("PAYMENT_READ_FAILED:NETWORK")}if(x.status===404)return null;if(!x.ok)throw Error("PAYMENT_READ_FAILED:"+x.status);return await x.json() as any},patch=async(p:string,fields:any,mask:string[],exists?:boolean)=>fetch(url(p)+"?"+mask.map(x=>"updateMask.fieldPaths="+encodeURIComponent(x)).join("&")+(exists===undefined?"":"&currentDocument.exists="+exists),{method:"PATCH",headers,body:JSON.stringify({fields})});
 await ensureContentSchema(env);
 const cacheSettings=async(fields:any)=>{await env.CONTENT_DB.prepare("INSERT INTO app_config_cache(document_id,payload_json,updated_at) VALUES(?,?,?) ON CONFLICT(document_id) DO UPDATE SET payload_json=excluded.payload_json,updated_at=excluded.updated_at").bind("paymentSettings",JSON.stringify(fields),new Date().toISOString()).run()};
 const readSettings=async()=>{try{const doc=await get("appConfig/paymentSettings");if(doc?.fields){try{await cacheSettings(doc.fields)}catch(error){console.error("APP_CONFIG_CACHE_WRITE_FAILED",error instanceof Error?error.message:String(error))}}return doc}catch(error){const message=error instanceof Error?error.message:"";if(!/^PAYMENT_READ_FAILED:(NETWORK|429|500|502|503|504)$/.test(message))throw error;const row=await env.CONTENT_DB.prepare("SELECT payload_json FROM app_config_cache WHERE document_id=?").bind("paymentSettings").first<{payload_json:string}>();if(!row)throw error;return {fields:JSON.parse(row.payload_json),source:"cloudflare-d1-fallback"}}};
 const root=actor.admin===true&&actor.email==="mainul.ru.ac.bd@gmail.com",action=String(b.action||"");
 if(action==="submit"){
  const method=String(b.method||""),sender=String(b.sender||"").trim(),tx=String(b.transactionId||"").trim().toUpperCase(),amount=Number(b.amount),planId=String(b.planId||"").trim();
  if(!["bkash","nagad","bank"].includes(method)||sender.length<6||sender.length>40||!/^[A-Z0-9-]{6,80}$/.test(tx)||!Number.isFinite(amount)||amount<=0||amount>1000000||!planId||planId.length>80)return respond(req,{success:false,message:"পেমেন্টের তথ্য সঠিকভাবে পূরণ করুন।"},400);
  const settings=await readSettings(),sf=settings?.fields||{},planValues=sf.plans?.arrayValue?.values||[],accountValues=sf.accounts?.arrayValue?.values||[];
  const plans=planValues.map((v:any)=>{const x=v.mapValue?.fields||{};return{id:x.id?.stringValue||"",price:Number(x.price?.doubleValue??x.price?.integerValue??0),active:x.active?.booleanValue!==false}});
  const accounts=accountValues.map((v:any)=>{const x=v.mapValue?.fields||{};return{method:x.method?.stringValue||"",number:x.number?.stringValue||""}});
  const selected=plans.find((p:any)=>p.id===planId&&p.active),receiver=accounts.find((x:any)=>x.method===method&&x.number);
  if(!selected||Math.abs(selected.price-amount)>0.001||!receiver)return respond(req,{success:false,message:"নির্বাচিত প্ল্যান, নির্ধারিত মূল্য বা পেমেন্ট মাধ্যমের তথ্য মিলছে না। Admin-এর সঙ্গে যোগাযোগ করুন।"},400);
  const id=await hash("chakriq-payment:"+tx),fields={uid:{stringValue:actor.uid},email:{stringValue:actor.email},method:{stringValue:method},sender:{stringValue:sender},transactionId:{stringValue:tx},amount:{doubleValue:amount},planId:{stringValue:planId},planName:{stringValue:String((planValues.find((v:any)=>v.mapValue?.fields?.id?.stringValue===planId)?.mapValue?.fields?.name?.stringValue)||planId)},durationDays:{integerValue:Number((planValues.find((v:any)=>v.mapValue?.fields?.id?.stringValue===planId)?.mapValue?.fields?.durationDays?.integerValue)||30)},status:{stringValue:"pending"},createdAt:{timestampValue:new Date().toISOString()}};
  const x=await fetch(url("manualPayments/"+id)+"?currentDocument.exists=false",{method:"PATCH",headers,body:JSON.stringify({fields})});
  if(!x.ok)return respond(req,{success:false,message:x.status===409||x.status===400?"এই Transaction ID আগে জমা হয়েছে অথবা ব্যবহৃত।":"পেমেন্ট অনুরোধ সংরক্ষণ করা যায়নি।"},x.status===409||x.status===400?409:502);
  return respond(req,{success:true,status:"pending",message:"পেমেন্ট যাচাইয়ের জন্য জমা হয়েছে।"});
 }
 const readPayments=async()=>{const x=await fetch(url("manualPayments")+"?pageSize=100",{headers});if(!x.ok)throw Error("PAYMENT_LIST_FAILED");const d=await x.json() as any;return(d.documents||[]).map((z:any)=>({id:z.name.split("/").pop(),...Object.fromEntries(Object.entries(z.fields||{}).map(([k,v]:any)=>[k,v.stringValue??v.doubleValue??v.integerValue??v.timestampValue]))}));};
 if(action==="mine"){const items=(await readPayments()).filter((x:any)=>x.uid===actor.uid).sort((x:any,y:any)=>String(y.createdAt).localeCompare(String(x.createdAt)));return respond(req,{success:true,payments:items});}
 if(action==="entitlements"){const active=await premiumState(env,actor.uid),policy=await featurePolicy(env),day=new Date().toISOString().slice(0,10),row=await env.OTP_DB.prepare("SELECT used FROM mcq_daily_usage WHERE uid=? AND usage_day=?").bind(actor.uid,day).first<{used:number}>();return respond(req,{success:true,premium:active,dailyMcqLimit:policy.dailyMcqLimit,used:active?0:Number(row?.used||0),remaining:active?null:Math.max(0,policy.dailyMcqLimit-Number(row?.used||0)),freeTestIds:policy.freeTestIds,freePapersEnabled:policy.freePapersEnabled,adsEnabled:!active&&policy.adsEnabled,premiumCoursesEnabled:active&&policy.premiumCoursesEnabled});}
 if(action==="settings_get"){
  const d=await readSettings(),fields=d?.fields||{};
  const unpack=(arr:any)=>((arr?.arrayValue?.values)||[]).map((v:any)=>{const f=v.mapValue?.fields||{};return Object.fromEntries(Object.entries(f).map(([k,x]:any)=>[k,x.stringValue??x.doubleValue??x.integerValue??x.booleanValue]));});
  const policy=fields.featurePolicy?.mapValue?.fields||{},field=(key:string)=>policy[key]??fields[key];return respond(req,{success:true,settings:{plans:unpack(fields.plans),accounts:unpack(fields.accounts),featurePolicy:{dailyMcqLimit:Number(field("dailyMcqLimit")?.integerValue??field("dailyMcqLimit")?.doubleValue??20),freeTestIds:(field("freeTestIds")?.arrayValue?.values||[]).map((x:any)=>x.stringValue||""),freePapersEnabled:field("freePapersEnabled")?.booleanValue!==false,adsEnabled:field("adsEnabled")?.booleanValue!==false,premiumCoursesEnabled:field("premiumCoursesEnabled")?.booleanValue===true}}});
 }
 if(!root)return respond(req,{success:false,message:"শুধু Super Admin পেমেন্ট পরিচালনা করতে পারবেন।"},403);
 if(action==="list")return respond(req,{success:true,payments:(await readPayments()).sort((x:any,y:any)=>String(y.createdAt).localeCompare(String(x.createdAt)))});
 if(action==="decision"){
  const id=String(b.id||""),decision=String(b.decision||""),note=String(b.note||"").slice(0,500);
  if(!/^[a-f0-9]{64}$/.test(id)||!["approved","rejected"].includes(decision))return respond(req,{success:false,message:"সিদ্ধান্তের তথ্য সঠিক নয়।"},400);
  const path="manualPayments/"+id,doc=await get(path);if(!doc)return respond(req,{success:false,message:"পেমেন্ট পাওয়া যায়নি।"},404);
  const f=doc.fields||{},uid=f.uid?.stringValue||"";if(f.status?.stringValue!=="pending")return respond(req,{success:false,message:"এই পেমেন্টের সিদ্ধান্ত আগেই দেওয়া হয়েছে।"},409);
  const now=new Date().toISOString(),paymentFields={...f,status:{stringValue:decision},reviewedBy:{stringValue:actor.uid},reviewedAt:{timestampValue:now},reviewNote:{stringValue:note}};
  const writes:any[]=[{update:{name:base+"/manualPayments/"+id,fields:paymentFields},currentDocument:{updateTime:doc.updateTime}}];
  if(decision==="approved"){const days=Math.max(1,Math.min(3650,Number(f.durationDays?.integerValue||30))),expires=new Date(Date.now()+days*86400000).toISOString(),subName=base+"/users/"+encodeURIComponent(uid)+"/subscription/current",subFields={planId:f.planId||{stringValue:""},planName:f.planName||f.planId||{stringValue:""},status:{stringValue:"active"},paymentId:{stringValue:id},amount:f.amount||{doubleValue:0},activatedAt:{timestampValue:now},expiresAt:{timestampValue:expires},approvedBy:{stringValue:actor.uid}};writes.push({update:{name:subName,fields:subFields}});}
  const committed=await fetch("https://firestore.googleapis.com/v1/projects/"+encodeURIComponent(sa.project_id)+"/databases/(default)/documents:commit",{method:"POST",headers,body:JSON.stringify({writes})});
  if(!committed.ok){const detail=await committed.text().catch(()=> "");console.error("Payment decision transaction failed",committed.status,detail.slice(0,400));return respond(req,{success:false,message:"সিদ্ধান্ত সংরক্ষণ করা যায়নি। পেমেন্টের অবস্থা আবার রিফ্রেশ করুন।"},409);}
  const activated=decision==="approved";
  const audit=await fetch(url("adminAuditLogs/"+crypto.randomUUID()),{method:"PATCH",headers,body:JSON.stringify({fields:{actorUid:{stringValue:actor.uid},targetUid:{stringValue:uid},action:{stringValue:"payment_"+decision},paymentId:{stringValue:id},createdAt:{timestampValue:new Date().toISOString()},note:{stringValue:note}}})});
  if(!audit.ok)console.error("Payment audit write failed",audit.status);
  return respond(req,{success:true,status:decision,subscriptionActivated:activated,auditRecorded:audit.ok});
 }
 if(action==="settings_set"){
  const plans=Array.isArray(b.plans)?b.plans:[],accounts=Array.isArray(b.accounts)?b.accounts:[],policy=b.featurePolicy&&typeof b.featurePolicy==="object"?b.featurePolicy as any:{};if(!Number.isInteger(Number(policy.dailyMcqLimit??20))||Number(policy.dailyMcqLimit??20)<1||Number(policy.dailyMcqLimit??20)>10000||!Array.isArray(policy.freeTestIds??[])||(policy.freeTestIds??[]).length>500||(policy.freeTestIds??[]).some((x:any)=>typeof x!=="string"||x.length>150))return respond(req,{success:false,message:"Feature policy সঠিক নয়।"},400);if(plans.length>20||accounts.length>20||plans.some((p:any)=>!p||!/^[A-Za-z0-9_-]{1,80}$/.test(String(p.id||""))||!String(p.name||"").trim()||!Number.isFinite(Number(p.price))||Number(p.price)<=0||Number(p.price)>1000000||!Number.isInteger(Number(p.durationDays||30))||Number(p.durationDays||30)<1||Number(p.durationDays||30)>3650)||accounts.some((x:any)=>!x||!["bkash","nagad","bank"].includes(String(x.method||""))||!String(x.number||"").trim()||String(x.number).length>80))return respond(req,{success:false,message:"Plan বা গ্রহণকারী অ্যাকাউন্টের তথ্য সঠিক নয়।"},400);if(new Set(plans.map((p:any)=>String(p.id))).size!==plans.length)return respond(req,{success:false,message:"Plan ID আলাদা হতে হবে।"},400);
  const fields={plans:{arrayValue:{values:plans.map((p:any)=>({mapValue:{fields:{id:{stringValue:String(p.id||"").slice(0,80)},name:{stringValue:String(p.name||"").slice(0,100)},price:{doubleValue:Number(p.price)||0},durationDays:{integerValue:Number(p.durationDays)||30},active:{booleanValue:p.active!==false}}}}))}},accounts:{arrayValue:{values:accounts.map((v:any)=>({mapValue:{fields:{method:{stringValue:String(v.method||"").slice(0,20)},number:{stringValue:String(v.number||"").slice(0,80)},label:{stringValue:String(v.label||"").slice(0,100)}}}}))}},featurePolicy:{mapValue:{fields:{dailyMcqLimit:{integerValue:Number(policy.dailyMcqLimit??20)},freeTestIds:{arrayValue:{values:(policy.freeTestIds??[]).map((x:string)=>({stringValue:x}))}},freePapersEnabled:{booleanValue:policy.freePapersEnabled!==false},adsEnabled:{booleanValue:policy.adsEnabled!==false},premiumCoursesEnabled:{booleanValue:policy.premiumCoursesEnabled===true}}}},updatedAt:{timestampValue:new Date().toISOString()},updatedBy:{stringValue:actor.uid}};
  const x=await patch("appConfig/paymentSettings",fields,["plans","accounts","featurePolicy","updatedAt","updatedBy"]);if(!x.ok)return respond(req,{success:false,message:"সেটিংস সংরক্ষণ করা যায়নি।"},502);try{await cacheSettings(fields)}catch(error){console.error("APP_CONFIG_D1_MIRROR_DEFERRED",error instanceof Error?error.message:String(error))}return respond(req,{success:true});
 }
 return respond(req,{success:false,message:"অনুরোধের ধরন সঠিক নয়।"},400);
}

async function universalStatusDiagnosticsRequest(req:Request,env:Env){
 const idToken=bearerToken(req.headers.get("Authorization")||"");
 if(!idToken)return respond(req,{success:false,message:"প্রশাসনিক সেশন প্রয়োজন।"},401);
 const actor=await firebaseUser(env,idToken);
 if(!actor?.admin||!(actor.role==="super_admin"||actor.email==="mainul.ru.ac.bd@gmail.com"))return respond(req,{success:false,message:"শুধু Super Admin Status Store Diagnostics দেখতে পারবেন।"},403);
 if(!env.UNIVERSAL_STATUS)return respond(req,{success:false,message:"Durable Object binding চালু নেই।",configured:false},503);
 try{
  const [meta,replicas,outbox,githubOutbox,githubReviewOutbox,firebaseOutbox]=await Promise.all([
   universalStatusCall(env,"/meta"),
   universalStatusCall(env,"/replicas"),
   universalStatusCall(env,"/outbox?limit=100"),
   universalStatusCall(env,"/github-outbox?limit=100"),
   universalStatusCall(env,"/github-review-outbox?limit=100"),
   universalStatusCall(env,"/firebase-outbox/status")
  ]);
  const replicaCounts:Record<string,Record<string,number>>={};
  for(const item of replicas.items||[]){
   const store=String(item.store||"unknown"),status=String(item.status||"unknown");
   if(!replicaCounts[store])replicaCounts[store]={};
   replicaCounts[store][status]=(replicaCounts[store][status]||0)+1;
  }
  const url=new URL(req.url),include=url.searchParams.get("include");
  if(include==="live-fields"){
   const fieldAudit=(target:Record<string,{occurrences:number;types:Record<string,number>}>,path:string,value:any)=>{
    const type=value===null?"null":Array.isArray(value)?"array":typeof value;
    const item=target[path]||(target[path]={occurrences:0,types:{}});
    item.occurrences++;item.types[type]=(item.types[type]||0)+1;
    if(Array.isArray(value)){for(const child of value)fieldAudit(target,path+"[]",child)}
    else if(value&&typeof value==="object"){for(const [key,child] of Object.entries(value))fieldAudit(target,path+"."+key,child)}
   };
   const firestoreFieldAudit=(target:Record<string,{occurrences:number;types:Record<string,number>}>,path:string,value:any)=>{
    const type=value&&typeof value==="object"?Object.keys(value)[0]||"unknown":"unknown";
    const item=target[path]||(target[path]={occurrences:0,types:{}});
    item.occurrences++;item.types[type]=(item.types[type]||0)+1;
    if(type==="mapValue"){for(const [key,child] of Object.entries(value.mapValue?.fields||{}))firestoreFieldAudit(target,path+"."+key,child)}
    if(type==="arrayValue"){for(const child of value.arrayValue?.values||[])firestoreFieldAudit(target,path+"[]",child)}
   };
   const durableObject={recordCount:0,fields:{} as Record<string,{occurrences:number;types:Record<string,number>}>};
   let cursor="",pages=0;
   do{
    const page=await universalStatusCall(env,"/records?limit=1000&status=draft,review,published"+(cursor?"&after="+encodeURIComponent(cursor):""));
    if(!Array.isArray(page.items))throw new Error("DO_RECORD_EXPORT_INVALID");
    for(const record of page.items){durableObject.recordCount++;if(record.payload&&typeof record.payload==="object")fieldAudit(durableObject.fields,"payload",record.payload)}
    cursor=String(page.nextCursor||"");pages++;
    if(!page.hasMore)break;
    if(!cursor||pages>1000)throw new Error("DO_RECORD_EXPORT_PAGINATION_FAILED");
   }while(true);
   const access=await admin(env),serviceAccount=JSON.parse(env.FIREBASE_SERVICE_ACCOUNT) as any;
   const firebaseCollections:Record<string,any>={};
   for(const collection of ["questions","questionAnswers"]){
    const summary={documentCount:0,fields:{} as Record<string,{occurrences:number;types:Record<string,number>}>};
    let pageToken="",pageCount=0;
    do{
     const endpoint="https://firestore.googleapis.com/v1/projects/"+encodeURIComponent(serviceAccount.project_id)+"/databases/(default)/documents/"+collection+"?pageSize=1000"+(pageToken?"&pageToken="+encodeURIComponent(pageToken):"");
     const response=await fetch(endpoint,{headers:{authorization:"Bearer "+access}});
     if(!response.ok)throw new Error("FIRESTORE_FIELD_AUDIT_FAILED:"+collection+":"+response.status);
     const data=await response.json() as any;
     for(const document of data.documents||[]){
      summary.documentCount++;
      for(const [key,value] of Object.entries(document.fields||{}))firestoreFieldAudit(summary.fields,key,value);
     }
     pageToken=String(data.nextPageToken||"");pageCount++;
     if(!pageToken)break;
     if(pageCount>100)throw new Error("FIRESTORE_FIELD_AUDIT_PAGE_LIMIT:"+collection);
    }while(true);
    firebaseCollections[collection]=summary;
   }
   return respond(req,{success:true,source:"Read-only live field audit",exportedAt:new Date().toISOString(),durableObject,firebase:{projectId:serviceAccount.project_id,collections:firebaseCollections}});
  }
  const includeRecords=include==="records",includePublished=include==="published";
  let statusIndex:unknown=null,publishedOverlay:unknown=null;
  if(includeRecords){
   const rawLimit=Number(url.searchParams.get("limit")||1000),limit=Math.max(1,Math.min(1000,Number.isFinite(rawLimit)?rawLimit:1000));
   const after=String(url.searchParams.get("after")||"");
   statusIndex=await universalStatusCall(env,"/status-index?limit="+limit+"&after="+encodeURIComponent(after));
  }
  if(includePublished){
   const after=String(url.searchParams.get("after")||"");
   publishedOverlay=await universalStatusCall(env,"/published-overlay?after="+encodeURIComponent(after));
  }
  return respond(req,{success:true,configured:true,githubSnapshotConfigured:!!env.GITHUB_TOKEN,source:"Cloudflare Durable Object",...(includeRecords?{statusIndex}:{}),...(includePublished?{publishedOverlay}:{}),backfill:{complete:meta.backfillComplete===true,cursor:String(meta.backfillCursor||""),sequence:Number(meta.sequence||0)},records:{total:Number(meta.totalRecords||0),active:Number(meta.activeRecords||0),deleted:Number(meta.deletedRecords||0),draft:Number(meta.counts?.draft||0),review:Number(meta.counts?.review||0),published:Number(meta.counts?.published||0)},replicas:{total:(replicas.items||[]).length,counts:replicaCounts},pendingD1Mirror:{sampleCount:(outbox.items||[]).length,hasMore:outbox.hasMore===true,sampleLimit:100},pendingGitHubSnapshot:{sampleCount:(githubOutbox.items||[]).length,hasMore:githubOutbox.hasMore===true,sampleLimit:100},reviewQueue:{total:Number(meta.reviewQueue?.total||0),open:Number(meta.reviewQueue?.open||0),backfillComplete:meta.reviewQueue?.backfillComplete===true},pendingGitHubReviewSnapshot:{sampleCount:(githubReviewOutbox.items||[]).length,hasMore:githubReviewOutbox.hasMore===true,sampleLimit:100},pendingFirebaseMirror:{counts:firebaseOutbox.counts||{},failedSample:(firebaseOutbox.issues||[]).length,source:"Durable Object; D1 independent",backfillComplete:firebaseOutbox.backfillComplete===true}});
 }catch(error){
  console.error("UNIVERSAL_STATUS_DIAGNOSTICS_FAILED",error instanceof Error?error.message:String(error));
  return respond(req,{success:false,message:"Durable Object-এর Diagnostics পড়া যায়নি।"},503);
 }
}

export default {
 async scheduled(controller:any,env:Env,ctx:any){
  const cron=String(controller?.cron||"");
  // Cron expressions are split in wrangler.toml: minute sync, five-minute backfill, and 15-minute maintenance.
  // Isolate canonical question-status work from the larger 15-minute maintenance
  // run. Small independent batches avoid exhausting the Worker's 2-second CPU
  // budget while the legacy status queue is being drained.
  // Durable Object -> GitHub is the emergency snapshot path. Keep it independent
  // from every D1 schema check/read. Question-status and Review Queue snapshots
  // are separate GitHub files, so their writers no longer rewrite the same payload.
  if(env.UNIVERSAL_STATUS){
   ctx.waitUntil((async()=>{
    // GitHub is the only MCQ Admin source. Durable Objects provide short-lived
    // coordination/outbox delivery; no MCQ content or status is read from or
    // written to Cloudflare D1 by this scheduled workflow.
    try{const backfill=await backfillUniversalStatusStore(env,250);console.log("Scheduled GitHub question-status cache backfill",JSON.stringify(backfill))}
    catch(error){console.error("Scheduled GitHub question-status cache backfill deferred",error instanceof Error?error.message:String(error))}
    try{const rebuilt=await universalStatusCall(env,"/github-outbox/rebuild","POST",{limit:250});console.log("Scheduled GitHub snapshot outbox rebuild",JSON.stringify(rebuilt))}catch(error){console.error("Scheduled GitHub snapshot outbox rebuild deferred",error instanceof Error?error.message:String(error))}
    const questions=await syncUniversalStatusGitHubOutbox(env,25);
    try{const backfill=await backfillUniversalReviewQueue(env,250);console.log("Scheduled GitHub Review queue cache backfill",JSON.stringify(backfill))}
    catch(error){console.error("Scheduled GitHub Review queue cache backfill deferred",error instanceof Error?error.message:String(error))}
    const reviews=await syncUniversalReviewGitHubOutbox(env,25);
    console.log("Scheduled GitHub snapshot sync completed",JSON.stringify({questions,reviews}));
   })().catch(error=>console.error("Scheduled GitHub snapshot sync failed",error instanceof Error?error.message:String(error))));
  }
  ctx.waitUntil(syncUniversalPublishedToFirebase(env,25).catch(error=>console.error("Scheduled Universal-to-Firebase sync deferred",error instanceof Error?error.message:String(error))));
 },
 async fetch(req:Request,env:Env){const u=new URL(req.url);if(req.method==="OPTIONS"){const origin=req.headers.get("Origin");return origin&&ALLOWED_ORIGINS.includes(origin)?respond(req,{success:true}):out({success:false,error:"ORIGIN_NOT_ALLOWED"},403);}const origin=req.headers.get("Origin");if(origin&&!ALLOWED_ORIGINS.includes(origin))return respond(req,{success:false,error:"ORIGIN_NOT_ALLOWED"},403);if(req.method==="GET"&&u.pathname==="/health")return respond(req,{success:true,service:"chakriq-auth-otp",environment:env.APP_ENV||"development",status:"running",passwordReset:"email-otp"});if(req.method==="GET"&&u.pathname==="/admin/universal-status/diagnostics")return await universalStatusDiagnosticsRequest(req,env);const route=u.pathname==="/auth/password-reset/send-otp"?"send":u.pathname==="/auth/password-reset/verify-otp"?"verify":u.pathname==="/auth/password-reset/complete"?"complete":u.pathname==="/questions/check-answer"?"answer":u.pathname==="/questions/answer-key"?"answerkey":u.pathname==="/practice/history"?"history":u.pathname==="/bookmarks"?"bookmarks":u.pathname==="/progress"?"progress":u.pathname==="/progress/recover"?"progressrecover":u.pathname==="/progress/recovery-report"?"progressrecoveryreport":u.pathname==="/admin/dashboard/progress-recovery"?"dashprogressrecovery":u.pathname==="/admin/dashboard/progress-recovery/conflicts"?"dashprogressrecoveryconflicts":u.pathname==="/content/public-list"?"publiclist":u.pathname==="/questions/list"?"questionlist":u.pathname==="/tests/start"?"teststart":u.pathname==="/tests/submit"?"test":u.pathname==="/questions/smart-import"?"import":u.pathname==="/content/sync"?"content":u.pathname==="/admin/dashboard/stats"?"dashstats":u.pathname==="/admin/dashboard/sync"?"dashsync":u.pathname==="/admin/dashboard/backfill"?"dashbackfill":u.pathname==="/admin/students"?"students":u.pathname==="/admin/roles"?"roles":u.pathname==="/payments"?"payments":u.pathname==="/admin/universal-review"?"universalreview":u.pathname==="/admin/bangla-topic-review"?"banglatopicreview":null;if(req.method!=="POST"||!route)return respond(req,{success:false,error:"NOT_FOUND"},404);try{let withinRateLimit=true;try{withinRateLimit=await limited(req,env,route==="send"?"send":route==="verify"?"verify":route==="questionlist"?"questionlist":route==="content"||route==="publiclist"||route==="universalreview"||route==="banglatopicreview"?"content":route==="import"?"import":"answer")}catch(error){if(route!=="universalreview")throw error;console.error("UNIVERSAL_ADMIN_RATE_LIMIT_STORE_UNAVAILABLE; continuing with Firebase authentication and role authorization",error instanceof Error?error.message:String(error))}if(!withinRateLimit)return respond(req,{success:false,message:"Too many requests. Please wait and try again."},429);if(route==="send")return await sendOtp(req,env);if(route==="verify")return await verifyOtp(req,env);if(route==="answer")return await checkAnswer(req,env);if(route==="answerkey")return await questionAnswerKeyRequest(req,env);if(route==="history")return await practiceHistoryRequest(req,env);if(route==="bookmarks")return await studentBookmarksRequest(req,env);if(route==="progress")return await studentProgressRequest(req,env);if(route==="progressrecover")return await recoverStudentProgressRequest(req,env);if(route==="progressrecoveryreport")return await studentProgressRecoveryReportRequest(req,env);if(route==="dashprogressrecovery")return await adminProgressRecoveryStatsRequest(req,env);if(route==="dashprogressrecoveryconflicts")return await adminProgressRecoveryConflictListRequest(req,env);if(route==="publiclist")return await publicContentListRequest(req,env);if(route==="questionlist")return await publishedQuestionsRequest(req,env);if(route==="import")return await smartImport(req,env);if(route==="content")return await syncContent(req,env);if(route==="teststart")return await startModelTest(req,env);if(route==="test")return await submitModelTest(req,env);if(route==="dashstats")return await adminDashboardStatsRequest(req,env);if(route==="dashsync")return await syncDashboardContentRequest(req,env);if(route==="dashbackfill")return await backfillDashboardContentRequest(req,env);if(route==="students")return await adminStudentRequest(req,env);if(route==="roles")return await adminRoleRequest(req,env);if(route==="payments")return await paymentRequest(req,env);if(route==="universalreview")return await universalReviewRequest(req,env);if(route==="banglatopicreview")return await banglaTopicReviewRequest(req,env);return await complete(req,env)}catch(e){const detail=e instanceof Error?{name:e.name,message:e.message,stack:e.stack}:String(e);console.error("ChakriQ API error",JSON.stringify(detail));const m=e instanceof Error?e.message:"";if(m==="BODY_SIZE")return respond(req,{success:false,message:"Request body is too large."},413);if(m==="BAD_JSON")return respond(req,{success:false,message:"Invalid JSON."},400);if(route==="universalreview"){const diagnosticCode=/^(?:GITHUB_[A-Z_]+|UNIVERSAL_[A-Z_]+)(?::\d{3})?$/.test(m)?m:"UNIVERSAL_REVIEW_BACKEND_UNAVAILABLE";return respond(req,{success:false,error:diagnosticCode,message:"Universal Admin তালিকা লোড হয়নি। GitHub snapshot ও backend সংযোগ পরীক্ষা করুন।",diagnosticCode},503);}return respond(req,{success:false,message:"The request could not be completed. Please try again later."},500)}}};

export { UniversalStatusStore } from "./universal-status.ts";
