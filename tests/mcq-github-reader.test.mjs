import test from "node:test";
import assert from "node:assert/strict";
import {selectPublished, createGitHubPublishedReader, MCQ_SNAPSHOT_URL} from "../admin/web/mcq-github-reader.mjs";
const record = (id, status, deleted = false) => ({id,status,deleted,payload:{id,question:"Q "+id}});
const snapshot = questions => ({schemaVersion:1,questions});
test("returns only active published questions",()=>{
  const result=selectPublished(snapshot([record("a","draft"),record("b","review"),record("c","published"),record("d","published",true)]));
  assert.deepEqual(result,[{id:"c",status:"published",payload:{id:"c",question:"Q c"}}]);
});
test("rejects malformed schema, duplicates and invalid published payload",()=>{
  assert.throws(()=>selectPublished({questions:[]}));
  assert.throws(()=>selectPublished(snapshot([record("a","draft"),record("a","published")])));
  assert.throws(()=>selectPublished(snapshot([{...record("a","published"),payload:{id:"wrong"}}])));
  assert.throws(()=>selectPublished(snapshot([{...record("a","published"),deleted:undefined}])));
});
test("fetches only the fixed GitHub URL without credentials and coalesces concurrent reads",async()=>{
  let calls=0;
  const reader=createGitHubPublishedReader(async(url,options)=>{
    calls++; assert.equal(url,MCQ_SNAPSHOT_URL);assert.equal(options.credentials,"omit");assert.equal(options.cache,"no-store");assert.equal(options.redirect,"error");
    return {ok:true,json:async()=>snapshot([record("a","published")])};
  });
  const [a,b]=await Promise.all([reader(),reader()]);
  assert.equal(calls,1);assert.equal(a,b);
  await reader();assert.equal(calls,2);
});
test("rejects HTTP failures and retries after rejection without stale cache",async()=>{
  let calls=0;
  const reader=createGitHubPublishedReader(async()=>{calls++;return calls===1?{ok:false,status:503}:{ok:true,json:async()=>snapshot([])}});
  await assert.rejects(reader(),/503/);
  assert.deepEqual(await reader(),[]);
  assert.equal(calls,2);
});
