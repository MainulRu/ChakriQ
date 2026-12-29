import test from 'node:test';import assert from 'node:assert/strict';import {adapt,importRecord,dryRun} from './import.mjs';import {homeSubject,mapBcs} from './mapping.mjs';
const source={type:'bcs',file:'sample.json'};const row={id:1,question:'Q?',option_a:'a',option_b:'b',option_c:'c',option_d:'d',answer:'A',subjectId:'bn'};
test('create and preserve source',()=>{const r=adapt(row,source);assert.equal(importRecord(null,r).action,'create');assert.equal(r.sourceRefs[0].sourceId,'1');});
test('reordered options merge without overwrite',()=>{const a=adapt(row,source),b=adapt({...row,id:2,option_a:'b',option_b:'a',answer:'B'},source);assert.equal(importRecord(a,b).action,'merge');});
test('conflicting answer review',()=>{const a=adapt(row,source),b=adapt({...row,answer:'B'},source);assert.equal(importRecord(a,b).reasons[0],'answer_conflict');});
test('blank review',()=>{assert.equal(dryRun([{...row,question:''}],source).review,1);});
test('dry run does not mutate inputs',()=>{const a=adapt(row,source);const before=JSON.stringify(a);dryRun([row],source,[a]);assert.equal(JSON.stringify(a),before);});

test('image-only question is valid when source image paths exist',()=>{const r=adapt({...row,question:'',question_image_paths:['images/11st_bcs/q78_img1.jpg']},source);assert.equal(importRecord(null,r).action,'create');});
test('repeated option text does not invalidate source identity',()=>{const r=adapt({...row,option_b:'same',option_c:'same'},source);assert.equal(importRecord(null,r).action,'create');});
test('blank answer enters review without inventing an answer',()=>{const r=adapt({...row,answer:''},source);const result=importRecord(null,r);assert.equal(result.action,'review');assert.deepEqual(result.reasons,['answer_missing']);assert.equal(result.record.answer,'');});
test('image-only question without answer enters review',()=>{const r=adapt({...row,question:'',question_image_paths:['images/34th_bcs/q100_img1.png'],answer:''},source);const result=importRecord(null,r);assert.equal(result.action,'review');assert.deepEqual(result.reasons,['answer_missing']);assert.equal(result.record.answer,'');});
test('answered duplicate fills an existing missing answer without review',()=>{const a=adapt({...row,answer:''},source),b=adapt({...row,id:2,answer:'A'},source);assert.equal(importRecord(a,b).action,'merge');});

test('canonical metadata and source provenance survive duplicate merge',()=>{const a=adapt(row,source),b=adapt({...row,id:2,subject_bn:'বাংলা',chapter_no:3,chapter:'সাহিত্য',topic_no:'04',topic_name:'কবিতা',topic:'মূল কবিতা',question_image_paths:['q.png'],solve_note_image_paths:['e.png']},{type:'bangla_review',file:'review.json'});const r=importRecord(a,b);assert.equal(r.action,'merge');assert.equal(r.record.id,undefined);assert.equal(r.record.chapterNo,3);assert.equal(r.record.topicNo,'04');assert.equal(r.record.hasImage,true);assert.equal(r.record.sources.length,2);assert.equal(r.record.answer,'A');});

test('canonical BCS taxonomy aliases map to application subjects',()=>{assert.equal(homeSubject('English Language & Literature'),'en');assert.equal(homeSubject('Geography, Environment & Disaster Management'),'gk');assert.equal(homeSubject('Ethics, Values & Good Governance'),'gk');assert.equal(homeSubject('Bangla Language & Literature'),'bn');});
test('BCS history preserves source date year and set',()=>{const [mapped]=mapBcs({exam:{slug:'10th_bcs',title:'10th BCS',date:'1989-01-01',set_code:'সুরমা',total_marks:100},taxonomy:[{id:1,subject_bn:'বাংলা ভাষা ও সাহিত্য'}],questions:[{id:1,question_number:1,subject_id:1}]},'sample.json');const h=mapped.row.examHistory[0];assert.equal(h.year,1989);assert.equal(h.setCode,'সুরমা');assert.equal(h.totalMarks,100);assert.equal(mapped.row.subjectId,'bn');});

test('same question across different BCS exams keeps one MCQ and both exam history entries',()=>{
 const first=adapt({...row,question_number:15,exam_slug:'10th_bcs',examHistory:[{examSlug:'10th_bcs',examName:'10th BCS',questionNumber:15}]},source);
 const second=adapt({...row,id:2,question_number:4,exam_slug:'12nd_bcs',examHistory:[{examSlug:'12nd_bcs',examName:'12th BCS',questionNumber:4}]},source);
 const merged=importRecord(first,second);
 assert.equal(merged.action,'merge');
 assert.equal(merged.record.examHistory.length,2);
 assert.deepEqual(merged.record.examHistory.map(x=>[x.examSlug,x.questionNumber]),[['10th_bcs',15],['12nd_bcs',4]]);
});
test('re-importing the same exam occurrence does not duplicate examHistory when metadata differs',()=>{
 const first=adapt({...row,question_number:15,exam_slug:'10th_bcs',examHistory:[{examSlug:'10th_bcs',examName:'10th BCS',questionNumber:15,examDate:'1989-01-01'}]},source);
 const second=adapt({...row,id:2,question_number:15,exam_slug:'10th_bcs',examHistory:[{examSlug:'10th_bcs',examName:'10th BCS',questionNumber:15}]},source);
 const merged=importRecord(first,second);
 assert.equal(merged.action,'merge');
 assert.equal(merged.record.examHistory.length,1);
 assert.equal(merged.record.examHistory[0].examDate,'1989-01-01');
});
test('duplicate merge preserves original answer and explanation',()=>{
 const first=adapt({...row,explanation:'Original explanation',examHistory:[{examSlug:'10th_bcs',questionNumber:15}]},source);
 const second=adapt({...row,id:2,answer:'A',explanation:'Changed explanation',examHistory:[{examSlug:'12nd_bcs',questionNumber:4}]},source);
 const merged=importRecord(first,second);
 assert.equal(merged.record.answer,'A');
 assert.equal(merged.record.explanation,'Original explanation');
 assert.equal(merged.record.examHistory.length,2);
});
