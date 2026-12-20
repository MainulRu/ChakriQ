const subjects=[
{id:"bn",name:"বাংলা",sub:"ব্যাকরণ ও সাহিত্য",icon:"অ",chapters:["ব্যাকরণ","বাংলা সাহিত্য","শুদ্ধ বানান"]},
{id:"en",name:"English",sub:"Grammar & Vocabulary",icon:"A",chapters:["Parts of Speech","Tense","Vocabulary"]},
{id:"math",name:"গণিত",sub:"পাটিগণিত ও বীজগণিত",icon:"∑",chapters:["পাটিগণিত","বীজগণিত","জ্যামিতি"]},
{id:"gk",name:"সাধারণ জ্ঞান",sub:"বাংলাদেশ ও আন্তর্জাতিক",icon:"🌐",chapters:["বাংলাদেশ বিষয়াবলি","আন্তর্জাতিক বিষয়াবলি"]},
{id:"science",name:"সাধারণ বিজ্ঞান",sub:"পদার্থ, রসায়ন ও জীববিজ্ঞান",icon:"⚛",chapters:["পদার্থবিজ্ঞান","রসায়ন","জীববিজ্ঞান"]},
{id:"ict",name:"কম্পিউটার",sub:"ICT ও প্রযুক্তি",icon:"⌘",chapters:["কম্পিউটার বেসিক","তথ্য ও যোগাযোগ প্রযুক্তি"]}
];
const sampleQuestion={id:"demo-math-001",subjectId:"math",chapter:"পাটিগণিত",question:"৫ + ৭ = কত?",options:{A:"১০",B:"১১",C:"১২",D:"১৩"},correct:"C",explanation:"৫-এর সঙ্গে ৭ যোগ করলে ফলাফল ১২ হয়।",difficulty:"সহজ",history:[]};
const $=s=>document.querySelector(s),home=$("#homeView"),bank=$("#bankView"),toast=$("#toast");let activeSubject=null,toastTimer;
function notify(t){toast.textContent=t;toast.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove("show"),2200)}
$("#todayDate").textContent=new Intl.DateTimeFormat("bn-BD",{weekday:"long",day:"numeric",month:"long"}).format(new Date());
function showHome(){home.classList.remove("view-hidden");bank.classList.add("view-hidden");setNav("home");window.scrollTo(0,0)}
function showBank(){home.classList.add("view-hidden");bank.classList.remove("view-hidden");renderSubjects();setNav("bank");window.scrollTo(0,0)}
function setNav(key){document.querySelectorAll(".bottom-nav a").forEach(a=>a.classList.toggle("active",a.dataset.nav===key))}
function renderHomeSubjects(){ $("#homeSubjects").innerHTML=subjects.map((s,i)=>'<button class="subject-card tone-card tone-'+i+'" data-home-sub="'+s.id+'"><span class="subject-icon">'+s.icon+'</span><span><b>'+s.name+'</b><small>'+s.sub+'</small></span><span class="subject-count">খুলুন →</span></button>').join("");document.querySelectorAll("[data-home-sub]").forEach(b=>b.onclick=()=>{showBank();openSubject(b.dataset.homeSub)})}
function head(title,desc,back=true){return '<div class="view-head">'+(back?'<button class="back-btn" id="goBack">← ফিরে যান</button>':'')+'<div><h1>'+title+'</h1><p>'+desc+'</p></div></div>'}
function renderSubjects(){bank.innerHTML=head("প্রশ্ন ব্যাংক","বিষয় নির্বাচন করে অধ্যায়ভিত্তিক MCQ অনুশীলন করুন",false)+'<div class="bank-grid">'+subjects.map(s=>'<button class="bank-tile" data-sub="'+s.id+'"><span class="tile-symbol">'+s.icon+'</span><span><b>'+s.name+'</b><small>'+s.sub+'</small></span></button>').join("")+'</div>';bank.querySelectorAll("[data-sub]").forEach(b=>b.onclick=()=>openSubject(b.dataset.sub))}
function openSubject(id){activeSubject=subjects.find(s=>s.id===id);bank.innerHTML='<div class="crumbs"><button id="crumbBank">প্রশ্ন ব্যাংক</button> / '+activeSubject.name+'</div>'+head(activeSubject.name,"অধ্যায় নির্বাচন করুন")+'<div class="chapter-list">'+activeSubject.chapters.map((c,i)=>'<button class="chapter-tile" data-chapter="'+i+'"><span class="chapter-meta"><b>'+c+'</b><small>'+(id==="math"&&i===0?"১টি নমুনা প্রশ্ন":"প্রশ্ন যোগ হলে এখানে দেখাবে")+'</small></span><span class="arrow">→</span></button>').join("")+'</div>';$("#goBack").onclick=renderSubjects;$("#crumbBank").onclick=renderSubjects;bank.querySelectorAll("[data-chapter]").forEach(b=>b.onclick=()=>openChapter(Number(b.dataset.chapter)))}
function openChapter(i){const chapter=activeSubject.chapters[i];if(activeSubject.id==="math"&&i===0){renderQuestion(chapter);return}bank.innerHTML='<div class="crumbs"><button id="crumbBank">প্রশ্ন ব্যাংক</button> / <button id="crumbSubject">'+activeSubject.name+'</button> / '+chapter+'</div>'+head(chapter,"এই অধ্যায়ে এখনো কোনো প্রকাশিত প্রশ্ন নেই।")+'<div class="empty-bank">📘<br><br>প্রশ্ন প্রস্তুত হলে এখানে MCQ, ব্যাখ্যা ও পরীক্ষার ইতিহাস দেখা যাবে।</div>';$("#goBack").onclick=()=>openSubject(activeSubject.id);$("#crumbBank").onclick=renderSubjects;$("#crumbSubject").onclick=()=>openSubject(activeSubject.id)}
function renderQuestion(chapter){const q=sampleQuestion;bank.innerHTML='<div class="crumbs"><button id="crumbBank">প্রশ্ন ব্যাংক</button> / <button id="crumbSubject">'+activeSubject.name+'</button> / '+chapter+'</div>'+head("MCQ অনুশীলন","নমুনা প্রশ্ন — পরীক্ষার ডেটাবেসের প্রশ্ন নয়।")+'<article class="mcq-card"><div class="question-meta"><span class="meta-chip">'+activeSubject.name+'</span><span class="meta-chip">'+chapter+'</span><span class="meta-chip">সহজ</span><span class="meta-chip">নমুনা</span></div><h2 class="question-text">'+q.question+'</h2><div class="answer-list">'+Object.entries(q.options).map(([k,v])=>'<button class="answer-option" data-answer="'+k+'"><span class="option-key">'+k+'</span>'+v+'</button>').join("")+'</div><div id="feedback" class="answer-feedback"></div><div class="history-box"><h3>📚 পরীক্ষার ইতিহাস</h3><p>এই নমুনা প্রশ্নের কোনো যাচাইকৃত নিয়োগ পরীক্ষার ইতিহাস নেই। আসল প্রশ্ন যোগ হলে পরীক্ষার নাম, পদ, সাল ও প্রশ্ন নম্বর এখানে দেখানো হবে।</p></div><div class="question-actions"><button class="secondary-btn" id="backChapter">← অধ্যায়</button><button class="primary-btn" id="resetQuestion">আবার চেষ্টা করুন</button></div></article>';$("#goBack").onclick=()=>openSubject(activeSubject.id);$("#crumbBank").onclick=renderSubjects;$("#crumbSubject").onclick=()=>openSubject(activeSubject.id);$("#backChapter").onclick=()=>openSubject(activeSubject.id);$("#resetQuestion").onclick=()=>renderQuestion(chapter);bank.querySelectorAll("[data-answer]").forEach(b=>b.onclick=()=>{bank.querySelectorAll("[data-answer]").forEach(x=>x.disabled=true);const right=b.dataset.answer===q.correct;savePracticeAttempt(q,b.dataset.answer);b.classList.add(right?"correct":"wrong");if(!right)bank.querySelector('[data-answer="'+q.correct+'"]').classList.add("correct");const f=$("#feedback");f.className="answer-feedback show "+(right?"good":"bad");f.innerHTML=(right?"সঠিক উত্তর!":"সঠিক উত্তর: "+q.correct+" — "+q.options[q.correct])+'<div class="explanation"><b>ব্যাখ্যা:</b> '+q.explanation+'</div>'})}
$("#openBank").onclick=showBank;$("#notificationBtn").onclick=()=>notify("এখনো কোনো নতুন নোটিফিকেশন নেই।");$("#profileBtn").onclick=handleAccount;document.querySelector('[data-nav="home"]').onclick=e=>{e.preventDefault();showHome()};document.querySelector('[data-nav="bank"]').onclick=e=>{e.preventDefault();showBank()};document.querySelectorAll('.bottom-nav a:not([data-nav="home"]):not([data-nav="bank"])').forEach(a=>a.onclick=e=>{e.preventDefault();notify("এই সুবিধাটি পরবর্তী ধাপে যুক্ত হবে।")});
$("#globalSearch").addEventListener("keydown",e=>{if(e.key!=="Enter")return;const term=e.target.value.trim().toLocaleLowerCase().replace(/\s+/g," ");if(!term){notify("খোঁজার জন্য বিষয়, অধ্যায় বা প্রশ্ন লিখুন।");return}const qText=(sampleQuestion.question+" "+Object.values(sampleQuestion.options).join(" ")+" "+sampleQuestion.explanation).toLocaleLowerCase();if(qText.includes(term)){showBank();activeSubject=subjects.find(s=>s.id===sampleQuestion.subjectId);renderQuestion(sampleQuestion.chapter);return}for(const subject of subjects){const chapterIndex=subject.chapters.findIndex(ch=>ch.toLocaleLowerCase().includes(term));if(chapterIndex>=0){showBank();openSubject(subject.id);openChapter(chapterIndex);return}}const found=subjects.find(s=>(s.name+" "+s.sub).toLocaleLowerCase().includes(term));if(found){showBank();openSubject(found.id);return}notify("মিল পাওয়া যায়নি। বিষয়, অধ্যায় বা প্রশ্নের শব্দ লিখুন।")});
renderHomeSubjects();


/* Persistent light/dark theme toggle */
(function(){
 const root=document.documentElement;
 const toggle=document.getElementById("themeToggle");
 const meta=document.querySelector('meta[name="theme-color"]');
 if(!toggle)return;
 let saved="light";
 try{saved=localStorage.getItem("chakriq-theme")||"light"}catch(_){}
 function applyTheme(theme){
   const dark=theme==="dark";
   root.setAttribute("data-theme",dark?"dark":"light");
   toggle.textContent=dark?"☀":"☾";
   toggle.setAttribute("aria-label",dark?"লাইট মোড চালু করুন":"ডার্ক মোড চালু করুন");
   toggle.setAttribute("title",dark?"লাইট মোড":"ডার্ক মোড");
   if(meta)meta.setAttribute("content",dark?"#0b1420":"#102a56");
 }
 applyTheme(saved);
 toggle.addEventListener("click",function(){
   const next=root.getAttribute("data-theme")==="dark"?"light":"dark";
   applyTheme(next);
   try{localStorage.setItem("chakriq-theme",next)}catch(_){}
 });
})();

/* Firebase: ChakriQ account + per-user MCQ practice sync */
const CHAKRIQ_FIREBASE_CONFIG={
 apiKey:"AIzaSyCRQfCSb9NyZTqo9XMqZ57SS_iQn220ydk",
 authDomain:"chakriq.firebaseapp.com",
 projectId:"chakriq",
 storageBucket:"chakriq.firebasestorage.app",
 messagingSenderId:"62193649570",
 appId:"1:62193649570:web:2af01a658f9e574ae814fb",
 measurementId:"G-6RXR4WPWRY"
};
let cqAuth=null,cqDb=null,cqUser=null;
try{
 if(window.firebase&&firebase.apps.length===0)firebase.initializeApp(CHAKRIQ_FIREBASE_CONFIG);
 if(window.firebase){cqAuth=firebase.auth();cqDb=firebase.firestore();cqAuth.onAuthStateChanged(user=>{cqUser=user||null;const profile=$("#profileBtn");if(profile)profile.textContent=user?(user.email||"").slice(0,2).toUpperCase():"শি";});}
}catch(error){console.error("ChakriQ Firebase initialization failed:",error);notify("Firebase সংযোগ স্থাপন করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।")}
let authMode="login";
function authErrorMessage(error){
 const messages={"auth/invalid-email":"সঠিক ইমেইল ঠিকানা লিখুন।","auth/user-not-found":"এই ইমেইলে কোনো অ্যাকাউন্ট পাওয়া যায়নি।","auth/wrong-password":"পাসওয়ার্ড সঠিক নয়।","auth/invalid-credential":"ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।","auth/email-already-in-use":"এই ইমেইলে আগে থেকেই অ্যাকাউন্ট আছে। লগইন করুন।","auth/weak-password":"পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।","auth/too-many-requests":"অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।","auth/network-request-failed":"ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।","auth/operation-not-allowed":"Firebase Console-এ Email/Password sign-in চালু নেই।"};
 return messages[error.code]||"অনুরোধটি সম্পন্ন হয়নি। ("+(error.code||"unknown")+")";
}
function setAuthMode(mode){
 authMode=mode;
 const signup=mode==="signup";
 $("#authTitle").textContent=signup?"নতুন অ্যাকাউন্ট তৈরি করুন":"ChakriQ-তে লগইন";
 $("#authSubtitle").textContent=signup?"ইমেইল ও পাসওয়ার্ড দিয়ে আপনার অ্যাকাউন্ট খুলুন।":"আপনার প্রস্তুতির অগ্রগতি সংরক্ষণ করতে লগইন করুন।";
 $("#authPassword").autocomplete=signup?"new-password":"current-password";
 $("#authSubmit").textContent=signup?"অ্যাকাউন্ট তৈরি করুন":"লগইন";
 $("#authForgot").hidden=signup;
 $("#authSwitchText").textContent=signup?"আগে থেকেই অ্যাকাউন্ট আছে?":"নতুন ব্যবহারকারী?";
 $("#authSwitch").textContent=signup?"লগইন করুন":"অ্যাকাউন্ট তৈরি করুন";
 $("#authError").textContent="";
}
function openAuth(){
 if(!cqAuth){notify("Firebase SDK পাওয়া যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।");return}
 $("#authOverlay").hidden=false;$("#authOverlay").setAttribute("aria-hidden","false");closePasswordReset();setAuthMode("login");$("#authEmail").focus();
}
function closeAuth(){$("#authOverlay").hidden=true;$("#authOverlay").setAttribute("aria-hidden","true");$("#authForm").reset();$("#authError").textContent=""}
async function handleAccount(){
 if(cqUser){if(confirm("আপনি "+cqUser.email+" হিসেবে লগইন আছেন। সাইন আউট করবেন?")){try{await cqAuth.signOut();notify("সাইন আউট সম্পন্ন হয়েছে।")}catch(e){notify(authErrorMessage(e))}}return}
 openAuth();
}
$("#authClose").addEventListener("click",closeAuth);
$("#authOverlay").addEventListener("click",e=>{if(e.target===$("#authOverlay"))closeAuth()});
$("#authSwitch").addEventListener("click",()=>setAuthMode(authMode==="login"?"signup":"login"));
$("#authForm").addEventListener("submit",async e=>{
 e.preventDefault();const email=$("#authEmail").value.trim(),password=$("#authPassword").value;
 const error=$("#authError"),submit=$("#authSubmit");error.textContent="";
 if(!email||!password){error.textContent="ইমেইল ও পাসওয়ার্ড লিখুন।";return}
 if(password.length<6){error.textContent="পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।";return}
 submit.disabled=true;submit.textContent="অপেক্ষা করুন…";
 try{
  if(authMode==="signup"){await cqAuth.createUserWithEmailAndPassword(email,password);notify("অ্যাকাউন্ট তৈরি হয়েছে। স্বাগতম!");closeAuth()}
  else{await cqAuth.signInWithEmailAndPassword(email,password);notify("লগইন সফল হয়েছে।");closeAuth()}
 }catch(err){console.error("ChakriQ authentication error:",err);error.textContent=authErrorMessage(err)}
 finally{submit.disabled=false;submit.textContent=authMode==="signup"?"অ্যাকাউন্ট তৈরি করুন":"লগইন"}
});
const CHAKRIQ_AUTH_API_BASE_URL="https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev";
let passwordResetToken=null;
function openPasswordReset(){
 $("#authForm").hidden=true;$("#authForgot").hidden=true;$("#authSwitch").parentElement.hidden=true;$("#authFootnote").hidden=true;$("#authResetPanel").hidden=false;
 $("#authTitle").textContent="পাসওয়ার্ড রিসেট";$("#authSubtitle").textContent="ইমেইলে পাঠানো OTP যাচাই করে নতুন পাসওয়ার্ড সেট করুন।";
 $("#resetEmail").value=$("#authEmail").value.trim();$("#resetStatus").textContent="";$("#resetVerifyStep").hidden=true;$("#resetPasswordStep").hidden=true;$("#resetOtp").value="";passwordResetToken=null;
}
function closePasswordReset(){
 $("#authResetPanel").hidden=true;$("#authForm").hidden=false;$("#authForgot").hidden=false;$("#authSwitch").parentElement.hidden=false;$("#authFootnote").hidden=false;
 $("#authTitle").textContent="ChakriQ-তে লগইন";$("#authSubtitle").textContent="আপনার প্রস্তুতির অগ্রগতি সংরক্ষণ করতে লগইন করুন।";$("#resetStatus").textContent="";passwordResetToken=null;
}
async function passwordResetRequest(path,payload){
 const r=await fetch(CHAKRIQ_AUTH_API_BASE_URL+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}),d=await r.json().catch(()=>({}));
 if(!r.ok||!d.success)throw Error(d.message||"অনুরোধটি সম্পন্ন হয়নি।");return d;
}
$("#authForgot").addEventListener("click",openPasswordReset);
$("#resetBackToLogin").addEventListener("click",closePasswordReset);
$("#resetSendOtp").addEventListener("click",async()=>{
 const email=$("#resetEmail").value.trim(),status=$("#resetStatus"),button=$("#resetSendOtp");if(!email){status.textContent="আগে ইমেইল ঠিকানা লিখুন।";return}
 status.textContent="OTP পাঠানো হচ্ছে…";button.disabled=true;
 try{await passwordResetRequest("/auth/password-reset/send-otp",{email});$("#resetVerifyStep").hidden=false;status.textContent="অ্যাকাউন্ট থাকলে ৫ মিনিটের মধ্যে ইমেইলে OTP পৌঁছে যাবে।"}catch(e){status.textContent=e.message}finally{button.disabled=false}
});
$("#resetVerifyOtp").addEventListener("click",async()=>{
 const email=$("#resetEmail").value.trim(),otp=$("#resetOtp").value.trim(),status=$("#resetStatus"),button=$("#resetVerifyOtp");if(!/^\d{6}$/.test(otp)){status.textContent="৬ সংখ্যার OTP লিখুন।";return}
 status.textContent="OTP যাচাই হচ্ছে…";button.disabled=true;
 try{const d=await passwordResetRequest("/auth/password-reset/verify-otp",{email,otp});passwordResetToken=d.resetToken;$("#resetPasswordStep").hidden=false;status.textContent="OTP সঠিক। এখন নতুন পাসওয়ার্ড দিন।"}catch(e){status.textContent=e.message}finally{button.disabled=false}
});
$("#resetComplete").addEventListener("click",async()=>{
 const email=$("#resetEmail").value.trim(),password=$("#resetNewPassword").value,confirm=$("#resetConfirmPassword").value,status=$("#resetStatus"),button=$("#resetComplete");
 if(!passwordResetToken){status.textContent="আগে OTP যাচাই করুন।";return}if(password.length<6){status.textContent="পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।";return}if(password!==confirm){status.textContent="দুটি পাসওয়ার্ড মিলছে না।";return}
 status.textContent="পাসওয়ার্ড পরিবর্তন হচ্ছে…";button.disabled=true;
 try{await passwordResetRequest("/auth/password-reset/complete",{email,resetToken:passwordResetToken,newPassword:password});closePasswordReset();closeAuth();notify("পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।")}catch(e){status.textContent=e.message}finally{button.disabled=false}
});
async function savePracticeAttempt(q,selectedKey){
 if(!cqUser||!cqDb)return;
 try{
  await cqDb.collection("users").doc(cqUser.uid).collection("practiceAttempts").add({
   questionId:q.id,subjectId:q.subjectId,chapter:q.chapter,selectedOption:selectedKey,
   correctOption:q.correct,isCorrect:selectedKey===q.correct,attemptedAt:firebase.firestore.FieldValue.serverTimestamp()
  });
 }catch(e){console.error("Practice history sync failed:",e);notify("উত্তর দেখা হয়েছে, তবে ইতিহাস সিঙ্ক হয়নি।")}
}
