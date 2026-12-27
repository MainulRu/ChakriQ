export interface UniversalStatusRecord {
 id:string; payload:unknown; status:"draft"|"review"|"published"; version:number;
 updatedAt:string; updatedBy:string; deleted?:boolean;
}
type Mutation={id:string;mutationId:string;payload?:unknown;status?:"draft"|"review"|"published";updatedBy?:string;expectedVersion?:number};
export class UniversalStatusStore {
 constructor(private state:DurableObjectState,private env:unknown){}
 private key(id:string){return "record:"+id}
 async fetch(request:Request):Promise<Response>{
  const url=new URL(request.url),method=request.method;
  try{
   if(method==="GET"&&url.pathname==="/record"){
    const id=String(url.searchParams.get("id")||"");if(!id)return this.out({success:false,error:"ID_REQUIRED"},400);
    return this.out({success:true,record:await this.state.storage.get<UniversalStatusRecord>(this.key(id))||null});
   }
   if(method==="GET"&&url.pathname==="/records"){
    const raw=Number(url.searchParams.get("limit")||50),limit=Math.max(1,Math.min(100,Number.isFinite(raw)?raw:50));
    const statusSet=new Set((url.searchParams.get("status")||"draft,review").split(",").filter(x=>["draft","review","published"].includes(x)));
    const cursor=String(url.searchParams.get("after")||"");
    const rows=await this.state.storage.list<UniversalStatusRecord>({prefix:"record:",limit:1000});
    const all=[...rows.entries()].map(([key,value])=>({key,value})).filter(x=>!x.value.deleted&&statusSet.has(x.value.status)&&x.key.slice(7)>cursor).sort((a,b)=>a.key.localeCompare(b.key));
    const page=all.slice(0,limit),items=page.map(x=>x.value);
    return this.out({success:true,items,nextCursor:page.length===limit?page[page.length-1].value.id:null,hasMore:all.length>limit});
   }
   if(method==="GET"&&url.pathname==="/events"){
    const after=Math.max(0,Number(url.searchParams.get("after")||0)),limit=Math.max(1,Math.min(200,Number(url.searchParams.get("limit")||100)));
    const meta=await this.state.storage.get<number>("meta:sequence")||0,events=[];
    for(let n=after+1;n<=meta&&events.length<limit;n++){const event=await this.state.storage.get("event:"+n);if(event)events.push(event)}
    return this.out({success:true,sequence:meta,events,nextSequence:events.length?after+events.length:after});
   }
   if(method==="POST"&&(url.pathname==="/record"||url.pathname==="/status"||url.pathname==="/delete")){
    const body=await request.json() as Mutation;
    const id=String(body.id||""),mutationId=String(body.mutationId||"");
    if(!/^q_[a-f0-9]{64}$/.test(id)||!mutationId||mutationId.length>160)return this.out({success:false,error:"INVALID_MUTATION"},400);
    const idemKey="idem:"+mutationId,priorResult=await this.state.storage.get(idemKey);
    if(priorResult)return this.out({success:true,replayed:true,result:priorResult});
    const existing=await this.state.storage.get<UniversalStatusRecord>(this.key(id));
    if(body.expectedVersion!==undefined&&Number(body.expectedVersion)!==(existing?.version||0))return this.out({success:false,error:"VERSION_CONFLICT",currentVersion:existing?.version||0},409);
    if(url.pathname==="/status"&&(!body.status||!["draft","review","published"].includes(body.status)))return this.out({success:false,error:"INVALID_STATUS"},400);
    if(url.pathname==="/record"&&body.payload===undefined)return this.out({success:false,error:"PAYLOAD_REQUIRED"},400);
    if(!existing&&url.pathname!=="/record")return this.out({success:false,error:"NOT_FOUND"},404);
    const now=new Date().toISOString(),next:UniversalStatusRecord={
     id,payload:url.pathname==="/record"?body.payload:existing?.payload,
     status:url.pathname==="/status"?body.status!:(url.pathname==="/record"?(body.status||existing?.status||"draft"):(existing?.status||"draft")),
     version:(existing?.version||0)+1,updatedAt:now,updatedBy:String(body.updatedBy||"system"),deleted:url.pathname==="/delete"
    };
    const sequence=(await this.state.storage.get<number>("meta:sequence")||0)+1;
    const event={sequence,mutationId,operation:url.pathname.slice(1),id,version:next.version,status:next.status,updatedAt:now,updatedBy:next.updatedBy};
    const result={record:next,sequence};
    await this.state.storage.put({[this.key(id)]:next,[idemKey]:result,["meta:sequence"]:sequence,["event:"+sequence]:event});
    return this.out({success:true,replayed:false,...result});
   }
   if(method==="POST"&&url.pathname==="/replica"){
    const b=await request.json() as {store?:string;id?:string;version?:number;status?:string;error?:string};
    if(!["d1","github","firebase"].includes(String(b.store))||!String(b.id||"")||!Number.isFinite(Number(b.version)))return this.out({success:false,error:"INVALID_REPLICA_STATE"},400);
    const key="replica:"+b.store+":"+b.id,prior=await this.state.storage.get<any>(key);
    if(prior&&Number(prior.version)>Number(b.version))return this.out({success:false,error:"STALE_REPLICA_UPDATE",currentVersion:prior.version},409);
    const value={store:b.store,id:b.id,version:Number(b.version),status:String(b.status||"pending"),error:String(b.error||""),updatedAt:new Date().toISOString()};
    await this.state.storage.put(key,value);return this.out({success:true,replica:value});
   }
   if(method==="GET"&&url.pathname==="/replicas"){
    const rows=await this.state.storage.list({prefix:"replica:",limit:1000});return this.out({success:true,items:[...rows.values()]});
   }
   return this.out({success:false,error:"NOT_FOUND"},404);
  }catch(error){return this.out({success:false,error:"STATUS_STORE_ERROR",message:error instanceof Error?error.message:String(error)},500)}
 }
 private out(value:unknown,status=200){return new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json","cache-control":"no-store"}})}
}
