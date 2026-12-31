const subjects=[
{id:"bn",name:"বাংলা",sub:"ব্যাকরণ ও সাহিত্য",icon:"অ",chapters:["ব্যাকরণ","বাংলা সাহিত্য","শুদ্ধ বানান"]},
{id:"en",name:"ইংরেজি",sub:"গ্রামার & সাহিত্য",icon:"A",chapters:["Parts of Speech","Tense","Vocabulary"]},
{id:"math",name:"গণিত",sub:"পাটিগণিত ও বীজগণিত",icon:"∑",chapters:["পাটিগণিত","বীজগণিত","জ্যামিতি"]},
{id:"gk",name:"সাধারণ জ্ঞান",sub:"বাংলাদেশ ও আন্তর্জাতিক",icon:"🌐",chapters:["বাংলাদেশ বিষয়াবলি","আন্তর্জাতিক বিষয়াবলি"]},
{id:"science",name:"সাধারণ বিজ্ঞান",sub:"পদার্থ, রসায়ন ও জীববিজ্ঞান",icon:"⚛",chapters:["পদার্থবিজ্ঞান","রসায়ন","জীববিজ্ঞান"]},
{id:"ict",name:"কম্পিউটার",sub:"ICT ও প্রযুক্তি",icon:"⌘",chapters:["কম্পিউটার বেসিক","তথ্য ও যোগাযোগ প্রযুক্তি"]}
];
let publishedQuestionsCache=null;
let resolveCqAuthReady;
const cqAuthReady=new Promise(resolve=>{resolveCqAuthReady=resolve});
const bengaliOne=new Intl.NumberFormat("bn-BD").format(1);function formatBengaliNumber(value){return String(value).replace(/[0-9]/g,d=>"০১২৩৪৫৬৭৮৯"[Number(d)])}
function formatOnlyOne(value){return formatBengaliNumber(value??0)}
const $=s=>document.querySelector(s),home=$("#homeView"),bank=$("#bankView"),toast=$("#toast");let activeSubject=null,toastTimer;
function notify(t){toast.textContent=t;toast.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove("show"),2200)}
$("#todayDate").textContent=new Intl.DateTimeFormat("bn-BD",{weekday:"long",day:"numeric",month:"long"}).format(new Date());
function hideOtherViews(){["banglaIndexView","banglaReviewReaderView","englishIndexView","historyView","jobsView","previousView","testsView","noticesView","profileView"].forEach(id=>$("#"+id)?.classList.add("view-hidden"))}
function showHome(){home.classList.remove("view-hidden");bank.classList.add("view-hidden");hideOtherViews();setNav("home");window.scrollTo(0,0)}
function showBank(){publishedQuestionsCache=null;home.classList.add("view-hidden");bank.classList.remove("view-hidden");hideOtherViews();renderSubjects();setNav("bank");window.scrollTo(0,0)}
function showHistory(){home.classList.add("view-hidden");bank.classList.add("view-hidden");hideOtherViews();$("#historyView").classList.remove("view-hidden");setNav("history");loadPracticeHistory();window.scrollTo(0,0)}
function showJobs(){home.classList.add("view-hidden");bank.classList.add("view-hidden");hideOtherViews();$("#jobsView").classList.remove("view-hidden");setNav("jobs");loadStudentJobs();window.scrollTo(0,0)}
function showPrevious(){home.classList.add("view-hidden");bank.classList.add("view-hidden");hideOtherViews();$("#previousView").classList.remove("view-hidden");setNav("previous");loadPreviousQuestions();window.scrollTo(0,0)}
function showTests(){home.classList.add("view-hidden");bank.classList.add("view-hidden");hideOtherViews();$("#testsView").classList.remove("view-hidden");setNav("test");loadModelTests();window.scrollTo(0,0)}
function showNotices(){home.classList.add("view-hidden");bank.classList.add("view-hidden");hideOtherViews();$("#noticesView").classList.remove("view-hidden");setNav("");loadStudentNotices();window.scrollTo(0,0)}
function setNav(key){document.querySelectorAll(".bottom-nav a").forEach(a=>a.classList.toggle("active",a.dataset.nav===key))}
const HOME_SUBJECT_CACHE_KEY="chakriq-home-subjects-v1";
function renderHomeSubjectCards(groups){
 const host=$("#homeSubjects");if(!host)return;
 const visible=groups.slice().sort((a,b)=>{const ai=subjects.findIndex(s=>s.id===a.id),bi=subjects.findIndex(s=>s.id===b.id);if(ai>=0||bi>=0)return (ai<0?999:ai)-(bi<0?999:bi);return a.name.localeCompare(b.name,"bn")});
 host.innerHTML=visible.map((g,i)=>{const base=subjects.find(s=>s.id===g.id);return '<button class="subject-card tone-card tone-'+(i%6)+'" data-home-subject="'+escapeHTML(g.id)+'"><span><b title="'+escapeHTML(g.name)+'">'+escapeHTML(g.name)+'</b><small>'+(base?escapeHTML(base.sub):"প্রকাশিত প্রশ্ন")+'</small></span><span class="subject-count">'+formatOnlyOne(g.questions)+' টি প্রশ্ন</span></button>'}).join("")||'<div class="empty-bank">এখনো কোনো প্রকাশিত প্রশ্নের বিষয় নেই।</div>';
 host.querySelectorAll("[data-home-subject]").forEach(b=>b.onclick=async()=>{const id=studentSubjectId(b.dataset.homeSubject);home.classList.add("view-hidden");bank.classList.remove("view-hidden");hideOtherViews();setNav("bank");await renderSubjects();activeSubject=subjects.find(x=>x.id===id)||{id,name:subjectLabels[id]||id,sub:"প্রকাশিত MCQ",icon:"📘",chapters:[]};openSubject(id)});
}
async function renderHomeSubjects(){
 const host=$("#homeSubjects");if(!host)return;
 let cached=null;
 try{const saved=JSON.parse(localStorage.getItem(HOME_SUBJECT_CACHE_KEY)||"null");if(Array.isArray(saved))cached=saved}catch(_){}
 if(cached&&cached.length)renderHomeSubjectCards(cached);else host.innerHTML='<div class="empty-bank">বিষয় লোড হচ্ছে…</div>';
 try{
  const published=await loadPublishedQuestions(),groups=new Map();
  published.forEach(q=>{const id=studentSubjectId(q.subjectId);if(!groups.has(id))groups.set(id,{id,name:subjectLabels[id]||q.subjectName||id,questions:0});groups.get(id).questions++});
  const summary=[...groups.values()];
  try{localStorage.setItem(HOME_SUBJECT_CACHE_KEY,JSON.stringify(summary))}catch(_){}
  renderHomeSubjectCards(summary);
 }catch(error){console.error("Home subjects load failed:",error);if(!cached)host.innerHTML='<div class="empty-bank">বিষয় লোড করা যায়নি। আবার চেষ্টা করুন।</div>'}
}
async function renderChapterSubjects(){
 const host=$("#chapterSubjects");if(!host)return;
 const items=[["bn","১. বাংলা","৮০২টি প্রশ্ন"],["en","২. English","১১৫৪৫টি প্রশ্ন"],["gk","৩. সাধারণ জ্ঞান","১৪৯৫টি প্রশ্ন"],["math","৪. গণিত","৮৪৩৬টি প্রশ্ন"],["science","৫. বিজ্ঞান","৮০৯টি প্রশ্ন"],["ict","৬. কম্পিউটার","৬৬৩টি প্রশ্ন"],["mental","৭. মানসিক দক্ষতা","১৬৮টি প্রশ্ন"],["other","অন্যান্য","৮৯১টি প্রশ্ন"]];
 host.innerHTML=items.map((x,i)=>'<button type="button" class="subject-picker-card tone-'+i+'" data-chapter-subject="'+x[0]+'"><b>'+x[1]+'</b><small>'+x[2]+'</small></button>').join("");
 host.querySelectorAll("[data-chapter-subject]").forEach(b=>b.onclick=async()=>{
  const id=b.dataset.chapterSubject;if(id==="bn"){showBanglaIndex();return}if(id==="en"){showEnglishIndex();return}
  home.classList.add("view-hidden");bank.classList.remove("view-hidden");hideOtherViews();setNav("bank");await renderSubjects();
  const target=bank.querySelector('[data-subject-id="'+id+'"]');if(target)target.click();
 });
}
function showBanglaIndex(){home.classList.add("view-hidden");bank.classList.add("view-hidden");hideOtherViews();$("#banglaIndexView")?.classList.remove("view-hidden");setNav("home");window.scrollTo(0,0);banglaReviewStep=1;bindChapterPracticeTopicCards();loadBanglaCompletedReview()}
function showEnglishIndex(){home.classList.add("view-hidden");bank.classList.add("view-hidden");hideOtherViews();$("#englishIndexView")?.classList.remove("view-hidden");setNav("home");window.scrollTo(0,0);bindChapterPracticeTopicCards()}
function renderHomeChapters(){
 const host=$("#homeChapters"),englishHost=$("#homeEnglishChapters");if(!host||!englishHost)return;
 const subjects=[
  {title:"বাংলা ব্যাকরণ",count:"৬টি সাব টপিক · ৫২৯টি প্রশ্ন",chapters:[
   {no:"১.১",title:"ভাষা ও ব্যাকরণের ধারণা",desc:"৪টি টপিক",topics:[["১.১.১","ভাষার উৎপত্তি",""],["১.১.২","সাধু-চলিত রীতি",""],["১.১.৩","উপভাষা",""],["১.১.৪","ব্যাকরণের ভাগ",""]]},
   {no:"১.২",title:"ধ্বনিতত্ত্ব",desc:"২টি টপিক",topics:[["১.২.১","ধ্বনি ও বর্ণ","ভেতরে আছে: স্বর-বর্ণ, উচ্চারণের স্থান, মূলধ্বনি, ধ্বনি পরিবর্তন"],["১.২.২","সন্ধি","ভেতরে আছে: স্বরসন্ধি, ব্যঞ্জনসন্ধি, বিসর্গসন্ধি"]]},
   {no:"১.৩",title:"শব্দতত্ত্ব — শব্দ ও পদ",desc:"৪টি টপিক",topics:[["১.৩.১","শব্দ","ভেতরে আছে: উৎস, গঠন, অর্থ ও ব্যবহার"],["১.৩.২","প্রকৃতি-প্রত্যয় ও উপসর্গ","ভেতরে আছে: প্রকৃতি, প্রত্যয়, উপসর্গ"],["১.৩.৩","সমাস","ভেতরে আছে: দ্বন্দ্ব, কর্মধারয়, তৎপুরুষ, বহুব্রীহি"],["১.৩.৪","পদ, কারক ও ক্রিয়া","ভেতরে আছে: বিশেষ্য, সর্বনাম, বিশেষণ, ক্রিয়া ও কারক-বিভক্তি"]]},
   {no:"১.৪",title:"বাক্যতত্ত্ব",desc:"ভেতরে আছে: বাক্যের গঠন, শ্রেণিবিভাগ ও শুদ্ধ বাক্য"},
   {no:"১.৫",title:"শব্দের অর্থ ও প্রয়োগ",desc:"৪টি টপিক",topics:[["১.৫.১","সমার্থক ও বিপরীত শব্দ","ভেতরে আছে: সমার্থক শব্দ, বিপরীতার্থক শব্দ"],["১.৫.২","বাগধারা ও প্রবাদ","ভেতরে আছে: বাগধারা, প্রবাদ-প্রবচন"],["১.৫.৩","এক কথায় প্রকাশ","ভেতরে আছে: বাক্যাংশের এক কথায় প্রকাশ"],["১.৫.৪","প্রয়োগ ও অপপ্রয়োগ","ভেতরে আছে: শুদ্ধ ও অশুদ্ধ শব্দের ব্যবহার"]]},
   {no:"১.৬",title:"বানান ও উচ্চারণ",desc:"ভেতরে আছে: শুদ্ধ বানান, উচ্চারণ ও বিরামচিহ্ন"}
  ]},
  {title:"বাংলা সাহিত্য",count:"৬টি সাব টপিক · ২০১৫টি প্রশ্ন",chapters:[
   {no:"২.১",title:"প্রাচীন ও মধ্যযুগ",desc:"ভেতরে আছে: চর্যাপদ, শ্রীকৃষ্ণকীর্তন, মঙ্গলকাব্য, বৈষ্ণব পদাবলি, আরাকান রাজসভা, লোকসাহিত্য · পরীক্ষায় আসা ৪২১টি + আসতে পারে ১৯টি · সঠিক ০/৪৪০"},
   {no:"২.২",title:"আধুনিক যুগ",desc:"৪টি টপিক",topics:[
    ["২.২.১","উনিশ শতক","ভেতরে আছে: ফোর্ট উইলিয়াম কলেজ, বিদ্যাসাগর, মধুসূদন, বঙ্কিম, মীর মশাররফ · পরীক্ষায় আসা ৩৮১টি + আসতে পারে ২০টি · সঠিক ০/৪০১"],
    ["২.২.২","রবীন্দ্রনাথ ঠাকুর","ভেতরে আছে: রবীন্দ্রনাথের কাব্য, উপন্যাস, নাটক, গল্প ও জীবন · পরীক্ষায় আসা ২৫১টি + আসতে পারে ২২টি · সঠিক ০/২৭৩"],
    ["২.২.৩","কাজী নজরুল ইসলাম","ভেতরে আছে: নজরুলের কাব্য, উপন্যাস, প্রবন্ধ ও জীবন · পরীক্ষায় আসা ১৬৮টি + আসতে পারে ২০টি · সঠিক ০/১৮৮"],
    ["২.২.৪","বিশ শতক ও বাংলাদেশের সাহিত্য","ভেতরে আছে: শরৎচন্দ্র, জীবনানন্দ, অসীমউদ্দীন থেকে ভাষা আন্দোলন ও মুক্তিযুদ্ধের সাহিত্য · পরীক্ষায় আসা ৮৭৩টি + আসতে পারে ২১টি · সঠিক ০/৮৯৪"]
   ]},
   {no:"২.৩",title:"পত্রপত্রিকা, ছদ্মনাম ও ছন্দ-অলংকার",desc:"ভেতরে আছে: সাহিত্য পত্রিকা ও সম্পাদক, ছদ্মনাম, ছন্দ, অলংকার · পরীক্ষায় আসা ২২১টি + আসতে পারে ১৭টি · সঠিক ০/২৩৮"}
  ]},
  {title:"English Grammar",count:"৬টি সাব টপিক · ৮৩০৬টি প্রশ্ন",chapters:[
   {no:"১.১",title:"Parts of Speech",desc:"৬টি টপিক",topics:[
    ["১.১.১","Parts of Speech ও শব্দের রূপ","ভেতরে আছে: noun-pronoun-adjective-adverb চর্চা, noun/verb/adjective form, gerund, participle · পরীক্ষায় আসা ৩০৬টি + আসতে পারে ৫টি · সঠিক ০/৩১১"],
    ["১.১.২","Article","ভেতরে আছে: a, an, the — কোথায় কোনটি · পরীক্ষায় আসা ৪৮টি + আসতে পারে ০টি · সঠিক ০/৪৮"],
    ["১.১.৩","Preposition","ভেতরে আছে: সঠিক preposition, appropriate preposition, since-for, between-among · পরীক্ষায় আসা ৬৮৮টি + আসতে পারে ২২টি · সঠিক ০/৭১০"]
   ]},
   {no:"১.২",title:"Verb ও Tense",desc:"ভেতরে আছে: right form of verb, tense, conditional, agreement · পরীক্ষায় আসা ১১৯৮টি + আসতে পারে ২২টি · সঠিক ০/১২২০"},
   {no:"১.৩",title:"Number ও Gender",desc:"ভেতরে আছে: singular-plural, masculine-feminine-common gender · পরীক্ষায় আসা ২৬০টি + আসতে পারে ১৪টি · সঠিক ০/২৭৪"},
   {no:"১.৪",title:"Sentence, Voice ও Narration",desc:"৩টি টপিক",topics:[
    ["১.৪.১","Sentence ও Transformation","ভেতরে আছে: simple-complex-compound, degree, tag question, sentence-এর প্রকার · পরীক্ষায় আসা ৩৬৩টি + আসতে পারে ২৮টি · সঠিক ০/৩৯১"],
    ["১.৪.২","Voice","ভেতরে আছে: active থেকে passive, passive থেকে active · পরীক্ষায় আসা ২৯৬টি + আসতে পারে ১৩টি · সঠিক ০/৩০৯"],
    ["১.৪.৩","Narration","ভেতরে আছে: direct থেকে indirect, indirect থেকে direct · পরীক্ষায় আসা ১৭৮টি + আসতে পারে ২১টি · সঠিক ০/১৯৯"]
   ]},
   {no:"১.৫",title:"শুদ্ধ বাক্য ও ভুল নির্ণয়",desc:"ভেতরে আছে: correct sentence, error detection, সাধারণ ভুল · পরীক্ষায় আসা ২০৬টি + আসতে পারে ১৬টি · সঠিক ০/২২২"}
  ]},
  {title:"Vocabulary",count:"৩টি সাব টপিক · ২৫৬৮টি প্রশ্ন",chapters:[
   {no:"২.১",title:"শব্দ ও অর্থ",desc:"২টি টপিক",topics:[
    ["২.১.১","Synonym, Antonym ও শব্দার্থ","ভেতরে আছে: সমার্থক, বিপরীত, শব্দের অর্থ, প্রাসঙ্গিক সঠিক শব্দ · পরীক্ষায় আসা ১০৯৬টি + আসতে পারে ৪৮টি · সঠিক ০/১১৪৪"],
    ["২.১.২","বানান, One-word ও Analogy","ভেতরে আছে: শুদ্ধ বানান, এক কথায় প্রকাশ, analogy, odd word · পরীক্ষায় আসা ৩২৬টি + আসতে পারে ১৫টি · সঠিক ০/৩৪১"]
   ]},
   {no:"২.২",title:"Idioms & Phrases",desc:"ভেতরে আছে: idiom, phrase, প্রবাদ-প্রবচন, বাগধারা · পরীক্ষায় আসা ৭১৬টি + আসতে পারে ৮০টি · সঠিক ০/৭৯৬"},
   {no:"২.৩",title:"Translation",desc:"ভেতরে আছে: বাংলা থেকে ইংরেজি, ইংরেজি থেকে বাংলা · পরীক্ষায় আসা ৮৪টি + আসতে পারে ১৬টি · সঠিক ০/১০০"}
  ]},
  {title:"English Literature",count:"১টি সাব টপিক · ৪৫৭টি প্রশ্ন",chapters:[
   {no:"৩.১",title:"লেখক ও সাহিত্যকর্ম",desc:"ভেতরে আছে: লেখক ও কবি, রচনা, যুগ, সাহিত্যকর্মের রূপ · পরীক্ষায় আসা ৪৫৭টি + আসতে পারে ১৭টি · সঠিক ০/৪৭৪"}
  ]}
 ];
 const topicHTML=(t)=>'<details class="home-subtopic-card"><summary><span class="home-chapter-symbol">'+t[0]+'</span><span class="home-subtopic-copy"><b>'+t[1]+'</b><small>'+t[2]+'</small></span><span class="home-chapter-chevron">›</span></summary></details>';
 const renderGroups=(groups)=>groups.map((subject,si)=>'<section class="home-chapter-subject parbei-subject"><details '+(si<=1?'open':'')+'><summary class="home-chapter-subject-head"><span class="home-chapter-subject-icon">▤</span><span class="home-chapter-subject-title"><b>'+subject.title+'</b><small>'+subject.count+'</small></span><span class="home-chapter-chevron">⌄</span></summary><div class="home-chapter-subject-body">'+subject.chapters.map(ch=>'<details class="home-chapter-item" '+(["১.১","২.২"].includes(ch.no)?'open':'')+'><summary><span class="home-chapter-symbol">'+ch.no+'</span><span class="home-chapter-copy"><b>'+ch.title+'</b><small>'+ch.desc+'</small></span><span class="home-chapter-chevron">›</span></summary>'+(ch.topics?'<div class="home-subtopic-topics">'+ch.topics.map(topicHTML).join("")+'</div>':'')+'</details>').join("")+'</div></details></section>').join("");
 host.innerHTML=renderGroups(subjects.slice(0,2));
 englishHost.innerHTML=renderGroups(subjects.slice(2));
}
function head(title,desc,back=true,extraClass=""){return '<div class="view-head '+extraClass+'">'+(back?'<button class="back-btn" id="goBack" type="button" aria-label="ফিরে যান">‹</button>':'')+'<div><h1>'+title+'</h1><p>'+desc+'</p></div></div>'}
const institutionLabels={bcs_preliminary:"বিসিএস প্রিলিমিনারি",bcs_written:"বিসিএস লিখিত",bcs:"বিসিএস",primary:"প্রাইমারি",ntrca:"শিক্ষক নিবন্ধন",bank:"ব্যাংক",ministry:"মন্ত্রণালয় ও অধিদপ্তর",railway:"বাংলাদেশ রেলওয়ে",police:"বাংলাদেশ পুলিশ",armed_forces:"সশস্ত্র বাহিনী",health:"স্বাস্থ্য অধিদপ্তর",dpe:"প্রাথমিক শিক্ষা অধিদপ্তর",food:"খাদ্য অধিদপ্তর",lged:"স্থানীয় সরকার প্রকৌশল অধিদপ্তর",acc:"দুর্নীতি দমন কমিশন",election:"নির্বাচন কমিশন",agriculture:"কৃষি সম্প্রসারণ অধিদপ্তর",social_services:"সমাজসেবা অধিদপ্তর",postal:"ডাক অধিদপ্তর",education:"শিক্ষা অধিদপ্তর"};
const institutionCatalog=["bcs_preliminary","bcs_written","bcs","primary","ntrca","bank","ministry","railway","police","armed_forces","health","dpe","food","lged","acc","election","agriculture","social_services","postal","education"];
function studentSubjectId(value){
 const id=String(value??"").trim().toLowerCase();
 const aliases={bangla:"bn",bengali:"bn",english:"en",mathematics:"math",mathematical_reasoning:"math",ethics:"gk",geography:"gk",mental_ability:"mental",aptitude:"mental",iq:"mental",computer:"ict"};
 return aliases[id]||id||"other";
}
const subjectLabels={bn:"বাংলা",bangla:"বাংলা",bengali:"বাংলা",en:"English",english:"English",math:"গণিত",mathematics:"গণিত",gk:"সাধারণ জ্ঞান",science:"সাধারণ বিজ্ঞান",ict:"কম্পিউটার ও তথ্যপ্রযুক্তি",computer:"কম্পিউটার ও তথ্যপ্রযুক্তি",mental:"মানসিক দক্ষতা",mental_ability:"মানসিক দক্ষতা",ethics:"সাধারণ জ্ঞান",geography:"সাধারণ জ্ঞান",aptitude:"মানসিক দক্ষতা",iq:"মানসিক দক্ষতা",other:"অন্যান্য"};
function displayExamName(e){const raw=String(e?.name||"").trim();const m=raw.match(/^(\d+)(?:st|nd|rd|th|তম)?\s*(?:BCS|বিসিএস)$/i);if(!m)return raw;const bn=m[1].replace(/\d/g,d=>"০১২৩৪৫৬৭৮৯"[Number(d)]);return bn+"তম BCS"}
function questionExamAppearances(q){const items=[...(Array.isArray(q?.examAppearances)?q.examAppearances:[]),...(q?.exam?[q.exam]:[])];return sortExamAppearances(items)}
function questionHistoryAppearances(q){const items=Array.isArray(q?.commonExamAppearances)&&q.commonExamAppearances.length?q.commonExamAppearances:questionExamAppearances(q);return sortExamAppearances(items)}
function questionAppearanceCount(q){return questionHistoryAppearances(q).length}
function sortQuestionsByAppearance(items){return items.map((q,index)=>({q,index,count:questionAppearanceCount(q)})).sort((a,b)=>b.count-a.count||a.index-b.index).map(x=>x.q)}
function examDateSortValue(e){const raw=String(e?.date||"").trim();let m;if((m=raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)))return Date.UTC(+m[1],+m[2]-1,+m[3]);if((m=raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)))return Date.UTC(+m[3],+m[1]-1,+m[2]);const year=Number(e?.year);return Number.isFinite(year)&&year>0?Date.UTC(year,0,1):0}

function displayExamYear(e){const knownBcsYears={"10":1989,"11":1991,"12":1991,"13":1992};const name=String(e?.name||"").trim().replace(/[০-৯]/g,d=>"০১২৩৪৫৬৭৮৯".indexOf(d));const ordinal=name.match(/^(\d+)(?:st|nd|rd|th|তম)?\s*(?:BCS|বিসিএস)(?:\s*[-–·(].*)?$/i);const year=e?.year||(ordinal?knownBcsYears[ordinal[1]]:null)||"";return String(year).replace(/\d/g,d=>"০১২৩৪৫৬৭৮৯"[Number(d)])}
function sortExamAppearances(items){const seen=new Set();return (Array.isArray(items)?items:[]).filter(e=>{const key=String(e.appearanceId||[e.categoryId||"",e.name||"",e.year||"",e.stage||"",e.set||""].join("|")).toLocaleLowerCase();if(seen.has(key))return false;seen.add(key);return true}).sort((a,b)=>examDateSortValue(b)-examDateSortValue(a)||String(b.name||"").localeCompare(String(a.name||""),"bn",{numeric:true}))}
function groupExamKey(q){const e=q.exam||{};return [q.examCategory||"other",e.name||"নামহীন পরীক্ষা",e.year||"",e.stage||"",e.set||""].join("|")}
function examTitle(q){const e=q.exam||{};return [e.name||"নাম উল্লেখ নেই",e.year,e.stage,e.set].filter(Boolean).join(" · ")}
function bankQuestionCard(q,index){return '<article class="previous-group"><h3>'+escapeHTML(q.question.slice(0,115))+(q.question.length>115?"…":"")+'</h3><p>'+escapeHTML(subjectLabels[q.subjectId]||q.subjectName||q.subjectId)+' · '+escapeHTML(q.chapter)+' · '+escapeHTML(examTitle(q)||"প্রকাশিত প্রশ্ন")+'</p><button class="primary-btn" data-practice-q="'+escapeHTML(q.id)+'">প্রশ্ন অনুশীলন করুন</button></article>'}
const cqAnswerKeyCache=new Map(),cqAnswerKeyPending=new Map(),cqAnswerKeyQueue=[];
let cqAnswerKeyActive=0;
function loadQuestionAnswerKey(questionId){
 if(cqAnswerKeyCache.has(questionId))return Promise.resolve(cqAnswerKeyCache.get(questionId));
 if(cqAnswerKeyPending.has(questionId))return cqAnswerKeyPending.get(questionId);
 const job=new Promise((resolve,reject)=>{cqAnswerKeyQueue.push({questionId,resolve,reject});pumpAnswerKeys()});
 cqAnswerKeyPending.set(questionId,job);
 job.finally(()=>cqAnswerKeyPending.delete(questionId)).catch(()=>{});
 return job;
}
function pumpAnswerKeys(){
 while(cqAnswerKeyActive<8&&cqAnswerKeyQueue.length){
  const job=cqAnswerKeyQueue.shift();cqAnswerKeyActive++;
  fetchQuestionAnswerKey(job.questionId).then(value=>{cqAnswerKeyCache.set(job.questionId,value);job.resolve(value)},job.reject).finally(()=>{cqAnswerKeyActive--;pumpAnswerKeys()});
 }
}
async function fetchQuestionAnswerKey(questionId){
 if(!cqUser)throw new Error("সঠিক উত্তর দেখতে আগে লগইন করুন।");
 const token=await cqUser.getIdToken();
 const response=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/questions/answer-key",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({questionId})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||!data.success)throw new Error(data.message||"সঠিক উত্তর লোড করা যায়নি।");
 const correct=String(data.correctOption||"");
 if(!["A","B","C","D"].includes(correct))throw new Error("সঠিক উত্তর পাওয়া যায়নি।");
 return correct;
}
async function renderSubjects(){
 bank.innerHTML='<div class="empty-bank">প্রশ্ন ব্যাংক সাজানো হচ্ছে…</div>';
 try{
  await cqAuthReady;
  const isLoggedIn=!!cqUser;
  const all=isLoggedIn?await loadPublishedQuestions():await loadPublishedQuestions("","","","",false,true,true);
  if(!isLoggedIn){renderBankQuestionList(all,"Common Questions",renderSubjects,true);return}
  const byExam=new Map(),byInstitution=new Map(),bySubject=new Map();
  all.forEach(q=>{
   const appearances=questionExamAppearances(q);
   const publishedExam=q.publishedExam?.name?q.publishedExam:null;
   const examList=appearances.length?appearances:(publishedExam?[publishedExam]:[{name:"অন্যান্য প্রকাশিত প্রশ্ন"}]);
   // A Published canonical MCQ belongs to every exam listed in its history.
   // Keep one question record, but count it once in each matching exam card.
   const examCards=appearances.length?appearances:(publishedExam?[publishedExam]:[]);
   examCards.forEach(e=>{
    const examCategory=e.categoryId||q.examCategory||"other";const ek=[examCategory,e.name||"নামহীন পরীক্ষা",e.year||"",e.stage||"",e.set||""].join("|");
    if(!byExam.has(ek))byExam.set(ek,{key:ek,exam:e,categoryId:examCategory,questions:[]});
    if(!byExam.get(ek).questions.some(x=>x.id===q.id))byExam.get(ek).questions.push(q);
   });
   const baseCategory=String(q.examCategory||"").toLowerCase();
   examList.forEach(e=>{
    const examText=[e.name,e.stage,q.examName].filter(Boolean).join(" ").toLowerCase();
    let ik=baseCategory;
    if((baseCategory==="bcs"||/bcs|বিসিএস/.test(examText))&&/written|লিখিত/.test(String(e.stage||examText).toLowerCase()))ik="bcs_written";
    else if((baseCategory==="bcs"||/bcs|বিসিএস/.test(examText))&&/preliminary|প্রিলিমিনারি|প্রিলি/.test(String(e.stage||examText).toLowerCase()))ik="bcs_preliminary";
    else if(baseCategory==="primary"||/প্রাইমারি|প্রাথমিক/.test(examText))ik="primary";
    else if(baseCategory==="ntrca"||/ntrca|শিক্ষক নিবন্ধন|নিবন্ধন/.test(examText))ik="ntrca";
    else if(/রেলওয়ে|railway/.test(examText))ik="railway";
    else if(/পুলিশ|police/.test(examText))ik="police";
    else if(/সেনাবাহিনী|নৌবাহিনী|বিমানবাহিনী|সশস্ত্র বাহিনী|army|navy|air force/.test(examText))ik="armed_forces";
    else if(/স্বাস্থ্য অধিদপ্তর|স্বাস্থ্য সেবা|dghs/.test(examText))ik="health";
    else if(/প্রাথমিক শিক্ষা অধিদপ্তর|dpe/.test(examText))ik="dpe";
    else if(/খাদ্য অধিদপ্তর|food directorate/.test(examText))ik="food";
    else if(/স্থানীয় সরকার প্রকৌশল|lged/.test(examText))ik="lged";
    else if(/দুর্নীতি দমন|দুদক|acc/.test(examText))ik="acc";
    else if(/নির্বাচন কমিশন|election commission/.test(examText))ik="election";
    else if(/কৃষি সম্প্রসারণ|dae/.test(examText))ik="agriculture";
    else if(/সমাজসেবা অধিদপ্তর|dss/.test(examText))ik="social_services";
    else if(/ডাক অধিদপ্তর|postal department/.test(examText))ik="postal";
    else if(/মাধ্যমিক ও উচ্চশিক্ষা|শিক্ষা অধিদপ্তর|dshe/.test(examText))ik="education";
    if(!ik)ik="other";
    if(!byInstitution.has(ik))byInstitution.set(ik,{id:ik,questions:[],exams:new Map()});
    const inst=byInstitution.get(ik);
    if(!inst.questions.some(x=>x.id===q.id))inst.questions.push(q);
    const ieKey=[e.name||"নামহীন পরীক্ষা",e.year||"",e.stage||"",e.set||""].join("|");
    if(!inst.exams.has(ieKey))inst.exams.set(ieKey,{exam:e,questions:[]});
    if(!inst.exams.get(ieKey).questions.some(x=>x.id===q.id))inst.exams.get(ieKey).questions.push(q);
   });
   const subjectKey=studentSubjectId(q.subjectId);if(!bySubject.has(subjectKey))bySubject.set(subjectKey,{id:subjectKey,name:subjectLabels[subjectKey]||q.subjectName||subjectKey,questions:[],chapters:new Set()});bySubject.get(subjectKey).questions.push(q);bySubject.get(subjectKey).chapters.add(q.chapter);
  });
  institutionCatalog.forEach(id=>{if(!byInstitution.has(id))byInstitution.set(id,{id,questions:[],exams:new Map()})});
  const exams=[...byExam.values()].sort((a,b)=>examDateSortValue(b.exam)-examDateSortValue(a.exam)||String(b.exam.name||"").localeCompare(String(a.exam.name||""),"bn",{numeric:true}));
  const latest=exams.slice(0,6),institutions=[...byInstitution.values()].filter(g=>institutionCatalog.includes(g.id)||g.id==="other").sort((a,b)=>b.questions.length-a.questions.length),subjectsFound=[...bySubject.values()].sort((a,b)=>a.name.localeCompare(b.name,"bn"));
  const dateText=e=>{const raw=e.date||"";if(raw&&/^\d{4}-\d{2}-\d{2}$/.test(raw)){const [y,m,d]=raw.split("-");return d+" "+["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(m)-1]+" "+y}const year=String(e.date||"").match(/\d{4}/)?.[0]||displayExamYear(e);return year?"সাল: "+year:"তারিখ নেই"};
  const renderLatestCards=list=>list.map((g,i)=>'<article class="cq-latest-card" role="button" tabindex="0" data-exam-group="'+exams.indexOf(g)+'" data-search="'+escapeHTML([g.exam.name,g.exam.year,g.exam.stage,institutionLabels[g.categoryId]||g.categoryId].join(" "))+'"><h3>'+escapeHTML(displayExamName(g.exam)||"নাম উল্লেখ নেই")+(g.exam.stage?" - "+escapeHTML(g.exam.stage):"")+'</h3><div class="cq-card-footer"><span class="cq-count">MCQ: '+g.questions.length+'</span><span class="cq-date">'+escapeHTML(dateText(g.exam))+'</span><span class="cq-create">প্রশ্ন তৈরি</span></div></article>').join("");
  const latestHtml=latest.length?renderLatestCards(latest):'<div class="empty-bank">এখনো কোনো পরীক্ষা-তথ্যসহ প্রশ্ন প্রকাশিত হয়নি।</div>';
  const instHtml=institutions.length?institutions.map((g,i)=>'<button class="cq-category-card" data-institution="'+i+'" data-search="'+escapeHTML(institutionLabels[g.id]||g.id)+'"><b>'+escapeHTML(institutionLabels[g.id]||g.id)+'</b><small>পরীক্ষা: '+formatOnlyOne(g.exams.size)+' · MCQ: '+g.questions.length+'</small></button>').join(""):'<div class="empty-bank">প্রতিষ্ঠানভিত্তিক প্রশ্ন এখনো নেই।</div>';
  const subjectGroups=[...bySubject.values()].filter(g=>g.questions.length).sort((a,b)=>{const ai=subjects.findIndex(s=>s.id===a.id),bi=subjects.findIndex(s=>s.id===b.id);if(ai>=0||bi>=0)return (ai<0?999:ai)-(bi<0?999:bi);return a.name.localeCompare(b.name,"bn")});
  const chapterGroups=new Map();all.forEach(q=>{const subjectId=studentSubjectId(q.subjectId),key=subjectId+"|"+q.chapter;if(!chapterGroups.has(key))chapterGroups.set(key,{subjectId,subjectName:subjectLabels[subjectId]||q.subjectName||subjectId,chapter:q.chapter,questions:0});chapterGroups.get(key).questions++});const chapterList=[...chapterGroups.values()].sort((x,y)=>x.subjectName.localeCompare(y.subjectName,"bn")||x.chapter.localeCompare(y.chapter,"bn"));
  const subjectHtml=subjectGroups.map((g,i)=>'<button class="cq-category-card" data-subject-group="'+i+'" data-subject-id="'+escapeHTML(g.id)+'" data-search="'+escapeHTML(g.name)+'"><b>'+escapeHTML(g.name)+'</b><small>মোট প্রশ্ন: '+g.questions.length+'টি</small><small>মোট অধ্যায়: '+g.chapters.size+'টি</small></button>').join("")||'<div class="empty-bank">এখনো কোনো বিষয়ে প্রকাশিত প্রশ্ন নেই।</div>';
  const chapterHtml=chapterList.map((g,i)=>'<button class="chapter-tile" type="button" data-bank-chapter="'+i+'" data-search="'+escapeHTML(g.subjectName+" "+g.chapter)+'"><span class="tile-symbol">'+(i+1)+'</span><span class="chapter-meta"><b>'+escapeHTML(g.chapter)+'</b><small>'+escapeHTML(g.subjectName)+' · '+g.questions+'টি প্রশ্ন</small></span><span class="arrow">›</span></button>').join("")||'<div class="empty-bank">এখনো কোনো অধ্যায়ে প্রকাশিত প্রশ্ন নেই।</div>';
  bank.innerHTML='<div class="cq-bank-toolbar"><input id="cqBankSearch" type="search" placeholder="প্রশ্ন/প্রতিষ্ঠান/বিষয় খুঁজুন..." aria-label="প্রশ্ন ব্যাংক খুঁজুন"><nav class="cq-bank-tabs" aria-label="প্রশ্ন ব্যাংক বিভাগ"><button class="active" data-bank-tab="latest">প্রশ্ন ব্যাংক</button><button data-bank-tab="institutions">প্রতিষ্ঠান ভিত্তিক</button><button data-bank-tab="subjects">বিষয় ভিত্তিক</button><button data-bank-tab="common">Common Questions</button></nav></div>'+
   '<section class="cq-bank-section" id="cqLatest"><div class="cq-bank-section-head"><div><h2>সর্বশেষ প্রশ্ন ব্যাংক</h2><p>সর্বশেষ প্রকাশিত পরীক্ষার প্রশ্ন</p></div><button type="button" class="cq-view-all" id="cqLatestViewAll">View All ↗</button></div><div class="cq-latest-grid">'+latestHtml+'</div></section>'+
   '<section class="cq-bank-section" id="cqInstitutions"><div class="cq-bank-section-head"><div><h2>প্রতিষ্ঠান ভিত্তিক ↗</h2><p>সকল প্রতিষ্ঠানের প্রশ্নব্যাংক</p></div><button type="button" class="cq-view-all" data-bank-tab="institutions">View All ↗</button></div><div class="cq-category-grid">'+instHtml+'</div></section>'+
   '<section class="cq-bank-section" id="cqSubjects"><div class="cq-bank-section-head"><div><h2>বিষয় ভিত্তিক ↗</h2><p>সকল বিষয়ের প্রশ্নব্যাংক</p></div><button type="button" class="cq-view-all" data-bank-tab="subjects">View All ↗</button></div><div class="cq-category-grid">'+subjectHtml+'</div></section>'+
   '<section class="cq-bank-section" id="cqCommon"><div class="cq-bank-section-head"><div><h2>Common Questions ↗</h2><p>একই বিষয়, প্রশ্ন ও সঠিক উত্তর মিলিয়ে একত্র করা প্রশ্ন</p></div><button type="button" class="cq-view-all" id="cqCommonViewAll">View All ↗</button></div><div class="cq-category-grid" id="cqCommonPreview"><div class="empty-bank">Common Questions লোড হচ্ছে…</div></div></section>'+
   '<section class="cq-bank-section" id="cqChapters"><div class="cq-bank-section-head"><div><h2>অধ্যায় ভিত্তিক ↗</h2><p>সকল বিষয়ের প্রকাশিত অধ্যায়</p></div></div><div class="chapter-list">'+chapterHtml+'</div></section>';
  const sections={latest:$("#cqLatest"),institutions:$("#cqInstitutions"),subjects:$("#cqSubjects"),common:$("#cqCommon"),chapters:$("#cqChapters")};
  const syncActiveBankTab=()=>{const header=document.querySelector(".topbar"),toolbar=bank.querySelector(".cq-bank-toolbar");const stickyBottom=Math.max(header?.getBoundingClientRect().bottom||0,toolbar?.getBoundingClientRect().bottom||0);const visibleSections=Object.entries(sections).filter(([,section])=>section&&!section.hidden);let active="latest",nearestDistance=Infinity;visibleSections.forEach(([key,section])=>{const rect=section.getBoundingClientRect();const distance=rect.top-stickyBottom;if(distance<=24&&Math.abs(distance)<nearestDistance){nearestDistance=Math.abs(distance);active=key}});if(nearestDistance===Infinity){let minTop=Infinity;visibleSections.forEach(([key,section])=>{const top=section.getBoundingClientRect().top;if(top<minTop){minTop=top;active=key}})}const atPageBottom=window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-2;if(atPageBottom&&visibleSections.length)active=visibleSections[visibleSections.length-1][0];bank.querySelectorAll(".cq-bank-tabs [data-bank-tab]").forEach(button=>button.classList.toggle("active",button.dataset.bankTab===active))};
  if(bank._bankScrollSync){window.removeEventListener("scroll",bank._bankScrollSync);window.removeEventListener("resize",bank._bankScrollSync)}
  bank._bankScrollSync=syncActiveBankTab;window.addEventListener("scroll",syncActiveBankTab,{passive:true});window.addEventListener("resize",syncActiveBankTab);syncActiveBankTab();
  bank.querySelectorAll("[data-bank-tab]").forEach(b=>b.onclick=()=>{const tab=b.dataset.bankTab;if(tab==="common"){openCommonQuestions(b);return}const target=sections[tab];if(target){const header=document.querySelector(".topbar"),toolbar=bank.querySelector(".cq-bank-toolbar");const stickyBottom=Math.max(header?.getBoundingClientRect().bottom||0,toolbar?.getBoundingClientRect().bottom||0);const offset=stickyBottom+12;window.scrollTo({top:window.scrollY+target.getBoundingClientRect().top-offset,behavior:"smooth"})}});
  const bindLatestCardClicks=grid=>{grid.querySelectorAll(".cq-latest-card[data-exam-group]").forEach(card=>{const open=()=>{const g=exams[Number(card.dataset.examGroup)];if(g)renderBankQuestionList(g.questions,g.exam.name||"পরীক্ষার প্রশ্ন")};card.onclick=open;card.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open()}}})};
  $("#cqLatestViewAll").onclick=()=>{const grid=bank.querySelector("#cqLatest .cq-latest-grid");grid.innerHTML=renderLatestCards(exams);$("#cqLatestViewAll").hidden=true;bindLatestCardClicks(grid);};
  bindLatestCardClicks(bank.querySelector("#cqLatest .cq-latest-grid"));
  let commonItems=[];
  const getCommonItems=async()=>{if(!commonItems.length)commonItems=await loadPublishedQuestions("","","","",false,true,true);return commonItems};
  const openCommonQuestions=async(button)=>{if(button?.disabled)return;if(button){button.disabled=true;button.textContent="লোড হচ্ছে…"}try{const items=await getCommonItems();renderBankQuestionList(items,"Common Questions",renderSubjects,true)}catch(error){notify(error.message||"Common Questions লোড করা যায়নি।");if(button){button.disabled=false;button.textContent=button.dataset.bankTab?"Common Questions":"View All ↗"}}};
  $("#cqCommonViewAll").onclick=()=>openCommonQuestions($("#cqCommonViewAll"));
  const loadCommonPreview=async()=>{const preview=$("#cqCommonPreview");if(!preview)return;try{const items=await getCommonItems();preview.innerHTML=items.length?items.slice(0,6).map((q,index)=>{const appearances=questionExamAppearances(q);const exams=appearances.slice(0,2).map(e=>displayExamName(e)).join(" · ");return '<button type="button" class="cq-category-card" data-common-card="'+index+'"><b>'+escapeHTML(String(q.question||"").slice(0,135))+(String(q.question||"").length>135?"…":"")+'</b><small>📌 '+formatOnlyOne(appearances.length)+' টি পরীক্ষায়'+(exams?" · "+escapeHTML(exams):"")+'</small></button>'}).join(""):'<div class="empty-bank">এখনো একাধিক পরীক্ষায় আসা Common Question পাওয়া যায়নি।</div>';preview.querySelectorAll("[data-common-card]").forEach(card=>card.onclick=()=>renderBankQuestionList(items,"Common Questions",renderSubjects,true))}catch(error){preview.innerHTML='<div class="empty-bank">Common Questions লোড করা যায়নি। <button type="button" class="text-link" id="retryCommonPreview">আবার চেষ্টা করুন</button></div>';$("#retryCommonPreview")?.addEventListener("click",loadCommonPreview)}};
  loadCommonPreview();
  bank.querySelectorAll("[data-institution]").forEach(b=>{const g=institutions[Number(b.dataset.institution)];b.onclick=()=>renderInstitutionExams(g)});
  bank.querySelectorAll("[data-subject-group]").forEach(b=>{const g=subjectGroups[Number(b.dataset.subjectGroup)];b.onclick=()=>{const base=subjects.find(s=>s.id===g.id)||{id:g.id,name:g.name,sub:"প্রকাশিত MCQ",icon:"📘"};activeSubject={...base,chapters:[...g.chapters]};openSubject(g.id)}});
  bank.querySelectorAll("[data-bank-chapter]").forEach(b=>b.onclick=()=>{const g=chapterList[Number(b.dataset.bankChapter)];const base=subjects.find(s=>s.id===g.subjectId)||{id:g.subjectId,name:g.subjectName,sub:"প্রকাশিত MCQ",icon:"📘"};activeSubject={...base,chapters:[g.chapter]};openChapter(0)});
  $("#cqBankSearch").oninput=e=>{const term=e.target.value.trim().toLocaleLowerCase();bank.querySelectorAll("[data-search]").forEach(card=>card.hidden=!!term&&!card.dataset.search.toLocaleLowerCase().includes(term));};
 }catch(e){console.error("Question bank dashboard failed",e);bank.innerHTML=head("প্রশ্ন ব্যাংক","প্রশ্ন লোড করা যায়নি",false)+'<div class="empty-bank">প্রশ্ন ব্যাংক আনতে সমস্যা হয়েছে। ইন্টারনেট সংযোগ ও লগইন যাচাই করে আবার চেষ্টা করুন।<br>'+escapeHTML(e?.message||"অজানা সমস্যা")+'<br><br><button class="primary-btn" id="retryBankDashboard">আবার চেষ্টা করুন</button></div>';$("#retryBankDashboard").onclick=()=>{publishedQuestionsCache=null;renderSubjects()}}
}
function renderInstitutionExams(group){
 const exams=[...group.exams.values()].sort((a,b)=>String(b.exam.date||b.exam.year||"").localeCompare(String(a.exam.date||a.exam.year||"")));
 const title=institutionLabels[group.id]||group.id;
 const cards=exams.map((g,i)=>'<button class="cq-category-card cq-institution-exam" data-inst-exam="'+i+'"><b>'+escapeHTML(g.exam.name||"নাম উল্লেখ নেই")+'</b><small>'+escapeHTML([g.exam.year,g.exam.stage,g.exam.set].filter(Boolean).join(" · "))+' · MCQ: '+g.questions.length+'</small></button>').join("");
 bank.innerHTML='<div class="crumbs"><button id="backBankDashboard">প্রশ্ন ব্যাংক</button> / '+escapeHTML(title)+'</div>'+head(title,"পরীক্ষা নির্বাচন করুন")+'<div class="cq-category-grid">'+(cards||'<div class="empty-bank">এই প্রতিষ্ঠানের কোনো পরীক্ষা পাওয়া যায়নি।</div>')+'</div>';
 $("#backBankDashboard").onclick=renderSubjects;
 bank.querySelectorAll("[data-inst-exam]").forEach(b=>{const g=exams[Number(b.dataset.instExam)];b.onclick=()=>renderBankQuestionList(g.questions,g.exam.name||title,()=>renderInstitutionExams(group))});
}
function renderBankQuestionList(items,title,backFn=renderSubjects,showQuestionNumbers=false){
 const list=sortQuestionsByAppearance(items.slice().sort((a,b)=>String(b.exam?.date||b.exam?.year||"").localeCompare(String(a.exam?.date||a.exam?.year||""))));
 const optionLabels={A:"ক",B:"খ",C:"গ",D:"ঘ"};
 const readKey="chakriq-read-questions";
 let readSet=new Set();try{readSet=new Set(JSON.parse(localStorage.getItem(readKey)||"[]"))}catch(_){}
 const subjectsInList=[...new Set(list.map(q=>q.subjectId))];
 const tabs='<div class="cq-question-filters"><nav class="cq-question-subjects"><button class="active" data-qsubject="all">সব</button>'+subjectsInList.map(id=>'<button data-qsubject="'+escapeHTML(id)+'">'+escapeHTML(subjectLabels[id]||list.find(q=>q.subjectId===id)?.subjectName||id)+'</button>').join("")+'</nav><nav class="cq-read-tabs"><button class="active" data-read-filter="all">All</button><button data-read-filter="read">Read</button><button data-read-filter="unread">Unread</button></nav></div>';
 const cards=list.map((q,i)=>{const appearances=questionHistoryAppearances(q);const count=appearances.length;const shown=appearances.slice(0,3);const extra=Math.max(0,count-shown.length);return '<article class="mcq-card cq-bank-mcq" data-qid="'+escapeHTML(q.id)+'" data-subject="'+escapeHTML(q.subjectId)+'" data-read="'+(readSet.has(q.id)?"read":"unread")+'"><div class="cq-mcq-top"><span class="cq-question-number">'+formatBengaliNumber(i+1)+'.</span><span class="cq-appearance-count">📌 '+formatOnlyOne(count)+' টি পরীক্ষায়</span><button class="cq-mcq-bookmark" type="button" data-bookmark-q="'+escapeHTML(q.id)+'">☆ দাগান</button></div><h3 class="cq-question-title">'+formatMathHTML(q.question)+'</h3><div class="cq-question-content"><div class="answer-list">'+Object.entries(q.options).map(([k,v])=>'<button class="answer-option" type="button" data-answer="'+k+'"><span class="option-key">'+optionLabels[k]+'</span>'+formatMathHTML(v)+'</button>').join("")+'</div><button class="cq-answer-hint" type="button" data-answer-hint="'+escapeHTML(q.id)+'" hidden>👁️ উত্তর দেখতে চাপুন</button><div class="answer-feedback" data-feedback-for="'+escapeHTML(q.id)+'"></div><section class="cq-exam-history"><h4>📋 যে পরীক্ষায় এসেছে:</h4>'+(shown.length?shown.map((e,ei)=>'<div class="cq-exam-history-item">'+escapeHTML([displayExamName(e),displayExamYear(e),e.stage,showQuestionNumbers&&e.questionNumber?"প্রশ্ন "+e.questionNumber:""].filter(Boolean).join(' - ').replace(/\d/g,d=>"০১২৩৪৫৬৭৮৯"[Number(d)]))+'</div>').join(""):'<div class="cq-exam-history-empty">পরীক্ষার তথ্য যোগ করা হয়নি</div>')+(extra?'<button class="cq-more-exams" type="button" data-more-exams="'+escapeHTML(q.id)+'">+ আরও '+formatOnlyOne(extra)+' টি পরীক্ষা</button>':'')+'</section></div></article>'}).join("");
 bank.innerHTML='<div class="crumbs"><button id="backBankDashboard">প্রশ্ন ব্যাংক</button> / '+escapeHTML(title)+'</div>'+head(escapeHTML(title),formatBengaliNumber(list.length)+"টি প্রকাশিত MCQ · সব অপশন খোলা আছে") + tabs + '<label class="cq-answer-privacy"><input type="checkbox" id="cqHideAnswers"><span>🙈 উত্তর লুকিয়ে পড়ুন</span><small>নিজে ভেবে উত্তর দিন, পরে মিলিয়ে নিন</small></label>' +(list.length?'<div class="cq-question-stack">'+cards+'</div>':'<div class="empty-bank">এই বিভাগে প্রশ্ন নেই।</div>');
  window.scrollTo(0,0);
 $("#backBankDashboard").onclick=backFn;
 let hideAnswers=false;
 const privacyToggle=bank.querySelector("#cqHideAnswers");
 const revealDirectAnswer=async (card,forceReveal=false)=>{
  if((hideAnswers&&!forceReveal)||card.__answerKeyLoading)return;
  const q=list.find(x=>x.id===card.dataset.qid),feedback=card.querySelector(".answer-feedback");
  if(!q||!feedback)return;
  if(!cqUser){feedback.className="answer-feedback show bad";feedback.textContent="সঠিক উত্তর দেখতে আগে লগইন করুন।";return}
  card.__answerKeyLoading=true;
  try{
   const correct=card.__correctOption||await loadQuestionAnswerKey(q.id);card.__correctOption=correct;
   if((hideAnswers&&!forceReveal)||!card.isConnected)return;
   card.querySelectorAll("[data-answer]").forEach(x=>x.classList.remove("correct","wrong"));
   card.querySelector('[data-answer="'+correct+'"]')?.classList.add("correct");
   feedback.className="answer-feedback show";
   feedback.innerHTML="সঠিক উত্তর: "+escapeHTML(optionLabels[correct]||correct)+" — "+escapeHTML(q.options[correct]||"")+'<div class="explanation"><b>ব্যাখ্যা:</b> '+formatMathHTML(q.explanation||"এই প্রশ্নের ব্যাখ্যা এখনো যোগ করা হয়নি।")+'</div>'+renderBcsImages(q.explanationImages,"ব্যাখ্যার ছবি");bindBcsImageErrors(feedback);
   card.__hideAnswer=()=>{card.querySelectorAll("[data-answer]").forEach(x=>x.classList.remove("correct","wrong"));feedback.className="answer-feedback";feedback.textContent=""};
   card.__revealDirectAnswer=revealDirectAnswer;
  }catch(error){if(!hideAnswers&&card.isConnected){feedback.className="answer-feedback show bad";feedback.textContent=error.message}}
  finally{card.__answerKeyLoading=false}
 };
 privacyToggle?.addEventListener("change",()=>{hideAnswers=privacyToggle.checked;bank.querySelectorAll(".cq-bank-mcq").forEach(card=>{const hint=card.querySelector("[data-answer-hint]");if(hint)hint.hidden=!hideAnswers;if(hideAnswers)card.__hideAnswer?.();else if(card.__revealAnswer)card.__revealAnswer();else card.__revealDirectAnswer?.(card)})});
 // Unchecked mode: load answers immediately for signed-in students only.
 if(cqUser)bank.querySelectorAll(".cq-bank-mcq").forEach(card=>{card.__revealDirectAnswer=revealDirectAnswer;revealDirectAnswer(card)});
 const subjectNav=bank.querySelector(".cq-question-subjects");
 if(subjectNav){
  const rail=document.createElement("div");
  rail.className="cq-subject-scroll";
  const prev=document.createElement("button"),next=document.createElement("button");
  prev.type=next.type="button";
  prev.className="cq-subject-arrow cq-subject-prev";next.className="cq-subject-arrow cq-subject-next";
  prev.setAttribute("aria-label","আগের বিষয়");next.setAttribute("aria-label","পরের বিষয়");
  prev.textContent="‹";next.textContent="›";
  subjectNav.before(rail);rail.append(prev,subjectNav,next);
  const sync=()=>{
   if(!rail.isConnected){observer?.disconnect();return;}
   const max=Math.max(0,subjectNav.scrollWidth-subjectNav.clientWidth);
   const mobile=window.matchMedia("(max-width: 580px)").matches;
   rail.classList.toggle("has-overflow",mobile&&max>2);
   prev.hidden=!mobile||max<=2||subjectNav.scrollLeft<=1;
   next.hidden=!mobile||max<=2||subjectNav.scrollLeft>=max-1;
  };
  const move=direction=>subjectNav.scrollBy({left:direction*subjectNav.clientWidth*.65,behavior:"smooth"});
  prev.addEventListener("click",()=>move(-1));next.addEventListener("click",()=>move(1));
  subjectNav.addEventListener("scroll",sync,{passive:true});
  const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(sync):null;
  observer?.observe(rail);observer?.observe(subjectNav);
  requestAnimationFrame(sync);
 }
 const applyFilters=()=>{const subject=bank.querySelector("[data-qsubject].active")?.dataset.qsubject||"all",read=bank.querySelector("[data-read-filter].active")?.dataset.readFilter||"all";bank.querySelectorAll(".cq-bank-mcq").forEach(card=>{card.hidden=(subject!=="all"&&card.dataset.subject!==subject)||(read!=="all"&&card.dataset.read!==read)})};
 bank.querySelectorAll("[data-qsubject]").forEach(b=>b.onclick=()=>{bank.querySelectorAll("[data-qsubject]").forEach(x=>x.classList.toggle("active",x===b));applyFilters()});
 bank.querySelectorAll("[data-read-filter]").forEach(b=>b.onclick=()=>{bank.querySelectorAll("[data-read-filter]").forEach(x=>x.classList.toggle("active",x===b));applyFilters()});
 bank.querySelectorAll("[data-bookmark-q]").forEach(b=>{const q=list.find(x=>x.id===b.dataset.bookmarkQ);if(q){refreshBookmarkButton(q.id,b);b.onclick=()=>toggleBookmark(q,b)}});
 bank.querySelectorAll("[data-answer-hint]").forEach(b=>b.onclick=()=>{const card=b.closest(".cq-bank-mcq");if(card)revealDirectAnswer(card,true)});
 bank.querySelectorAll("[data-more-exams]").forEach(b=>b.onclick=()=>{const q=list.find(x=>x.id===b.dataset.moreExams);if(!q)return;const history=b.closest(".cq-exam-history");history.querySelectorAll(".cq-exam-history-item").forEach(x=>x.remove());history.insertAdjacentHTML("beforeend",questionHistoryAppearances(q).slice(3).map(e=>'<div class="cq-exam-history-item">'+escapeHTML([displayExamName(e),displayExamYear(e),e.stage].filter(Boolean).join(" - ").replace(/\d/g,d=>"০১২৩৪৫৬৭৮৯"[Number(d)]))+'</div>').join(""));b.remove()});
 bank.querySelectorAll(".cq-bank-mcq [data-answer]").forEach(b=>b.onclick=async()=>{
  const card=b.closest(".cq-bank-mcq"),q=list.find(x=>x.id===card?.dataset.qid),feedback=card?.querySelector(".answer-feedback");
  if(!q||!feedback)return;
  if(!cqUser){feedback.className="answer-feedback show bad";feedback.textContent="উত্তর যাচাই ও ইতিহাস সংরক্ষণ করতে আগে লগইন করুন।";openAuth();return}
  card.querySelectorAll("[data-answer]").forEach(x=>x.disabled=true);feedback.className="answer-feedback show";feedback.textContent="উত্তর যাচাই হচ্ছে…";
  const revealResult=()=>{
   const right=!!card.__answerRight,correct=card.__correctOption||"";
   b.classList.add(right?"correct":"wrong");if(!right&&correct)card.querySelector('[data-answer="'+correct+'"]')?.classList.add("correct");
   feedback.className="answer-feedback show "+(right?"good":"bad");
   feedback.innerHTML=(right?"সঠিক উত্তর!":correct?"সঠিক উত্তর: "+escapeHTML(optionLabels[correct]||correct)+" — "+escapeHTML(q.options[correct]||""):"উত্তরটি সঠিক হয়নি।")+'<div class="explanation"><b>ব্যাখ্যা:</b> '+formatMathHTML(q.explanation||"এই প্রশ্নের ব্যাখ্যা এখনো যোগ করা হয়নি।")+'</div>';
   card.__revealAnswer=revealResult;
  };
  card.__hideAnswer=()=>{b.classList.remove("correct","wrong");card.querySelectorAll("[data-answer]").forEach(x=>x.classList.remove("correct","wrong"));feedback.className="answer-feedback show";feedback.textContent="আপনার উত্তর নির্বাচন করা হয়েছে। উপরের “উত্তর লুকিয়ে পড়ুন” বন্ধ করলে সঠিক উত্তর ও ব্যাখ্যা দেখা যাবে।"};
  try{
   const attemptId=newPracticeAttemptId(),attemptUid=cqUser.uid;let locallySaved=false;try{await savePendingPracticeAttempt(attemptUid,{attemptId,questionId:q.id,selectedOption:b.dataset.answer,subjectId:q.subjectId||"",chapter:q.chapter||"",createdAt:new Date().toISOString()});locallySaved=true}catch(storageError){console.warn("Local practice save unavailable:",storageError)}const idToken=await cqUser.getIdToken(),r=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/questions/check-answer",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+idToken},body:JSON.stringify({questionId:q.id,selectedOption:b.dataset.answer,attemptId})}),data=await r.json().catch(()=>({}));
   if(!r.ok||!data.success)throw Error(data.message||"উত্তর যাচাই করা যায়নি।");
   if(locallySaved)await removePendingPracticeAttempt(attemptUid,attemptId);card.__answerRight=!!data.isCorrect;card.__correctOption=data.correctOption||"";if(card.__correctOption)cqAnswerKeyCache.set(q.id,card.__correctOption);
   revealResult();
   card.dataset.read="read";try{readSet.add(q.id);localStorage.setItem(readKey,JSON.stringify([...readSet]))}catch(_){}
  }catch(error){console.error("Answer check failed:",error);feedback.className="answer-feedback show bad";feedback.textContent=locallySaved?"উত্তরটি ডিভাইসে অপেক্ষমাণ হিসেবে সংরক্ষিত হয়েছে। সার্ভার সংযোগ ফিরে এলে স্বয়ংক্রিয়ভাবে যাচাই ও Sync হবে; এখনো ফল যাচাই হয়নি।":"সার্ভারে উত্তর যাচাই করা যায়নি এবং ডিভাইসেও সংরক্ষণ করা সম্ভব হয়নি। আবার চেষ্টা করুন।";card.querySelectorAll("[data-answer]").forEach(x=>x.disabled=false)}
 });

}

async function openSubject(id){
 if(!activeSubject||activeSubject.id!==id)activeSubject=subjects.find(s=>s.id===id)||activeSubject;
 if(!activeSubject||activeSubject.id!==id){notify("বিষয়টি পাওয়া যায়নি।");renderSubjects();return}
 bank.innerHTML='<div class="empty-bank">প্রশ্ন লোড হচ্ছে…</div>';
 try{
  const all=await loadPublishedQuestions(),items=all.filter(q=>studentSubjectId(q.subjectId)===studentSubjectId(id));
  if(!items.length){bank.innerHTML=head(escapeHTML(activeSubject.name),"০টি প্রকাশিত প্রশ্ন",true)+'<div class="empty-bank">এই বিষয়ে এখনো কোনো প্রকাশিত MCQ নেই।</div>';bank.querySelector(".view-head .back-btn")?.addEventListener("click",renderSubjects);return}
  renderBankQuestionList(items,activeSubject.name,renderSubjects);
 }catch(error){console.error("Subject questions load failed:",error);bank.innerHTML=head(escapeHTML(activeSubject.name),"প্রশ্ন লোড করা যায়নি",true)+'<div class="empty-bank">আবার চেষ্টা করুন।<br><br><button class="primary-btn" id="retrySubjectQuestions">আবার চেষ্টা করুন</button></div>';$("#goBack").onclick=renderSubjects;$("#retrySubjectQuestions").onclick=()=>{publishedQuestionsCache=null;openSubject(id)}}
}


function typesetMath(root=document.body){if(!window.MathJax||!window.MathJax.typesetPromise)return;if(root&&root.nodeType===1&&root.querySelectorAll){try{window.MathJax.typesetClear([root])}catch(_){}window.MathJax.typesetPromise([root]).catch(error=>console.warn("MathJax render failed:",error))}}
(function observeMathContent(){const target=document.body;if(!target||!window.MutationObserver)return;let queued=false;const observer=new MutationObserver(records=>{const relevant=records.some(record=>{if(record.target.closest&&record.target.closest("mjx-container"))return false;return [...record.addedNodes].some(node=>!(node.nodeType===1&&node.matches&&node.matches("mjx-container")))});if(!relevant||queued)return;queued=true;requestAnimationFrame(()=>{queued=false;typesetMath(target)})});observer.observe(target,{childList:true,subtree:true,characterData:true});if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>typesetMath(target),{once:true});else typesetMath(target);window.addEventListener("load",()=>typesetMath(target),{once:true})})();
function formatMathHTML(value){
 let source=String(value??"").trim();
 // Remove accidental Markdown heading markers and unmatched closing math tokens
 // commonly introduced by PDF/CSV question imports.
 source=source.replace(/^#{1,6}\s*/,"");
 if(source.startsWith("}"))source=source.replace(/^}+\s*/,"");
 if(!source.includes("\\("))source=source.replace(/\\\)/g,"");
 if(!source.includes("\\["))source=source.replace(/\\\]/g,"");
 const parts=source.split(/(\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
 return parts.map((part,index)=>{
  if(index%2)return escapeHTML(part);
  let s=part;
  s=s.replace(/√(\d+)\s*ভিত্তিক\s*log\s*([A-Za-z])/gi,(_,base,v)=>"\\(\\log_{\\sqrt{"+base+"}}"+v+"\\)");
  s=s.replace(/√\s*(\d+|[A-Za-z]|\([^)]*\))/g,(_,v)=>"\\(\\sqrt{"+v.replace(/^\((.*)\)$/,"$1")+"}\\)");
  s=s.replace(/(\d+)\s*\/\s*(\d+)/g,(_,a,b)=>"\\(\\frac{"+a+"}{"+b+"}\\)");
  s=s.replace(/([A-Za-z])\s*\^\s*\{?(\d+)\}?/g,(_,v,p)=>"\\("+v+"^{"+p+"}\\)");
  s=s.replace(/\(([^()\n]+)\)\s*(\d+)/g,(_,expr,p)=>"\\(("+expr+")^{"+p+"}\\)");
  s=s.replace(/\b([A-Za-z])(\d+)\b/g,(_,v,p)=>"\\("+v+"^{"+p+"}\\)");
  s=s.replace(/\blog\s*_\s*(\{[^}]+\}|\w+)\s*([A-Za-z])?/gi,(_,base,v="")=>"\\(\\log_{"+base.replace(/[{}]/g,"")+"}"+v+"\\)");
  s=s.replace(/\blog\s+([A-Za-z])/gi,(_,v)=>"\\(\\log "+v+"\\)");
  return escapeHTML(s);
 }).join("");
}
function escapeHTML(value){return String(value??"").replace(/১/g,bengaliOne).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function resolveBcsImageUrl(path){
 const value=String(path??"").trim().replace(/\\/g,"/");
 if(/^https:\/\/raw\.githubusercontent\.com\/MainulRu\/ChakriQ\/main\/data\/bcs_db\/dataset\/images\//i.test(value))return value;
 if(!/^images\/\d+(?:st|nd|rd|th)_bcs\/[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i.test(value))return "";
 return "https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/bcs_db/dataset/"+value.split("/").map(encodeURIComponent).join("/");
}
function renderBcsImages(paths,alt){
 const items=(Array.isArray(paths)?paths:[]).map(path=>{
  const url=resolveBcsImageUrl(path);
  return url?'<figure class="cq-bcs-image-wrap"><img class="cq-bcs-image" src="'+escapeHTML(url)+'" alt="'+escapeHTML(alt)+'" loading="lazy" decoding="async" referrerpolicy="no-referrer"></figure>':"";
 }).filter(Boolean);
 return items.length?'<div class="cq-bcs-images">'+items.join("")+'</div>':"";
}
function bindBcsImageErrors(root=bank){
 root.querySelectorAll(".cq-bcs-image").forEach(img=>img.addEventListener("error",()=>img.closest(".cq-bcs-image-wrap")?.remove(),{once:true}));
}
const GITHUB_BCS_DATASET_URL="https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/bcs_db/dataset/bcs_preliminary_question_bank.json";
let githubBcsDatasetPromise=null,githubBcsQuestionsCache=null;
function openChakriQPublicCache(){return new Promise((resolve,reject)=>{if(!window.indexedDB){reject(Error("IndexedDB unavailable"));return}const request=indexedDB.open("chakriq-public-cache",4);request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains("datasets"))request.result.createObjectStore("datasets");if(!request.result.objectStoreNames.contains("attempts"))request.result.createObjectStore("attempts");if(!request.result.objectStoreNames.contains("model-tests"))request.result.createObjectStore("model-tests");if(!request.result.objectStoreNames.contains("bookmarks"))request.result.createObjectStore("bookmarks")};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||Error("IndexedDB open failed"))})}
async function readGithubBcsDatasetCache(){try{const db=await openChakriQPublicCache();return await new Promise((resolve,reject)=>{const r=db.transaction("datasets","readonly").objectStore("datasets").get("bcs-preliminary-v1");r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error)})}catch(_){return null}}
async function writeGithubBcsDatasetCache(value){try{const db=await openChakriQPublicCache();await new Promise((resolve,reject)=>{const tx=db.transaction("datasets","readwrite");tx.objectStore("datasets").put(value,"bcs-preliminary-v1");tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}catch(error){console.warn("GitHub question cache write skipped:",error)}}
function newPracticeAttemptId(){return crypto?.randomUUID?crypto.randomUUID():"cq"+Date.now().toString(36)+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2)}
async function savePendingPracticeAttempt(uid,item){const db=await openChakriQPublicCache();await new Promise((resolve,reject)=>{const tx=db.transaction("attempts","readwrite");tx.objectStore("attempts").put({...item,uid},uid+"|"+item.attemptId);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
async function getPendingPracticeAttempts(uid){const db=await openChakriQPublicCache();return await new Promise((resolve,reject)=>{const tx=db.transaction("attempts","readonly"),r=tx.objectStore("attempts").getAll();r.onsuccess=()=>resolve((r.result||[]).filter(x=>x.uid===uid));r.onerror=()=>reject(r.error)})}
async function removePendingPracticeAttempt(uid,attemptId){const db=await openChakriQPublicCache();await new Promise((resolve,reject)=>{const tx=db.transaction("attempts","readwrite");tx.objectStore("attempts").delete(uid+"|"+attemptId);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
async function saveLocalModelTest(uid,testId,state){const db=await openChakriQPublicCache();await new Promise((resolve,reject)=>{const tx=db.transaction("model-tests","readwrite");tx.objectStore("model-tests").put({...state,uid,testId},uid+"|"+testId);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
async function getLocalModelTest(uid,testId){const db=await openChakriQPublicCache();return await new Promise((resolve,reject)=>{const r=db.transaction("model-tests","readonly").objectStore("model-tests").get(uid+"|"+testId);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error)})}
async function deleteLocalModelTest(uid,testId){const db=await openChakriQPublicCache();await new Promise((resolve,reject)=>{const tx=db.transaction("model-tests","readwrite");tx.objectStore("model-tests").delete(uid+"|"+testId);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
let practiceSyncRunning=false;
async function syncPendingPracticeAttempts(){if(practiceSyncRunning||!cqUser||!navigator.onLine)return;practiceSyncRunning=true;try{const token=await cqUser.getIdToken(),items=await getPendingPracticeAttempts(cqUser.uid);for(const item of items){const r=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/questions/check-answer",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({questionId:item.questionId,selectedOption:item.selectedOption,attemptId:item.attemptId})}),data=await r.json().catch(()=>({}));if(!r.ok||!data.success)break;await removePendingPracticeAttempt(cqUser.uid,item.attemptId)}}catch(error){console.warn("Pending practice sync paused:",error)}finally{practiceSyncRunning=false}}
window.addEventListener("online",()=>{syncPendingPracticeAttempts();syncPendingBookmarks();if(activeModelTest&&modelTestPendingSubmission&&modelTestDeadlineAt>Date.now())submitActiveModelTest(false)});
async function getGithubBcsDataset(){if(githubBcsDatasetPromise)return githubBcsDatasetPromise;githubBcsDatasetPromise=(async()=>{const cached=await readGithubBcsDatasetCache();if(cached&&Array.isArray(cached.questions)&&cached.questions.length)return cached;const response=await fetch(GITHUB_BCS_DATASET_URL,{cache:"force-cache"});if(!response.ok)throw Error("GitHub JSON পাওয়া যায়নি ("+response.status+")");const data=await response.json();if(!data||!Array.isArray(data.questions)||!Array.isArray(data.exams)||data.questions.length<1000)throw Error("GitHub প্রশ্ন ডেটার কাঠামো সঠিক নয়");await writeGithubBcsDatasetCache(data);return data})().catch(error=>{githubBcsDatasetPromise=null;throw error});return githubBcsDatasetPromise}
async function githubQuestionId(question,options){if(!crypto?.subtle)throw Error("এই ডিভাইসে নিরাপদ প্রশ্ন ID তৈরি করা যাচ্ছে না");const normalize=value=>String(value??"").normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase(),sorted=["A","B","C","D"].map(k=>normalize(options[k])).sort(),bytes=new TextEncoder().encode(JSON.stringify([normalize(question),sorted])),digest=await crypto.subtle.digest("SHA-256",bytes);return "q_"+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("")}
async function loadGithubFallbackQuestions(subjectIdFilter="",chapterFilter="",topicIdFilter="",subtopicIdFilter=""){if(githubBcsQuestionsCache)return githubBcsQuestionsCache;const data=await getGithubBcsDataset(),exams=new Map(data.exams.map(x=>[x.slug,x])),subjectMap={1:"bn",2:"en",3:"gk",4:"gk",5:"gk",6:"science",7:"ict",8:"math",9:"mental",10:"other"},merged=new Map();for(const raw of data.questions){const options={A:String(raw.option_a||""),B:String(raw.option_b||""),C:String(raw.option_c||""),D:String(raw.option_d||"")},question=String(raw.question||"");if(!question||!Object.values(options).every(Boolean)||!["A","B","C","D"].includes(String(raw.correct_answer||"")))continue;const id=await githubQuestionId(question,options),sid=subjectMap[Number(raw.subject_id)]||"other",taxonomy=(data.taxonomy||[]).find(x=>Number(x.id)===Number(raw.subject_id)),exam=exams.get(raw.exam_slug)||{},appearance={appearanceId:String(raw.exam_slug||"")+":"+String(raw.question_number||""),categoryId:"bcs",name:String(exam.title||raw.exam_slug||"BCS"),year:String(exam.date||"").slice(0,4),stage:"প্রিলিমিনারি",set:String(exam.set_code||""),date:String(exam.date||""),questionNumber:String(raw.question_number||"")};let q=merged.get(id);if(!q){q={id,subjectId:sid,subjectName:String(taxonomy?.subject_bn||raw.subject_bn||sid),chapter:String(taxonomy?.subject_bn||raw.subject_bn||sid),topicId:"",topic:"",subtopicId:"",subtopic:"",question,options,explanation:String(raw.solve_note||""),questionImages:Array.isArray(raw.question_image_paths)?raw.question_image_paths:[],explanationImages:Array.isArray(raw.solve_note_image_paths)?raw.solve_note_image_paths:[],difficulty:"",exam:appearance,examCategory:"bcs",examAppearances:[],questionNumber:String(raw.question_number||""),correctOption:String(raw.correct_answer)};merged.set(id,q)}if(!q.examAppearances.some(x=>x.appearanceId===appearance.appearanceId))q.examAppearances.push(appearance)}githubBcsQuestionsCache=[...merged.values()].map(q=>({...q,examAppearances:q.examAppearances.sort((a,b)=>String(b.date).localeCompare(String(a.date))),exam:q.examAppearances.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0]||q.exam}));return githubBcsQuestionsCache}

async function loadPublishedQuestions(subjectIdFilter="",chapterFilter="",topicIdFilter="",subtopicIdFilter="",allowBcsGithubFallback=false,commonOnly=false,allowPublicCommon=false){
 const cacheKey=[subjectIdFilter,chapterFilter,topicIdFilter,subtopicIdFilter,commonOnly?"common":"canonical"].join("|");
 if(!publishedQuestionsCache)publishedQuestionsCache=new Map();
 if(publishedQuestionsCache.has(cacheKey))return publishedQuestionsCache.get(cacheKey);
 await cqAuthReady;
 if(!cqUser&&!(commonOnly&&allowPublicCommon))throw Error("প্রকাশিত প্রশ্ন দেখতে আগে লগইন করুন।");
 const headers={"Content-Type":"application/json"};
 if(cqUser)headers.Authorization="Bearer "+await cqUser.getIdToken();
 const response=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/questions/list",{method:"POST",cache:"no-store",headers,body:JSON.stringify({subjectId:subjectIdFilter,chapter:chapterFilter,topicId:topicIdFilter,subtopicId:subtopicIdFilter,commonOnly})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||!data.success||!Array.isArray(data.rows))throw Error(data.message||"GitHub থেকে প্রকাশিত প্রশ্ন লোড করা যায়নি।");
 const result=[...new Map(data.rows.filter(q=>q&&q.id).map(q=>[q.id,q])).values()];
 publishedQuestionsCache.set(cacheKey,result);
 return result;
}

let chapterPracticeCatalogCache=null,chapterPracticeCatalogRequest=null;
async function getChapterPracticeCatalog(){
 if(chapterPracticeCatalogCache)return chapterPracticeCatalogCache;
 if(chapterPracticeCatalogRequest)return chapterPracticeCatalogRequest;
 if(!cqUser)return [];
 chapterPracticeCatalogRequest=(async()=>{
  const token=await cqUser.getIdToken(),r=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/chapter-practice/catalog",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({action:"list"})}),d=await r.json().catch(()=>({}));
  if(!r.ok||!d.success)throw Error(d.message||"Chapter Practice সূচিপত্র লোড হয়নি।");
  chapterPracticeCatalogCache=Array.isArray(d.nodes)?d.nodes:[];
  return chapterPracticeCatalogCache;
 })();
 try{return await chapterPracticeCatalogRequest}catch(e){chapterPracticeCatalogRequest=null;throw e}
}
async function openChapterPracticeTopic(topic,chapter){
 if(!cqUser){notify("টপিকের প্রশ্ন অনুশীলন করতে আগে লগইন করুন।");openAuth();return}
 activeSubject=subjects.find(s=>s.id===topic.subjectId)||{id:topic.subjectId,name:topic.subjectId,chapters:[]};
 home.classList.add("view-hidden");bank.classList.remove("view-hidden");hideOtherViews();setNav("bank");
 bank.innerHTML=head(escapeHTML(topic.title),"টপিকভিত্তিক প্রকাশিত MCQ লোড হচ্ছে…",true)+'<div class="empty-bank">প্রশ্ন লোড হচ্ছে…</div>';
 try{
  const items=sortQuestionsByAppearance(await loadPublishedQuestions(topic.subjectId,chapter.title,topic.id));
  if(!items.length){bank.innerHTML=head(escapeHTML(topic.title),"এই টপিকে এখনো প্রশ্ন প্রকাশিত হয়নি।",true)+'<div class="empty-bank">প্রশ্ন যোগ ও প্রকাশ হলে এখানে অনুশীলন করা যাবে।</div>';bank.querySelector(".view-head .back-btn")?.addEventListener("click",()=>openSubject(topic.subjectId));return}
  renderQuestion(chapter.title,items,0);
 }catch(e){bank.innerHTML=head(escapeHTML(topic.title),"প্রশ্ন লোড করা যায়নি",true)+'<div class="empty-bank">'+escapeHTML(e.message)+'</div>';bank.querySelector(".view-head .back-btn")?.addEventListener("click",()=>openSubject(topic.subjectId))}
}
async function bindChapterPracticeTopicCards(){
 if(!cqUser)return;
 try{
  const nodes=await getChapterPracticeCatalog();
  for(const config of [{host:"#homeChapters",subjectId:"bn"},{host:"#homeEnglishChapters",subjectId:"en"}]){
   const host=$(config.host);if(!host)continue;
   host.querySelectorAll("details.home-subtopic-card").forEach(card=>{
    const title=card.querySelector(".home-subtopic-copy b")?.textContent?.trim()||"";
    const chapterCard=card.closest(".home-chapter-item"),chapterTitle=chapterCard?.querySelector(".home-chapter-copy b")?.textContent?.trim()||"";
    let candidates=nodes.filter(n=>n.type==="topic"&&n.subjectId===config.subjectId&&n.title===title&&n.status!=="draft");
    if(chapterTitle)candidates=candidates.filter(n=>nodes.some(p=>p.id===n.parentId&&p.type==="chapter"&&p.title===chapterTitle));
    if(candidates.length!==1)return;
    const topic=candidates[0],chapter=nodes.find(n=>n.id===topic.parentId&&n.type==="chapter");
    if(!chapter)return;
    const summary=card.querySelector("summary");if(!summary||summary.dataset.chapterPracticeBound==="1")return;
    summary.dataset.chapterPracticeBound="1";
    summary.addEventListener("click",e=>{e.preventDefault();openChapterPracticeTopic(topic,chapter)});
   });
  }
 }catch(e){console.warn("Chapter Practice catalog binding unavailable:",e.message)}
}


// Independent Bangla completed-review dataset. Keep this source separate from the Universal Question Bank.
let banglaCompletedReviewData=null;
let banglaReviewHideAnswers=false;
let banglaReviewStep=1,banglaReviewSection='grammar',banglaReviewChapter='';
async function loadBanglaCompletedReview(){
 const section=$("#banglaCompletedReviewSection");if(!section)return;
 const status=$("#banglaReviewStatus"),host=$("#banglaReviewChapters");
 if(banglaCompletedReviewData){renderBanglaReviewChapters();return}
 status.textContent="১,০২১টি প্রশ্ন লোড হচ্ছে…";
 try{
  const url="https://raw.githubusercontent.com/MainulRu/ChakriQ/main/data/chapterSubjects/bangla-completed-review/questions.json";
  const response=await fetch(url,{cache:"no-store"});
  if(!response.ok)throw Error("মূল প্রশ্নের ফাইল পাওয়া যায়নি ("+response.status+")");
  const data=await response.json();
  if(!Array.isArray(data.questions)||data.questions.length!==Number(data.expected_question_count||1021))throw Error("প্রশ্নের সংখ্যা যাচাই করা যায়নি");
  banglaCompletedReviewData=data;
  renderBanglaReviewChapters();
 }catch(error){status.textContent="প্রশ্ন লোড করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।";console.error("Bangla completed-review load failed:",error)}
}
function renderBanglaReviewChapters(){
 const data=banglaCompletedReviewData;if(!data)return;
 const status=$("#banglaReviewStatus"),host=$("#banglaReviewChapters");if(!host)return;
 const groups=new Map();
 data.questions.forEach(q=>{
  const chapter=String(q.chapter_context||"অধ্যায় নির্ধারিত নয়");
  if(!groups.has(chapter))groups.set(chapter,new Map());
  const topics=groups.get(chapter),topic=String(q.topic_context||"টপিক নির্ধারিত নয়");
  if(!topics.has(topic))topics.set(topic,[]);
  topics.get(topic).push(q);
 });
 const bn=value=>String(value).replace(/[0-9]/g,d=>"০১২৩৪৫৬৭৮৯"[Number(d)]);
 const clean=value=>String(value).replace(/^\s*\d+(?:\.\d+)*\s*[·.)-]\s*/,"").trim();
 const sections=[
  {id:"grammar",title:"বাংলা ব্যাকরণ",count:"৫২৯",icon:"✎",test:/^[5-8]\s*·/},
  {id:"literature",title:"বাংলা সাহিত্য",count:"২,০১৫",icon:"▤",test:/^[1-4]\s*·/}
 ];
 const topicCount=[...groups.values()].reduce((count,topics)=>count+topics.size,0);
 const questionCount=data.questions.length;
 if(status)status.textContent=questionCount.toLocaleString("bn-BD")+"টি স্বাধীন প্রশ্ন · "+groups.size.toLocaleString("bn-BD")+"টি অধ্যায় · "+topicCount.toLocaleString("bn-BD")+"টি টপিক";
 host.innerHTML=sections.map((section,sectionIndex)=>{
  const chapters=[...groups.entries()].filter(([chapter])=>section.test.test(chapter));
  const chapterTotal=chapters.reduce((n,[,topics])=>n+[...topics.values()].reduce((m,items)=>m+items.length,0),0);
  return '<section class="cq-review-accordion-section"><details class="cq-review-accordion-subject" '+(sectionIndex===0?'open':'')+'><summary class="cq-review-accordion-subject-head"><span class="cq-review-accordion-icon">'+section.icon+'</span><span class="cq-review-accordion-copy"><b>'+section.title+'</b><small>'+chapters.length.toLocaleString("bn-BD")+'টি অধ্যায় · '+chapterTotal.toLocaleString("bn-BD")+'টি MCQ</small></span><strong>'+section.count+'</strong><span class="cq-review-accordion-chevron">⌄</span></summary><div class="cq-review-accordion-body">'+chapters.map(([chapter,topics],chapterIndex)=>{
   const chapterNo=String(chapterIndex+1);
   const total=[...topics.values()].reduce((n,items)=>n+items.length,0);
   return '<details class="cq-review-accordion-chapter" data-review-chapter="'+escapeHTML(chapter)+'" '+(chapterIndex===0?'open':'')+'><summary><span class="cq-review-accordion-number">'+bn(chapterNo)+'</span><span class="cq-review-accordion-copy"><b>'+escapeHTML(clean(chapter))+'</b><small>'+topics.size.toLocaleString("bn-BD")+'টি টপিক · '+total.toLocaleString("bn-BD")+'টি MCQ</small></span><span class="cq-review-accordion-chevron">›</span></summary><div class="cq-review-accordion-topics">'+[...topics.entries()].map(([topic,questions])=>{
    const originalNumber=(topic.match(/^\s*\d+(?:\.\d+)*/)||[])[0]||"";
    const suffix=originalNumber.includes(".")?originalNumber.slice(originalNumber.indexOf(".")):"";
    const number=String(chapterIndex+1)+suffix;
    return '<button type="button" class="cq-review-accordion-topic" data-review-topic="'+escapeHTML(topic)+'"><span class="cq-review-accordion-number">'+bn(number)+'</span><span class="cq-review-accordion-copy"><b>'+escapeHTML(clean(topic))+'</b><small>'+questions.length.toLocaleString("bn-BD")+'টি MCQ</small></span><span class="cq-review-accordion-chevron">›</span></button>';
   }).join("")+'</div></details>';
  }).join("")+'</div></details></section>';
 }).join("");
 host.querySelectorAll("[data-review-topic]").forEach(button=>button.addEventListener("click",()=>{
  const topic=button.dataset.reviewTopic;
  const chapter=button.closest("[data-review-chapter]")?.dataset.reviewChapter;
  if(chapter)openBanglaReviewTopic(chapter,topic);
 }));
}

function openBanglaReviewTopic(chapter,topic){
 const reader=$("#banglaReviewReaderView"),indexView=$("#banglaIndexView");if(!reader||!banglaCompletedReviewData)return;
 const items=banglaCompletedReviewData.questions.filter(q=>q.chapter_context===chapter&&q.topic_context===topic).sort((a,b)=>(Number(a.question_number)||0)-(Number(b.question_number)||0));
 const count=items.length;
 const cleanLabel=value=>String(value||"").replace(/^\s*\d+(?:\.\d+)*\s*[·.)-]\s*/,"").trim();
 const bookmarkStoreKey="chakriq-bangla-review-bookmarks";
 let savedBookmarks=[];
 try{const stored=JSON.parse(localStorage.getItem(bookmarkStoreKey)||"[]");if(Array.isArray(stored))savedBookmarks=stored.map(String)}catch(_){}
 const bookmarkSet=new Set(savedBookmarks);
 const bookmarkId=q=>"bangla-review::"+String(q.chapter_context||"")+"::"+String(q.topic_context||"")+"::"+String(q.question_number||"");
 let html='<div class="crumbs"><button type="button" id="backBanglaReviewIndex">‹ বাংলা সম্পূর্ণ প্রশ্ন বিভাগ</button></div>'+head(escapeHTML(topic),formatBengaliNumber(count)+"টি MCQ · স্বাধীন প্রশ্ন সংগ্রহ",false)+'<label class="cq-answer-privacy"><input type="checkbox" id="banglaReviewHideToggle" '+(banglaReviewHideAnswers?'checked':'')+'><span>🙈 উত্তর লুকিয়ে পড়ুন</span><small>নিজে ভেবে উত্তর দিন, পরে মিলিয়ে নিন</small></label><div class="cq-question-stack">';
 items.forEach((q,index)=>{
  const rawLines=String(q.question_and_options_raw||"").split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  let question="";
  for(const line of rawLines){
   const candidate=line.replace(/^\s*[0-9০-৯]+\s*[.)।-]?\s*/,"").replace(/^\s*\[[^\]]+\]\s*/,"").trim();
   if(!candidate||/^[কখগঘ]\s*[).]/.test(candidate))continue;
   question=candidate.split(/\s*\|\s*ক\s*[).]/,1)[0].trim();
   if(question)break;
  }
  const opts=q.options_detected||{},answer=String(q.answer_raw||"উল্লেখ নেই").trim(),id=bookmarkId(q),isSaved=bookmarkSet.has(id);
  const answerText=opts[answer]?"<b>সঠিক উত্তর:</b> "+escapeHTML(answer)+" — "+formatMathHTML(String(opts[answer])):"<b>সঠিক উত্তর:</b> "+escapeHTML(answer);
  const explanation=String(q.explanation_raw||"");
  const feedback='<div class="answer-feedback '+(banglaReviewHideAnswers?'':'show')+'" data-independent-feedback '+(banglaReviewHideAnswers?'hidden':'')+'>'+answerText+(explanation?'<div class="explanation"><b>ব্যাখ্যা:</b> '+formatMathHTML(explanation)+'</div>':'')+'</div>';
  const exam=String(q.exam_history_raw||"বিগত প্রশ্ন");
  html+='<article class="mcq-card cq-bank-mcq cq-independent-mcq" data-independent-qid="'+escapeHTML(id)+'" data-question-index="'+index+'"><div class="cq-mcq-top"><span class="cq-question-number">'+formatBengaliNumber(index+1)+'.</span><span class="cq-appearance-count">📌 ১টি পরীক্ষায়</span><button class="cq-mcq-bookmark'+(isSaved?' active':'')+'" type="button" data-independent-bookmark="'+index+'" aria-pressed="'+(isSaved?'true':'false')+'">'+(isSaved?'★ দাগান করা':'☆ দাগান')+'</button></div><h3 class="cq-question-title">'+formatMathHTML(question)+'</h3><div class="cq-question-content"><div class="answer-list">'+["ক","খ","গ","ঘ"].filter(key=>opts[key]!==undefined).map(key=>'<button class="answer-option" type="button" data-independent-option="'+key+'"><span class="option-key">'+key+'</span>'+formatMathHTML(String(opts[key]))+'</button>').join("")+'</div>'+feedback+'<section class="cq-exam-history"><h4>📋 যে পরীক্ষায় এসেছে:</h4><div class="cq-exam-history-item">'+escapeHTML(exam)+'</div></section></div></article>';
 });
 html+='</div>';
 reader.innerHTML=html;
 indexView.classList.add("view-hidden");reader.classList.remove("view-hidden");setNav("home");window.scrollTo(0,0);
 $("#backBanglaReviewIndex")?.addEventListener("click",()=>{reader.classList.add("view-hidden");indexView.classList.remove("view-hidden");window.scrollTo(0,0)});
 const toggle=$("#banglaReviewHideToggle");
 const updateVisibility=()=>reader.querySelectorAll("[data-independent-feedback]").forEach(el=>{el.hidden=!!toggle?.checked;el.classList.toggle("show",!toggle?.checked)});
 toggle?.addEventListener("change",()=>{banglaReviewHideAnswers=toggle.checked;updateVisibility()});
 reader.querySelectorAll("[data-independent-bookmark]").forEach(button=>button.addEventListener("click",()=>{
  const q=items[Number(button.dataset.independentBookmark)];if(!q)return;
  const id=bookmarkId(q),saved=button.getAttribute("aria-pressed")==="true";
  if(saved)bookmarkSet.delete(id);else bookmarkSet.add(id);
  try{localStorage.setItem(bookmarkStoreKey,JSON.stringify([...bookmarkSet]))}catch(_){}
  button.setAttribute("aria-pressed",saved?"false":"true");
  button.classList.toggle("active",!saved);
  button.textContent=saved?"☆ দাগান":"★ দাগান করা";
 }));
 reader.querySelectorAll("[data-independent-option]").forEach(button=>button.addEventListener("click",()=>{
  const card=button.closest(".cq-independent-mcq");
  if(!card||card.dataset.answerChecked==="true")return;
  const q=items[Number(card.dataset.questionIndex)];
  const feedback=card.querySelector("[data-independent-feedback]");
  if(!q||!feedback)return;
  const selected=String(button.dataset.independentOption||"").trim();
  const rawAnswer=String(q.answer_raw||"").trim();
  const validAnswer=["ক","খ","গ","ঘ"].includes(rawAnswer);
  card.querySelectorAll("[data-independent-option]").forEach(option=>option.classList.remove("selected","correct","wrong"));
  button.classList.add("selected");
  feedback.hidden=false;
  feedback.classList.add("show");
  if(validAnswer){
   const isCorrect=selected===rawAnswer;
   const correctButton=card.querySelector('[data-independent-option="'+rawAnswer+'"]');
   if(correctButton)correctButton.classList.add("correct");
   if(!isCorrect)button.classList.add("wrong");
   feedback.classList.toggle("good",isCorrect);
   feedback.classList.toggle("bad",!isCorrect);
   const correctText=String((q.options_detected||{})[rawAnswer]||"");
   const explanation=String(q.explanation_raw||"");
   feedback.innerHTML=(isCorrect?"<b>সঠিক উত্তর!</b>":"<b>ভুল উত্তর। সঠিক উত্তর: "+rawAnswer+" — "+escapeHTML(correctText)+"</b>")+(explanation?'<div class="explanation"><b>ব্যাখ্যা:</b> '+formatMathHTML(explanation)+'</div>':'');
   card.dataset.answerChecked="true";
   card.querySelectorAll("[data-independent-option]").forEach(option=>option.disabled=true);
  }else{
   feedback.classList.remove("good","bad");
   feedback.innerHTML='<b>এই প্রশ্নের উত্তর-তথ্য পর্যালোচনাধীন।</b> অপশনটিকে সঠিক বা ভুল হিসেবে চিহ্নিত করা হয়নি.'+(q.explanation_raw?'<div class="explanation"><b>ব্যাখ্যা:</b> '+formatMathHTML(String(q.explanation_raw))+'</div>':'');
  }
 }));
}
function chapterFrame(chapter,description,content,backFn=renderSubjects){bank.innerHTML='<div class="crumbs"><button id="crumbBank">প্রশ্ন ব্যাংক</button> / <button id="crumbSubject">'+escapeHTML(activeSubject.name)+'</button> / '+escapeHTML(chapter)+'</div>'+head(escapeHTML(chapter),description,true,"chapter-view-head")+content;bank.querySelector(".chapter-view-head .back-btn")?.addEventListener("click",renderSubjects);$("#crumbBank").onclick=renderSubjects;$("#crumbSubject").onclick=()=>openSubject(activeSubject.id)}
async function openChapter(i,backFn=renderSubjects){
  const chapter=activeSubject.chapters[i],savedScrollY=window.scrollY;
  const restoreScroll=()=>requestAnimationFrame(()=>window.scrollTo(0,savedScrollY));
  chapterFrame(chapter,"প্রকাশিত প্রশ্ন লোড হচ্ছে…",'<div class="empty-bank" role="status">প্রশ্ন লোড হচ্ছে…</div>');
  try{
   const items=sortQuestionsByAppearance(await loadPublishedQuestions(activeSubject.id,chapter));
   if(!items.length){chapterFrame(chapter,"এই অধ্যায়ে এখনো কোনো প্রকাশিত প্রশ্ন নেই।",'<div class="empty-bank">📘<br><br>যাচাইকৃত প্রশ্ন প্রকাশিত হলে এখানে MCQ ও ব্যাখ্যা দেখা যাবে।</div>');restoreScroll();return}
   renderQuestion(chapter,items,0);
   restoreScroll();
  }catch(error){console.error("Question bank load failed:",error);chapterFrame(chapter,"প্রশ্ন লোড করা যায়নি।",'<div class="empty-bank">প্রশ্ন ব্যাংকের সঙ্গে সংযোগ করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।<br><br><button class="primary-btn" id="retryQuestions">আবার চেষ্টা করুন</button></div>' ,backFn);restoreScroll();$("#retryQuestions").onclick=()=>{publishedQuestionsCache=null;openChapter(i,backFn)}}
}
function renderQuestion(chapter,items,index){
 const q=items[index],optionLabels={A:"ক",B:"খ",C:"গ",D:"ঘ"},safeOptions=Object.entries(q.options).map(([k,v])=>'<button class="answer-option" data-answer="'+k+'"><span class="option-key">'+(optionLabels[k]||k)+'</span>'+formatMathHTML(v)+'</button>').join("");
 bank.innerHTML='<div class="crumbs"><button id="crumbBank">প্রশ্ন ব্যাংক</button> / <button id="crumbSubject">'+escapeHTML(activeSubject.name)+'</button> / '+escapeHTML(chapter)+'</div>'+head("MCQ অনুশীলন","প্রকাশিত প্রশ্ন · "+formatBengaliNumber(index+1)+" / "+formatBengaliNumber(items.length))+'<label class="cq-answer-privacy"><input type="checkbox" id="cqHideAnswers"><span>🙈 উত্তর লুকিয়ে পড়ুন</span><small>নিজে ভেবে উত্তর দিন, পরে মিলিয়ে নিন</small></label><article class="mcq-card"><div class="question-meta"><span class="meta-chip">'+escapeHTML(activeSubject.name)+'</span><span class="meta-chip">'+escapeHTML(chapter)+'</span><span class="meta-chip">'+escapeHTML(q.difficulty||"সাধারণ")+'</span></div>'+(q.question?'<h2 class="question-text">'+formatMathHTML(q.question)+'</h2>':'')+renderBcsImages(q.questionImages,"প্রশ্নের ছবি")+'<div class="answer-list">'+safeOptions+'</div><div id="feedback" class="answer-feedback"></div><div class="question-actions"><button class="secondary-btn" id="bookmarkQuestion" type="button">☆ দাগান</button><button class="secondary-btn" id="backChapter">← অধ্যায়</button><button class="primary-btn" id="nextQuestion" hidden>'+(index+1<items.length?"পরের প্রশ্ন →":"শেষ হয়েছে")+'</button></div></article>';
 bindBcsImageErrors();
 const bookmarkButton=$("#bookmarkQuestion");if(bookmarkButton)refreshBookmarkButton(q.id,bookmarkButton);bookmarkButton?.addEventListener("click",()=>toggleBookmark(q,bookmarkButton));$("#goBack").onclick=renderSubjects;$("#crumbBank").onclick=renderSubjects;$("#crumbSubject").onclick=()=>openSubject(activeSubject.id);$("#backChapter").onclick=()=>openSubject(activeSubject.id);$("#nextQuestion").onclick=()=>{if(index+1<items.length)renderQuestion(chapter,items,index+1);else openSubject(activeSubject.id)};
 let hideAnswers=false,answerResult=null,selectedAnswerButton=null,correctAnswerKey="";
 const privacyToggle=bank.querySelector("#cqHideAnswers"),feedback=$("#feedback");
 const showAnswer=()=>{
  const correct=answerResult?.correct||correctAnswerKey;
  if(!correct)return;
  const right=answerResult?.right;
  bank.querySelectorAll("[data-answer]").forEach(x=>x.classList.remove("correct","wrong"));
  if(selectedAnswerButton&&answerResult)selectedAnswerButton.classList.add(right?"correct":"wrong");
  bank.querySelector('[data-answer="'+correct+'"]')?.classList.add("correct");
  feedback.className="answer-feedback show"+(answerResult?(right?" good":" bad"):"");
  feedback.innerHTML=(answerResult?(right?"সঠিক উত্তর!":"আপনার নির্বাচিত উত্তর সঠিক নয়।"):"সঠিক উত্তর: "+escapeHTML(({A:"ক",B:"খ",C:"গ",D:"ঘ"})[correct]||correct)+" — "+escapeHTML(q.options[correct]||""))+'<div class="explanation"><b>ব্যাখ্যা:</b> '+formatMathHTML(q.explanation||"এই প্রশ্নের ব্যাখ্যা এখনো যোগ করা হয়নি।")+'</div>';
 };
 const hideAnswer=()=>{
  bank.querySelectorAll("[data-answer]").forEach(x=>x.classList.remove("correct","wrong"));
  feedback.className="answer-feedback"+(answerResult?" show":"");
  feedback.textContent=answerResult?"আপনার উত্তর নির্বাচন করা হয়েছে। উপরের “উত্তর লুকিয়ে পড়ুন” বন্ধ করলে সঠিক উত্তর ও ব্যাখ্যা দেখা যাবে।":"";
 };
 const loadAndShowAnswer=async()=>{
  if(hideAnswers||correctAnswerKey)return;
  try{correctAnswerKey=await loadQuestionAnswerKey(q.id);if(!hideAnswers)showAnswer()}
  catch(error){feedback.className="answer-feedback show bad";feedback.textContent=error.message}
 };
 privacyToggle?.addEventListener("change",()=>{
  hideAnswers=privacyToggle.checked;
  if(hideAnswers)hideAnswer();else if(correctAnswerKey||answerResult)showAnswer();else loadAndShowAnswer();
 });
 if(!hideAnswers)loadAndShowAnswer();
 bank.querySelectorAll("[data-answer]").forEach(b=>b.onclick=async()=>{
  const f=$("#feedback");
  if(!cqUser){f.className="answer-feedback show bad";f.textContent="উত্তর যাচাই ও ইতিহাস সংরক্ষণ করতে আগে লগইন করুন।";openAuth();return}
  selectedAnswerButton=b;
  bank.querySelectorAll("[data-answer]").forEach(x=>x.disabled=true);
  f.className="answer-feedback show";f.textContent="উত্তর যাচাই হচ্ছে…";
  try{
   const attemptId=newPracticeAttemptId(),attemptUid=cqUser.uid;let locallySaved=false;try{await savePendingPracticeAttempt(attemptUid,{attemptId,questionId:q.id,selectedOption:b.dataset.answer,subjectId:q.subjectId||"",chapter:q.chapter||"",createdAt:new Date().toISOString()});locallySaved=true}catch(storageError){console.warn("Local practice save unavailable:",storageError)}const idToken=await cqUser.getIdToken(),r=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/questions/check-answer",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+idToken},body:JSON.stringify({questionId:q.id,selectedOption:b.dataset.answer,attemptId})}),data=await r.json().catch(()=>({}));
   if(!r.ok||!data.success)throw Error(data.message||"উত্তর যাচাই করা যায়নি।");
   answerResult={right:!!data.isCorrect,correct:data.correctOption||""};
   correctAnswerKey=answerResult.correct;
   $("#nextQuestion").hidden=false;
   if(hideAnswers)hideAnswer();else showAnswer();
  }catch(error){
   console.error("Answer check failed:",error);
   f.className="answer-feedback show bad";f.textContent=error.message;
   bank.querySelectorAll("[data-answer]").forEach(x=>x.disabled=false);
  }
 });
}
$("#openBank").onclick=showBank;$("#openModelTests")?.addEventListener("click",showTests);document.querySelector('[data-nav="test"]').onclick=e=>{e.preventDefault();showTests()};document.querySelector(".model-card")?.addEventListener("click",e=>{e.preventDefault();showTests()});$("#openJobs")?.addEventListener("click",showJobs);document.querySelector(".jobs-card")?.addEventListener("click",e=>{e.preventDefault();showJobs()});document.querySelector(".previous-card")?.addEventListener("click",e=>{e.preventDefault();showPrevious()});$("#openPrevious")?.addEventListener("click",showPrevious);document.querySelector("#model-test")?.addEventListener("click",()=>notify("মডেল টেস্ট মডিউল প্রস্তুত করা হচ্ছে।"));document.querySelector("#jobs")?.querySelector(".job-placeholder")?.addEventListener("click",showJobs);$("#notificationBtn").onclick=showNotices;$("#profileBtn").onclick=handleAccount;document.querySelector('[data-nav="home"]').onclick=e=>{e.preventDefault();showHome()};document.querySelector('[data-nav="bank"]').onclick=e=>{e.preventDefault();showBank()};document.querySelector('[data-nav="jobs"]').onclick=e=>{e.preventDefault();showJobs()};document.querySelector('[data-nav="previous"]').onclick=e=>{e.preventDefault();showPrevious()};document.querySelector('[data-nav="history"]').onclick=e=>{e.preventDefault();showHistory()};document.querySelectorAll('.bottom-nav a:not([data-nav="home"]):not([data-nav="bank"]):not([data-nav="history"]):not([data-nav="jobs"]):not([data-nav="previous"]):not([data-nav="test"])').forEach(a=>a.onclick=e=>{e.preventDefault();notify("এই সুবিধাটি পরবর্তী ধাপে যুক্ত হবে।")});
$("#globalSearch").addEventListener("keydown",async e=>{if(e.key!=="Enter")return;const term=e.target.value.trim().toLocaleLowerCase().replace(/\s+/g," ");if(!term){notify("খোঁজার জন্য বিষয়, অধ্যায় বা প্রশ্ন লিখুন।");return}for(const subject of subjects){const chapterIndex=subject.chapters.findIndex(ch=>ch.toLocaleLowerCase().includes(term));if(chapterIndex>=0){showBank();openSubject(subject.id);openChapter(chapterIndex);return}}const found=subjects.find(s=>(s.name+" "+s.sub).toLocaleLowerCase().includes(term));if(found){showBank();openSubject(found.id);return}try{const questions=await loadPublishedQuestions(),q=questions.find(x=>(x.question+" "+Object.values(x.options).join(" ")+" "+x.explanation).toLocaleLowerCase().includes(term));if(q){showBank();activeSubject=subjects.find(s=>s.id===q.subjectId);if(activeSubject)renderQuestion(q.chapter,questions.filter(x=>x.subjectId===q.subjectId&&x.chapter===q.chapter),questions.filter(x=>x.subjectId===q.subjectId&&x.chapter===q.chapter).findIndex(x=>x.id===q.id));return}}catch(error){console.error("Question search failed:",error)}notify("মিল পাওয়া যায়নি। বিষয়, অধ্যায় বা প্রকাশিত প্রশ্নের শব্দ লিখুন।")});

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
let cqAuth=null,cqDb=null,cqUser=null,cqStorage=null;



async function refreshNotificationBadge(){
 const badge=$("#notificationBtn i");if(!badge)return;
 if(!cqUser||!cqDb){badge.hidden=true;return}
 try{
  const [all,reads]=await Promise.all([cqDb.collection("notifications").where("status","==","published").limit(100).get(),cqDb.collection("users").doc(cqUser.uid).collection("notificationReads").limit(200).get()]);
  const readIds=new Set(reads.docs.map(d=>d.id)),unread=all.docs.filter(d=>!readIds.has(d.id)).length;
  badge.hidden=unread===0;badge.textContent=unread>9?"9+":String(unread);
 }catch(e){console.warn("Notification badge unavailable",e);badge.hidden=true}
}
async function loadStudentNotices(){
 const view=$("#noticesView");view.innerHTML=head("নোটিফিকেশন","আপনার জন্য প্রকাশিত আপডেট",false)+'<div class="empty-bank">নোটিফিকেশন লোড হচ্ছে…</div>';
 if(!cqDb){view.innerHTML=head("নোটিফিকেশন","",false)+'<div class="empty-bank">ডেটাবেস সংযোগ পাওয়া যায়নি।</div>';return}
 try{
  const snap=await cqDb.collection("notifications").where("status","==","published").limit(100).get();
  const reads=cqUser?await cqDb.collection("users").doc(cqUser.uid).collection("notificationReads").limit(200).get():{docs:[]};
  const readIds=new Set(reads.docs.map(d=>d.id));
  const items=snap.docs.map(d=>({id:d.id,...d.data(),read:readIds.has(d.id)})).sort((a,b)=>{const av=a.createdAt?.toDate?a.createdAt.toDate().getTime():0,bv=b.createdAt?.toDate?b.createdAt.toDate().getTime():0;return bv-av});
  const labels={new_question:"নতুন প্রশ্ন প্রকাশ",new_model_test:"নতুন মডেল টেস্ট",exam_result:"পরীক্ষার ফলাফল",new_job:"নতুন চাকরির বিজ্ঞপ্তি",application_deadline:"আবেদনের শেষ তারিখ",admin_announcement:"অ্যাডমিন ঘোষণা",important_update:"গুরুত্বপূর্ণ আপডেট"};
  view.innerHTML=head("নোটিফিকেশন",items.filter(x=>!x.read).length+"টি অপঠিত · "+items.length+"টি আপডেট",false)+'<div class="actions" style="margin:12px 0"><button class="primary-btn" id="markAllNotifications" '+(!items.some(x=>!x.read)?"disabled":"")+'>সব পড়া হয়েছে হিসেবে চিহ্নিত করুন</button></div>'+(items.length?'<div class="notice-list">'+items.map(x=>'<article class="notice-item" style="'+(x.read?"opacity:.72":"border-left:4px solid #6542d8")+'"><small>'+escapeHTML(labels[x.type]||"নোটিফিকেশন")+' · '+escapeHTML(formatAttemptDate(x.createdAt))+(x.read?" · পড়া হয়েছে":" · নতুন")+'</small><h3>'+escapeHTML(x.title)+'</h3><p>'+escapeHTML(x.body||"")+'</p>'+(x.link?'<a href="'+escapeHTML(x.link)+'" target="_blank" rel="noopener noreferrer">বিস্তারিত দেখুন ↗</a>':"")+(x.read?"":'<button class="text-link" data-read-notification="'+escapeHTML(x.id)+'">পড়া হয়েছে চিহ্নিত করুন</button>')+'</article>').join("")+'</div>':'<div class="empty-bank">এখনো কোনো নোটিফিকেশন পাঠানো হয়নি।</div>');
  const mark=async id=>{if(!cqUser){openAuth();return}await cqDb.collection("users").doc(cqUser.uid).collection("notificationReads").doc(id).set({readAt:firebase.firestore.FieldValue.serverTimestamp()})};
  view.querySelectorAll("[data-read-notification]").forEach(b=>b.onclick=async()=>{b.disabled=true;try{await mark(b.dataset.readNotification);await loadStudentNotices();await refreshNotificationBadge()}catch(e){notify("পড়া হয়েছে চিহ্নিত করা যায়নি।")}});
  $("#markAllNotifications")?.addEventListener("click",async()=>{if(!cqUser){openAuth();return}try{const unread=items.filter(x=>!x.read);for(let i=0;i<unread.length;i+=400){const batch=cqDb.batch();unread.slice(i,i+400).forEach(x=>batch.set(cqDb.collection("users").doc(cqUser.uid).collection("notificationReads").doc(x.id),{readAt:firebase.firestore.FieldValue.serverTimestamp()}));await batch.commit()}await loadStudentNotices();await refreshNotificationBadge()}catch(e){notify("সব নোটিফিকেশন আপডেট করা যায়নি।")}});
 }catch(e){console.error(e);view.innerHTML=head("নোটিফিকেশন","",false)+'<div class="empty-bank">নোটিফিকেশন আনতে সমস্যা হয়েছে।</div>'}
}

let activeModelTest=null,modelTestTimer=null,modelTestAnswers={},modelTestRemainingSeconds=null,modelTestDeadlineAt=null,modelTestPendingSubmission=false;
function formatRemaining(seconds){const m=Math.floor(seconds/60),s=seconds%60;return String(m).padStart(2,"0")+":"+String(s).padStart(2,"0")}
async function getStudentEntitlements(){if(!cqUser)return{premium:false,dailyMcqLimit:20,used:0,remaining:20,freeTestIds:[]};const r=await fetch("https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/payments",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await cqUser.getIdToken()},body:JSON.stringify({action:"entitlements"})});const d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw Error(d.message||"Subscription তথ্য পাওয়া যায়নি।");return d}
async function loadModelTests(){
 const view=$("#testsView");view.innerHTML=head("মডেল টেস্ট","সময় ধরে পরীক্ষা দিন এবং শেষে ফলাফল দেখুন",false)+'<div class="empty-bank">মডেল টেস্ট লোড হচ্ছে…</div>';
 if(!cqDb){view.innerHTML=head("মডেল টেস্ট","",false)+'<div class="empty-bank">ডেটাবেস সংযোগ পাওয়া যায়নি।</div>';return}
 try{
  const entitlement=await getStudentEntitlements();let all=[];
  try{const snap=await cqDb.collection("modelTests").where("status","==","published").limit(50).get();all=snap.docs.map(d=>({id:d.id,...d.data()}))}
  catch(firebaseError){if(!/429|resource.?exhausted|quota|unavailable|network/i.test(String(firebaseError?.code||firebaseError?.message||"")))throw firebaseError;const token=await cqUser.getIdToken(),fallback=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/content/public-list",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({collection:"modelTests"})}),data=await fallback.json().catch(()=>({}));if(!fallback.ok||!data.success)throw firebaseError;all=Array.isArray(data.items)?data.items:[]}
  const items=entitlement.premium?all:all.filter(x=>(entitlement.freeTestIds||[]).includes(x.id));
  view.innerHTML=head("মডেল টেস্ট",items.length+"টি আপনার জন্য উন্মুক্ত",false)+(items.length?'<div class="model-test-list">'+items.map(x=>'<article class="model-test-card"><h3>'+escapeHTML(x.title)+'</h3><p>'+escapeHTML(x.description||"")+'</p><div class="test-meta">'+Number(x.questionIds?.length||0)+'টি প্রশ্ন · '+Number(x.durationMinutes||0)+' মিনিট</div><button class="primary-btn" data-start-test="'+x.id+'">পরীক্ষা শুরু করুন</button></article>').join("")+'</div>' :'<div class="empty-bank">Free প্ল্যানে আপনার জন্য কোনো মডেল টেস্ট নির্ধারিত নেই। Premium নিলে সব মডেল টেস্ট খুলবে। <button class="primary-btn" id="openPremiumProfile">Premium দেখুন</button></div>');
  $("#openPremiumProfile")?.addEventListener("click",()=>showProfile());
  view.querySelectorAll("[data-start-test]").forEach((b,i)=>b.onclick=()=>startModelTest(items[i]));
 }catch(e){console.error(e);view.innerHTML=head("মডেল টেস্ট","লোড করা যায়নি",false)+'<div class="empty-bank">মডেল টেস্ট আনতে সমস্যা হয়েছে।</div>'}
}
async function startModelTest(test){
 if(!cqUser){notify("মডেল টেস্ট দিতে আগে লগইন করুন।");openAuth();return}
 const view=$("#testsView"),ids=Array.isArray(test.questionIds)?test.questionIds:[];
 if(!ids.length||ids.length>100){notify("এই পরীক্ষার প্রশ্ন তালিকা সঠিক নয়।");return}
 view.innerHTML=head(escapeHTML(test.title),"প্রশ্ন লোড হচ্ছে…",false)+'<div class="empty-bank">পরীক্ষা প্রস্তুত হচ্ছে…</div>';
 try{
  const idToken=await cqUser.getIdToken(),startResponse=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/tests/start",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+idToken},body:JSON.stringify({testId:test.id})}),startData=await startResponse.json().catch(()=>({}));if(!startResponse.ok||!startData.success)throw Error(startData.message||"পরীক্ষা শুরু করা যায়নি।");modelTestRemainingSeconds=Number(startData.remainingSeconds||0);
  const docs=await Promise.all(ids.map(id=>cqDb.collection("questions").doc(id).get()));
  const questions=docs.filter(d=>d.exists&&d.data().status==="published"&&d.data().answerKeySeparated===true).map(d=>{const x=d.data();return{id:d.id,question:x.questionText,options:x.options||{},explanation:x.explanation||""}});
  if(questions.length!==ids.length)throw Error("পরীক্ষার কিছু প্রশ্ন আর প্রকাশিত নেই।");
  activeModelTest={...test,questions};if(!startData.resumed)await deleteLocalModelTest(cqUser.uid,test.id).catch(()=>{});const saved=startData.resumed?await getLocalModelTest(cqUser.uid,test.id).catch(()=>null):null;modelTestAnswers=saved&&saved.answers&&typeof saved.answers==="object"?{...saved.answers}:{};modelTestDeadlineAt=Date.now()+Math.max(0,modelTestRemainingSeconds)*1000;modelTestPendingSubmission=!!saved?.pendingSubmission;renderActiveModelTest();if(modelTestPendingSubmission&&modelTestDeadlineAt>Date.now())submitActiveModelTest(false);
 }catch(e){console.error(e);view.innerHTML=head(escapeHTML(test.title),"",false)+'<div class="empty-bank">'+escapeHTML(e.message||"প্রশ্ন লোড করা যায়নি।")+'<br><br><button class="primary-btn" id="retryTests">ফিরে যান</button></div>';$("#retryTests").onclick=loadModelTests}
}
function renderActiveModelTest(){
 const t=activeModelTest,view=$("#testsView"),blocks=t.questions.map((q,i)=>'<article class="test-question"><h3>'+(i+1)+'. '+formatMathHTML(q.question)+'</h3><div class="test-options">'+["A","B","C","D"].map(k=>'<label><input type="radio" name="test-'+i+'" value="'+k+'" '+(modelTestAnswers[q.id]===k?"checked":"")+'><span><b>'+({A:"ক",B:"খ",C:"গ",D:"ঘ"})[k]+'.</b> '+formatMathHTML(q.options[k]||"")+'</span></label>').join("")+'</div></article>').join("");
 view.innerHTML=head(escapeHTML(t.title),"প্রতিটি প্রশ্নের একটি উত্তর নির্বাচন করুন",false)+'<div class="test-toolbar"><b>সময় বাকি: <span id="testTimer">'+formatRemaining(Number(t.durationMinutes)*60)+'</span></b><span>'+t.questions.length+'টি প্রশ্ন</span></div>'+blocks+'<button class="primary-btn" id="submitModelTest">পরীক্ষা জমা দিন</button><p id="testSubmitMsg" class="msg"></p>';
 typesetMath(view);
 view.querySelectorAll('.test-options input').forEach(input=>input.onchange=()=>{const i=Number(input.name.split("-")[1]);modelTestAnswers[t.questions[i].id]=input.value;saveLocalModelTest(cqUser.uid,t.id,{answers:{...modelTestAnswers},deadlineAt:modelTestDeadlineAt,pendingSubmission:false,updatedAt:Date.now()}).catch(error=>console.warn("Model test local save failed:",error))});
 if(modelTestTimer)clearInterval(modelTestTimer);
 let remaining=Math.max(0,Number(modelTestRemainingSeconds??((Number(t.durationMinutes)||30)*60)));modelTestRemainingSeconds=null;
 modelTestTimer=setInterval(()=>{remaining--;const timer=$("#testTimer");if(timer)timer.textContent=formatRemaining(Math.max(0,remaining));if(remaining<=0){clearInterval(modelTestTimer);modelTestTimer=null;submitActiveModelTest(true)}},1000);
 $("#submitModelTest").onclick=()=>submitActiveModelTest(false);
}
async function submitActiveModelTest(auto=false){
 if(!activeModelTest)return;if(modelTestTimer){clearInterval(modelTestTimer);modelTestTimer=null}
 modelTestPendingSubmission=true;try{await saveLocalModelTest(cqUser.uid,activeModelTest.id,{answers:{...modelTestAnswers},deadlineAt:modelTestDeadlineAt,pendingSubmission:true,updatedAt:Date.now()})}catch(error){console.warn("Model test pending submission could not be persisted:",error)}
 const button=$("#submitModelTest"),status=$("#testSubmitMsg");if(button)button.disabled=true;if(status)status.textContent=auto?"সময় শেষ—ফল জমা হচ্ছে…":"ফল যাচাই ও জমা হচ্ছে…";
 try{
  const idToken=await cqUser.getIdToken(),r=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/tests/submit",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+idToken},body:JSON.stringify({testId:activeModelTest.id,answers:modelTestAnswers})}),d=await r.json().catch(()=>({}));
  if(!r.ok||!d.success)throw Error(d.message||"ফলাফল জমা দেওয়া যায়নি।");
  await deleteLocalModelTest(cqUser.uid,activeModelTest.id).catch(()=>{});modelTestPendingSubmission=false;const detail=d.details||{},review=d.premium?'<h2>উত্তর পর্যালোচনা</h2>'+activeModelTest.questions.map((q,i)=>{const x=detail[q.id]||{};return '<article class="test-question"><h3>'+(i+1)+'. '+formatMathHTML(q.question)+'</h3><p class="'+(x.isCorrect?"test-correct":"test-wrong")+'">আপনার উত্তর: '+escapeHTML(({A:"ক",B:"খ",C:"গ",D:"ঘ"})[x.selectedOption]||x.selectedOption||"দেওয়া হয়নি")+' · সঠিক উত্তর: '+escapeHTML(({A:"ক",B:"খ",C:"গ","D":"ঘ"})[x.correctOption]||x.correctOption||"—")+'</p><p>'+formatMathHTML(q.explanation||"")+'</p></article>'}).join(""):'<section class="premium-result-lock"><h2>বিস্তারিত উত্তর পর্যালোচনা Premium সুবিধা</h2><p>আপনার স্কোর সংরক্ষিত হয়েছে। সঠিক উত্তর, নিজের উত্তরের তুলনা ও ব্যাখ্যা দেখতে Premium চালু করুন।</p><button class="primary-btn" id="openPremiumResult">Premium দেখুন</button></section>';
  $("#testsView").innerHTML=head("পরীক্ষার ফলাফল",escapeHTML(activeModelTest.title),false)+'<div class="test-result"><strong>'+Number(d.correctAnswers||0)+' / '+Number(d.totalQuestions||0)+'</strong><span>সঠিক উত্তর</span><b>'+Number(d.scorePercent||0)+'%</b><small>উত্তর দেওয়া হয়েছে '+Number(d.answeredQuestions||0)+'টি</small></div>'+review+'<button class="primary-btn" id="backModelTests">অন্যান্য পরীক্ষা দেখুন</button>';
  typesetMath($("#testsView"));
  $("#openPremiumResult")?.addEventListener("click",()=>showProfile());
  $("#backModelTests").onclick=()=>{activeModelTest=null;loadModelTests()};
 }catch(e){console.error(e);if(status)status.textContent="উত্তরগুলো ডিভাইসে সংরক্ষিত আছে। নির্ধারিত সময় শেষ হওয়ার আগে সংযোগ ফিরলে জমা দেওয়ার চেষ্টা হবে; সময় শেষ হলে ফলাফল যাচাইহীন থাকবে।";if(button)button.disabled=false}
}

async function loadStudentJobs(){
 const view=$("#jobsView");view.innerHTML=head("চাকরির সার্কুলার","সর্বশেষ প্রকাশিত নিয়োগ বিজ্ঞপ্তি",false)+'<div class="empty-bank">বিজ্ঞপ্তি লোড হচ্ছে…</div>';
 try{
  let items=[];
  try{
   if(!cqDb)throw Error("Firebase unavailable");
   const snap=await cqDb.collection("jobCirculars").where("status","==","published").limit(100).get();
   items=snap.docs.map(d=>({id:d.id,...d.data()}));
  }catch(firebaseError){
   console.warn("Job circular Firebase read failed; trying D1 fallback",firebaseError);
   const response=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/content/public-list",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({collection:"jobCirculars"})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok||!data.success)throw Error(data.message||"Cloudflare fallback unavailable");
   items=Array.isArray(data.items)?data.items:[];
  }
  items.sort((a,b)=>String(a.deadline||"9999").localeCompare(String(b.deadline||"9999")));
  view.innerHTML=head("চাকরির সার্কুলার",items.length+"টি প্রকাশিত বিজ্ঞপ্তি",false)+(items.length?'<div class="job-list">'+items.map(x=>'<article class="job-item"><span class="job-org">'+escapeHTML(x.organization||"প্রতিষ্ঠান")+'</span><h3>'+escapeHTML(x.title)+'</h3><p>কর্মস্থল: '+escapeHTML(x.location||"উল্লেখ নেই")+'</p><p>আবেদনের শেষ তারিখ: <b>'+escapeHTML(x.deadline||"উল্লেখ নেই")+'</b></p><p class="job-description">'+escapeHTML(x.description||"বিস্তারিত তথ্য নেই")+'</p>'+(x.applyUrl?'<a class="job-apply" href="'+escapeHTML(x.applyUrl)+'" target="_blank" rel="noopener noreferrer">আবেদন করুন ↗</a>':"")+'</article>').join("")+'</div>':'<div class="empty-bank">এখনো কোনো বিজ্ঞপ্তি প্রকাশ করা হয়নি।</div>');
 }catch(e){console.error(e);view.innerHTML=head("চাকরির সার্কুলার","লোড করা যায়নি",false)+'<div class="empty-bank">বিজ্ঞপ্তি আনতে সমস্যা হয়েছে। আবার চেষ্টা করুন।</div>'}
}
async function loadPreviousQuestions(){
 const view=$("#previousView");
 view.innerHTML=head("বিগত পরীক্ষার প্রশ্ন","বছর অনুযায়ী পরীক্ষার প্রশ্ন খুঁজুন",false)+'<div class="empty-bank">প্রশ্ন লোড হচ্ছে…</div>';
 try{
  const all=await loadPublishedQuestions("","","","",true),examMap=new Map();
  const categoryOf=(q,e)=>{
   const raw=String(e.categoryId||q.examCategory||"").toLowerCase();
   const name=String(e.name||"").toLowerCase();
   if(raw==="bcs"||raw==="bcs_preliminary"||raw==="bcs_written"||/bcs|বিসিএস/.test(name))return "bcs";
   if(raw==="primary"||raw==="ntrca"||raw==="bank"||raw==="ministry"||/প্রাইমারি|প্রাথমিক|নিবন্ধন|ntrca|ব্যাংক|রেলওয়ে|পুলিশ|অধিদপ্তর|মন্ত্রণালয়/.test(name))return "recruitment";
   return "other";
  };
  all.forEach(q=>{
   questionExamAppearances(q).forEach(e=>{
    if(!e||!e.name)return;
    const category=e.categoryId||q.examCategory||"other";
    const key=[category,e.name,e.year||"",e.stage||"",e.set||""].join("|").toLowerCase();
    if(!examMap.has(key))examMap.set(key,{key,exam:e,categoryId:category,filterCategory:categoryOf(q,e),questions:[]});
    const group=examMap.get(key);
    if(!group.questions.some(x=>x.id===q.id))group.questions.push(q);
   });
  });
  const exams=[...examMap.values()].map(g=>{
   const subjectsMap=new Map();
   g.questions.forEach(q=>{const sid=q.subjectId||q.subjectName||"other";if(!subjectsMap.has(sid))subjectsMap.set(sid,{id:sid,name:subjectLabels[sid]||q.subjectName||sid,questions:[]});subjectsMap.get(sid).questions.push(q)});
   g.subjects=[...subjectsMap.values()].sort((a,b)=>a.name.localeCompare(b.name,"bn"));
   g.questionCount=new Set(g.questions.map(q=>q.id)).size;
   return g;
  }).sort((a,b)=>Number(b.exam.year||0)-Number(a.exam.year||0)||String(a.exam.name).localeCompare(String(b.exam.name),"bn",{numeric:true}));
  const total=new Set(exams.flatMap(g=>g.questions.map(q=>q.id))).size;
  const years=[...new Set(exams.map(g=>String(g.exam.year||"অন্যান্য")))];
  view.innerHTML=head("বিগত পরীক্ষার প্রশ্ন",formatOnlyOne(total)+"টি প্রশ্ন · "+formatOnlyOne(exams.length)+"টি পরীক্ষা",false)+
   '<div class="previous-explorer"><label class="previous-search"><span>⌕</span><input id="previousSearch" type="search" placeholder="পরীক্ষার নাম বা সাল লিখে খুঁজুন…" autocomplete="off"></label>'+
   '<div class="previous-filters" role="group" aria-label="পরীক্ষার ধরন"><button type="button" class="active" data-prev-filter="all">সব পরীক্ষা</button><button type="button" data-prev-filter="bcs">বিসিএস</button><button type="button" data-prev-filter="recruitment">নিয়োগ পরীক্ষা</button><button type="button" data-prev-filter="other">অন্যান্য</button></div>'+
   '<div id="previousExamList"></div></div>';
  const listHost=$("#previousExamList"),search=$("#previousSearch");let activeFilter="all";
  const render=()=>{
   const term=String(search.value||"").trim().toLowerCase();
   const filtered=exams.filter(g=>(activeFilter==="all"||g.filterCategory===activeFilter)&&[g.exam.name,g.exam.year,g.exam.stage,g.exam.set].join(" ").toLowerCase().includes(term));
   if(!filtered.length){listHost.innerHTML='<div class="empty-bank">কোনো পরীক্ষা পাওয়া যায়নি।</div>';return}
   const byYear=new Map();filtered.forEach(g=>{const year=String(g.exam.year||"অন্যান্য");if(!byYear.has(year))byYear.set(year,[]);byYear.get(year).push(g)});
   listHost.innerHTML=[...byYear.entries()].map(([year,items])=>'<section class="previous-year-group"><div class="previous-year-heading"><b>'+escapeHTML(formatBengaliNumber(year))+'</b><small>'+formatOnlyOne(items.length)+'টি পরীক্ষা</small></div>'+items.map(g=>'<article class="previous-exam-item"><button type="button" class="previous-exam-toggle" data-prev-exam="'+escapeHTML(g.key)+'" aria-expanded="false"><span class="previous-exam-main"><b>'+escapeHTML(g.exam.name)+'</b><small>'+escapeHTML([g.exam.stage,g.exam.set].filter(Boolean).join(" · ")||"বিগত নিয়োগ পরীক্ষা")+' · '+g.subjects.length+'টি বিষয়</small></span><span class="previous-exam-count">'+formatOnlyOne(g.questionCount)+'টি প্রশ্ন</span><span class="previous-exam-chevron">⌄</span></button><div class="previous-subject-list" data-prev-subjects="'+escapeHTML(g.key)+'" hidden>'+g.subjects.map(s=>'<button type="button" class="previous-subject-item" data-prev-subject="'+escapeHTML(g.key)+'" data-subject-id="'+escapeHTML(s.id)+'"><span>'+escapeHTML(s.name)+'</span><small>'+formatOnlyOne(s.questions.length)+'টি প্রশ্ন</small><span>›</span></button>').join("")+'</div></article>').join("")+'</section>').join("");
   listHost.querySelectorAll("[data-prev-exam]").forEach(button=>button.addEventListener("click",()=>{const panel=listHost.querySelector('[data-prev-subjects="'+CSS.escape(button.dataset.prevExam)+'"]');const open=button.getAttribute("aria-expanded")==="true";button.setAttribute("aria-expanded",String(!open));panel.hidden=open}));
   listHost.querySelectorAll("[data-prev-subject]").forEach(button=>button.addEventListener("click",()=>{const g=exams.find(x=>x.key===button.dataset.prevSubject),s=g?.subjects.find(x=>x.id===button.dataset.subjectId);if(!s||!s.questions.length){notify("এই বিষয়ের প্রশ্ন পাওয়া যায়নি।");return}const sub=subjects.find(x=>x.id===s.id)||{id:s.id,name:s.name,sub:"বিগত পরীক্ষার প্রশ্ন",icon:"📘",chapters:[]};activeSubject=sub;home.classList.add("view-hidden");bank.classList.remove("view-hidden");hideOtherViews();setNav("bank");window.scrollTo(0,0);renderBankQuestionList(s.questions,s.name,showPrevious)}));
  };
  search.addEventListener("input",render);
  view.querySelectorAll("[data-prev-filter]").forEach(button=>button.addEventListener("click",()=>{activeFilter=button.dataset.prevFilter;view.querySelectorAll("[data-prev-filter]").forEach(x=>x.classList.toggle("active",x===button));render()}));
  render();
 }catch(e){console.error("Previous questions load failed:",e);view.innerHTML=head("বিগত পরীক্ষার প্রশ্ন","",false)+'<div class="empty-bank">প্রশ্ন লোড করা যায়নি।</div>'}
}

function formatAttemptDate(value){try{const d=value?.toDate?value.toDate():new Date(value);return Number.isNaN(d.getTime())?"তারিখ পাওয়া যায়নি":new Intl.DateTimeFormat("bn-BD",{day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit"}).format(d)}catch(_){return "তারিখ পাওয়া যায়নি"}}
function renderAttemptRows(rows){if(!rows.length)return '<div class="empty-bank">📘<br><br>এখনো কোনো প্রশ্নের উত্তর দেননি। প্রশ্ন ব্যাংক থেকে অনুশীলন শুরু করুন।<br><br><button class="primary-btn" id="historyStart">প্রশ্ন ব্যাংকে যান</button></div>';return '<div class="attempt-list">'+rows.map(x=>{const s=subjects.find(v=>v.id===x.subjectId),pending=x.historyStore==="local-pending";return '<article class="attempt-row"><div class="attempt-main"><b>'+escapeHTML(x.chapter||"অধ্যায় উল্লেখ নেই")+'</b><small>'+escapeHTML(s?.name||x.subjectId||"বিষয়")+' · '+escapeHTML(formatAttemptDate(x.attemptedAt))+'</small><small class="attempt-source">'+(pending?"ডিভাইসে সংরক্ষিত · সার্ভার Sync অপেক্ষমাণ":x.historyStore==="cloudflare"?"উৎস: Cloudflare D1":x.historyStore==="firebase"?"উৎস: Firebase":"উৎস: অজানা")+'</small><p>আপনার উত্তর: '+escapeHTML(({A:"ক",B:"খ",C:"গ",D:"ঘ"})[x.selectedOption]||x.selectedOption||"—")+(pending?" · ফল যাচাই হয়নি":" · সঠিক উত্তর: "+escapeHTML(({A:"ক",B:"খ",C:"গ",D:"ঘ"})[x.correctOption]||x.correctOption||"—"))+'</p></div><span class="attempt-status '+(pending?"":x.isCorrect?"is-correct":"is-wrong")+'">'+(pending?"অপেক্ষমাণ":x.isCorrect?"সঠিক":"ভুল")+'</span></article>'}).join("")+'</div>'}

function renderTestAttemptRows(rows){if(!rows.length)return "";return '<h2 class="history-subheading">মডেল টেস্টের ফলাফল</h2><div class="attempt-list">'+rows.map(x=>'<article class="attempt-row"><div class="attempt-main"><b>'+escapeHTML(x.title||"মডেল টেস্ট")+'</b><small>'+escapeHTML(formatAttemptDate(x.submittedAt))+'</small><small class="attempt-source">'+(x.historyStore==="cloudflare-d1"?"উৎস: Cloudflare D1":"উৎস: Firebase")+'</small><p>'+Number(x.correctAnswers||0)+' / '+Number(x.totalQuestions||0)+'টি সঠিক উত্তর</p></div><span class="attempt-status is-correct">'+Number(x.scorePercent||0)+'%</span></article>').join("")+'</div>'}


let studentProgressRecoveryRunning=false,studentProgressRecoveryRetryCount=0,studentProgressRecoveryCursor=null,studentProgressRecoveryCursorUid="";
async function syncStudentProgressRecovery(){if(studentProgressRecoveryRunning||!cqUser||!navigator.onLine)return;studentProgressRecoveryRunning=true;let retry=false;try{const token=await cqUser.getIdToken(),uid=String(cqUser.uid||"");if(studentProgressRecoveryCursorUid!==uid){studentProgressRecoveryCursor=null;studentProgressRecoveryCursorUid=uid}let cursor=studentProgressRecoveryCursor,rounds=0;do{const body={limit:100,...(cursor?{afterCreatedAt:cursor.createdAt,afterId:cursor.id}:{})},r=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/progress/recover",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(body)}),d=await r.json().catch(()=>({}));if(!r.ok||!d.success){const error=Error(d.message||"Student progress recovery sync failed");error.status=r.status;throw error}cursor=d.hasMore?d.next:null;studentProgressRecoveryCursor=cursor;rounds++;}while(cursor&&rounds<100);if(cursor)throw Error("Student progress recovery has more pages; continuing automatically.");studentProgressRecoveryCursor=null;const reportResponse=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/progress/recovery-report",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:"{}"}),report=await reportResponse.json().catch(()=>({}));if(reportResponse.ok&&report.success&&Number(report.totalConflicts||0)>0)console.warn("Student progress recovery conflicts",report);studentProgressRecoveryRetryCount=0}catch(error){const status=Number(error?.status||0);retry=!status||status===408||status===429||status>=500;console.warn("Student progress recovery sync paused:",error)}finally{studentProgressRecoveryRunning=false;if(retry&&cqUser&&navigator.onLine){studentProgressRecoveryRetryCount=Math.min(studentProgressRecoveryRetryCount+1,6);const delay=Math.min(30000*Math.pow(2,studentProgressRecoveryRetryCount-1),900000);setTimeout(()=>syncStudentProgressRecovery(),delay)}}}

window.addEventListener("online",()=>{if(cqUser)syncStudentProgressRecovery()});

async function loadCloudflareStudentProgress(){if(!cqUser)throw Error("লগইন প্রয়োজন।");const r=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/progress",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+await cqUser.getIdToken()},body:"{}"}),d=await r.json().catch(()=>({}));if(!r.ok||!d.success||!d.progress)throw Error(d.message||"Cloudflare অগ্রগতি লোড করা যায়নি।");return d.progress}
async function loadCloudflarePracticeHistory(limit=100){if(!cqUser)throw Error("লগইন প্রয়োজন।");const token=await cqUser.getIdToken(),r=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/practice/history",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({limit})}),data=await r.json().catch(()=>({}));if(!r.ok||!data.success)throw Error(data.message||"Cloudflare ইতিহাস লোড করা যায়নি।");const rows=Array.isArray(data.rows)?data.rows:[];rows.modelTestRows=Array.isArray(data.modelTestRows)?data.modelTestRows:[];return rows}
function mergePracticeRows(firebaseRows,cloudflareRows){const seen=new Set(),all=[];for(const x of [...firebaseRows,...cloudflareRows]){const key=String(x.id||"")+"|"+String(x.questionId||"")+"|"+String(x.attemptedAt||"");if(seen.has(key))continue;seen.add(key);all.push(x)}return all.sort((a,b)=>{const at=a.attemptedAt?.toDate?a.attemptedAt.toDate().getTime():new Date(a.attemptedAt||0).getTime(),bt=b.attemptedAt?.toDate?b.attemptedAt.toDate().getTime():new Date(b.attemptedAt||0).getTime();return bt-at})}

async function loadPracticeHistory(){const view=$("#historyView");view.innerHTML=head("অনুশীলনের ইতিহাস","আপনার সাম্প্রতিক উত্তর ও ফলাফল",false)+'<div class="empty-bank">অনুশীলনের ইতিহাস লোড হচ্ছে…</div>';if(!cqUser||!cqDb){view.innerHTML=head("অনুশীলনের ইতিহাস","আপনার অনুশীলনের ফলাফল এক জায়গায়",false)+'<div class="empty-bank">ইতিহাস দেখতে আগে লগইন করুন।<br><br><button class="primary-btn" id="historyLogin">লগইন করুন</button></div>';$("#historyLogin").onclick=openAuth;return}try{const userRef=cqDb.collection("users").doc(cqUser.uid);let firebaseRows=[],testRows=[],firebaseError=null;const reads=await Promise.allSettled([userRef.collection("practiceAttempts").limit(100).get(),userRef.collection("modelTestAttemptSummaries").limit(50).get(),loadCloudflarePracticeHistory(150)]);if(reads[0].status==="fulfilled")firebaseRows=reads[0].value.docs.map(d=>({id:d.id,...d.data(),historyStore:"firebase"}));else firebaseError=reads[0].reason;if(reads[1].status==="fulfilled")testRows=reads[1].value.docs.map(d=>({id:d.id,...d.data()}));const cloudRows=reads[2].status==="fulfilled"?reads[2].value:[],cloudTestRows=reads[2].status==="fulfilled"?(reads[2].value.modelTestRows||[]):[],pendingRows=(await getPendingPracticeAttempts(cqUser.uid).catch(()=>[])).map(x=>({...x,id:x.attemptId,attemptedAt:x.createdAt,historyStore:"local-pending"}));if(firebaseError&&!cloudRows.length&&!pendingRows.length)throw firebaseError;const rows=mergePracticeRows(mergePracticeRows(firebaseRows,cloudRows),pendingRows),testSorted=[...testRows,...cloudTestRows.filter(x=>!testRows.some(y=>String(y.id||y.testId)===String(x.id||x.testId)))].sort((a,b)=>{const at=a.submittedAt?.toDate?a.submittedAt.toDate().getTime():new Date(a.submittedAt||0).getTime(),bt=b.submittedAt?.toDate?b.submittedAt.toDate().getTime():new Date(b.submittedAt||0).getTime();return bt-at});view.innerHTML=head("অনুশীলনের ইতিহাস","সাম্প্রতিক প্রশ্ন ও মডেল টেস্টের ফলাফল",false)+(reads[0].status==="rejected"&&cloudRows.length?'<p class="empty-bank">Firebase সাময়িকভাবে পাওয়া যাচ্ছে না; Cloudflare-এ সংরক্ষিত ইতিহাস দেখানো হচ্ছে।</p>':"")+renderAttemptRows(rows)+renderTestAttemptRows(testSorted);$("#historyStart")?.addEventListener("click",showBank)}catch(error){console.error("Practice history load failed:",error);view.innerHTML=head("অনুশীলনের ইতিহাস","ইতিহাস লোড করা যায়নি",false)+'<div class="empty-bank">ইতিহাস দেখার সময় সমস্যা হয়েছে। আবার চেষ্টা করুন।<br><br><button class="primary-btn" id="historyRetry">আবার চেষ্টা করুন</button></div>';$("#historyRetry").onclick=loadPracticeHistory}}
async function refreshPracticeSummary(){const total=$("#statAttempts"),correct=$("#statCorrect"),rate=$("#statAccuracy");if(!total||!correct||!rate)return;if(!cqUser||!cqDb){total.textContent="০";correct.textContent="০";rate.textContent="০%";return}try{const results=await Promise.allSettled([cqDb.collection("users").doc(cqUser.uid).collection("practiceAttempts").limit(500).get(),loadCloudflarePracticeHistory(200)]),firebaseFailed=results[0].status==="rejected",fb=results[0].status==="fulfilled"?results[0].value.docs.map(d=>({id:d.id,...d.data()})):[],cf=results[1].status==="fulfilled"?results[1].value:[];if(firebaseFailed&&!cf.length){const progress=await loadCloudflareStudentProgress();total.textContent=Number(progress.totalAttempts||0).toLocaleString("bn-BD");correct.textContent=Number(progress.correctAnswers||0).toLocaleString("bn-BD");rate.textContent=Number(progress.accuracy||0).toLocaleString("bn-BD")+"%";return}const rows=mergePracticeRows(fb,cf),n=rows.length,c=rows.filter(x=>x.isCorrect===true).length;total.textContent=n.toLocaleString("bn-BD");correct.textContent=c.toLocaleString("bn-BD");rate.textContent=(n?Math.round(c/n*100):0).toLocaleString("bn-BD")+"%"}catch(error){console.error("Practice summary load failed:",error);try{const progress=await loadCloudflareStudentProgress();total.textContent=Number(progress.totalAttempts||0).toLocaleString("bn-BD");correct.textContent=Number(progress.correctAnswers||0).toLocaleString("bn-BD");rate.textContent=Number(progress.accuracy||0).toLocaleString("bn-BD")+"%"}catch(fallbackError){console.warn("Student progress fallback unavailable:",fallbackError)}}}
try{
 if(window.firebase&&firebase.apps.length===0)firebase.initializeApp(CHAKRIQ_FIREBASE_CONFIG);
 if(window.firebase){cqAuth=firebase.auth();cqDb=firebase.firestore();cqStorage=firebase.storage();cqAuth.onAuthStateChanged(user=>{cqUser=user||null;resolveCqAuthReady();const profile=$("#profileBtn");if(profile)profile.textContent=user?(user.email||"").slice(0,2).toUpperCase():"শি";refreshPracticeSummary();syncPendingPracticeAttempts();syncPendingBookmarks();syncStudentProgressRecovery();refreshNotificationBadge();if(!$("#historyView").classList.contains("view-hidden"))loadPracticeHistory();});}
else resolveCqAuthReady();
}catch(error){resolveCqAuthReady();console.error("ChakriQ Firebase initialization failed:",error);notify("Firebase সংযোগ স্থাপন করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।")}

renderHomeSubjects();
renderChapterSubjects();
renderHomeChapters();
$("#backToSubjects")?.addEventListener("click",()=>{showHome();$("#homeSubjects")?.scrollIntoView({block:"center",behavior:"smooth"})});
$("#backToSubjectsEnglish")?.addEventListener("click",()=>{showHome();$("#chapterSubjects")?.scrollIntoView({block:"center",behavior:"smooth"})});
$("#openLiveExam")?.addEventListener("click",showTests);
$("#openFullSyllabus")?.addEventListener("click",showBank);
$("#openMorePreparation")?.addEventListener("click",showBank);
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
 if(!cqUser){openAuth();return}
 showProfile();
}
function showProfile(){home.classList.add("view-hidden");bank.classList.add("view-hidden");hideOtherViews();const v=$("#profileView");v.classList.remove("view-hidden");setNav("");loadStudentProfile();window.scrollTo(0,0)}
function profileRef(){return cqDb.collection("users").doc(cqUser.uid).collection("profile").doc("main")}
async function getLocalBookmark(uid,id){const db=await openChakriQPublicCache();return await new Promise((resolve,reject)=>{const r=db.transaction("bookmarks","readonly").objectStore("bookmarks").get(uid+"|"+id);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error)})}
async function saveLocalBookmark(uid,item){const db=await openChakriQPublicCache();await new Promise((resolve,reject)=>{const tx=db.transaction("bookmarks","readwrite");tx.objectStore("bookmarks").put({...item,uid},uid+"|"+item.id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
async function listLocalBookmarks(uid){const db=await openChakriQPublicCache();return await new Promise((resolve,reject)=>{const r=db.transaction("bookmarks","readonly").objectStore("bookmarks").getAll();r.onsuccess=()=>resolve((r.result||[]).filter(x=>x.uid===uid));r.onerror=()=>reject(r.error)})}
let bookmarkSyncRunning=false;
function isBookmarkFallbackError(error){const code=String(error?.code||"").toLowerCase(),message=String(error?.message||error||"").toLowerCase();return ["resource-exhausted","unavailable","deadline-exceeded","network-request-failed","webchannelconnection"].includes(code)||/resource.?exhausted|quota|temporarily unavailable|network|failed to fetch|offline|timeout|deadline exceeded|429|503/.test(message)}
async function bookmarkApi(action,payload={}){if(!cqUser)throw Error("লগইন প্রয়োজন।");const r=await fetch(CHAKRIQ_AUTH_API_BASE_URL+"/bookmarks",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+await cqUser.getIdToken()},body:JSON.stringify({action,...payload})}),d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw Error(d.message||"দাগান সিঙ্ক করা যায়নি।");return d}
async function syncPendingBookmarks(){if(bookmarkSyncRunning||!cqUser||!cqDb||!navigator.onLine)return;bookmarkSyncRunning=true;try{const uid=cqUser.uid,items=(await listLocalBookmarks(uid)).filter(x=>x.pending);for(const item of items){const ref=bookmarkRef(item.id);try{if(item.saved)await ref.set({questionId:item.id,questionText:item.questionText||"",subjectId:item.subjectId||"",chapter:item.chapter||"",createdAt:firebase.firestore.FieldValue.serverTimestamp()});else await ref.delete();await bookmarkApi("clear",{questionId:item.id});await saveLocalBookmark(uid,{...item,pending:false,store:"firebase",syncedAt:Date.now()})}catch(error){if(!isBookmarkFallbackError(error))throw error;await bookmarkApi(item.saved?"save":"remove",{questionId:item.id,questionText:item.questionText||"",subjectId:item.subjectId||"",chapter:item.chapter||""});await saveLocalBookmark(uid,{...item,pending:false,store:"cloudflare-d1",syncedAt:Date.now()})}}}catch(error){console.warn("Bookmark sync paused:",error)}finally{bookmarkSyncRunning=false}}
function bookmarkRef(id){return cqDb.collection("users").doc(cqUser.uid).collection("bookmarks").doc(id)}
async function loadBookmarkRows(){let firebaseRows=[],firebaseError=null;try{const snap=await cqDb.collection("users").doc(cqUser.uid).collection("bookmarks").limit(200).get();firebaseRows=snap.docs.map(d=>({id:d.id,...d.data(),saved:true,store:"firebase"}));if(firebaseRows.length)bookmarkApi("backfill",{items:firebaseRows.map(x=>({questionId:x.id,questionText:x.questionText||"",subjectId:x.subjectId||"",chapter:x.chapter||""}))}).catch(()=>{})}catch(error){if(!isBookmarkFallbackError(error))throw error;firebaseError=error}let cloudRows=[];try{cloudRows=(await bookmarkApi("list",{limit:200})).rows||[]}catch(error){if(!firebaseError)console.warn("D1 bookmark list unavailable:",error);else throw error}const merged=new Map(firebaseRows.map(x=>[String(x.id),x]));for(const x of cloudRows){if(x.saved===false)merged.delete(String(x.id));else merged.set(String(x.id),{...x,store:"cloudflare-d1"})}return [...merged.values()].sort((a,b)=>new Date(b.updatedAt||b.createdAt||0)-new Date(a.updatedAt||a.createdAt||0))}
async function refreshBookmarkButton(id,button){if(!cqUser){button.textContent="☆ দাগান";return}try{const local=await getLocalBookmark(cqUser.uid,id);if(local){button.textContent=local.saved?"★ দাগান করা":"☆ দাগান";return}if(!cqDb){button.textContent="☆ দাগান";return}try{const d=await bookmarkRef(id).get();button.textContent=d.exists?"★ দাগান করা":"☆ দাগান";if(d.exists)await saveLocalBookmark(cqUser.uid,{id,saved:true,pending:false,questionId:id})}catch(error){if(!isBookmarkFallbackError(error))throw error;const rows=(await bookmarkApi("list",{limit:200})).rows||[],found=rows.find(x=>x.id===id);button.textContent=found?.saved?"★ দাগান করা":"☆ দাগান"}}catch(e){button.textContent="☆ দাগান"}}
async function toggleBookmark(q,button){if(!cqUser){openAuth();notify("দাগান রাখতে আগে লগইন করুন।");return}button.disabled=true;try{let local=await getLocalBookmark(cqUser.uid,q.id).catch(()=>null),current=local?!!local.saved:false;if(!local&&cqDb&&navigator.onLine){try{current=(await bookmarkRef(q.id).get()).exists}catch(error){if(!isBookmarkFallbackError(error))throw error;const rows=(await bookmarkApi("list",{limit:200})).rows||[];current=!!rows.find(x=>x.id===q.id&&x.saved)}}const item={id:q.id,saved:!current,pending:true,questionText:q.question||"",subjectId:q.subjectId||"",chapter:q.chapter||"",updatedAt:Date.now()};await saveLocalBookmark(cqUser.uid,item);button.textContent=item.saved?"★ দাগান করা":"☆ দাগান";notify(item.saved?"ডিভাইসে দাগান সংরক্ষণ হয়েছে।":"ডিভাইস থেকে দাগান সরানো হয়েছে।");syncPendingBookmarks()}catch(e){console.error(e);notify("ডিভাইসে দাগান সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।")}finally{button.disabled=false}}
async function removeStudentBookmark(id){const old=await getLocalBookmark(cqUser.uid,id).catch(()=>null);await saveLocalBookmark(cqUser.uid,{...(old||{}),id,saved:false,pending:true,updatedAt:Date.now()});await syncPendingBookmarks();loadStudentProfile()}
async function loadStudentProfile(){
 const v=$("#profileView");v.innerHTML=head("আমার প্রোফাইল","আপনার ব্যক্তিগত তথ্য ও প্রস্তুতির অগ্রগতি",false)+'<div class="empty-bank">প্রোফাইল লোড হচ্ছে…</div>';
 try{
  const [profile,practice,tests,bookmarks,subscription]=await Promise.all([profileRef().get(),cqDb.collection("users").doc(cqUser.uid).collection("practiceAttempts").limit(500).get(),cqDb.collection("users").doc(cqUser.uid).collection("modelTestAttemptSummaries").limit(100).get(),loadBookmarkRows(),cqDb.collection("users").doc(cqUser.uid).collection("subscription").doc("current").get()]);
  const p=profile.exists?profile.data():{},sub=subscription.exists?subscription.data():{},subActive=sub.status==="active"&&sub.expiresAt?.toDate?.().getTime()>Date.now(),subLabel=subActive?"সক্রিয়":"সক্রিয় নয়",subExpiry=sub.expiresAt?.toDate?formatAttemptDate(sub.expiresAt):"—",totalCorrect=practice.docs.filter(d=>d.data().isCorrect===true).length+tests.docs.reduce((n,d)=>n+Number(d.data().correctAnswers||0),0),photo=String(p.photoURL||"");
  const attempts=[...tests.docs.map(d=>({title:d.data().title||"মডেল টেস্ট",date:formatAttemptDate(d.data().submittedAt),score:Number(d.data().correctAnswers||0)+"/"+Number(d.data().totalQuestions||0)})),...practice.docs.map(d=>({title:"প্রশ্ন অনুশীলন · "+(d.data().chapter||""),date:formatAttemptDate(d.data().attemptedAt),score:d.data().isCorrect?"সঠিক":"ভুল"}))].slice(0,12);
  v.innerHTML=head("আমার প্রোফাইল","ব্যক্তিগত তথ্য, পরীক্ষার ইতিহাস ও অ্যাকাউন্ট সেটিংস",false)+
  '<section class="profile-card"><div class="profile-identity">'+(photo?'<img class="profile-photo" src="'+escapeHTML(photo)+'" alt="প্রোফাইল ছবি">':'<div class="profile-photo profile-placeholder">শি</div>')+'<div><h2>'+escapeHTML(p.displayName||cqUser.displayName||"শিক্ষার্থী")+'</h2><p>'+escapeHTML(cqUser.email||"")+'</p></div></div><div class="profile-stats"><div><b>'+totalCorrect.toLocaleString("bn-BD")+'</b><small>মোট অর্জিত নম্বর*</small></div><div><b>'+tests.size.toLocaleString("bn-BD")+'</b><small>মডেল টেস্ট</small></div><div><b>'+bookmarks.length.toLocaleString("bn-BD")+'</b><small>দাগান</small></div></div><small class="profile-note">* অনুশীলনে সঠিক উত্তর ও মডেল টেস্টের সঠিক উত্তরের যোগফল।</small></section>'+
  '<section class="profile-card"><h2>ব্যক্তিগত তথ্য</h2><form id="profileForm" class="profile-form"><label>নাম<input name="displayName" maxlength="80" required value="'+escapeHTML(p.displayName||cqUser.displayName||"")+'"></label><label>মোবাইল নম্বর<input name="phone" type="tel" maxlength="20" value="'+escapeHTML(p.phone||"")+'" placeholder="01XXXXXXXXX"></label><label>ইমেইল<input value="'+escapeHTML(cqUser.email||"")+'" disabled></label><label>প্রোফাইল ছবি Upload<input id="profilePhotoFile" name="profilePhotoFile" type="file" accept="image/jpeg,image/png,image/webp"></label><label>অথবা ছবির URL<input name="photoURL" type="url" maxlength="1000" value="'+escapeHTML(photo)+'" placeholder="https://..."></label><label>শিক্ষাগত যোগ্যতা<input name="education" maxlength="120" value="'+escapeHTML(p.education||"")+'" placeholder="যেমন: স্নাতক"></label><label>টার্গেট চাকরি<input name="targetJob" maxlength="120" value="'+escapeHTML(p.targetJob||"")+'" placeholder="যেমন: BCS / ব্যাংক / শিক্ষক"></label><button class="primary-btn" type="submit">প্রোফাইল সংরক্ষণ</button><p id="profileStatus" role="status"></p></form></section>'+
  '<section class="profile-card"><div class="section-heading compact"><h2>পরীক্ষার ইতিহাস</h2><button class="text-link" id="profileHistory">সম্পূর্ণ ইতিহাস →</button></div>'+(attempts.length?'<div class="profile-history">'+attempts.map(x=>'<div><b>'+escapeHTML(x.title)+'</b><small>'+escapeHTML(x.date)+' · '+escapeHTML(x.score)+'</small></div>').join("")+'</div>':'<p class="muted-label">এখনো কোনো পরীক্ষার ইতিহাস নেই।</p>')+'</section>'+
  '<section class="profile-card"><div class="section-heading compact"><h2>দাগান</h2><span class="pill">'+bookmarks.size+'টি</span></div><div class="profile-history">'+(!bookmarks.length?'<p class="muted-label">এখনো কোনো প্রশ্ন দাগান করেননি।</p>':bookmarks.map(x=>'<div><b>'+escapeHTML(x.questionText||x.questionId||x.id)+'</b><small>'+escapeHTML(x.subjectId||"")+' · '+escapeHTML(x.chapter||"")+' <button class="text-link" data-remove-bookmark="'+escapeHTML(x.id)+'">সরান</button></small></div>').join(""))+'</div></section>'+
  '<section class="profile-card subscription-benefits"><h2>আমার সাবস্ক্রিপশন</h2><p><b>'+escapeHTML(sub.planName||sub.planId||"কোনো প্ল্যান নেই") + '</b></p><p class="muted-label">অবস্থা: '+(subActive?"সক্রিয়":"সক্রিয় নয়")+' · মেয়াদ: '+escapeHTML(subExpiry)+'</p></section>'+
  '<section class="profile-card"><h2>Premium সাবস্ক্রিপশন ও পেমেন্ট</h2><p class="muted-label">পেমেন্ট করার পর নিচের তথ্য জমা দিন। যাচাই শেষে সাবস্ক্রিপশন চালু হবে।</p><form id="studentPaymentForm" class="profile-form"><label>প্ল্যান<select name="planId" id="paymentPlan" required><option value="">প্ল্যান লোড হচ্ছে…</option></select></label><label>পেমেন্ট মাধ্যম<select name="method" required><option value="bkash">bKash</option><option value="nagad">Nagad</option><option value="bank">Bank Transfer</option></select></label><div id="paymentReceiverInfo" class="muted-label"></div><label>আপনার প্রেরক নম্বর / অ্যাকাউন্ট<input name="sender" required minlength="6" maxlength="40"></label><label>Transaction ID<input name="transactionId" required minlength="6" maxlength="80"></label><label>পরিশোধিত পরিমাণ (৳)<input name="amount" type="number" min="1" max="1000000" step="0.01" required></label><button class="primary-btn" type="submit">পেমেন্ট যাচাইয়ের জন্য জমা দিন</button><p id="studentPaymentStatus" role="status"></p></form><h3>আমার পেমেন্ট ইতিহাস</h3><div id="studentPaymentHistory">লোড হচ্ছে…</div></section>' +
  '<section class="profile-card"><h2>Account Settings</h2><div class="profile-settings"><label>বর্তমান পাসওয়ার্ড<input id="currentPassword" type="password" autocomplete="current-password"></label><label>নতুন পাসওয়ার্ড<input id="newPassword" type="password" minlength="6" autocomplete="new-password"></label><label>নতুন পাসওয়ার্ড নিশ্চিত করুন<input id="confirmPassword" type="password" minlength="6" autocomplete="new-password"></label><button class="secondary-btn" id="changePassword">পাসওয়ার্ড পরিবর্তন</button><button class="danger-btn" id="profileLogout">Logout / সাইন আউট</button><p id="accountStatus" role="status"></p></div></section>';
  $("#profileForm").addEventListener("submit",async e=>{e.preventDefault();const f=new FormData(e.currentTarget),status=$("#profileStatus"),file=$("#profilePhotoFile")?.files?.[0];let photoURL=String(f.get("photoURL")||"").trim();if(file){if(!["image/jpeg","image/png","image/webp"].includes(file.type)){status.textContent="শুধু JPG, PNG বা WebP ছবি Upload করা যাবে।";return}if(file.size>5*1024*1024){status.textContent="ছবির সাইজ সর্বোচ্চ ৫ MB হতে পারবে।";return}if(!cqStorage){status.textContent="Firebase Storage চালু নেই।";return}}const data={displayName:String(f.get("displayName")||"").trim(),phone:String(f.get("phone")||"").trim(),photoURL,education:String(f.get("education")||"").trim(),targetJob:String(f.get("targetJob")||"").trim(),updatedAt:firebase.firestore.FieldValue.serverTimestamp()};if(data.displayName.length<2){status.textContent="নাম কমপক্ষে ২ অক্ষরের হতে হবে।";return}try{if(file){status.textContent="ছবি Upload হচ্ছে…";const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg",ref=cqStorage.ref().child("users/"+cqUser.uid+"/profile/avatar."+ext);await ref.put(file,{contentType:file.type,cacheControl:"public,max-age=3600"});photoURL=await ref.getDownloadURL();data.photoURL=photoURL}await profileRef().set(data,{merge:true});await cqUser.updateProfile({displayName:data.displayName,photoURL:data.photoURL||null});notify("প্রোফাইল সংরক্ষণ হয়েছে।");loadStudentProfile()}catch(err){console.error(err);status.textContent="প্রোফাইল সংরক্ষণ করা যায়নি। Firestore Rules যাচাই করুন।"}});

  const payApi="https://chakriq-auth-otp.mainul-ru-ac-bd.workers.dev/payments";
  async function paymentCall(data){const rr=await fetch(payApi,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await cqUser.getIdToken()},body:JSON.stringify(data)}),dd=await rr.json().catch(()=>({}));if(!rr.ok||!dd.success)throw Error(dd.message||"পেমেন্ট অনুরোধ ব্যর্থ হয়েছে।");return dd}
  try{const ent=await paymentCall({action:"entitlements"}),card=$("#profileView .subscription-benefits");if(card)card.innerHTML="<h2>আপনার প্ল্যানের সুবিধা</h2><p><b>"+(ent.premium?"Premium সক্রিয়":"Free Version")+"</b></p><p>দৈনিক MCQ: "+(ent.premium?"আনলিমিটেড":ent.used+" / "+ent.dailyMcqLimit+" · বাকি "+ent.remaining)+"</p><p>মডেল টেস্ট: "+(ent.premium?"সব মডেল টেস্ট":"নির্বাচিত "+(ent.freeTestIds||[]).length+"টি")+"</p><p>ফলাফল বিশ্লেষণ: "+(ent.premium?"বিস্তারিত বিশ্লেষণ":"সাধারণ ফলাফল")+"</p><p>প্রশ্নপত্র: "+(ent.premium?"সম্পূর্ণ প্রশ্নপত্র":(ent.freePapersEnabled?"সীমিত প্রশ্নপত্র":"Premium প্রয়োজন"))+"</p><p>বিজ্ঞাপন: "+(ent.adsEnabled?"থাকতে পারে":"বিজ্ঞাপনমুক্ত")+"</p><p>প্রস্তুতি কোর্স: "+(ent.premium&&ent.premiumCoursesEnabled?"বিশেষ কোর্স সুবিধা":"Premium কোর্স সুবিধা")+"</p>"}catch(e){console.warn("Entitlement load failed",e)}
  const planSelect=$("#paymentPlan"),receiver=$("#paymentReceiverInfo"),paymentStatus=$("#studentPaymentStatus"),paymentHistory=$("#studentPaymentHistory");
  try{const cfg=await paymentCall({action:"settings_get"}),plans=cfg.settings.plans||[],accounts=cfg.settings.accounts||[];planSelect.innerHTML='<option value="">প্ল্যান নির্বাচন করুন</option>'+plans.filter(x=>x.active!==false).map(x=>'<option value="'+escapeHTML(x.id)+'" data-price="'+Number(x.price||0)+'">'+escapeHTML(x.name)+' — ৳'+Number(x.price||0)+' / '+Number(x.durationDays||30)+' দিন</option>').join("");receiver.innerHTML=accounts.map(x=>'<p>'+escapeHTML(x.label||x.method)+': <b>'+escapeHTML(x.number)+'</b></p>').join("")||"পেমেন্ট গ্রহণের অ্যাকাউন্ট এখনো সেট করা হয়নি।";planSelect.onchange=()=>{const o=planSelect.selectedOptions[0];$("#studentPaymentForm").elements.amount.value=o?.dataset.price||""};}catch(e){planSelect.innerHTML='<option value="">প্ল্যান সেটিংস পাওয়া যায়নি</option>';paymentStatus.textContent=e.message}
  async function refreshMyPayments(){try{const d=await paymentCall({action:"mine"});paymentHistory.innerHTML=d.payments.length?d.payments.map(x=>'<div class="profile-history"><div><b>'+escapeHTML(x.planName||x.planId)+' · ৳'+escapeHTML(x.amount)+'</b><small>'+escapeHTML(x.method)+' · '+escapeHTML(x.transactionId)+' · '+escapeHTML(({pending:"অপেক্ষমাণ",approved:"অনুমোদিত",rejected:"বাতিল"})[x.status]||x.status)+'</small></div></div>').join(""):'<p class="muted-label">কোনো পেমেন্ট জমা দেননি।</p>'}catch(e){paymentHistory.textContent=e.message}}
  await refreshMyPayments();
  $("#studentPaymentForm").addEventListener("submit",async e=>{e.preventDefault();const f=new FormData(e.currentTarget),b=e.currentTarget.querySelector("button");b.disabled=true;paymentStatus.textContent="জমা হচ্ছে…";try{await paymentCall({action:"submit",planId:f.get("planId"),method:f.get("method"),sender:f.get("sender"),transactionId:f.get("transactionId"),amount:Number(f.get("amount"))});paymentStatus.textContent="পেমেন্ট জমা হয়েছে। যাচাইয়ের অপেক্ষায় আছে।";e.currentTarget.reset();await refreshMyPayments()}catch(err){paymentStatus.textContent=err.message}finally{b.disabled=false}});
  $("#profileHistory").onclick=showHistory;v.querySelectorAll("[data-remove-bookmark]").forEach(b=>b.onclick=async()=>{try{await removeStudentBookmark(b.dataset.removeBookmark)}catch(e){notify("দাগান সরানো যায়নি।")}});
  $("#changePassword").onclick=async()=>{const current=$("#currentPassword").value,next=$("#newPassword").value,confirmNext=$("#confirmPassword").value,status=$("#accountStatus");if(!current||next.length<6||next!==confirmNext){status.textContent="বর্তমান পাসওয়ার্ড দিন এবং নতুন পাসওয়ার্ড মিলিয়ে লিখুন (কমপক্ষে ৬ অক্ষর)।";return}try{const credential=firebase.auth.EmailAuthProvider.credential(cqUser.email,current);await cqUser.reauthenticateWithCredential(credential);await cqUser.updatePassword(next);$("#currentPassword").value=$("#newPassword").value=$("#confirmPassword").value="";status.textContent="পাসওয়ার্ড পরিবর্তন হয়েছে।"}catch(e){status.textContent=authErrorMessage(e)}};$("#profileLogout").onclick=async()=>{if(confirm("আপনি কি সাইন আউট করতে চান?")){await cqAuth.signOut();showHome();notify("সাইন আউট সম্পন্ন হয়েছে।")}};
 }catch(e){console.error("Student profile load failed:",e);v.innerHTML=head("আমার প্রোফাইল","",false)+'<div class="empty-bank">প্রোফাইল লোড করা যায়নি। Firestore Rules বা নেটওয়ার্ক সংযোগ পরীক্ষা করুন।</div>'}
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


// Copy selected question text as clean plain text; keep MathJax formulas as TeX.
document.addEventListener("copy",event=>{
 const selection=window.getSelection();
 if(!selection||selection.isCollapsed||!event.clipboardData)return;
 const active=document.activeElement;
 if(active&&(/^(INPUT|TEXTAREA)$/.test(active.tagName)||active.isContentEditable))return;
 try{
  const range=selection.getRangeAt(0),fragment=range.cloneContents();
  const mathNodes=fragment.querySelectorAll?Array.from(fragment.querySelectorAll("mjx-container")):[];
  if(!mathNodes.length)return;
  const mathDocument=window.MathJax&&window.MathJax.startup&&window.MathJax.startup.document;
  let mathItems=[];
  if(mathDocument&&typeof mathDocument.getMathItemsWithin==="function"){
   const list=mathDocument.getMathItemsWithin(document.body);
   if(list&&typeof list.forEach==="function")list.forEach(item=>{
    try{if(item.typesetRoot&&range.intersectsNode(item.typesetRoot)&&item.math)mathItems.push(item)}catch(_){}
   });
  }
  mathNodes.forEach((node,index)=>{
   const item=mathItems[index],tex=item&&item.math;
   node.replaceWith(document.createTextNode(tex?"\\("+tex+"\\)":(node.textContent||"")));
  });
  const copiedText=fragment.textContent||selection.toString();
  if(!copiedText.trim())return;
  const safeHtml="<div>"+escapeHTML(copiedText).replace(/\r?\n/g,"<br>")+"</div>";
  event.clipboardData.setData("text/plain",copiedText);
  event.clipboardData.setData("text/html",safeHtml);
  event.preventDefault();
 }catch(error){console.warn("Clean math copy failed:",error)}
},true);
