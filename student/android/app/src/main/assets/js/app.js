const dateNode=document.getElementById("todayDate");
if(dateNode){dateNode.textContent=new Intl.DateTimeFormat("bn-BD",{weekday:"long",day:"numeric",month:"long"}).format(new Date());}
const toast=document.getElementById("toast");
let toastTimer;
function showToast(message){if(!toast)return;toast.textContent=message;toast.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove("show"),2300);}
document.getElementById("notificationBtn")?.addEventListener("click",()=>showToast("এখনো কোনো নতুন নোটিফিকেশন নেই।"));
document.getElementById("profileBtn")?.addEventListener("click",()=>showToast("প্রোফাইল সুবিধা শিগগিরই যুক্ত হবে।"));
const search=document.getElementById("globalSearch");
search?.addEventListener("input",()=>{
 const term=search.value.trim().toLocaleLowerCase();
 const cards=[...document.querySelectorAll(".searchable-card")];
 let visible=0;
 cards.forEach(card=>{
  const match=!term||card.textContent.toLocaleLowerCase().includes(term)||(card.dataset.subject||"").toLocaleLowerCase().includes(term);
  card.hidden=!match;if(match)visible++;
 });
 document.querySelectorAll(".search-empty").forEach(node=>node.remove());
 if(term&&visible===0){const empty=document.createElement("div");empty.className="no-results search-empty";empty.textContent="কোনো বিষয় বা সুবিধা পাওয়া যায়নি।";document.querySelector(".feature-grid")?.append(empty);}
});
document.querySelectorAll(".subject-card").forEach(card=>card.addEventListener("click",()=>showToast(card.dataset.subject+" প্রশ্ন অনুশীলন শিগগিরই চালু হবে।")));
document.querySelectorAll(".bottom-nav a").forEach(link=>link.addEventListener("click",()=>{
 document.querySelectorAll(".bottom-nav a").forEach(item=>item.classList.remove("active"));link.classList.add("active");
}));
document.querySelectorAll(".feature-card").forEach(link=>link.addEventListener("click",()=>{
 const target=link.getAttribute("href");if(target==="#subjects")showToast("বিষয় নির্বাচন করে অনুশীলন শুরু করুন।");
}));
