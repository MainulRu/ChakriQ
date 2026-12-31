const CFG={apiKey:"AIzaSyCRQfCSb9NyZTqo9XMqZ57SS_iQn220ydk",authDomain:"chakriq.firebaseapp.com",projectId:"chakriq",storageBucket:"chakriq.firebasestorage.app",messagingSenderId:"62193649570",appId:"1:62193649570:web:2af01a658f9e574ae814fb"};firebase.initializeApp(CFG);const auth=firebase.auth(),db=firebase.firestore(),$=s=>document.querySelector(s);const DEFAULT_INSTITUTIONS=[{"id":"bcs","name":"বাংলাদেশ সরকারি কর্ম কমিশন (BCS)"},{"id":"primary","name":"প্রাথমিক শিক্ষা অধিদপ্তর (প্রাথমিক শিক্ষক)"},{"id":"ntrca","name":"বেসরকারি শিক্ষক নিবন্ধন ও প্রত্যয়ন কর্তৃপক্ষ (NTRCA)"},{"id":"bank","name":"বাংলাদেশ ব্যাংক ও অন্যান্য ব্যাংক"},{"id":"ministry","name":"বিভিন্ন মন্ত্রণালয় ও অধিদপ্তর"},{"id":"railway","name":"বাংলাদেশ রেলওয়ে"},{"id":"police","name":"বাংলাদেশ পুলিশ"},{"id":"armed_forces","name":"সশস্ত্র বাহিনী"},{"id":"health","name":"স্বাস্থ্য অধিদপ্তর"},{"id":"dpe","name":"প্রাথমিক শিক্ষা অধিদপ্তর (DPE)"},{"id":"food","name":"খাদ্য অধিদপ্তর"},{"id":"lged","name":"স্থানীয় সরকার প্রকৌশল অধিদপ্তর (LGED)"},{"id":"acc","name":"দুর্নীতি দমন কমিশন (দুদক)"},{"id":"election","name":"নির্বাচন কমিশন"},{"id":"agriculture","name":"কৃষি সম্প্রসারণ অধিদপ্তর"},{"id":"social_services","name":"সমাজসেবা অধিদপ্তর"},{"id":"postal","name":"ডাক অধিদপ্তর"},{"id":"education","name":"মাধ্যমিক ও উচ্চশিক্ষা অধিদপ্তর"}];let institutionRows=[],institutionEditId=null;let user=null,token=null,bulkRows=[],bulkInvalidCount=0,examMeta=null,examMetaDocId=null,bulkExamMeta=null,examMetaTouchedFields=new Set(),examMetaExplicitForImport=false,reviewCursor=null,reviewHasMore=false,reviewExamGroups=[],universalReviewGroups=[],reviewFilteredItems=[],reviewPage=0;
const headers=["subject","chapter","topic","subtopic","question","option_a","option_b","option_c","option_d","correct_option","explanation","difficulty","question_number"];
function msg(id,t,bad=false){const e=$(id);if(e){e.textContent=t;e.style.color=bad?"#b91c1c":"#0f766e"}}
function clean(v){return String(v??"").trim()}
function optionKey(v){const x=clean(v).toUpperCase().replace(/[).ঃ:]/g,"").trim();return ({A:"A",B:"B",C:"C",D:"D","ক":"A","খ":"B","গ":"C","ঘ":"D","১":"A","২":"B","৩":"C","৪":"D","1":"A","2":"B","3":"C","4":"D"})[x]||""}
function optionLabel(k){return ({A:"ক",B:"খ",C:"গ",D:"ঘ"})[k]||k}
function optionKey(v){const x=clean(v).toUpperCase().replace(/[).ঃ:]/g,"").trim();return ({A:"A",B:"B",C:"C",D:"D","ক":"A","খ":"B","গ":"C","ঘ":"D","১":"A","২":"B","৩":"C","৪":"D","1":"A","2":"B","3":"C","4":"D"})[x]||""}
function optionLabel(k){return ({A:"ক",B:"খ",C:"গ",D:"ঘ"})[k]||k}
function valid(q){return q.subject&&q.chapter&&q.question&&["A","B","C","D"].every(k=>q.options[k])&&["A","B","C","D"].includes(q.correctOptionKey)}
function invalidReasons(q){const missing=[];if(!q.subject)missing.push("বিষয়");if(!q.chapter)missing.push("অধ্যায়");if(!q.question)missing.push("প্রশ্ন");({A:"অপশন ক",B:"অপশন খ",C:"অপশন গ",D:"অপশন ঘ"}&&["A","B","C","D"].forEach(k=>{if(!q.options[k])missing.push(({A:"অপশন ক",B:"অপশন খ",C:"অপশন গ",D:"অপশন ঘ"})[k])}));if(!["A","B","C","D"].includes(q.correctOptionKey))missing.push("সঠিক উত্তর");return missing}
function normalize(r){const get=(...keys)=>{for(const k of keys){const x=Object.keys(r||{}).find(y=>y.replace(/^\uFEFF/,"").toLowerCase().replace(/[ _-]/g,"")===k.toLowerCase().replace(/[ _-]/g,""));if(x!==undefined)return clean(r[x])}return""};const folder=get("exam_folder","examfolder");const exam=folder?csvExamInfo("data/question-csv/"+folder+"/questions.csv"):null;return{subject:get("subject","বিষয়"),chapter:get("chapter","অধ্যায়")||(exam?(exam.name+(exam.year?" "+exam.year:"")+" · "+exam.stage):""),topic:get("topic","টপিক"),subtopic:get("subtopic","sub_topic","সাবটপিক"),topicId:get("topic_id","topicid"),subtopicId:get("subtopic_id","subtopicid"),question:get("question","questiontext","প্রশ্ন"),options:{A:get("option_a","a","optiona","ক"),B:get("option_b","b","optionb","খ"),C:get("option_c","c","optionc","গ"),D:get("option_d","d","optiond","ঘ")},correctOptionKey:optionKey(get("correct_option","correctoption","correct_answer","answer_key","answer","সঠিকউত্তর")),explanation:get("explanation","ব্যাখ্যা","answer_explanation"),difficulty:get("difficulty")||"medium",questionNumber:get("question_number","number"),importMetadata:exam||null}}
function importExamMetaForQuestion(q){const result={...(examMetaExplicitForImport&&examMeta?examMeta:(bulkExamMeta||q?.importMetadata||examMeta||{}))};for(const id of examMetaTouchedFields){const v=clean($("#"+id)?.value);if(!v)continue;const key=({examCategory:"categoryId",examName:"name",examYear:"year",examStage:"stage",examSet:"set",examDate:"date",examSource:"source",examSourceTitle:"sourceTitle",examSourceUrl:"sourceUrl",examRightsStatus:"rightsStatus",examRightsReference:"rightsReference",examNotes:"notes"})[id];if(key)result[key]=key==="year"?Number(v):v}return result.name?result:null}
["examCategory","examName","examYear","examStage","examSet","examDate","examSource","examSourceTitle","examSourceUrl","examRightsStatus","examRightsReference","examNotes"].forEach(id=>{const el=$("#"+id);if(el){el.addEventListener("input",()=>examMetaTouchedFields.add(id));el.addEventListener("change",()=>examMetaTouchedFields.add(id))}});
function appearanceFor(meta){if(!meta||!meta.name)return null;const examId=clean(meta.examId||meta.exam_id||meta.id),identity=examId||[meta.categoryId||"",meta.name||"",meta.year||"",meta.stage||"",meta.set||""].map(x=>clean(x).toLocaleLowerCase()).join("|");return{appearanceId:identity,examId:examId||null,categoryId:meta.categoryId||"",name:clean(meta.name),year:meta.year||null,stage:clean(meta.stage),set:clean(meta.set),questionNumber:clean(meta.questionNumber||meta.question_number),date:clean(meta.date),sourceTitle:clean(meta.sourceTitle),sourceUrl:clean(meta.sourceUrl)}}
function mergeAppearanceList(current,appearance){const list=Array.isArray(current)?current.slice():[];if(!appearance)return{list,added:false};const exists=list.some(x=>{const oldId=clean(x.appearanceId);if(oldId)return oldId.toLocaleLowerCase()===appearance.appearanceId.toLocaleLowerCase();return [x.categoryId||"",x.name||"",x.year||"",x.stage||"",x.set||""].map(v=>clean(v).toLocaleLowerCase()).join("|")===appearance.appearanceId});if(exists)return{list,added:false};list.push(appearance);return{list,added:true}}
function docData(q,status="draft"){const meta=importExamMetaForQuestion(q)||{},appearance=appearanceFor({...meta,questionNumber:q.questionNumber}),tags=resolveCatalogQuestionTags(q);return{subjectId:subjectId(q.subject),subject:q.subject,chapter:q.chapter,topicId:tags.topicId,topic:tags.topic,subtopicId:tags.subtopicId,subtopic:tags.subtopic,questionText:q.question,questionNumber:q.questionNumber||"",options:q.options,answerKeySeparated:true,explanation:q.explanation||"",difficulty:q.difficulty||"medium",status,exam:meta.name?meta:null,examCategory:meta.categoryId||"",examAppearances:appearance?[appearance]:[],source:q.source||"manual",sourceMetadata:{title:meta.sourceTitle||"",url:meta.sourceUrl||"",rightsStatus:meta.rightsStatus||"pending",rightsReference:meta.rightsReference||"",sourceType:meta.source||""},verificationStatus:"pending",verifiedBy:null,verifiedAt:null,createdAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:user.uid,updatedAt:firebase.firestore.FieldValue.serverTimestamp()}}
function answerData(q){return{correctOptionKey:q.correctOptionKey,updatedAt:firebase.firestore.FieldValue.serverTimestamp(),updatedBy:user.uid}}
function subjectId(s){const value=clean(s),m={"বাংলা":"bn","বাংলা ভাষা ও সাহিত্য":"bn","Bangla":"bn","Bangla Language & Literature":"bn","English":"en","ইংরেজি":"en","ইংরেজি ভাষা ও সাহিত্য":"en","English Language & Literature":"en","গণিত":"math","গাণিতিক যুক্তি":"math","গাণিতিক যুক্তি ও গণিত":"math","Mathematics":"math","Mathematical Reasoning":"math","সাধারণ জ্ঞান":"gk","General Knowledge":"gk","বাংলাদেশ বিষয়াবলি":"gk","বাংলাদেশ বিষয়াবলি":"gk","Bangladesh Affairs":"gk","আন্তর্জাতিক বিষয়াবলি":"gk","আন্তর্জাতিক বিষয়াবলি":"gk","International Affairs":"gk","ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা":"gk","Geography, Environment & Disaster Management":"gk","নৈতিকতা, মূল্যবোধ ও সুশাসন":"gk","Ethics, Values & Good Governance":"gk","সাধারণ বিজ্ঞান":"science","বিজ্ঞান":"science","General Science":"science","কম্পিউটার":"ict","কম্পিউটার ও ICT":"ict","কম্পিউটার ও তথ্যপ্রযুক্তি":"ict","কম্পিউটার ও তথ্য প্রযুক্তি":"ict","Computer & Information Technology":"ict","ICT":"ict","মানসিক দক্ষতা":"mental","Mental Ability":"mental"};return m[value]||encodeURIComponent(value.toLowerCase()).replace(/%/g,"").slice(0,80)||"other"}
function normText(s){return clean(s).toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu,"")}
function questionIdentity(question,options){const opts=options||{};const answers=[opts.A??opts.a??"",opts.B??opts.b??"",opts.C??opts.c??"",opts.D??opts.d??""].map(normText).sort();return [normText(question),...answers].join("|")}
async function existingQuestionKeys(sid){const keys=new Set();let query=db.collection("questions").where("subjectId","==",sid).orderBy(firebase.firestore.FieldPath.documentId()).limit(500),snap;do{snap=await query.get();snap.docs.forEach(d=>keys.add(questionIdentity(d.data().questionText,d.data().options)));if(snap.size===500)query=query.startAfter(snap.docs[snap.docs.length-1]);}while(snap.size===500);return keys}
async function existingQuestionDocs(sid){const map=new Map();let query=db.collection("questions").orderBy(firebase.firestore.FieldPath.documentId()).limit(500),snap;do{snap=await query.get();snap.docs.forEach(d=>{const data=d.data(),key=questionIdentity(data.questionText,data.options);if(key&&(!sid||data.subjectId===sid)&&!map.has(key))map.set(key,d)});if(snap.size===500)query=query.startAfter(snap.docs[snap.docs.length-1]);}while(snap.size===500);return map}
async function duplicate(q){return (await existingQuestionKeys(subjectId(q.subject))).has(questionIdentity(q.question,q.options))}
async function findExistingQuestion(q){const key=questionIdentity(q.question,q.options);if(!key)return null;let query=db.collection("questions").where("questionText","==",clean(q.question)).limit(500),snap;do{snap=await query.get();const found=snap.docs.find(d=>questionIdentity(d.data().questionText,d.data().options)===key);if(found)return found;if(snap.size===500)query=query.startAfter(snap.docs[snap.docs.length-1]);}while(snap.size===500);const local=await existingQuestionDocs(subjectId(q.subject));return local.get(key)||null}
async function mergeExistingQuestionAppearance(q,metaOverride){const key=questionIdentity(q.question,q.options);if(!key)return false;const existing=await findExistingQuestion(q);if(!existing)return false;const current=existing.data()||{};if(current.subjectId!==subjectId(q.subject))throw Error("একই প্রশ্ন অন্য বিষয়ে পাওয়া গেছে। বিষয়-সংঘাত যাচাই ছাড়া স্বয়ংক্রিয়ভাবে একীভূত করা হয়নি; Review-তে পাঠান।");const meta=metaOverride||importExamMetaForQuestion(q)||{},appearance=appearanceFor({...meta,questionNumber:q.questionNumber});if(!appearance)throw Error("একই প্রশ্ন আগে থেকেই আছে। নতুন Exam History যোগ করতে পরীক্ষার নাম/metadata দিন।");const answerSnap=await db.collection("questionAnswers").doc(existing.id).get(),oldAnswer=answerSnap.exists?answerSnap.data()?.correctOptionKey:"";if(oldAnswer&&q.correctOptionKey&&normText(current.options?.[oldAnswer])!==normText(q.options?.[q.correctOptionKey]))throw Error("একই প্রশ্নের সঠিক উত্তর মেলেনি। Answer conflict হওয়ায় স্বয়ংক্রিয়ভাবে merge করা হয়নি; Review প্রয়োজন।");const merged=mergeAppearanceList([...(Array.isArray(current.examAppearances)?current.examAppearances:[]),...(current.exam?[current.exam]:[])],appearance);const preserveExam=!!current.exam?.name;const nextExam=preserveExam?current.exam:(meta.name?meta:null),nextCategory=preserveExam?(current.examCategory||""):(meta.categoryId||""),examChanged=JSON.stringify(current.exam||null)!==JSON.stringify(nextExam)||String(current.examCategory||"")!==String(nextCategory);if(merged.added||examChanged){const patch={examAppearances:merged.list,exam:nextExam,examCategory:nextCategory,updatedAt:firebase.firestore.FieldValue.serverTimestamp()};await existing.ref.update(patch);await syncDashboardDoc("questions",existing.id,{...current,...patch});return true}return true}
async function saveDraft(q,source){if(!valid(q))throw Error("প্রশ্ন, বিষয়, অধ্যায়, চারটি অপশন এবং সঠিক উত্তর পূরণ করুন।");if(await mergeExistingQuestionAppearance({...q,source:source||q.source}))return true;const ref=db.collection("questions").doc(),batch=db.batch(),data=docData({...q,source:source||q.source});batch.set(ref,data);batch.set(db.collection("questionAnswers").doc(ref.id),answerData(q));await batch.commit();await syncDashboardDoc("questions",ref.id,{...data,status:"draft"});return false}
function activate(name){document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));document.querySelectorAll(".tab").forEach(x=>x.hidden=x.id!==name);if(name==="review"){loadUniversalDrafts(true)}if(name==="manual"||name==="bulk")loadChapterCatalog().then(()=>refreshQuestionCatalogSelects())}
document.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>activate(b.dataset.tab));
// Fail open to a usable login screen if Firebase Auth never resolves its initial session.
const authStartupFallback=setTimeout(()=>{const loading=$("#authLoading");if(loading&&!loading.hidden){loading.hidden=true;$("#loginPanel").hidden=false;msg("#loginMsg","সেশন যাচাই করতে বেশি সময় লাগছে। ইন্টারনেট সংযোগ পরীক্ষা করে আবার লগইন করুন।",true)}},12000);
auth.onAuthStateChanged(async u=>{user=u;$("#authLoading").hidden=true;if(!u){$("#loginPanel").hidden=false;$("#app").hidden=true;$("#logout").hidden=true;return}$("#loginPanel").hidden=true;$("#app").hidden=true;$("#authLoading").hidden=false;try{const r=await u.getIdTokenResult();token=r.claims;if(token.admin!==true){msg("#loginMsg","এই অ্যাকাউন্টে প্রশাসনিক অনুমতি নেই।",true);await auth.signOut();return}$("#authLoading").hidden=true;$("#app").hidden=false;$("#logout").hidden=false;$("#userEmail").textContent=u.email||"Admin";loadAdminOverview();await loadReview();loadReviewSourceSummary();loadUniversalStatusSummary();await loadInstitutions();await loadExamMetadata();discoverLatestGithubCsv().catch(()=>{})}catch(err){msg("#loginMsg","সেশন যাচাই করা যায়নি। আবার লগইন করুন।",true);await auth.signOut()}});
$("#loginForm").onsubmit=async e=>{e.preventDefault();msg("#loginMsg","লগইন হচ্ছে…");try{await auth.signInWithEmailAndPassword(clean($("#email").value),$("#password").value)}catch(err){msg("#loginMsg",err.message,true)}};
$("#logout").onclick=()=>auth.signOut();
setInterval(()=>{if(user)discoverLatestGithubCsv()},60000);
setInterval(()=>{if(user&&document.visibilityState==="visible")loadReviewSourceSummary()},30000);
document.addEventListener("visibilitychange",()=>{if(user&&document.visibilityState==="visible")loadReviewSourceSummary()});
$("#manualForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),q={subject:clean(f.get("subject")),chapter:clean(f.get("chapter")),topicId:clean(f.get("topicId")),subtopicId:clean(f.get("subtopicId")),question:clean(f.get("question")),options:{A:clean(f.get("A")),B:clean(f.get("B")),C:clean(f.get("C")),D:clean(f.get("D"))},correctOptionKey:clean(f.get("correct")),difficulty:clean(f.get("difficulty")),explanation:clean(f.get("explanation"))};try{const merged=await saveDraft(q,"manual");e.target.reset();msg("#manualMsg",merged?"নতুন প্রশ্ন তৈরি হয়নি; বিদ্যমান Question ID-এর Exam History আপডেট হয়েছে।":"খসড়া সংরক্ষিত হয়েছে।")}catch(err){msg("#manualMsg",err.message,true)}};
function parseRows(rows){return rows.map(normalize).filter(valid)}
const GITHUB_LATEST_CSV_MANIFEST_URL="https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/question-csv/latest.json";
let latestGithubCsv=null;
async function discoverLatestGithubCsv(){
 const link=$("#latestGithubCsvLink"),status=$("#githubCsvStatus");
 if(status)status.textContent="সর্বশেষ CSV খোঁজা হচ্ছে…";
 try{
  const manifestResponse=await fetch(GITHUB_LATEST_CSV_MANIFEST_URL,{cache:"no-store"});
  if(!manifestResponse.ok)throw Error("সর্বশেষ CSV সূচি পাওয়া যায়নি (HTTP "+manifestResponse.status+")");
  const manifest=await manifestResponse.json();
  if(!manifest.path||!manifest.path.startsWith("data/question-csv/")||!manifest.path.toLowerCase().endsWith(".csv"))throw Error("সর্বশেষ CSV-এর path সূচিতে সঠিক নেই।");
  latestGithubCsv={path:manifest.path,url:"https://raw.githubusercontent.com/MainulRu/ChakriQ/main/"+manifest.path,updatedAt:manifest.updated_at||""};
  link.href="#";link.textContent="সর্বশেষ তৈরি CSV: GitHub থেকে "+manifest.path.split("/").pop();link.hidden=false;
  if(status)status.textContent=(manifest.updated_at?"তৈরির সময়: "+new Date(manifest.updated_at).toLocaleString("bn-BD")+" · ":"")+"সম্পূর্ণ লাইনটিতে ক্লিক করলে CSV Preview আসবে; Import আলাদাভাবে নিশ্চিত করতে হবে।";
 }catch(error){
  latestGithubCsv=null;
  if(link){link.hidden=true;link.removeAttribute("href")}
  if(status)status.textContent="সর্বশেষ CSV লিংক লোড হয়নি: "+error.message;
 }
}
function csvExamInfo(path){
 const folder=path.split("/").slice(-2,-1)[0]||"exam",m=folder.match(/(\d+)(?:st|nd|rd|th)?-bcs/i),yearMatch=folder.match(/(20\d{2})/);
 const ordinal=m?m[1].replace(/\d/g,d=>"০১২৩৪৫৬৭৮৯"[Number(d)])+"তম":"";
 const knownBcsYears={"10":1989,"12":1991,"13":1992};
 const year=yearMatch?Number(yearMatch[1]):(m?knownBcsYears[m[1]]||null:null);
 const name=ordinal?ordinal+" BCS":folder.replace(/[-_]+/g," ").replace(/\b\w/g,c=>c.toUpperCase());
 return {folder,name,year,categoryId:/bcs/i.test(folder)?"bcs":"other",stage:"প্রিলিমিনারি"};
}
async function loadLatestGithubCsv(){
 const link=$("#latestGithubCsvLink");if(!latestGithubCsv){await discoverLatestGithubCsv();if(!latestGithubCsv)throw Error("সর্বশেষ CSV পাওয়া যায়নি।")}
 link.style.pointerEvents="none";msg("#bulkMsg","GitHub থেকে সর্বশেষ CSV আনা হচ্ছে…");
 try{
  const response=await fetch(latestGithubCsv.url,{cache:"no-store"});
  if(!response.ok)throw Error("CSV পাওয়া যায়নি (HTTP "+response.status+")");
  const workbook=XLSX.read(await response.arrayBuffer(),{type:"array"});
  const sheet=workbook.Sheets[workbook.SheetNames[0]];
  const rawRows=XLSX.utils.sheet_to_json(sheet,{defval:""});
  if(!rawRows.length)throw Error("CSV-তে কোনো প্রশ্নের row নেই।");
  const exam=csvExamInfo(latestGithubCsv.path),sourceUrl="https://github.com/MainulRu/ChakriQ/blob/main/"+latestGithubCsv.path;
  const rows=rawRows.map(r=>{
   const get=(...keys)=>{for(const k of keys){const key=Object.keys(r).find(x=>x.toLowerCase().replace(/[ _-]/g,"")===k.toLowerCase().replace(/[ _-]/g,""));if(key!==undefined)return clean(r[key])}return""};
   return {subject:get("subject")||"বিসিএস প্রিলিমিনারি",chapter:get("chapter")||((exam.name+(exam.year?" "+exam.year:""))),question:get("question","question_text"),options:{A:get("option_a","a"),B:get("option_b","b"),C:get("option_c","c"),D:get("option_d","d")},correctOptionKey:optionKey(get("correct_option","answer","correct_answer")),explanation:get("explanation","answer_text"),difficulty:get("difficulty")||"medium",questionNumber:get("question_number","number"),source:"github-csv-import"};
  });
  bulkInvalidCount=rows.filter(q=>!valid(q)).length;bulkRows=rows.filter(valid);
  bulkExamMeta={categoryId:exam.categoryId,name:exam.name,year:exam.year,stage:exam.stage,source:"github_csv",sourceTitle:latestGithubCsv.path.split("/").pop(),sourceUrl,rightsStatus:"pending",rightsReference:"",notes:"GitHub-generated question extraction CSV; imported as Draft and requires human verification."};
  const nums=rows.map(q=>Number(q.questionNumber)).filter(n=>Number.isInteger(n)&&n>0),unique=new Set(nums);
  const missing=nums.length?Array.from({length:Math.max(...nums)},(_,i)=>i+1).filter(n=>!unique.has(n)):[];
  $("#bulkPreview").innerHTML='<p><b>উৎস:</b> '+esc(exam.name)+(exam.year?" · "+exam.year:"")+' · '+esc(latestGithubCsv.path.split("/").pop())+'</p><p>মোট row: '+rows.length+' · বৈধ প্রশ্ন: '+bulkRows.length+' · অবৈধ: '+bulkInvalidCount+'</p><p><b>প্রশ্ন নম্বর:</b> '+(unique.size===nums.length?"ডুপ্লিকেট নেই":"ডুপ্লিকেট/নম্বরবিহীন row আছে")+(missing.length?' · অনুপস্থিত: '+missing.slice(0,30).join(", ")+(missing.length>30?" …":""):"")+'</p><p><b>Import:</b> Draft · <b>যাচাই:</b> মানব যাচাই বাকি · <b>উৎসের অধিকার:</b> pending</p><div class="preview"><table><thead><tr><th>প্রশ্ন নং</th><th>প্রশ্ন</th><th>অপশন ক</th><th>অপশন খ</th><th>উত্তর</th></tr></thead><tbody>'+bulkRows.slice(0,12).map(q=>'<tr><td>'+esc(q.questionNumber)+'</td><td>'+esc(q.question)+'</td><td>'+esc(q.options.A)+'</td><td>'+esc(q.options.B)+'</td><td>'+esc(optionLabel(q.correctOptionKey))+'</td></tr>').join("")+'</tbody></table></div><p class="msg">সব আমদানিকৃত প্রশ্ন Draft থাকবে। বিষয়/অধ্যায় CSV-তে না থাকলে পরীক্ষার নাম অনুযায়ী অস্থায়ী শ্রেণিবিন্যাস করা হয়েছে; পর্যালোচনার সময় ঠিক করুন।</p>';
  $("#saveBulk").disabled=!bulkRows.length;$("#saveBulk").textContent="বৈধ "+bulkRows.length+"টি প্রশ্ন খসড়া করুন";
  msg("#bulkMsg",bulkRows.length?"Preview প্রস্তুত। Import চাপার আগে প্রশ্ন ও উত্তর দেখে নিন।":"কোনো বৈধ প্রশ্ন পাওয়া যায়নি—Import বন্ধ।",!bulkRows.length);
 }catch(error){bulkRows=[];bulkInvalidCount=0;bulkExamMeta=null;$("#saveBulk").disabled=true;$("#bulkPreview").innerHTML="";msg("#bulkMsg","CSV Preview আনা যায়নি: "+error.message,true)}
 finally{link.style.pointerEvents="auto"}
}
$("#latestGithubCsvLink")?.addEventListener("click",async e=>{e.preventDefault();await loadLatestGithubCsv()});
$("#sheetFile").onchange=async e=>{try{bulkExamMeta=null;$("#saveBulk").textContent="বৈধ প্রশ্নগুলো খসড়া করুন";const file=e.target.files[0];if(!file)return;const wb=XLSX.read(await file.arrayBuffer(),{type:"array"});const data=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:""});const normalized=data.map(normalize),invalidRows=normalized.map((q,i)=>({q,row:i+2,reasons:invalidReasons(q)})).filter(x=>x.reasons.length);bulkInvalidCount=invalidRows.length;bulkRows=normalized.filter(valid);$("#bulkPreview").innerHTML='<p>মোট '+data.length+'টি row · বৈধ '+bulkRows.length+'টি · অবৈধ '+bulkInvalidCount+'টি</p><div class="preview"><table><thead><tr><th>বিষয়</th><th>অধ্যায়</th><th>প্রশ্ন</th><th>উত্তর</th></tr></thead><tbody>'+bulkRows.slice(0,8).map(q=>'<tr><td>'+esc(q.subject)+'</td><td>'+esc(q.chapter)+'</td><td>'+esc(q.question)+'</td><td>'+q.correctOptionKey+'</td></tr>').join("")+'</tbody></table></div>'+(invalidRows.length?'<h4>অবৈধ row-এর কারণ</h4><div class="preview"><table><thead><tr><th>Excel row</th><th>প্রশ্ন</th><th>সমস্যা</th></tr></thead><tbody>'+invalidRows.map(x=>'<tr><td>'+x.row+'</td><td>'+esc(x.q.question||"(প্রশ্ন ফাঁকা)")+'</td><td>'+esc(x.reasons.join(", "))+"</td></tr>").join("")+'</tbody></table></div>':"");$("#saveBulk").disabled=!bulkRows.length;msg("#bulkMsg","ফাইল যাচাই হয়েছে। অবৈধ row-এর কারণ Preview-তে দেখানো হয়েছে। আমদানির আগে নমুনা দেখে নিন।")}catch(err){msg("#bulkMsg",err.message,true)}};
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
$("#downloadTemplate").onclick=()=>{const ws=XLSX.utils.aoa_to_sheet([headers,["বাংলা","ব্যাকরণ","বাংলা ভাষার আদি নিদর্শন কোনটি?","চর্যাপদ","শ্রীকৃষ্ণকীর্তন","মঙ্গলকাব্য","গীতগোবিন্দ","A","চর্যাপদ প্রাচীন নিদর্শন।","easy","1"]]);const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Questions");XLSX.writeFile(wb,"chakriq-questions-template.xlsx")};
$("#saveBulk").onclick=async()=>{
 const b=$("#saveBulk");b.disabled=true;
 let saved=0,historyUpdated=0,duplicates=0,failed=0;const failureDetails=[];
 try{
  const existingBySubject=await existingQuestionDocs();
  const seenInFile=new Set(),pending=[],historyJobs=[];
  for(const q of bulkRows){
   const sid=subjectId(q.subject),key=questionIdentity(q.question,q.options);
   if(seenInFile.has(key)){duplicates++;continue}
   seenInFile.add(key);
   const existing=existingBySubject.get(key);
   if(existing){
    if((existing.data()||{}).subjectId!==sid){failed++;failureDetails.push("একই প্রশ্ন ভিন্ন বিষয়ে পাওয়া গেছে; Review প্রয়োজন: "+existing.id);continue}
    const meta=importExamMetaForQuestion(q)||{},appearance=appearanceFor({...meta,questionNumber:q.questionNumber});
    if(appearance)historyJobs.push({doc:existing,appearance,meta});
    else duplicates++;
    continue;
   }
   const meta=importExamMetaForQuestion(q);pending.push({question:q,data:docData({...q,importMetadata:meta,source:q.source||"bulk-import"})});
  }
  for(let i=0;i<pending.length;i+=225){
   const chunk=pending.slice(i,i+225),batch=db.batch();
   for(const item of chunk){
    const ref=db.collection("questions").doc();
    batch.set(ref,item.data);
    batch.set(db.collection("questionAnswers").doc(ref.id),answerData(item.question));
   }
   try{await batch.commit();saved+=chunk.length}
   catch(err){failed+=chunk.length;failureDetails.push("নতুন প্রশ্নের batch: "+(err.code||"")+" "+err.message);console.error("Bulk import batch failed:",err)}
  }
  const historyUpdates=[];
  for(const job of historyJobs){
   try{
    const current=job.doc.data()||{};
    const base=[...(Array.isArray(current.examAppearances)?current.examAppearances:[]),...(current.exam?[current.exam]:[])];
    const merged=mergeAppearanceList(base,job.appearance);
    const meta=job.meta||{};
    const preserveExam=!!current.exam?.name;
    const nextExam=preserveExam?current.exam:(meta.name?meta:null),nextCategory=preserveExam?(current.examCategory||""):(meta.categoryId||"");
    const examChanged=JSON.stringify(current.exam||null)!==JSON.stringify(nextExam)||String(current.examCategory||"")!==String(nextCategory);
    if(merged.added||examChanged)historyUpdates.push({ref:job.doc.ref,list:merged.list,exam:nextExam,examCategory:nextCategory});
    else duplicates++;
   }catch(err){failed++;failureDetails.push("পুরোনো প্রশ্ন "+job.doc.id+": "+(err.code||"")+" "+err.message);console.error("Exam appearance preparation failed:",job.doc.id,err)}
  }
  for(let i=0;i<historyUpdates.length;i+=400){
   const chunk=historyUpdates.slice(i,i+400),batch=db.batch();
   chunk.forEach(item=>batch.update(item.ref,{examAppearances:item.list,exam:item.exam,examCategory:item.examCategory}));
   try{await batch.commit();historyUpdated+=chunk.length}
   catch(err){failed+=chunk.length;failureDetails.push("পুরোনো প্রশ্নের ইতিহাস batch: "+(err.code||"")+" "+err.message);console.error("Exam appearance batch failed:",err)}
  }
  msg("#bulkMsg",saved+"টি নতুন প্রশ্ন খসড়া সংরক্ষিত, "+historyUpdated+"টি পুরোনো প্রশ্নের পরীক্ষার ইতিহাস আপডেট, "+duplicates+"টি পুনরাবৃত্তি বাদ, "+bulkInvalidCount+"টি অবৈধ row, "+failed+"টি সংরক্ষণ ব্যর্থ।"+(failureDetails.length?" ব্যর্থতার কারণ: "+failureDetails.slice(0,6).join(" | "):""),failed>0);
 }catch(err){msg("#bulkMsg","আমদানি করা যায়নি: "+err.message,true)}
 finally{bulkRows=[];bulkInvalidCount=0;bulkExamMeta=null;$("#saveBulk").disabled=true;$("#saveBulk").textContent="বৈধ প্রশ্নগুলো খসড়া করুন";$("#bulkPreview").innerHTML="";$("#sheetFile").value=""}
};
async function loadInstitutions(){
 const box=$("#institutionList"),select=$("#examCategory");if(!box)return;
 try{
  let snap=await db.collection("institutions").get();
  if(snap.empty&&(token?.role==="super_admin"||token?.role==="admin"||user?.email==="mainul.ru.ac.bd@gmail.com")){
   const batch=db.batch();DEFAULT_INSTITUTIONS.forEach((x,i)=>batch.set(db.collection("institutions").doc(x.id),{name:x.name,sortOrder:i,createdAt:firebase.firestore.FieldValue.serverTimestamp(),updatedAt:firebase.firestore.FieldValue.serverTimestamp()}));await batch.commit();snap=await db.collection("institutions").get();
  }
  const loadedInstitutions=snap.docs.map(d=>({id:d.id,...d.data()}));
  if(loadedInstitutions.some(x=>!Number.isFinite(x.sortOrder))){
   loadedInstitutions.sort((a,b)=>(a.name||"").localeCompare(b.name||"","bn"));
   const migrateBatch=db.batch();loadedInstitutions.forEach((x,i)=>migrateBatch.update(db.collection("institutions").doc(x.id),{sortOrder:i}));
   if(loadedInstitutions.length)await migrateBatch.commit();
   institutionRows=loadedInstitutions.map((x,i)=>({...x,sortOrder:i}));
  }else institutionRows=loadedInstitutions.sort((a,b)=>a.sortOrder-b.sortOrder);
  const refreshSelect=()=>{if(select){const selected=select.value;select.innerHTML='<option value="">প্রতিষ্ঠান নির্বাচন করুন</option>'+institutionRows.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("");if(institutionRows.some(x=>x.id===selected))select.value=selected}};
  refreshSelect();
  const persistInstitutionOrder=async()=>{
   try{
    const batch=db.batch();institutionRows.forEach((x,i)=>batch.update(db.collection("institutions").doc(x.id),{sortOrder:i,updatedAt:firebase.firestore.FieldValue.serverTimestamp()}));
    await batch.commit();refreshSelect();msg("#institutionMsg","প্রতিষ্ঠানের নতুন ক্রম সংরক্ষণ হয়েছে।");
   }catch(err){msg("#institutionMsg","ক্রম সংরক্ষণ করা যায়নি: "+err.message,true);await loadInstitutions()}
  };
  const renderRows=()=>{box.innerHTML=institutionRows.length?institutionRows.map((x,i)=>'<article class="reviewitem institution-sort-row" data-institution-row="'+esc(x.id)+'"><b>'+esc(x.name)+'</b><div class="institution-order-controls"><button type="button" class="secondary institution-order-button" data-move-institution="'+esc(x.id)+'" data-direction="-1" aria-label="উপরে নিন" title="উপরে নিন" '+(i===0?'disabled':'')+'>↑</button><button type="button" class="secondary institution-order-button" data-move-institution="'+esc(x.id)+'" data-direction="1" aria-label="নিচে নিন" title="নিচে নিন" '+(i===institutionRows.length-1?'disabled':'')+'>↓</button></div><div class="actions"><button type="button" class="secondary" data-edit-institution="'+esc(x.id)+'">সম্পাদনা</button><button type="button" class="danger" data-delete-institution="'+esc(x.id)+'">মুছুন</button></div><button type="button" class="institution-drag-handle" data-drag-handle="'+esc(x.id)+'" aria-label="প্রতিষ্ঠানটি ধরে সরান" title="ধরে টেনে উপরে–নিচে সরান">↕</button></article>').join(""):'<div class="empty">কোনো প্রতিষ্ঠান পাওয়া যায়নি।</div>'};
  renderRows();
  let draggedRow=null,dragMoved=false,dragPointerY=0,autoScrollFrame=0;
  const autoScroll=()=>{
   if(!draggedRow){autoScrollFrame=0;return}
   const edge=82;
   if(dragPointerY<edge)window.scrollBy(0,-Math.max(5,Math.round((edge-dragPointerY)/3)));
   else if(dragPointerY>window.innerHeight-edge)window.scrollBy(0,Math.max(5,Math.round((dragPointerY-(window.innerHeight-edge))/3)));
   autoScrollFrame=requestAnimationFrame(autoScroll);
  };
  box.onpointerdown=e=>{
   const handle=e.target.closest("[data-drag-handle]");if(!handle)return;
   draggedRow=handle.closest("[data-institution-row]");dragMoved=false;dragPointerY=e.clientY;
   if(!draggedRow)return;
   draggedRow.classList.add("is-dragging");
   handle.setPointerCapture?.(e.pointerId);e.preventDefault();
   if(!autoScrollFrame)autoScrollFrame=requestAnimationFrame(autoScroll);
  };
  box.onpointermove=e=>{
   if(!draggedRow)return;
   dragPointerY=e.clientY;
   const target=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-institution-row]");
   if(!target||target===draggedRow)return;
   const rect=target.getBoundingClientRect(),after=e.clientY>rect.top+rect.height/2;
   box.insertBefore(draggedRow,after?target.nextSibling:target);dragMoved=true;
  };
  const finishReorder=async()=>{
   if(!draggedRow)return;
   draggedRow.classList.remove("is-dragging");draggedRow=null;
   if(autoScrollFrame){cancelAnimationFrame(autoScrollFrame);autoScrollFrame=0}
   if(!dragMoved)return;
   dragMoved=false;
   const ids=Array.from(box.querySelectorAll("[data-institution-row]")).map(row=>row.dataset.institutionRow);
   institutionRows=ids.map(id=>institutionRows.find(x=>x.id===id)).filter(Boolean);
   renderRows();await persistInstitutionOrder();
  };
  box.onpointerup=finishReorder;box.onpointercancel=finishReorder;
  box.onclick=async e=>{
   const edit=e.target.closest("[data-edit-institution]"),cancel=e.target.closest("[data-cancel-institution]"),save=e.target.closest("[data-save-institution]"),del=e.target.closest("[data-delete-institution]"),move=e.target.closest("[data-move-institution]");
   if(move){
    const index=institutionRows.findIndex(x=>x.id===move.dataset.moveInstitution),next=index+Number(move.dataset.direction);
    if(index<0||next<0||next>=institutionRows.length)return;
    [institutionRows[index],institutionRows[next]]=[institutionRows[next],institutionRows[index]];
    renderRows();await persistInstitutionOrder();return;
   }
   if(edit){
    const id=edit.dataset.editInstitution,x=institutionRows.find(y=>y.id===id);if(!x)return;
    renderRows();
    const row=Array.from(box.querySelectorAll("[data-institution-row]")).find(el=>el.dataset.institutionRow===id);if(!row)return;
    row.innerHTML='<label>প্রতিষ্ঠানের নাম<input type="text" data-institution-edit-input name="institution_name_edit_no_autofill" autocomplete="new-password" data-form-type="other" data-lpignore="true" data-1p-ignore="true" autocorrect="off" autocapitalize="none" spellcheck="false" maxlength="160"></label><div class="actions"><button type="button" class="primary" data-save-institution="'+esc(x.id)+'">সংরক্ষণ</button><button type="button" class="secondary" data-cancel-institution="'+esc(x.id)+'">বাতিল</button></div>';
    const field=row.querySelector("[data-institution-edit-input]");field.value=x.name;field.focus();field.setSelectionRange(field.value.length,field.value.length);
    return;
   }
   if(cancel){renderRows();return}
   if(del){deleteInstitution(del.dataset.deleteInstitution);return}
   if(save){
    const id=save.dataset.saveInstitution,row=save.closest("[data-institution-row]"),field=row?.querySelector("[data-institution-edit-input]"),x=institutionRows.find(y=>y.id===id);
    const name=clean(field?.value||"");if(!x||!field||!name){field?.focus();return}
    if(institutionRows.some(y=>y.name.toLocaleLowerCase()===name.toLocaleLowerCase()&&y.id!==id)){msg("#institutionMsg","এই প্রতিষ্ঠানের নাম আগে থেকেই আছে।",true);field.focus();return}
    save.disabled=true;
    try{await db.collection("institutions").doc(id).update({name,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});msg("#institutionMsg","প্রতিষ্ঠানের নাম পরিবর্তন হয়েছে।");await loadInstitutions()}
    catch(err){msg("#institutionMsg","নাম পরিবর্তন করা যায়নি: "+err.message,true);save.disabled=false}
   }
  };
 }catch(e){box.textContent="প্রতিষ্ঠানের তালিকা লোড করা যায়নি: "+e.message}
}
function resetInstitutionForm(){institutionEditId=null;$("#institutionForm").reset();$("#saveInstitution").textContent="প্রতিষ্ঠান যোগ করুন";$("#cancelInstitutionEdit").hidden=true}
async function deleteInstitution(id){
 const x=institutionRows.find(y=>y.id===id);if(!x||!confirm('"'+x.name+'" মুছে ফেলবেন?'))return;
 try{
  const [meta,questions]=await Promise.all([db.collection("examMetadata").where("categoryId","==",id).limit(1).get(),db.collection("questions").where("examCategory","==",id).limit(1).get()]);
  if(!meta.empty||!questions.empty){msg("#institutionMsg","এই প্রতিষ্ঠানটি সংরক্ষিত পরীক্ষার তথ্য বা প্রশ্নে ব্যবহৃত হচ্ছে। আগে সংশ্লিষ্ট তথ্য সরান/পরিবর্তন করুন।",true);return}
  await db.collection("institutions").doc(id).delete();if(institutionEditId===id)resetInstitutionForm();msg("#institutionMsg","প্রতিষ্ঠান মুছে ফেলা হয়েছে।");await loadInstitutions();
 }catch(e){msg("#institutionMsg","মুছে ফেলা যায়নি: "+e.message,true)}
}
$("#institutionForm")?.addEventListener("submit",async e=>{e.preventDefault();const name=clean($("#institutionName").value);if(!name)return;
 try{const duplicate=institutionRows.some(x=>x.name.toLocaleLowerCase()===name.toLocaleLowerCase()&&x.id!==institutionEditId);if(duplicate)throw Error("এই প্রতিষ্ঠানের নাম আগে থেকেই আছে।");
  if(institutionEditId)await db.collection("institutions").doc(institutionEditId).update({name,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
  else{const ref=db.collection("institutions").doc();await ref.set({name,sortOrder:institutionRows.length,createdAt:firebase.firestore.FieldValue.serverTimestamp(),updatedAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:user.uid})}
  msg("#institutionMsg",institutionEditId?"প্রতিষ্ঠানের নাম পরিবর্তন হয়েছে।":"নতুন প্রতিষ্ঠান যোগ হয়েছে।");resetInstitutionForm();await loadInstitutions();
 }catch(err){msg("#institutionMsg","প্রতিষ্ঠানের নাম সংরক্ষণ করা যায়নি: "+(err.code?err.code+" — ":"")+err.message,true)}
});
$("#cancelInstitutionEdit")?.addEventListener("click",resetInstitutionForm);
async function loadExamMetadata(){try{const snap=await db.collection("examMetadata").orderBy("createdAt","desc").limit(50).get();const rows=snap.docs.map(d=>({id:d.id,...d.data()}));$("#examHistory").innerHTML=rows.map(x=>'<div class="reviewitem"><b>'+esc(x.name)+'</b> · '+esc(x.year||"সাল নেই")+' · '+esc(x.stage||"")+'<div class="actions"><button class="secondary" data-edit-exam-meta="'+x.id+'">সম্পাদনা</button><button class="danger" data-delete-exam-meta="'+x.id+'">মুছুন</button></div></div>').join("")||'<p>এখনো কোনো পরীক্ষার তথ্য সংরক্ষণ করা হয়নি।</p>';rows.forEach(x=>{const edit=$("#examHistory [data-edit-exam-meta=\""+x.id+"\"]");const del=$("#examHistory [data-delete-exam-meta=\""+x.id+"\"]");if(edit)edit.onclick=()=>editExamMetadata(x);if(del)del.onclick=()=>deleteExamMetadata(x)});if(rows.length&&!examMetaDocId){examMeta=rows[0];examMetaDocId=rows[0].id;fillExamMetadata(examMeta)}window.dispatchEvent(new Event("chakriq:exam-metadata-ready"))}catch(err){msg("#examMsg","পরীক্ষার তথ্য লোড করা যায়নি: "+err.message,true)}}
function fillExamMetadata(x){examMetaTouchedFields.clear();examMetaExplicitForImport=false;$("#examCategory").value=x.categoryId||"bcs";$("#examName").value=x.name||"";$("#examYear").value=x.year||"";$("#examStage").value=x.stage||"";$("#examSet").value=x.set||"";$("#examDate").value=x.date||"";$("#examSource").value=x.source||"";$("#examSourceTitle").value=x.sourceTitle||"";$("#examSourceUrl").value=x.sourceUrl||"";$("#examRightsStatus").value=x.rightsStatus||"pending";$("#examRightsReference").value=x.rightsReference||"";$("#examNotes").value=x.notes||"";$("#saveExamMeta").textContent="পরিবর্তন সংরক্ষণ"}
function editExamMetadata(x){examMetaDocId=x.id;examMeta=x;fillExamMetadata(x);$("#examMsg").textContent="তথ্য সম্পাদনার জন্য লোড হয়েছে।";$("#examName").scrollIntoView({behavior:"smooth",block:"center"})}
async function deleteExamMetadata(x){if(!confirm('"'+(x.name||"এই পরীক্ষার তথ্য")+'" মুছে ফেলবেন?'))return;try{await db.collection("examMetadata").doc(x.id).delete();if(examMetaDocId===x.id){examMetaDocId=null;examMeta=null;$("#examCategory").value="bcs";["examName","examYear","examStage","examSet","examDate","examSource","examSourceTitle","examSourceUrl","examRightsReference","examNotes"].forEach(id=>$("#"+id).value="");$("#examRightsStatus").value="pending";$("#saveExamMeta").textContent="পরীক্ষার তথ্য সংরক্ষণ"}msg("#examMsg","পরীক্ষার তথ্য মুছে ফেলা হয়েছে।");await loadExamMetadata()}catch(err){msg("#examMsg","মুছে ফেলা যায়নি: "+err.message,true)}}
$("#saveExamMeta").onclick=async()=>{const next={categoryId:clean($("#examCategory").value)||"bcs",name:clean($("#examName").value),year:Number($("#examYear").value)||null,stage:clean($("#examStage").value),set:clean($("#examSet").value),date:clean($("#examDate").value),source:clean($("#examSource").value),sourceTitle:clean($("#examSourceTitle").value),sourceUrl:clean($("#examSourceUrl").value),rightsStatus:clean($("#examRightsStatus").value)||"pending",rightsReference:clean($("#examRightsReference").value),notes:clean($("#examNotes").value)};if(!next.name){msg("#examMsg","পরীক্ষার নাম দিন।",true);return}try{if(examMetaDocId){await db.collection("examMetadata").doc(examMetaDocId).update({...next,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});msg("#examMsg","পরীক্ষার তথ্য পরিবর্তন সংরক্ষণ হয়েছে।")}else{const ref=await db.collection("examMetadata").add({...next,createdAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:user.uid});examMetaDocId=ref.id;msg("#examMsg","পরীক্ষার তথ্য সংরক্ষণ হয়েছে।")}examMeta={...next,id:examMetaDocId};await loadExamMetadata();examMetaExplicitForImport=true}catch(err){msg("#examMsg","সংরক্ষণ করা যায়নি: "+err.message,true)}};
if(window.pdfjsLib)pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
function repairBanglaOcrText(value){
 // Do not guess Bengali words with a growing list of PDF-specific regexes.
 // Preserve the OCR result; only apply Unicode and whitespace normalization.
 return String(value||"").normalize("NFC")
  .replace(/\r\n?/g,"\n")
  .replace(/[\u00a0\u2007\u202f\t]+/g," ")
  .replace(/[\u200b-\u200f\uFEFF]/g,"")
  .split("\n").map(line=>line.replace(/ {2,}/g," ").trim()).join("\n");
}
window.repairBanglaOcrText=repairBanglaOcrText;
function banglaTextQuality(value,confidence=0){
 const text=String(value||"").normalize("NFC"),compact=text.replace(/\s/g,"");
 if(!compact)return -100;
 const chars=[...text],bangla=(text.match(/[\u0980-\u09FF]/g)||[]).length;
 const latin=(text.match(/[A-Za-z]/g)||[]).length;
 const words=text.split(/\s+/).filter(Boolean);
 const tiny=words.filter(w=>/^[\u0980-\u09FF]{1,2}$/.test(w)).length;
 const fragments=words.filter(w=>/^[িীুূেৈোৌৃৗ্]+$/u.test(w)).length;
 const invalid=(text.match(/[�□]/g)||[]).length;
 const replacementPenalty=invalid*12+fragments*2;
 const languageRatio=bangla/Math.max(1,chars.length);
 const scriptBalance=Math.min(1,languageRatio*2.2);
 const wordPenalty=(tiny/Math.max(1,words.length))*1.4;
 const latinPenalty=(latin/Math.max(1,chars.length))*0.35;
 return scriptBalance*3.2-wordPenalty-latinPenalty-replacementPenalty+Math.max(0,Math.min(100,confidence))*.018+Math.min(compact.length,1200)/1200*.25;
}
function shouldUseBanglaOcr(value){
 const text=String(value||"");
 const compact=text.replace(/\s/g,"");
 const bangla=(text.match(/[\u0980-\u09FF]/g)||[]).length;
 // Any meaningful Bengali PDF text is checked against a rendered-page OCR.
 // This catches plausible-looking but wrongly mapped embedded font text.
 return compact.length<80||bangla>=20||/[�□]/.test(text);
}
async function recognizeBanglaPage(page,worker){
 const viewport=page.getViewport({scale:2.5}); // about 180 DPI at PDF.js's 72-DPI base
 const canvas=document.createElement("canvas");
 try{
  canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  const context=canvas.getContext("2d",{willReadFrequently:true});
  if(!context)throw Error("OCR canvas তৈরি করা যায়নি");
  context.fillStyle="#fff";context.fillRect(0,0,canvas.width,canvas.height);
  await page.render({canvasContext:context,viewport}).promise;
  // Mild grayscale/contrast enhancement; avoid hard thresholding that destroys Bengali matras.
  const frame=context.getImageData(0,0,canvas.width,canvas.height),pixels=frame.data;
  for(let i=0;i<pixels.length;i+=4){
   const gray=.299*pixels[i]+.587*pixels[i+1]+.114*pixels[i+2];
   const enhanced=Math.max(0,Math.min(255,(gray-128)*1.28+128));
   pixels[i]=pixels[i+1]=pixels[i+2]=enhanced;
  }
  context.putImageData(frame,0,0);
  const result=await worker.recognize(canvas);
  const recognized=repairBanglaOcrText(result.data?.text||"");
  const words=(result.data?.words||[]).filter(word=>word.text&&word.bbox).map(word=>({
   text:String(word.text),x:word.bbox.x0/canvas.width,y:word.bbox.y0/canvas.height,
   w:(word.bbox.x1-word.bbox.x0)/canvas.width,h:(word.bbox.y1-word.bbox.y0)/canvas.height,
   confidence:Number(word.confidence)||0
  }));
  return{text:recognized,confidence:Number(result.data?.confidence)||0,layout:{width:viewport.width,height:viewport.height,words}};
 }finally{canvas.width=0;canvas.height=0}
}
function pdfItemsToText(items,pageWidth=0){
 const source=(items||[]).filter(item=>typeof item.str==="string"&&item.str.trim()).map(item=>({
  x:Number(item.transform?.[4]||0),y:Number(item.transform?.[5]||0),
  width:Number(item.width)||0,
  fontSize:Math.hypot(Number(item.transform?.[0]||0),Number(item.transform?.[1]||0))||12,
  text:item.str
 }));
 if(!source.length)return "";
 // Detect a genuine two-column gutter from the largest horizontal gap.
 // This prevents left and right column text on the same baseline being interleaved.
 const starts=[...new Set(source.map(item=>Math.round(item.x)))].sort((a,b)=>a-b);
 let splitAt=-1,largestGap=0;
 for(let i=1;i<starts.length;i++){
  const gap=starts[i]-starts[i-1];
  if(gap>largestGap){largestGap=gap;splitAt=(starts[i]+starts[i-1])/2}
 }
 const minGutter=Math.max(28,(Number(pageWidth)||600)*0.075);
 const left=splitAt>0?source.filter(item=>item.x<splitAt):[];
 const right=splitAt>0?source.filter(item=>item.x>=splitAt):[];
 const twoColumns=largestGap>=minGutter&&left.length>=4&&right.length>=4;
 const columns=twoColumns?[left,right]:[source];
 const renderColumn=itemsInColumn=>{
  const lines=[];
  for(const item of itemsInColumn){
   let line=lines.find(value=>Math.abs(value.y-item.y)<3);
   if(!line){line={y:item.y,items:[]};lines.push(line)}
   line.items.push(item);
  }
  return lines.sort((a,b)=>b.y-a.y).map(line=>{
   const ordered=line.items.sort((a,b)=>a.x-b.x);let result="",previous=null;
   for(const item of ordered){
    if(previous){
     const gap=item.x-(previous.x+previous.width);
     const threshold=Math.max(1.1,Math.min(4,Math.max(previous.fontSize,item.fontSize)*0.18));
     if(gap>threshold&&!/\s$/.test(result)&&!/^\s/.test(item.text))result+=" ";
    }
    result+=item.text;previous=item;
   }
   return result.replace(/\s+/g," ").trim();
  }).filter(Boolean);
 };
 return columns.map(renderColumn).map(lines=>lines.join("\n")).filter(Boolean).join("\n");
}
$("#extractBtn").onclick=async()=>{
 const files=Array.from($("#sourceFile").files||[]);
 if(!files.length){msg("#extractMsg","এক বা একাধিক PDF/ছবি নির্বাচন করুন।",true);return}
 if(!window.pdfjsLib||!window.Tesseract){msg("#extractMsg","PDF/OCR লাইব্রেরি লোড হয়নি। পৃষ্ঠা রিফ্রেশ করে আবার চেষ্টা করুন।",true);return}
 const totalBytes=files.reduce((n,f)=>n+f.size,0);
 if(totalBytes>100*1024*1024){msg("#extractMsg","সব ফাইল মিলিয়ে সর্বোচ্চ ১০০ MB নির্বাচন করুন।",true);return}
 const out=$("#extractedText"),extractButton=$("#extractBtn");if(extractButton.disabled)return;extractButton.disabled=true;let worker=null,pages=0,completed=0;
 try{
  for(let fi=0;fi<files.length;fi++){
   const file=files[fi],isPdf=file.type==="application/pdf"||file.name.toLowerCase().endsWith(".pdf");
   msg("#extractMsg","ফাইল "+(fi+1)+"/"+files.length+" পড়া হচ্ছে: "+file.name);
   if(isPdf){
    const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;
    try{
     if(pages+pdf.numPages>300)throw Error("সব PDF মিলিয়ে সর্বোচ্চ ৩০০ পৃষ্ঠা দেওয়া যাবে।");
     for(let n=1;n<=pdf.numPages;n++){
      pages++;msg("#extractMsg",file.name+" · পৃষ্ঠা "+n+"/"+pdf.numPages+" পড়া হচ্ছে…");
      const page=await pdf.getPage(n),content=await page.getTextContent(),pageViewport=page.getViewport({scale:1}),pageWidth=pageViewport.width;let text=repairBanglaOcrText(pdfItemsToText(content.items,pageWidth));
      if(shouldUseBanglaOcr(text)){
       msg("#extractMsg",file.name+" · পৃষ্ঠা "+n+"/"+pdf.numPages+" · Text Layer ও বাংলা OCR মিলিয়ে দেখা হচ্ছে…");
       if(!worker)worker=await Tesseract.createWorker("eng+ben");
       const ocr=await recognizeBanglaPage(page,worker);
       const embeddedScore=banglaTextQuality(text,0),ocrScore=banglaTextQuality(ocr.text,ocr.confidence);
       // Prefer OCR only when it has usable confidence and materially better Bengali text quality.
       if(ocr.confidence>=48&&(ocrScore>embeddedScore+0.12||embeddedScore<0.35)){text=ocr.text;}
      }
      out.value+="\n[ফাইল: "+file.name+" · পৃষ্ঠা "+n+"]\n"+repairBanglaOcrText(text);
      completed++;await page.cleanup();
     }
    }finally{await pdf.destroy()}
   }else if(file.type.startsWith("image/")){
    pages++;if(pages>300)throw Error("একবারে সর্বোচ্চ ৩০০টি পৃষ্ঠা/ছবি দেওয়া যাবে।");
    if(!worker)worker=await Tesseract.createWorker("eng+ben");
    const result=await worker.recognize(file);
    out.value+="\n[ছবি: "+file.name+"]\n"+repairBanglaOcrText(result.data.text);completed++;
   }else throw Error("শুধু PDF বা ছবি নির্বাচন করুন: "+file.name);
  }
  msg("#extractMsg",files.length+"টি ফাইল থেকে "+completed+" পৃষ্ঠা/ছবির লেখা সংগ্রহ সম্পন্ন। এখন Script দিয়ে প্রশ্ন সাজান।");
 }catch(err){msg("#extractMsg","লেখা সংগ্রহ "+(completed?"আংশিক ":"")+"ব্যর্থ: "+err.message+"। ইতিমধ্যে পাওয়া লেখা রাখা হয়েছে।",true)}
 finally{if(worker){try{await worker.terminate()}catch(err){console.warn("OCR worker cleanup failed:",err)}}if(extractButton)extractButton.disabled=false;}
};
$("#saveExtract").onclick=async()=>{const q={subject:clean($("#extractSubject").value),chapter:clean($("#extractChapter").value),question:clean($("#extractQuestion").value),options:{A:clean($("#extractA").value),B:clean($("#extractB").value),C:clean($("#extractC").value),D:clean($("#extractD").value)},correctOptionKey:clean($("#extractCorrect").value),explanation:clean($("#extractExplanation").value)};try{const merged=await saveDraft(q,"pdf-image-ocr");msg("#extractMsg",merged?"নতুন প্রশ্ন তৈরি হয়নি; বিদ্যমান Question ID-এর Exam History আপডেট হয়েছে।":"OCR থেকে পাওয়া প্রশ্ন খসড়া হয়েছে।")}catch(err){msg("#extractMsg",err.message,true)}};
let reviewLoadVersion=0;
function fillCombinedReviewFilters(){
 const subjectValues=new Set(),examValues=new Set(),yearValues=new Set(),setValues=new Set();
 const groups=[...reviewExamGroups,...universalReviewGroups];
 groups.forEach(g=>(g.items||[]).forEach(item=>{
  if(item.subjectFilterValue)subjectValues.add(item.subjectFilterValue);
  (item.examFilterValues||[]).forEach(v=>v&&examValues.add(v));
  (item.yearFilterValues||[]).forEach(v=>v&&yearValues.add(String(v)));
  (item.setFilterValues||[]).forEach(v=>v&&setValues.add(v));
 }));
 const fill=(selector,values,label)=>{const el=$(selector);if(!el)return;const old=el.value;el.innerHTML='<option value="">'+label+'</option>'+[...values].filter(Boolean).sort((a,b)=>a.localeCompare(b,"bn",{numeric:true})).map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join("");if([...el.options].some(o=>o.value===old))el.value=old};
 fill("#reviewSubjectFilter",subjectValues,"সব বিষয়");fill("#reviewExamFilter",examValues,"সব পরীক্ষা");fill("#reviewYearFilter",yearValues,"সব সাল");fill("#reviewSetFilter",setValues,"সব সেট");
}
async function loadReview(reset=true){
 if(!user)return;
 // MCQ Draft/Review content is sourced only from the GitHub Universal Dataset.
 // Firebase is intentionally not queried here.
 reviewExamGroups=[];reviewFilteredItems=[];reviewPage=0;
 if($("#draftCount"))$("#draftCount").textContent=Number(universalDraftTotal||0).toLocaleString("bn-BD");
 if($("#dashPending"))$("#dashPending").textContent=Number(universalDraftTotal||0).toLocaleString("bn-BD");
 fillCombinedReviewFilters();renderReviewPage();
}
function renderReviewPage(){
 const list=$("#reviewList");if(!list)return;
 const subject=$("#reviewSubjectFilter")?.value||"",exam=$("#reviewExamFilter")?.value||"",year=$("#reviewYearFilter")?.value||"",status=$("#reviewStatusFilter")?.value||"",set=$("#reviewSetFilter")?.value||"",term=($("#reviewSearch")?.value||"").trim().toLocaleLowerCase();
 const sourceGroups=[...reviewExamGroups,...universalReviewGroups],reviewExamOrder=[...new Set(sourceGroups.flatMap(g=>(g.items||[]).flatMap(item=>item.examFilterValues||[])).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"bn",{numeric:true})),reviewExamRank=new Map(reviewExamOrder.map((name,index)=>[name,index])),groupExamRank=g=>(g.items||[]).reduce((best,item)=>(item.examFilterValues||[]).reduce((rank,name)=>Math.min(rank,reviewExamRank.has(name)?reviewExamRank.get(name):Number.MAX_SAFE_INTEGER),best),Number.MAX_SAFE_INTEGER);sourceGroups.sort((a,b)=>groupExamRank(a)-groupExamRank(b));const all=sourceGroups.flatMap((g,gi)=>(g.items||[]).map(item=>({...item,groupIndex:gi,group:g}))).filter(x=>(!subject||x.subjectFilterValue===subject)&&(!exam||(x.examFilterValues||[]).includes(exam))&&(!year||(x.yearFilterValues||[]).includes(year))&&(!set||(x.setFilterValues||[]).includes(set))&&(!status||x.q.status===status)&&(!term||String(x.q.questionText||"").toLocaleLowerCase().includes(term)));
 reviewFilteredItems=all;const pages=Math.max(1,Math.ceil(all.length/50));reviewPage=Math.min(reviewPage,pages-1);const pageItems=all.slice(reviewPage*50,(reviewPage+1)*50),permissions=reviewPermissions(),grouped=new Map();
 pageItems.forEach(x=>{if(!grouped.has(x.groupIndex))grouped.set(x.groupIndex,{...x.group,groupIndex:x.groupIndex,items:[]});grouped.get(x.groupIndex).items.push(x)});
 list.innerHTML=[...grouped.values()].map(g=>{
  const ready=g.items.filter(x=>x.structurallyValid&&x.q.status!=="published").length,meta=[g.category,g.year,g.stage,g.set].filter(Boolean).join(" · ");
  const cards=g.items.map((item,i)=>{
   const q=item.q;let actions="";
   if(item.universalId){
    if(q.status!=="published")actions+=(permissions.canEdit?'<button class="secondary" data-edit="universal:'+esc(item.universalId)+'">এডিট</button>':"");
    actions+=(q.status!=="published"&&permissions.canVerify&&q.verificationStatus!=="verified"?'<button class="secondary" data-universal-verify="'+esc(item.universalId)+'" data-universal-verify-status="'+esc(q.status)+'">মানব যাচাই সম্পন্ন</button>':q.status!=="published"&&q.verificationStatus==="verified"?'<span class="tag">আগে যাচাই হয়েছে</span>':"");
    if(q.status!=="published")actions+=(permissions.canPublish?'<button class="primary" data-universal-publish="'+esc(item.universalId)+'" '+(!item.structurallyValid?"disabled":"")+'>আলাদাভাবে প্রকাশ</button>':"");
    if(q.status!=="published")actions+=(permissions.canVerify&&q.status!=="review"?'<button class="secondary" data-universal-review="'+esc(item.universalId)+'">পর্যালোচনায় রাখুন</button>':"");
    if(q.status!=="published")actions+=(permissions.canVerify&&q.status==="review"?'<button class="secondary" data-universal-draft="'+esc(item.universalId)+'">Draft করুন</button>':"");
    if(q.status!=="published")actions+=(permissions.canDelete?'<button class="danger" data-universal-delete="'+esc(item.universalId)+'">মুছে ফেলুন</button>':"");
   }else{
    actions+=(permissions.canEdit?'<button class="secondary" data-edit="'+item.id+'">এডিট</button>':"");
    actions+=(permissions.canVerify&&q.verificationStatus!=="verified"?'<button class="secondary" data-verify="'+item.id+'">মানব যাচাই সম্পন্ন</button>':q.verificationStatus==="verified"?'<span class="tag">আগে যাচাই হয়েছে</span>':"");
    actions+=(permissions.canPublish?'<button class="primary" data-publish="'+item.id+'" '+(q.verificationStatus!=="verified"?"disabled":"")+'>আলাদাভাবে প্রকাশ</button>':"");
    actions+=(permissions.canVerify&&q.status!=="review"?'<button class="secondary" data-review="'+item.id+'">পর্যালোচনায় রাখুন</button>':"");
    actions+=(permissions.canDelete?'<button class="danger" data-delete="'+item.id+'">মুছে ফেলুন</button>':"");
   }
   const source="GitHub Universal Dataset";
   return '<article class="reviewitem" data-id="'+esc(item.universalId||item.id)+'"><div class="reviewquestionhead"><span class="tag">'+esc(q.status)+'</span><span>'+esc(q.subject||q.subjectId||"বিষয় নেই")+' · '+esc(q.chapter||"অধ্যায় নির্ধারিত নয়")+'</span><span class="reviewvalidity">'+(item.structurallyValid?"উত্তর ও অপশন পাওয়া গেছে":"তথ্য অসম্পূর্ণ")+'</span></div><h3>'+(i+1)+'. '+esc(q.questionText)+'</h3><p>ক. '+esc(q.options?.A||"")+' · খ. '+esc(q.options?.B||"")+'</p><p>গ. '+esc(q.options?.C||"")+' · ঘ. '+esc(q.options?.D||"")+'</p><p><b>সঠিক উত্তর:</b> '+esc(optionLabel(item.answer))+' · '+esc(q.explanation||"ব্যাখ্যা দেওয়া হয়নি")+'</p><p><b>উৎস:</b> '+esc(q.sourceMetadata?.title||q.sourceMetadata?.file||source)+' · <b>অধিকার:</b> '+esc(q.sourceMetadata?.rightsStatus||"দেওয়া হয়নি")+' · <b>যাচাই:</b> '+esc(q.verificationStatus||"pending")+'</p><div class="actions">'+actions+'</div></article>';
  }).join("");
  return '<section class="reviewgroup"><div class="reviewgrouphead"><div><h3>'+esc(g.title)+'</h3><p>'+esc(meta||"পরীক্ষার সেট")+' · এই পৃষ্ঠায় '+g.items.length+'টি</p></div><span class="tag">'+ready+'/'+g.items.length+' প্রস্তুত</span></div>'+(permissions.canPublish?'<div class="reviewbulk"><b>'+ready+'টি প্রকাশযোগ্য</b><button class="primary" data-bulk-publish-page="'+g.groupIndex+'" '+(!ready?"disabled":"")+'>'+ready+'টি প্রকাশ করুন</button></div>':"")+cards+'</section>';
 }).join("")||'<div class="empty">এই ফিল্টারে কোনো প্রশ্ন পাওয়া যায়নি।</div>';
 const ready=pageItems.filter(x=>x.structurallyValid&&x.q.status!=="published").length,filteredReady=all.filter(x=>x.structurallyValid&&x.q.status!=="published").length,bar=$("#reviewPageActions");if(bar){bar.hidden=!pageItems.length||!permissions.canPublish;$("#reviewPageSummary").textContent="এই পৃষ্ঠায় "+pageItems.length.toLocaleString("bn-BD")+"টি · প্রকাশযোগ্য "+ready.toLocaleString("bn-BD")+"টি";$("#publishReviewPage").disabled=!ready;$("#publishReviewPage").textContent="এই পৃষ্ঠার "+ready.toLocaleString("bn-BD")+"টি প্রকাশ করুন"}const filterBar=$("#reviewFilterActions");if(filterBar){filterBar.hidden=!all.length||!permissions.canPublish;$("#reviewFilterSummary").textContent="ফিল্টারে "+all.length.toLocaleString("bn-BD")+"টি · প্রকাশযোগ্য "+all.filter(x=>x.structurallyValid).length.toLocaleString("bn-BD")+"টি";$("#publishReviewFiltered").disabled=!filteredReady;$("#publishReviewFiltered").textContent="ফিল্টারে মেলা সব "+filteredReady.toLocaleString("bn-BD")+"টি প্রকাশ করুন"}else $("#reviewFilterSummary").textContent="ফিল্টারে "+all.length.toLocaleString("bn-BD")+"টি · প্রকাশযোগ্য "+all.filter(x=>x.structurallyValid).length.toLocaleString("bn-BD")+"টি";$("#reviewPageStatus").textContent="পৃষ্ঠা "+(reviewPage+1)+" / "+pages+" · "+pageItems.length+"টি";$("#reviewPrevPage").disabled=reviewPage===0;$("#reviewNextPage").disabled=reviewPage>=pages-1;
 list.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editQuestion(b.dataset.edit));
 list.querySelectorAll("[data-verify]").forEach(b=>b.onclick=()=>verifyQuestion(b.dataset.verify));
 list.querySelectorAll("[data-publish]").forEach(b=>b.onclick=()=>changeStatus(b.dataset.publish,"published"));
 list.querySelectorAll("[data-review]").forEach(b=>b.onclick=()=>changeStatus(b.dataset.review,"review"));
 list.querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>{if(confirm("প্রশ্নটি মুছে ফেলবেন?"))deleteQuestion(b.dataset.delete)});
 list.querySelectorAll("[data-universal-verify]").forEach(b=>b.onclick=async()=>{try{await universalReviewApi({action:b.dataset.universalVerifyStatus==="published"?"verifyPublished":"verifyDraft",id:b.dataset.universalVerify});await loadUniversalDrafts(true)}catch(error){alert("মানব যাচাই সম্পন্ন হয়নি: "+error.message)}});
 list.querySelectorAll("[data-universal-publish]").forEach(b=>b.onclick=()=>changeStatus(b.dataset.universalPublish,"published","universal"));
 list.querySelectorAll("[data-universal-review]").forEach(b=>b.onclick=()=>changeStatus(b.dataset.universalReview,"review","universal"));
 list.querySelectorAll("[data-universal-draft]").forEach(b=>b.onclick=()=>changeStatus(b.dataset.universalDraft,"draft","universal"));
 list.querySelectorAll("[data-universal-delete]").forEach(b=>b.onclick=()=>{if(confirm("Universal DB প্রশ্নটি মুছে ফেলবেন?"))deleteQuestion(b.dataset.universalDelete,"universal")});
 list.querySelectorAll("[data-bulk-publish-page]").forEach(b=>b.onclick=()=>publishReviewItems(pageItems.filter(x=>x.groupIndex===Number(b.dataset.bulkPublishPage))));
}
async function publishReviewItems(items,buttonSelector="#publishReviewPage"){
 let published=0;
 try{
  if(!reviewPermissions().canPublish)throw Error("প্রকাশের অনুমতি শুধু Admin/Super Admin-এর আছে।");
  const candidates=items.filter(x=>x.structurallyValid&&x.q.status!=="published");
  const publishExamFilter=String($("#reviewExamFilter")?.value||"").trim();
  // Exam selection is optional when publishing a filtered set. If selected,
  // every candidate must have that exact exam in its history.
  if(publishExamFilter&&candidates.some(x=>!(Array.isArray(x.examFilterValues)&&x.examFilterValues.includes(publishExamFilter))))throw Error("নির্বাচিত পরীক্ষার বাইরের প্রশ্ন পাওয়া গেছে; প্রকাশ বন্ধ করা হয়েছে.");
  if(!candidates.length)throw Error("প্রকাশযোগ্য সম্পূর্ণ প্রশ্ন নেই।");
  if(candidates.some(x=>!x.universalId))throw Error("GitHub নয় এমন প্রশ্ন পাওয়া গেছে; প্রকাশ বন্ধ করা হয়েছে।");
  // Count unique question IDs, not repeated rows in a filtered/grouped view.
  const ready=[...new Map(candidates.map(item=>[String(item.universalId),item])).values()];
  const invalid=items.length-candidates.length;
  if(!confirm("ফিল্টারে মেলা মোট "+items.length+"টি প্রশ্নের মধ্যে "+ready.length+"টি স্বতন্ত্র সম্পূর্ণ প্রশ্ন প্রকাশ করবেন?"+(invalid?"\\nতথ্য অসম্পূর্ণ "+invalid+"টি প্রশ্ন বাদ থাকবে.":"")+"\\n\\nপ্রতিটি প্রশ্ন GitHub-এ লিখে আবার পড়ে Published নিশ্চিত করা হবে."))return;
  const button=$(buttonSelector);if(button){button.disabled=true;button.textContent="প্রকাশ হচ্ছে…"}
  const failures=[];
  for(let offset=0;offset<ready.length;offset+=100){
   const ids=ready.slice(offset,offset+100).map(item=>String(item.universalId));
   let result;
   try{result=await universalReviewApi({action:"publishDraftBulk",ids,...(publishExamFilter?{publishExamName:publishExamFilter}:{})});}
   catch(error){failures.push(...ids.map(id=>({id,message:String(error.message||error)})));break;}
   const confirmed=new Set((result.published||[]).filter(x=>x.status==="published").map(x=>String(x.id)));
   const reasons=new Map((result.failed||[]).map(x=>[String(x.id),String(x.message||"অজানা সমস্যা")]));
   for(const id of ids){if(confirmed.has(id))published++;else failures.push({id,message:reasons.get(id)||"GitHub read-back নিশ্চিত হয়নি।"});}
   if(button)button.textContent="প্রকাশ হচ্ছে… "+Math.min(offset+ids.length,ready.length)+"/"+ready.length;
  }
  if(failures.length)throw Error("ব্যর্থ: "+failures.length+"টি\n"+failures.map(x=>x.id+" — "+x.message).join("\n"));
  await loadAdminPreviousQuestions();
  alert(published+"টি প্রশ্ন GitHub-এ যাচাই করে প্রকাশ হয়েছে। MCQ Management-এর Published সংখ্যা আপডেট হয়েছে।");
  await loadReview();await loadUniversalDrafts(true);
 }catch(e){
  await loadAdminPreviousQuestions();
  alert((published?published+"টি প্রশ্ন GitHub-এ যাচাই করে প্রকাশ হয়েছে; বাকি অংশ হয়নি। ":"প্রকাশ করা যায়নি: ")+e.message);
  await loadReview();await loadUniversalDrafts(true);
 }finally{const button=$(buttonSelector);if(button)button.disabled=false}
}
$("#reviewSubjectFilter")?.addEventListener("change",()=>{reviewPage=0;renderReviewPage()});$("#reviewExamFilter")?.addEventListener("change",()=>{reviewPage=0;renderReviewPage()});$("#reviewYearFilter")?.addEventListener("change",()=>{reviewPage=0;renderReviewPage()});$("#reviewSetFilter")?.addEventListener("change",()=>{reviewPage=0;renderReviewPage()});$("#reviewStatusFilter")?.addEventListener("change",()=>{reviewPage=0;renderReviewPage()});$("#reviewSearch")?.addEventListener("input",()=>{reviewPage=0;renderReviewPage()});$("#clearReviewFilters")?.addEventListener("click",()=>{["#reviewSubjectFilter","#reviewExamFilter","#reviewYearFilter","#reviewSetFilter","#reviewStatusFilter"].forEach(s=>$(s).value="");$("#reviewSearch").value="";reviewPage=0;renderReviewPage()});$("#reviewPrevPage")?.addEventListener("click",()=>{if(reviewPage>0){reviewPage--;renderReviewPage();$("#reviewList").scrollIntoView({behavior:"smooth",block:"start"})}});$("#reviewNextPage")?.addEventListener("click",()=>{if((reviewPage+1)*50<reviewFilteredItems.length){reviewPage++;renderReviewPage();$("#reviewList").scrollIntoView({behavior:"smooth",block:"start"})}});$("#publishReviewPage")?.addEventListener("click",()=>publishReviewItems(reviewFilteredItems.slice(reviewPage*50,(reviewPage+1)*50),"#publishReviewPage"));$("#publishReviewFiltered")?.addEventListener("click",()=>publishReviewItems(reviewFilteredItems,"#publishReviewFiltered"));
async function bulkPublishExam(groupIndex){
 let published=0;
 try{
  if(!reviewPermissions().canPublish)throw Error("প্রকাশের অনুমতি শুধু Admin/Super Admin-এর আছে।");
  const group=reviewExamGroups[groupIndex];if(!group||!group.items.length)throw Error("প্রশ্নের সেট পাওয়া যায়নি।");
  const invalid=group.items.filter(x=>!x.structurallyValid);
  if(invalid.length)throw Error(invalid.length+"টি প্রশ্নে অপশন বা সঠিক উত্তর অসম্পূর্ণ। আগে সেগুলো ঠিক করুন।");
  const count=group.items.length;
  if(count>2000)throw Error("একটি সেটে ২০০০টির বেশি প্রশ্ন একসঙ্গে প্রকাশ করা যাবে না।");
  const ok=confirm("আপনি কি পুরো “"+group.title+"” সেটের "+count+"টি প্রশ্ন, অপশন, সঠিক উত্তর ও ব্যাখ্যা নিজে পড়ে যাচাই করেছেন?\n\nনিশ্চিত করলে এক ক্লিকেই সবগুলো ছোট নিরাপদ ব্যাচে প্রকাশ হবে।");
  if(!ok)return;
  const button=document.querySelector('[data-bulk-publish="'+groupIndex+'"]');
  if(button){button.disabled=true;button.textContent="প্রকাশ হচ্ছে…";}
  const now=firebase.firestore.FieldValue.serverTimestamp();
  // Firestore Rules read each question's separate answer document.
  // Keep each atomic batch small to stay within Rules document-access limits.
  const chunkSize=10;
  for(let offset=0;offset<group.items.length;offset+=chunkSize){
   const chunk=group.items.slice(offset,offset+chunkSize),batch=db.batch();
   chunk.forEach(item=>batch.update(item.ref,{status:"published",verificationStatus:"verified",verifiedBy:user.uid,verifiedAt:now,reviewedBy:user.uid,updatedAt:now}));
   await batch.commit();
   published+=chunk.length;
   await syncPublishedQuestions(chunk.map(item=>item.id));
   if(button)button.textContent="প্রকাশ হচ্ছে… "+published+"/"+count;
  }
  alert(published+"টি প্রশ্ন সফলভাবে প্রকাশ হয়েছে।");
  await loadReview();
 }catch(e){
  const message=published
   ?published+"টি প্রশ্ন ইতিমধ্যে প্রকাশ হয়েছে। বাকি প্রশ্নগুলো প্রকাশ করা যায়নি। কারণ: "+e.message+"\nতালিকা রিফ্রেশ করে বাকি খসড়াগুলো আবার প্রকাশ করুন।"
   :"একসঙ্গে প্রকাশ করা যায়নি: "+e.message;
  alert(message);
  await loadReview();
 }
}

function reviewPermissions(){const role=token?.role||"",root=role==="super_admin"||user?.email==="mainul.ru.ac.bd@gmail.com";return{canEdit:root||role==="admin"||role==="question_editor",canVerify:root||role==="admin"||role==="moderator",canPublish:root||role==="admin",canDelete:root||role==="admin"}}
async function contentMirrorApi(payload){
 const r=await fetch("https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/content/sync",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify(payload)}),d=await r.json().catch(()=>({}));
 if(!r.ok||!d.success)throw Error(d.message||"Cloudflare বিকল্প ডেটাবেসে প্রশ্ন সিঙ্ক হয়নি।");
 return d;
}
async function syncPublishedQuestions(ids){
 const items=[];
 for(let i=0;i<ids.length;i+=25){
  const chunk=ids.slice(i,i+25);
  const docs=await Promise.all(chunk.map(id=>db.collection("questions").doc(id).get()));
  const answers=await Promise.all(chunk.map(id=>db.collection("questionAnswers").doc(id).get()));
  docs.forEach((snap,index)=>{
   if(!snap.exists)throw Error("প্রশ্ন পাওয়া যায়নি: "+chunk[index]);
   const q=snap.data(),a=answers[index];
   if(q.status!=="published"||q.answerKeySeparated!==true||!a.exists||![ "A","B","C","D"].includes(a.data().correctOptionKey))throw Error("প্রশ্ন/উত্তর সিঙ্কের জন্য প্রস্তুত নয়: "+chunk[index]);
   items.push({id:chunk[index],question:q,correctOptionKey:a.data().correctOptionKey});
  });
 }
 for(let i=0;i<items.length;i+=25)await contentMirrorApi({action:"upsert",items:items.slice(i,i+25)});
}
async function removeMirroredQuestions(ids){
 for(let i=0;i<ids.length;i+=25)await contentMirrorApi({action:"delete",items:ids.slice(i,i+25).map(id=>({id}))});
}
async function backfillContentDatabase(){
 const button=$("#syncContentDatabase");if(!button)return;button.disabled=true;let cursor=null,total=0;
 try{
  while(true){
   let query=db.collection("questions").where("status","==","published").where("answerKeySeparated","==",true).orderBy(firebase.firestore.FieldPath.documentId()).limit(25);
   if(cursor)query=query.startAfter(cursor);
   const snap=await query.get();if(!snap.size)break;
   const ids=snap.docs.map(d=>d.id),answers=await Promise.all(ids.map(id=>db.collection("questionAnswers").doc(id).get()));
   const items=snap.docs.map((d,i)=>{const q=d.data(),a=answers[i];if(!a.exists||![ "A","B","C","D"].includes(a.data().correctOptionKey))return null;return{id:d.id,question:q,correctOptionKey:a.data().correctOptionKey}}).filter(Boolean);
   if(items.length)await contentMirrorApi({action:"upsert",items});
   total+=items.length;button.textContent="সিঙ্ক হচ্ছে… "+total+"টি";
   cursor=snap.docs[snap.docs.length-1];if(snap.size<25)break;
  }
  msg("#globalMsg",total+"টি প্রকাশিত প্রশ্ন ও উত্তর Cloudflare D1-এ সিঙ্ক হয়েছে।");
 }catch(e){msg("#globalMsg","সিঙ্ক অসম্পূর্ণ: "+total+"টি সম্পন্ন হয়েছে। কারণ: "+e.message,true)}
 finally{button.disabled=false;button.textContent="প্রকাশিত প্রশ্ন Cloudflare-এ সিঙ্ক"}
}

$("#loadMoreReview")?.addEventListener("click",()=>loadReview(false));
let editingQuestionId=null;
function closeQuestionEditor(){const modal=$("#questionEditModal");if(modal)modal.hidden=true;editingQuestionId=null}
async function editQuestion(id){
 try{
  if(!reviewPermissions().canEdit)throw Error("প্রশ্ন সম্পাদনার অনুমতি নেই।");
  const isUniversal=String(id).startsWith("universal:"),realId=isUniversal?String(id).slice(10):id;
  let q,answerKey,answerSnap,ref;
  if(isUniversal){const item=universalDraftItems.find(x=>x.id===realId);if(!item)throw Error("Universal DB প্রশ্নটি পাওয়া যায়নি।");const p=item.payload||{},source=p.sourceMetadata||{};q={subject:source.sourceSubjectBn||p.subjectBn||p.subjectName||p.subjectId,chapter:p.chapterName||p.chapter,questionText:p.question||p.questionText,options:p.options,explanation:p.explanation,difficulty:p.difficulty,topicId:p.topicId,subtopicId:p.subtopicId};answerKey=p.answer||""}
  else{ref=db.collection("questions").doc(realId);const snap=await ref.get();if(!snap.exists)throw Error("প্রশ্ন পাওয়া যায়নি।");q=snap.data();answerSnap=await db.collection("questionAnswers").doc(realId).get();answerKey=answerSnap.exists?answerSnap.data().correctOptionKey:"A"}
  await loadChapterCatalog();
  editingQuestionId=isUniversal?"universal:"+realId:realId;
  $("#editSubject").value=q.subject||q.subjectId||"";
  $("#editChapter").value=q.chapter||"";
  $("#editQuestionText").value=q.questionText||"";
  $("#editOptionA").value=q.options?.A||"";
  $("#editOptionB").value=q.options?.B||"";
  $("#editOptionC").value=q.options?.C||"";
  $("#editOptionD").value=q.options?.D||"";
  document.querySelectorAll('input[name="editCorrectAnswer"]').forEach(input=>input.checked=input.value===answerKey);
  $("#editExplanation").value=q.explanation||"";
  $("#editDifficulty").value=q.difficulty||"medium";
  refreshQuestionCatalogSelects();$("#editTopicId").value=q.topicId||"";refreshQuestionCatalogSubtopics("edit",q.subtopicId||"");
  msg("#editQuestionMsg","");
  $("#questionEditModal").hidden=false;
  $("#editQuestionText").focus();
 }catch(e){alert("প্রশ্ন সম্পাদনা খোলা যায়নি: "+e.message)}
}
$("#editQuestionCancel")?.addEventListener("click",closeQuestionEditor);
$("#editQuestionClose")?.addEventListener("click",closeQuestionEditor);
$("#questionEditModal")?.addEventListener("click",e=>{if(e.target.id==="questionEditModal")closeQuestionEditor()});
$("#questionEditForm")?.addEventListener("submit",async e=>{
 e.preventDefault();
 const button=$("#editQuestionSave");if(!editingQuestionId)return;
 const subject=clean($("#editSubject").value),chapter=clean($("#editChapter").value),question=clean($("#editQuestionText").value);
 const options={A:clean($("#editOptionA").value),B:clean($("#editOptionB").value),C:clean($("#editOptionC").value),D:clean($("#editOptionD").value)};
 const correctOptionKey=document.querySelector('input[name="editCorrectAnswer"]:checked')?.value||"";
 const explanation=clean($("#editExplanation").value),difficulty=$("#editDifficulty").value,tags=selectedCatalogQuestionTags("edit");
 const existingUniversal=editingQuestionId?.startsWith("universal:")?universalDraftItems.find(x=>x.id===editingQuestionId.slice(10)):null;const hasImage=Array.isArray(existingUniversal?.payload?.questionImages)&&existingUniversal.payload.questionImages.some(Boolean);if(!subject||(!question&&!hasImage)||!Object.values(options).every(Boolean)){msg("#editQuestionMsg","বিষয়, প্রশ্ন বা প্রশ্নের ছবি এবং চারটি অপশন পূরণ করুন।",true);return}
 if(!["A","B","C","D"].includes(correctOptionKey)){msg("#editQuestionMsg","সঠিক উত্তর নির্বাচন করুন।",true);return}
 button.disabled=true;button.textContent="সংরক্ষণ হচ্ছে…";
 try{
  const id=editingQuestionId;
  if(id.startsWith("universal:")){
   await universalReviewApi({action:"updateDraft",id:id.slice(10),question:{subjectName:subject,subjectBn:subject,subjectId:subjectId(subject),chapter,topicId:tags.topicId,subtopicId:tags.subtopicId,question,options,answer:correctOptionKey,explanation,difficulty}});
   closeQuestionEditor();await loadUniversalDrafts(true);await loadReview();
  }else{
   const ref=db.collection("questions").doc(id),batch=db.batch(),now=firebase.firestore.FieldValue.serverTimestamp();
   batch.update(ref,{subject,subjectId:subjectId(subject),chapter,topicId:tags.topicId,topic:tags.topic,subtopicId:tags.subtopicId,subtopic:tags.subtopic,questionText:question,options,explanation,difficulty,updatedAt:now});
   batch.set(db.collection("questionAnswers").doc(id),answerData({correctOptionKey}));
   await batch.commit();const updatedSnap=await ref.get();if(updatedSnap.exists&&updatedSnap.data().status==="published")await syncPublishedQuestions([id]);closeQuestionEditor();await loadReview();
  }
  msg("#globalMsg","প্রশ্ন সম্পাদনা সংরক্ষণ হয়েছে।");
 }catch(error){msg("#editQuestionMsg","সংরক্ষণ হয়নি: "+error.message,true)}
 finally{button.disabled=false;button.textContent="পরিবর্তন সংরক্ষণ"}
});
async function bulkDeleteAllQuestions(button,box){
 let deleted=0,ids=[];
 const progress=(label)=>{button.textContent=label+" "+deleted.toLocaleString("bn-BD")+"/"+ids.length.toLocaleString("bn-BD")};
 try{
  if(!reviewPermissions().canDelete)throw Error("ফিল্টারের প্রশ্ন মুছে ফেলার অনুমতি শুধু Admin/Super Admin-এর আছে।");
  ids=[...new Set([...box.querySelectorAll(".cq-bank-mcq:not([hidden])")].map(card=>card.dataset.prevCard).filter(Boolean))];
  if(!ids.length)throw Error("বর্তমান ফিল্টারে মুছে ফেলার মতো কোনো প্রশ্ন নেই।");
  if(ids.length>200)throw Error("একবারে সর্বোচ্চ ২০০টি MCQ মুছতে পারবেন। আরও বেশি হলে ফিল্টার ছোট করুন।");
  if(ids.some(id=>!/^universal:q_[a-f0-9]{64}$/.test(id)))throw Error("এই তালিকায় non-Universal প্রশ্ন আছে। নিরাপত্তার জন্য Bulk Delete বন্ধ রাখা হয়েছে।");
  if(!confirm("বর্তমান ফিল্টারের "+ids.length.toLocaleString("bn-BD")+"টি Published MCQ MCQ Management থেকে সরিয়ে Draft হিসেবে Review & Publish-এ ফেরত পাঠাবেন? মূল প্রশ্ন, উত্তর, ব্যাখ্যা ও examHistory অক্ষত থাকবে।"))return;
  if(prompt("নিশ্চিত করতে DELETE লিখুন।")!=="DELETE")return;
  button.disabled=true;progress("Draft-এ ফেরত পাঠানো হচ্ছে…");
  const result=await universalReviewApi({action:"deletePublishedBulk",ids:ids.map(cardId=>cardId.slice("universal:".length))});
  if(result?.success!==true||result.status!=="draft"||!Array.isArray(result.restoredIds))throw Error(result?.message||"GitHub Draft status নিশ্চিত হয়নি।");
  const restoredSet=new Set(result.restoredIds);
  deleted=ids.filter(cardId=>restoredSet.has(cardId.slice("universal:".length))).length;
  if(deleted!==ids.length)throw Error("GitHub-এ "+deleted+"/"+ids.length+"টি প্রশ্ন Draft-এ ফেরত নিশ্চিত হয়েছে।");
  progress("Draft status যাচাই হচ্ছে…");
  let reloadError=null;
  try{if(!await loadAdminPreviousQuestions())reloadError="GitHub যাচাইকৃত তালিকা লোড হয়নি।"}catch(error){reloadError=error.message}
  const remaining=previousQuestionCache.filter(q=>ids.includes(q.id));
  if(reloadError||remaining.length){
   alert("Draft status সফল: "+deleted+"/"+ids.length+"\\nPublished তালিকায় অনুপস্থিত: "+(reloadError?"যাচাই হয়নি":ids.length-remaining.length)+"\\nএখনও Published তালিকায় আছে: "+remaining.length+(reloadError?"\\nপুনরায় লোড ব্যর্থ: "+reloadError:""));
  }else{
   alert("সম্পন্ন: নির্বাচিত "+ids.length.toLocaleString("bn-BD")+"টি MCQ Published তালিকা থেকে সরিয়ে Draft করা হয়েছে।\\nএখন Review & Publish থেকে আবার যাচাই করে Publish করতে পারবেন।");
  }
  await loadUniversalDrafts(true);await loadReview();await loadReviewSourceSummary();
 }catch(error){alert("Bulk Delete সম্পন্ন হয়নি: "+error.message);}
 finally{button.disabled=false;button.textContent="ফিল্টারের MCQ মুছুন";}
}
async function bulkDeleteExam(groupIndex){
 let deleted=0;
 try{
  if(!reviewPermissions().canDelete)throw Error("সব প্রশ্ন মুছে ফেলার অনুমতি শুধু Admin/Super Admin-এর আছে।");
  const group=reviewExamGroups[groupIndex];if(!group||!group.items.length)throw Error("প্রশ্নের সেট পাওয়া যায়নি।");
  const count=group.items.length;
  if(!confirm("“"+group.title+"” সেটের "+count+"টি প্রশ্ন ও তাদের উত্তর স্থায়ীভাবে মুছে ফেলবেন?"))return;
  if(!confirm("এটি ফেরত আনা যাবে না। নিশ্চিতভাবে সবগুলো মুছে ফেলবেন?"))return;
  const button=document.querySelector('[data-bulk-delete="'+groupIndex+'"]');if(button){button.disabled=true;button.textContent="মুছে ফেলা হচ্ছে…";}
  for(let offset=0;offset<group.items.length;offset+=10){
   const chunk=group.items.slice(offset,offset+10),batch=db.batch();
   chunk.forEach(item=>{batch.delete(item.ref);batch.delete(db.collection("questionAnswers").doc(item.id))});
   await batch.commit();await removeMirroredQuestions(chunk.map(item=>item.id));deleted+=chunk.length;if(button)button.textContent="মুছে ফেলা হচ্ছে… "+deleted+"/"+count;
  }
  alert(deleted+"টি প্রশ্ন মুছে ফেলা হয়েছে।");await loadReview();
 }catch(e){alert(deleted?deleted+"টি প্রশ্ন মুছে ফেলা হয়েছে, বাকিগুলো মুছতে সমস্যা হয়েছে: "+e.message:"মুছে ফেলা যায়নি: "+e.message);await loadReview()}
}
async function verifyQuestion(id){try{if(!reviewPermissions().canVerify)throw Error("এই কাজের অনুমতি নেই।");const ref=db.collection("questions").doc(id),snap=await ref.get();if(!snap.exists)throw Error("প্রশ্ন পাওয়া যায়নি।");const q=snap.data();if(!q.questionText?.trim()||!q.subjectId?.trim()||!q.chapter?.trim()||!["A","B","C","D"].every(k=>typeof q.options?.[k]==="string"&&q.options[k].trim()))throw Error("প্রশ্ন, বিষয়, অধ্যায় ও চারটি পূর্ণ অপশন যাচাই করুন।");const a=await db.collection("questionAnswers").doc(id).get(),key=a.exists?a.data().correctOptionKey:"";if(!["A","B","C","D"].includes(key))throw Error("সঠিক উত্তর আলাদা উত্তরমালা থেকে যাচাই করা যায়নি।");if(!confirm("প্রশ্ন, বিষয়, চারটি অপশন ও সঠিক উত্তর নিজে যাচাই করেছেন? উৎস ও অধিকার তথ্য ঐচ্ছিক।"))return;await ref.update({verificationStatus:"verified",verifiedBy:user.uid,verifiedAt:firebase.firestore.FieldValue.serverTimestamp(),status:"review",updatedAt:firebase.firestore.FieldValue.serverTimestamp()});await loadReview()}catch(e){alert("যাচাই সম্পন্ন হয়নি: "+e.message)}}
async function changeStatus(id,status,storage="firebase"){try{const permissions=reviewPermissions();if(status==="published"&&!permissions.canPublish)throw Error("প্রকাশের অনুমতি শুধু Admin/Super Admin-এর আছে।");if(status==="review"&&!permissions.canVerify)throw Error("পর্যালোচনার অনুমতি নেই।");if(storage==="universal"){if(status==="published"&&!confirm("এই প্রশ্নটি শিক্ষার্থীদের জন্য প্রকাশ করবেন?"))return;await universalReviewApi({action:status==="published"?"publishDraft":"setStatus",id,...(status==="published"?{}:{status})});if(status!=="published"){for(const group of universalReviewGroups)for(const item of group.items||[])if(item.universalId===id)item.q.status=status;for(const item of universalDraftItems)if(item.id===id)item.status=status;renderReviewPage()}await loadUniversalDrafts(true);return}const ref=db.collection("questions").doc(id);if(status==="published"){const snap=await ref.get(),q=snap.data()||{},a=await db.collection("questionAnswers").doc(id).get();if(q.verificationStatus!=="verified"||!q.questionText?.trim()||!q.subjectId?.trim()||!q.chapter?.trim()||!["A","B","C","D"].every(k=>typeof q.options?.[k]==="string"&&q.options[k].trim())||!a.exists||!["A","B","C","D"].includes(a.data().correctOptionKey))throw Error("প্রকাশের আগে প্রশ্ন, বিষয়, চারটি অপশন, সঠিক উত্তর এবং মানব যাচাই সম্পন্ন করুন।");if(!confirm("এই প্রশ্নটি শিক্ষার্থীদের জন্য প্রকাশ করবেন?"))return}await ref.update({status,updatedAt:firebase.firestore.FieldValue.serverTimestamp(),reviewedBy:user.uid});await syncDashboardDoc("questions",id,{status});if(status==="published")await syncPublishedQuestions([id]);else if(status==="draft")await removeMirroredQuestions([id]);await loadReview()}catch(e){alert("হালনাগাদ/Cloudflare সিঙ্কে সমস্যা: "+e.message+"\\nFirestore-এ প্রকাশ হয়ে থাকলে সিঙ্ক বাটন দিয়ে আবার চেষ্টা করুন।")}}
async function deleteQuestion(id,storage="firebase"){try{if(!reviewPermissions().canDelete)throw Error("মুছে ফেলার অনুমতি শুধু Admin/Super Admin-এর আছে।");if(storage==="universal"){await universalReviewApi({action:"deleteDraft",id});await loadUniversalDrafts(true);await loadReviewSourceSummary();return}const batch=db.batch();batch.delete(db.collection("questions").doc(id));batch.delete(db.collection("questionAnswers").doc(id));await batch.commit();await removeMirroredQuestions([id]);await syncDashboardDoc("questions",id,null,"delete");await loadReview();await loadReviewSourceSummary()}catch(e){alert("মুছে ফেলুন/Cloudflare সিঙ্কে সমস্যা: "+e.message)}}async function migrateAnswerKeys(){const button=$("#migrateAnswerKeys");if(!button)return;button.disabled=true;try{let cursor=null,total=0,skipped=0;while(true){let q=db.collection("questions").orderBy(firebase.firestore.FieldPath.documentId()).limit(200);if(cursor)q=q.startAfter(cursor);const snap=await q.get();if(!snap.size)break;const batch=db.batch();for(const d of snap.docs){const data=d.data();if(["A","B","C","D"].includes(data.correctOptionKey)){batch.set(db.collection("questionAnswers").doc(d.id),answerData({correctOptionKey:data.correctOptionKey}));batch.update(d.ref,{correctOptionKey:firebase.firestore.FieldValue.delete(),answerKeySeparated:true});total++}else skipped++;}await batch.commit();cursor=snap.docs[snap.docs.length-1];if(snap.size<200)break;}msg("#globalMsg",total+"টি উত্তর আলাদা নিরাপদ সংগ্রহে স্থানান্তর হয়েছে; "+skipped+"টি প্রশ্নে পুরোনো উত্তর পাওয়া যায়নি।");await loadReview()}catch(e){msg("#globalMsg","উত্তর স্থানান্তর ব্যর্থ: "+e.message,true)}finally{button.disabled=false}}
$("#refreshReview").onclick=()=>{loadReview();loadUniversalDrafts(true)};
$("#migrateAnswerKeys")?.addEventListener("click",()=>{if(confirm("সব প্রশ্নের সঠিক উত্তর আলাদা নিরাপদ সংগ্রহে স্থানান্তর করবেন?"))migrateAnswerKeys()});
$("#syncContentDatabase")?.addEventListener("click",backfillContentDatabase);





let noticeRows=[];
function renderNotices(){
 const box=$("#noticeList");if(!box)return;
 const term=clean($("#noticeSearch")?.value||"").toLocaleLowerCase();
 const status=$("#noticeStatusFilter")?.value||"all";
 const rows=noticeRows.filter(row=>{
  const x=row.data;
  return (status==="all"||String(x.status||"draft")===status)&&(!term||[x.title,x.body].some(v=>String(v||"").toLocaleLowerCase().includes(term)));
 });
 const published=noticeRows.filter(r=>r.data.status==="published").length;
 const draft=noticeRows.length-published;
 const summary=$("#noticeSummary");
 if(summary)summary.textContent=noticeRows.length.toLocaleString("bn-BD")+"টি নোটিশ · "+published.toLocaleString("bn-BD")+"টি প্রকাশিত · "+draft.toLocaleString("bn-BD")+"টি খসড়া · দেখানো হচ্ছে "+rows.length.toLocaleString("bn-BD")+"টি";
 if(!rows.length){box.innerHTML='<div class="empty">'+(noticeRows.length?"এই ফিল্টারে কোনো নোটিশ পাওয়া যায়নি।":"এখনো কোনো নোটিশ তৈরি হয়নি।")+'</div>';return}
 box.innerHTML=rows.map(({id,data:x})=>'<article class="reviewitem notice-item"><span class="tag">'+(x.status==="published"?"প্রকাশিত":"খসড়া")+'</span><h3>'+esc(x.title||"শিরোনাম নেই")+'</h3><p>'+esc((x.body||"").slice(0,240))+'</p><div class="actions"><button class="secondary" data-edit-notice="'+esc(id)+'">সম্পাদনা</button><button class="primary" data-publish-notice="'+esc(id)+'">'+(x.status==="published"?"খসড়া করুন":"প্রকাশ করুন")+'</button><button class="danger" data-delete-notice="'+esc(id)+'">মুছুন</button></div></article>').join("");
 rows.forEach(({id,data:x,ref})=>{
  box.querySelector('[data-edit-notice="'+CSS.escape(id)+'"]')?.addEventListener("click",()=>{
   $("#noticeId").value=id;$("#noticeTitle").value=x.title||"";$("#noticeBody").value=x.body||"";
   $("#saveNotice").textContent="পরিবর্তন সংরক্ষণ";$("#noticeForm").scrollIntoView({behavior:"smooth"});
  });
  box.querySelector('[data-publish-notice="'+CSS.escape(id)+'"]')?.addEventListener("click",async()=>{
   const next=x.status==="published"?"draft":"published";
   if(!confirm(next==="published"?"নোটিশটি প্রকাশ করবেন?":"নোটিশটি খসড়া করবেন?"))return;
   try{await ref.update({status:next,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});await syncDashboardDoc("notices",id,{...x,status:next});await loadNotices()}
   catch(e){msg("#noticeMsg",e.message,true)}
  });
  box.querySelector('[data-delete-notice="'+CSS.escape(id)+'"]')?.addEventListener("click",async()=>{
   if(!confirm("নোটিশটি মুছে ফেলবেন?"))return;
   try{await ref.delete();await syncDashboardDoc("notices",id,null,"delete");await loadNotices()}
   catch(e){msg("#noticeMsg",e.message,true)}
  });
 });
}
async function loadNotices(){
 const box=$("#noticeList");if(!box)return;box.textContent="নোটিশ লোড হচ্ছে…";
 try{
  const snap=await db.collection("notices").orderBy("updatedAt","desc").limit(100).get();
  noticeRows=snap.docs.map(d=>({id:d.id,ref:d.ref,data:d.data()}));
  renderNotices();
 }catch(e){box.textContent="নোটিশ লোড হয়নি: "+e.message}
}
$("#noticeSearch")?.addEventListener("input",renderNotices);
$("#noticeStatusFilter")?.addEventListener("change",renderNotices);
$("#refreshNotices")?.addEventListener("click",loadNotices);

$("#noticeForm")?.addEventListener("submit",async e=>{e.preventDefault();const id=$("#noticeId").value,title=clean($("#noticeTitle").value),body=clean($("#noticeBody").value);if(!title||!body){msg("#noticeMsg","শিরোনাম ও বিস্তারিত লিখুন।",true);return}const data={title,body,status:"draft",updatedAt:firebase.firestore.FieldValue.serverTimestamp()};try{if(id){await db.collection("notices").doc(id).update(data);const existing=noticeRows.find(row=>row.id===id)?.data||{};await syncDashboardDoc("notices",id,{...existing,...data})}else{const ref=await db.collection("notices").add({...data,createdAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:user.uid});await syncDashboardDoc("notices",ref.id,data)}msg("#noticeMsg","নোটিশ খসড়া হিসেবে সংরক্ষিত হয়েছে।");e.target.reset();$("#noticeId").value="";$("#saveNotice").textContent="খসড়া সংরক্ষণ";await loadNotices()}catch(err){msg("#noticeMsg","সংরক্ষণ ব্যর্থ: "+err.message,true)}});
$("#resetNotice")?.addEventListener("click",()=>{$("#noticeForm").reset();$("#noticeId").value="";$("#saveNotice").textContent="খসড়া সংরক্ষণ"});

$("#notificationForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const type=$("#notificationType").value,title=clean($("#notificationTitle").value),body=clean($("#notificationBody").value),link=clean($("#notificationLink").value);
 if(!title||!body){msg("#notificationMsg","শিরোনাম ও বিস্তারিত লিখুন।",true);return}
 if(link&&!/^https:\/\//i.test(link)){msg("#notificationMsg","লিংক অবশ্যই https দিয়ে শুরু হতে হবে।",true);return}
 const button=$("#sendNotification");button.disabled=true;
 try{await db.collection("notifications").add({type,title,body,link,status:"published",audience:"all",createdAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:user.uid});msg("#notificationMsg","নোটিফিকেশন শিক্ষার্থীদের কাছে পাঠানো হয়েছে।");e.target.reset()}
 catch(err){msg("#notificationMsg","পাঠানো যায়নি: "+err.message,true)}finally{button.disabled=false}
});

let previousQuestionCache=[];
let previousExamGroups=[];
async function loadAdminPreviousQuestions(){
 const box=$("#previousQuestionList");if(!box)return;box.textContent="GitHub Universal Dataset থেকে বিগত প্রশ্ন লোড হচ্ছে…";
 previousQuestionCache=[];
 try{
  const data=await universalReviewApi({action:"listPublished"});
  if(data?.success===false)throw new Error(data.error||data.message||"GitHub Universal Dataset request failed");
  if(!Array.isArray(data?.items))throw new Error("প্রকাশিত প্রশ্নের তালিকা পাওয়া যায়নি।");
  const universalRows=data.items.map(item=>{
   const p=item.payload||{},source=p.sourceMetadata||{},history=Array.isArray(p.examHistory)?p.examHistory:[],origin=item.publishedExam||null;
   const appearances=history.map(h=>{const e=h.exam||{},date=String(e.date||h.date||h.examDate||"");return{name:String(e.title||e.name||h.examTitle||h.examName||h.examSlug||"পরীক্ষার নাম নেই"),year:String(e.year||h.year||h.examDate?.slice?.(0,4)||date.slice(0,4)||""),stage:String(e.stage||h.stage||"প্রিলিমিনারি"),set:String(e.set||e.set_code||h.set||h.setCode||""),categoryId:String(e.categoryId||h.institutionId||(/bcs|বিসিএস/i.test(e.title||e.name||h.examName||"")?"bcs":"other"))}});
   const first=appearances[0]||null;
   const publishedExam=origin?{name:String(origin.name||""),year:String(origin.year||""),stage:String(origin.stage||""),set:String(origin.set||""),categoryId:String(origin.categoryId||"other"),date:String(origin.date||"")}:null;
   const exam=publishedExam;
   return {id:"universal:"+item.id,universalId:item.id,_source:"universal",status:"published",questionText:String(p.question||p.questionText||""),options:p.options||{},questionImages:Array.isArray(p.questionImages)?p.questionImages:[],explanationImages:Array.isArray(p.explanationImages)?p.explanationImages:[],subject:String(p.subjectBn||p.subjectName||p.subject||source.sourceSubjectBn||p.subjectId||"বিষয় নেই"),subjectId:String(p.subjectId||""),chapter:String(p.chapterName||p.chapter||""),topic:String(p.topicName||p.topic||""),topicId:String(p.topicId||""),subtopicId:String(p.subtopicId||""),explanation:String(p.explanation||p.solve_note||""),publishedExam,examAppearances:appearances,exam,examCategory:publishedExam?.categoryId||"other",answer:String(p.answer||""),sourceMetadata:source,universalStatusSource:item.source||"GitHub Master Dataset"};
  });
  // Each published question belongs to every exam in its recorded history.
  // The primary publication exam is also included for legacy records.
  previousQuestionCache=universalRows;
  renderAdminPreviousQuestions();
  const conflicts=Number(data?.diagnostics?.deletedPublishedCount||0);
  const summary=$("#previousQuestionSummary");
  if(summary&&conflicts>0)summary.textContent+=" · সতর্কতা: "+conflicts.toLocaleString("bn-BD")+"টি Published প্রশ্ন Deletion Registry-তে আছে; তাই তালিকায় দেখানো হয়নি।";
  return true;
 }catch(e){
  previousQuestionCache=[];
  renderAdminPreviousQuestions();
  console.error("GitHub Universal Dataset Published Admin list unavailable:",e);
  const summary=$("#previousQuestionSummary");
  if(summary)summary.textContent="GitHub Universal Dataset থেকে প্রশ্ন লোড হয়নি: "+(e?.message||String(e));
  return false;
 }
}
function previousExamKey(q){const e=q.exam||{};return [e.name||"",e.year||"",e.stage||"",e.set||"",e.categoryId||""].map(x=>String(x).trim().toLocaleLowerCase()).join("|")}

let previousBankScope={type:"all",value:""};
const adminInstitutionLabels={bcs_preliminary:"বিসিএস প্রিলিমিনারি",bcs_written:"বিসিএস লিখিত",bcs:"বিসিএস",primary:"প্রাইমারি",ntrca:"শিক্ষক নিবন্ধন",bank:"ব্যাংক",ministry:"মন্ত্রণালয় ও অধিদপ্তর",railway:"বাংলাদেশ রেলওয়ে",police:"বাংলাদেশ পুলিশ",armed_forces:"সশস্ত্র বাহিনী",health:"স্বাস্থ্য অধিদপ্তর",dpe:"প্রাথমিক শিক্ষা অধিদপ্তর",food:"খাদ্য অধিদপ্তর",lged:"স্থানীয় সরকার প্রকৌশল অধিদপ্তর",acc:"দুর্নীতি দমন কমিশন",election:"নির্বাচন কমিশন",agriculture:"কৃষি সম্প্রসারণ অধিদপ্তর",social_services:"সমাজসেবা অধিদপ্তর",postal:"ডাক অধিদপ্তর",education:"শিক্ষা অধিদপ্তর"};
const adminInstitutionOrder=Object.keys(adminInstitutionLabels);
const adminSubjectLabels={bn:"বাংলা",bangla:"বাংলা",en:"English",english:"English",math:"গণিত",mathematics:"গণিত",gk:"সাধারণ জ্ঞান",science:"সাধারণ বিজ্ঞান",ict:"কম্পিউটার ও তথ্যপ্রযুক্তি",computer:"কম্পিউটার ও তথ্যপ্রযুক্তি",mental:"মানসিক দক্ষতা",mental_ability:"মানসিক দক্ষতা",ethics:"নৈতিকতা, মূল্যবোধ ও সুশাসন",geography:"ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা",other:"অন্যান্য"};
function adminFormatMathHTML(value){
 let source=String(value??"").trim();
 // Remove accidental Markdown heading markers and unmatched closing math tokens
 // commonly introduced by PDF/CSV question imports.
 source=source.replace(/^#{1,6}\s*/,"");
 if(source.startsWith("}"))source=source.replace(/^}+\s*/,"");
 if(!source.includes("\\("))source=source.replace(/\\\)/g,"");
 if(!source.includes("\\["))source=source.replace(/\\\]/g,"");
 const parts=source.split(/(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
 return parts.map((part,index)=>{
  if(index%2)return esc(part);
  let s=part;
  s=s.replace(/√(\d+)\s*ভিত্তিক\s*log\s*([A-Za-z])/gi,(_,base,v)=>"\\(\\log_{\\sqrt{"+base+"}}"+v+"\\)");
  s=s.replace(/√\s*(\d+|[A-Za-z]|\([^)]*\))/g,(_,v)=>"\\(\\sqrt{"+v.replace(/^\((.*)\)$/,"$1")+"}\\)");
  s=s.replace(/(\d+)\s*\/\s*(\d+)/g,(_,a,b)=>"\\(\\frac{"+a+"}{"+b+"}\\)");
  s=s.replace(/([A-Za-z])\s*\^\s*\{?(\d+)\}?/g,(_,v,p)=>"\\("+v+"^{"+p+"}\\)");
  s=s.replace(/\(([^()\n]+)\)\s*(\d+)/g,(_,expr,p)=>"\\(("+expr+")^{"+p+"}\\)");
  s=s.replace(/\b([A-Za-z])(\d+)\b/g,(_,v,p)=>"\\("+v+"^{"+p+"}\\)");
  s=s.replace(/\blog\s*_\s*(\{[^}]+\}|\w+)\s*([A-Za-z])?/gi,(_,base,v="")=>"\\(\\log_{"+base.replace(/[{}]/g,"")+"}"+v+"\\)");
  s=s.replace(/\blog\s+([A-Za-z])/gi,(_,v)=>"\\(\\log "+v+"\\)");
  return esc(s);
 }).join("");
}
function adminDisplayExamName(e){const raw=String(e?.name||"").trim();const m=raw.match(/^([0-9০-৯]+)(?:st|nd|rd|th|তম)?\s*(?:BCS|বিসিএস)$/i);return m?m[1].replace(/\d/g,d=>"০১২৩৪৫৬৭৮৯"[Number(d)])+"তম BCS":raw}
function adminExamText(e){return [adminDisplayExamName(e)||"নাম উল্লেখ নেই",e.year||"",e.stage||""].filter(Boolean).join(" - ").replace(/\d/g,d=>"০১২৩৪৫৬৭৮৯"[Number(d)])}
function adminQuestionAppearances(q){const a=[...(Array.isArray(q.examAppearances)?q.examAppearances:[]),...(q.publishedExam?[q.publishedExam]:[]),...(q.exam?[q.exam]:[])],seen=new Set();return a.filter(e=>{const k=adminExamText(e).replace(/[০-৯]/g,d=>String("০১২৩৪৫৬৭৮৯".indexOf(d))).trim().toLocaleLowerCase().replace(/\s+/g," ");if(seen.has(k))return false;seen.add(k);return true})}
function adminQuestionInstitution(q,e){
 const base=String(e?.categoryId||q.examCategory||"").toLowerCase(),txt=[e?.name,e?.stage,q.examName].filter(Boolean).join(" ").toLowerCase();
 if((base==="bcs"||/bcs|বিসিএস/.test(txt))&&/written|লিখিত/.test(String(e?.stage||txt).toLowerCase()))return "bcs_written";
 if((base==="bcs"||/bcs|বিসিএস/.test(txt))&&/preliminary|প্রিলিমিনারি|প্রিলি/.test(String(e?.stage||txt).toLowerCase()))return "bcs_preliminary";
 if(base==="primary"||/প্রাইমারি|প্রাথমিক/.test(txt))return "primary";
 if(base==="ntrca"||/ntrca|শিক্ষক নিবন্ধন|নিবন্ধন/.test(txt))return "ntrca";
 if(base==="bank"||/ব্যাংক|bank/.test(txt))return "bank";
 const rules=[["railway",/রেলওয়ে|railway/],["police",/পুলিশ|police/],["armed_forces",/সেনাবাহিনী|নৌবাহিনী|বিমানবাহিনী|সশস্ত্র বাহিনী|army|navy|air force/],["health",/স্বাস্থ্য অধিদপ্তর|স্বাস্থ্য সেবা|dghs/],["dpe",/প্রাথমিক শিক্ষা অধিদপ্তর|dpe/],["food",/খাদ্য অধিদপ্তর|food directorate/],["lged",/স্থানীয় সরকার প্রকৌশল|lged/],["acc",/দুর্নীতি দমন|দুদক|acc/],["election",/নির্বাচন কমিশন|election commission/],["agriculture",/কৃষি সম্প্রসারণ|dae/],["social_services",/সমাজসেবা অধিদপ্তর|dss/],["postal",/ডাক অধিদপ্তর|postal department/],["education",/মাধ্যমিক ও উচ্চশিক্ষা|শিক্ষা অধিদপ্তর|dshe/],["ministry",/মন্ত্রণালয়|অধিদপ্তর|directorate/]];
 for(const [id,re] of rules)if(re.test(txt))return id;
 return adminInstitutionLabels[base]?base:"ministry";
}

function renderAdminQuestionBankLayout(){
 const host=$("#previousBankDashboard");if(!host)return;
 const all=previousQuestionCache,examMap=new Map(),instMap=new Map(),subjectMap=new Map(),chapterMap=new Map();
 all.forEach(q=>{
  const examList=adminQuestionAppearances(q);
  examList.forEach(e=>{
   const category=e.categoryId||q.examCategory||"other",key=[category,e.name||"নামহীন পরীক্ষা",e.year||"",e.stage||"",e.set||""].join("|");
   if(!examMap.has(key))examMap.set(key,{exam:e,category,items:[]});
   if(!examMap.get(key).items.some(x=>x.id===q.id))examMap.get(key).items.push(q);
   const iid=adminQuestionInstitution(q,e);if(!instMap.has(iid))instMap.set(iid,{id:iid,items:[],exams:new Set()});
   const ig=instMap.get(iid);if(!ig.items.some(x=>x.id===q.id))ig.items.push(q);ig.exams.add(key);
  });
  const sid=String(q.subjectId||q.subject||"unknown"),sname=String(q.subject||adminSubjectLabels[sid]||sid);
  if(!subjectMap.has(sid))subjectMap.set(sid,{id:sid,name:sname,items:[],chapters:new Set()});
  subjectMap.get(sid).items.push(q);if(q.chapter)subjectMap.get(sid).chapters.add(q.chapter);
  const ck=sid+"|"+String(q.chapter||"");if(q.chapter&&!chapterMap.has(ck))chapterMap.set(ck,{id:ck,subjectId:sid,subjectName:sname,chapter:q.chapter,items:[]});if(q.chapter)chapterMap.get(ck).items.push(q);
 });
 const exams=[...examMap.values()].sort((a,b)=>{
  const date=e=>{const raw=String(e?.date||"");const m=raw.match(/^(\\d{4})-(\\d{1,2})-(\\d{1,2})$/);return m?Date.UTC(+m[1],+m[2]-1,+m[3]):Number(e?.year||0)*366*86400000};
  return date(b.exam)-date(a.exam)||String(b.exam.name||"").localeCompare(String(a.exam.name||""),"bn",{numeric:true});
 });
 const latest=exams.slice(0,6),institutions=adminInstitutionOrder.map(id=>instMap.get(id)||{id,items:[],exams:new Set()}),subjects=[...subjectMap.values()].sort((a,b)=>a.name.localeCompare(b.name,"bn")),chapters=[...chapterMap.values()].sort((a,b)=>a.subjectName.localeCompare(b.subjectName,"bn")||a.chapter.localeCompare(b.chapter,"bn"));
 const dateText=e=>{const raw=String(e.date||"");if(/^\\d{4}-\\d{2}-\\d{2}$/.test(raw)){const [y,m,d]=raw.split("-");return d+" "+["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(m)-1]+" "+y}const year=raw.match(/\\d{4}/)?.[0]||e.year||"";return year?"সাল: "+String(year).replace(/\\d/g,d=>"০১২৩৪৫৬৭৮৯"[+d]):"তারিখ নেই"};
 const latestCard=(g,i)=>'<article class="cq-latest-card" role="button" tabindex="0" data-bank-latest="'+i+'" data-search="'+esc([g.exam.name,g.exam.year,g.exam.stage,adminInstitutionLabels[g.category]||g.category].join(" "))+'"><h3>'+esc(String(g.exam.name||"নাম উল্লেখ নেই").replace(/^(\d+)nd(?=\s+BCS)/i,"$1th"))+(g.exam.stage?" - "+esc(g.exam.stage):"")+'</h3><div class="cq-card-footer"><span class="cq-count">MCQ: '+g.items.length+'</span><span class="cq-date">'+esc(dateText(g.exam))+'</span><span class="cq-create">প্রশ্ন তৈরি</span></div></article>';
 const latestHtml=latest.map(latestCard).join("")||'<div class="empty-bank">প্রকাশের পরীক্ষা-তথ্য পাওয়া যায়নি।</div>';
 const instHtml=institutions.map((g,i)=>'<button class="cq-category-card" data-bank-institution="'+esc(g.id)+'" data-search="'+esc(adminInstitutionLabels[g.id])+'"><b>'+esc(adminInstitutionLabels[g.id])+'</b><small>পরীক্ষা: '+g.exams.size.toLocaleString("bn-BD")+' · MCQ: '+g.items.length.toLocaleString("bn-BD")+'</small></button>').join("");
 const subjectHtml=subjects.map(g=>'<button class="cq-category-card" data-bank-subject="'+esc(g.id)+'" data-search="'+esc(g.name)+'"><b>'+esc(g.name)+'</b><small>মোট প্রশ্ন: '+g.items.length.toLocaleString("bn-BD")+'টি</small><small>মোট অধ্যায়: '+g.chapters.size.toLocaleString("bn-BD")+'টি</small></button>').join("")||'<div class="empty-bank">এখনো কোনো বিষয়ে প্রকাশিত প্রশ্ন নেই।</div>';
 const chapterHtml=chapters.map((g,i)=>'<button class="chapter-tile" type="button" data-bank-chapter="'+esc(g.id)+'" data-search="'+esc(g.subjectName+" "+g.chapter)+'"><span class="tile-symbol">'+String(i+1).replace(/\\d/g,d=>"০১২৩৪৫৬৭৮৯"[+d])+'</span><span class="chapter-meta"><b>'+esc(g.chapter)+'</b><small>'+esc(g.subjectName)+' · '+g.items.length.toLocaleString("bn-BD")+'টি প্রশ্ন</small></span><span class="arrow">›</span></button>').join("")||'<div class="empty-bank">এখনো কোনো অধ্যায়ে প্রকাশিত প্রশ্ন নেই।</div>';
 host.innerHTML='<div class="cq-bank-toolbar"><nav class="cq-bank-tabs" aria-label="প্রশ্ন ব্যাংক বিভাগ"><button class="active" data-bank-tab="latest">প্রশ্ন ব্যাংক</button></nav><input id="adminBankSearch" type="search" placeholder="প্রশ্ন/প্রতিষ্ঠান/বিষয় খুঁজুন..." aria-label="প্রশ্ন ব্যাংক খুঁজুন"></div>'+
 '<section class="cq-bank-section" id="adminCqLatest"><div class="cq-bank-section-head"><div><h2>সর্বশেষ প্রশ্ন ব্যাংক</h2><p>সর্বশেষ প্রকাশিত পরীক্ষার প্রশ্ন</p></div><button type="button" class="cq-view-all" id="adminCqLatestViewAll">View All ↗</button></div><div class="cq-latest-grid">'+latestHtml+'</div></section>'+
 '<section class="cq-bank-section" id="adminCqChapters"><div class="cq-bank-section-head"><div><h2>অধ্যায় ভিত্তিক ↗</h2><p>সকল বিষয়ের প্রকাশিত অধ্যায়</p></div></div><div class="chapter-list">'+chapterHtml+'</div></section>';
 const sections={latest:$("#adminCqLatest"),institutions:$("#adminCqInstitutions"),subjects:$("#adminCqSubjects"),chapters:$("#adminCqChapters")};
 const scrollToSection=key=>{const target=sections[key];if(!target)return;const toolbar=host.querySelector(".cq-bank-toolbar"),offset=(toolbar?.getBoundingClientRect().bottom||0)+12;window.scrollTo({top:window.scrollY+target.getBoundingClientRect().top-offset,behavior:"smooth"})};
 host.querySelectorAll("[data-bank-tab]").forEach(b=>b.onclick=()=>scrollToSection(b.dataset.bankTab));
 host.querySelectorAll("[data-bank-latest]").forEach(b=>{const open=()=>{const g=latest[Number(b.dataset.bankLatest)];if(!g)return;$("#previousExamFilter").value=previousExamFilterKey(null,g.exam);refreshPreviousExamPicker();$("#previousYearFilter").value=g.exam.year||"";previousBankScope={type:"exam",value:[g.category||g.exam.categoryId||"other",g.exam.name||"",g.exam.year||"",g.exam.stage||"",g.exam.set||""].join("|").toLocaleLowerCase()};renderAdminPreviousQuestions();$("#previousQuestionList").scrollIntoView({behavior:"smooth",block:"start"})};b.onclick=open;b.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open()}}});
 $("#adminCqLatestViewAll").onclick=()=>{const grid=host.querySelector("#adminCqLatest .cq-latest-grid");grid.innerHTML=exams.map(latestCard).join("");$("#adminCqLatestViewAll").hidden=true;grid.querySelectorAll("[data-bank-latest]").forEach(b=>{const open=()=>{const g=exams[Number(b.dataset.bankLatest)];if(!g)return;$("#previousExamFilter").value=g.exam.name||"";$("#previousYearFilter").value=g.exam.year||"";previousBankScope={type:"exam",value:[g.category||g.exam.categoryId||"other",g.exam.name||"",g.exam.year||"",g.exam.stage||"",g.exam.set||""].join("|").toLocaleLowerCase()};renderAdminPreviousQuestions();$("#previousQuestionList").scrollIntoView({behavior:"smooth",block:"start"})};b.onclick=open;b.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open()}}})};
 host.querySelectorAll("[data-bank-institution]").forEach(b=>b.onclick=()=>{previousBankScope={type:"institution",value:b.dataset.bankInstitution};["previousInstitutionFilter","previousExamFilter","previousYearFilter","previousSubjectFilter","previousChapterFilter","previousQuestionSearch"].forEach(id=>{const el=$("#"+id);if(el)el.value=""});renderAdminPreviousQuestions();$("#previousQuestionList").scrollIntoView({behavior:"smooth",block:"start"})});
 host.querySelectorAll("[data-bank-subject]").forEach(b=>b.onclick=()=>{previousBankScope={type:"subject",value:b.dataset.bankSubject};["previousInstitutionFilter","previousExamFilter","previousYearFilter","previousSubjectFilter","previousChapterFilter","previousQuestionSearch"].forEach(id=>{const el=$("#"+id);if(el)el.value=""});renderAdminPreviousQuestions();$("#previousQuestionList").scrollIntoView({behavior:"smooth",block:"start"})});
 host.querySelectorAll("[data-bank-chapter]").forEach(b=>b.onclick=()=>{previousBankScope={type:"chapter",value:b.dataset.bankChapter};["previousInstitutionFilter","previousExamFilter","previousYearFilter","previousSubjectFilter","previousChapterFilter","previousQuestionSearch"].forEach(id=>{const el=$("#"+id);if(el)el.value=""});renderAdminPreviousQuestions();$("#previousQuestionList").scrollIntoView({behavior:"smooth",block:"start"})});
 const search=host.querySelector("#adminBankSearch");search.oninput=()=>{const term=search.value.trim().toLowerCase();host.querySelectorAll("[data-search]").forEach(card=>{card.hidden=!!term&&!card.dataset.search.toLowerCase().includes(term)})};
}

function previousExamFilterKey(q,e){
 const category=e?.categoryId||q?.examCategory||"other";
 return JSON.stringify([category,e?.name||"",String(e?.year||""),e?.stage||"",e?.set||""]);
}
const PREVIOUS_FILTER_PICKERS=[
 ["previousInstitutionFilter","previousInstitutionPicker","প্রতিষ্ঠান নির্বাচন করুন","প্রতিষ্ঠানের নাম লিখে খুঁজুন…","কোনো প্রতিষ্ঠান পাওয়া যায়নি।"],
 ["previousExamFilter","previousExamPicker","পরীক্ষা নির্বাচন করুন","পরীক্ষার নাম লিখে খুঁজুন…","কোনো পরীক্ষা পাওয়া যায়নি।"],
 ["previousYearFilter","previousYearPicker","সাল নির্বাচন করুন","সাল লিখে খুঁজুন…","কোনো সাল পাওয়া যায়নি।"],
 ["previousSubjectFilter","previousSubjectPicker","বিষয় নির্বাচন করুন","বিষয়ের নাম লিখে খুঁজুন…","কোনো বিষয় পাওয়া যায়নি।"],
 ["previousChapterFilter","previousChapterPicker","অধ্যায় নির্বাচন করুন","অধ্যায়ের নাম লিখে খুঁজুন…","কোনো অধ্যায় পাওয়া যায়নি।"]
];
function refreshPreviousFilterPickers(){
 PREVIOUS_FILTER_PICKERS.forEach(([selectId,wrapId,title,placeholder,empty])=>{
  const select=$("#"+selectId);if(!select)return;
  let wrap=$("#"+wrapId);if(!wrap){wrap=document.createElement("div");wrap.id=wrapId;wrap.className="cq-filter-picker";select.insertAdjacentElement("afterend",wrap)}
  const selected=select.options[select.selectedIndex];
  wrap.innerHTML='<button type="button" class="cq-filter-picker-trigger" aria-haspopup="listbox" aria-expanded="false"><span>'+esc(selected?.textContent||"সব")+'</span><span class="cq-filter-picker-chevron">⌄</span></button><div class="cq-filter-picker-backdrop" hidden></div><div class="cq-filter-picker-panel" hidden role="dialog" aria-label="'+esc(title)+'"><div class="cq-filter-picker-head"><strong>'+esc(title)+'</strong><button type="button" class="cq-filter-picker-close" aria-label="বন্ধ করুন">×</button></div><input class="cq-filter-picker-search" type="search" placeholder="'+esc(placeholder)+'" autocomplete="off"><div class="cq-filter-picker-options" role="listbox"></div></div>';
  const trigger=wrap.querySelector(".cq-filter-picker-trigger"),panel=wrap.querySelector(".cq-filter-picker-panel"),backdrop=wrap.querySelector(".cq-filter-picker-backdrop"),search=wrap.querySelector(".cq-filter-picker-search"),options=wrap.querySelector(".cq-filter-picker-options");
  const close=()=>{panel.hidden=true;backdrop.hidden=true;trigger.setAttribute("aria-expanded","false");document.body.classList.remove("cq-filter-picker-open")};
  const paint=()=>{const term=search.value.trim().toLocaleLowerCase();options.innerHTML=[...select.options].filter(o=>!term||o.textContent.toLocaleLowerCase().includes(term)).map(o=>'<button type="button" role="option" aria-selected="'+(o.value===select.value)+'" data-value="'+esc(o.value)+'">'+esc(o.textContent)+'</button>').join("")||'<p class="cq-filter-picker-empty">'+empty+'</p>'};
  const open=()=>{search.value="";paint();panel.hidden=false;backdrop.hidden=false;trigger.setAttribute("aria-expanded","true");document.body.classList.add("cq-filter-picker-open")};
  trigger.onclick=()=>panel.hidden?open():close();wrap.querySelector(".cq-filter-picker-close").onclick=close;backdrop.onclick=close;search.oninput=paint;
  options.onclick=e=>{const item=e.target.closest("[data-value]");if(!item)return;select.value=item.dataset.value;select.dispatchEvent(new Event("change",{bubbles:true}));close();refreshPreviousFilterPickers()};
  options.onkeydown=e=>{if(e.key==="Escape")close()};
 });
}
function refreshPreviousExamPicker(){refreshPreviousFilterPickers()}
function populatePreviousSelectionFilters(){
 const definitions=[
  ["previousInstitutionFilter",[...new Set(previousQuestionCache.flatMap(q=>adminQuestionAppearances(q).map(e=>adminQuestionInstitution(q,e))))].sort((a,b)=>adminInstitutionOrder.indexOf(a)-adminInstitutionOrder.indexOf(b)).map(id=>[id,adminInstitutionLabels[id]||id]),"সব প্রতিষ্ঠান"],
  ["previousExamFilter",[...new Map(previousQuestionCache.flatMap(q=>adminQuestionAppearances(q).map(e=>[previousExamFilterKey(q,e),[previousExamFilterKey(q,e),adminExamText(e)]]))).values()].sort((a,b)=>a[1].localeCompare(b[1],"bn",{numeric:true})),"সব পরীক্ষা"],
  ["previousYearFilter",[...new Set(previousQuestionCache.flatMap(q=>adminQuestionAppearances(q).map(e=>String(e.year||""))).filter(Boolean))].sort((a,b)=>Number(b)-Number(a)).map(y=>[y,y.replace(/\d/g,d=>"০১২৩৪৫৬৭৮৯"[Number(d)])]),"সব সাল"],
  ["previousSubjectFilter",[...new Map(previousQuestionCache.map(q=>{const id=String(q.subjectId||q.subject||"unknown");return [id,[id,adminSubjectLabels[id]||q.subject||id]]})).values()].sort((a,b)=>a[1].localeCompare(b[1],"bn")),"সব বিষয়"],
  ["previousChapterFilter",[...new Set(previousQuestionCache.map(q=>String(q.chapter||"")).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"bn")).map(x=>[x,x]),"সব অধ্যায়"]
 ];
 definitions.forEach(([id,items,placeholder])=>{
  const select=$("#"+id);if(!select)return;const current=select.value;
  select.innerHTML='<option value="">'+placeholder+'</option>'+items.map(([value,label])=>'<option value="'+esc(value)+'">'+esc(label)+'</option>').join("");
  if(items.some(([value])=>value===current))select.value=current;
 });
 refreshPreviousExamPicker();
}
function previousInlineAddContext(){
 const institution=$("#previousInstitutionFilter")?.value||"",examValue=$("#previousExamFilter")?.value||"",year=$("#previousYearFilter")?.value||"",subject=$("#previousSubjectFilter")?.value||"",chapter=$("#previousChapterFilter")?.value||"";
 let meta={};
 if(examValue){try{const parts=JSON.parse(examValue);meta={categoryId:parts[0]||"",name:parts[1]||"",year:parts[2]?Number(parts[2]):null,stage:parts[3]||"",set:parts[4]||""}}catch(_){}}
 if(!meta.name&&previousBankScope.type==="exam"){const p=previousBankScope.value.split("|");meta={categoryId:p[0]||"",name:p[1]||"",year:p[2]?Number(p[2]):null,stage:p[3]||"",set:p[4]||""}}
 const institutionId=institution||(previousBankScope.type==="institution"?previousBankScope.value:"");
 if(!meta.categoryId&&institutionId)meta.categoryId=({bcs_preliminary:"bcs",bcs_written:"bcs"})[institutionId]||institutionId;
 if(!meta.stage&&institutionId==="bcs_preliminary")meta.stage="প্রিলিমিনারি";if(!meta.stage&&institutionId==="bcs_written")meta.stage="লিখিত";
 const subjectIdValue=subject||(previousBankScope.type==="subject"?previousBankScope.value:"");
 let chapterValue=chapter;
 if(!chapterValue&&previousBankScope.type==="chapter")chapterValue=previousBankScope.value.split("|").slice(1).join("|");
 return {meta,subjectId:subjectIdValue,chapter:chapterValue,year};
}
function openPreviousInlineAddForm(box){
 const old=box.querySelector("#previousInlineAddForm");
 if(old){old.remove();return}
 const context=previousInlineAddContext(),subjectName=adminSubjectLabels[context.subjectId]||context.subjectId||"";
 const host=document.createElement("section");host.id="previousInlineAddForm";host.className="previous-inline-add panel";
 host.innerHTML='<div class="reviewhead"><div><h3>নতুন MCQ যোগ করুন</h3><p>এই ফিল্টারের তথ্য অনুযায়ী প্রশ্নটি সরাসরি প্রকাশ হবে।</p></div><button type="button" class="secondary" data-close-inline-add>বন্ধ করুন</button></div>'+
 '<form class="formgrid" id="previousInlineMcqForm">'+
 '<label>বিষয়<input name="subject" required value="'+esc(subjectName)+'" placeholder="বাংলা"></label><label>অধ্যায়<input name="chapter" required value="'+esc(context.chapter)+'" placeholder="ব্যাকরণ"></label>'+
 '<label>টপিক<input name="topic" placeholder="ঐচ্ছিক"></label><label>সাবটপিক<input name="subtopic" placeholder="ঐচ্ছিক"></label>'+
 '<label class="wide">প্রশ্ন<textarea name="question" required rows="3"></textarea></label>'+
 '<label>অপশন ক<input name="A" required></label><label>অপশন খ<input name="B" required></label><label>অপশন গ<input name="C" required></label><label>অপশন ঘ<input name="D" required></label>'+
 '<label>সঠিক উত্তর<select name="correct"><option value="A">ক</option><option value="B">খ</option><option value="C">গ</option><option value="D">ঘ</option></select></label>'+
 '<label>কঠিনতার মাত্রা<select name="difficulty"><option value="medium">মাঝারি</option><option value="easy">সহজ</option><option value="hard">কঠিন</option></select></label>'+
 '<label class="wide">ব্যাখ্যা<textarea name="explanation" rows="3"></textarea></label>'+
 '<div class="wide actions"><button type="submit" class="primary" data-inline-save>সরাসরি প্রকাশ করুন</button><span class="msg" data-inline-status role="status"></span></div></form>';
 box.appendChild(host);
 host.querySelector("[data-close-inline-add]").onclick=()=>host.remove();
 host.scrollIntoView({behavior:"smooth",block:"start"});
 host.querySelector('input[name="subject"]').focus();
 host.querySelector("#previousInlineMcqForm").onsubmit=async e=>{
  e.preventDefault();const form=e.currentTarget,f=new FormData(form),status=host.querySelector("[data-inline-status]"),button=host.querySelector("[data-inline-save]");
  const q={subject:clean(f.get("subject")),chapter:clean(f.get("chapter")),topic:clean(f.get("topic")),subtopic:clean(f.get("subtopic")),question:clean(f.get("question")),options:{A:clean(f.get("A")),B:clean(f.get("B")),C:clean(f.get("C")),D:clean(f.get("D"))},correctOptionKey:clean(f.get("correct")),difficulty:clean(f.get("difficulty")),explanation:clean(f.get("explanation")),source:"admin-inline-published"};
  if(!reviewPermissions().canPublish){status.textContent="সরাসরি প্রকাশের অনুমতি নেই।";return}
  if(!valid(q)){status.textContent="বিষয়, অধ্যায়, প্রশ্ন, চারটি অপশন ও সঠিক উত্তর পূরণ করুন।";return}
  button.disabled=true;button.textContent="প্রকাশ হচ্ছে…";status.textContent="প্রশ্ন যাচাই ও সংরক্ষণ হচ্ছে…";
  try{
   const meta={...context.meta};
   if(context.year&&!meta.year)meta.year=Number(context.year);
   if(!meta.name&&meta.categoryId)meta.name=adminInstitutionLabels[meta.categoryId]||meta.categoryId;
   q.importMetadata=meta.name?meta:null;
   const history=meta.name?[{institutionId:meta.categoryId||"",examName:meta.name,year:meta.year||null,stage:meta.stage||"",set:meta.set||""}]:[];
   await universalReviewApi({action:"createPublished",question:{question:q.question,subjectId:subjectId(q.subject),subjectBn:q.subject,chapter:q.chapter,topic:q.topic,subtopic:q.subtopic,options:q.options,answer:q.correctOptionKey,explanation:q.explanation,difficulty:q.difficulty,examHistory:history}});
   await loadAdminPreviousQuestions();
   msg("#globalMsg","নতুন MCQ GitHub পরিবর্তন সারিতে সংরক্ষিত হয়েছে।");
  }catch(err){status.textContent=err.message;button.disabled=false;button.textContent="সরাসরি প্রকাশ করুন"}
 };
}

function renderAdminPreviousQuestions(){
 const box=$("#previousQuestionList");renderAdminQuestionBankLayout();
 populatePreviousSelectionFilters();
 const institution=$("#previousInstitutionFilter")?.value||"",exam=$("#previousExamFilter")?.value||"",year=$("#previousYearFilter")?.value||"",subject=$("#previousSubjectFilter")?.value||"",chapter=$("#previousChapterFilter")?.value||"",term=clean($("#previousQuestionSearch")?.value||"").toLocaleLowerCase();
 const rows=previousQuestionCache.filter(q=>{
  const appearances=adminQuestionAppearances(q),scopeExamKey=e=>[e.categoryId||"other",e.name||"",e.year||"",e.stage||"",e.set||""].join("|").toLocaleLowerCase(),institutionMatch=previousBankScope.type!=="institution"||appearances.some(e=>adminQuestionInstitution(q,e)===previousBankScope.value),subjectMatch=previousBankScope.type!=="subject"||String(q.subjectId||q.subject||"")===previousBankScope.value,chapterMatch=previousBankScope.type!=="chapter"||(String(q.subjectId||q.subject||"")+"|"+String(q.chapter||""))===previousBankScope.value,examMatch=previousBankScope.type!=="exam"||appearances.some(e=>scopeExamKey(e)===previousBankScope.value);
  const appearancesMatch=(!institution&&!exam&&!year)||appearances.some(e=>(!institution||adminQuestionInstitution(q,e)===institution)&&(!exam||previousExamFilterKey(q,e)===exam)&&(!year||String(e.year||"")===year));
  const subjectFilterMatch=!subject||String(q.subjectId||q.subject||"")===subject;
  const chapterFilterMatch=!chapter||String(q.chapter||"")===chapter;
  const selectedScope=previousBankScope.type!=="none"||!!institution||!!exam||!!year||!!subject||!!chapter||!!term;
  return selectedScope&&institutionMatch&&subjectMatch&&chapterMatch&&examMatch&&appearancesMatch&&subjectFilterMatch&&chapterFilterMatch&&(!term||[q.questionText,q.subject,q.subjectId,q.chapter,q.topic,q.subtopic,...appearances.flatMap(e=>[e.name,e.stage,e.set,e.year])].some(v=>String(v||"").toLocaleLowerCase().includes(term)));
 });
 const groupsMap=new Map();
 rows.forEach(q=>{const key=previousExamKey(q);if(!groupsMap.has(key))groupsMap.set(key,{key,exam:q.exam||{},items:[]});groupsMap.get(key).items.push(q)});
 previousExamGroups=[...groupsMap.values()];
 const summary=$("#previousQuestionSummary");if(summary)summary.textContent=previousQuestionCache.length.toLocaleString("bn-BD")+"টি প্রকাশিত প্রশ্ন · "+new Set(previousQuestionCache.flatMap(q=>adminQuestionAppearances(q).map(e=>previousExamFilterKey(q,e)))).size.toLocaleString("bn-BD")+"টি পরীক্ষার সেট · ফিল্টারে "+rows.length.toLocaleString("bn-BD")+"টি প্রশ্ন / "+previousExamGroups.length.toLocaleString("bn-BD")+"টি সেট";
 const optionLabels={A:"ক",B:"খ",C:"গ",D:"ঘ"};
 const permissions=reviewPermissions();
 const readKey="chakriq-read-questions";let readSet=new Set();try{readSet=new Set(JSON.parse(localStorage.getItem(readKey)||"[]"))}catch(_){}
 const subjectsInList=[...new Set(rows.map(q=>String(q.subjectId||q.subject||"unknown")))];
 const subjectTabs='<div class="cq-question-filters"><nav class="cq-question-subjects" aria-label="বিষয় ফিল্টার"><button class="active" data-admin-qsubject="all">সব</button>'+subjectsInList.map(id=>'<button data-admin-qsubject="'+esc(id)+'">'+esc(adminSubjectLabels[id]||rows.find(q=>String(q.subjectId||q.subject||"unknown")===id)?.subject||id)+'</button>').join("")+'</nav></div>';
 const questionCards=rows.map((q,i)=>{
  const appearances=adminQuestionAppearances(q),shown=appearances.slice(0,3),extra=Math.max(0,appearances.length-shown.length),opts=q.options||{};
  const options=["A","B","C","D"].map(k=>'<div class="answer-option"><span class="option-key">'+optionLabels[k]+'</span>'+adminFormatMathHTML(opts[k]??opts[k.toLowerCase()]??"")+'</div>').join("");
  const historyItem=e=>'<div class="cq-exam-history-item">'+esc(adminExamText(e))+'</div>';
  const history=shown.length?shown.map(historyItem).join("")+(extra?'<div data-admin-extra-exams hidden>'+appearances.slice(3).map(historyItem).join("")+'</div><button class="cq-more-exams" type="button" data-admin-more-exams aria-expanded="false">+ আরও '+extra.toLocaleString("bn-BD")+' টি পরীক্ষা</button>':""):'<div class="cq-exam-history-empty">পরীক্ষার তথ্য যোগ করা হয়নি</div>';
  return '<article class="mcq-card cq-bank-mcq" data-prev-card="'+esc(q.id)+'" data-subject="'+esc(String(q.subjectId||q.subject||"unknown"))+'" data-read="'+(readSet.has(q.id)?"read":"unread")+'"><div class="cq-mcq-top"><span class="cq-question-number">'+(i+1).toLocaleString("bn-BD")+'.</span><span class="cq-appearance-count">📌 '+appearances.length.toLocaleString("bn-BD")+' টি পরীক্ষায়</span><div class="cq-mcq-admin-actions">'+(permissions.canEdit?'<button type="button" class="cq-mcq-edit" data-prev-edit="'+esc(q.id)+'">✎ Edit</button>':"")+(permissions.canVerify?'<button type="button" class="cq-mcq-review" data-prev-review="'+esc(q.id)+'">পর্যালোচনা</button>':"")+(permissions.canDelete?'<button type="button" class="cq-mcq-delete" data-prev-delete="'+esc(q.id)+'">মুছুন</button>':"")+'</div></div><h3 class="cq-question-title">'+adminFormatMathHTML(q.questionText||"")+'</h3><div class="cq-question-content"><div class="answer-list">'+options+'</div><div class="answer-feedback"></div><section class="cq-exam-history"><h4>📋 যে পরীক্ষায় এসেছে:</h4>'+history+'</section></div></article>';
 }).join("");
 box.innerHTML=(questionCards?subjectTabs+'<div class="cq-question-stack">'+questionCards+'</div>':previousBankScope.type==="none"?'<div class="empty">শিক্ষার্থীর মতো প্রশ্ন দেখতে উপরের প্রশ্ন ব্যাংক থেকে পরীক্ষা, প্রতিষ্ঠান, বিষয় বা অধ্যায় নির্বাচন করুন।</div>':'<div class="empty">এই ফিল্টারে কোনো বিগত প্রশ্ন পাওয়া যায়নি।</div>')+'<div class="previous-add-question actions"><button type="button" class="primary" id="addMcqAfterFilteredList">＋ নতুন MCQ যোগ করুন</button>'+(reviewPermissions().canDelete?'<button type="button" class="danger" id="deleteAllMcqButton">ফিল্টারের MCQ মুছুন</button>':"")+'</div>';
 box.querySelectorAll(".cq-read-tabs,[data-admin-read-filter]").forEach(el=>el.remove());
 const addMcqButton=box.querySelector("#addMcqAfterFilteredList");if(addMcqButton)addMcqButton.onclick=()=>openPreviousInlineAddForm(box);
 const deleteAllButton=box.querySelector("#deleteAllMcqButton");if(deleteAllButton)deleteAllButton.onclick=()=>bulkDeleteAllQuestions(deleteAllButton,box);
 const mathScript=document.getElementById("adminMathJax");const renderAdminMath=()=>window.MathJax?.typesetPromise?.([box]).catch(e=>console.warn("Math rendering failed",e));if(window.MathJax?.typesetPromise)renderAdminMath();else mathScript?.addEventListener("load",renderAdminMath,{once:true});
 box.querySelectorAll("[data-admin-more-exams]").forEach(b=>b.onclick=()=>{const extra=b.previousElementSibling,open=b.getAttribute("aria-expanded")==="true";extra.hidden=open;b.setAttribute("aria-expanded",String(!open));b.textContent=open?"+ আরও "+extra.children.length.toLocaleString("bn-BD")+" টি পরীক্ষা":"কম দেখুন"});
 const applyAdminMcqFilters=()=>{const subject=box.querySelector("[data-admin-qsubject].active")?.dataset.adminQsubject||"all";box.querySelectorAll(".cq-bank-mcq").forEach(card=>{card.hidden=subject!=="all"&&card.dataset.subject!==subject})};
 box.querySelectorAll("[data-admin-qsubject]").forEach(b=>b.onclick=()=>{box.querySelectorAll("[data-admin-qsubject]").forEach(x=>x.classList.toggle("active",x===b));applyAdminMcqFilters()});
 box.querySelectorAll("[data-admin-read-filter]").forEach(b=>b.onclick=()=>{box.querySelectorAll("[data-admin-read-filter]").forEach(x=>x.classList.toggle("active",x===b));applyAdminMcqFilters()});
 const subjectNav=box.querySelector(".cq-question-subjects");
 if(subjectNav){
  const rail=document.createElement("div"),prev=document.createElement("button"),next=document.createElement("button");
  rail.className="cq-subject-scroll";prev.type=next.type="button";
  prev.className="cq-subject-arrow cq-subject-prev";next.className="cq-subject-arrow cq-subject-next";
  prev.setAttribute("aria-label","আগের বিষয়");next.setAttribute("aria-label","পরের বিষয়");
  prev.textContent="‹";next.textContent="›";subjectNav.before(rail);rail.append(prev,subjectNav,next);
  const sync=()=>{if(!rail.isConnected){observer?.disconnect();return}const max=Math.max(0,subjectNav.scrollWidth-subjectNav.clientWidth),mobile=window.matchMedia("(max-width: 580px)").matches;rail.classList.toggle("has-overflow",mobile&&max>2);prev.hidden=!mobile||max<=2||subjectNav.scrollLeft<=1;next.hidden=!mobile||max<=2||subjectNav.scrollLeft>=max-1};
  const move=direction=>subjectNav.scrollBy({left:direction*subjectNav.clientWidth*.65,behavior:"smooth"});
  prev.addEventListener("click",()=>move(-1));next.addEventListener("click",()=>move(1));subjectNav.addEventListener("scroll",sync,{passive:true});
  const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(sync):null;observer?.observe(rail);observer?.observe(subjectNav);requestAnimationFrame(sync);
 }
 box.querySelectorAll("[data-prev-review]").forEach(b=>b.onclick=async()=>{
  if(!reviewPermissions().canVerify){alert("প্রশ্ন পর্যালোচনার অনুমতি নেই।");return}
  if(!confirm("প্রশ্নটি পর্যালোচনার জন্য পাঠাবেন?"))return;
  b.disabled=true;
  try{
   const id=b.dataset.prevReview.replace(/^universal:/,"");
   await universalReviewApi({action:"reviewPublished",id});
   await loadAdminPreviousQuestions();await loadReview();
  }catch(e){alert("পর্যালোচনায় পাঠানো যায়নি: "+e.message);b.disabled=false}
 });
 box.querySelectorAll("[data-prev-delete]").forEach(b=>b.onclick=async()=>{
  if(!reviewPermissions().canDelete){alert("প্রশ্ন মুছে ফেলার অনুমতি নেই।");return}
  if(!confirm("প্রশ্নটি MCQ Management থেকে সরিয়ে Draft হিসেবে Review & Publish তালিকায় ফেরত পাঠাবেন? মূল প্রশ্ন ও examHistory অক্ষত থাকবে।"))return;
  b.disabled=true;
  try{
   const id=b.dataset.prevDelete.replace(/^universal:/,"");
   const result=await universalReviewApi({action:"deletePublished",id});if(result?.success!==true||result.status!=="draft")throw Error(result?.message||"Draft status নিশ্চিত হয়নি।");await loadAdminPreviousQuestions();await loadUniversalDrafts(true);await loadReview();await loadReviewSourceSummary();
  }catch(e){alert("Draft-এ ফেরত পাঠানো যায়নি: "+e.message);b.disabled=false}
 });
 box.querySelectorAll("[data-prev-edit]").forEach(b=>b.onclick=async()=>{
  if(!reviewPermissions().canEdit){alert("প্রশ্ন সম্পাদনার অনুমতি নেই।");return}
  const q=previousQuestionCache.find(x=>x.id===b.dataset.prevEdit),card=b.closest("[data-prev-card]");if(!q||!card)return;
  const existing=card.querySelector(".previous-inline-editor");if(existing){existing.remove();b.textContent="✎ Edit";return}
  card.querySelectorAll(".previous-inline-editor").forEach(x=>x.remove());
  b.textContent="বন্ধ করুন";
  try{
   const answer={correctOptionKey:q.answer||""};
   const opts=q.options||{},correct=optionKey(answer.correctOptionKey)||"";
   const editor=document.createElement("div");editor.className="previous-inline-editor";
   const subjectChoices=Object.entries(adminSubjectLabels).filter(([id])=>id!=="mental_ability"||q.subjectId==="mental_ability");
   const currentSubjectId=String(q.subjectId||"");
   if(currentSubjectId&&!subjectChoices.some(([id])=>id===currentSubjectId))subjectChoices.unshift([currentSubjectId,q.subject||currentSubjectId]);
   const subjectOptions=(!currentSubjectId?'<option value="" selected>বিষয় নির্বাচন করুন</option>':"")+subjectChoices.map(([id,label])=>'<option value="'+esc(id)+'" '+(id===String(q.subjectId||"")?"selected":"")+'>'+esc(label)+'</option>').join("");
   editor.innerHTML='<div class="field"><label>প্রশ্ন</label><textarea data-edit-question rows="3">'+esc(q.questionText||"")+'</textarea></div>'+["A","B","C","D"].map((k,i)=>'<div class="field"><label>অপশন '+optionLabel(k)+'</label><textarea data-edit-option="'+k+'" rows="2">'+esc(opts[k]??opts[k.toLowerCase()]??"")+'</textarea></div>').join("")+'<div class="field"><label>সঠিক উত্তর</label><div class="actions">'+["A","B","C","D"].map(k=>'<label class="cq-edit-answer-choice"><input type="radio" name="prev-correct-'+esc(q.id)+'" value="'+k+'" '+(correct===k?"checked":"")+'> <span>'+optionLabel(k)+'</span></label>').join("")+'</div></div><div class="field"><label>ব্যাখ্যা</label><textarea data-edit-explanation rows="3">'+esc(q.explanation||"")+'</textarea></div><div class="field"><label>বিষয় পরিবর্তন করুন</label><select data-edit-subject>'+subjectOptions+'</select></div><p class="muted">পরীক্ষা, সাল, অধ্যায় ও প্রশ্নের ID অপরিবর্তিত থাকবে। বিষয় পরিবর্তন করলে প্রশ্নটি নতুন বিষয়ে যাবে।</p><div class="actions"><button type="button" class="primary" data-edit-save>Save</button><button type="button" class="secondary" data-edit-cancel>Cancel</button><span data-edit-status></span></div>';
   card.appendChild(editor);
   editor.querySelector("[data-edit-cancel]").onclick=()=>{editor.remove();b.textContent="✎ Edit"};
   editor.querySelector("[data-edit-save]").onclick=async()=>{
    const save=editor.querySelector("[data-edit-save]"),status=editor.querySelector("[data-edit-status]");
    const questionText=clean(editor.querySelector("[data-edit-question]").value),options={};
    ["A","B","C","D"].forEach(k=>options[k]=clean(editor.querySelector('[data-edit-option="'+k+'"]').value));
    const correctOptionKey=editor.querySelector('input[name="prev-correct-'+q.id+'"]:checked')?.value||"";
    const explanation=clean(editor.querySelector("[data-edit-explanation]").value);
    const subjectId=editor.querySelector("[data-edit-subject]").value,subject=subjectId===currentSubjectId?(q.subject||adminSubjectLabels[subjectId]||subjectId):adminSubjectLabels[subjectId];
    if(!subject){status.textContent="বিষয় নির্বাচন করুন।";return}
    if((!questionText&&!q.sourceMetadata?.questionImages?.length&&!q.questionImages?.length)||!["A","B","C","D"].every(k=>options[k])){status.textContent="প্রশ্ন ও চারটি অপশন পূরণ করুন।";return}
    if(!correctOptionKey){status.textContent="সঠিক উত্তর নির্বাচন করুন।";return}
    save.disabled=true;status.textContent="সংরক্ষণ হচ্ছে…";
    try{
     await universalReviewApi({action:"updatePublished",id:q.universalId,question:{question:questionText,options,answer:correctOptionKey,explanation,subjectId,subjectBn:subject,chapter:q.chapter,topicId:q.topicId,subtopicId:q.subtopicId}});
     alert("GitHub পরিবর্তন সারিতে সংরক্ষিত হয়েছে।");await loadAdminPreviousQuestions();
    }catch(err){status.textContent="সংরক্ষণ হয়নি: "+err.message;save.disabled=false}
   };
  }catch(err){b.textContent="✎ Edit";alert("প্রশ্নের উত্তর লোড হয়নি: "+err.message)}
 });
}
$("#previousQuestionSearch")?.addEventListener("input",()=>{if(previousBankScope.type==="none")previousBankScope={type:"all",value:""};renderAdminPreviousQuestions()});
["previousInstitutionFilter","previousExamFilter","previousYearFilter","previousSubjectFilter","previousChapterFilter"].forEach(id=>$("#"+id)?.addEventListener("change",()=>{previousBankScope={type:"all",value:""};renderAdminPreviousQuestions()}));
$("#clearPreviousFilter")?.addEventListener("click",()=>{previousBankScope={type:"all",value:""};["previousInstitutionFilter","previousExamFilter","previousYearFilter","previousSubjectFilter","previousChapterFilter","previousQuestionSearch"].forEach(id=>{const el=$("#"+id);if(el)el.value=""});refreshPreviousExamPicker();renderAdminPreviousQuestions()});
$("#refreshPreviousQuestions")?.addEventListener("click",loadAdminPreviousQuestions);

let modelQuestionCache=[];
async function loadModelQuestionPicker(selected=[]){
 const box=$("#modelQuestionPicker");if(!box)return;box.textContent="প্রকাশিত প্রশ্ন আনা হচ্ছে…";
 try{
  const snap=await db.collection("questions").where("status","==","published").where("answerKeySeparated","==",true).limit(250).get();
  modelQuestionCache=snap.docs.map(d=>({id:d.id,...d.data()}));
  box.innerHTML=modelQuestionCache.length?modelQuestionCache.map(q=>'<label class="model-question-choice"><input type="checkbox" value="'+q.id+'" '+(selected.includes(q.id)?"checked":"")+'><span><b>'+esc(q.subject||q.subjectId)+' · '+esc(q.chapter)+'</b><small>'+esc(q.questionText)+'</small></span></label>').join(""):'<div class="empty">এখনো কোনো প্রকাশিত নিরাপদ প্রশ্ন পাওয়া যায়নি।</div>';
 }catch(e){box.textContent="প্রশ্ন আনা যায়নি: "+e.message}
}
let modelTestRows=[];
function renderModelTests(){
 const box=$("#modelTestList"),term=clean($("#modelTestSearch")?.value||"").toLocaleLowerCase(),filter=$("#modelTestStatusFilter")?.value||"all";
 const rows=modelTestRows.filter(x=>(filter==="all"||x.status===filter)&&(x.title||"").toLocaleLowerCase().includes(term));
 const published=modelTestRows.filter(x=>x.status==="published").length,drafts=modelTestRows.length-published;
 const summary=$("#modelTestSummary");
 if(summary)summary.textContent=modelTestRows.length.toLocaleString("bn-BD")+"টি পরীক্ষা · "+published.toLocaleString("bn-BD")+"টি প্রকাশিত · "+drafts.toLocaleString("bn-BD")+"টি খসড়া · "+rows.length.toLocaleString("bn-BD")+"টি দেখানো হচ্ছে";
 if(!rows.length){box.innerHTML='<div class="empty">এই ফিল্টারে কোনো মডেল টেস্ট পাওয়া যায়নি।</div>';return}
 box.innerHTML=rows.map(x=>'<article class="reviewitem"><span class="tag">'+(x.status==="published"?"প্রকাশিত":"খসড়া")+'</span><h3>'+esc(x.title)+'</h3><p>'+Number(x.questionIds?.length||0)+'টি প্রশ্ন · '+Number(x.durationMinutes||0)+' মিনিট</p><div class="actions"><button class="secondary" data-edit-test="'+esc(x.id)+'">সম্পাদনা</button><button class="primary" data-publish-test="'+esc(x.id)+'">'+(x.status==="published"?"খসড়া করুন":"প্রকাশ করুন")+'</button><button class="danger" data-delete-test="'+esc(x.id)+'">মুছুন</button></div></article>').join("");
 rows.forEach(x=>{
  box.querySelector('[data-edit-test="'+CSS.escape(x.id)+'"]').onclick=async()=>{$("#modelTestId").value=x.id;$("#modelTestTitle").value=x.title||"";$("#modelTestDuration").value=x.durationMinutes||30;$("#modelTestDescription").value=x.description||"";await loadModelQuestionPicker(x.questionIds||[]);$("#saveModelTest").textContent="পরিবর্তন সংরক্ষণ";$("#modelTestForm").scrollIntoView({behavior:"smooth"})};
  box.querySelector('[data-publish-test="'+CSS.escape(x.id)+'"]').onclick=async()=>{const next=x.status==="published"?"draft":"published";if(!confirm(next==="published"?"মডেল টেস্টটি শিক্ষার্থীদের জন্য প্রকাশ করবেন?":"মডেল টেস্টটি আবার খসড়া করবেন?"))return;try{await db.collection("modelTests").doc(x.id).update({status:next,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});await syncDashboardDoc("modelTests",x.id,{...x,status:next});await loadModelTests()}catch(e){msg("#modelTestMsg",e.message,true)}};
  box.querySelector('[data-delete-test="'+CSS.escape(x.id)+'"]').onclick=async()=>{if(!confirm("মডেল টেস্টটি মুছে ফেলবেন?"))return;try{await db.collection("modelTests").doc(x.id).delete();await syncDashboardDoc("modelTests",x.id,null,"delete");await loadModelTests()}catch(e){msg("#modelTestMsg",e.message,true)}};
 });
}
async function loadModelTests(){
 const box=$("#modelTestList");if(!box)return;box.textContent="তথ্য আনা হচ্ছে…";
 try{
  const snap=await db.collection("modelTests").orderBy("createdAt","desc").limit(100).get();
  modelTestRows=snap.docs.map(d=>({id:d.id,...d.data()}));
  renderModelTests();
 }catch(e){box.textContent="মডেল টেস্ট লোড হয়নি: "+e.message;const summary=$("#modelTestSummary");if(summary)summary.textContent="তথ্য লোড করা যায়নি";}
}
$("#refreshModelTests")?.addEventListener("click",loadModelTests);
$("#modelTestSearch")?.addEventListener("input",renderModelTests);
$("#modelTestStatusFilter")?.addEventListener("change",renderModelTests);

$("#modelTestForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const id=$("#modelTestId").value,title=clean($("#modelTestTitle").value),durationMinutes=Number($("#modelTestDuration").value),questionIds=[...$("#modelQuestionPicker").querySelectorAll('input[type="checkbox"]:checked')].map(x=>x.value);
 if(!title||!Number.isInteger(durationMinutes)||durationMinutes<1||durationMinutes>240||!questionIds.length||questionIds.length>100){msg("#modelTestMsg","নাম, ১–২৪০ মিনিট সময় এবং ১–১০০টি প্রশ্ন নির্বাচন করুন।",true);return}
 const data={title,durationMinutes,description:clean($("#modelTestDescription").value),questionIds,status:"draft",updatedAt:firebase.firestore.FieldValue.serverTimestamp()};
 try{if(id){await db.collection("modelTests").doc(id).update(data);await syncDashboardDoc("modelTests",id,{...(modelTestRows.find(x=>x.id===id)||{}),...data})}else{const ref=await db.collection("modelTests").add({...data,createdAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:user.uid});await syncDashboardDoc("modelTests",ref.id,{...data,status:"draft"})}msg("#modelTestMsg","মডেল টেস্ট খসড়া হিসেবে সংরক্ষিত হয়েছে।");e.target.reset();$("#modelTestId").value="";$("#modelTestDuration").value=30;$("#saveModelTest").textContent="মডেল টেস্ট খসড়া করুন";await loadModelQuestionPicker();await loadModelTests()}catch(err){msg("#modelTestMsg","সংরক্ষণ ব্যর্থ: "+err.message,true)}
});
$("#resetModelTest")?.addEventListener("click",()=>{$("#modelTestForm").reset();$("#modelTestId").value="";$("#modelTestDuration").value=30;$("#saveModelTest").textContent="মডেল টেস্ট খসড়া করুন";loadModelQuestionPicker()});

let circularRows=[];
function renderCirculars(){
 const box=$("#circularList"),summary=$("#circularSummary");if(!box)return;
 const term=clean($("#circularSearch")?.value||"").toLocaleLowerCase();
 const status=$("#circularStatusFilter")?.value||"all";
 const deadlineFilter=$("#circularDeadlineFilter")?.value||"all";
 const today=new Date();today.setHours(0,0,0,0);
 const filtered=circularRows.filter(({x})=>{
  const text=[x.title,x.organization,x.location].map(v=>String(v||"").toLocaleLowerCase()).join(" ");
  if(term&&!text.includes(term))return false;
  if(status!=="all"&&(x.status||"draft")!==status)return false;
  const deadline=String(x.deadline||"").trim();
  if(deadlineFilter==="none"&&deadline)return false;
  if(deadlineFilter==="upcoming"&&(!deadline||new Date(deadline+"T00:00:00")<today))return false;
  if(deadlineFilter==="expired"&&(!deadline||new Date(deadline+"T00:00:00")>=today))return false;
  return true;
 });
 const published=circularRows.filter(r=>r.x.status==="published").length;
 const drafts=circularRows.length-published;
 if(summary)summary.textContent="মোট "+circularRows.length+"টি · প্রকাশিত "+published+"টি · খসড়া "+drafts+"টি · দেখানো হচ্ছে "+filtered.length+"টি";
 if(!filtered.length){box.innerHTML='<div class="empty">এই অনুসন্ধান বা ফিল্টারে কোনো বিজ্ঞপ্তি পাওয়া যায়নি।</div>';return}
 box.innerHTML=filtered.map(({id,x})=>'<article class="reviewitem circular-item"><span class="tag">'+(x.status==="published"?"প্রকাশিত":"খসড়া")+'</span><h3>'+esc(x.title||"নাম নেই")+'</h3><p>'+esc(x.organization||"প্রতিষ্ঠান উল্লেখ নেই")+' · '+esc(x.location||"কর্মস্থল উল্লেখ নেই")+'</p><p>শেষ তারিখ: '+esc(x.deadline||"উল্লেখ নেই")+'</p><div class="actions"><button class="secondary" data-edit-circular="'+esc(id)+'">সম্পাদনা</button><button class="primary" data-publish-circular="'+esc(id)+'">'+(x.status==="published"?"খসড়া করুন":"প্রকাশ করুন")+'</button><button class="danger" data-delete-circular="'+esc(id)+'">মুছুন</button></div></article>').join("");
 filtered.forEach(({id,x,ref})=>{
  box.querySelector('[data-edit-circular="'+CSS.escape(id)+'"]').onclick=()=>{$("#circularId").value=id;$("#circularTitle").value=x.title||"";$("#circularOrg").value=x.organization||"";$("#circularLocation").value=x.location||"";$("#circularDeadline").value=x.deadline||"";$("#circularDescription").value=x.description||"";$("#circularUrl").value=x.applyUrl||"";$("#saveCircular").textContent="পরিবর্তন সংরক্ষণ";$("#circularForm").scrollIntoView({behavior:"smooth"})};
  box.querySelector('[data-publish-circular="'+CSS.escape(id)+'"]').onclick=async()=>{const next=x.status==="published"?"draft":"published";if(!confirm(next==="published"?"এই বিজ্ঞপ্তিটি প্রকাশ করবেন?":"এই বিজ্ঞপ্তিটি খসড়া করবেন?"))return;try{await ref.update({status:next,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});await syncDashboardDoc("jobCirculars",id,{...x,status:next});await loadCirculars()}catch(e){msg("#circularMsg","পরিবর্তন ব্যর্থ: "+e.message,true)}};
  box.querySelector('[data-delete-circular="'+CSS.escape(id)+'"]').onclick=async()=>{if(!confirm("এই বিজ্ঞপ্তিটি মুছে ফেলবেন?"))return;try{await ref.delete();await syncDashboardDoc("jobCirculars",id,null,"delete");await loadCirculars()}catch(e){msg("#circularMsg",e.message,true)}};
 });
}
async function loadCirculars(){
 const box=$("#circularList");if(!box)return;box.textContent="তথ্য আনা হচ্ছে…";
 try{
  const snap=await db.collection("jobCirculars").orderBy("updatedAt","desc").limit(100).get();
  circularRows=snap.docs.map(d=>({id:d.id,x:d.data(),ref:d.ref}));
  renderCirculars();
 }catch(e){box.textContent="বিজ্ঞপ্তি লোড হয়নি: "+e.message;if($("#circularSummary"))$("#circularSummary").textContent="তথ্য আনা যায়নি"}
}
$("#circularSearch")?.addEventListener("input",renderCirculars);
$("#circularStatusFilter")?.addEventListener("change",renderCirculars);
$("#circularDeadlineFilter")?.addEventListener("change",renderCirculars);
$("#refreshCirculars")?.addEventListener("click",loadCirculars);
$("#circularForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const id=$("#circularId").value,title=clean($("#circularTitle").value),organization=clean($("#circularOrg").value),applyUrl=clean($("#circularUrl").value);
 if(!title||!organization){msg("#circularMsg","পদের নাম ও প্রতিষ্ঠানের নাম দিন।",true);return}
 if(applyUrl&&!/^https:\/\//i.test(applyUrl)){msg("#circularMsg","আবেদনের লিংক অবশ্যই https দিয়ে শুরু হতে হবে।",true);return}
 const data={title,organization,location:clean($("#circularLocation").value),deadline:clean($("#circularDeadline").value),description:clean($("#circularDescription").value),applyUrl,status:"draft",updatedAt:firebase.firestore.FieldValue.serverTimestamp()};
 try{if(id){await db.collection("jobCirculars").doc(id).update(data);const existing=circularRows.find(row=>row.id===id)?.x||{};await syncDashboardDoc("jobCirculars",id,{...existing,...data})}else{const ref=await db.collection("jobCirculars").add({...data,createdAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:user.uid});await syncDashboardDoc("jobCirculars",ref.id,data)}msg("#circularMsg","বিজ্ঞপ্তি খসড়া হিসেবে সংরক্ষিত হয়েছে।");e.target.reset();$("#circularId").value="";$("#saveCircular").textContent="খসড়া সংরক্ষণ";await loadCirculars()}catch(err){msg("#circularMsg","সংরক্ষণ ব্যর্থ: "+err.message,true)}
});
$("#resetCircular")?.addEventListener("click",()=>{$("#circularForm").reset();$("#circularId").value="";$("#saveCircular").textContent="খসড়া সংরক্ষণ"});

function subjectSlug(s){const value=clean(s),m={"বাংলা":"bn","Bangla":"bn","English":"en","ইংরেজি":"en","গণিত":"math","Mathematics":"math","সাধারণ জ্ঞান":"gk","General Knowledge":"gk","সাধারণ বিজ্ঞান":"science","বিজ্ঞান":"science","কম্পিউটার":"ict","ICT":"ict"};return m[value]||encodeURIComponent(value.toLowerCase()).replace(/%/g,"").slice(0,80)||"subject"}
async function loadSubjects(){
 const box=$("#subjectList"),select=$("#chapterSubject");if(!box||!select)return;box.textContent="বিষয় লোড হচ্ছে…";
 try{
  const snap=await db.collection("subjects").orderBy("name").get(),items=snap.docs.map(d=>({id:d.id,...d.data()}));
  box.innerHTML=items.length?items.map(x=>'<article class="reviewitem"><span class="tag">'+(x.active===false?"নিষ্ক্রিয়":"সক্রিয়")+'</span><h3>'+esc(x.name)+'</h3><p>'+esc(x.description||"")+'</p><div class="actions"><button class="secondary" data-edit-subject="'+esc(x.id)+'">সম্পাদনা</button><button class="secondary" data-toggle-subject="'+esc(x.id)+'">'+(x.active===false?"সক্রিয় করুন":"নিষ্ক্রিয় করুন")+'</button></div></article>').join(""):'<div class="empty">এখনো কোনো বিষয় যোগ করা হয়নি।</div>';
  select.innerHTML='<option value="">বিষয় নির্বাচন করুন</option>'+items.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+(x.active===false?" (নিষ্ক্রিয়)":"")+'</option>').join("");
  box.querySelectorAll("[data-edit-subject]").forEach(b=>b.onclick=()=>{const x=items.find(y=>y.id===b.dataset.editSubject);$("#subjectId").value=x.id;$("#subjectName").value=x.name||"";$("#subjectDescription").value=x.description||"";$("#saveSubject").textContent="পরিবর্তন সংরক্ষণ";});
  box.querySelectorAll("[data-toggle-subject]").forEach(b=>b.onclick=async()=>{const x=items.find(y=>y.id===b.dataset.toggleSubject);try{await db.collection("subjects").doc(x.id).update({active:x.active===false,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});await loadSubjects()}catch(e){msg("#subjectMsg","পরিবর্তন করা যায়নি: "+e.message,true)}});
  if(select.value)await loadChapters(select.value);
 }catch(e){box.textContent="বিষয় লোড হয়নি: "+e.message}
}
async function loadChapters(subjectIdValue){
 const box=$("#chapterList");if(!box)return;if(!subjectIdValue){box.textContent="আগে একটি বিষয় নির্বাচন করুন।";return}box.textContent="অধ্যায় লোড হচ্ছে…";
 try{const snap=await db.collection("subjects").doc(subjectIdValue).collection("chapters").orderBy("name").get();box.innerHTML=snap.size?snap.docs.map(d=>'<article class="reviewitem"><b>'+esc(d.data().name)+'</b><div class="actions"><button class="danger" data-delete-chapter="'+esc(d.id)+'">মুছুন</button></div></article>').join(""):'<div class="empty">এই বিষয়ে কোনো অধ্যায় যোগ করা হয়নি।</div>';box.querySelectorAll("[data-delete-chapter]").forEach(b=>b.onclick=async()=>{if(!confirm("অধ্যায়টি মুছে ফেলবেন?"))return;try{await db.collection("subjects").doc(subjectIdValue).collection("chapters").doc(b.dataset.deleteChapter).delete();await loadChapters(subjectIdValue)}catch(e){msg("#chapterMsg","মুছে ফেলা যায়নি: "+e.message,true)}})}catch(e){box.textContent="অধ্যায় লোড হয়নি: "+e.message}
}
$("#subjectForm")?.addEventListener("submit",async e=>{e.preventDefault();const id=$("#subjectId").value,name=clean($("#subjectName").value),description=clean($("#subjectDescription").value);if(!name)return;const docId=id||subjectSlug(name),data={name,description,active:true,updatedAt:firebase.firestore.FieldValue.serverTimestamp()};try{if(id)await db.collection("subjects").doc(id).update(data);else await db.collection("subjects").doc(docId).set({...data,createdAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:user.uid});msg("#subjectMsg","বিষয় সংরক্ষিত হয়েছে।");e.target.reset();$("#subjectId").value="";$("#saveSubject").textContent="বিষয় সংরক্ষণ";await loadSubjects()}catch(err){msg("#subjectMsg","সংরক্ষণ ব্যর্থ: "+err.message,true)}});
$("#resetSubject")?.addEventListener("click",()=>{$("#subjectForm").reset();$("#subjectId").value="";$("#saveSubject").textContent="বিষয় সংরক্ষণ"});
$("#chapterSubject")?.addEventListener("change",e=>loadChapters(e.target.value));
$("#chapterForm")?.addEventListener("submit",async e=>{e.preventDefault();const sid=$("#chapterSubject").value,name=clean($("#chapterName").value);if(!sid||!name)return;const id=subjectSlug(name);try{await db.collection("subjects").doc(sid).collection("chapters").doc(id).set({name,active:true,createdAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:user.uid});$("#chapterName").value="";msg("#chapterMsg","অধ্যায় যোগ হয়েছে।");await loadChapters(sid)}catch(err){msg("#chapterMsg","অধ্যায় যোগ করা যায়নি: "+err.message,true)}});

const CHAPTER_CATALOG_API="https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/chapter-practice/catalog";
let chapterCatalogNodes=[];
async function chapterCatalogApi(payload){
 const idToken=await user.getIdToken(),r=await fetch(CHAPTER_CATALOG_API,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+idToken},body:JSON.stringify(payload)}),d=await r.json().catch(()=>({}));
 if(!r.ok||!d.success)throw Error(d.message||"Chapter Practice সূচিপত্রের অনুরোধ ব্যর্থ হয়েছে।");
 return d;
}
function catalogParentType(type){return ({chapter:"subject",topic:"chapter",subtopic:"topic"})[type]||""}
function updateCatalogParentOptions(selected=""){
 const type=$("#catalogNodeType")?.value||"subject",expected=catalogParentType(type),wrap=$("#catalogParentWrap"),subjectWrap=$("#catalogSubjectIdWrap"),select=$("#catalogParentId");
 if(!wrap||!select)return;
 wrap.hidden=!expected;subjectWrap.hidden=type!=="subject";
 const options=chapterCatalogNodes.filter(n=>n.type===expected);
 select.innerHTML='<option value="">নির্বাচন করুন</option>'+options.map(n=>'<option value="'+esc(n.id)+'">'+esc(n.title)+' · '+esc(n.subjectId||"")+'</option>').join("");
 select.value=selected;
}
function renderChapterCatalog(){
 const box=$("#chapterCatalogTree");if(!box)return;
 const byParent=new Map();chapterCatalogNodes.forEach(n=>{const k=n.parentId||"";if(!byParent.has(k))byParent.set(k,[]);byParent.get(k).push(n)});
 const label={subject:"বিষয়",chapter:"অধ্যায়",topic:"টপিক",subtopic:"সাবটপিক"};
 const render=(parentId,depth=0)=> (byParent.get(parentId||"")||[]).map(n=>'<article class="reviewitem" style="margin-left:'+Math.min(depth,3)*12+'px"><span class="tag">'+label[n.type]+'</span> <span class="tag">'+(n.status==="draft"?"খসড়া":"প্রকাশিত")+'</span><h3>'+esc(n.title)+'</h3><p>Subject ID: '+esc(n.subjectId)+' · ক্রম: '+Number(n.sortOrder||0)+'</p><div class="actions"><button class="secondary" data-catalog-edit="'+esc(n.id)+'">সম্পাদনা</button><button class="secondary" data-catalog-hide="'+esc(n.id)+'">খসড়া করুন</button></div>'+render(n.id,depth+1)+'</article>').join("");
 box.innerHTML=render("");
 if(!box.innerHTML)box.innerHTML='<div class="empty">এখনো কোনো সূচিপত্র নেই। প্রথমে বিষয় যোগ করুন।</div>';
 box.querySelectorAll("[data-catalog-edit]").forEach(b=>b.onclick=()=>{
  const n=chapterCatalogNodes.find(x=>x.id===b.dataset.catalogEdit);if(!n)return;
  $("#catalogNodeId").value=n.id;$("#catalogNodeType").value=n.type;updateCatalogParentOptions(n.parentId||"");
  $("#catalogSubjectId").value=n.type==="subject"?n.subjectId:"";$("#catalogNodeTitle").value=n.title;$("#catalogSortOrder").value=n.sortOrder||0;$("#catalogNodeStatus").value=n.status||"published";$("#saveCatalogNode").textContent="পরিবর্তন সংরক্ষণ";
 });
 box.querySelectorAll("[data-catalog-hide]").forEach(b=>b.onclick=async()=>{
  const n=chapterCatalogNodes.find(x=>x.id===b.dataset.catalogHide);if(!n||n.status==="draft")return;
  if(!confirm("এই node এবং এর অধীন সূচিপত্র খসড়া করবেন?"))return;
  try{await chapterCatalogApi({action:"upsert",id:n.id,type:n.type,parentId:n.parentId,subjectId:n.type==="subject"?n.subjectId:undefined,title:n.title,sortOrder:n.sortOrder,status:"draft"});await loadChapterCatalog();msg("#catalogMsg","সূচিপত্র খসড়া হয়েছে।")}
  catch(e){msg("#catalogMsg",e.message,true)}
 });
}
async function loadChapterCatalog(){
 const box=$("#chapterCatalogTree");if(!box)return;box.textContent="সূচিপত্র লোড হচ্ছে…";
 try{const d=await chapterCatalogApi({action:"list"});chapterCatalogNodes=Array.isArray(d.nodes)?d.nodes:[];updateCatalogParentOptions();renderChapterCatalog()}
 catch(e){box.textContent="সূচিপত্র লোড হয়নি: "+e.message;msg("#catalogMsg","Admin access ও Worker API যাচাই করুন।",true)}
}

function questionCatalogNodes(subject,chapter){
 const sid=subjectId(subject),subjectNode=chapterCatalogNodes.find(n=>n.type==="subject"&&n.subjectId===sid&&n.status==="published");
 if(!subjectNode)return [];
 const chapterNode=chapterCatalogNodes.find(n=>n.type==="chapter"&&n.parentId===subjectNode.id&&n.title===clean(chapter)&&n.status==="published");
 return chapterNode?chapterCatalogNodes.filter(n=>n.type==="topic"&&n.parentId===chapterNode.id&&n.status==="published"):[];
}
function refreshQuestionCatalogSubtopics(prefix,selected=""){
 const topicSelect=$("#"+prefix+"TopicId"),subSelect=$("#"+prefix+"SubtopicId");if(!topicSelect||!subSelect)return;
 const topic=chapterCatalogNodes.find(n=>n.id===topicSelect.value&&n.type==="topic");
 const items=topic?chapterCatalogNodes.filter(n=>n.type==="subtopic"&&n.parentId===topic.id&&n.status==="published"):[];
 subSelect.innerHTML='<option value="">ঐচ্ছিক</option>'+items.map(n=>'<option value="'+esc(n.id)+'">'+esc(n.title)+'</option>').join("");
 subSelect.value=selected;
}
function fillQuestionCatalogSelect(prefix,subject,chapter,topicId="",subtopicId=""){
 const select=$("#"+prefix+"TopicId");if(!select)return;
 const topics=questionCatalogNodes(subject,chapter);
 select.innerHTML='<option value="">ঐচ্ছিক</option>'+topics.map(n=>'<option value="'+esc(n.id)+'">'+esc(n.title)+'</option>').join("");
 select.value=topics.some(n=>n.id===topicId)?topicId:"";
 refreshQuestionCatalogSubtopics(prefix,subtopicId);
}
function refreshQuestionCatalogSelects(){
 fillQuestionCatalogSelect("manual",$("#manualSubject")?.value||"",$("#manualChapter")?.value||"");
 fillQuestionCatalogSelect("edit",$("#editSubject")?.value||"",$("#editChapter")?.value||"");
}
function selectedCatalogQuestionTags(prefix){
 const topicId=$("#"+prefix+"TopicId")?.value||"",subtopicId=$("#"+prefix+"SubtopicId")?.value||"";
 const topic=chapterCatalogNodes.find(n=>n.id===topicId),subtopic=chapterCatalogNodes.find(n=>n.id===subtopicId);
 return {topicId:topic?.id||"",topic:topic?.title||"",subtopicId:subtopic?.id||"",subtopic:subtopic?.title||""};
}
function resolveCatalogQuestionTags(q){
 const direct=selectedCatalogQuestionTagsFromValues(q.topicId,q.subtopicId);
 if(direct.topicId)return direct;
 const topics=questionCatalogNodes(q.subject,q.chapter),topic=topics.find(n=>n.title===clean(q.topic));
 const subtopic=topic&&chapterCatalogNodes.find(n=>n.type==="subtopic"&&n.parentId===topic.id&&n.title===clean(q.subtopic)&&n.status==="published");
 return {topicId:topic?.id||"",topic:topic?.title||"",subtopicId:subtopic?.id||"",subtopic:subtopic?.title||""};
}
function selectedCatalogQuestionTagsFromValues(topicId,subtopicId){
 const topic=chapterCatalogNodes.find(n=>n.id===topicId&&n.type==="topic"),subtopic=chapterCatalogNodes.find(n=>n.id===subtopicId&&n.type==="subtopic"&&n.parentId===topic?.id);
 return {topicId:topic?.id||"",topic:topic?.title||"",subtopicId:subtopic?.id||"",subtopic:subtopic?.title||""};
}
$("#manualSubject")?.addEventListener("input",refreshQuestionCatalogSelects);
$("#manualChapter")?.addEventListener("input",refreshQuestionCatalogSelects);
$("#manualTopicId")?.addEventListener("change",()=>refreshQuestionCatalogSubtopics("manual"));
$("#editSubject")?.addEventListener("change",refreshQuestionCatalogSelects);
$("#editChapter")?.addEventListener("change",refreshQuestionCatalogSelects);
$("#editTopicId")?.addEventListener("change",()=>refreshQuestionCatalogSubtopics("edit"));

$("#catalogNodeType")?.addEventListener("change",()=>updateCatalogParentOptions());
$("#chapterCatalogForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const type=$("#catalogNodeType").value,parentId=$("#catalogParentId").value||null,title=clean($("#catalogNodeTitle").value),status=$("#catalogNodeStatus").value,id=$("#catalogNodeId").value||undefined,subjectId=type==="subject"?clean($("#catalogSubjectId").value):undefined;
 if(!title||(type==="subject"&&!subjectId)||(type!=="subject"&&!parentId)){msg("#catalogMsg","সব প্রয়োজনীয় তথ্য পূরণ করুন।",true);return}
 const button=$("#saveCatalogNode");button.disabled=true;
 try{await chapterCatalogApi({action:"upsert",id,type,parentId,subjectId,title,sortOrder:Number($("#catalogSortOrder").value)||0,status});msg("#catalogMsg","সূচিপত্র সংরক্ষিত হয়েছে।");$("#chapterCatalogForm").reset();$("#catalogNodeId").value="";$("#saveCatalogNode").textContent="সংরক্ষণ";updateCatalogParentOptions();await loadChapterCatalog()}
 catch(err){msg("#catalogMsg",err.message,true)}finally{button.disabled=false}
});
$("#resetCatalogNode")?.addEventListener("click",()=>{$("#chapterCatalogForm").reset();$("#catalogNodeId").value="";$("#saveCatalogNode").textContent="সংরক্ষণ";updateCatalogParentOptions()});
$("#refreshCatalog")?.addEventListener("click",loadChapterCatalog);



const STUDENT_ADMIN_API="https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/students";
let studentRows=[],studentNextPage="";
function studentDate(value){const n=Number(value);if(!n)return "তথ্য নেই";const d=new Date(n);return Number.isNaN(d.getTime())?"তথ্য নেই":new Intl.DateTimeFormat("bn-BD",{dateStyle:"medium",timeStyle:"short"}).format(d)}
async function studentApi(payload){const idToken=await user.getIdToken(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);try{const r=await fetch(STUDENT_ADMIN_API,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+idToken},body:JSON.stringify(payload),signal:controller.signal}),d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw Error(d.message||"অনুরোধ সম্পন্ন হয়নি।");return d}catch(e){if(e.name==="AbortError")throw Error("Worker অনুরোধ ১২ সেকেন্ডে উত্তর দেয়নি।");throw e}finally{clearTimeout(timer)}}
function renderStudents(){
 const box=$("#studentList"),term=clean($("#studentSearch").value).toLocaleLowerCase(),filter=$("#studentStatusFilter")?.value||"all";
 const rows=studentRows.filter(x=>{
  const matchesText=[x.email,x.displayName,x.uid].join(" ").toLocaleLowerCase().includes(term);
  const matchesStatus=filter==="all"||(filter==="admin"&&x.admin)||(filter==="blocked"&&!x.admin&&x.disabled)||(filter==="active"&&!x.admin&&!x.disabled)||(filter==="unverified"&&!x.admin&&!x.emailVerified);
  return matchesText&&matchesStatus;
 });
 $("#studentSummary").textContent=rows.length.toLocaleString("bn-BD")+" / "+studentRows.length.toLocaleString("bn-BD")+" জন দেখানো হচ্ছে";
 box.innerHTML=rows.length?rows.map(x=>'<article class="reviewitem"><span class="tag">'+(x.admin?"প্রশাসক · সুরক্ষিত":x.disabled?"Blocked":"সক্রিয়")+'</span><h3>'+esc(x.displayName||x.email||"নাম নেই")+'</h3><p>'+esc(x.email||"ইমেইল নেই")+' · '+(x.emailVerified?"ইমেইল যাচাইকৃত":"ইমেইল যাচাই হয়নি")+'</p><p>অ্যাকাউন্ট: '+esc(studentDate(x.createdAt))+' · সর্বশেষ লগইন: '+esc(studentDate(x.lastLoginAt))+'</p><small>UID: '+esc(x.uid)+'</small><div class="actions">'+(x.admin?'': '<button class="'+(x.disabled?"primary":"danger")+'" data-student-status="'+esc(x.uid)+'" data-disabled="'+(!x.disabled)+'">'+(x.disabled?"আনব্লক করুন":"Block করুন")+'</button>')+'</div></article>').join(""):'<div class="empty">এই অনুসন্ধানে কোনো অ্যাকাউন্ট পাওয়া যায়নি।</div>';
 box.querySelectorAll("[data-student-status]").forEach(b=>b.onclick=async()=>{const x=studentRows.find(v=>v.uid===b.dataset.studentStatus),next=b.dataset.disabled==="true";if(!x||!confirm((next?"এই শিক্ষার্থীর লগইন বন্ধ করবেন?":"এই শিক্ষার্থীর লগইন আবার চালু করবেন?")+" "+(x.email||x.uid)))return;b.disabled=true;try{await studentApi({action:"status",uid:x.uid,disabled:next});x.disabled=next;msg("#studentMsg",next?"শিক্ষার্থী অ্যাকাউন্ট Block হয়েছে।":"শিক্ষার্থী অ্যাকাউন্ট Unblock হয়েছে।");renderStudents()}catch(e){msg("#studentMsg",e.message,true);b.disabled=false}});
 $("#loadMoreStudents").hidden=!studentNextPage;
}
async function loadStudents(reset=true){
 const box=$("#studentList");if(!box)return;
 if(reset){studentRows=[];studentNextPage="";box.textContent="শিক্ষার্থী তালিকা লোড হচ্ছে…";msg("#studentMsg","")}
 try{const d=await studentApi({action:"list",pageToken:reset?"":studentNextPage});const known=new Set(studentRows.map(x=>x.uid));d.students.forEach(x=>{if(!known.has(x.uid))studentRows.push(x)});studentNextPage=d.nextPageToken||"";renderStudents()}catch(e){box.innerHTML='<div class="empty">শিক্ষার্থী তালিকা আনা যায়নি: '+esc(e.message)+'</div>';msg("#studentMsg","Firebase Authentication Admin permission ও Worker deployment যাচাই করুন।",true)}
}
$("#refreshStudents")?.addEventListener("click",()=>loadStudents(true));
$("#loadMoreStudents")?.addEventListener("click",()=>loadStudents(false));
$("#studentSearch")?.addEventListener("input",renderStudents);
$("#studentStatusFilter")?.addEventListener("change",renderStudents);


async function syncDashboardDoc(collection,id,data,action="upsert"){
 try{
  const token=await user.getIdToken();
  const response=await fetch("https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/dashboard/sync",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify({collection,id,data,action})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.success)console.warn("D1 dashboard sync pending",collection,id,result.message||response.status);
 }catch(error){console.warn("D1 dashboard sync pending",collection,id,error)}
}
async function backfillDashboardContentApi(){
 const token=await user.getIdToken();
 const response=await fetch("https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/dashboard/backfill",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:"{}"});
 const result=await response.json().catch(()=>({}));
 if(!response.ok||!result.success)throw Error(result.message||"D1 backfill সম্পন্ন হয়নি।");
 return result;
}
async function dashboardStatsApi(){
 const idToken=await user.getIdToken(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{
  const response=await fetch("https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/dashboard/stats",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+idToken},body:"{}",signal:controller.signal});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||!data.success)throw Error(data.message||"Cloudflare D1 পরিসংখ্যান পাওয়া যায়নি।");
  return data.stats||{};
 }catch(e){if(e.name==="AbortError")throw Error("Dashboard statistics অনুরোধ ১২ সেকেন্ডে উত্তর দেয়নি।");throw e}
 finally{clearTimeout(timer)}
}
async function countAllStudents(){let total=0,pageToken="";do{const data=await studentApi({action:"list",...(pageToken?{pageToken}:{})});total+=data.students.filter(student=>!student.admin).length;pageToken=data.nextPageToken||"";}while(pageToken);return total;}
let dashboardBackfillAttempted=false;
async function loadProgressRecoveryStats(){
 const status=$("#progressRecoveryStatus"),refresh=$("#refreshProgressRecovery"),ids=["progressRecoveryAttempts","progressRecoveryStudents","progressRecoveryConflicts","progressRecoveryConflictStudents"];
 if(refresh)refresh.disabled=true;if(status)status.textContent="Recovery statistics লোড হচ্ছে…";
 try{
  const idToken=await user.getIdToken(),response=await fetch("https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/dashboard/progress-recovery",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+idToken},body:"{}"}),data=await response.json().catch(()=>({}));
  if(!response.ok||!data.success)throw Error(data.message||"Recovery statistics পাওয়া যায়নি।");
  const values=[data.d1Attempts,data.studentsWithD1Progress,data.conflicts,data.studentsWithConflicts];
  ids.forEach((id,i)=>{const node=$("#"+id);if(node)node.textContent=Number(values[i]||0).toLocaleString("bn-BD")});
  if(status)status.textContent=data.conflicts>0?"কিছু Recovery Conflict পাওয়া গেছে—তথ্য overwrite করা হয়নি।":"D1 progress record-এর জন্য কোনো Recovery Conflict নথিভুক্ত নেই।";
  const stamp=$("#progressRecoveryUpdatedAt");if(stamp)stamp.textContent="উৎস: "+data.source+" · সর্বশেষ আপডেট: "+new Intl.DateTimeFormat("bn-BD",{dateStyle:"medium",timeStyle:"short"}).format(new Date());
  const conflictBox=$("#progressRecoveryConflictList");
  if(conflictBox){
   const cr=await fetch("https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/dashboard/progress-recovery/conflicts",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+idToken},body:"{}"}),cd=await cr.json().catch(()=>({}));
   conflictBox.replaceChildren();
   if(!cr.ok||!cd.success)conflictBox.textContent=cd.message||"Conflict details পাওয়া যায়নি।";
   else if(!cd.rows?.length)conflictBox.textContent="কোনো Recovery Conflict পাওয়া যায়নি।";
   else cd.rows.forEach(row=>{
    const item=document.createElement("div"),title=document.createElement("strong"),meta=document.createElement("small"),state=document.createElement("small");
    item.className="progress-recovery-conflict-item";title.textContent="প্রশ্ন: "+String(row.questionId||"—")+" · Attempt: "+String(row.attemptId||"—");
    meta.textContent=String(row.reason||"")+" · "+new Intl.DateTimeFormat("bn-BD",{dateStyle:"medium",timeStyle:"short"}).format(new Date(Number(row.createdAt||0)));
    state.textContent=row.reviewedAt?"পর্যালোচিত":"পর্যালোচনা বাকি";item.append(title,meta,state);if(row.lastActionStatus){const audit=document.createElement("small");audit.className="progress-recovery-resolution-state";audit.textContent="শেষ প্রয়োগ: "+({completed:"সফল",started:"চলমান",failed:"ব্যর্থ",unknown:"ফল অনিশ্চিত — আবার তুলনা করুন"}[row.lastActionStatus]||row.lastActionStatus)+" · "+({keep_d1:"D1 → Firebase",keep_firebase:"Firebase রাখা"}[row.lastActionDecision]||"")+" · "+new Intl.DateTimeFormat("bn-BD",{dateStyle:"medium",timeStyle:"short"}).format(new Date(Number(row.lastActionAt||0)));item.append(audit);if(row.lastActionError){const auditError=document.createElement("small");auditError.className="progress-recovery-audit-error";auditError.textContent="শেষ ত্রুটি: "+String(row.lastActionError).slice(0,240);item.append(auditError)}if(row.lastActionActor){const actor=document.createElement("small");actor.textContent="কাজ করেছেন: "+String(row.lastActionActor);item.append(actor)}}
    const compare=document.createElement("button");compare.type="button";compare.className="secondary progress-recovery-compare";compare.textContent="দুই ডাটাবেসের তথ্য তুলনা";compare.dataset.conflictId=String(row.id);item.append(compare);const detail=document.createElement("div");detail.className="progress-recovery-comparison";detail.hidden=true;detail.dataset.comparisonFor=String(row.id);item.append(detail);const auditButton=document.createElement("button");auditButton.type="button";auditButton.className="secondary progress-recovery-audit";auditButton.textContent="সম্পূর্ণ Audit Log";auditButton.dataset.conflictId=String(row.id);item.append(auditButton);const auditPanel=document.createElement("div");auditPanel.className="progress-recovery-audit-panel";auditPanel.hidden=true;auditPanel.dataset.auditFor=String(row.id);item.append(auditPanel);const decision=document.createElement("div");decision.className="progress-recovery-decision";const decisionSelect=document.createElement("select");decisionSelect.className="progress-recovery-resolution";decisionSelect.dataset.conflictId=String(row.id);[["","সিদ্ধান্ত নির্বাচন করুন"],["keep_firebase","Firebase-এর তথ্য রাখব"],["keep_d1","Cloudflare D1-এর তথ্য রাখব"],["needs_investigation","আরও তদন্ত প্রয়োজন"]].forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;decisionSelect.append(option)});decisionSelect.value=String(row.resolution||"");const noteInput=document.createElement("input");noteInput.type="text";noteInput.maxLength=1000;noteInput.placeholder="সিদ্ধান্তের কারণ (ঐচ্ছিক)";noteInput.className="progress-recovery-resolution-note";noteInput.value=String(row.resolutionNote||"");noteInput.dataset.conflictId=String(row.id);const saveDecision=document.createElement("button");saveDecision.type="button";saveDecision.className="secondary progress-recovery-save-resolution";saveDecision.textContent=row.resolution?"সিদ্ধান্ত আপডেট":"সিদ্ধান্ত সংরক্ষণ";saveDecision.dataset.conflictId=String(row.id);decision.append(decisionSelect,noteInput,saveDecision);if(row.resolution==="keep_d1"||row.resolution==="keep_firebase"){const apply=document.createElement("button");apply.type="button";apply.className="secondary progress-recovery-apply";apply.textContent=row.resolution==="keep_d1"?"অনুমোদন করে Firebase-এ প্রয়োগ":"Firebase তথ্য রেখে নিষ্পত্তি";apply.dataset.conflictId=String(row.id);apply.dataset.resolution=String(row.resolution);decision.append(apply)}if(row.resolution){const saved=document.createElement("small");saved.className="progress-recovery-resolution-state";saved.textContent="সিদ্ধান্ত সংরক্ষিত: "+({keep_firebase:"Firebase রাখুন",keep_d1:"D1 রাখুন",needs_investigation:"আরও তদন্ত"}[row.resolution]||row.resolution);decision.append(saved)}item.append(decision);
    if(!row.reviewedAt){const review=document.createElement("button");review.type="button";review.className="secondary progress-recovery-review";review.textContent="পর্যালোচনা সম্পন্ন";review.dataset.conflictId=String(row.id);item.append(review)}
    conflictBox.append(item)
   });
  }
 }catch(error){if(status)status.textContent="Recovery status পাওয়া যায়নি: "+(error.message||error);ids.forEach(id=>{const node=$("#"+id);if(node)node.textContent="—"})}
 finally{if(refresh)refresh.disabled=false}
}
$("#refreshProgressRecovery")?.addEventListener("click",loadProgressRecoveryStats);
$("#progressRecoveryConflictList")?.addEventListener("click",async event=>{
 const compareButton=event.target.closest("button.progress-recovery-compare[data-conflict-id]");
 if(compareButton){
  const container=compareButton.parentElement.querySelector("[data-comparison-for]");if(!container)return;
  if(!container.hidden){container.hidden=true;return}
  compareButton.disabled=true;compareButton.textContent="তথ্য আনা হচ্ছে…";
  try{
   const idToken=await user.getIdToken(),response=await fetch("https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/dashboard/progress-recovery/conflicts",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+idToken},body:JSON.stringify({action:"compare",id:compareButton.dataset.conflictId})}),data=await response.json().catch(()=>({}));
   if(!response.ok||!data.success)throw Error(data.message||"তুলনামূলক তথ্য পাওয়া যায়নি।");
   container.replaceChildren();const table=document.createElement("table");table.className="progress-recovery-compare-table";
   const header=document.createElement("tr");["তথ্য","Cloudflare D1","Firebase"].forEach(v=>{const th=document.createElement("th");th.textContent=v;header.append(th)});table.append(header);
   const labels={questionId:"প্রশ্ন ID",subjectId:"বিষয় ID",chapter:"অধ্যায়",topicId:"Topic ID",subtopicId:"Subtopic ID",selectedOption:"শিক্ষার্থীর উত্তর",correctOption:"সঠিক উত্তর",isCorrect:"উত্তর সঠিক?",attemptedAt:"উত্তরের সময়"};
   Object.entries(labels).forEach(([key,label])=>{const tr=document.createElement("tr"),th=document.createElement("th"),left=document.createElement("td"),right=document.createElement("td");th.textContent=label;const format=v=>v===true?"হ্যাঁ":v===false?"না":String(v??"—");left.textContent=format(data.d1?.[key]);right.textContent=format(data.firebase?.[key]);if(data.differences?.includes(key)){left.className="is-different";right.className="is-different"}tr.append(th,left,right);table.append(tr)});
   const note=document.createElement("p");note.textContent=data.firebase?"ভিন্ন তথ্যগুলো চিহ্নিত করা হয়েছে। এটি শুধু তুলনা—কোনো ডেটা পরিবর্তন হয়নি।":"Firebase-এ সংশ্লিষ্ট রেকর্ড পাওয়া যায়নি।";container.append(note,table);container.hidden=false;
  }catch(error){alert(error.message||"তুলনা ব্যর্থ হয়েছে।")}
  finally{compareButton.disabled=false;compareButton.textContent="দুই ডাটাবেসের তথ্য তুলনা"}
  return;
 }
 const applyButton=event.target.closest("button.progress-recovery-apply[data-conflict-id]");
 if(applyButton){
  const resolution=String(applyButton.dataset.resolution||"");
  if(!["keep_d1","keep_firebase"].includes(resolution)){alert("আগে Firebase অথবা D1 রাখার সিদ্ধান্ত সংরক্ষণ করুন।");return}
  const actionLabel=resolution==="keep_d1"?"D1-এর তথ্য Firebase-এ প্রয়োগ":"Firebase-এর বর্তমান তথ্য রেখে Conflict নিষ্পত্তি";
  if(!confirm(actionLabel+" করবেন? "+(resolution==="keep_d1"?"Firebase-এর সংশ্লিষ্ট Attempt fields আপডেট হবে; D1-এর মূল রেকর্ড অক্ষত থাকবে।":"কোনো মূল ডেটা পরিবর্তন হবে না।")+" এই কাজটি Audit Log-এ সংরক্ষিত হবে।"))return;
  applyButton.disabled=true;applyButton.textContent="যাচাই ও প্রয়োগ হচ্ছে…";
  try{
   const idToken=await user.getIdToken(),base="https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/dashboard/progress-recovery/conflicts",compareResponse=await fetch(base,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+idToken},body:JSON.stringify({action:"compare",id:applyButton.dataset.conflictId})}),comparison=await compareResponse.json().catch(()=>({}));
   if(!compareResponse.ok||!comparison.success||!comparison.firebase)throw Error(comparison.message||"সর্বশেষ Firebase snapshot পাওয়া যায়নি; কোনো পরিবর্তন হয়নি।");
   const payload={action:"apply_resolution",id:applyButton.dataset.conflictId,confirm:true};
   if(resolution==="keep_d1")payload.expectedFirebase=comparison.firebase;
   const response=await fetch(base,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+idToken},body:JSON.stringify(payload)}),data=await response.json().catch(()=>({}));
   if(!response.ok||!data.success)throw Error(data.message||"নিষ্পত্তি সম্পন্ন হয়নি।");
   alert(data.message||"Conflict নিষ্পত্তি হয়েছে।");await loadProgressRecoveryStats();
  }catch(error){await loadProgressRecoveryStats().catch(()=>{});alert(error.message||"নিষ্পত্তি ব্যর্থ হয়েছে।");applyButton.disabled=false;applyButton.textContent=resolution==="keep_d1"?"আবার চেষ্টা করুন":"Firebase তথ্য রেখে নিষ্পত্তি"}
  return;
 }
 const auditButton=event.target.closest("button.progress-recovery-audit[data-conflict-id]");
 if(auditButton){
  const item=auditButton.closest(".progress-recovery-conflict-item"),panel=item?.querySelector(".progress-recovery-audit-panel");
  if(!panel)return;
  if(!panel.hidden){panel.hidden=true;return}
  auditButton.disabled=true;auditButton.textContent="Audit Log লোড হচ্ছে…";
  try{
   const idToken=await user.getIdToken(),response=await fetch("https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/dashboard/progress-recovery/conflicts",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+idToken},body:JSON.stringify({action:"history",id:auditButton.dataset.conflictId})}),data=await response.json().catch(()=>({}));
   if(!response.ok||!data.success)throw Error(data.message||"Audit Log পাওয়া যায়নি।");
   panel.replaceChildren();
   if(!data.rows?.length){const empty=document.createElement("small");empty.textContent="এখনো কোনো Apply Audit নেই।";panel.append(empty)}
   (data.rows||[]).forEach(entry=>{
    const record=document.createElement("section"),heading=document.createElement("strong"),meta=document.createElement("small"),status=document.createElement("small"),before=document.createElement("pre"),after=document.createElement("pre");
    record.className="progress-recovery-audit-record";heading.textContent=({keep_d1:"D1 → Firebase",keep_firebase:"Firebase রাখা"}[entry.decision]||entry.decision)+" · "+({completed:"সফল",started:"চলমান",failed:"ব্যর্থ",unknown:"ফল অনিশ্চিত — আবার তুলনা করুন"}[entry.status]||entry.status);
    meta.textContent="Actor: "+String(entry.actor_uid||"—")+" · "+new Intl.DateTimeFormat("bn-BD",{dateStyle:"medium",timeStyle:"short"}).format(new Date(Number(entry.created_at||0)))+(entry.completed_at?" · শেষ: "+new Intl.DateTimeFormat("bn-BD",{dateStyle:"medium",timeStyle:"short"}).format(new Date(Number(entry.completed_at))):"");
    status.textContent=entry.error?"ত্রুটি: "+String(entry.error).slice(0,500):"";
    before.textContent="Before: "+String(entry.before_json||"{}");after.textContent="After: "+String(entry.after_json||"{}");
    record.append(heading,meta,status,before,after);
    if(entry.status==="unknown"){
     const verify=document.createElement("button");verify.type="button";verify.textContent="Firebase ফল যাচাই";verify.className="progress-recovery-verify-unknown";
     verify.addEventListener("click",async()=>{
      if(!confirm("শুধু Firebase-এর বর্তমান তথ্য যাচাই করবেন? মূল Attempt পরিবর্তন হবে না।"))return;
      verify.disabled=true;verify.textContent="যাচাই হচ্ছে…";
      try{
       const token=await user.getIdToken(),response=await fetch("https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/dashboard/progress-recovery/conflicts",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify({action:"verify_unknown",id:auditButton.dataset.conflictId})}),result=await response.json().catch(()=>({}));
       alert(result.message||(response.ok&&result.success?"যাচাই সম্পন্ন।":"যাচাই করা যায়নি।"));
       if(response.ok&&result.success){await loadProgressRecoveryStats();if(item.isConnected){panel.hidden=true;auditButton.click();}}
      }catch(error){alert(error.message||"যাচাই ব্যর্থ হয়েছে।");}
      finally{verify.disabled=false;verify.textContent="Firebase ফল যাচাই";}
     });record.append(verify);
    }
    panel.append(record);
   });
   panel.hidden=false;
  }catch(error){alert(error.message||"Audit Log লোড হয়নি।")}
  finally{auditButton.disabled=false;auditButton.textContent="সম্পূর্ণ Audit Log"}
  return;
 }
 const saveDecision=event.target.closest("button.progress-recovery-save-resolution[data-conflict-id]");
 if(saveDecision){
  const item=saveDecision.closest(".progress-recovery-conflict-item"),choice=item?.querySelector(".progress-recovery-resolution")?.value,note=item?.querySelector(".progress-recovery-resolution-note")?.value||"";
  if(!choice){alert("একটি সিদ্ধান্ত নির্বাচন করুন।");return}
  const labels={keep_firebase:"Firebase-এর তথ্য রাখব",keep_d1:"Cloudflare D1-এর তথ্য রাখব",needs_investigation:"আরও তদন্ত প্রয়োজন"};
  if(!confirm(labels[choice]+"—এই সিদ্ধান্তটি শুধু audit record হিসেবে সংরক্ষণ হবে। কোনো Firebase বা D1 মূল ডেটা পরিবর্তন/মুছে ফেলা হবে না।"))return;
  saveDecision.disabled=true;saveDecision.textContent="সংরক্ষণ হচ্ছে…";
  try{
   const idToken=await user.getIdToken(),response=await fetch("https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/dashboard/progress-recovery/conflicts",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+idToken},body:JSON.stringify({action:"resolve",id:saveDecision.dataset.conflictId,resolution:choice,note})}),data=await response.json().catch(()=>({}));
   if(!response.ok||!data.success)throw Error(data.message||"সিদ্ধান্ত সংরক্ষণ হয়নি।");await loadProgressRecoveryStats();
  }catch(error){alert(error.message||"সিদ্ধান্ত সংরক্ষণ করা যায়নি।");saveDecision.disabled=false;saveDecision.textContent="আবার চেষ্টা করুন"}
  return;
 }
 const reviewButton=event.target.closest("button.progress-recovery-review[data-conflict-id]");if(!reviewButton)return;
 if(!confirm("এই Conflict-টি শুধু পর্যালোচিত হিসেবে চিহ্নিত করবেন? কোনো Firebase বা D1 রেকর্ড পরিবর্তন/মুছে ফেলা হবে না।"))return;
 reviewButton.disabled=true;reviewButton.textContent="সংরক্ষণ হচ্ছে…";
 try{
  const idToken=await user.getIdToken(),response=await fetch("https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/dashboard/progress-recovery/conflicts",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+idToken},body:JSON.stringify({action:"review",id:reviewButton.dataset.conflictId})}),data=await response.json().catch(()=>({}));
  if(!response.ok||!data.success)throw Error(data.message||"Review status সংরক্ষণ হয়নি।");await loadProgressRecoveryStats();
 }catch(error){alert(error.message||"Review status সংরক্ষণ করা যায়নি।");reviewButton.disabled=false;reviewButton.textContent="পর্যালোচনা সম্পন্ন"}
});

async function loadAdminOverview(){
 const ids=["dashPublishedQuestions","dashDraftQuestions","dashReviewQuestions","dashPublishedTests","dashDraftTests","dashPublishedCirculars","dashDraftCirculars","dashPublishedNotices","dashDraftNotices","dashSubjects","dashChapters","dashStudents"];
 const stamp=$("#dashboardUpdatedAt"),refresh=$("#refreshDashboard");
 if(refresh)refresh.disabled=true;
 if(stamp)stamp.textContent="নির্ধারিত সোর্স থেকে সর্বশেষ তথ্য আনা হচ্ছে…";
 ids.forEach(id=>{const n=$("#"+id);if(n)n.textContent="…"});
 const values=Object.fromEntries(ids.map(id=>[id,null]));
 try{
  const stats=await dashboardStatsApi();
  Object.assign(values,stats);
  ids.forEach(id=>{const n=$("#"+id);if(n)n.textContent=values[id]===null||values[id]===undefined?"—":Number(values[id]).toLocaleString("bn-BD")});
  const pendingIds=["dashDraftQuestions","dashReviewQuestions","dashDraftTests","dashDraftCirculars","dashDraftNotices"],pendingNode=$("#dashPending");
  if(pendingNode)pendingNode.textContent=pendingIds.every(id=>values[id]!==null&&values[id]!==undefined)?pendingIds.reduce((sum,id)=>sum+Number(values[id]),0).toLocaleString("bn-BD"):"—";
  const missing=ids.filter(id=>values[id]===null||values[id]===undefined).length,unavailable=stats.unavailable||[];
  if(stamp)stamp.textContent=(missing?"আংশিক তথ্য · "+missing+"টি হিসাব অনুপলব্ধ":"সব হিসাব আপডেট হয়েছে")+" · উৎস: "+(stats.sourceLabel||"GitHub · Firebase Authentication · Firebase/D1 Mirror")+(unavailable.length?" · অনুপলব্ধ: "+unavailable.join(", "):"")+" · সর্বশেষ: "+new Intl.DateTimeFormat("bn-BD",{dateStyle:"medium",timeStyle:"short"}).format(new Date());
 }catch(e){
  ids.forEach(id=>{const n=$("#"+id);if(n)n.textContent="—"});
  if(stamp)stamp.textContent="Dashboard statistics পাওয়া যায়নি: "+(e.message||e)+" · সর্বশেষ: "+new Intl.DateTimeFormat("bn-BD",{dateStyle:"medium",timeStyle:"short"}).format(new Date());
 }finally{if(refresh)refresh.disabled=false;loadProgressRecoveryStats()}
}

$("#refreshDashboard")?.addEventListener("click",loadAdminOverview);
function reportCard(label,value,description){
 return '<article class="overview-card report-card"><div><small>'+esc(label)+'</small><h3>'+(value===null?"—":Number(value).toLocaleString("bn-BD"))+'</h3><p>'+esc(description)+'</p></div></article>';
}
async function reportCount(query,label){
 try{return await firestoreCount(query)}
 catch(e){console.warn("Report count unavailable: "+label,e);return null}
}
async function loadAdminReports(){
 const status=$("#reportStatus"),cards=$("#reportCards"),questions=$("#questionReport"),progress=$("#questionReportSummary");
 if(!status||!cards||!questions)return;
 status.textContent="প্রকৃত তথ্য গণনা করা হচ্ছে…";cards.innerHTML="";questions.innerHTML="";if(progress){progress.hidden=true;progress.innerHTML=""}
 const tasks=[
  ["students",()=>studentApi({action:"list"}).then(x=>x.students.length)],
  ["publishedQuestions",()=>reportCount(db.collection("questions").where("status","==","published"),"published questions")],
  ["draftQuestions",()=>reportCount(db.collection("questions").where("status","==","draft"),"draft questions")],
  ["reviewQuestions",()=>reportCount(db.collection("questions").where("status","==","review"),"review questions")],
  ["publishedTests",()=>reportCount(db.collection("modelTests").where("status","==","published"),"published tests")],
  ["draftTests",()=>reportCount(db.collection("modelTests").where("status","==","draft"),"draft tests")],
  ["publishedCirculars",()=>reportCount(db.collection("jobCirculars").where("status","==","published"),"published circulars")],
  ["draftCirculars",()=>reportCount(db.collection("jobCirculars").where("status","==","draft"),"draft circulars")],
  ["publishedNotices",()=>reportCount(db.collection("notices").where("status","==","published"),"published notices")],
  ["draftNotices",()=>reportCount(db.collection("notices").where("status","==","draft"),"draft notices")],
  ["subjects",()=>reportCount(db.collection("subjects"),"subjects")],
  ["chapters",()=>reportCount(db.collectionGroup("chapters"),"chapters")]
 ];
 const results=await Promise.all(tasks.map(async([key,run])=>{try{return [key,await run()]}catch(e){console.warn("Report metric unavailable: "+key,e);return [key,null]}}));
 const data=Object.fromEntries(results),failed=results.filter(([,v])=>v===null).length;
 cards.innerHTML=
  reportCard("শিক্ষার্থী",data.students,"Student API-এর প্রথম ১০০টি অ্যাকাউন্ট")+
  reportCard("প্রকাশিত মডেল টেস্ট",data.publishedTests,"শিক্ষার্থীদের জন্য দৃশ্যমান")+
  reportCard("খসড়া মডেল টেস্ট",data.draftTests,"প্রকাশের অপেক্ষায়")+
  reportCard("প্রকাশিত চাকরির বিজ্ঞপ্তি",data.publishedCirculars,"শিক্ষার্থী পোর্টালে দৃশ্যমান")+
  reportCard("খসড়া চাকরির বিজ্ঞপ্তি",data.draftCirculars,"সম্পাদনা বা প্রকাশের অপেক্ষায়")+
  reportCard("প্রকাশিত নোটিশ",data.publishedNotices,"শিক্ষার্থী পোর্টালে দৃশ্যমান")+
  reportCard("খসড়া নোটিশ",data.draftNotices,"প্রকাশের অপেক্ষায়")+
  reportCard("মোট বিষয়",data.subjects,"বিষয় মাস্টার তালিকা")+
  reportCard("মোট অধ্যায়",data.chapters,"সব বিষয়ের অধ্যায়");
 questions.innerHTML=
  reportCard("প্রকাশিত প্রশ্ন",data.publishedQuestions,"Question Bank-এ প্রকাশিত")+
  reportCard("খসড়া প্রশ্ন",data.draftQuestions,"এখনো প্রকাশিত নয়")+
  reportCard("পর্যালোচনাধীন প্রশ্ন",data.reviewQuestions,"Admin review প্রয়োজন");
 const qValues=[data.publishedQuestions,data.draftQuestions,data.reviewQuestions];
 if(progress&&qValues.every(v=>v!==null)){
  const total=qValues.reduce((a,b)=>a+b,0);
  const rows=[["প্রকাশিত",qValues[0],"published"],["খসড়া",qValues[1],"draft"],["পর্যালোচনাধীন",qValues[2],"review"]];
  progress.innerHTML='<div class="report-progress-title"><b>মোট প্রশ্ন: '+total.toLocaleString("bn-BD")+'</b><span>অবস্থাভিত্তিক বণ্টন</span></div>'+rows.map(([label,value,kind])=>'<div class="report-progress-row"><div><span>'+label+'</span><b>'+value.toLocaleString("bn-BD")+' · '+(total?Math.round(value/total*100):0)+'%</b></div><div class="report-progress-track"><i class="'+kind+'" style="width:'+(total?value/total*100:0)+'%"></i></div></div>').join("");
  progress.hidden=false;
 }
 const stamp=new Intl.DateTimeFormat("bn-BD",{dateStyle:"medium",timeStyle:"short"}).format(new Date());
 status.textContent=(failed?"আংশিক রিপোর্ট · "+failed+"টি তথ্য আনা যায়নি":"সব রিপোর্ট সফলভাবে আপডেট হয়েছে")+" · সর্বশেষ: "+stamp;
}
$("#refreshReports")?.addEventListener("click",loadAdminReports);


const ADMIN_ROLE_API="https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/roles";
async function adminRoleApi(payload){const idToken=await user.getIdToken(),r=await fetch(ADMIN_ROLE_API,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+idToken},body:JSON.stringify(payload)}),d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw Error(d.message||"অনুরোধ সম্পন্ন হয়নি।");return d}
async function loadAdminRoles(){const box=$("#adminRoleList"),status=$("#adminRoleStatus");box.textContent="তালিকা লোড হচ্ছে…";try{const d=await adminRoleApi({action:"list"});status.textContent=d.admins.length+"টি প্রশাসক অ্যাকাউন্ট";box.innerHTML=d.admins.length?'<div class="preview"><table><thead><tr><th>নাম</th><th>ইমেইল</th><th>বর্তমান দায়িত্ব</th><th>পরিবর্তন</th></tr></thead><tbody>'+d.admins.map(x=>'<tr><td>'+esc(x.displayName||"—")+'</td><td>'+esc(x.email)+'</td><td>'+esc(({super_admin:"Super Admin",admin:"Admin",question_editor:"Question Editor",moderator:"Moderator",unassigned:"দায়িত্ব নির্ধারিত নয়"})[x.role]||x.role)+'</td><td><select data-admin-role="'+esc(x.uid)+'"><option value="super_admin" '+(x.role==="super_admin"?"selected":"")+'>Super Admin</option><option value="admin" '+(x.role==="admin"?"selected":"")+'>Admin</option><option value="question_editor" '+(x.role==="question_editor"?"selected":"")+'>Question Editor</option><option value="moderator" '+(x.role==="moderator"?"selected":"")+'>Moderator</option></select><button type="button" class="secondary" data-save-admin-role="'+esc(x.uid)+'">সংরক্ষণ</button></td></tr>').join("")+'</tbody></table></div>':'<div class="empty">কোনো প্রশাসক অ্যাকাউন্ট পাওয়া যায়নি।';box.querySelectorAll("[data-save-admin-role]").forEach(b=>b.onclick=async()=>{const uid=b.dataset.saveAdminRole,role=box.querySelector('[data-admin-role="'+uid+'"]').value;b.disabled=true;try{await adminRoleApi({action:"set",uid,role});status.textContent="দায়িত্ব সংরক্ষিত হয়েছে। ব্যবহারকারীকে sign out করে আবার sign in করতে হবে।";await loadAdminRoles()}catch(e){status.textContent=e.message;b.disabled=false}})}catch(e){status.textContent=e.message;box.innerHTML='<div class="empty">প্রশাসক তালিকা আনা যায়নি।</div>'}}
$("#refreshAdminRoles")?.addEventListener("click",loadAdminRoles);


const PAYMENT_API="https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/payments";
async function paymentApi(payload){const r=await fetch(PAYMENT_API,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify(payload)}),d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw Error(d.message||"পেমেন্ট অনুরোধ ব্যর্থ হয়েছে।");return d}
async function loadPayments(){const box=$("#manualPaymentList"),status=$("#paymentAdminStatus");if(!box)return;box.textContent="পেমেন্ট তালিকা লোড হচ্ছে…";try{const cfg=await paymentApi({action:"settings_get"});$("#paymentPlansJson").value=JSON.stringify(cfg.settings.plans||[],null,2);$("#paymentAccountsJson").value=JSON.stringify(cfg.settings.accounts||[],null,2);$("#featurePolicyJson").value=JSON.stringify(cfg.settings.featurePolicy||{dailyMcqLimit:20,freeTestIds:[],freePapersEnabled:true,adsEnabled:true,premiumCoursesEnabled:false},null,2);const d=await paymentApi({action:"list"});status.textContent=d.payments.length+"টি পেমেন্ট রেকর্ড";box.innerHTML=d.payments.length?'<div class="preview"><table><thead><tr><th>শিক্ষার্থী</th><th>মাধ্যম</th><th>প্রেরক</th><th>TrxID</th><th>পরিমাণ</th><th>Plan</th><th>অবস্থা</th><th>সিদ্ধান্ত</th></tr></thead><tbody>'+d.payments.map(p=>'<tr><td>'+esc(p.email||p.uid)+'</td><td>'+esc(p.method)+'</td><td>'+esc(p.sender)+'</td><td>'+esc(p.transactionId)+'</td><td>৳'+esc(p.amount)+'</td><td>'+esc(p.planId)+'</td><td>'+esc(({pending:"অপেক্ষমাণ",approved:"অনুমোদিত",rejected:"বাতিল"})[p.status]||p.status)+'</td><td>'+(p.status==="pending"?'<button class="primary" data-payment-action="approved" data-payment-id="'+esc(p.id)+'">Approve</button> <button class="secondary" data-payment-action="rejected" data-payment-id="'+esc(p.id)+'">Reject</button>':'—')+'</td></tr>').join("")+'</tbody></table></div>':'<div class="empty">এখনো কোনো পেমেন্ট জমা হয়নি।</div>';box.querySelectorAll("[data-payment-action]").forEach(b=>b.onclick=async()=>{if(!confirm(b.dataset.paymentAction==="approved"?"পেমেন্ট যাচাই করে অনুমোদন নিশ্চিত করবেন?":"পেমেন্ট বাতিল নিশ্চিত করবেন?"))return;b.disabled=true;try{await paymentApi({action:"decision",id:b.dataset.paymentId,decision:b.dataset.paymentAction});status.textContent="সিদ্ধান্ত সংরক্ষিত হয়েছে।";await loadPayments()}catch(e){status.textContent=e.message;b.disabled=false}})}catch(e){status.textContent=e.message;box.innerHTML='<div class="empty">পেমেন্ট তালিকা লোড করা যায়নি।</div>'}}
$("#refreshPayments")?.addEventListener("click",loadPayments);
$("#savePaymentSettings")?.addEventListener("click",async()=>{const status=$("#paymentSettingsStatus"),button=$("#savePaymentSettings");button.disabled=true;try{const plans=JSON.parse($("#paymentPlansJson").value||"[]"),accounts=JSON.parse($("#paymentAccountsJson").value||"[]"),featurePolicy=JSON.parse($("#featurePolicyJson").value||"{}");if(!Array.isArray(plans)||!Array.isArray(accounts)||!featurePolicy||typeof featurePolicy!=="object"||Array.isArray(featurePolicy))throw Error("Plans ও Accounts array এবং Feature Policy JSON object হতে হবে।");await paymentApi({action:"settings_set",plans,accounts,featurePolicy});status.textContent="পেমেন্ট ও Free/Premium Feature Policy সংরক্ষিত হয়েছে।"}catch(e){status.textContent=e.message}finally{button.disabled=false}});



const BANGLA_TOPIC_REVIEW_API="https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/bangla-topic-review";
let banglaTopicReviewRecords=[],banglaTopicReviewLoading=false;
async function banglaTopicReviewApi(payload){
 const response=await fetch(BANGLA_TOPIC_REVIEW_API,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify(payload)});
 const raw=await response.text();let data={};try{data=JSON.parse(raw)}catch{}
 if(!response.ok||!data.success)throw Error(data.message||("HTTP "+response.status));
 return data;
}
function banglaReviewStatusLabel(status){
 return ({pending_human:"অপেক্ষমাণ",human_confirmed:"প্রার্থী নিশ্চিত",human_rejected:"প্রার্থী বাতিল",needs_more_review:"আরও যাচাই দরকার"})[status]||"অপেক্ষমাণ";
}
function banglaReviewOptionRows(sourceOptions,candidateOptions){
 const pairs=[["ক","A"],["খ","B"],["গ","C"],["ঘ","D"]];
 return pairs.map(([bn,key])=>{
  const source=String(sourceOptions?.[bn]||""),candidate=String(candidateOptions?.[key]||""),same=source.normalize("NFKC").replace(/\s+/g," ").trim()===candidate.normalize("NFKC").replace(/\s+/g," ").trim();
  return '<div class="bangla-review-option '+(same?"same":"different")+'"><b>'+bn+'</b><span>'+esc(source||"—")+'</span><span class="bangla-review-arrow">→</span><span>'+esc(candidate||"—")+'</span></div>';
 }).join("");
}
function renderBanglaTopicReviewCard(item){
 const source=item.source||{},candidates=[item.candidate,...(item.candidates||[])].filter(Boolean),assessment=item.reviewAssessment||{},human=assessment.humanReview||{};
 const sourceExam=(source.questionAndOptions||"").match(/\[([^\]]+)\]/)?.[1]||"পরীক্ষার নাম নেই";
 const sourceAnswer=source.answer||"উল্লেখ নেই",status=item.reviewStatus||"pending_human",reviewed=!!human.reviewedAt;
 const recommended=human.candidateId||assessment.recommendedCandidateId||candidates[0]?.id||"";
 const candidateHtml=candidates.map((c,i)=>{
  const exam=c.examHistory?.[0]?.examName||c.sourceMetadata?.sourceExamTitle||"পরীক্ষার তথ্য নেই";
  const answer={A:"ক",B:"খ",C:"গ",D:"ঘ"}[c.answer]||c.answer||"—";
  return '<label class="bangla-candidate"><div class="bangla-candidate-head"><input type="radio" name="candidate-'+esc(item.reviewId)+'" value="'+esc(c.id)+'" '+(c.id===recommended?"checked":"")+(reviewed?' disabled':'')+'><strong>Candidate '+(i+1)+'</strong><span>'+esc(exam)+'</span></div><div class="bangla-candidate-question">'+esc(c.question||"")+'</div><div class="bangla-candidate-meta"><span>উত্তর: <b>'+esc(answer)+'</b></span><span>ID: <code>'+esc(c.id||"")+'</code></span></div><div class="bangla-review-options-head"><span>PDF অপশন</span><span>Canonical অপশন</span></div>'+banglaReviewOptionRows(source.options,c.options)+'<details><summary>Canonical ব্যাখ্যা দেখুন</summary><p>'+esc(c.explanation||"ব্যাখ্যা নেই")+'</p></details></label>';
 }).join("");
 const humanNote=human.note||"";
 return '<article class="bangla-review-card" data-bangla-review-card="'+esc(item.reviewId)+'">'+
 '<div class="bangla-review-card-head"><div><span class="tag">'+esc(item.reason==="multiple_canonical_candidates_for_same_question_text"?"একাধিক Candidate":"অপশন / উত্তর অমিল")+'</span><h3>'+esc(item.reviewId)+' · প্রশ্ন '+esc(String(source.questionNumber||"—"))+'</h3><p>'+esc(sourceExam)+' · পৃষ্ঠা '+esc(String(source.page||"—"))+' · '+esc(source.topic||"টপিক অনির্দিষ্ট")+'</p></div><span class="bangla-review-status">'+esc(banglaReviewStatusLabel(status))+'</span></div>'+
 '<div class="bangla-review-source"><strong>PDF-এর মূল প্রশ্ন</strong><p>'+esc(source.questionAndOptions||"")+'</p><p><b>উত্তর:</b> '+esc(sourceAnswer)+' <span>·</span> <b>অধ্যায়:</b> '+esc(source.chapter||"—")+'</p><details><summary>PDF ব্যাখ্যা</summary><p>'+esc(source.explanation||"ব্যাখ্যা নেই")+'</p></details></div>'+
 '<div class="bangla-candidate-list"><strong>Canonical Candidate তুলনা</strong>'+candidateHtml+'</div>'+
 '<p class="bangla-review-evidence"><b>স্বয়ংক্রিয় প্রাথমিক পর্যবেক্ষণ:</b> '+esc(assessment.evidence||"মানবীয় তুলনা প্রয়োজন")+'</p>'+
 '<label class="bangla-review-note">যাচাই নোট<textarea rows="2" data-bangla-note placeholder="কেন এই Candidate সঠিক/ভুল, সংক্ষেপে লিখুন"'+(reviewed?' disabled':'')+'>'+esc(humanNote)+'</textarea></label>'+
 (reviewed?'<button type="button" class="secondary" data-bangla-edit>সিদ্ধান্ত সম্পাদনা</button>':'')+
 '<div class="bangla-review-actions"'+(reviewed?' hidden':'')+'><button type="button" class="primary" data-bangla-decision="confirmed">নির্বাচিত Candidate নিশ্চিত</button><button type="button" class="secondary" data-bangla-decision="rejected">Candidate বাতিল</button><button type="button" class="secondary" data-bangla-decision="needs_more_review">আরও যাচাই দরকার</button></div>'+
 '<p class="bangla-review-footnote">'+(human.reviewedAt?"শেষ সিদ্ধান্ত: "+esc(new Date(human.reviewedAt).toLocaleString("bn-BD"))+" · "+esc(human.reviewedBy||""):"এখনো মানবীয় সিদ্ধান্ত হয়নি")+'</p></article>';
}
function renderBanglaTopicReviewList(){
 const list=$("#banglaTopicReviewList"),query=clean($("#banglaReviewSearch")?.value).toLocaleLowerCase(),filter=$("#banglaReviewStatusFilter")?.value||"all";
 const rows=banglaTopicReviewRecords.filter(item=>{
  const status=item.reviewStatus||"pending_human",source=item.source||{},hay=[item.reviewId,source.questionAndOptions,source.topic,source.chapter,...[item.candidate,...(item.candidates||[])].filter(Boolean).flatMap(c=>[c.question,c.id,...(c.examHistory||[]).map(x=>x.examName)])].join(" ").toLocaleLowerCase();
  return (filter==="all"||status===filter)&&(!query||hay.includes(query));
 });
 list.innerHTML=rows.map(renderBanglaTopicReviewCard).join("")||'<div class="empty">এই ফিল্টারে কোনো রিভিউ আইটেম পাওয়া যায়নি।</div>';
 list.querySelectorAll("[data-bangla-edit]").forEach(button=>button.addEventListener("click",()=>{
  const card=button.closest("[data-bangla-review-card]");if(!card)return;
  card.querySelectorAll('input[type="radio"],[data-bangla-note]').forEach(control=>control.disabled=false);
  const actions=card.querySelector(".bangla-review-actions");if(actions)actions.hidden=false;
  button.hidden=true;
  const note=card.querySelector("[data-bangla-note]");if(note)note.focus();
 }));
 list.querySelectorAll("[data-bangla-decision]").forEach(button=>button.addEventListener("click",async()=>{
  const card=button.closest("[data-bangla-review-card]"),reviewId=card?.dataset.banglaReviewCard,decision=button.dataset.banglaDecision;
  if(!card||!reviewId)return;
  const candidateId=card.querySelector('input[type="radio"]:checked')?.value||"";
  if(decision==="confirmed"&&!candidateId){$("#banglaTopicReviewStatus").textContent="নিশ্চিত করার আগে একটি Candidate নির্বাচন করুন।";return}
  const labels={confirmed:"নির্বাচিত Candidate-কে মানবীয়ভাবে নিশ্চিত",rejected:"Candidate বাতিল",needs_more_review:"আরও যাচাই প্রয়োজন"};
  if(!confirm(labels[decision]+" হিসেবে GitHub-এ সংরক্ষণ করবেন? এতে MCQ বা Catalog বদলাবে না।"))return;
  const note=card.querySelector("[data-bangla-note]")?.value||"";
  button.disabled=true;const old=button.textContent;button.textContent="সংরক্ষণ হচ্ছে…";
  card.querySelectorAll("button").forEach(x=>x.disabled=true);
  try{
   const result=await banglaTopicReviewApi({action:"decideBanglaTopicCandidate",reviewId,decision,candidateId,note});
   $("#banglaTopicReviewStatus").textContent="সিদ্ধান্ত GitHub-এ সংরক্ষিত: "+reviewId+" · "+banglaReviewStatusLabel(result.reviewStatus)+"। মূল MCQ ও Topic Mapping অপরিবর্তিত।";
   await loadBanglaTopicReview();
  }catch(error){
   $("#banglaTopicReviewStatus").textContent="সংরক্ষণ ব্যর্থ: "+error.message;
   card.querySelectorAll("button").forEach(x=>x.disabled=false);button.textContent=old;
  }
 }));
}
async function loadBanglaTopicReview(){
 if(banglaTopicReviewLoading)return;
 const status=$("#banglaTopicReviewStatus");banglaTopicReviewLoading=true;status.textContent="GitHub থেকে বাংলা রিভিউ তালিকা আনা হচ্ছে…";
 try{
  const data=await banglaTopicReviewApi({action:"listBanglaTopicCandidates"});
  banglaTopicReviewRecords=Array.isArray(data.records)?data.records:[];
  const summary=data.summary||{},bn=n=>Number(n||0).toLocaleString("bn-BD");
  $("#banglaReviewTotal").textContent=bn(summary.total);$("#banglaReviewPending").textContent=bn(summary.pending);$("#banglaReviewConfirmed").textContent=bn(summary.confirmed);$("#banglaReviewOther").textContent=bn(Number(summary.rejected||0)+Number(summary.needsMoreReview||0));
  const published=Number(summary.published||0),publishButton=$("#publishBanglaConfirmed");
  if(publishButton){
   publishButton.disabled=Number(summary.confirmed||0)!==28||published>=28;
   publishButton.textContent=published>=28?"২৮টি ম্যাপিং প্রকাশিত":"২৮টি Confirmed ম্যাপিং প্রকাশ করুন";
  }
  $("#banglaPublishProgress").textContent="প্রকাশিত "+bn(published)+" / ২৮টি · Confirmed "+bn(summary.confirmed||0)+"টি";
  status.textContent=bn(summary.total)+"টি Candidate review · GitHub Main থেকে সরাসরি পড়া হয়েছে · সিদ্ধান্ত GitHub-এ সংরক্ষিত।";
  renderBanglaTopicReviewList();
 }catch(error){status.textContent="বাংলা রিভিউ তালিকা লোড হয়নি: "+error.message;$("#banglaTopicReviewList").innerHTML='<div class="empty">Worker deploy হওয়ার পর আবার রিফ্রেশ করুন।</div>'}
 finally{banglaTopicReviewLoading=false}
}
$("#refreshBanglaTopicReview")?.addEventListener("click",loadBanglaTopicReview);
$("#publishBanglaConfirmed")?.addEventListener("click",async()=>{
 const confirmed=banglaTopicReviewRecords.filter(item=>item.reviewStatus==="human_confirmed"&&item.reviewAssessment?.humanReview?.decision==="confirmed");
 if(confirmed.length!==28){$("#banglaPublishProgress").textContent="সব ২৮টি Candidate Confirmed না হওয়া পর্যন্ত প্রকাশ করা যাবে না।";return}
 if(!confirm("২৮টি Confirmed Candidate শিক্ষার্থীদের জন্য প্রকাশ করবেন? প্রশ্ন, অপশন, উত্তর ও ব্যাখ্যার কোনো লেখা পরিবর্তন হবে না।"))return;
 const button=$("#publishBanglaConfirmed"),old=button.textContent;
 button.disabled=true;button.textContent="প্রকাশ হচ্ছে…";$("#banglaPublishProgress").textContent="GitHub Catalog Mapping ও Published Status সংরক্ষণ হচ্ছে…";
 try{
  const result=await banglaTopicReviewApi({action:"publishConfirmedBanglaTopicCandidates"});
  $("#banglaPublishProgress").textContent="প্রকাশ সম্পন্ন: "+Number(result.published||0).toLocaleString("bn-BD")+"টি · নতুন Catalog Mapping "+Number(result.addedToCatalog||0).toLocaleString("bn-BD")+"টি · আগে যুক্ত ছিল "+Number(result.alreadyMapped||0).toLocaleString("bn-BD")+"টি।";
  $("#banglaTopicReviewStatus").textContent="২৮টি Confirmed বাংলা Candidate GitHub Main-এ Published হয়েছে। মূল MCQ, অপশন, উত্তর ও ব্যাখ্যা অপরিবর্তিত।";
  await loadBanglaTopicReview();
 }catch(error){
  $("#banglaPublishProgress").textContent="প্রকাশ সম্পন্ন হয়নি: "+error.message;
  button.disabled=false;button.textContent=old;
 }
});
$("#banglaReviewSearch")?.addEventListener("input",renderBanglaTopicReviewList);
$("#banglaReviewStatusFilter")?.addEventListener("change",renderBanglaTopicReviewList);

const UNIVERSAL_REVIEW_API="https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/universal-review";
let universalDraftItems=[],universalDraftFiltered=[],universalDraftLoading=false,universalDraftTotal=0,universalDraftPage=0;
function universalDraftMeta(item){
 const q=item.payload||{},source=q.sourceMetadata||{},history=Array.isArray(q.examHistory)?q.examHistory:[];
 const subject=String(source.sourceSubjectBn||q.subjectBn||q.subject||q.subjectId||"").trim(),exams=[],years=[],sets=[];
 history.forEach(h=>{const e=h.exam||{},name=String(e.title||h.examTitle||h.examName||h.examSlug||"").trim(),year=String(e.year||h.year||h.examYear||"").trim(),date=String(e.date||h.date||h.examDate||"").trim(),set=String(e.set||e.set_code||h.set||h.setCode||h.set_code||"").trim();if(name)exams.push(name);if(year)years.push(year);else if(date&&/^\\d{4}/.test(date))years.push(date.slice(0,4));if(set)sets.push(set)});
 return {subject,exams:[...new Set(exams)],years:[...new Set(years)],sets:[...new Set(sets)]};
}
function fillUniversalDraftFilters(){
 const defs=[["#universalDraftSubjectFilter",new Set(universalDraftItems.map(x=>universalDraftMeta(x).subject).filter(Boolean)),"সব বিষয়"],["#universalDraftExamFilter",new Set(universalDraftItems.flatMap(x=>universalDraftMeta(x).exams)),"সব পরীক্ষা"],["#universalDraftYearFilter",new Set(universalDraftItems.flatMap(x=>universalDraftMeta(x).years)),"সব সাল"],["#universalDraftSetFilter",new Set(universalDraftItems.flatMap(x=>universalDraftMeta(x).sets)),"সব সেট"]];
 defs.forEach(([selector,values,label])=>{const el=$(selector);if(!el)return;const old=el.value;el.innerHTML='<option value="">'+label+'</option>'+[...values].sort((a,b)=>a.localeCompare(b,"bn",{numeric:true})).map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join("");if([...el.options].some(o=>o.value===old))el.value=old});
}
function renderUniversalDraftPage(){
 const list=$("#universalDraftList"),status=$("#universalDraftStatus");if(!list)return;
 const subject=$("#universalDraftSubjectFilter")?.value||"",exam=$("#universalDraftExamFilter")?.value||"",year=$("#universalDraftYearFilter")?.value||"",set=$("#universalDraftSetFilter")?.value||"",term=($("#universalDraftSearch")?.value||"").trim().toLocaleLowerCase();
 universalDraftFiltered=universalDraftItems.filter(item=>{const q=item.payload||{},m=universalDraftMeta(item),text=String(q.question||q.questionText||"").toLocaleLowerCase();return (!subject||m.subject===subject)&&(!exam||m.exams.includes(exam))&&(!year||m.years.includes(year))&&(!set||m.sets.includes(set))&&(!term||text.includes(term))});
 const pages=Math.max(1,Math.ceil(universalDraftFiltered.length/50));universalDraftPage=Math.min(universalDraftPage,pages-1);const pageItems=universalDraftFiltered.slice(universalDraftPage*50,(universalDraftPage+1)*50);
 const cards=pageItems.map(item=>{const q=item.payload||{},o=q.options||{},history=Array.isArray(q.examHistory)?q.examHistory:[],source=q.sourceMetadata||{},examNames=history.slice(0,4).map(x=>x.exam?.title||x.examSlug||"BCS").join(" · "),answer=String(q.answer||""),valid=!!((String(q.question||q.questionText||"").trim()||(Array.isArray(q.questionImages)&&q.questionImages.some(image=>String(image||"").trim())))&&String(q.subjectId||"").trim()&&["A","B","C","D"].includes(answer)&&["A","B","C","D"].every(k=>String(o[k]||"").trim()));return '<article class="reviewitem" data-universal-draft="'+esc(item.id)+'"><div class="reviewquestionhead"><span class="tag">Draft</span><span>'+esc(source.sourceSubjectBn||q.subjectId||"বিষয় নেই")+'</span><span class="reviewvalidity">'+(valid?"প্রকাশের জন্য তথ্য সম্পূর্ণ":"তথ্য অসম্পূর্ণ")+'</span></div><h3>'+esc(q.question||q.questionText||((Array.isArray(q.questionImages)&&q.questionImages.length)?"ছবিতে প্রশ্ন":"প্রশ্ন নেই"))+'</h3><p>ক. '+esc(o.A||"")+' · খ. '+esc(o.B||"")+'</p><p>গ. '+esc(o.C||"")+' · ঘ. '+esc(o.D||"")+'</p><p><b>সঠিক উত্তর:</b> '+esc(({A:"ক",B:"খ",C:"গ",D:"ঘ"})[answer]||"নির্ধারিত নয়")+' · '+esc(q.explanation||"ব্যাখ্যা নেই")+'</p><p><b>পরীক্ষায় এসেছে:</b> '+history.length.toLocaleString("bn-BD")+' বার'+(examNames?" · "+esc(examNames):"")+'</p><p><b>উৎস:</b> '+esc(source.file||source.sourceFile||"BCS Dataset")+'</p><div class="actions"><button type="button" class="primary" data-universal-publish="'+esc(item.id)+'" '+(!valid?"disabled":"")+'>Publish করুন</button></div></article>'}).join("");
 list.innerHTML=cards||'<div class="empty">এই ফিল্টারে কোনো Universal Draft পাওয়া যায়নি।</div>';
 const pageButton=$("#publishUniversalDraftPage");if(pageButton){pageButton.disabled=!pageItems.length;pageButton.textContent="এই পৃষ্ঠার "+pageItems.length+"টি প্রকাশ করুন";pageButton.onclick=async()=>{if(!confirm("এই পৃষ্ঠার "+pageItems.length+"টি Universal Draft একে একে Published করবেন?"))return;pageButton.disabled=true;let done=0,failed=0;for(const item of pageItems){try{await universalReviewApi({action:"publishDraft",id:item.id});universalDraftItems=universalDraftItems.filter(x=>x.id!==item.id);done++}catch(error){failed++;status.textContent="অগ্রগতি "+done+" সফল · "+failed+" ব্যর্থ: "+error.message}pageButton.textContent="প্রকাশ হচ্ছে… "+(done+failed)+"/"+pageItems.length}universalDraftTotal=Math.max(0,universalDraftTotal-done);fillUniversalDraftFilters();renderUniversalDraftPage();status.textContent=done+"টি Universal Draft প্রকাশ হয়েছে"+(failed?" · "+failed+"টি ব্যর্থ":"")+"।"}}
 list.querySelectorAll("[data-universal-publish]").forEach(button=>button.onclick=async()=>{const id=button.dataset.universalPublish;if(!confirm("এই Universal DB প্রশ্নটি শিক্ষার্থীদের জন্য Published করবেন?"))return;button.disabled=true;button.textContent="প্রকাশ হচ্ছে…";try{await universalReviewApi({action:"publishDraft",id});universalDraftItems=universalDraftItems.filter(x=>x.id!==id);universalDraftTotal=Math.max(0,universalDraftTotal-1);fillUniversalDraftFilters();renderUniversalDraftPage();status.textContent="প্রশ্নটি Published হয়েছে।"}catch(error){status.textContent="প্রকাশ করা যায়নি: "+error.message;button.disabled=false;button.textContent="আবার চেষ্টা করুন"}});
 status.textContent="মোট "+universalDraftTotal.toLocaleString("bn-BD")+"টি Universal Draft · ফিল্টারে "+universalDraftFiltered.length.toLocaleString("bn-BD")+"টি · এই পৃষ্ঠায় "+pageItems.length+"টি দেখানো হচ্ছে।";
 $("#universalDraftPageStatus").textContent="পৃষ্ঠা "+(universalDraftPage+1)+" / "+pages+" · "+pageItems.length+"টি";$("#universalDraftPageStatusBottom").textContent="পৃষ্ঠা "+(universalDraftPage+1)+" / "+pages+" · "+pageItems.length+"টি";$("#universalDraftPrevPage").disabled=universalDraftPage===0;$("#universalDraftNextPage").disabled=universalDraftPage>=pages-1;
}
async function loadUniversalDrafts(reset=true){
 if(universalDraftLoading||!reset)return;universalDraftLoading=true;const previousItems=universalDraftItems;const previousGroups=universalReviewGroups;universalDraftItems=[];let loadedPage=0;
 const summary=$("#reviewFilterSummary");if(summary)summary.textContent="GitHub JSON থেকে Draft/Review প্রশ্ন লোড হচ্ছে…";
 try{
  let cursor=null,seen=new Set(),page=0,hasMore=false,forceMaster=false,expectedTotal=null,complete=false;
  for(let pass=0;pass<2&&!complete;pass++){
   cursor=null;seen=new Set();page=0;hasMore=false;expectedTotal=null;
   if(pass){forceMaster=true;universalDraftItems=[];loadedPage=0;if(summary)summary.textContent="প্রশ্নের সংখ্যা যাচাই করে Master JSON থেকে পুনরায় লোড হচ্ছে…";}
  do{
   const request={action:"listDrafts",limit:100,after:cursor,...(forceMaster?{forceMaster:true}:{})};let data;for(let attempt=0;attempt<4;attempt++){try{data=await universalReviewApi(request,{refreshToken:attempt>0});break}catch(error){if(attempt===3||(error.status&&![429,502,503,504].includes(error.status)))throw error;if(summary)summary.textContent="লোড হওয়া "+universalDraftItems.length+"টি প্রশ্ন রাখা হয়েছে · পরবর্তী অংশ আবার চেষ্টা করা হচ্ছে…";await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));}}const items=data.items||[];page++;loadedPage=page;universalDraftTotal=Number(data.total||0);if(!Number.isSafeInteger(universalDraftTotal)||universalDraftTotal<0)throw new Error("INVALID_DRAFT_TOTAL");
   if(expectedTotal===null)expectedTotal=universalDraftTotal;
   let previousId=cursor;
   for(const item of items){const id=String(item?.id||"");if(!id||seen.has(id)||(previousId!==null&&id<=previousId))throw new Error("DUPLICATE_OR_UNORDERED_DRAFT_ID");seen.add(id);universalDraftItems.push(item);previousId=id;}
   const next=data.nextCursor||null;if(next&&(next===cursor||!items.length||next!==previousId))throw new Error("INVALID_DRAFT_CURSOR");const done=!next;hasMore=!done;cursor=next;
   // Render each successful batch before requesting the next page.
  const groups=new Map();
  universalDraftItems.forEach(item=>{
   const p=item.payload||{},source=p.sourceMetadata||{},history=Array.isArray(p.examHistory)?p.examHistory:[],appearances=history.map(h=>{const e=h.exam||{},date=String(e.date||h.date||"");return{name:String(e.title||e.name||h.examTitle||h.examName||h.examSlug||"পরীক্ষার নাম নেই"),year:String(e.year||h.year||date.slice(0,4)||""),stage:String(e.stage||"প্রিলিমিনারি"),set:String(e.set||e.set_code||h.set||h.setCode||""),categoryId:String(e.categoryId||h.institutionId||"")}}),latest=appearances[appearances.length-1]||{name:"পরীক্ষার নাম নেই",year:"",stage:"",set:"",categoryId:"bcs"};
   const subject=String(source.sourceSubjectBn||p.subjectBn||p.subjectName||p.subject||p.subjectId||"বিষয় নেই"),q={status:item.status||"draft",subject,subjectId:String(p.subjectId||""),chapter:String(p.chapterName||p.chapter||""),topicId:String(p.topicId||""),subtopicId:String(p.subtopicId||""),questionText:String(p.question||p.questionText||""),options:p.options||{},questionImages:Array.isArray(p.questionImages)?p.questionImages:[],explanationImages:Array.isArray(p.explanationImages)?p.explanationImages:[],explanation:String(p.explanation||p.solve_note||""),difficulty:String(p.difficulty||"medium"),sourceMetadata:{...source,title:String(source.title||source.file||source.sourceFile||"Universal DB import"),rightsStatus:String(source.rightsStatus||"pending")},verificationStatus:String(p.verificationStatus||"pending")};
   const allAppearances=appearances.length?appearances:[latest],key=[latest.name,latest.year,latest.stage,latest.set].join("|").toLocaleLowerCase();
   if(!groups.has(key))groups.set(key,{key,title:latest.name,year:latest.year,stage:latest.stage,set:latest.set,category:latest.categoryId,items:[]});
   const hasQuestionImage=Array.isArray(p.questionImages)&&p.questionImages.some(image=>String(image||"").trim()),answer=String(p.answer||"").toUpperCase(),valid=!!((q.questionText.trim()||hasQuestionImage)&&q.subjectId.trim()&&["A","B","C","D"].includes(answer)&&["A","B","C","D"].every(k=>String(q.options[k]||"").trim()));
   groups.get(key).items.push({id:item.id,universalId:item.id,payload:p,q,answer,structurallyValid:valid,subjectFilterValue:subject,examFilterValues:allAppearances.map(x=>x.name).filter(Boolean),yearFilterValues:allAppearances.map(x=>x.year).filter(Boolean),setFilterValues:allAppearances.map(x=>x.set).filter(Boolean)});
  });
  universalReviewGroups=[...groups.values()];if($("#draftCount"))$("#draftCount").textContent=universalDraftTotal.toLocaleString("bn-BD");if($("#dashPending"))$("#dashPending").textContent=universalDraftTotal.toLocaleString("bn-BD");fillCombinedReviewFilters();reviewPage=0;renderReviewPage();
   if(done)break;
  }while(page<300);
   complete=!hasMore&&expectedTotal===universalDraftTotal&&seen.size===universalDraftTotal;
   if(!complete&&pass===1)throw new Error("DRAFT_COUNT_MISMATCH: লোড "+seen.size+" / প্রত্যাশিত "+universalDraftTotal);
  }
  await loadUniversalStatusSummary();
  const status=$("#reviewFilterSummary");if(status){const hasImages=value=>Array.isArray(value)&&value.some(image=>String(image||"").trim()),missingQuestion=universalDraftItems.filter(x=>{const p=x.payload||{};return !String(p.question||p.questionText||"").trim()&&!hasImages(p.questionImages)}).length,missingExplanation=universalDraftItems.filter(x=>{const p=x.payload||{};return !String(p.explanation||p.solve_note||"").trim()&&!hasImages(p.explanationImages)}).length,missingChapter=universalDraftItems.filter(x=>!String(x.payload?.chapterName||x.payload?.chapter||"").trim()).length,ready=universalDraftItems.filter(x=>{const p=x.payload||{},answer=String(p.answer||"").toUpperCase(),options=p.options||{};return !!((String(p.question||p.questionText||"").trim()||hasImages(p.questionImages))&&String(p.subjectId||"").trim()&&["A","B","C","D"].includes(answer)&&["A","B","C","D"].every(k=>String(options[k]||"").trim()))}).length;status.textContent=(hasMore?"আরও প্রশ্ন লোড হচ্ছে… · ":"")+status.textContent+" · GitHub JSON: "+universalDraftTotal.toLocaleString("bn-BD")+"টি · প্রকাশযোগ্য: "+ready.toLocaleString("bn-BD")+"টি · প্রশ্ন অনুপস্থিত: "+missingQuestion.toLocaleString("bn-BD")+"টি · ব্যাখ্যা নেই: "+missingExplanation.toLocaleString("bn-BD")+"টি · অধ্যায় নির্ধারিত নয়: "+missingChapter.toLocaleString("bn-BD")+"টি";}
 }catch(error){console.error("Universal question list load failed",error);const status=$("#reviewFilterSummary");if(!loadedPage){universalDraftItems=previousItems;universalReviewGroups=previousGroups;fillCombinedReviewFilters();renderReviewPage()}if(status)status.textContent=(loadedPage?"আংশিক প্রশ্ন লোড হয়েছে ("+universalDraftItems.length+"). বাকি প্রশ্ন আসেনি: ":"Universal DB তালিকা লোড হয়নি: ")+error.message+(error.diagnosticCode?" · "+error.diagnosticCode:"")+" · পরবর্তী পৃষ্ঠা: "+(loadedPage+1)+" · পুনরায় লোড করুন"}
 finally{universalDraftLoading=false}
}
["#universalDraftSubjectFilter","#universalDraftExamFilter","#universalDraftYearFilter","#universalDraftSetFilter"].forEach(s=>$(s)?.addEventListener("change",()=>{universalDraftPage=0;renderUniversalDraftPage()}));
$("#universalDraftSearch")?.addEventListener("input",()=>{universalDraftPage=0;renderUniversalDraftPage()});
$("#clearUniversalDraftFilters")?.addEventListener("click",()=>{["#universalDraftSubjectFilter","#universalDraftExamFilter","#universalDraftYearFilter","#universalDraftSetFilter"].forEach(s=>$(s).value="");$("#universalDraftSearch").value="";universalDraftPage=0;renderUniversalDraftPage()});
$("#universalDraftPrevPage")?.addEventListener("click",()=>{if(universalDraftPage>0){universalDraftPage--;renderUniversalDraftPage()}});
$("#universalDraftNextPage")?.addEventListener("click",()=>{if((universalDraftPage+1)*50<universalDraftFiltered.length){universalDraftPage++;renderUniversalDraftPage()}});
$("#refreshUniversalDrafts")?.addEventListener("click",()=>loadUniversalDrafts(true));
let universalReviewCursor=null,universalReviewItems=new Map(),universalReviewLoading=false;
async function loadUniversalDatasetSummary(){
 const status=$("#universalReviewStatus");
 if(status)status.textContent="একক Universal JSON থেকে Dashboard-এর হিসাব লোড হচ্ছে…";
 const url="https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/bcs_db/dataset/universal_admin_questions.json";
 try{
  const response=await fetch(url,{cache:"no-store"});
  if(!response.ok)throw Error("Universal JSON লোড করা যায়নি ("+response.status+")");
  const data=await response.json();
  if(!Array.isArray(data.questions)||!Array.isArray(data.reviewQueue))throw Error("Universal JSON-এর কাঠামো প্রত্যাশিত ফরম্যাটে নেই।");
  const mainTotal=data.questions.length;
  const reviewTotal=data.reviewQueue.filter(item=>item?.status==="open").length;
  const uniqueTotal=mainTotal+reviewTotal;
  const sourceRows=Number(data.sourceRows);
  if(!Number.isFinite(sourceRows)||sourceRows<uniqueTotal)throw Error("Universal JSON-এর sourceRows তথ্য সঠিক নয়।");
  const examSlugs=new Set();
  const addExam=value=>{if(typeof value==="string"&&value.trim())examSlugs.add(value.trim())};
  const collectExams=payload=>{
   if(!payload||typeof payload!=="object")return;
   for(const history of Array.isArray(payload.examHistory)?payload.examHistory:[])addExam(history?.examSlug||history?.exam?.slug);
   addExam(payload.sourceMetadata?.sourceExamSlug);
   for(const ref of Array.isArray(payload.sourceRefs)?payload.sourceRefs:[])addExam(ref?.examSlug||ref?.sourceMetadata?.sourceExamSlug);
  };
  for(const item of data.questions)collectExams(item?.payload);
  for(const item of data.reviewQueue){
   collectExams(item?.payload);
   addExam(item?.source?.examSlug||item?.source?.sourceMetadata?.sourceExamSlug);
  }
  const examTotal=examSlugs.size;
  const duplicateRows=sourceRows-uniqueTotal;
  universalDraftTotal=mainTotal;
  $("#universalDatasetQuestions").textContent=mainTotal.toLocaleString("bn-BD");
  $("#universalDatasetReview").textContent=reviewTotal.toLocaleString("bn-BD");
  $("#universalDatasetTotal").textContent=uniqueTotal.toLocaleString("bn-BD");
  $("#universalDatasetExams").textContent=examTotal.toLocaleString("bn-BD");
  $("#universalDatasetSourceRows").textContent=sourceRows.toLocaleString("bn-BD");
  $("#universalDatasetDuplicates").textContent=duplicateRows.toLocaleString("bn-BD");
  if(status)status.textContent="একক GitHub Universal JSON যাচাই করা হয়েছে · Question Bank "+mainTotal.toLocaleString("bn-BD")+" · Open Review "+reviewTotal.toLocaleString("bn-BD")+" · মোট "+uniqueTotal.toLocaleString("bn-BD");
 }catch(error){
  if(status)status.textContent="Universal JSON-এর সারসংক্ষেপ লোড হয়নি: "+error.message;
  throw error;
 }
}
async function loadUniversalDashboard(){
 try{await loadUniversalDatasetSummary()}catch(error){console.error("Universal dashboard summary unavailable",error)}
 await loadUniversalReview(true);
}
async function loadReviewSourceSummary(){
 const ids=["#reviewSourceRows","#reviewSourceUnique","#reviewSourceDuplicates","#reviewSourceCreated","#reviewSourceReview"];
 try{
  const url="https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/bcs_db/dataset/universal_admin_questions.json";
  const response=await fetch(url,{cache:"no-store"});
  if(!response.ok)throw Error("GitHub Master JSON পাওয়া যায়নি (HTTP "+response.status+")");
  const data=await response.json();
  if(!Array.isArray(data.questions)||!Array.isArray(data.reviewQueue))throw Error("GitHub Master JSON-এর কাঠামো সঠিক নয়।");
  const unique=Number(data.uniqueQuestions??data.questions.length);
  const sourceRows=Number(data.source?.totalRows??data.sourceRows);
  const duplicates=Number(data.source?.merged??(sourceRows-unique-Number(data.source?.review??data.reviewQueue.length)));
  const created=Number(data.source?.created??unique);
  const review=Number(data.source?.review??data.reviewQueue.length);
  const values=[sourceRows,unique,duplicates,created,review];
  if(values.some(value=>!Number.isFinite(value)||value<0))throw Error("Source Summary-এর কোনো সংখ্যা সঠিক নয়।");
  ids.forEach((selector,index)=>{const el=$(selector);if(el)el.textContent=values[index].toLocaleString("bn-BD")});
 }catch(error){
  ids.forEach(selector=>{const el=$(selector);if(el)el.textContent="—"});
  console.error("GitHub source summary unavailable",error);
 }
}
async function loadUniversalStatusSummary(){
 const ids={total:"#reviewSummaryTotal",draft:"#reviewSummaryDraft",review:"#reviewSummaryReview",published:"#reviewSummaryPublished"};
 try{
  const data=await universalReviewApi({action:"statusCounts"}),counts=data.counts||{},bn=n=>Number(n||0).toLocaleString("bn-BD");
  Object.entries(ids).forEach(([key,selector])=>{const el=$(selector);if(el)el.textContent=key==="total"?bn(data.total):bn(counts[key])});
  const summary=$(".review-summary");if(summary)summary.dataset.source=data.source||"";
 }catch(error){
  Object.values(ids).forEach(selector=>{const el=$(selector);if(el)el.textContent="—"});
  console.error("Universal question status summary unavailable",error);
 }
}
async function universalReviewApi(payload,{refreshToken=false}={}){
 const response=await fetch(UNIVERSAL_REVIEW_API,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await user.getIdToken(refreshToken)},body:JSON.stringify(payload)});
 const raw=await response.text();
 let data={};try{data=JSON.parse(raw)}catch{}
 if(!response.ok||!data.success){const error=new Error(data.message||data.error||("HTTP "+response.status+(raw&&!data.message?" · "+raw.slice(0,160):"")));error.status=response.status;error.action=payload.action;error.diagnosticCode=data.diagnosticCode||data.error||"";throw error;}
 return data;
}
function syncCountText(counts){
 const bn=n=>Number(n||0).toLocaleString("bn-BD");
 return "Pending "+bn(counts.pending)+" · Synced "+bn(counts.synced)+" · Retry "+bn(counts.retry)+" · Conflict "+bn(counts.conflict)+" · Failed "+bn(counts.failed);
}
function renderSyncIssues(title,issues){
 const rows=Array.isArray(issues)?issues:[];
 const heading='<h3>'+esc(title)+'</h3>';
 if(!rows.length)return heading+'<p class="msg">কোনো সাম্প্রতিক ব্যর্থতা বা অপেক্ষমাণ error নেই।</p>';
 return heading+'<div class="preview"><table><thead><tr><th>ID</th><th>অবস্থা</th><th>চেষ্টা</th><th>শেষ ত্রুটি</th><th>পরবর্তী চেষ্টা</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+esc(x.id||"—")+'</td><td>'+esc(x.status||"—")+'</td><td>'+Number(x.attempts||0).toLocaleString("bn-BD")+'</td><td>'+esc(x.error||x.lastError||"ত্রুটি বার্তা নেই")+'</td><td>'+esc(x.nextAttemptAt||"—")+'</td></tr>').join("")+'</tbody></table></div>';
}
async function loadUniversalSyncStatus(){
 const output=$("#universalSyncStatus"),details=$("#universalSyncDetails");if(!output)return;
 output.textContent="Sync Status লোড হচ্ছে…";if(details)details.innerHTML="";
 try{
  const data=await universalReviewApi({action:"syncStatus"}),github=data.githubSync||{},firebase=data.firebaseSync||{counts:data.counts||{}},statusStore=data.statusStore||{},bn=n=>Number(n||0).toLocaleString("bn-BD");
  output.textContent="GitHub JSON — "+syncCountText(github.counts||{})+" · Backfill: "+(github.backfillComplete?"সম্পূর্ণ":"চলমান")+" | Firebase — "+syncCountText(firebase.counts||{})+" | D1 mirror — "+(statusStore.configured?"Durable Object চালু":"D1 fallback")+(statusStore.pendingD1Mirror==null?"":" · Pending: "+bn(statusStore.pendingD1Mirror))+(statusStore.error?" · "+statusStore.error:"");
  const reviewGitHub=data.reviewGitHubSync||{},reviewOutput=$("#universalReviewGitHubSyncStatus");
  if(reviewOutput)reviewOutput.textContent="Review Queue GitHub JSON — Pending: "+bn(reviewGitHub.counts?.pending)+" · Retry/Failed: "+bn(reviewGitHub.counts?.retry)+" · মোট: "+bn(reviewGitHub.total);
  if(details)details.innerHTML=renderSyncIssues("Firebase: সাম্প্রতিক সমস্যা",firebase.issues)+renderSyncIssues("Question Status GitHub JSON: সাম্প্রতিক সমস্যা",github.issues)+renderSyncIssues("Review Queue GitHub JSON: সাম্প্রতিক সমস্যা",reviewGitHub.issues)+renderSyncIssues("Durable Object → D1 Outbox",statusStore.items);
 }catch(error){output.textContent="Sync Status পাওয়া যায়নি: "+error.message;if(details)details.textContent=""}
}
$("#refreshUniversalSyncStatus")?.addEventListener("click",loadUniversalSyncStatus);
async function retryUniversalSync(buttonId,action,label){
 const button=$(buttonId),output=$("#universalSyncStatus");if(!button)return;button.disabled=true;const original=button.textContent;button.textContent="চেষ্টা হচ্ছে…";
 try{
  const result=await universalReviewApi({action});
  if(output)output.textContent=label+" — Processed: "+Number(result.processed||0).toLocaleString("bn-BD")+" · Synced: "+Number(result.synced||0).toLocaleString("bn-BD")+" · Failed: "+Number(result.failed||0).toLocaleString("bn-BD")+(result.retry!=null?" · Retry: "+Number(result.retry).toLocaleString("bn-BD"):"")+(result.conflict!=null?" · Conflict: "+Number(result.conflict).toLocaleString("bn-BD"):"");
  await loadUniversalSyncStatus();
 }catch(error){if(output)output.textContent=label+" ব্যর্থ: "+error.message}
 finally{button.disabled=false;button.textContent=original}
}
$("#retryUniversalD1Sync")?.addEventListener("click",()=>retryUniversalSync("#retryUniversalD1Sync","retryStatusMirror","D1 Mirror Retry"));
$("#retryUniversalFirebaseSync")?.addEventListener("click",()=>retryUniversalSync("#retryUniversalFirebaseSync","retryFirebaseSync","Firebase Sync Retry"));
$("#retryUniversalGitHubSync")?.addEventListener("click",()=>retryUniversalSync("#retryUniversalGitHubSync","retryGitHubSync","GitHub JSON Sync Retry"));
$("#retryUniversalReviewGitHubSync")?.addEventListener("click",()=>retryUniversalSync("#retryUniversalReviewGitHubSync","retryReviewGitHubSync","Review Queue GitHub JSON Sync Retry"));
function renderUniversalReviewItem(item){
 const q=item.payload||{},opts=q.options||{},id=item.id;
 universalReviewItems.set(id,item);
 const reasons=(item.reasons||[]).map(x=>esc(x)).join(" · ")||"তথ্য যাচাই প্রয়োজন";
 const note=item.reviewNote||{};
 const reviewNote=note.category||note.text?'<div class="msg"><strong>📌 পর্যালোচনা নোট</strong><p><strong>ক্যাটাগরি:</strong> '+esc(note.category||"") +'</p><p><strong>কারণ:</strong> '+esc(note.text||"")+'</p></div>':"";
 const meta=item.source?.sourceMetadata||q.sourceMetadata||{};
 const rawExam=String(meta.sourceExamTitle||meta.examName||"");
 const exam=rawExam.replace(/^(\d+)(st|nd|rd|th)\s+BCS$/i,(_,n)=>String(n).replace(/\d/g,d=>"০১২৩৪৫৬৭৮৯"[Number(d)])+"তম BCS");
 const questionNo=meta.sourceQuestionNumber?String(meta.sourceQuestionNumber).replace(/\d/g,d=>"০১২৩৪৫৬৭৮৯"[Number(d)]):"";
 const examLabel=exam?exam+(questionNo?" · প্রশ্ন "+questionNo:""):"পরীক্ষার তথ্য নেই";
 return '<article class="reviewitem" data-universal-review="'+esc(id)+'"><div class="reviewquestionhead"><span class="tag">Review</span><strong>'+esc(examLabel)+'</strong><span>'+esc(item.source?.file||"উৎস ফাইল নেই")+'</span><span class="reviewvalidity">'+reasons+'</span></div>'+
 reviewNote+'<label>প্রশ্ন<textarea rows="3" data-uq="question">'+esc(q.question||"")+'</textarea></label>'+
 '<div class="formgrid"><label>বিষয় ID<input data-uq="subjectId" value="'+esc(q.subjectId||"")+'" placeholder="যেমন bn, en, math"></label><label>সঠিক উত্তর<select data-uq="answer">'+["A","B","C","D"].map(k=>'<option value="'+k+'" '+(q.answer===k?"selected":"")+'>'+({A:"ক",B:"খ",C:"গ",D:"ঘ"})[k]+'</option>').join("")+'</select></label></div>'+
 '<div class="formgrid">'+["A","B","C","D"].map(k=>'<label>অপশন '+({A:"ক",B:"খ",C:"গ",D:"ঘ"})[k]+'<textarea rows="2" data-uq-option="'+k+'">'+esc(opts[k]||"")+'</textarea></label>').join("")+'</div>'+
 '<label>ব্যাখ্যা<textarea rows="2" data-uq="explanation">'+esc(q.explanation||"")+'</textarea></label>'+
 '<p class="msg">প্রশ্ন ID অনুমোদনের সময় প্রশ্ন ও চারটি অপশন থেকে স্বয়ংক্রিয়ভাবে তৈরি হবে। অনুমোদিত প্রশ্ন Draft থাকবে।</p>'+
 '<div class="actions"><button type="button" class="primary" data-universal-approve="'+esc(id)+'">সংশোধন যাচাই করে Draft অনুমোদন</button><button type="button" class="secondary" data-universal-dismiss="'+esc(id)+'">বাতিল</button></div></article>';
}
async function loadUniversalReview(reset=true){
 const list=$("#universalReviewList"),status=$("#universalReviewStatus"),more=$("#loadMoreUniversalReview");
 if(!list||universalReviewLoading)return;
 if(reset){loadUniversalSyncStatus();universalReviewCursor=null;universalReviewItems.clear();list.innerHTML="তথ্য লোড হচ্ছে…"}
 universalReviewLoading=true;if(more){more.disabled=true;more.hidden=true}
 try{
  const data=await universalReviewApi({action:"list",status:"open",limit:50,after:universalReviewCursor});
  const html=data.items.map(renderUniversalReviewItem).join("");
  if(reset)list.innerHTML=html||'<div class="empty">এখন কোনো Open Review নেই।</div>';
  else list.insertAdjacentHTML("beforeend",html);
  universalReviewCursor=data.nextCursor||null;
  if(more)more.hidden=!universalReviewCursor;
  status.textContent=(universalReviewItems.size||data.items.length).toLocaleString("bn-BD")+"টি Review item দেখানো হয়েছে · "+Number(data.resolvedCount||0).toLocaleString("bn-BD")+"টি Draft অনুমোদিত (Resolved)।";
  list.querySelectorAll("[data-universal-approve]").forEach(button=>button.onclick=async()=>{
   const id=button.dataset.universalApprove,card=button.closest("[data-universal-review]"),original=universalReviewItems.get(id);
   if(!card||!original)return;
   const correctedQuestion={...(original.payload||{}),question:card.querySelector('[data-uq="question"]').value.trim(),subjectId:card.querySelector('[data-uq="subjectId"]').value.trim(),answer:card.querySelector('[data-uq="answer"]').value,explanation:card.querySelector('[data-uq="explanation"]').value.trim(),options:Object.fromEntries(["A","B","C","D"].map(k=>[k,card.querySelector('[data-uq-option="'+k+'"]').value.trim()]))};
   if(!correctedQuestion.question||!correctedQuestion.subjectId||["A","B","C","D"].some(k=>!correctedQuestion.options[k])){status.textContent="প্রশ্ন, বিষয় ID এবং চারটি অপশন পূরণ করুন।";return}
   if(!confirm("সংশোধিত প্রশ্নটি যাচাই করে Universal DB-তে Draft হিসেবে অনুমোদন করবেন?"))return;
   button.disabled=true;button.textContent="সংরক্ষণ হচ্ছে…";
   try{await universalReviewApi({action:"decide",id,decision:"approve",correctedQuestion});status.textContent="প্রশ্নটি Draft হিসেবে অনুমোদিত হয়েছে এবং পর্যালোচনা ও প্রকাশ তালিকায় পাঠানো হয়েছে।";await loadUniversalReview(true);await loadUniversalDrafts(true);await loadReview()}
   catch(error){status.textContent=error.message;button.disabled=false;button.textContent="সংশোধন যাচাই করে Draft অনুমোদন"}
  });
  list.querySelectorAll("[data-universal-dismiss]").forEach(button=>button.onclick=async()=>{
   const id=button.dataset.universalDismiss;if(!confirm("এই Review item বাতিল করবেন?"))return;
   button.disabled=true;try{await universalReviewApi({action:"decide",id,decision:"dismiss"});status.textContent="Review item বাতিল হয়েছে।";await loadUniversalReview(true)}
   catch(error){status.textContent=error.message;button.disabled=false}
  });
 }catch(error){status.textContent="Review তালিকা লোড হয়নি: "+error.message;if(reset)list.innerHTML='<div class="empty">Review তালিকা পাওয়া যায়নি।</div>'}
 finally{universalReviewLoading=false;if(more)more.disabled=false}
}
$("#refreshUniversalReview")?.addEventListener("click",()=>{loadUniversalDashboard();loadUniversalSyncStatus()});
$("#loadMoreUniversalReview")?.addEventListener("click",()=>loadUniversalReview(false));


const adminPages={"students":["শিক্ষার্থী ব্যবস্থাপনা","শিক্ষার্থীর তালিকা, অ্যাকাউন্ট অবস্থা ও Block/Unblock পরিচালনার জন্য নিরাপদ student API ও Firestore rules প্রয়োজন।"],"exams":["পরীক্ষা ও মডেল টেস্ট","পরীক্ষা তৈরি, সময়সীমা, প্রশ্ন বণ্টন ও ফলাফল প্রকাশের backend এখনো যুক্ত হয়নি।"],"subjects":["বিষয় ও অধ্যায়","বিষয় ও অধ্যায়ের master data তৈরি করে Question Bank-এর সঙ্গে সংযুক্ত করা হবে।"],"previous":["বিগত বছরের প্রশ্ন","বিগত বছরের প্রশ্ন আলাদা করে পরীক্ষা, সাল ও সেট অনুযায়ী সাজানো হবে।"],"notices":["নোটিশ ও বিজ্ঞপ্তি","নোটিশ তৈরি এবং শিক্ষার্থীদের কাছে notification পাঠানোর ব্যবস্থা যুক্ত হবে।"],"subscription":["সাবস্ক্রিপশন","Premium plan, subscription status ও payment verification যুক্ত করা হবে।"],"reports":["প্রতিবেদন ও বিশ্লেষণ","শিক্ষার্থীর প্রস্তুতি, পরীক্ষা ও ব্যবহারের বাস্তব তথ্য থেকে রিপোর্ট তৈরি হবে।"],"admins":["প্রশাসক ও দায়িত্ব","Super Admin, Full Admin ও Limited Admin-এর role-based permission যুক্ত করা হবে।"],"logs":["কার্যক্রমের নথি","কে কখন কোন তথ্য তৈরি, পরিবর্তন বা মুছে ফেলেছে তার audit log সংরক্ষণ করা হবে।"],"settings":["সেটিংস","অ্যাপের সাধারণ কনফিগারেশন ও প্রশাসনিক সেটিংস এখানে থাকবে।"]};
function showAdminPage(page){const reviewOnly=page==="review-publish"||page==="universal-review";$("#questionStudio").hidden=true;$("#questionStudio").classList.toggle("review-only-mode",reviewOnly);$("#questionStudioHeader").hidden=reviewOnly;$("#reviewOnlyHeader").hidden=page!=="review-publish";$("#questionStudio .shared-import-exam").hidden=reviewOnly;$("#questionStudioTabs").hidden=reviewOnly;document.querySelectorAll(".side-link").forEach(b=>b.classList.toggle("active",b.dataset.page===page));document.querySelectorAll(".page-view").forEach(s=>s.hidden=true);if(page==="overview"){$("#page-overview").hidden=false;loadAdminOverview();return}if(page==="questions"){$("#questionStudio").hidden=false;activate("manual");return}if(page==="review-publish"){$("#questionStudio").hidden=false;activate("review");return}if(page==="universal-review"){$("#page-universal-review").hidden=false;loadUniversalDashboard();return}if(page==="bangla-topic-review"){$("#page-bangla-topic-review").hidden=false;loadBanglaTopicReview();return}if(page==="reports"){$("#page-reports").hidden=false;loadAdminReports();return}if(page==="admins"){$("#page-admins").hidden=false;loadAdminRoles();return}if(page==="subscription"){$("#page-subscription").hidden=false;loadPayments();return}if(page==="students"){$("#page-students").hidden=false;loadStudents();return}if(page==="institutions"){$("#page-institutions").hidden=false;loadInstitutions();return}if(page==="circulars"){$("#page-circulars").hidden=false;loadCirculars();return}if(page==="subjects"){$("#page-subjects").hidden=false;loadSubjects();loadChapterCatalog();return}if(page==="exams"){$("#page-exams").hidden=false;loadModelQuestionPicker();loadModelTests();return}if(page==="previous"){$("#page-previous").hidden=false;loadAdminPreviousQuestions();return}if(page==="notices"){$("#page-notices").hidden=false;loadNotices();return}const info=adminPages[page];if(info){$("#placeholderTitle").textContent=info[0];$("#placeholderDescription").textContent=info[1];$("#page-placeholder").hidden=false}}
document.querySelectorAll(".side-link").forEach(b=>b.addEventListener("click",()=>showAdminPage(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>showAdminPage(b.dataset.go)));

async function exportUniversalStatusSnapshot(){
 const button=$("#exportUniversalStatus"),status=$("#universalStatusExportStatus");
 if(!user){if(status)status.textContent="প্রথমে Super Admin হিসেবে লগইন করুন।";return}
 if(button){button.disabled=true;button.textContent="Export হচ্ছে…"}
 if(status)status.textContent="Status Index ও Published Overlay সংগ্রহ হচ্ছে…";
 try{
  const idToken=await user.getIdToken(true),base="https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/admin/universal-status/diagnostics";
  const request=async params=>{const response=await fetch(base+"?"+new URLSearchParams(params),{method:"GET",headers:{authorization:"Bearer "+idToken,accept:"application/json"},cache:"no-store"});const data=await response.json().catch(()=>({}));if(!response.ok||!data.success)throw Error(data.message||("Export request failed: "+response.status));return data};
  const statusIndex=[],publishedOverlay=[];let after="",summary=null,pages=0;
  do{const data=await request({include:"records",limit:"1000",...(after?{after}:{})});if(!summary)summary={configured:data.configured,githubSnapshotConfigured:data.githubSnapshotConfigured,source:data.source,backfill:data.backfill,records:data.records,replicas:data.replicas,pendingD1Mirror:data.pendingD1Mirror,pendingGitHubSnapshot:data.pendingGitHubSnapshot,reviewQueue:data.reviewQueue,pendingGitHubReviewSnapshot:data.pendingGitHubReviewSnapshot,pendingFirebaseMirror:data.pendingFirebaseMirror};const page=data.statusIndex||{};if(!Array.isArray(page.items))throw Error("Status Index response অসম্পূর্ণ।");statusIndex.push(...page.items);after=page.nextCursor||"";pages++;if(!page.hasMore)break;if(pages>1000)throw Error("Status Index pagination limit অতিক্রম করেছে।")}while(after);
  after="";pages=0;
  do{const data=await request({include:"published",...(after?{after}:{})});const page=data.publishedOverlay||{};if(!Array.isArray(page.items))throw Error("Published Overlay response অসম্পূর্ণ।");publishedOverlay.push(...page.items);after=page.nextCursor||"";pages++;if(!after)break;if(pages>1000)throw Error("Published Overlay pagination limit অতিক্রম করেছে।")}while(after);
  if(status)status.textContent="Durable Object ও Firebase-এর Live Field Audit চলছে…";
  const liveFieldResponse=await request({include:"live-fields"});
  const snapshot={schemaVersion:2,exportedAt:new Date().toISOString(),source:"ChakriQ Super Admin authenticated read-only database audit export",summary,statusIndex,publishedOverlay,liveFieldAudit:liveFieldResponse};
  const blob=new Blob([JSON.stringify(snapshot,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download="chakriq-universal-status-export-"+new Date().toISOString().replace(/[:.]/g,"-")+".json";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  if(status)status.textContent="Export সম্পন্ন: "+statusIndex.length+"টি Status Index, "+publishedOverlay.length+"টি Published Overlay এবং Live DO/Firebase Field Audit। JSON ফাইলটি এই চ্যাটে আপলোড করুন।";
 }catch(error){if(status)status.textContent="Export ব্যর্থ: "+(error?.message||String(error));}
 finally{if(button){button.disabled=false;button.textContent="Status Export"}}
}
const universalStatusExportButton=$("#exportUniversalStatus");if(universalStatusExportButton)universalStatusExportButton.addEventListener("click",exportUniversalStatusSnapshot);
