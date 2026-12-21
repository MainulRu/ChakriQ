/* ChakriQ Smart Import v2: OCR text -> AI structured MCQs -> editable drafts. */
(()=>{
 "use strict";
 const $=s=>document.querySelector(s),API="https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev";
 let rows=[],warnings=[],parsedExam=null,parseDiagnostics={blocks:0,complete:0,missing:0};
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
   (q.aiSuggestion?'<div class="panel"><b>AI সংশোধনের প্রস্তাব</b><p>'+safe(q.aiSuggestion.reason||"")+"</p>"+(q.aiSuggestion.correctedQuestion?'<p>প্রশ্ন: '+safe(q.aiSuggestion.correctedQuestion)+"</p>":"")+(q.aiSuggestion.suggestedAnswer?'<p>প্রস্তাবিত উত্তর: '+labels[q.aiSuggestion.suggestedAnswer]+"</p>":"")+(q.aiSuggestion.hasChanges?'<button type="button" data-approve-ai="'+i+'">সংশোধন অনুমোদন করুন</button>':"<p>কোনো পরিবর্তন নেই</p>")+"</div>":"")+
   (q.warnings?.length?'<p class="msg">'+q.warnings.map(safe).join(" · ")+'</p>':"")+
   (q.answerSource==="ai_inferred"?'<p class="msg">AI উত্তর অনুমান করেছে—প্রকাশের আগে অবশ্যই যাচাই করুন।</p>':"")+
   '<p class="msg">পৃষ্ঠা: '+safe(q.sourcePage??"অজানা")+'</p></article>').join("");
  box.querySelectorAll("[data-smart-row]").forEach(card=>{
   const i=Number(card.dataset.smartRow);
   card.querySelectorAll("[data-field]").forEach(el=>el.addEventListener("input",()=>{rows[i][el.dataset.field]=el.value;refreshButton()}));
   card.querySelectorAll("[data-option]").forEach(el=>el.addEventListener("input",()=>{rows[i].options[el.dataset.option]=el.value;refreshButton()}));
  });
  box.querySelectorAll("[data-approve-ai]").forEach(el=>el.addEventListener("click",()=>{const q=rows[+el.dataset.approveAi],x=q?.aiSuggestion;if(!q||!x)return;if(x.correctedQuestion)q.questionText=x.correctedQuestion;if(x.correctedOptions)for(const k of ["A","B","C","D"])if(x.correctedOptions[k])q.options[k]=x.correctedOptions[k];if(["A","B","C","D"].includes(x.suggestedAnswer))q.correctOptionKey=x.suggestedAnswer;if(x.correctedExplanation)q.explanation=x.correctedExplanation;q.answerSource="admin_ai_review";q.aiSuggestion=null;render();msg("#smartMsg","অনুমোদিত সংশোধন প্রয়োগ হয়েছে।")}));
  const ai=document.createElement("button");ai.type="button";ai.className="secondary";ai.id="smartAiReview";ai.textContent="AI দিয়ে বানান ও উত্তর যাচাই";ai.onclick=reviewWithAi;box.appendChild(ai);
  const btn=document.createElement("button");btn.type="button";btn.className="primary";btn.id="smartSave";btn.textContent="সম্পূর্ণ প্রশ্নগুলো খসড়া হিসেবে সংরক্ষণ করুন";btn.onclick=saveRows;box.appendChild(btn);refreshButton();
 }
 function refreshButton(){const b=$("#smartSave");if(b)b.disabled=!rows.some(valid)}
 function bnDigits(s){return String(s||"").replace(/[০-৯]/g,d=>"০১২৩৪৫৬৭৮৯".indexOf(d)).replace(/[০-৯]/g,d=>"০১২৩৪৫৬৭৮৯".indexOf(d))}
 function answerMap(raw){
  const map={};const re=/(?:প্রশ্ন\s*)?([০-৯0-9]{1,3})\s*[).।:-]\s*([কখগঘABCD])/g;let m;
  while((m=re.exec(String(raw||"")))){const n=Number(bnDigits(m[1])),v=optionCodeLocal(m[2]);if(n&&v)map[n]=v}
  return map;
 }
 function optionCodeLocal(v){return({"ক":"A","খ":"B","গ":"C","ঘ":"D","A":"A","B":"B","C":"C","D":"D","১":"A","২":"B","৩":"C","৪":"D"})[String(v||"").trim().toUpperCase()]||""}
 function inferTopic(q,hintSubject,hintChapter){
  const t=q.toLocaleLowerCase();
  const groups=[
   ["বাংলা",["সমাস","সন্ধি","কারক","বিভক্তি","উপসর্গ","প্রত্যয়","বাগধারা","এক কথায়","কবিতা","সাহিত্য","রবীন্দ্র","নজরুল","বানান","ধ্বনি","পদ","বাক্য"]],
   ["English",["synonym","antonym","preposition","article","tense","voice","narration","right form","parts of speech","idiom","phrase","spelling"]],
   ["গণিত",["শতকরা","লাভ","ক্ষতি","অনুপাত","সমানুপাত","সুদ","ত্রিভুজ","বৃত্ত","ক্ষেত্রফল","পরিসীমা","সমীকরণ","গড়","সংখ্যা","ভগ্নাংশ","ল.সা.গু","গ.সা.গু"]],
   ["সাধারণ জ্ঞান",["বাংলাদেশ","মুক্তিযুদ্ধ","সংবিধান","জাতিসংঘ","রাজধানী","নদী","রাষ্ট্রপতি","প্রধানমন্ত্রী","ইতিহাস","ভূগোল","সাল কত"]],
   ["বিজ্ঞান",["পরমাণু","অণু","কোষ","উদ্ভিদ","প্রাণী","বল","শক্তি","বিদ্যুৎ","আলো","তাপ","রাসায়নিক","ভিটামিন","মানবদেহ"]],
   ["কম্পিউটার",["কম্পিউটার","ইন্টারনেট","সফটওয়্যার","হার্ডওয়্যার","প্রোগ্রাম","ডেটাবেজ","নেটওয়ার্ক","মাউস","কিবোর্ড"]]
  ];
  for(const [subject,words] of groups){const hit=words.find(w=>t.includes(w.toLocaleLowerCase()));if(hit)return{subject:hintSubject||subject,chapter:hintChapter||hit}}
  return{subject:hintSubject||"",chapter:hintChapter||""}
 }
 function repairOcrSpacing(line){
  // Use the exact same Bengali normalizer used immediately after PDF/OCR extraction.
  return typeof window.repairBanglaOcrText==="function"
   ? window.repairBanglaOcrText(line)
   : String(line||"").normalize("NFC").replace(/[\u00a0\t]+/g," ").trim();
 }
 function parseLocally(raw,subjectHint,chapterHint,answerKey){
  // Normalize OCR variants without changing the question's meaning.
  const text=String(raw||"").normalize("NFC").replace(/\r/g,"\n")
   .replace(/[০-৯]/g,d=>"০১২৩৪৫৬৭৮৯".indexOf(d))
   .replace(/[：﹕]/g,":").replace(/[．。]/g,".").replace(/[、，]/g,",")
   .replace(/[‐‑‒–—]/g,"-").replace(/[（]/g,"(").replace(/[）]/g,")")
   .replace(/[\u00a0\u2007\u202f\t]+/g," ")
   .split("\n").map(repairOcrSpacing).join("\n").replace(/\n{3,}/g,"\n\n");
  // A question number may be followed by punctuation or OCR-dropped spacing.
  const startRe=/(?:^|\n)\s*(?:(?:প্রশ্ন\s*(?:নং\s*)?|Q\s*\.?\s*)?\(?\s*([0-9]{1,3})\s*\)?\s*(?:[.)।:：-]|(?=\s+\S))\s*|প্রশ্ন\s*নং\s*([0-9]{1,3})\b)/g;
  const starts=[...text.matchAll(startRe)];
  parseDiagnostics={blocks:starts.length,complete:0,missing:0};
  if(!starts.length)return [];
  const answers=answerMap(answerKey),out=[];
  for(let i=0;i<starts.length;i++){
   const m=starts[i],num=Number(m[1]||m[2]),start=m.index+(m[0].startsWith("\n")?1:0),end=i+1<starts.length?starts[i+1].index:text.length;
   const block=text.slice(start,end).trim().replace(/^(?:(?:প্রশ্ন\s*(?:নং\s*)?|Q\s*\.?\s*)?\(?\s*[0-9]{1,3}\s*\)?\s*(?:[.)।:：-]|(?=\s+\S))\s*|প্রশ্ন\s*নং\s*[0-9]{1,3}\b)\s*/,"");
   const lines=block.split("\n").map(repairOcrSpacing).map(x=>x.trim()).filter(Boolean);
   const printedAnswer=block.match(/(?:সঠিক\s*উত্তর|উত্তর)\s*[:：-]?\s*([কখগঘABCD1-4])\s*[)）.।]?/i);
   const blockAnswer=printedAnswer?optionCodeLocal(printedAnswer[1]):"";
   let stem=[],options={A:"",B:"",C:"",D:""},current="";
   const marker=/^[\s]*[（(]?\s*([কখগঘABCD1-4])\s*[)）.、,;:：।-]\s*(.*)$/i;
   const inlineMarker=/(?:^|\s)[（(]?([কখগঘABCD1-4])[)）.、,;:：।-]\s*/gi;
   for(const line of lines){
    if(/(?:সঠিক\s*উত্তর|উত্তরমালা)\s*[:：-]?/i.test(line))continue;
    const om=line.match(marker);
    if(om){const k=optionCodeLocal(om[1]);if(k){options[k]=om[2].trim();current=k;continue}}
    const inline=[...line.matchAll(inlineMarker)];
    if(inline.length>=2){
     const first=inline[0].index||0;if(first>0)stem.push(line.slice(0,first).trim());
     for(let j=0;j<inline.length;j++){const k=optionCodeLocal(inline[j][1]),a=inline[j].index+inline[j][0].length,next=j+1<inline.length?inline[j+1].index:line.length;if(k)options[k]=line.slice(a,next).trim()}
     current="";continue;
    }
    // OCR sometimes puts only the option marker on one line and its text below.
    const labelOnly=line.match(/^[（(]?\s*([কখগঘABCD1-4])\s*[)）.、,;:：।-]?\s*$/i);
    if(labelOnly){current=optionCodeLocal(labelOnly[1]);continue}
    if(current)options[current]=(options[current]+" "+line).trim();else stem.push(line);
   }
   const questionText=stem.join(" ").replace(/\s+/g," ").trim();
   const topic=inferTopic(questionText,subjectHint,chapterHint);
   const complete=questionText.length>=5&&["A","B","C","D"].every(k=>options[k].trim().length>0);
   if(!complete){parseDiagnostics.missing++;continue}
   parseDiagnostics.complete++;
   const answer=answers[num]||blockAnswer;
   out.push({questionNumber:String(num),questionText,options,correctOptionKey:answer,subject:topic.subject,chapter:topic.chapter,explanation:"",difficulty:"medium",confidence:.78,answerSource:answer?"answer_key":"unknown",warnings:answer?[]:["উত্তরমালা না থাকায় সঠিক উত্তর যাচাই বাকি"],sourcePage:null,source:"script-parser"});
  }
  return out;
 }
 function splitIntoBatches(raw,maxChars=1000){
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
 $("#smartParse")?.addEventListener("click",async()=>{const text=$("#extractedText")?.value||"";if(text.trim().length<30){msg("#smartMsg","আগে সম্পূর্ণ PDF/ছবি থেকে লেখা সংগ্রহ করুন।",true);return}if(!availableExams.length)await loadExamOptions();const exam=examSnapshot();if(!exam.name||!exam.year){msg("#smartMsg","পরীক্ষার নাম ও সাল নির্বাচন করুন।",true);return}const parsed=parseLocally(text,clean($("#smartSubject").value),clean($("#smartChapter").value),clean($("#smartAnswerKey").value));const unique=new Map();parsed.forEach(q=>unique.set(norm(q.questionText),q));rows=[...unique.values()];warnings=["প্রশ্নগুলো Script দিয়ে সাজানো হয়েছে; AI প্রশ্ন তৈরি বা সাজায়নি।","উত্তরমালা না থাকলে সঠিক উত্তর Admin-কে যাচাই করতে হবে।"];parsedExam=exam;if(!rows.length){msg("#smartMsg",parseDiagnostics.blocks?("মোট "+parseDiagnostics.blocks+"টি সম্ভাব্য প্রশ্ন ব্লক পাওয়া গেছে, কিন্তু "+parseDiagnostics.missing+"টিতে প্রশ্ন/চারটি অপশন সম্পূর্ণ শনাক্ত হয়নি। OCR লেখায় প্রশ্ন নম্বর ও ক/খ/গ/ঘ বা A/B/C/D অপশন মিলিয়ে দেখুন।"): "কোনো প্রশ্ন নম্বর শনাক্ত হয়নি। OCR লেখায় প্রশ্ন নম্বর (যেমন ১। বা 1.) ও প্রতিটি অপশন আলাদা আছে কি না যাচাই করুন।",true);return}render();msg("#smartMsg","Script দিয়ে "+rows.length+"টি প্রশ্ন সাজানো হয়েছে। চাইলে AI যাচাই চালান।")});
 async function reviewWithAi(){const button=$("#smartAiReview");if(!button||!rows.length)return;if(!user){msg("#smartMsg","প্রশাসক হিসেবে লগইন করুন।",true);return}button.disabled=true;button.textContent="AI যাচাই করছে…";try{const idToken=await user.getIdToken(true),response=await fetch(API+"/questions/smart-import",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+idToken},body:JSON.stringify({mode:"review",questions:rows.map((q,index)=>({index,questionText:q.questionText,options:q.options,correctOptionKey:q.correctOptionKey,explanation:q.explanation}))}),signal:AbortSignal.timeout(90000)}),data=await response.json().catch(()=>({}));if(!response.ok||!data.success)throw Error(data.message||"AI যাচাই করা যায়নি");(data.suggestions||[]).forEach(x=>{const q=rows[Number(x.index)];if(q)q.aiSuggestion=x});render();msg("#smartMsg",(data.suggestions||[]).length+"টি প্রস্তাব পাওয়া গেছে। অনুমোদন ছাড়া কোনো পরিবর্তন হয়নি।")}catch(e){msg("#smartMsg",e.message||"AI যাচাই ব্যর্থ",true)}finally{button.disabled=false;button.textContent="AI দিয়ে বানান ও উত্তর যাচাই"}}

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
     const ref=db.collection("questions").doc(),data=docData({...q,question:q.questionText,source:q.source||"script-smart-import"},"draft");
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
 const parse=$("#smartParse");if(parse)parse.textContent="Script দিয়ে প্রশ্ন ও উত্তর সাজান";
})();