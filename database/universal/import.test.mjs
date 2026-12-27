import test from 'node:test';import assert from 'node:assert/strict';import {adapt,importRecord,dryRun} from './import.mjs';
const source={type:'bcs',file:'sample.json'};const row={id:1,question:'Q?',option_a:'a',option_b:'b',option_c:'c',option_d:'d',answer:'A',subjectId:'bn'};
test('create and preserve source',()=>{const r=adapt(row,source);assert.equal(importRecord(null,r).action,'create');assert.equal(r.sourceRefs[0].sourceId,'1');});
test('reordered options merge without overwrite',()=>{const a=adapt(row,source),b=adapt({...row,id:2,option_a:'b',option_b:'a',answer:'B'},source);assert.equal(importRecord(a,b).action,'merge');});
test('conflicting answer review',()=>{const a=adapt(row,source),b=adapt({...row,answer:'B'},source);assert.equal(importRecord(a,b).reasons[0],'answer_conflict');});
test('blank review',()=>{assert.equal(dryRun([{...row,question:''}],source).review,1);});
test('dry run does not mutate inputs',()=>{const a=adapt(row,source);const before=JSON.stringify(a);dryRun([row],source,[a]);assert.equal(JSON.stringify(a),before);});

test('image-only question is valid when source image paths exist',()=>{const r=adapt({...row,question:'',question_image_paths:['images/11st_bcs/q78_img1.jpg']},source);assert.equal(importRecord(null,r).action,'create');});
test('repeated option text does not invalidate source identity',()=>{const r=adapt({...row,option_b:'same',option_c:'same'},source);assert.equal(importRecord(null,r).action,'create');});
test('blank answer remains review and is not invented',()=>{const r=adapt({...row,answer:''},source);const result=importRecord(null,r);assert.equal(result.action,'review');assert.ok(result.reasons.includes('answer_missing'));assert.equal(result.record.answer,'');});
test('image-only question without answer remains review',()=>{const r=adapt({...row,question:'',question_image_paths:['images/34th_bcs/q100_img1.png'],answer:''},source);const result=importRecord(null,r);assert.equal(result.action,'review');assert.ok(result.reasons.includes('answer_missing'));});

test('canonical metadata and source provenance survive duplicate merge',()=>{const a=adapt(row,source),b=adapt({...row,id:2,subject_bn:'বাংলা',chapter_no:3,chapter:'সাহিত্য',topic_no:'04',topic_name:'কবিতা',topic:'মূল কবিতা',question_image_paths:['q.png'],solve_note_image_paths:['e.png']},{type:'bangla_review',file:'review.json'});const r=importRecord(a,b);assert.equal(r.action,'merge');assert.equal(r.record.id,undefined);assert.equal(r.record.chapterNo,3);assert.equal(r.record.topicNo,'04');assert.equal(r.record.hasImage,true);assert.equal(r.record.sources.length,2);assert.equal(r.record.answer,'A');});
