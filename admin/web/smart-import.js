/* ChakriQ Smart Import: OCR text -> editable MCQ drafts. No external AI service required. */
(()=>{
 const $=s=>document.querySelector(s),digits=s=>String(s).replace(/[০-৯]/g,c=>"০১২৩৪৫৬৭৮৯".indexOf(c));
 const labelMap={"ক":"A","খ":"B","গ":"C","ঘ":"D","a":"A","b":"B","c":"C","d":"D"};
 const norm=s=>String(s||"").replace(/\u00a0/g," ").replace(/[：]/g,":").trim();
 function answerMap(raw){
  const map={}; const re=/(\d+)\s*[-.)।:：]?\s*([কখগঘabcd])\b?/giu; let m;
  while((m=re.exec(digits(raw).toLowerCase()))){const n=Number(m[1]),k=labelMap[m[2].toLowerCase()];if(n&&k)map[n]=k}
  return map;
 }
 function parseSmartText(raw,answers){
  const lines=String(raw||"").split(/\r?\n/).map(norm).filter(Boolean), blocks=[];let cur=null;
  const start=/^(?:প্রশ্ন\s*)?([০-৯0-9]{1,3})\s*[.)।ঃ:]\s*(.*)$/i;
  const opt=/^\s*(?:\(?\s*([কখগঘabcd])\s*[).ঃ:।]|([কখগঘabcd])\s*[-:])\s*(.+)$/i;
  for(const line of lines){
   if(/^\[পৃষ্ঠা\s*\d+\]/i.test(line)||/^উত্তরমালা\s*[:：]/i.test(line))continue;
   const sm=line.match(start);
   if(sm){if(cur)blocks.push(cur);cur={number:Number(digits(sm[1])),question:norm(sm[2]),options:{A:"",B:"",C:"",D:""}};continue}
   if(!cur)continue;
   const om=line.match(opt);
   if(om){const k=labelMap[(om[1]||om[2]||"").toLowerCase()];if(k)cur.options[k]=norm(om[3]);continue}
   const inline=line.match(/([কখগঘabcd])\s*[).ঃ:।]\s*([^কখগঘabcd]+?)(?=\s+[কখগঘabcd]\s*[).ঃ:।]|$)/gi);
   if(inline&&inline.length>=2){for(const part of inline){const x=part.match(/^([কখগঘabcd])\s*[).ঃ:।]\s*(.+)$/i);if(x)cur.options[labelMap[x[1].toLowerCase()]]=norm(x[2])}continue}
   if(Object.values(cur.options).some(Boolean))cur.options.D=cur.options.D?cur.options.D+" "+line:cur.options.D;
   else cur.question=norm(cur.question+" "+line);
  }
  if(cur)blocks.push(cur);
  const keyMap=answerMap(answers);
  return blocks.map(b=>({subject:norm($("#smartSubject").value),chapter:norm($("#smartChapter").value),question:b.question,questionNumber:String(b.number),options:b.options,correctOptionKey:keyMap[b.number]||"",explanation:"",difficulty:"medium",source:"smart-import"}));
 }
 function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
 function isValid(q){return !!(q.subject&&q.chapter&&q.question&&["A","B","C","D"].every(k=>q.options[k])&&["A","B","C","D"].includes(q.correctOptionKey))}
 function render(rows){
  const box=$("#smartPreview"),good=rows.filter(isValid).length;
  box.innerHTML='<p><b>'+rows.length+'টি সম্ভাব্য প্রশ্ন পাওয়া গেছে</b> · আমদানির জন্য সম্পূর্ণ '+good+'টি · যাচাই প্রয়োজন '+(rows.length-good)+'টি</p>'+
   rows.map((q,i)=>'<article class="reviewitem"><b>প্রশ্ন '+escapeHtml(q.questionNumber||i+1)+'</b><label>প্রশ্ন<textarea data-smart-q="'+i+'" rows="2">'+escapeHtml(q.question)+'</textarea></label><div class="formgrid">'+["A","B","C","D"].map((k)=>'<label>অপশন '+({A:"ক",B:"খ",C:"গ",D:"ঘ"})[k]+'<input data-smart-o="'+i+'" data-key="'+k+'" value="'+escapeHtml(q.options[k])+'"></label>').join("")+'<label>সঠিক উত্তর<select data-smart-a="'+i+'"><option value="">নির্বাচন করুন</option>'+["A","B","C","D"].map(k=>'<option value="'+k+'" '+(q.correctOptionKey===k?"selected":"")+'>'+({A:"ক",B:"খ",C:"গ",D:"ঘ"})[k]+'</option>').join("")+'</select></label></div></article>').join("");
  box.querySelectorAll("[data-smart-q]").forEach(e=>e.oninput=()=>{rows[Number(e.dataset.smartQ)].question=e.value;});
  box.querySelectorAll("[data-smart-o]").forEach(e=>e.oninput=()=>{rows[Number(e.dataset.smartO)].options[e.dataset.key]=e.value;});
  box.querySelectorAll("[data-smart-a]").forEach(e=>e.onchange=()=>{rows[Number(e.dataset.smartA)].correctOptionKey=e.value;});
  const importBtn=document.createElement("button");importBtn.type="button";importBtn.className="primary";importBtn.textContent="সম্পূর্ণ প্রশ্নগুলো খসড়া হিসেবে আমদানি করুন";importBtn.disabled=!good;importBtn.onclick=()=>{const validRows=rows.filter(isValid);bulkRows=validRows;bulkInvalidCount=rows.length-validRows.length;$("#bulkMsg").textContent="Smart Import থেকে "+validRows.length+"টি বৈধ প্রশ্ন প্রস্তুত।";$("#saveBulk").click();};
  box.appendChild(importBtn);
 }
 $("#smartParse")?.addEventListener("click",()=>{
  const raw=$("#extractedText").value,subject=norm($("#smartSubject").value),chapter=norm($("#smartChapter").value);
  if(!raw.trim()){msg("#smartMsg","আগে PDF বা ছবি থেকে লেখা সংগ্রহ করুন অথবা OCR লেখা এখানে বসান।",true);return}
  if(!subject||!chapter){msg("#smartMsg","সব প্রশ্নের জন্য বিষয় ও অধ্যায় দিন।",true);return}
  const rows=parseSmartText(raw,$("#smartAnswerKey").value);
  if(!rows.length){msg("#smartMsg","প্রশ্ন নম্বর ও ক/খ/গ/ঘ অপশন শনাক্ত হয়নি। OCR লেখা ঠিক করে আবার চেষ্টা করুন।",true);$("#smartPreview").innerHTML="";return}
  render(rows);msg("#smartMsg","স্বয়ংক্রিয় সাজানো সম্পন্ন। আমদানির আগে প্রতিটি প্রশ্ন ও উত্তর যাচাই করুন।");
 });
 $("#smartClear")?.addEventListener("click",()=>{$("#smartAnswerKey").value="";$("#smartPreview").innerHTML="";msg("#smartMsg","Smart Import preview পরিষ্কার হয়েছে।")});
})();