/* ChakriQ Smart Import v2: OCR text -> AI structured MCQs -> editable drafts. */
(()=>{
 "use strict";
 const $=s=>document.querySelector(s),API="https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev";
 let rows=[],warnings=[],parsedExam=null;
 const labels={A:"ক",B:"খ",C:"গ",D:"ঘ"};
 const clean=v=>String(v??"").trim();
 const norm=s=>clean(s).toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu,"");
 const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const valid=q=>q.subject&&q.chapter&&q.questionText&&["A","B","C","D"].every(k=>q.options[k])&&["A","B","C","D"].includes(q.correctOptionKey);
 let availableExams=[];
 const examSelect=$("#smartExamSelect");
 async function loadExamOptions(){
  if(!examSelect||!db||!user)return;
  examSelect.innerHTML='<option value="">পরীক্ষা নির্বাচন করুন</option>';
  try{
   const snap=await db.collection("examMetadata").orderBy("createdAt","desc").limit(100).get();
   availableExams=snap.docs.map(d=>({id:d.id,...d.data()}));
   examSelect.innerHTML='<option value="">পরীক্ষা নির্বাচন করুন</option>'+availableExams.map(x=>'<option value="'+safe(x.id)+'">'+safe(x.name)+' · '+safe(x.year||"সাল উল্লেখ নেই")+(x.stage?" · "+safe(x.stage):"")+'</option>').join("");
   const preferred=availableExams.find(x=>x.id===examMeta?.id)||availableExams[0];
   if(preferred)examSelect.value=preferred.id;
   if(!availableExams.length)examSelect.innerHTML='<option value="">আগে প্রতিষ্ঠানভিত্তিক তথ্য সংরক্ষণ করুন</option>';
  }catch(e){examSelect.innerHTML='<option value="">পরীক্ষার তথ্য লোড হয়নি — আবার চেষ্টা করুন</option>';msg("#smartMsg","পরীক্ষার তথ্য লোড করা যায়নি: "+e.message,true)}
 }
 window.addEventListener("chakriq:exam-metadata-ready",loadExamOptions);
 loadExamOptions();
 const examSnapshot=()=>{
  const x=availableExams.find(item=>item.id===examSelect?.value)||{};
  return{metadataId:x.id||"",categoryId:clean(x.categoryId),name:clean(x.name),year:x.year||"",stage:clean(x.stage),set:clean(x.set),date:clean(x.date),source:clean(x.source),sourceTitle:clean(x.sourceTitle),sourceUrl:clean(x.sourceUrl),rightsStatus:clean(x.rightsStatus)||"pending",rightsReference:clean(x.rightsReference)}
 };
 function render(){
  const box=$("#smartPreview");if(!box)return;
  const ready=rows.filter(valid).length;
  box.innerHTML='<div class="panel"><b>'+rows.length.toLocaleString("bn-BD")+'টি প্রশ্ন শনাক্ত হয়েছে</b><p>আমদানির জন্য প্রস্তুত: '+ready.toLocaleString("bn-BD")+'টি · সংশোধন প্রয়োজন: '+(rows.length-ready).toLocaleString("bn-BD")+'টি</p>'+
   (warnings.length?'<ul>'+warnings.map(x=>'<li>'+safe(x)+'</li>').join("")+'</ul>':"")+'</div>'+
   rows.map((q,i)=>'<article class="reviewitem" data-smart-row="'+i+'"><div class="actions"><b>প্রশ্ন '+safe(q.questionNumber||i+1)+'</b><span class="tag">'+safe(Math.round(q.confidence*100))+'% confidence</span><span class="tag">'+safe(q.answerSource==="ai_inferred"?"AI অনুমান করা উত্তর":q.answerSource==="unknown"?"উত্তর যাচাই বাকি":"উৎস থেকে পাওয়া উত্তর")+'</span></div>'+
   '<label>প্রশ্ন<textarea rows="2" data-field="questionText">'+safe(q.questionText)+'</textarea></label>'+
   '<div class="formgrid"><label>বিষয়<input data-field="subject" value="'+safe(q.subject)+'"></label><label>অধ্যায়<input data-field="chapter" value="'+safe(q.chapter)+'"></label>'+
   ["A","B","C","D"].map(k=>'<label>অপশন '+labels[k]+'<input data-option="'+k+'" value="'+safe(q.options[k])+'"></label>').join("")+
   '<label>সঠিক উত্তর<select data-field="correctOptionKey"><option value="">নির্বাচন করুন</option>'+["A","B","C","D"].map(k=>'<option value="'+k+'" '+(q.correctOptionKey===k?"selected":"")+'>'+labels[k]+'</option>').join("")+'</select></label>'+
   '<label>কঠিনতা<select data-field="difficulty"><option value="easy" '+(q.difficulty==="easy"?"selected":"")+'>সহজ</option><option value="medium" '+(q.difficulty==="medium"?"selected":"")+'>মাঝারি</option><option value="hard" '+(q.difficulty==="hard"?"selected":"")+'>কঠিন</option></select></label>'+
   '<label class="wide">ব্যাখ্যা<textarea rows="2" data-field="explanation">'+safe(q.explanation)+'</textarea></label></div>'+
   (q.warnings?.length?'<p class="msg">'+q.warnings.map(safe).join(" · ")+'</p>':"")+
   (q.answerSource==="ai_inferred"?'<p class="msg">AI উত্তর অনুমান করেছে—প্রকাশের আগে অবশ্যই যাচাই করুন।</p>':"")+
   '<p class="msg">পৃষ্ঠা: '+safe(q.sourcePage??"অজানা")+'</p></article>').join("");
  box.querySelectorAll("[data-smart-row]").forEach(card=>{
   const i=Number(card.dataset.smartRow);
   card.querySelectorAll("[data-field]").forEach(el=>el.addEventListener("input",()=>{rows[i][el.dataset.field]=el.value;refreshButton()}));
   card.querySelectorAll("[data-option]").forEach(el=>el.addEventListener("input",()=>{rows[i].options[el.dataset.option]=el.value;refreshButton()}));
  });
  const btn=document.createElement("button");btn.type="button";btn.className="primary";btn.id="smartSave";btn.textContent="সম্পূর্ণ প্রশ্নগুলো খসড়া হিসেবে সংরক্ষণ করুন";btn.onclick=saveRows;box.appendChild(btn);refreshButton();
 }
 function refreshButton(){const b=$("#smartSave");if(b)b.disabled=!rows.some(valid)}
 function splitIntoBatches(raw,maxChars=2800){
  // Keep page headers and question blocks together; split on question-number
  // boundaries before falling back to line boundaries. Small overlap helps
  // recover a question whose stem/options straddle a page boundary.
  const batches=[];let current="",lastPage="";
  const flush=()=>{if(current.trim())batches.push(current.trim());current=""};
  const pageBlocks=raw.split(/(?=\n\[(?:ফাইল|ছবি):)/g).filter(x=>x.trim());
  for(const block of (pageBlocks.length?pageBlocks:[raw])){
   const header=(block.match(/^\s*\[(?:ফাইল|ছবি):[^\n]+\]/)||[])[0]||"";
   const body=header?block.slice(block.indexOf(header)+header.length):block;
   const questionParts=body.split(/(?=^\s*(?:প্রশ্ন\s*)?(?:\d{1,3}|[০-৯]{1,3})[.)।:、]\s*)/m).filter(x=>x.trim());
   const parts=questionParts.length>1?questionParts:body.split(/(?<=\n)/);
   for(let part of parts){
    const prefix=header&&header!==lastPage?header+"\n":"";
    if(part.length>maxChars){
     if(current.trim())flush();
     let rest=part;
     while(rest.length>maxChars){
      let cut=rest.lastIndexOf("\n",maxChars);
      if(cut<Math.floor(maxChars*.55))cut=rest.lastIndexOf(" ",maxChars);
      if(cut<Math.floor(maxChars*.55))cut=maxChars;
      batches.push((prefix+rest.slice(0,cut)).trim());rest=rest.slice(cut);lastPage=header;
     }
     current=prefix+rest;lastPage=header;continue;
    }
    if(current.length+prefix.length+part.length>maxChars)flush();
    current+=prefix+part;lastPage=header;
   }
  }
  flush();return batches;
 }
 const waitBetweenAiBatches=()=>new Promise(resolve=>setTimeout(resolve,18000));
 $("#smartParse")?.addEventListener("click",async()=>{
  const text=$("#extractedText")?.value||"";
  if(text.trim().length<30){msg("#smartMsg","আগে সম্পূর্ণ PDF/ছবি থেকে লেখা সংগ্রহ করুন।",true);return}
  if(!availableExams.length)await loadExamOptions();
  const selectedExam=examSnapshot();
  if(!selectedExam.name||!selectedExam.year){msg("#smartMsg","প্রতিষ্ঠানভিত্তিক তথ্য থেকে পরীক্ষার নাম ও সালসহ একটি পরীক্ষা নির্বাচন করুন।",true);return}
  const batches=splitIntoBatches(text);
  if(!batches.length){msg("#smartMsg","বিশ্লেষণের মতো লেখা পাওয়া যায়নি।",true);return}
  const button=$("#smartParse");button.disabled=true;button.textContent="AI প্রশ্নপত্র বিশ্লেষণ করছে…";
  try{
   if(!user)throw Error("প্রশাসক হিসেবে লগইন করুন।");
   const exam=selectedExam;
   let idToken=await user.getIdToken(true);const allQuestions=[],allWarnings=[];
   for(let i=0;i<batches.length;i++){
    msg("#smartMsg","PDF বিশ্লেষণ: অংশ "+(i+1)+"/"+batches.length+" · আগের অংশের ফলাফলও একত্র করা হচ্ছে…");
    if(i>0){msg("#smartMsg","AI Provider-এর Token সীমা মেনে পরের অংশের আগে অপেক্ষা করা হচ্ছে… ("+(i+1)+"/"+batches.length+")");await waitBetweenAiBatches()}
    let response,data,lastError="";
    for(let attempt=0;attempt<3;attempt++){
     try{
      response=await fetch(API+"/questions/smart-import",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+idToken},body:JSON.stringify({text:batches[i],subjectHint:clean($("#smartSubject").value),chapterHint:clean($("#smartChapter").value),answerKey:clean($("#smartAnswerKey").value),exam}),signal:AbortSignal.timeout(90000)});
      data=await response.json().catch(()=>({}));
      if(response.ok&&data.success)break;
      lastError=data.message||("HTTP "+response.status);
      if(![408,425,429,500,502,503,504].includes(response.status)||attempt===2)break;
     }catch(err){lastError=err.message||"Network error";if(attempt===2)break}
     const delay=12000*(attempt+1);msg("#smartMsg","AI সাময়িকভাবে ব্যস্ত। "+Math.round(delay/1000)+" সেকেন্ড পরে আবার চেষ্টা হচ্ছে…");await new Promise(resolve=>setTimeout(resolve,delay));
     idToken=await user.getIdToken(true);
    }
    if(!response?.ok||!data?.success){const diagnostic=data?.diagnosticId?" (ডায়াগনস্টিক ID: "+data.diagnosticId+")":"";throw Error("অংশ "+(i+1)+" বিশ্লেষণ ব্যর্থ: "+(lastError||"AI সেবা ব্যর্থ হয়েছে।")+diagnostic+"। OCR লেখা ও আগের অংশের ফলাফল অক্ষত আছে।");}
    const found=(data.questions||[]).map(q=>({...q,subject:clean(q.subject)||clean($("#smartSubject").value),chapter:clean(q.chapter)||clean($("#smartChapter").value),question:q.questionText,source:"ai-smart-import"}));\n    if(!found.length)allWarnings.push("অংশ "+(i+1)+": AI কোনো প্রশ্ন শনাক্ত করেনি; OCR লেখা যাচাই করুন।");
    allQuestions.push(...found);
    (data.documentWarnings||[]).forEach(w=>allWarnings.push("অংশ "+(i+1)+": "+w));
    rows=allQuestions.slice();warnings=allWarnings.slice();parsedExam=selectedExam;render();
   }
   rows=allQuestions;warnings=allWarnings;parsedExam=selectedExam;
   if(!rows.length)throw Error("প্রশ্ন শনাক্ত হয়নি। OCR লেখা ও পৃষ্ঠার মান যাচাই করুন।");
   render();msg("#smartMsg",batches.length+"টি অংশ বিশ্লেষণ করে "+rows.length+"টি প্রশ্ন পাওয়া গেছে। সব প্রশ্ন Preview-তে একত্র করা হয়েছে; উত্তর যাচাই করুন।");
  }catch(e){msg("#smartMsg",e.message||"Smart Import ব্যর্থ হয়েছে।",true)}
  finally{button.disabled=false;button.textContent="AI দিয়ে প্রশ্ন ও উত্তর সাজান"}
 });
 async function existingDocs(sid){
  const found=new Map();let query=db.collection("questions").where("subjectId","==",sid).orderBy(firebase.firestore.FieldPath.documentId()).limit(400),snap;
  do{snap=await query.get();snap.docs.forEach(d=>found.set(norm(d.data().questionText),d));if(snap.size===400)query=query.startAfter(snap.docs[snap.docs.length-1]);}while(snap.size===400);
  return found;
 }
 async function saveRows(){
  const button=$("#smartSave");button.disabled=true;let saved=0,duplicates=0,failed=0,incomplete=0;
  try{
   const exam=parsedExam||examSnapshot(),validRows=rows.filter(valid);
   if(!exam.name||!exam.year)throw Error("খসড়া সংরক্ষণের আগে পরীক্ষার নাম ও সাল নির্বাচন করুন।");incomplete=rows.length-validRows.length;
   if(!validRows.length)throw Error("সম্পূর্ণ প্রশ্ন পাওয়া যায়নি।");
   const bySubject=new Map(),seen=new Set();
   for(const q of validRows){const sid=subjectId(q.subject);if(!bySubject.has(sid))bySubject.set(sid,await existingDocs(sid));}
   const newRows=[],updates=[];
   for(const q of validRows){
    const sid=subjectId(q.subject),key=norm(q.questionText),identity=sid+":"+key;
    if(seen.has(identity)){duplicates++;continue}seen.add(identity);
    const prior=bySubject.get(sid).get(key);
    if(prior){const old=prior.data(),legacyKey=["A","B","C","D"].includes(old.correctOptionKey)?old.correctOptionKey:"";if(exam.name||legacyKey){updates.push({ref:prior.ref,id:prior.id,exam,legacyKey})}duplicates++;continue}
    newRows.push(q);
   }
   for(let i=0;i<updates.length;i+=200){
    const batch=db.batch();updates.slice(i,i+200).forEach(x=>{const patch={updatedAt:firebase.firestore.FieldValue.serverTimestamp()};if(x.exam.name){patch.exam=x.exam;patch.examCategory=x.exam.categoryId||"";patch.examAppearances=firebase.firestore.FieldValue.arrayUnion(x.exam)}if(x.legacyKey){patch.correctOptionKey=firebase.firestore.FieldValue.delete();patch.answerKeySeparated=true;batch.set(db.collection("questionAnswers").doc(x.id),{correctOptionKey:x.legacyKey,updatedAt:firebase.firestore.FieldValue.serverTimestamp(),updatedBy:user.uid},{merge:true})}batch.update(x.ref,patch)});
    await batch.commit();
   }
   for(let i=0;i<newRows.length;i+=200){
    const batch=db.batch(),chunk=newRows.slice(i,i+200);
    for(const q of chunk){
     const ref=db.collection("questions").doc(),data=docData({...q,question:q.questionText,source:"ai-smart-import"},"draft");
     data.exam=exam;data.examCategory=exam.categoryId||"";data.examAppearances=exam.name?[exam]:[];data.sourceMetadata={title:exam.sourceTitle||"",url:exam.sourceUrl||"",rightsStatus:exam.rightsStatus||"pending",rightsReference:exam.rightsReference||"",sourceType:exam.source||""};data.sourcePage=q.sourcePage??null;data.answerSource=q.answerSource||"unknown";data.aiConfidence=q.confidence||0;
     batch.set(ref,data);batch.set(db.collection("questionAnswers").doc(ref.id),answerData(q));
    }
    try{await batch.commit();saved+=chunk.length}catch(e){failed+=chunk.length;console.error("Smart Import batch failed",e)}
   }
   msg("#smartMsg",saved+"টি নতুন প্রশ্ন খসড়া হয়েছে · "+duplicates+"টি আগে থাকা/একই ফাইলের প্রশ্নে পুনরাবৃত্তির তথ্য যোগ হয়েছে · "+incomplete+"টি অসম্পূর্ণ বাদ · "+failed+"টি সংরক্ষণ ব্যর্থ।",failed>0);
   if(saved||duplicates){$("#smartPreview").innerHTML="";rows=[];await loadReview()}
  }catch(e){msg("#smartMsg","সংরক্ষণ ব্যর্থ: "+(e.message||e),true)}
  finally{button.disabled=false}
 }
 $("#smartClear")?.addEventListener("click",()=>{rows=[];warnings=[];parsedExam=null;$("#smartPreview").innerHTML="";$("#smartAnswerKey").value="";msg("#smartMsg","Smart Import preview পরিষ্কার হয়েছে।")});
 const parse=$("#smartParse");if(parse)parse.textContent="AI দিয়ে প্রশ্ন ও উত্তর সাজান";
})();