const CFG={apiKey:"AIzaSyCRQfCSb9NyZTqo9XMqZ57SS_iQn220ydk",authDomain:"chakriq.firebaseapp.com",projectId:"chakriq",storageBucket:"chakriq.firebasestorage.app",messagingSenderId:"62193649570",appId:"1:62193649570:web:2af01a658f9e574ae814fb"};firebase.initializeApp(CFG);const auth=firebase.auth(),db=firebase.firestore(),$=s=>document.querySelector(s);let user=null,token=null,bulkRows=[],bulkInvalidCount=0,examMeta=null;
const headers=["subject","chapter","question","option_a","option_b","option_c","option_d","correct_option","explanation","difficulty","question_number"];
function msg(id,t,bad=false){const e=$(id);if(e){e.textContent=t;e.style.color=bad?"#b91c1c":"#0f766e"}}
function clean(v){return String(v??"").trim()}
function optionKey(v){const x=clean(v).toUpperCase().replace(/[).ঃ:]/g,"").trim();return ({A:"A",B:"B",C:"C",D:"D","ক":"A","খ":"B","গ":"C","ঘ":"D","১":"A","২":"B","৩":"C","৪":"D","1":"A","2":"B","3":"C","4":"D"})[x]||""}
function optionLabel(k){return ({A:"ক",B:"খ",C:"গ",D:"ঘ"})[k]||k}
function optionKey(v){const x=clean(v).toUpperCase().replace(/[).ঃ:]/g,"").trim();return ({A:"A",B:"B",C:"C",D:"D","ক":"A","খ":"B","গ":"C","ঘ":"D","১":"A","২":"B","৩":"C","৪":"D","1":"A","2":"B","3":"C","4":"D"})[x]||""}
function optionLabel(k){return ({A:"ক",B:"খ",C:"গ",D:"ঘ"})[k]||k}
function valid(q){return q.subject&&q.chapter&&q.question&&["A","B","C","D"].every(k=>q.options[k])&&["A","B","C","D"].includes(q.correctOptionKey)}
function normalize(r){const get=(...keys)=>{for(const k of keys){const x=Object.keys(r||{}).find(y=>y.toLowerCase().replace(/[ _-]/g,"")===k.toLowerCase().replace(/[ _-]/g,""));if(x!==undefined)return clean(r[x])}return""};return{subject:get("subject","বিষয়"),chapter:get("chapter","অধ্যায়"),question:get("question","questiontext","প্রশ্ন"),options:{A:get("option_a","a","optiona","ক"),B:get("option_b","b","optionb","খ"),C:get("option_c","c","optionc","গ"),D:get("option_d","d","optiond","ঘ")},correctOptionKey:optionKey(get("correct_option","correctoption","answer","সঠিকউত্তর")),explanation:get("explanation","ব্যাখ্যা"),difficulty:get("difficulty")||"medium",questionNumber:get("question_number","number")}}
function docData(q,status="draft"){const meta=examMeta||{};return{subjectId:subjectId(q.subject),subject:q.subject,chapter:q.chapter,questionText:q.question,questionNumber:q.questionNumber||"",options:q.options,answerKeySeparated:true,explanation:q.explanation||"",difficulty:q.difficulty||"medium",status,exam:meta.name?meta:null,examCategory:meta.categoryId||"",source:q.source||"manual",sourceMetadata:{title:meta.sourceTitle||"",url:meta.sourceUrl||"",rightsStatus:meta.rightsStatus||"pending",rightsReference:meta.rightsReference||"",sourceType:meta.source||""},verificationStatus:"pending",verifiedBy:null,verifiedAt:null,createdAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:user.uid,updatedAt:firebase.firestore.FieldValue.serverTimestamp()}}
function answerData(q){return{correctOptionKey:q.correctOptionKey,updatedAt:firebase.firestore.FieldValue.serverTimestamp(),updatedBy:user.uid}}
function subjectId(s){const value=clean(s),m={"বাংলা":"bn","Bangla":"bn","English":"en","ইংরেজি":"en","গণিত":"math","Mathematics":"math","সাধারণ জ্ঞান":"gk","General Knowledge":"gk","সাধারণ বিজ্ঞান":"science","বিজ্ঞান":"science","কম্পিউটার":"ict","ICT":"ict"};return m[value]||encodeURIComponent(value.toLowerCase()).replace(/%/g,"").slice(0,80)||"other"}
function normText(s){return clean(s).toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu,"")}
async function existingQuestionKeys(sid){const keys=new Set();let query=db.collection("questions").where("subjectId","==",sid).orderBy(firebase.firestore.FieldPath.documentId()).limit(500),snap;do{snap=await query.get();snap.docs.forEach(d=>keys.add(normText(d.data().questionText)));if(snap.size===500)query=query.startAfter(snap.docs[snap.docs.length-1]);}while(snap.size===500);return keys}
async function duplicate(q){return (await existingQuestionKeys(subjectId(q.subject))).has(normText(q.question))}
async function saveDraft(q,source){if(!valid(q))throw Error("প্রশ্ন, বিষয়, অধ্যায়, চারটি অপশন এবং সঠিক উত্তর পূরণ করুন।");if(await duplicate(q))throw Error("একই বিষয়ের একই প্রশ্ন আগে থেকেই আছে—সম্ভাব্য একই প্রশ্ন।");const ref=db.collection("questions").doc(),batch=db.batch();batch.set(ref,docData({...q,source:source||q.source}));batch.set(db.collection("questionAnswers").doc(ref.id),answerData(q));await batch.commit()}
function activate(name){document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));document.querySelectorAll(".tab").forEach(x=>x.hidden=x.id!==name);if(name==="review")loadReview()}
document.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>activate(b.dataset.tab));
// Fail open to a usable login screen if Firebase Auth never resolves its initial session.
const authStartupFallback=setTimeout(()=>{const loading=$("#authLoading");if(loading&&!loading.hidden){loading.hidden=true;$("#loginPanel").hidden=false;msg("#loginMsg","সেশন যাচাই করতে বেশি সময় লাগছে। ইন্টারনেট সংযোগ পরীক্ষা করে আবার লগইন করুন।",true)}},12000);
auth.onAuthStateChanged(async u=>{user=u;$("#authLoading").hidden=true;if(!u){$("#loginPanel").hidden=false;$("#app").hidden=true;$("#logout").hidden=true;return}$("#loginPanel").hidden=true;$("#app").hidden=true;$("#authLoading").hidden=false;try{const r=await u.getIdTokenResult();token=r.claims;if(token.admin!==true){msg("#loginMsg","এই অ্যাকাউন্টে প্রশাসনিক অনুমতি নেই।",true);await auth.signOut();return}$("#authLoading").hidden=true;$("#app").hidden=false;$("#logout").hidden=false;$("#userEmail").textContent=u.email||"Admin";await loadReview();await loadExamMetadata()}catch(err){msg("#loginMsg","সেশন যাচাই করা যায়নি। আবার লগইন করুন।",true);await auth.signOut()}});
$("#loginForm").onsubmit=async e=>{e.preventDefault();msg("#loginMsg","লগইন হচ্ছে…");try{await auth.signInWithEmailAndPassword(clean($("#email").value),$("#password").value)}catch(err){msg("#loginMsg",err.message,true)}};
$("#logout").onclick=()=>auth.signOut();
$("#manualForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),q={subject:clean(f.get("subject")),chapter:clean(f.get("chapter")),question:clean(f.get("question")),options:{A:clean(f.get("A")),B:clean(f.get("B")),C:clean(f.get("C")),D:clean(f.get("D"))},correctOptionKey:clean(f.get("correct")),difficulty:clean(f.get("difficulty")),explanation:clean(f.get("explanation"))};try{await saveDraft(q,"manual");e.target.reset();msg("#manualMsg","খসড়া সংরক্ষিত হয়েছে।")}catch(err){msg("#manualMsg",err.message,true)}};
function parseRows(rows){return rows.map(normalize).filter(valid)}
$("#sheetFile").onchange=async e=>{try{const file=e.target.files[0];if(!file)return;const wb=XLSX.read(await file.arrayBuffer(),{type:"array"});const data=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:""});const normalized=data.map(normalize);bulkInvalidCount=normalized.filter(q=>!valid(q)).length;bulkRows=normalized.filter(valid);$("#bulkPreview").innerHTML='<p>মোট '+data.length+'টি row · বৈধ '+bulkRows.length+'টি · অবৈধ '+bulkInvalidCount+'টি</p><div class="preview"><table><thead><tr><th>বিষয়</th><th>অধ্যায়</th><th>প্রশ্ন</th><th>উত্তর</th></tr></thead><tbody>'+bulkRows.slice(0,8).map(q=>'<tr><td>'+esc(q.subject)+'</td><td>'+esc(q.chapter)+'</td><td>'+esc(q.question)+'</td><td>'+q.correctOptionKey+'</td></tr>').join("")+'</tbody></table></div>';$("#saveBulk").disabled=!bulkRows.length;msg("#bulkMsg","ফাইল যাচাই হয়েছে। আমদানির আগে নমুনা দেখে নিন।")}catch(err){msg("#bulkMsg",err.message,true)}};
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
$("#downloadTemplate").onclick=()=>{const ws=XLSX.utils.aoa_to_sheet([headers,["বাংলা","ব্যাকরণ","বাংলা ভাষার আদি নিদর্শন কোনটি?","চর্যাপদ","শ্রীকৃষ্ণকীর্তন","মঙ্গলকাব্য","গীতগোবিন্দ","A","চর্যাপদ প্রাচীন নিদর্শন।","easy","1"]]);const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Questions");XLSX.writeFile(wb,"chakriq-questions-template.xlsx")};
$("#saveBulk").onclick=async()=>{const b=$("#saveBulk");b.disabled=true;let saved=0,duplicates=0,failed=0;try{const subjectIds=[...new Set(bulkRows.map(q=>subjectId(q.subject)))],known=new Map();for(const sid of subjectIds)known.set(sid,await existingQuestionKeys(sid));const pending=[];for(const q of bulkRows){const sid=subjectId(q.subject),key=normText(q.question),keys=known.get(sid);if(keys.has(key)){duplicates++;continue}keys.add(key);pending.push(docData({...q,source:"bulk-import"}))}for(let i=0;i<pending.length;i+=225){const chunk=pending.slice(i,i+225),batch=db.batch();for(const data of chunk){const ref=db.collection("questions").doc();batch.set(ref,data);const original=bulkRows.find(q=>subjectId(q.subject)===data.subjectId&&normText(q.question)===normText(data.questionText));if(original)batch.set(db.collection("questionAnswers").doc(ref.id),answerData(original));}try{await batch.commit();saved+=chunk.length}catch(err){failed+=chunk.length;console.error("Bulk import batch failed:",err)}}msg("#bulkMsg",saved+"টি খসড়া সংরক্ষিত, "+duplicates+"টি একই প্রশ্ন বাদ, "+bulkInvalidCount+"টি অবৈধ row, "+failed+"টি সংরক্ষণ ব্যর্থ।",failed>0)}catch(err){msg("#bulkMsg","আমদানি করা যায়নি: "+err.message,true)}finally{bulkRows=[];bulkInvalidCount=0;$("#saveBulk").disabled=true;$("#bulkPreview").innerHTML="";$("#sheetFile").value=""}};
async function loadExamMetadata(){try{const snap=await db.collection("examMetadata").orderBy("createdAt","desc").limit(20).get();const rows=snap.docs.map(d=>({id:d.id,...d.data()}));$("#examHistory").innerHTML=rows.map(x=>'<div class="reviewitem"><b>'+esc(x.name)+'</b> · '+esc(x.year||"সাল নেই")+' · '+esc(x.stage||"")+'</div>').join("")||'<p>এখনো কোনো পরীক্ষার তথ্য সংরক্ষণ করা হয়নি।</p>';if(rows.length){examMeta=rows[0];$("#examCategory").value=examMeta.categoryId||"bcs";$("#examName").value=examMeta.name||"";$("#examYear").value=examMeta.year||"";$("#examStage").value=examMeta.stage||"";$("#examSet").value=examMeta.set||"";$("#examDate").value=examMeta.date||"";$("#examSource").value=examMeta.source||"";$("#examSourceTitle").value=examMeta.sourceTitle||"";$("#examSourceUrl").value=examMeta.sourceUrl||"";$("#examRightsStatus").value=examMeta.rightsStatus||"pending";$("#examRightsReference").value=examMeta.rightsReference||"";$("#examNotes").value=examMeta.notes||""}window.dispatchEvent(new Event("chakriq:exam-metadata-ready"))}catch(err){msg("#examMsg","পরীক্ষার তথ্য লোড করা যায়নি: "+err.message,true)}}
$("#saveExamMeta").onclick=async()=>{const next={categoryId:clean($("#examCategory").value)||"bcs",name:clean($("#examName").value),year:Number($("#examYear").value)||null,stage:clean($("#examStage").value),set:clean($("#examSet").value),date:clean($("#examDate").value),source:clean($("#examSource").value),sourceTitle:clean($("#examSourceTitle").value),sourceUrl:clean($("#examSourceUrl").value),rightsStatus:clean($("#examRightsStatus").value)||"pending",rightsReference:clean($("#examRightsReference").value),notes:clean($("#examNotes").value)};if(!next.name){msg("#examMsg","পরীক্ষার নাম দিন।",true);return}try{await db.collection("examMetadata").add({...next,createdAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:user.uid});examMeta=next;msg("#examMsg","পরীক্ষার তথ্য স্থায়ীভাবে সংরক্ষণ হয়েছে।");await loadExamMetadata()}catch(err){msg("#examMsg","সংরক্ষণ করা যায়নি: "+err.message,true)}};
if(window.pdfjsLib)pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
function repairBanglaOcrText(value){
 const source=String(value||"").normalize("NFC").replace(/\r/g,"\n");
 return source.split("\n").map(line=>{
  let text=line.replace(/[\u00a0\t]+/g," ").trim();
  // Repair known, high-confidence OCR substitutions from Bengali exam PDFs.
  const fixes=[
   [/কােনা একটি িত্রভু\s*েজর দুইটি কােণর পিরমাণ/g,"কোনো একটি ত্রিভুজের দুইটি কোণের পরিমাণ"],
   [/িত্র\s*ভুজটি কান ধরেনর/g,"ত্রিভুজটি কোন ধরনের"],
   [/ক\)\s*সমেকাণী/g,"ক) সমকোণী"],
   [/খ\)\s*সূক্ষ্ম\s*েকাণী/g,"খ) সূক্ষ্মকোণী"],
   [/গ\)\s*ূলেকাণী/g,"গ) স্থূলকোণী"],
   [/ঘ\)\s*সমিদ্ব\s*বাহু\s*সমেকাণী/g,"ঘ) সমদ্বিবাহু সমকোণী"],
   [/4\s*সিম\s*বাহু\s*িবিশষ্ট\s*বগেক্ষ\s*েত্র/g,"4 সেমি বাহুবিশিষ্ট বর্গক্ষেত্রে"],
   [/পিরিলিখত\s*বৃেত্ত\s*র\s*ক্ষ\s*ত্র\s*ফল/g,"পরিলিখিত বৃত্তের ক্ষেত্রফল"],
   [/বগেসিম/g,"বর্গসেমি"],
   [/িবিশষ্ট/g,"বিশিষ্ট"],
   [/কােণর/g,"কোণের"],
   [/পিরমাণ/g,"পরিমাণ"],
   [/িত্রভু/g,"ত্রিভু"],
   [/সমেকাণী/g,"সমকোণী"],
   [/ূলেকাণী/g,"স্থূলকোণী"],
   [/সমিদ্ব/g,"সমদ্বি"],
   [/বাহু\s*সমকোণী/g,"বাহু সমকোণী"],
   [/সিম\b/g,"সেমি"],
   [/বগেক্ষ/g,"বর্গক্ষ"],
   [/বৃেত্ত/g,"বৃত্তে"],
   [/ক্ষ\s*ত্র\s*ফল/g,"ক্ষেত্রফল"],
   [/ব[িী]ি?সএস/g,"বিসিএস"],
   [/বি\s*ি\s*স\s*এস/g,"বিসিএস"],
   [/বাখা\s*সহ/g,"ব্যাখ্যাসহ"],
   [/বাখা\s+আেছ/g,"ব্যাখ্যা আছে"],
   [/সবেশষ/g,"সর্বশেষ"],
   [/নেভ\s*ম্ব\s*র/g,"নভেম্বর"],
   [/নেভম্বর/g,"নভেম্বর"],
   [/পি্র\s*লিিমনাির/g,"প্রিলিমিনারি"],
   [/পি্র\s*লিি?মনা\s*রি/g,"প্রিলিমিনারি"],
   [/এিপ্র\s*ল/g,"এপ্রিল"],
   [/তািরেখ/g,"তারিখে"],
   [/অনুষ্ঠি\s*ত/g,"অনুষ্ঠিত"],
   [/দওয়া\s*আেছ/g,"দেওয়া আছে"],
   [/সঠিক\s*উত্ত\s*র/g,"সঠিক উত্তর"],
   [/পূণমান/g,"পূর্ণমান"],
   [/এর\s+মেধ(?=\s)/g,"এর মধ্যে"],
   [/পরীক্ষা(?=[০-৯0-9])/g,"পরীক্ষা "]
  ];
  for(const [pattern,replacement] of fixes)text=text.replace(pattern,replacement);
  // Join detached Bengali vowel signs only when they are clearly separated.
  const tokens=text.split(/\s+/),out=[];
  const matras=/^[\u0981-\u0983\u09BC\u09BE-\u09CC\u09D7]/;
  const bangla=/[\u0980-\u09FF]/;
  for(let i=0;i<tokens.length;){
   let token=tokens[i];
   if(!bangla.test(token)){out.push(token);i++;continue}
   let j=i+1,run=[token],hasDetached=matras.test(tokens[i]);
   while(j<tokens.length&&bangla.test(tokens[j])&&([...tokens[j]].length<=2||([...tokens[j]].length<=4&&matras.test(tokens[j])))){
    hasDetached=hasDetached||matras.test(tokens[j]);run.push(tokens[j]);j++;
   }
   if(run.length>=3&&hasDetached)out.push(run.join("").normalize("NFC"));
   else out.push(...run);
   i=j;
  }
  return out.join(" ");
 }).join("\n");
}
window.repairBanglaOcrText=repairBanglaOcrText;
function banglaTextQuality(value){
 const text=String(value||"");
 const compact=text.replace(/\s/g,"");
 if(!compact)return -100;
 const bangla=(text.match(/[\u0980-\u09FF]/g)||[]).length;
 const words=text.split(/\s+/).filter(Boolean);
 const tiny=words.filter(w=>/^[\u0980-\u09FF]{1,2}$/.test(w)).length;
 const suspicious=(text.match(/(?:বিিসএস|পি্র|লিিম|এিপ্র|নেভম্ব|তািরখ|অনুষ্ঠি|দওয়া|আেছ|বাখা|উত্ত\s*র)/g)||[]).length;
 const invalid=(text.match(/[�□]/g)||[]).length;
 return bangla/compact.length*4-(tiny/Math.max(1,words.length))*.8-suspicious*1.5-invalid*10;
}
function shouldUseBanglaOcr(value){
 const text=String(value||"");
 const compact=text.replace(/\s/g,"");
 if(compact.length<80)return true;
 const bangla=(text.match(/[\u0980-\u09FF]/g)||[]).length;
 const suspicious=(text.match(/(?:বিিসএস|পি্র|লিিম|এিপ্র|নেভম্ব|তািরখ|অনুষ্ঠি|দওয়া|আেছ|বাখা|উত্ত\s*র)/g)||[]).length;
 return /[�□]/.test(text)||(bangla>35&&suspicious>=2);
}
function pdfItemsToText(items){
 const lines=[];
 for(const item of items||[]){
  if(typeof item.str!=="string"||!item.str.trim())continue;
  const y=Number(item.transform?.[5]||0),x=Number(item.transform?.[4]||0);
  const fontSize=Math.hypot(Number(item.transform?.[0]||0),Number(item.transform?.[1]||0))||12;
  let line=lines.find(v=>Math.abs(v.y-y)<3);
  if(!line){line={y,items:[]};lines.push(line)}
  line.items.push({x,width:Number(item.width)||0,fontSize,text:item.str});
 }
 return lines.sort((a,b)=>b.y-a.y).map(line=>{
  const ordered=line.items.sort((a,b)=>a.x-b.x);let result="",previous=null;
  for(const item of ordered){
   if(previous){
    const gap=item.x-(previous.x+previous.width);
    const spaceThreshold=Math.max(1.1,Math.min(4,Math.max(previous.fontSize,item.fontSize)*0.18));
    if(gap>spaceThreshold&&!/\s$/.test(result)&&!/^\s/.test(item.text))result+=" ";
   }
   result+=item.text;previous=item;
  }
  return result.replace(/\s+/g," ").trim();
 }).filter(Boolean).join("\n");
}
$("#extractBtn").onclick=async()=>{
 const files=Array.from($("#sourceFile").files||[]);
 if(!files.length){msg("#extractMsg","এক বা একাধিক PDF/ছবি নির্বাচন করুন।",true);return}
 if(!window.pdfjsLib||!window.Tesseract){msg("#extractMsg","PDF/OCR লাইব্রেরি লোড হয়নি। পৃষ্ঠা রিফ্রেশ করে আবার চেষ্টা করুন।",true);return}
 const totalBytes=files.reduce((n,f)=>n+f.size,0);
 if(totalBytes>100*1024*1024){msg("#extractMsg","সব ফাইল মিলিয়ে সর্বোচ্চ ১০০ MB নির্বাচন করুন।",true);return}
 const out=$("#extractedText");out.value="";let worker=null,pages=0,completed=0;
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
      const page=await pdf.getPage(n),content=await page.getTextContent();let text=pdfItemsToText(content.items);
      if(shouldUseBanglaOcr(text)){
       const vp=page.getViewport({scale:1.8}),canvas=document.createElement("canvas");
       try{
        canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);
        const context=canvas.getContext("2d",{willReadFrequently:true});
        await page.render({canvasContext:context,viewport:vp}).promise;
        if(!worker)worker=await Tesseract.createWorker("eng+ben");
        const result=await worker.recognize(canvas);const ocrText=repairBanglaOcrText(result.data.text||"");if(banglaTextQuality(ocrText)>banglaTextQuality(repairBanglaOcrText(text))+0.15)text=ocrText;
       }finally{canvas.width=0;canvas.height=0}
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
 finally{if(worker){try{await worker.terminate()}catch(err){console.warn("OCR worker cleanup failed:",err)}}}
};
$("#saveExtract").onclick=async()=>{const q={subject:clean($("#extractSubject").value),chapter:clean($("#extractChapter").value),question:clean($("#extractQuestion").value),options:{A:clean($("#extractA").value),B:clean($("#extractB").value),C:clean($("#extractC").value),D:clean($("#extractD").value)},correctOptionKey:clean($("#extractCorrect").value),explanation:clean($("#extractExplanation").value)};try{await saveDraft(q,"pdf-image-ocr");msg("#extractMsg","OCR থেকে পাওয়া প্রশ্ন খসড়া হয়েছে।")}catch(err){msg("#extractMsg",err.message,true)}};
async function loadReview(){if(!user)return;const list=$("#reviewList");list.textContent="তথ্য আনা হচ্ছে…";try{const snap=await db.collection("questions").where("status","in",["draft","review"]).limit(100).get();$("#draftCount").textContent=snap.size.toLocaleString("bn-BD");if($("#dashPending"))$("#dashPending").textContent=snap.size.toLocaleString("bn-BD");if(!snap.size){list.innerHTML='<div class="empty">যাচাইয়ের তালিকা খালি। নতুন প্রশ্ন আমদানি করুন।</div>';return}const answerDocs=await Promise.all(snap.docs.map(d=>db.collection("questionAnswers").doc(d.id).get()));list.innerHTML=snap.docs.map((d,i)=>{const q=d.data(),answer=answerDocs[i].exists?answerDocs[i].data().correctOptionKey:"উত্তর অনুপস্থিত";return'<article class="reviewitem" data-id="'+d.id+'"><span class="tag">'+esc(q.status)+'</span> <span>'+esc(q.examCategory||"ক্যাটাগরি নেই")+' · '+esc(q.subject||q.subjectId)+' · '+esc(q.chapter)+'</span><h3>'+esc(q.questionText)+'</h3><p>ক. '+esc(q.options?.A)+' · খ. '+esc(q.options?.B)+'</p><p>গ. '+esc(q.options?.C)+' · ঘ. '+esc(q.options?.D)+'</p><p><b>সঠিক উত্তর:</b> '+esc(optionLabel(answer))+' · '+esc(q.explanation)+'</p><p><b>উৎস:</b> '+esc(q.sourceMetadata?.title||"নেই")+' · <b>অধিকার:</b> '+esc(q.sourceMetadata?.rightsStatus||"pending")+' · <b>যাচাই:</b> '+esc(q.verificationStatus||"legacy_unverified")+'</p><div class="actions"><button class="secondary" data-verify="'+d.id+'">মানব যাচাই সম্পন্ন</button><button class="primary" data-publish="'+d.id+'">প্রকাশ করুন</button><button class="secondary" data-review="'+d.id+'">পর্যালোচনায় রাখুন</button><button class="danger" data-delete="'+d.id+'">মুছে ফেলুন</button></div></article>'}).join("");list.querySelectorAll("[data-verify]").forEach(b=>b.onclick=()=>verifyQuestion(b.dataset.verify));list.querySelectorAll("[data-publish]").forEach(b=>b.onclick=()=>changeStatus(b.dataset.publish,"published"));list.querySelectorAll("[data-review]").forEach(b=>b.onclick=()=>changeStatus(b.dataset.review,"review"));list.querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>{if(confirm("প্রশ্নটি মুছে ফেলবেন?"))deleteQuestion(b.dataset.delete)})}catch(err){list.textContent="যাচাইয়ের তালিকা লোড হয়নি: "+err.message}}
async function verifyQuestion(id){try{const ref=db.collection("questions").doc(id),snap=await ref.get();if(!snap.exists)throw Error("প্রশ্ন পাওয়া যায়নি।");const q=snap.data(),m=q.sourceMetadata||{},rights=["official_public_release","licensed_permission","public_domain","original_content"].includes(m.rightsStatus);if(!m.title||!rights)throw Error("উৎসের শিরোনাম ও পুনঃপ্রকাশের অধিকার আগে নথিভুক্ত করুন।");if(m.rightsStatus!=="original_content"&&!m.url)throw Error("উৎসের URL দিন।");const a=await db.collection("questionAnswers").doc(id).get(),key=a.exists?a.data().correctOptionKey:"";if(!["A","B","C","D"].includes(key))throw Error("সঠিক উত্তর আলাদা উত্তরমালা থেকে যাচাই করা যায়নি।");if(!confirm("প্রশ্ন, চারটি অপশন, সঠিক উত্তর, ব্যাখ্যা, উৎস ও পুনঃপ্রকাশের অধিকার নিজে যাচাই করেছেন?"))return;await ref.update({verificationStatus:"verified",verifiedBy:user.uid,verifiedAt:firebase.firestore.FieldValue.serverTimestamp(),status:"review",updatedAt:firebase.firestore.FieldValue.serverTimestamp()});await loadReview()}catch(e){alert("যাচাই সম্পন্ন হয়নি: "+e.message)}}
async function changeStatus(id,status){try{const ref=db.collection("questions").doc(id);if(status==="published"){const snap=await ref.get(),q=snap.data()||{},m=q.sourceMetadata||{},a=await db.collection("questionAnswers").doc(id).get(),rights=["official_public_release","licensed_permission","public_domain","original_content"].includes(m.rightsStatus);if(q.verificationStatus!=="verified"||!rights||!m.title||(!m.url&&m.rightsStatus!=="original_content")||!a.exists||![ "A","B","C","D"].includes(a.data().correctOptionKey))throw Error("প্রকাশের আগে উৎস, পুনঃপ্রকাশের অধিকার, উত্তর এবং মানব যাচাই সম্পন্ন করুন।")}await ref.update({status,updatedAt:firebase.firestore.FieldValue.serverTimestamp(),reviewedBy:user.uid});await loadReview()}catch(e){alert("হালনাগাদ ব্যর্থ: "+e.message)}}
async function deleteQuestion(id){try{const batch=db.batch();batch.delete(db.collection("questions").doc(id));batch.delete(db.collection("questionAnswers").doc(id));await batch.commit();await loadReview()}catch(e){alert("মুছে ফেলুন ব্যর্থ: "+e.message)}}
async function migrateAnswerKeys(){const button=$("#migrateAnswerKeys");if(!button)return;button.disabled=true;try{let cursor=null,total=0,skipped=0;while(true){let q=db.collection("questions").orderBy(firebase.firestore.FieldPath.documentId()).limit(200);if(cursor)q=q.startAfter(cursor);const snap=await q.get();if(!snap.size)break;const batch=db.batch();for(const d of snap.docs){const data=d.data();if(["A","B","C","D"].includes(data.correctOptionKey)){batch.set(db.collection("questionAnswers").doc(d.id),answerData({correctOptionKey:data.correctOptionKey}));batch.update(d.ref,{correctOptionKey:firebase.firestore.FieldValue.delete(),answerKeySeparated:true});total++}else skipped++;}await batch.commit();cursor=snap.docs[snap.docs.length-1];if(snap.size<200)break;}msg("#globalMsg",total+"টি উত্তর আলাদা নিরাপদ সংগ্রহে স্থানান্তর হয়েছে; "+skipped+"টি প্রশ্নে পুরোনো উত্তর পাওয়া যায়নি।");await loadReview()}catch(e){msg("#globalMsg","উত্তর স্থানান্তর ব্যর্থ: "+e.message,true)}finally{button.disabled=false}}
$("#refreshReview").onclick=loadReview;
$("#migrateAnswerKeys")?.addEventListener("click",()=>{if(confirm("সব প্রশ্নের সঠিক উত্তর আলাদা নিরাপদ সংগ্রহে স্থানান্তর করবেন?"))migrateAnswerKeys()});





async function loadNotices(){
 const box=$("#noticeList");if(!box)return;box.textContent="নোটিশ লোড হচ্ছে…";
 try{
  const snap=await db.collection("notices").orderBy("updatedAt","desc").limit(100).get();
  if(!snap.size){box.innerHTML='<div class="empty">এখনো কোনো নোটিশ তৈরি হয়নি।</div>';return}
  box.innerHTML=snap.docs.map(d=>{const x=d.data();return '<article class="reviewitem"><span class="tag">'+(x.status==="published"?"প্রকাশিত":"খসড়া")+'</span><h3>'+esc(x.title)+'</h3><p>'+esc((x.body||"").slice(0,240))+'</p><div class="actions"><button class="secondary" data-edit-notice="'+d.id+'">সম্পাদনা</button><button class="primary" data-publish-notice="'+d.id+'">'+(x.status==="published"?"খসড়া করুন":"প্রকাশ করুন")+'</button><button class="danger" data-delete-notice="'+d.id+'">মুছুন</button></div></article>'}).join("");
  snap.docs.forEach(d=>{const x=d.data();box.querySelector('[data-edit-notice="'+d.id+'"]').onclick=()=>{$("#noticeId").value=d.id;$("#noticeTitle").value=x.title||"";$("#noticeBody").value=x.body||"";$("#saveNotice").textContent="পরিবর্তন সংরক্ষণ";$("#noticeForm").scrollIntoView({behavior:"smooth"})};box.querySelector('[data-publish-notice="'+d.id+'"]').onclick=async()=>{try{await d.ref.update({status:x.status==="published"?"draft":"published",updatedAt:firebase.firestore.FieldValue.serverTimestamp()});await loadNotices()}catch(e){msg("#noticeMsg",e.message,true)}};box.querySelector('[data-delete-notice="'+d.id+'"]').onclick=async()=>{if(!confirm("নোটিশটি মুছে ফেলবেন?"))return;try{await d.ref.delete();await loadNotices()}catch(e){msg("#noticeMsg",e.message,true)}}});
 }catch(e){box.textContent="নোটিশ লোড হয়নি: "+e.message}
}
$("#noticeForm")?.addEventListener("submit",async e=>{e.preventDefault();const id=$("#noticeId").value,title=clean($("#noticeTitle").value),body=clean($("#noticeBody").value);if(!title||!body){msg("#noticeMsg","শিরোনাম ও বিস্তারিত লিখুন।",true);return}const data={title,body,status:"draft",updatedAt:firebase.firestore.FieldValue.serverTimestamp()};try{if(id)await db.collection("notices").doc(id).update(data);else await db.collection("notices").add({...data,createdAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:user.uid});msg("#noticeMsg","নোটিশ খসড়া হিসেবে সংরক্ষিত হয়েছে।");e.target.reset();$("#noticeId").value="";$("#saveNotice").textContent="খসড়া সংরক্ষণ";await loadNotices()}catch(err){msg("#noticeMsg","সংরক্ষণ ব্যর্থ: "+err.message,true)}});
$("#resetNotice")?.addEventListener("click",()=>{$("#noticeForm").reset();$("#noticeId").value="";$("#saveNotice").textContent="খসড়া সংরক্ষণ"});

let previousQuestionCache=[];
async function loadAdminPreviousQuestions(){
 const box=$("#previousQuestionList");if(!box)return;box.textContent="বিগত প্রশ্ন লোড হচ্ছে…";
 try{
  const snap=await db.collection("questions").where("status","==","published").where("answerKeySeparated","==",true).limit(500).get();
  previousQuestionCache=snap.docs.map(d=>({id:d.id,ref:d.ref,...d.data()})).filter(q=>q.exam&&q.exam.name);
  renderAdminPreviousQuestions();
 }catch(e){box.textContent="বিগত প্রশ্ন লোড হয়নি: "+e.message}
}
function renderAdminPreviousQuestions(){
 const box=$("#previousQuestionList"),name=clean($("#previousExamFilter").value).toLocaleLowerCase(),year=clean($("#previousYearFilter").value);
 const rows=previousQuestionCache.filter(q=>(!name||String(q.exam?.name||"").toLocaleLowerCase().includes(name))&&(!year||String(q.exam?.year||"")===year));
 box.innerHTML=rows.length?rows.map(q=>'<article class="reviewitem"><span class="tag">প্রকাশিত</span><p>'+esc(q.exam?.name||"")+' · '+esc(q.exam?.year||"সাল নেই")+' · '+esc(q.exam?.stage||"")+' · '+esc(q.exam?.set||"")+'</p><p>'+esc(q.subject||q.subjectId)+' · '+esc(q.chapter)+'</p><h3>'+esc(q.questionText)+'</h3><div class="actions"><button class="secondary" data-prev-review="'+q.id+'">পর্যালোচনায় পাঠান</button><button class="danger" data-prev-delete="'+q.id+'">মুছুন</button></div></article>').join(""):'<div class="empty">এই ফিল্টারে কোনো বিগত প্রশ্ন পাওয়া যায়নি।</div>';
 box.querySelectorAll("[data-prev-review]").forEach(b=>b.onclick=async()=>{try{await db.collection("questions").doc(b.dataset.prevReview).update({status:"review",updatedAt:firebase.firestore.FieldValue.serverTimestamp(),reviewedBy:user.uid});await loadAdminPreviousQuestions();await loadReview()}catch(e){alert("পর্যালোচনায় পাঠানো যায়নি: "+e.message)}});
 box.querySelectorAll("[data-prev-delete]").forEach(b=>b.onclick=async()=>{if(!confirm("প্রশ্ন ও তার উত্তর মুছে ফেলবেন?"))return;try{const id=b.dataset.prevDelete,batch=db.batch();batch.delete(db.collection("questions").doc(id));batch.delete(db.collection("questionAnswers").doc(id));await batch.commit();await loadAdminPreviousQuestions()}catch(e){alert("মুছে ফেলা যায়নি: "+e.message)}});
}
$("#filterPreviousQuestions")?.addEventListener("click",renderAdminPreviousQuestions);
$("#clearPreviousFilter")?.addEventListener("click",()=>{$("#previousExamFilter").value="";$("#previousYearFilter").value="";renderAdminPreviousQuestions()});

let modelQuestionCache=[];
async function loadModelQuestionPicker(selected=[]){
 const box=$("#modelQuestionPicker");if(!box)return;box.textContent="প্রকাশিত প্রশ্ন আনা হচ্ছে…";
 try{
  const snap=await db.collection("questions").where("status","==","published").where("answerKeySeparated","==",true).limit(250).get();
  modelQuestionCache=snap.docs.map(d=>({id:d.id,...d.data()}));
  box.innerHTML=modelQuestionCache.length?modelQuestionCache.map(q=>'<label class="model-question-choice"><input type="checkbox" value="'+q.id+'" '+(selected.includes(q.id)?"checked":"")+'><span><b>'+esc(q.subject||q.subjectId)+' · '+esc(q.chapter)+'</b><small>'+esc(q.questionText)+'</small></span></label>').join(""):'<div class="empty">এখনো কোনো প্রকাশিত নিরাপদ প্রশ্ন পাওয়া যায়নি।</div>';
 }catch(e){box.textContent="প্রশ্ন আনা যায়নি: "+e.message}
}
async function loadModelTests(){
 const box=$("#modelTestList");if(!box)return;box.textContent="তথ্য আনা হচ্ছে…";
 try{
  const snap=await db.collection("modelTests").orderBy("createdAt","desc").limit(100).get();
  if(!snap.size){box.innerHTML='<div class="empty">এখনো কোনো মডেল টেস্ট তৈরি হয়নি।</div>';return}
  box.innerHTML=snap.docs.map(d=>{const x=d.data();return '<article class="reviewitem"><span class="tag">'+(x.status==="published"?"প্রকাশিত":"খসড়া")+'</span><h3>'+esc(x.title)+'</h3><p>'+Number(x.questionIds?.length||0)+'টি প্রশ্ন · '+Number(x.durationMinutes||0)+' মিনিট</p><div class="actions"><button class="secondary" data-edit-test="'+d.id+'">সম্পাদনা</button><button class="primary" data-publish-test="'+d.id+'">'+(x.status==="published"?"খসড়া করুন":"প্রকাশ করুন")+'</button><button class="danger" data-delete-test="'+d.id+'">মুছুন</button></div></article>'}).join("");
  snap.docs.forEach(d=>{const x=d.data();box.querySelector('[data-edit-test="'+d.id+'"]').onclick=async()=>{$("#modelTestId").value=d.id;$("#modelTestTitle").value=x.title||"";$("#modelTestDuration").value=x.durationMinutes||30;$("#modelTestDescription").value=x.description||"";await loadModelQuestionPicker(x.questionIds||[]);$("#saveModelTest").textContent="পরিবর্তন সংরক্ষণ";$("#modelTestForm").scrollIntoView({behavior:"smooth"})};box.querySelector('[data-publish-test="'+d.id+'"]').onclick=async()=>{try{await d.ref.update({status:x.status==="published"?"draft":"published",updatedAt:firebase.firestore.FieldValue.serverTimestamp()});await loadModelTests()}catch(e){msg("#modelTestMsg",e.message,true)}};box.querySelector('[data-delete-test="'+d.id+'"]').onclick=async()=>{if(!confirm("মডেল টেস্টটি মুছে ফেলবেন?"))return;try{await d.ref.delete();await loadModelTests()}catch(e){msg("#modelTestMsg",e.message,true)}}});
 }catch(e){box.textContent="মডেল টেস্ট লোড হয়নি: "+e.message}
}
$("#modelTestForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const id=$("#modelTestId").value,title=clean($("#modelTestTitle").value),durationMinutes=Number($("#modelTestDuration").value),questionIds=[...$("#modelQuestionPicker").querySelectorAll('input[type="checkbox"]:checked')].map(x=>x.value);
 if(!title||!Number.isInteger(durationMinutes)||durationMinutes<1||durationMinutes>240||!questionIds.length||questionIds.length>100){msg("#modelTestMsg","নাম, ১–২৪০ মিনিট সময় এবং ১–১০০টি প্রশ্ন নির্বাচন করুন।",true);return}
 const data={title,durationMinutes,description:clean($("#modelTestDescription").value),questionIds,status:"draft",updatedAt:firebase.firestore.FieldValue.serverTimestamp()};
 try{if(id)await db.collection("modelTests").doc(id).update(data);else await db.collection("modelTests").add({...data,createdAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:user.uid});msg("#modelTestMsg","মডেল টেস্ট খসড়া হিসেবে সংরক্ষিত হয়েছে।");e.target.reset();$("#modelTestId").value="";$("#modelTestDuration").value=30;$("#saveModelTest").textContent="মডেল টেস্ট খসড়া করুন";await loadModelQuestionPicker();await loadModelTests()}catch(err){msg("#modelTestMsg","সংরক্ষণ ব্যর্থ: "+err.message,true)}
});
$("#resetModelTest")?.addEventListener("click",()=>{$("#modelTestForm").reset();$("#modelTestId").value="";$("#modelTestDuration").value=30;$("#saveModelTest").textContent="মডেল টেস্ট খসড়া করুন";loadModelQuestionPicker()});

async function loadCirculars(){
 const box=$("#circularList");if(!box)return;box.textContent="তথ্য আনা হচ্ছে…";
 try{
  const snap=await db.collection("jobCirculars").orderBy("updatedAt","desc").limit(100).get();
  if(!snap.size){box.innerHTML='<div class="empty">এখনো কোনো চাকরির বিজ্ঞপ্তি যোগ করা হয়নি।</div>';return}
  box.innerHTML=snap.docs.map(d=>{const x=d.data();return '<article class="reviewitem"><span class="tag">'+(x.status==="published"?"প্রকাশিত":"খসড়া")+'</span><h3>'+esc(x.title)+'</h3><p>'+esc(x.organization)+' · '+esc(x.location||"কর্মস্থল উল্লেখ নেই")+'</p><p>শেষ তারিখ: '+esc(x.deadline||"উল্লেখ নেই")+'</p><div class="actions"><button class="secondary" data-edit-circular="'+d.id+'">সম্পাদনা</button><button class="primary" data-publish-circular="'+d.id+'">'+(x.status==="published"?"খসড়া করুন":"প্রকাশ করুন")+'</button><button class="danger" data-delete-circular="'+d.id+'">মুছুন</button></div></article>'}).join("");
  snap.docs.forEach(d=>{
   const x=d.data();
   box.querySelector('[data-edit-circular="'+d.id+'"]').onclick=()=>{$("#circularId").value=d.id;$("#circularTitle").value=x.title||"";$("#circularOrg").value=x.organization||"";$("#circularLocation").value=x.location||"";$("#circularDeadline").value=x.deadline||"";$("#circularDescription").value=x.description||"";$("#circularUrl").value=x.applyUrl||"";$("#saveCircular").textContent="পরিবর্তন সংরক্ষণ";$("#circularForm").scrollIntoView({behavior:"smooth"})};
   box.querySelector('[data-publish-circular="'+d.id+'"]').onclick=async()=>{try{await d.ref.update({status:x.status==="published"?"draft":"published",updatedAt:firebase.firestore.FieldValue.serverTimestamp()});await loadCirculars()}catch(e){msg("#circularMsg",e.message,true)}};
   box.querySelector('[data-delete-circular="'+d.id+'"]').onclick=async()=>{if(!confirm("এই বিজ্ঞপ্তিটি মুছে ফেলবেন?"))return;try{await d.ref.delete();await loadCirculars()}catch(e){msg("#circularMsg",e.message,true)}};
  });
 }catch(e){box.textContent="বিজ্ঞপ্তি লোড হয়নি: "+e.message}
}
$("#circularForm")?.addEventListener("submit",async e=>{
 e.preventDefault();const id=$("#circularId").value,title=clean($("#circularTitle").value),organization=clean($("#circularOrg").value),applyUrl=clean($("#circularUrl").value);
 if(!title||!organization){msg("#circularMsg","পদের নাম ও প্রতিষ্ঠানের নাম দিন।",true);return}
 if(applyUrl&&!/^https:\/\//i.test(applyUrl)){msg("#circularMsg","আবেদনের লিংক অবশ্যই https দিয়ে শুরু হতে হবে।",true);return}
 const data={title,organization,location:clean($("#circularLocation").value),deadline:clean($("#circularDeadline").value),description:clean($("#circularDescription").value),applyUrl,status:"draft",updatedAt:firebase.firestore.FieldValue.serverTimestamp()};
 try{if(id)await db.collection("jobCirculars").doc(id).update(data);else await db.collection("jobCirculars").add({...data,createdAt:firebase.firestore.FieldValue.serverTimestamp(),createdBy:user.uid});msg("#circularMsg","বিজ্ঞপ্তি খসড়া হিসেবে সংরক্ষিত হয়েছে।");e.target.reset();$("#circularId").value="";$("#saveCircular").textContent="খসড়া সংরক্ষণ";await loadCirculars()}catch(err){msg("#circularMsg","সংরক্ষণ ব্যর্থ: "+err.message,true)}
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

const adminPages={"students":["শিক্ষার্থী ব্যবস্থাপনা","শিক্ষার্থীর তালিকা, অ্যাকাউন্ট অবস্থা ও Block/Unblock পরিচালনার জন্য নিরাপদ student API ও Firestore rules প্রয়োজন।"],"exams":["পরীক্ষা ও মডেল টেস্ট","পরীক্ষা তৈরি, সময়সীমা, প্রশ্ন বণ্টন ও ফলাফল প্রকাশের backend এখনো যুক্ত হয়নি।"],"subjects":["বিষয় ও অধ্যায়","বিষয় ও অধ্যায়ের master data তৈরি করে Question Bank-এর সঙ্গে সংযুক্ত করা হবে।"],"previous":["বিগত বছরের প্রশ্ন","বিগত বছরের প্রশ্ন আলাদা করে পরীক্ষা, সাল ও সেট অনুযায়ী সাজানো হবে।"],"notices":["নোটিশ ও বিজ্ঞপ্তি","নোটিশ তৈরি এবং শিক্ষার্থীদের কাছে notification পাঠানোর ব্যবস্থা যুক্ত হবে।"],"subscription":["সাবস্ক্রিপশন","Premium plan, subscription status ও payment verification যুক্ত করা হবে।"],"reports":["প্রতিবেদন ও বিশ্লেষণ","শিক্ষার্থীর প্রস্তুতি, পরীক্ষা ও ব্যবহারের বাস্তব তথ্য থেকে রিপোর্ট তৈরি হবে।"],"admins":["প্রশাসক ও দায়িত্ব","Super Admin, Full Admin ও Limited Admin-এর role-based permission যুক্ত করা হবে।"],"logs":["কার্যক্রমের নথি","কে কখন কোন তথ্য তৈরি, পরিবর্তন বা মুছে ফেলেছে তার audit log সংরক্ষণ করা হবে।"],"settings":["সেটিংস","অ্যাপের সাধারণ কনফিগারেশন ও প্রশাসনিক সেটিংস এখানে থাকবে।"]};
function showAdminPage(page){document.querySelectorAll(".side-link").forEach(b=>b.classList.toggle("active",b.dataset.page===page));document.querySelectorAll(".page-view").forEach(s=>s.hidden=true);if(page==="overview"){$("#page-overview").hidden=false;return}if(page==="questions"){$("#questionStudio").hidden=false;activate("manual");return}if(page==="circulars"){$("#page-circulars").hidden=false;loadCirculars();return}if(page==="subjects"){$("#page-subjects").hidden=false;loadSubjects();return}if(page==="exams"){$("#page-exams").hidden=false;loadModelQuestionPicker();loadModelTests();return}if(page==="previous"){$("#page-previous").hidden=false;loadAdminPreviousQuestions();return}if(page==="notices"){$("#page-notices").hidden=false;loadNotices();return}const info=adminPages[page];if(info){$("#placeholderTitle").textContent=info[0];$("#placeholderDescription").textContent=info[1];$("#page-placeholder").hidden=false}}
document.querySelectorAll(".side-link").forEach(b=>b.addEventListener("click",()=>showAdminPage(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>showAdminPage(b.dataset.go)));
