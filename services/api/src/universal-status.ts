export interface UniversalStatusRecord {
 id:string; payload:unknown; status:"draft"|"review"|"published"; version:number;
 updatedAt:string; updatedBy:string; deleted?:boolean;
}
type Mutation={id:string;mutationId:string;payload?:unknown;status?:"draft"|"review"|"published";updatedBy?:string;expectedVersion?:number;syncGitHub?:boolean;syncD1?:boolean;syncFirebase?:boolean};
export class UniversalStatusStore {
 private state:DurableObjectState;
 private env:unknown;
 constructor(state:DurableObjectState,env:unknown){this.state=state;this.env=env;}
 private key(id:string){return "record:"+id}
 async fetch(request:Request):Promise<Response>{
  const url=new URL(request.url),method=request.method;
  try{
   if(method==="GET"&&url.pathname==="/record"){
    const id=String(url.searchParams.get("id")||"");if(!id)return this.out({success:false,error:"ID_REQUIRED"},400);
    return this.out({success:true,record:await this.state.storage.get<UniversalStatusRecord>(this.key(id))||null});
   }
   if(method==="GET"&&url.pathname==="/records"){
    const raw=Number(url.searchParams.get("limit")||50),limit=Math.max(1,Math.min(1000,Number.isFinite(raw)?raw:50));
    const statusSet=new Set((url.searchParams.get("status")||"draft,review").split(",").filter(x=>["draft","review","published"].includes(x)));
    const cursor=String(url.searchParams.get("after")||"");
    let scanAfter=cursor?("record:"+cursor):undefined,items:UniversalStatusRecord[]=[],exhausted=false;
    while(items.length<limit&&!exhausted){
     const rows=await this.state.storage.list<UniversalStatusRecord>({prefix:"record:",limit:1000,...(scanAfter?{startAfter:scanAfter}:{})});
     const entries=[...rows.entries()];
     if(!entries.length){exhausted=true;break}
     for(const [key,value] of entries){if(!value.deleted&&statusSet.has(value.status))items.push(value);scanAfter=key;if(items.length>=limit)break}
     if(entries.length<1000)exhausted=true;
    }
    return this.out({success:true,items,nextCursor:items.length===limit?items[items.length-1].id:null,hasMore:!exhausted});
   }
   if(method==="GET"&&url.pathname==="/status-index"){
    const rawLimit=Number(url.searchParams.get("limit")||1000),limit=Math.max(1,Math.min(1000,Number.isFinite(rawLimit)?rawLimit:1000));
    const cursor=String(url.searchParams.get("after")||"");
    const rows=await this.state.storage.list<UniversalStatusRecord>({prefix:"record:",limit,...(cursor?{startAfter:"record:"+cursor}:{})});
    const entries=[...rows.entries()];
    const items=entries.map(([key,record])=>({id:key.slice(7),status:record.status,deleted:record.deleted===true,version:Number(record.version)||0,updatedAt:String(record.updatedAt||"")}));
    return this.out({success:true,items,nextCursor:entries.length===limit?entries[entries.length-1][0].slice(7):null,hasMore:entries.length===limit});
   }
   if(method==="GET"&&url.pathname==="/published-overlay"){
    const cursor=String(url.searchParams.get("after")||"");
    const rows=await this.state.storage.list<UniversalStatusRecord>({prefix:"record:",limit:1000,...(cursor?{startAfter:"record:"+cursor}:{})});
    const entries=[...rows.entries()];
    const items=entries.map(([key,record])=>({id:key.slice(7),status:record.status,deleted:record.deleted===true,version:Number(record.version)||0,updatedAt:String(record.updatedAt||""),...(record.status==="published"&&!record.deleted?{payload:record.payload}:{})}));
    return this.out({success:true,items,nextCursor:entries.length===1000?entries[entries.length-1][0].slice(7):null});
   }
   if(method==="GET"&&url.pathname==="/meta"){
    const counts={draft:0,review:0,published:0};let totalRecords=0,deletedRecords=0,reviewQueueTotal=0,reviewQueueOpen=0,after:string|undefined,done=false;
    while(!done){
     const page=await this.state.storage.list<UniversalStatusRecord>({prefix:"record:",limit:1000,...(after?{startAfter:after}:{})});
     const entries=[...page.entries()];if(!entries.length){done=true;break}
     for(const [key,value] of entries){after=key;totalRecords++;if(value.deleted){deletedRecords++;continue}if(counts[value.status]!==undefined)counts[value.status]++}
     if(entries.length<1000)done=true;
    }
    const reviewRows=await this.state.storage.list<any>({prefix:"review:",limit:1000});for(const item of reviewRows.values()){reviewQueueTotal++;if(item.status==="open")reviewQueueOpen++}
    return this.out({success:true,backfillComplete:!!(await this.state.storage.get("meta:backfill-complete")),backfillCursor:await this.state.storage.get<string>("meta:backfill-cursor")||"",sequence:await this.state.storage.get<number>("meta:sequence")||0,totalRecords,activeRecords:totalRecords-deletedRecords,deletedRecords,counts,reviewQueue:{total:reviewQueueTotal,open:reviewQueueOpen,cursor:await this.state.storage.get<string>("meta:review-backfill-cursor")||"",backfillComplete:!!(await this.state.storage.get("meta:review-backfill-complete"))}});
   }
   if(method==="POST"&&url.pathname==="/import"){
    const b=await request.json() as {items?:Array<{id:string;payload:unknown;status:"draft"|"review"|"published";updatedAt?:string;updatedBy?:string;version?:number}>;complete?:boolean;advanceCursor?:boolean};
    const items=Array.isArray(b.items)?b.items:[];if(items.length>250)return this.out({success:false,error:"IMPORT_BATCH_TOO_LARGE"},413);
    let imported=0,skipped=0;
    for(const item of items){
     if(!/^q_[a-f0-9]{64}$/.test(String(item.id||""))||!["draft","review","published"].includes(item.status)||item.payload===undefined)return this.out({success:false,error:"INVALID_IMPORT_ITEM"},400);
     const key=this.key(item.id),existing=await this.state.storage.get<UniversalStatusRecord>(key);
     if(existing){skipped++;continue}
     const record:UniversalStatusRecord={id:item.id,payload:item.payload,status:item.status,version:Math.max(1,Number(item.version)||1),updatedAt:String(item.updatedAt||new Date().toISOString()),updatedBy:String(item.updatedBy||"backfill")};
     await this.state.storage.put(key,record);
     await this.state.storage.put("outbox:github:"+item.id,{store:"github",id:item.id,payload:record.payload,status:record.status,deleted:false,version:record.version,updatedAt:record.updatedAt,updatedBy:record.updatedBy,attempts:0,lastError:"",nextAttemptAt:record.updatedAt});
     if(record.status==="published")await this.state.storage.put("outbox:firebase:"+item.id,{store:"firebase",id:item.id,payload:record.payload,status:"published",deleted:false,version:record.version,updatedAt:record.updatedAt,attempts:0,lastError:"",nextAttemptAt:record.updatedAt});
     imported++;
    }
    if(b.advanceCursor===true&&items.length)await this.state.storage.put("meta:backfill-cursor",items[items.length-1].id);
    // An empty final page is valid when the previous page contained exactly the batch limit.
    if(b.advanceCursor===true&&b.complete===true){
     await this.state.storage.put("meta:backfill-complete",true);
     const cursor=await this.state.storage.get<string>("meta:backfill-cursor"),last=cursor?await this.state.storage.get<UniversalStatusRecord>(this.key(cursor)):null;
     if(last)await this.state.storage.put("outbox:github:"+last.id,{store:"github",id:last.id,payload:last.payload,status:last.status,deleted:last.deleted===true,version:last.version,updatedAt:last.updatedAt,updatedBy:last.updatedBy,attempts:0,lastError:"",nextAttemptAt:new Date().toISOString()});
    }
    return this.out({success:true,imported,skipped,backfillComplete:!!(await this.state.storage.get("meta:backfill-complete"))});
   }
   if(method==="POST"&&url.pathname==="/reviews/import"){
    const b=await request.json() as {items?:Array<any>;complete?:boolean;cursor?:string};const items=Array.isArray(b.items)?b.items:[];
    if(items.length>250)return this.out({success:false,error:"REVIEW_IMPORT_BATCH_TOO_LARGE"},413);
    let imported=0,skipped=0;
    for(const item of items){
     const id=String(item.id||"");
     if(!/^r_[a-f0-9]{64}$/.test(id)||!["open","resolved","dismissed"].includes(String(item.status||"open")))return this.out({success:false,error:"INVALID_REVIEW_IMPORT_ITEM"},400);
     const key="review:"+id,existing=await this.state.storage.get<any>(key);
     const record={id,batchId:String(item.batch_id||item.batchId||existing?.batchId||""),questionId:item.question_id??item.questionId??existing?.questionId??null,source:item.source??existing?.source??{},payload:item.payload??existing?.payload??{},reasons:Array.isArray(item.reasons)?item.reasons:(existing?.reasons||[]),status:String(item.status||"open"),createdAt:String(item.created_at||item.createdAt||existing?.createdAt||new Date().toISOString()),updatedAt:String(item.updated_at||item.updatedAt||new Date().toISOString()),reviewedBy:item.reviewedBy||existing?.reviewedBy||null,decision:item.decision||existing?.decision||null,version:Number(existing?.version||0)+1};
     if(existing&&String(existing.updatedAt||"")>record.updatedAt){skipped++;continue}
     await this.state.storage.put(key,record);
     await this.state.storage.put("outbox:github-review:"+id,{id,record,version:record.version,updatedAt:record.updatedAt,attempts:0,lastError:"",nextAttemptAt:record.updatedAt});
     imported++;
    }
    if(b.cursor)await this.state.storage.put("meta:review-backfill-cursor",String(b.cursor));
    if(b.complete===true){
     await this.state.storage.put("meta:review-backfill-complete",true);
     const cursor=await this.state.storage.get<string>("meta:review-backfill-cursor"),last=cursor?await this.state.storage.get<any>("review:"+cursor):null;
     if(last)await this.state.storage.put("outbox:github-review:"+last.id,{id:last.id,record:last,version:Number(last.version||1)+1,updatedAt:new Date().toISOString(),attempts:0,lastError:"",nextAttemptAt:new Date().toISOString()});
    }
    return this.out({success:true,imported,skipped,backfillComplete:!!(await this.state.storage.get("meta:review-backfill-complete")),cursor:await this.state.storage.get<string>("meta:review-backfill-cursor")||""});
   }
   if(method==="GET"&&url.pathname==="/review"){
    const id=String(url.searchParams.get("id")||"");if(!id)return this.out({success:false,error:"REVIEW_ID_REQUIRED"},400);
    return this.out({success:true,item:await this.state.storage.get<any>("review:"+id)||null});
   }
   if(method==="GET"&&url.pathname==="/reviews"){
    const status=String(url.searchParams.get("status")||"open");if(!["open","resolved","dismissed"].includes(status))return this.out({success:false,error:"INVALID_REVIEW_STATUS"},400);
    const limit=Math.max(1,Math.min(100,Number(url.searchParams.get("limit")||50))),after=String(url.searchParams.get("after")||"");
    const rows=await this.state.storage.list<any>({prefix:"review:",limit:1000,...(after?{startAfter:"review:"+after}:{})});
    const items=[...rows.values()].filter(item=>item.status===status).slice(0,limit);
    const totalRows=await this.state.storage.list<any>({prefix:"review:",limit:1000});const total=[...totalRows.values()].filter(item=>item.status===status).length;
    return this.out({success:true,items,nextCursor:items.length===limit?items[items.length-1].id:null,total,backfillComplete:!!(await this.state.storage.get("meta:review-backfill-complete"))});
   }
   if(method==="POST"&&url.pathname==="/reviews/decision"){
    const b=await request.json() as {id?:string;mutationId?:string;decision?:string;reviewerId?:string;questionId?:string;correctedQuestion?:any};
    const id=String(b.id||""),mutationId=String(b.mutationId||"");
    if(!/^r_[a-f0-9]{64}$/.test(id)||!mutationId||mutationId.length>160||!["approve","dismiss"].includes(String(b.decision)))return this.out({success:false,error:"INVALID_REVIEW_DECISION"},400);
    if(b.decision==="approve"&&(!/^q_[a-f0-9]{64}$/.test(String(b.questionId||""))||!b.correctedQuestion||typeof b.correctedQuestion!=="object"))return this.out({success:false,error:"CORRECTED_QUESTION_REQUIRED"},400);
    const outcome=await this.state.storage.transaction(async()=>{
     const idemKey="review-idem:"+mutationId,prior=await this.state.storage.get<any>(idemKey);if(prior)return {kind:"replayed",result:prior};
     const key="review:"+id,record=await this.state.storage.get<any>(key);if(!record||record.status!=="open")return {kind:"missing"};
     const now=new Date().toISOString(),status=b.decision==="approve"?"resolved":"dismissed";
     const next={...record,status,updatedAt:now,reviewedBy:String(b.reviewerId||"admin"),decision:String(b.decision),version:Number(record.version||1)+1};
     const writes:Record<string,unknown>={[key]:next,[idemKey]:{id,status,questionId:b.decision==="approve"?b.questionId:null},["outbox:github-review:"+id]:{id,record:next,version:Number(record.version||1)+1,updatedAt:now,attempts:0,lastError:"",nextAttemptAt:now}};
     if(b.decision==="approve"){
      const questionId=String(b.questionId),questionKey="record:"+questionId,existing=await this.state.storage.get<UniversalStatusRecord>(questionKey);
      if(!existing||existing.deleted===true){
      const payload={...b.correctedQuestion,id:questionId,status:"draft",reviewedAt:now,reviewedBy:String(b.reviewerId||"admin")};
      // Re-approving the same question identity restores an existing deleted
      // record instead of leaving its old deleted flag in place.
      const question:UniversalStatusRecord={id:questionId,payload,status:"draft",version:(Number(existing?.version)||0)+1,updatedAt:now,updatedBy:String(b.reviewerId||"admin"),deleted:false};
      writes[questionKey]=question;
      writes["outbox:github:"+questionId]={store:"github",id:questionId,payload,status:"draft",deleted:false,version:question.version,updatedAt:now,updatedBy:String(b.reviewerId||"admin"),attempts:0,lastError:"",nextAttemptAt:now};
      }
     }
     await this.state.storage.put(writes);return {kind:"saved",result:{id,status,questionId:b.decision==="approve"?b.questionId:null}};
    });
    if(outcome.kind==="missing")return this.out({success:false,error:"REVIEW_ITEM_NOT_OPEN"},409);
    return this.out({success:true,replayed:outcome.kind==="replayed",...(outcome.result as object)});
   }
   if(method==="GET"&&url.pathname==="/events"){
    const after=Math.max(0,Number(url.searchParams.get("after")||0)),limit=Math.max(1,Math.min(200,Number(url.searchParams.get("limit")||100)));
    const meta=await this.state.storage.get<number>("meta:sequence")||0,events=[];
    for(let n=after+1;n<=meta&&events.length<limit;n++){const event=await this.state.storage.get("event:"+n);if(event)events.push(event)}
    return this.out({success:true,sequence:meta,events,nextSequence:events.length?after+events.length:after});
   }
   if(method==="POST"&&url.pathname==="/delete-bulk"){
    const body=await request.json() as {ids?:string[];mutationId?:string;updatedBy?:string;syncD1?:boolean;syncGitHub?:boolean;syncFirebase?:boolean};
    const ids=[...new Set((Array.isArray(body.ids)?body.ids:[]).map(id=>String(id||"").trim()))];
    const mutationId=String(body.mutationId||"");
    if(!ids.length||ids.length>200||ids.some(id=>!/^q_[a-f0-9]{64}$/.test(id))||!mutationId||mutationId.length>160)return this.out({success:false,error:"INVALID_BULK_DELETE"},400);
    const outcome=await this.state.storage.transaction(async()=>{
     const storage=this.state.storage,now=new Date().toISOString(),writes:Record<string,unknown>={};
     let sequence=await storage.get<number>("meta:sequence")||0,updatedCount=0,alreadyDeletedCount=0;
     const firebaseKeys:string[]=[];
     for(const id of ids){
      const existing=await storage.get<UniversalStatusRecord>(this.key(id));
      if(!existing)continue;
      if(existing.deleted===true){alreadyDeletedCount++;continue}
      const next:UniversalStatusRecord={...existing,version:(existing.version||0)+1,updatedAt:now,updatedBy:String(body.updatedBy||"system"),deleted:true};
      sequence++;
      const eventMutationId=mutationId+":"+id;
      const event={sequence,mutationId:eventMutationId,operation:"delete",id,version:next.version,status:next.status,updatedAt:now,updatedBy:next.updatedBy};
      writes[this.key(id)]=next;
      writes["idem:"+eventMutationId]={record:next,sequence};
      writes["event:"+sequence]=event;
      if(body.syncD1!==false)writes["outbox:d1:"+id]={store:"d1",id,payload:next.payload,status:next.status,deleted:true,syncGitHub:body.syncGitHub!==false,version:next.version,updatedAt:now,attempts:0,lastError:"",nextAttemptAt:now};
      if(body.syncGitHub!==false)writes["outbox:github:"+id]={store:"github",id,payload:next.payload,status:next.status,deleted:true,version:next.version,updatedAt:now,updatedBy:next.updatedBy,attempts:0,lastError:"",nextAttemptAt:now};
      firebaseKeys.push("outbox:firebase:"+id);
      updatedCount++;
     }
     if(updatedCount){
      writes["meta:sequence"]=sequence;
      await storage.put(writes);
      if(firebaseKeys.length)await storage.delete(firebaseKeys);
     }
     return {updatedCount,alreadyDeletedCount,missingCount:ids.length-updatedCount-alreadyDeletedCount,sequence};
    });
    return this.out({success:true,...outcome});
   }
   if(method==="POST"&&(url.pathname==="/record"||url.pathname==="/status"||url.pathname==="/delete")){
    const body=await request.json() as Mutation;
    const id=String(body.id||""),mutationId=String(body.mutationId||"");
    if(!/^q_[a-f0-9]{64}$/.test(id)||!mutationId||mutationId.length>160)return this.out({success:false,error:"INVALID_MUTATION"},400);
    if(url.pathname==="/status"&&(!body.status||!["draft","review","published"].includes(body.status)))return this.out({success:false,error:"INVALID_STATUS"},400);
    if(url.pathname==="/record"&&body.payload===undefined)return this.out({success:false,error:"PAYLOAD_REQUIRED"},400);
    // Serialize idempotency, version comparison, record write and outbox enqueue.
    // Without one storage transaction, two requests can both read the same version
    // and overwrite each other even though both supplied expectedVersion.
    const outcome=await this.state.storage.transaction(async ()=>{
     // SQLite-backed Durable Objects include direct storage calls in the active transaction.
     const storage=this.state.storage;
     const idemKey="idem:"+mutationId,priorResult=await storage.get(idemKey);
     if(priorResult)return {kind:"replayed",result:priorResult};
     const existing=await storage.get<UniversalStatusRecord>(this.key(id));
     if(body.expectedVersion!==undefined&&Number(body.expectedVersion)!==(existing?.version||0))return {kind:"conflict",version:existing?.version||0};
     if(!existing&&url.pathname!=="/record")return {kind:"missing"};
     const now=new Date().toISOString(),next:UniversalStatusRecord={
      id,payload:url.pathname==="/record"?body.payload:existing?.payload,
      status:url.pathname==="/status"?body.status!:(url.pathname==="/record"?(body.status||existing?.status||"draft"):(existing?.status||"draft")),
      version:(existing?.version||0)+1,updatedAt:now,updatedBy:String(body.updatedBy||"system"),deleted:url.pathname==="/delete"
     };
     const sequence=(await storage.get<number>("meta:sequence")||0)+1;
     const event={sequence,mutationId,operation:url.pathname.slice(1),id,version:next.version,status:next.status,updatedAt:now,updatedBy:next.updatedBy};
     const result={record:next,sequence};
     const writes:Record<string,unknown>={[this.key(id)]:next,[idemKey]:result,["meta:sequence"]:sequence,["event:"+sequence]:event};
     if(body.syncD1!==false)writes["outbox:d1:"+id]={store:"d1",id,payload:next.payload,status:next.status,deleted:next.deleted===true,syncGitHub:body.syncGitHub!==false,version:next.version,updatedAt:now,attempts:0,lastError:"",nextAttemptAt:now};
     if(body.syncGitHub!==false)writes["outbox:github:"+id]={store:"github",id,payload:next.payload,status:next.status,deleted:next.deleted===true,version:next.version,updatedAt:now,updatedBy:next.updatedBy,attempts:0,lastError:"",nextAttemptAt:now};
     if(body.syncFirebase!==false&&next.status==="published"&&!next.deleted)writes["outbox:firebase:"+id]={store:"firebase",id,payload:next.payload,status:"published",deleted:false,version:next.version,updatedAt:now,attempts:0,lastError:"",nextAttemptAt:now};
     await storage.put(writes);
     if(body.syncFirebase===false||next.status!=="published"||next.deleted)await storage.delete("outbox:firebase:"+id);
     return {kind:"saved",result};
    });
    if(outcome.kind==="replayed")return this.out({success:true,replayed:true,...(outcome.result as object)});
    if(outcome.kind==="conflict")return this.out({success:false,error:"VERSION_CONFLICT",currentVersion:outcome.version},409);
    if(outcome.kind==="missing")return this.out({success:false,error:"NOT_FOUND"},404);
    return this.out({success:true,replayed:false,...(outcome.result as object)});
   }
   if(method==="POST"&&url.pathname==="/replica"){
    const b=await request.json() as {store?:string;id?:string;version?:number;status?:string;error?:string};
    if(!["d1","github","firebase"].includes(String(b.store))||!String(b.id||"")||!Number.isFinite(Number(b.version)))return this.out({success:false,error:"INVALID_REPLICA_STATE"},400);
    const key="replica:"+b.store+":"+b.id;
    const outcome=await this.state.storage.transaction(async()=>{
     const prior=await this.state.storage.get<any>(key);
     if(prior&&Number(prior.version)>Number(b.version))return {conflict:true,currentVersion:prior.version};
     const value={store:b.store,id:b.id,version:Number(b.version),status:String(b.status||"pending"),error:String(b.error||""),updatedAt:new Date().toISOString()};
     await this.state.storage.put(key,value);return {conflict:false,value};
    });
    if(outcome.conflict)return this.out({success:false,error:"STALE_REPLICA_UPDATE",currentVersion:outcome.currentVersion},409);
    return this.out({success:true,replica:outcome.value});
   }
   if(method==="GET"&&url.pathname==="/outbox"){
    const raw=Number(url.searchParams.get("limit")||25),limit=Math.max(1,Math.min(100,Number.isFinite(raw)?raw:25));
    const now=Date.now(),items:any[]=[];
    let after:string|undefined,exhausted=false;
    while(items.length<limit&&!exhausted){
     const rows=await this.state.storage.list<any>({prefix:"outbox:d1:",limit:1000,...(after?{startAfter:after}:{})});
     const entries=[...rows.entries()];
     if(!entries.length){exhausted=true;break}
     for(const [key,item] of entries){
      after=key;
      if(!item.nextAttemptAt||Date.parse(String(item.nextAttemptAt))<=now)items.push(item);
      if(items.length>=limit)break;
     }
     if(entries.length<1000)exhausted=true;
    }
    return this.out({success:true,items,hasMore:!exhausted});
   }
   if(method==="POST"&&url.pathname==="/outbox/fail"){
    const b=await request.json() as {id?:string;version?:number;error?:string};
    const id=String(b.id||""),version=Number(b.version);
    if(!/^q_[a-f0-9]{64}$/.test(id)||!Number.isFinite(version))return this.out({success:false,error:"INVALID_OUTBOX_FAILURE"},400);
    const key="outbox:d1:"+id;
    const recorded=await this.state.storage.transaction(async()=>{
     const prior=await this.state.storage.get<any>(key);
     if(!prior||Number(prior.version)!==version)return false;
     prior.attempts=Number(prior.attempts||0)+1;prior.lastError=String(b.error||"Mirror failed").slice(0,300);
     const attemptedAt=Date.now(),delay=Math.min(6*60*60*1000,15*60*1000*Math.pow(2,Math.min(5,prior.attempts-1)));
     prior.lastAttemptAt=new Date(attemptedAt).toISOString();prior.nextAttemptAt=new Date(attemptedAt+delay).toISOString();
     await this.state.storage.put(key,prior);return true;
    });
    return this.out({success:true,recorded});
   }
   if(method==="POST"&&url.pathname==="/outbox/ack"){
    const b=await request.json() as {id?:string;version?:number};
    const id=String(b.id||""),version=Number(b.version);
    if(!/^q_[a-f0-9]{64}$/.test(id)||!Number.isFinite(version))return this.out({success:false,error:"INVALID_OUTBOX_ACK"},400);
    const key="outbox:d1:"+id;
    const acknowledged=await this.state.storage.transaction(async()=>{
     const prior=await this.state.storage.get<any>(key);
     if(!prior||Number(prior.version)!==version)return false;
     await this.state.storage.delete(key);return true;
    });
    return this.out({success:true,acknowledged});
   }
   if(method==="POST"&&url.pathname==="/firebase-outbox/rebuild"){
    const b=await request.json().catch(()=>({})) as {limit?:number};
    const limit=Math.max(1,Math.min(250,Number(b.limit)||250)),now=new Date().toISOString();
    if(await this.state.storage.get<boolean>("meta:firebase-rebuild-complete"))return this.out({success:true,queued:0,complete:true});
    const after=await this.state.storage.get<string>("meta:firebase-rebuild-cursor");
    const page=await this.state.storage.list<UniversalStatusRecord>({prefix:"record:",limit,...(after?{startAfter:"record:"+after}:{})});
    const entries=[...page.entries()];let queued=0;
    for(const [key,record] of entries){
     const id=String(record.id||key.slice("record:".length));
     if(record.status!=="published"||record.deleted)continue;
     const replica=await this.state.storage.get<any>("replica:firebase:"+id),outboxKey="outbox:firebase:"+id,prior=await this.state.storage.get<any>(outboxKey);
     if(replica&&Number(replica.version)>=Number(record.version||1)&&replica.status==="synced")continue;
     if(prior&&Number(prior.version)>=Number(record.version||1))continue;
     await this.state.storage.put(outboxKey,{store:"firebase",id,payload:record.payload,status:"published",deleted:false,version:Number(record.version)||1,updatedAt:String(record.updatedAt||now),attempts:0,lastError:"",nextAttemptAt:now});
     queued++;
    }
    if(entries.length)await this.state.storage.put("meta:firebase-rebuild-cursor",String(entries[entries.length-1][1].id||entries[entries.length-1][0].slice("record:".length)));
    const complete=entries.length<limit;
    if(complete)await this.state.storage.put("meta:firebase-rebuild-complete",true);
    return this.out({success:true,queued,complete,cursor:await this.state.storage.get<string>("meta:firebase-rebuild-cursor")||""});
   }
   if(method==="GET"&&url.pathname==="/firebase-outbox"){
    const raw=Number(url.searchParams.get("limit")||25),limit=Math.max(1,Math.min(100,Number.isFinite(raw)?raw:25));
    const now=Date.now(),items:any[]=[];let after:string|undefined,exhausted=false;
    while(items.length<limit&&!exhausted){
     const rows=await this.state.storage.list<any>({prefix:"outbox:firebase:",limit:1000,...(after?{startAfter:after}:{})});
     const entries=[...rows.entries()];if(!entries.length){exhausted=true;break}
     for(const [key,item] of entries){after=key;if(item.status!=="failed"&&(!item.nextAttemptAt||Date.parse(String(item.nextAttemptAt))<=now))items.push(item);if(items.length>=limit)break}
     if(entries.length<1000)exhausted=true;
    }
    return this.out({success:true,items,hasMore:!exhausted});
   }
   if(method==="GET"&&url.pathname==="/firebase-outbox/status"){
    const counts:Record<string,number>={pending:0,failed:0},issues:any[]=[];
    let after:string|undefined,total=0,done=false;
    while(!done){
     const rows=await this.state.storage.list<any>({prefix:"outbox:firebase:",limit:1000,...(after?{startAfter:after}:{})});
     const entries=[...rows.entries()];if(!entries.length)break;
     for(const [key,item] of entries){
      after=key;total++;
      const status=item.status==="failed"?"failed":"pending";
      counts[status]=(counts[status]||0)+1;
      if(status==="failed"||item.lastError)issues.push({id:String(item.id||""),status,attempts:Number(item.attempts||0),error:String(item.lastError||""),nextAttemptAt:String(item.nextAttemptAt||""),updatedAt:String(item.updatedAt||"")});
     }
     if(entries.length<1000)done=true;
    }
    issues.sort((a,b)=>(a.status==="failed"?0:1)-(b.status==="failed"?0:1)||String(b.updatedAt).localeCompare(String(a.updatedAt)));
    return this.out({success:true,counts,issues:issues.slice(0,10),total,backfillComplete:!!(await this.state.storage.get("meta:firebase-rebuild-complete"))});
   }
   if(method==="POST"&&url.pathname==="/firebase-outbox/fail"){
    const b=await request.json() as {id?:string;version?:number;error?:string;permanent?:boolean};
    const id=String(b.id||""),version=Number(b.version);
    if(!/^q_[a-f0-9]{64}$/.test(id)||!Number.isFinite(version))return this.out({success:false,error:"INVALID_FIREBASE_OUTBOX_FAILURE"},400);
    const key="outbox:firebase:"+id;
    const recorded=await this.state.storage.transaction(async()=>{
     const prior=await this.state.storage.get<any>(key);if(!prior||Number(prior.version)!==version)return false;
     prior.attempts=Number(prior.attempts||0)+1;prior.lastError=String(b.error||"Firebase mirror failed").slice(0,300);
     const attemptedAt=Date.now(),delay=Math.min(6*60*60*1000,15*60*1000*Math.pow(2,Math.min(5,prior.attempts-1)));
     prior.lastAttemptAt=new Date(attemptedAt).toISOString();prior.nextAttemptAt=new Date(attemptedAt+delay).toISOString();
     if(b.permanent===true)prior.status="failed";
     await this.state.storage.put(key,prior);return true;
    });
    return this.out({success:true,recorded});
   }
   if(method==="POST"&&url.pathname==="/firebase-outbox/ack"){
    const b=await request.json() as {id?:string;version?:number};
    const id=String(b.id||""),version=Number(b.version);
    if(!/^q_[a-f0-9]{64}$/.test(id)||!Number.isFinite(version))return this.out({success:false,error:"INVALID_FIREBASE_OUTBOX_ACK"},400);
    const key="outbox:firebase:"+id;
    const acknowledged=await this.state.storage.transaction(async()=>{
     const prior=await this.state.storage.get<any>(key);if(!prior||Number(prior.version)!==version)return false;
     await this.state.storage.delete(key);return true;
    });
    return this.out({success:true,acknowledged});
   }
   if(method==="POST"&&url.pathname==="/firebase-outbox/retry"){
    const b=await request.json().catch(()=>({})) as {id?:string};
    const id=String(b.id||"");let retried=0;
    if(id){
     if(!/^q_[a-f0-9]{64}$/.test(id))return this.out({success:false,error:"INVALID_FIREBASE_RETRY_ID"},400);
     const key="outbox:firebase:"+id,prior=await this.state.storage.get<any>(key);
     if(prior&&prior.status==="failed"){prior.status="pending";prior.attempts=0;prior.lastError="";prior.nextAttemptAt=new Date().toISOString();await this.state.storage.put(key,prior);retried=1}
    }else{
     let after:string|undefined,done=false;
     while(!done){
      const rows=await this.state.storage.list<any>({prefix:"outbox:firebase:",limit:1000,...(after?{startAfter:after}:{})});
      const entries=[...rows.entries()];if(!entries.length)break;
      for(const [key,item] of entries){
       after=key;
       if(item.status==="failed"){item.status="pending";item.attempts=0;item.lastError="";item.nextAttemptAt=new Date().toISOString();await this.state.storage.put(key,item);retried++}
      }
      if(entries.length<1000)done=true;
     }
    }
    return this.out({success:true,retried});
   }
   if(method==="POST"&&url.pathname==="/github-outbox/rebuild"){
    const b=await request.json().catch(()=>({})) as {limit?:number};
    const limit=Math.max(1,Math.min(250,Number(b.limit)||250)),now=new Date().toISOString();
    let questionsQueued=0,reviewsQueued=0;
    if(!(await this.state.storage.get<boolean>("meta:github-rebuild-questions-complete"))){
     const after=await this.state.storage.get<string>("meta:github-rebuild-questions-cursor");
     const page=await this.state.storage.list<UniversalStatusRecord>({prefix:"record:",limit,...(after?{startAfter:"record:"+after}:{})});
     const entries=[...page.entries()];
     for(const [key,record] of entries){
      const id=String(record.id||key.slice("record:".length));
      const outboxKey="outbox:github:"+id,prior=await this.state.storage.get<any>(outboxKey);
      if(!prior||Number(prior.version)<Number(record.version||1)){
       await this.state.storage.put(outboxKey,{store:"github",id,payload:record.payload,status:record.status,deleted:record.deleted===true,version:Number(record.version)||1,updatedAt:String(record.updatedAt||now),updatedBy:String(record.updatedBy||"github-rebuild"),attempts:0,lastError:"",nextAttemptAt:now});
       questionsQueued++;
      }
     }
     if(entries.length)await this.state.storage.put("meta:github-rebuild-questions-cursor",String(entries[entries.length-1][1].id||entries[entries.length-1][0].slice("record:".length)));
     if(entries.length<limit)await this.state.storage.put("meta:github-rebuild-questions-complete",true);
    }
    if(!(await this.state.storage.get<boolean>("meta:github-rebuild-reviews-complete"))){
     const after=await this.state.storage.get<string>("meta:github-rebuild-reviews-cursor");
     const page=await this.state.storage.list<any>({prefix:"review:",limit,...(after?{startAfter:"review:"+after}:{})});
     const entries=[...page.entries()];
     for(const [key,record] of entries){
      const id=String(record.id||key.slice("review:".length)),version=Number(record.version)||1,outboxKey="outbox:github-review:"+id,prior=await this.state.storage.get<any>(outboxKey);
      if(!prior||Number(prior.version)<version){await this.state.storage.put(outboxKey,{id,record,version,updatedAt:String(record.updatedAt||now),attempts:0,lastError:"",nextAttemptAt:now});reviewsQueued++}
     }
     if(entries.length)await this.state.storage.put("meta:github-rebuild-reviews-cursor",String(entries[entries.length-1][1].id||entries[entries.length-1][0].slice("review:".length)));
     if(entries.length<limit)await this.state.storage.put("meta:github-rebuild-reviews-complete",true);
    }
    return this.out({success:true,questionsQueued,reviewsQueued,questionsComplete:!!(await this.state.storage.get("meta:github-rebuild-questions-complete")),reviewsComplete:!!(await this.state.storage.get("meta:github-rebuild-reviews-complete"))});
   }
   if(method==="GET"&&url.pathname==="/github-outbox"){
    const raw=Number(url.searchParams.get("limit")||25),limit=Math.max(1,Math.min(100,Number.isFinite(raw)?raw:25));
    const now=Date.now(),items:any[]=[];let after:string|undefined,exhausted=false;
    while(items.length<limit&&!exhausted){
     const rows=await this.state.storage.list<any>({prefix:"outbox:github:",limit:1000,...(after?{startAfter:after}:{})});
     const entries=[...rows.entries()];if(!entries.length){exhausted=true;break}
     for(const [key,item] of entries){after=key;if(!item.nextAttemptAt||Date.parse(String(item.nextAttemptAt))<=now)items.push(item);if(items.length>=limit)break}
     if(entries.length<1000)exhausted=true;
    }
    return this.out({success:true,items,hasMore:!exhausted});
   }
   if(method==="POST"&&url.pathname==="/github-outbox/ack"){
    const b=await request.json() as {id?:string;version?:number};const id=String(b.id||""),version=Number(b.version);
    if(!/^q_[a-f0-9]{64}$/.test(id)||!Number.isFinite(version))return this.out({success:false,error:"INVALID_GITHUB_OUTBOX_ACK"},400);
    const key="outbox:github:"+id,acknowledged=await this.state.storage.transaction(async()=>{const prior=await this.state.storage.get<any>(key);if(!prior||Number(prior.version)!==version)return false;await this.state.storage.delete(key);return true});
    return this.out({success:true,acknowledged});
   }
   if(method==="POST"&&url.pathname==="/github-outbox/fail"){
    const b=await request.json() as {id?:string;version?:number;error?:string};const id=String(b.id||""),version=Number(b.version);
    if(!/^q_[a-f0-9]{64}$/.test(id)||!Number.isFinite(version))return this.out({success:false,error:"INVALID_GITHUB_OUTBOX_FAILURE"},400);
    const key="outbox:github:"+id,recorded=await this.state.storage.transaction(async()=>{const prior=await this.state.storage.get<any>(key);if(!prior||Number(prior.version)!==version)return false;prior.attempts=Number(prior.attempts||0)+1;prior.lastError=String(b.error||"GitHub mirror failed").slice(0,300);const attemptedAt=Date.now(),delay=Math.min(6*60*60*1000,15*60*1000*Math.pow(2,Math.min(5,prior.attempts-1)));prior.lastAttemptAt=new Date(attemptedAt).toISOString();prior.nextAttemptAt=new Date(attemptedAt+delay).toISOString();await this.state.storage.put(key,prior);return true});
    return this.out({success:true,recorded});
   }
   if(method==="GET"&&url.pathname==="/d1-review-outbox"){
    const raw=Number(url.searchParams.get("limit")||25),limit=Math.max(1,Math.min(100,Number.isFinite(raw)?raw:25)),now=Date.now(),items:any[]=[];let after:string|undefined,exhausted=false;
    while(items.length<limit&&!exhausted){const rows=await this.state.storage.list<any>({prefix:"outbox:d1-review:",limit:1000,...(after?{startAfter:after}:{})});const entries=[...rows.entries()];if(!entries.length){exhausted=true;break}for(const [key,item] of entries){after=key;if(!item.nextAttemptAt||Date.parse(String(item.nextAttemptAt))<=now)items.push(item);if(items.length>=limit)break}if(entries.length<1000)exhausted=true}
    return this.out({success:true,items,hasMore:!exhausted});
   }
   if(method==="POST"&&(url.pathname==="/d1-review-outbox/ack"||url.pathname==="/d1-review-outbox/fail")){
    const b=await request.json() as {id?:string;version?:number;error?:string},id=String(b.id||""),version=Number(b.version);
    if(!/^r_[a-f0-9]{64}$/.test(id)||!Number.isFinite(version))return this.out({success:false,error:"INVALID_D1_REVIEW_OUTBOX"},400);
    const key="outbox:d1-review:"+id;
    const result=await this.state.storage.transaction(async()=>{const prior=await this.state.storage.get<any>(key);if(!prior||Number(prior.version)!==version)return false;if(url.pathname.endsWith("/ack")){await this.state.storage.delete(key);return true}prior.attempts=Number(prior.attempts||0)+1;prior.lastError=String(b.error||"D1 Review mirror failed").slice(0,300);const now=Date.now(),delay=Math.min(6*60*60*1000,15*60*1000*Math.pow(2,Math.min(5,prior.attempts-1)));prior.nextAttemptAt=new Date(now+delay).toISOString();await this.state.storage.put(key,prior);return true});
    return this.out({success:true,recorded:result,acknowledged:url.pathname.endsWith("/ack")&&result});
   }
   if(method==="GET"&&url.pathname==="/github-review-outbox"){
    const raw=Number(url.searchParams.get("limit")||25),limit=Math.max(1,Math.min(100,Number.isFinite(raw)?raw:25)),now=Date.now(),items:any[]=[];let after:string|undefined,exhausted=false;
    while(items.length<limit&&!exhausted){const rows=await this.state.storage.list<any>({prefix:"outbox:github-review:",limit:1000,...(after?{startAfter:after}:{})});const entries=[...rows.entries()];if(!entries.length){exhausted=true;break}for(const [key,item] of entries){after=key;if(!item.nextAttemptAt||Date.parse(String(item.nextAttemptAt))<=now)items.push(item);if(items.length>=limit)break}if(entries.length<1000)exhausted=true}
    return this.out({success:true,items,hasMore:!exhausted});
   }
   if(method==="POST"&&(url.pathname==="/github-review-outbox/ack"||url.pathname==="/github-review-outbox/fail")){
    const b=await request.json() as {id?:string;version?:number;error?:string},id=String(b.id||""),version=Number(b.version);
    if(!/^r_[a-f0-9]{64}$/.test(id)||!Number.isFinite(version))return this.out({success:false,error:"INVALID_REVIEW_OUTBOX"},400);
    const key="outbox:github-review:"+id;
    const result=await this.state.storage.transaction(async()=>{const prior=await this.state.storage.get<any>(key);if(!prior||Number(prior.version)!==version)return false;if(url.pathname.endsWith("/ack")){await this.state.storage.delete(key);return true}prior.attempts=Number(prior.attempts||0)+1;prior.lastError=String(b.error||"GitHub review snapshot failed").slice(0,300);const now=Date.now(),delay=Math.min(6*60*60*1000,15*60*1000*Math.pow(2,Math.min(5,prior.attempts-1)));prior.nextAttemptAt=new Date(now+delay).toISOString();await this.state.storage.put(key,prior);return true});
    return this.out({success:true,recorded:result,acknowledged:url.pathname.endsWith("/ack")&&result});
   }
   if(method==="GET"&&url.pathname==="/github-review-outbox/status"){
    const counts:Record<string,number>={pending:0,retry:0},issues:any[]=[];
    let after:string|undefined,done=false;
    while(!done){
     const rows=await this.state.storage.list<any>({prefix:"outbox:github-review:",limit:1000,...(after?{startAfter:after}:{})});
     const entries=[...rows.entries()];if(!entries.length)break;
     for(const [key,item] of entries){
      after=key;const failed=Number(item.attempts||0)>0||!!item.lastError;
      counts[failed?"retry":"pending"]++;
      if(failed)issues.push({id:String(item.id||key.slice("outbox:github-review:".length)),attempts:Number(item.attempts||0),error:String(item.lastError||""),nextAttemptAt:String(item.nextAttemptAt||""),updatedAt:String(item.updatedAt||"")});
     }
     if(entries.length<1000)done=true;
    }
    issues.sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
    return this.out({success:true,counts,issues:issues.slice(0,10),total:counts.pending+counts.retry});
   }
   if(method==="POST"&&url.pathname==="/github-review-outbox/retry"){
    const b=await request.json().catch(()=>({})) as {id?:string};
    const id=String(b.id||"");let retried=0;
    if(id){
     if(!/^r_[a-f0-9]{64}$/.test(id))return this.out({success:false,error:"INVALID_GITHUB_REVIEW_RETRY_ID"},400);
     const key="outbox:github-review:"+id,prior=await this.state.storage.get<any>(key);
     if(prior&&(Number(prior.attempts||0)>0||prior.lastError)){prior.attempts=0;prior.lastError="";prior.nextAttemptAt=new Date().toISOString();await this.state.storage.put(key,prior);retried=1}
    }else{
     let after:string|undefined,done=false;
     while(!done){
      const rows=await this.state.storage.list<any>({prefix:"outbox:github-review:",limit:1000,...(after?{startAfter:after}:{})});
      const entries=[...rows.entries()];if(!entries.length)break;
      for(const [key,item] of entries){after=key;if(Number(item.attempts||0)>0||item.lastError){item.attempts=0;item.lastError="";item.nextAttemptAt=new Date().toISOString();await this.state.storage.put(key,item);retried++}}
      if(entries.length<1000)done=true;
     }
    }
    return this.out({success:true,retried});
   }
   if(method==="GET"&&url.pathname==="/replicas"){
    const rows=await this.state.storage.list({prefix:"replica:",limit:1000});return this.out({success:true,items:[...rows.values()]});
   }
   return this.out({success:false,error:"NOT_FOUND"},404);
  }catch(error){return this.out({success:false,error:"STATUS_STORE_ERROR",message:error instanceof Error?error.message:String(error)},500)}
 }
 private out(value:unknown,status=200){return new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json","cache-control":"no-store"}})}
}
