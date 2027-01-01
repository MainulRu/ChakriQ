/* ChakriQ Smart Import: deterministic Script parsing -> Admin-reviewed drafts. */
(()=>{
 "use strict";
 const $=s=>document.querySelector(s),API="https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev";
 let rows=[],warnings=[],parsedExam=null,parseDiagnostics={blocks:0,complete:0,missing:0};
 const labels={A:"ক",B:"খ",C:"গ",D:"ঘ"};
 const clean=v=>String(v??"").trim();
 const norm=s=>clean(s).toLocaleLowerCase().replace(/[\s\p{P}\p{S}]+/gu,"");
 const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const valid=q=>q.subject&&q.chapter&&q.questionText&&["A","B","C","D"].every(k=>String(q.options?.[k]||"").trim());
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
 function downloadReviewJson(){
  if(!rows.length){msg("#smartMsg","প্রথমে PDF থেকে প্রশ্ন সাজান।",true);return}
  const sourceFiles=Array.from($("#sourceFile")?.files||[]).map(f=>({name:f.name,size_bytes:f.size,type:f.type||"application/pdf"}));
  const questions=rows.map((q,i)=>({
   question_number:q.questionNumber||i+1,
   question:q.questionText||"",
   options:{A:q.options?.A||"",B:q.options?.B||"",C:q.options?.C||"",D:q.options?.D||""},
   correct_option:q.correctOptionKey||null,
   answer_source:q.answerSource||"unknown",
   explanation:q.explanation||"",
   subject:q.subject||"",
   chapter:q.chapter||"",
   source_page:q.sourcePage??null,
   confidence:q.confidence??null,
   review_status:"needs_human_review",
   warnings:q.warnings||[]
  }));
  const payload={
   schema_version:"1.0",
   title:"ChakriQ PDF extraction review draft",
   publish_status:"blocked_pending_original_pdf_verification",
   generated_at:new Date().toISOString(),
   exam:parsedExam||examSnapshot(),
   source_files:sourceFiles,
   summary:{detected_questions:questions.length,complete_questions:questions.filter(q=>q.question&&Object.values(q.options).every(Boolean)).length,needs_review:questions.length,confirmed_questions:0},
   questions,
   original_extracted_text:$("#extractedText")?.value||"",
   notes:["এটি পর্যালোচনা খসড়া; সরাসরি প্রকাশযোগ্য নয়।","প্রতিটি প্রশ্ন, অপশন, উত্তর ও ব্যাখ্যা মূল PDF-এর সঙ্গে মিলিয়ে যাচাই করতে হবে।","OCR বা AI-এর অনুমানকে PDF-প্রমাণ ছাড়া সঠিক তথ্য হিসেবে গ্রহণ করা যাবে না।"]
  };
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  const base=(sourceFiles[0]?.name||"chakriq-pdf").replace(/\\.pdf$/i,"").replace(/[^\\p{L}\\p{N}-]+/gu,"-").replace(/^-+|-+$/g,"")||"chakriq-pdf";
  a.href=url;a.download=base+"-questions-review.json";document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  msg("#smartMsg","পর্যালোচনা JSON ডাউনলোড হয়েছে। PDF যাচাই ছাড়া এটি প্রকাশ করা যাবে না।");
 }
 function render(){
  const box=$("#smartPreview");if(!box)return;
  const ready=rows.filter(valid).length;
  box.innerHTML='<div class="panel"><b>'+rows.length.toLocaleString("bn-BD")+'টি প্রশ্ন শনাক্ত হয়েছে</b><p>আমদানির জন্য প্রস্তুত: '+ready.toLocaleString("bn-BD")+'টি · সংশোধন প্রয়োজন: '+(rows.length-ready).toLocaleString("bn-BD")+'টি</p>'+
   (warnings.length?'<ul>'+warnings.map(x=>'<li>'+safe(x)+'</li>').join("")+'</ul>':"")+'</div>'+
   rows.map((q,i)=>'<article class="reviewitem" data-smart-row="'+i+'"><div class="actions"><b>প্রশ্ন '+safe(q.questionNumber||i+1)+'</b><span class="tag">'+safe(Math.round(q.confidence*100))+'% confidence</span>'+(q.topicConfidence?'<span class="tag">বিষয় প্রস্তাব · '+safe(Math.round(q.topicConfidence*100))+'%</span>':'<span class="tag">বিষয় নিজে নির্বাচন করুন</span>')+'<span class="tag">'+safe(q.answerSource==="ai_inferred"?"AI অনুমান করা উত্তর":q.answerSource==="unknown"?"উত্তর যাচাই বাকি":"উৎস থেকে পাওয়া উত্তর")+'</span></div>'+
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
  const exportBtn=document.createElement("button");exportBtn.type="button";exportBtn.className="secondary";exportBtn.id="smartExportJson";exportBtn.textContent="পর্যালোচনা JSON ডাউনলোড";exportBtn.onclick=downloadReviewJson;box.appendChild(exportBtn);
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
  // Explicit whole-file hints are honored only when the Admin deliberately fills them.
  if(clean(hintSubject))return{subject:clean(hintSubject),chapter:clean(hintChapter)||"অন্যান্য",confidence:1};
  const t=String(q||"").normalize("NFC").toLocaleLowerCase();
  const has=(words)=>words.some(w=>t.includes(w));
  const rules=[
   {subject:"বাংলা",terms:["সমাস","সন্ধি","কারক","বিভক্তি","উপসর্গ","প্রত্যয়","বাগধারা","এক কথায় প্রকাশ","শুদ্ধ বানান","ধ্বনি","পদ প্রকরণ","বাক্য","রবীন্দ্রনাথ","নজরুল","মাইকেল মধুসূদন","জীবনানন্দ","শামসুর রাহমান","সুকান্ত","মীর মশাররফ","বঙ্কিমচন্দ্র","কাজী নজরুল","বাংলা সাহিত","বাংলা ভাষা","চর্যাপদ","মঙ্গলকাব্য","কাব্য","উপন্যাস","নাটক","কবিতা"],chapters:[["ব্যাকরণ",["সমাস","সন্ধি","কারক","বিভক্তি","উপসর্গ","প্রত্যয়","ধ্বনি","পদ","বাক্য","বানান","বাগধারা"]],["সাহিত্য",["রবীন্দ্রনাথ","নজরুল","মাইকেল","জীবনানন্দ","শামসুর","সুকান্ত","মীর মশাররফ","বঙ্কিম","চর্যাপদ","মঙ্গলকাব্য","কাব্য","উপন্যাস","নাটক","কবিতা","সাহিত্য"]]]},
   {subject:"English",terms:["synonym","antonym","preposition","article","tense","voice","narration","right form","parts of speech","idiom","phrase","spelling","clause","sentence","verb","adjective","adverb","conjunction","pronoun","determiner","gerund","infinitive","transformation","degree","tag question","correct sentence","appropriate word","meaning of","opposite of","fill in the blank"],chapters:[["Grammar",["preposition","article","tense","voice","narration","parts of speech","clause","sentence","verb","adjective","adverb","conjunction","pronoun","gerund","infinitive","transformation","degree","tag question"]],["Vocabulary",["synonym","antonym","idiom","phrase","spelling","meaning of","opposite of","appropriate word"]]]},
   {subject:"গণিত",terms:["শতকরা","লাভ","ক্ষতি","অনুপাত","সমানুপাত","সুদ","ত্রিভুজ","বৃত্ত","ক্ষেত্রফল","পরিসীমা","সমীকরণ","গড়","ভগ্নাংশ","ল.সা.গু","গ.সা.গু","বর্গমূল","ঘনমূল","সরলীকরণ","মান নির্ণয়","সংখ্যার","সংখ্যা পদ্ধতি","ধারা","সম্ভাবনা","মুনাফা","কাজ ও সময়","নল ও চৌবাচ্চা","দূরত্ব","বেগ","সময় ও দূরত্ব","উৎপাদক","লগারিদম","সেটের","ম্যাট্রিক্স","সূচক","পরিমিতি"],chapters:[["পাটিগণিত",["শতকরা","লাভ","ক্ষতি","অনুপাত","সমানুপাত","সুদ","গড়","ভগ্নাংশ","ল.সা.গু","গ.সা.গু","মুনাফা","কাজ ও সময়","নল ও চৌবাচ্চা","দূরত্ব","বেগ","সংখ্যা"]],["বীজগণিত",["সমীকরণ","সরলীকরণ","উৎপাদক","লগারিদম","সূচক","ম্যাট্রিক্স","ধারা","সেটের"]],["জ্যামিতি",["ত্রিভুজ","বৃত্ত","ক্ষেত্রফল","পরিসীমা","পরিমিতি"]],["সম্ভাবনা ও পরিসংখ্যান",["সম্ভাবনা","মধ্যক","প্রচুরক","বিচ্যুতি"]]]},
   {subject:"সাধারণ বিজ্ঞান",terms:["পরমাণু","অণু","কোষ","উদ্ভিদ","প্রাণী","বল","শক্তি","বিদ্যুৎ","আলো","তাপ","রাসায়নিক","ভিটামিন","মানবদেহ","রক্ত","শ্বাসক্রিয়া","জীববিজ্ঞান","পদার্থবিজ্ঞান","রসায়ন","ব্যাকটেরিয়া","ভাইরাস","হরমোন","জিন","ডিএনএ","অম্ল","ক্ষার","ধাতু","পর্যায় সারণি","চৌম্বক","শব্দ তরঙ্গ","সালোকসংশ্লেষণ","পরিপাক"],chapters:[["জীববিজ্ঞান",["কোষ","উদ্ভিদ","প্রাণী","ভিটামিন","মানবদেহ","রক্ত","শ্বাসক্রিয়া","জীববিজ্ঞান","ব্যাকটেরিয়া","ভাইরাস","হরমোন","জিন","ডিএনএ","সালোকসংশ্লেষণ","পরিপাক"]],["পদার্থবিজ্ঞান",["বল","শক্তি","বিদ্যুৎ","আলো","তাপ","পদার্থবিজ্ঞান","চৌম্বক","শব্দ তরঙ্গ"]],["রসায়ন",["পরমাণু","অণু","রাসায়নিক","রসায়ন","অম্ল","ক্ষার","ধাতু","পর্যায় সারণি"]]]},
   {subject:"কম্পিউটার ও তথ্যপ্রযুক্তি",terms:["কম্পিউটার","ইন্টারনেট","সফটওয়্যার","হার্ডওয়্যার","প্রোগ্রাম","ডেটাবেজ","নেটওয়ার্ক","মাউস","কিবোর্ড","অপারেটিং সিস্টেম","প্রসেসর","মেমোরি","আইসিটি","তথ্যপ্রযুক্তি","সাইবার","ওয়েব ব্রাউজার","html","পাইথন","জাভাস্ক্রিপ্ট","অ্যালগরিদম","বাইনারি"],chapters:[["কম্পিউটার",["কম্পিউটার","সফটওয়্যার","হার্ডওয়্যার","প্রোগ্রাম","প্রসেসর","মেমোরি","অ্যালগরিদম"]],["ইন্টারনেট ও নেটওয়ার্ক",["ইন্টারনেট","ডেটাবেজ","নেটওয়ার্ক","সাইবার","ওয়েব","html","পাইথন","জাভাস্ক্রিপ্ট","বাইনারি","তথ্যপ্রযুক্তি","আইসিটি"]]]},
   {subject:"বাংলাদেশ বিষয়াবলি",terms:["বাংলাদেশের সংবিধান","মুক্তিযুদ্ধ","ভাষা আন্দোলন","বাংলাদেশের জাতীয়","বাংলাদেশের নদী","বাংলাদেশের ইতিহাস","বাংলাদেশের ভূগোল","বাংলাদেশের অর্থনীতি","বাংলাদেশের রাষ্ট্রপতি","বাংলাদেশের প্রধানমন্ত্রী","জাতীয় সংসদ","একুশে পদক","স্বাধীনতা পুরস্কার","বঙ্গবন্ধু","মুজিবনগর","ছয় দফা","বাংলাদেশের জেলা","বাংলাদেশের জনসংখ্যা","বাংলাদেশের কৃষি","বাংলাদেশের শিল্প","বাংলাদেশের সংস্কৃতি"],chapters:[["ইতিহাস ও মুক্তিযুদ্ধ",["মুক্তিযুদ্ধ","ভাষা আন্দোলন","ইতিহাস","বঙ্গবন্ধু","মুজিবনগর","ছয় দফা"]],["সংবিধান ও সরকার",["সংবিধান","রাষ্ট্রপতি","প্রধানমন্ত্রী","জাতীয় সংসদ","সরকার"]],["ভূগোল ও পরিবেশ",["নদী","ভূগোল","জেলা","জনসংখ্যা","পরিবেশ"]],["অর্থনীতি ও সমাজ",["অর্থনীতি","কৃষি","শিল্প","সংস্কৃতি","একুশে পদক","স্বাধীনতা পুরস্কার"]]]},
   {subject:"আন্তর্জাতিক বিষয়াবলি",terms:["জাতিসংঘ","সার্ক","আসিয়ান","ইউরোপীয় ইউনিয়ন","বিশ্বব্যাংক","আইএমএফ","নোবেল পুরস্কার","বিশ্বের রাজধানী","আন্তর্জাতিক সংস্থা","বিশ্বযুদ্ধ","ন্যাটো","ওআইসি","কমনওয়েলথ","জি-২০","ব্রিকস","আন্তর্জাতিক আদালত","বিশ্বের বৃহত্তম","বিশ্বের দীর্ঘতম","দেশের মুদ্রা","বিশ্বের পর্বত","মহাদেশ","প্রণালী","মহাসাগর"],chapters:[["আন্তর্জাতিক সংস্থা",["জাতিসংঘ","সার্ক","আসিয়ান","ইউরোপীয় ইউনিয়ন","বিশ্বব্যাংক","আইএমএফ","ন্যাটো","ওআইসি","কমনওয়েলথ","জি-২০","ব্রিকস","আন্তর্জাতিক আদালত"]],["বিশ্ব ইতিহাস ও ভূগোল",["বিশ্বযুদ্ধ","রাজধানী","মুদ্রা","পর্বত","মহাদেশ","প্রণালী","মহাসাগর","নোবেল"]]]},
   {subject:"ভূগোল ও পরিবেশ",terms:["ভূগোল","জলবায়ু","আবহাওয়া","মৌসুমি বায়ু","অক্ষাংশ","দ্রাঘিমাংশ","ভূমিকম্প","আগ্নেয়গিরি","মরুভূমি","হিমবাহ","বায়ুমণ্ডল","ওজোন স্তর","বনভূমি","প্রাকৃতিক সম্পদ","পরিবেশ দূষণ","জীববৈচিত্র্য"],chapters:[["ভূগোল",["ভূগোল","অক্ষাংশ","দ্রাঘিমাংশ","মরুভূমি","হিমবাহ","আগ্নেয়গিরি"]],["পরিবেশ ও জলবায়ু",["জলবায়ু","আবহাওয়া","মৌসুমি বায়ু","ভূমিকম্প","বায়ুমণ্ডল","ওজোন","বনভূমি","প্রাকৃতিক সম্পদ","দূষণ","জীববৈচিত্র্য"]]]},
   {subject:"অর্থনীতি",terms:["জিডিপি","জিএনপি","মুদ্রাস্ফীতি","রাজস্ব","মুদ্রানীতি","বাজেট","চাহিদা ও যোগান","অর্থনীতি","ব্যাংকিং","বৈদেশিক মুদ্রা","রপ্তানি","আমদানি","জাতীয় আয়","মাথাপিছু আয়","সুদের হার","শেয়ার বাজার","মূল্যস্ফীতি"],chapters:[["মৌলিক অর্থনীতি",["জিডিপি","জিএনপি","মুদ্রাস্ফীতি","চাহিদা","যোগান","জাতীয় আয়","মাথাপিছু আয়","মূল্যস্ফীতি"]],["ব্যাংকিং ও আর্থিক ব্যবস্থা",["ব্যাংকিং","মুদ্রানীতি","বাজেট","রাজস্ব","বৈদেশিক মুদ্রা","রপ্তানি","আমদানি","শেয়ার বাজার"]]]},
   {subject:"নৈতিকতা, মূল্যবোধ ও সুশাসন",terms:["নৈতিকতা","মূল্যবোধ","সুশাসন","জবাবদিহিতা","স্বচ্ছতা","দুর্নীতি","মানবাধিকার","আইনের শাসন","ন্যায়বিচার","সুশাসনের"],chapters:[["নৈতিকতা ও সুশাসন",["নৈতিকতা","মূল্যবোধ","সুশাসন","জবাবদিহিতা","স্বচ্ছতা","দুর্নীতি","মানবাধিকার","আইনের শাসন","ন্যায়বিচার"]]]},
   {subject:"মানসিক দক্ষতা",terms:["ধারাটি","পরবর্তী সংখ্যা","কোন সংখ্যাটি","যুক্তি","সাদৃশ্য","বেমানান","বর্ণ বিন্যাস","সংকেত","কোড","দিক নির্ণয়","ঘড়ির কাঁটা","ক্যালেন্ডার","চিত্র","ক্রম","series","analogy","odd one out","coding","decoding","logical reasoning"],chapters:[["যুক্তি ও বিশ্লেষণ",["যুক্তি","সাদৃশ্য","বেমানান","সংকেত","কোড","দিক নির্ণয়","series","analogy","odd one out","coding","decoding"]],["সংখ্যা ও চিত্র",["ধারাটি","পরবর্তী সংখ্যা","ঘড়ির কাঁটা","ক্যালেন্ডার","চিত্র","ক্রম"]]]},
   {subject:"সাধারণ জ্ঞান",terms:["সাধারণ জ্ঞান","কোন সালে","কবে প্রতিষ্ঠিত","প্রথম ব্যক্তি","সর্বোচ্চ","সর্বনিম্ন","আবিষ্কার করেন","আবিষ্কারক","পুরস্কার লাভ","কোন দেশ","কোন শহর"],chapters:[["সাধারণ জ্ঞান",["সাধারণ জ্ঞান","কোন সালে","কবে প্রতিষ্ঠিত","প্রথম ব্যক্তি","আবিষ্কার","আবিষ্কারক","পুরস্কার","কোন দেশ","কোন শহর"]]]}
  ];
  const scored=rules.map(r=>({...r,score:r.terms.reduce((n,w)=>n+(t.includes(w)?(w.length>=7?2:1):0),0)})).sort((a,b)=>b.score-a.score);
  // Math notation is a useful fallback when OCR loses Bengali topic words.
  const mathNotation=/(?:\d|[০-৯])\s*[+\-×÷=/%√^]\s*(?:\d|[০-৯])/.test(t);
  if(mathNotation&&(!scored[0]||scored[0].score<2))scored.unshift({subject:"গণিত",score:2,chapters:[["পাটিগণিত",[]],["বীজগণিত",[]]]});
  const top=scored[0],second=scored[1]?.score||0;
  if(!top||top.score<2||top.score-second<1)return{subject:"",chapter:"",confidence:0};
  const chapterScores=top.chapters.map(([name,words])=>({name,score:words.reduce((n,w)=>n+(t.includes(w)?(w.length>=7?2:1):0),0)})).sort((a,b)=>b.score-a.score);
  const chapter=clean(hintChapter)||(chapterScores[0]?.score>0?chapterScores[0].name:"অন্যান্য");
  return{subject:top.subject,chapter,confidence:Math.min(.99,top.score/(top.score+second+1))};
 }
 function isPdfNoiseLine(line){
  const s=String(line||"").trim();
  if(!s)return true;
  return /^(?:পৃষ্ঠা\s*[:：-]?\s*\d+|page\s*\d+|\d+\s*\/\s*\d+|সময়\s*[:：-]|সময়ঃ|পূর্ণমান|পরীক্ষার\s*সময়|নির্দেশনা|বিশেষ\s*নির্দেশনা|উত্তরমালা|সকল\s*প্রশ্নের\s*উত্তর|বিসিএস\s*প্রশ্নব্যাংক|প্রাথমিক\s*নিবন্ধন\s*পরীক্ষা|www\.|https?:\/\/|©|copyright)/i.test(s)
   || /^[|•·—_=\-\s]+$/.test(s)
   || /^(?:গণপ্রজাতন্ত্রী বাংলাদেশ সরকার|বাংলাদেশ সরকারি কর্ম কমিশন|সকল অধিকার সংরক্ষিত)/i.test(s);
 }
 function repairOcrSpacing(line){
  // Use the exact same Bengali normalizer used immediately after PDF/OCR extraction.
  return typeof window.repairBanglaOcrText==="function"
   ? window.repairBanglaOcrText(line)
   : String(line||"").normalize("NFC").replace(/[\u00a0\t]+/g," ").trim();
 }
 function parseLocally(raw,subjectHint,chapterHint,answerKey){
  // Never infer subject/chapter from question keywords or OCR header fragments.
  // Only explicit Admin-selected hints may be applied to every imported question.
  const sourceText=String(raw||"").normalize("NFC");
  subjectHint=clean(subjectHint);
  chapterHint=clean(chapterHint);
  // Normalize OCR variants without changing the question's meaning.
  let text=sourceText.replace(/\r/g,"\n")
   .replace(/[০-৯]/g,d=>"০১২৩৪৫৬৭৮৯".indexOf(d))
   .replace(/[：﹕]/g,":").replace(/[．。]/g,".").replace(/[、，]/g,",")
   .replace(/[‐‑‒–—]/g,"-").replace(/[（]/g,"(").replace(/[）]/g,")")
   .replace(/[\u00a0\u2007\u202f\t]+/g," ")
   .split("\n").map(repairOcrSpacing).join("\n").replace(/\n{3,}/g,"\n\n");
  // Numeric option labels (1-4) are converted only when a clear option sequence follows a question stem.
  const optionLines=text.split("\n");
  const numericOptionRe=/^\s*[（(]?([1-4])[)）.、,:：-]\s*(.+?)\s*$/;
  const hasQuestionStem=line=>/[A-Za-zঅ-হ]{5}/.test(String(line||""));
  for(let i=1;i<optionLines.length;i++){
   const prev=optionLines[i-1],first=optionLines[i].match(numericOptionRe);
   if(!first||first[1]!=="1"||!hasQuestionStem(prev))continue;
   const seq=optionLines.slice(i,i+4).map(x=>x.match(numericOptionRe));
   if(seq.length===4&&seq.every((m,k)=>m&&m[1]===String(k+1))){
    for(let k=0;k<4;k++)optionLines[i+k]=optionLines[i+k].replace(numericOptionRe,["ক) ","খ) ","গ) ","ঘ) "][k]+"$2");
    i+=3;
   }
  }
  text=optionLines.join("\n").replace(/(^|\s)([^\n]{5,}?)\s+1[).、,:：-]\s*(.+?)\s+2[).、,:：-]\s*(.+?)\s+3[).、,:：-]\s*(.+?)\s+4[).、,:：-]\s*(.+?)($|\n)/g,(m,prefix,stem,a,b,c,d,suffix)=>prefix+stem+" ক) "+a+" খ) "+b+" গ) "+c+" ঘ) "+d+suffix);
  // A question number may be followed by punctuation or OCR-dropped spacing.
  const startRe=/(?:^|\n)\s*(?:(?:প্রশ্ন\s*(?:নং\s*)?|Q\s*\.?\s*)\(?\s*([0-9]{1,3})\s*\)?\s*(?:[.)।:：-]|(?=\s))\s*|\(?\s*([0-9]{1,3})\s*\)?\s*[.)।:：-]\s*)/g;
  const starts=[...text.matchAll(startRe)];
  parseDiagnostics={blocks:starts.length,complete:0,missing:0};
  if(!starts.length)return [];
  const answers=answerMap(answerKey),out=[];
  for(let i=0;i<starts.length;i++){
   const m=starts[i],num=Number(m[1]||m[2]),start=m.index+(m[0].startsWith("\n")?1:0),end=i+1<starts.length?starts[i+1].index:text.length;
   const block=text.slice(start,end).trim().replace(/^(?:(?:প্রশ্ন\s*(?:নং\s*)?|Q\s*\.?\s*)\(?\s*[0-9]{1,3}\s*\)?\s*(?:[.)।:：-]|(?=\s))\s*|\(?\s*[0-9]{1,3}\s*\)?\s*[.)।:：-]\s*)/,"");
   const lines=block.split("\n").map(repairOcrSpacing).map(x=>x.trim()).filter(x=>x&&!isPdfNoiseLine(x));
   const printedAnswer=block.match(/(?:সঠিক\s*উত্তর|উত্তর)\s*[:：-]?\s*([কখগঘABCD])\s*[)）.।]?/i);
   const blockAnswer=printedAnswer?optionCodeLocal(printedAnswer[1]):"";
   let stem=[],options={A:"",B:"",C:"",D:""},current="";
   const marker=/^[\s]*[（(]?\s*([কখগঘABCD])\s*[)）.、,;:：।-]\s*(.*)$/i;
   const inlineMarker=/(?:^|\s)[（(]?([কখগঘABCD])[)）.、,;:：।-]\s*/gi;
   for(const line of lines){
    if(/(?:সঠিক\s*উত্তর|উত্তরমালা)\s*[:：-]?/i.test(line))continue;
    const inline=[...line.matchAll(inlineMarker)];
    if(inline.length>=2){
     const first=inline[0].index||0;if(first>0)stem.push(line.slice(0,first).trim());
     for(let j=0;j<inline.length;j++){const k=optionCodeLocal(inline[j][1]),a=inline[j].index+inline[j][0].length,next=j+1<inline.length?inline[j+1].index:line.length;if(k)options[k]=line.slice(a,next).trim()}
     current="";continue;
    }
    const om=line.match(marker);
    if(om){const k=optionCodeLocal(om[1]);if(k){options[k]=om[2].trim();current=k;continue}}
    // OCR sometimes puts only the option marker on one line and its text below.
    const labelOnly=line.match(/^[（(]?\s*([কখগঘABCD])\s*[)）.、,;:：।-]?\s*$/i);
    if(labelOnly){current=optionCodeLocal(labelOnly[1]);continue}
    if(current)options[current]=(options[current]+" "+line).trim();else stem.push(line);
   }
   const questionText=stem.join(" ").replace(/\s+/g," ").trim();
   const topic=inferTopic(questionText+" "+Object.values(options).join(" "),subjectHint,chapterHint);
   const uniqueOptions=new Set(Object.values(options).map(v=>norm(v)).filter(Boolean));
   const hasQuestionContent=(questionText.match(/[\p{L}]/gu)||[]).length>=12;
   const looksLikeMetadata=/^(?:নির্দেশনা|উত্তরমালা|পরীক্ষার সময়|পূর্ণমান|পৃষ্ঠা|page|বিষয়|সেট|সময়|তারিখ|প্রশ্নপত্র)/i.test(questionText);
   const complete=hasQuestionContent&&!looksLikeMetadata&&uniqueOptions.size===4&&["A","B","C","D"].every(k=>options[k].trim().length>=1);
   if(!questionText){parseDiagnostics.missing++;continue}
   if(complete)parseDiagnostics.complete++;else parseDiagnostics.missing++;
   const answer=answers[num]||blockAnswer;
   out.push({questionNumber:String(num),questionText,options,correctOptionKey:answer,subject:topic.subject,chapter:topic.chapter,topicConfidence:topic.confidence||0,explanation:"",difficulty:"medium",confidence:complete?.78:.35,answerSource:answer?"answer_key":"unknown",warnings:[...(complete?[]:["প্রশ্নের চারটি অপশন সম্পূর্ণ শনাক্ত হয়নি"]),...(!answer?["উত্তরমালা না থাকায় সঠিক উত্তর যাচাই বাকি"]:[])],sourcePage:null,source:"script-parser",incomplete:!complete});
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
 $("#smartParse")?.addEventListener("click",async()=>{const text=$("#extractedText")?.value||"";if(text.trim().length<30){msg("#smartMsg","আগে সম্পূর্ণ PDF/ছবি থেকে লেখা সংগ্রহ করুন।",true);return}if(!availableExams.length)await loadExamOptions();const exam=examSnapshot();if(!exam.name||!exam.year){msg("#smartMsg","পরীক্ষার নাম ও সাল নির্বাচন করুন।",true);return}const parsed=parseLocally(text,clean($("#smartSubject").value),clean($("#smartChapter").value),clean($("#smartAnswerKey").value));const unique=new Map();parsed.forEach(q=>{const key=norm(q.questionText);if(!unique.has(key))unique.set(key,q);else{const old=unique.get(key);old.duplicateOccurrences=(old.duplicateOccurrences||1)+1;old.warnings=[...(old.warnings||[]),"এই PDF-এ একই প্রশ্ন একাধিকবার পাওয়া গেছে; পরীক্ষার ইতিহাস যাচাই করুন।"]}});rows=[...unique.values()];warnings=["প্রশ্নগুলো Script দিয়ে সাজানো হয়েছে; বিষয়/অধ্যায় শুধু স্পষ্ট শব্দের মিল পেলে প্রস্তাব করা হয়েছে। প্রতিটি প্রস্তাব যাচাই করুন; অনিশ্চিত হলে বিষয় ও অধ্যায় নিজে নির্বাচন করুন। AI প্রশ্ন তৈরি বা সাজায়নি।","উত্তর না থাকলেও Draft হবে; অসম্পূর্ণ অপশন ও অনির্ধারিত বিষয়/অধ্যায় Preview-তে থাকবে, সংশোধন না করা পর্যন্ত Save হবে না।"];parsedExam=exam;if(!rows.length){msg("#smartMsg",parseDiagnostics.blocks?("মোট "+parseDiagnostics.blocks+"টি সম্ভাব্য প্রশ্ন ব্লক পাওয়া গেছে, কিন্তু "+parseDiagnostics.missing+"টিতে প্রশ্ন/চারটি অপশন সম্পূর্ণ শনাক্ত হয়নি। OCR লেখায় প্রশ্ন নম্বর ও ক/খ/গ/ঘ বা A/B/C/D অপশন মিলিয়ে দেখুন।"): "কোনো প্রশ্ন নম্বর শনাক্ত হয়নি। OCR লেখায় প্রশ্ন নম্বর (যেমন ১। বা 1.) ও প্রতিটি অপশন আলাদা আছে কি না যাচাই করুন।",true);return}render();const rejected=Math.max(0,parseDiagnostics.blocks-parseDiagnostics.complete),duplicates=Math.max(0,parseDiagnostics.complete-rows.length);msg("#smartMsg","Script দিয়ে "+rows.length+"টি আলাদা প্রশ্ন সাজানো হয়েছে। মোট প্রশ্ন ব্লক: "+parseDiagnostics.blocks+" | সম্পূর্ণ MCQ: "+parseDiagnostics.complete+" | অসম্পূর্ণ/বাদ: "+rejected+" | ডুপ্লিকেট বাদ: "+duplicates+". চাইলে AI যাচাই চালান।")});
 async function reviewWithAi(){
  const button=$("#smartAiReview");if(!button||!rows.length)return;
  if(!user){msg("#smartMsg","প্রশাসক হিসেবে লগইন করুন।",true);return}
  button.disabled=true;
  const batchSize=8,concurrency=2,total=Math.ceil(rows.length/batchSize),batches=[];
  for(let i=0;i<rows.length;i+=batchSize)batches.push({start:i,questions:rows.slice(i,i+batchSize)});
  let completed=0,failed=0,found=0,next=0,token="";
  rows.forEach(q=>{q.aiSuggestion=null});
  button.textContent="AI যাচাই প্রস্তুত হচ্ছে…";
  try{
   token=await user.getIdToken(true);
   async function runBatch(batch){
    const payload=batch.questions.map((q,j)=>({index:batch.start+j,questionText:q.questionText,options:q.options,correctOptionKey:q.correctOptionKey,explanation:q.explanation}));
    const response=await fetch(API+"/questions/smart-import",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({mode:"review",questions:payload}),signal:AbortSignal.timeout(90000)});
    const data=await response.json().catch(()=>({}));
    if(!response.ok||!data.success)throw Error(data.message||"AI যাচাই করা যায়নি");
    (data.suggestions||[]).forEach(x=>{const index=Number(x.index),q=rows[index];if(q&&index>=batch.start&&index<batch.start+batch.questions.length){q.aiSuggestion=x;found++}});
   }
   async function worker(){
    while(true){
     const index=next++;if(index>=batches.length)return;
     const batch=batches[index];
     try{await runBatch(batch)}catch(e){failed++;console.warn("AI review batch failed",batch.start,e)}
     completed++;
     button.textContent="AI যাচাই চলছে… "+completed+"/"+total+" ব্যাচ";
     msg("#smartMsg","AI যাচাই চলছে: "+Math.min(rows.length,completed*batchSize)+"/"+rows.length+"টি প্রশ্ন পরীক্ষা হয়েছে · সমস্যা পাওয়া গেছে "+found+"টি · ব্যর্থ ব্যাচ "+failed+"টি।");
    }
   }
   await Promise.all(Array.from({length:Math.min(concurrency,batches.length)},worker));
   render();
   if(failed===total)msg("#smartMsg","AI সেবা এখন ব্যস্ত/সীমায় পৌঁছেছে। কোনো প্রশ্ন পরিবর্তন হয়নি; কিছুক্ষণ পর আবার চেষ্টা করুন।",true);
   else msg("#smartMsg",rows.length+"টি প্রশ্নের মধ্যে "+found+"টিতে সংশোধনের প্রস্তাব পাওয়া গেছে · "+(rows.length-found)+"টিতে AI কোনো পরিবর্তনের প্রস্তাব দেয়নি · "+failed+"টি ব্যাচ যাচাই হয়নি। অনুমোদন ছাড়া কোনো পরিবর্তন হয়নি।",failed>0);
  }catch(e){msg("#smartMsg",e.message||"AI যাচাই ব্যর্থ",true)}
  finally{button.disabled=false;button.textContent="AI দিয়ে বানান ও উত্তর যাচাই"}
 }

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
     batch.set(ref,data);if(["A","B","C","D"].includes(q.correctOptionKey))batch.set(db.collection("questionAnswers").doc(ref.id),{correctOptionKey:q.correctOptionKey,updatedAt:firebase.firestore.FieldValue.serverTimestamp(),updatedBy:user.uid});
    }
    try{await batch.commit();saved+=chunk.length}catch(e){failed+=chunk.length;console.error("Smart Import batch failed",e)}
   }
   msg("#smartMsg",saved+"টি নতুন প্রশ্ন খসড়া হয়েছে · "+duplicates+"টি আগে থাকা/একই ফাইলের প্রশ্নে পুনরাবৃত্তির তথ্য যোগ হয়েছে · "+incomplete+"টি অসম্পূর্ণ বাদ · "+failed+"টি সংরক্ষণ ব্যর্থ।",failed>0);
   if(saved||duplicates){$("#smartPreview").innerHTML="";rows=[];await loadReview()}
  }catch(e){msg("#smartMsg","সংরক্ষণ ব্যর্থ: "+(e.message||e),true)}
  finally{button.disabled=false}
 }
 $("#smartClear")?.addEventListener("click",()=>{rows=[];warnings=[];parsedExam=null;$("#smartPreview").innerHTML="";$("#smartAnswerKey").value="";msg("#smartMsg","Smart Import preview পরিষ্কার হয়েছে।")});
 const parse=$("#smartParse");if(parse)parse.textContent="Script দিয়ে প্রশ্ন ও অপশন শনাক্ত করুন";
})();