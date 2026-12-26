import argparse,csv,json,re
from pathlib import Path
from docx import Document

def norm(s): return re.sub(r'\s+',' ',s).strip()
Q=re.compile(r'^([০-৯0-9]+)\.\s*(?:\[([^\]]+)\]\s*)?(.*)')
O=re.compile(r'(?:^|\s)([কখগঘ])\)\s*')
A=re.compile(r'^উত্তর:\s*([কখগঘ])')

DIGITS=str.maketrans('০১২৩৪৫৬৭৮৯','0123456789')
def metadata(chapter,topic):
    result={'chapter_no':None,'topic_no':None,'topic_name':None,'topic_question_count':None}
    def number(x): return int(x.translate(DIGITS))
    cm=re.match(r'^অধ্য[াা]য়\s*([০-৯0-9]+)',chapter)
    if cm: result['chapter_no']=number(cm[1])
    tm=re.match(r'^টপিক\s*([০-৯0-9]+\s*\.\s*[০-৯0-9]+)\s*[·:]\s*(.+)',topic)
    if tm:
        result['topic_no']=re.sub(r'\s+','',tm[1]).translate(DIGITS)
        name=tm[2]
        rm=re.search(r'প্রশ্ন\s*([০-৯0-9]+)\s*[–—-]\s*([০-৯0-9]+)',name)
        if rm:
            a,b=number(rm[1]),number(rm[2])
            if b>=a:result['topic_question_count']=b-a+1
            name=name[:rm.start()].rstrip(' (—–-')
        result['topic_name']=name.strip() or None
    return result
def parse(path):
    lines=[norm(line) for p in Document(path).paragraphs for line in p.text.splitlines() if norm(line)]
    rows=[]; current=None; section='';topic=''
    def finish():
        if current: rows.append(current)
    for line in lines:
        m=Q.match(line)
        if m:
            finish();current={'number':m[1],'exam':m[2] or '', 'question':m[3], 'chapter':section,'topic':topic,'options':{},'answer':'','explanation':'',**metadata(section,topic)}; mode='question';continue
        if line.startswith(('অধ্যায়','অধ্যায়')): section=line;topic='';continue
        if line.startswith('টপিক'): topic=line;continue
        if not current: continue
        if line.startswith('উত্তর:'):
            m=A.match(line);current['answer']=m[1] if m else '';mode='answer';continue
        if line.startswith('ব্যাখ্যা:'):
            current['explanation']=line.split(':',1)[1].strip();mode='explanation';continue
        matches=list(O.finditer(line))
        if matches:
            for i,m in enumerate(matches):
                current['options'][m[1]]=line[m.end():matches[i+1].start() if i+1<len(matches) else len(line)].strip(' |')
            mode='options';continue
        if mode=='question':current['question']+=' '+line
        elif mode=='explanation':current['explanation']+=' '+line
        elif mode=='options' and current['options']:
            k=list(current['options'])[-1];current['options'][k]+=' '+line
    finish();return rows
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--input',default='data/input-docx/input');ap.add_argument('--output',default='data/input-docx/output');a=ap.parse_args()
    out=Path(a.output);out.mkdir(parents=True,exist_ok=True); allrows=[]
    for f in sorted(Path(a.input).glob('*.docx')):
        for r in parse(f):r['source_file']=f.name;allrows.append(r)
    keys=set();review=[]
    for r in allrows:
        reasons=[]
        if any(r[k] is None for k in ('chapter_no','topic_no','topic_name','topic_question_count')):reasons.append('missing_topic_metadata')
        if not r['question'] or not r['exam']:reasons.append('missing_question_or_exam')
        if set(r['options'])!=set('কখগঘ') or not all(r['options'].values()):reasons.append('invalid_options')
        if r['answer'] not in r['options']:reasons.append('invalid_answer')
        if not r['explanation']:reasons.append('missing_explanation')
        key=re.sub(r'\s+',' ',r['question']).strip()
        if key in keys:reasons.append('duplicate_question_text')
        keys.add(key);r['review_reasons']=reasons
        if reasons:review.append(r)
    (out/'questions.json').write_text(json.dumps(allrows,ensure_ascii=False,indent=2),encoding='utf-8')
    fields=['source_file','number','exam','chapter','chapter_no','topic','topic_no','topic_name','topic_question_count','question','ক','খ','গ','ঘ','answer','explanation','review_reasons']
    for name,rows in [('questions.csv',allrows),('review-required.csv',review)]:
        with (out/name).open('w',encoding='utf-8-sig',newline='') as f:
            w=csv.DictWriter(f,fieldnames=fields);w.writeheader()
            for r in rows:w.writerow({**{k:r.get(k,'') for k in fields},**r['options'],'review_reasons':';'.join(r['review_reasons'])})
    (out/'validation-report.json').write_text(json.dumps({'input_files':len(list(Path(a.input).glob('*.docx'))),'candidates':len(allrows),'review_required':len(review),'note':'Structural validation only; topic count is the explicit source question range, not the canonical bank total. Verify against source PDF before import.'},ensure_ascii=False,indent=2),encoding='utf-8')
    if not allrows:raise SystemExit('No DOCX questions found')
if __name__=='__main__':main()
)
TOP=re.compile(r'^টপিক\s*([০-৯0-9]+\s*\.\s*[০-৯0-9]+)\s*[·:]\s*(.+)
    lines=[norm(line) for p in Document(path).paragraphs for line in p.text.splitlines() if norm(line)]
    rows=[]; current=None; section='';topic=''
    def finish():
        if current: rows.append(current)
    for line in lines:
        m=Q.match(line)
        if m:
            finish();current={'number':m[1],'exam':m[2] or '', 'question':m[3], 'chapter':section,'topic':topic,'options':{},'answer':'','explanation':''}; mode='question';continue
        if line.startswith('অধ্যায়'): section=line;continue
        if line.startswith('টপিক'): topic=line;continue
        if not current: continue
        if line.startswith('উত্তর:'):
            m=A.match(line);current['answer']=m[1] if m else '';mode='answer';continue
        if line.startswith('ব্যাখ্যা:'):
            current['explanation']=line.split(':',1)[1].strip();mode='explanation';continue
        matches=list(O.finditer(line))
        if matches:
            for i,m in enumerate(matches):
                current['options'][m[1]]=line[m.end():matches[i+1].start() if i+1<len(matches) else len(line)].strip(' |')
            mode='options';continue
        if mode=='question':current['question']+=' '+line
        elif mode=='explanation':current['explanation']+=' '+line
        elif mode=='options' and current['options']:
            k=list(current['options'])[-1];current['options'][k]+=' '+line
    finish();return rows
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--input',default='data/input-docx/input');ap.add_argument('--output',default='data/input-docx/output');a=ap.parse_args()
    out=Path(a.output);out.mkdir(parents=True,exist_ok=True); allrows=[]
    for f in sorted(Path(a.input).glob('*.docx')):
        for r in parse(f):r['source_file']=f.name;allrows.append(r)
    keys=set();review=[]
    for r in allrows:
        reasons=[]
        if not r['question'] or not r['exam']:reasons.append('missing_question_or_exam')
        if set(r['options'])!=set('কখগঘ') or not all(r['options'].values()):reasons.append('invalid_options')
        if r['answer'] not in r['options']:reasons.append('invalid_answer')
        if not r['explanation']:reasons.append('missing_explanation')
        key=re.sub(r'\s+',' ',r['question']).strip()
        if key in keys:reasons.append('duplicate_question_text')
        keys.add(key);r['review_reasons']=reasons
        if reasons:review.append(r)
    (out/'questions.json').write_text(json.dumps(allrows,ensure_ascii=False,indent=2),encoding='utf-8')
    fields=['source_file','number','exam','chapter','topic','question','ক','খ','গ','ঘ','answer','explanation','review_reasons']
    for name,rows in [('questions.csv',allrows),('review-required.csv',review)]:
        with (out/name).open('w',encoding='utf-8-sig',newline='') as f:
            w=csv.DictWriter(f,fieldnames=fields);w.writeheader()
            for r in rows:w.writerow({**{k:r.get(k,'') for k in fields},**r['options'],'review_reasons':';'.join(r['review_reasons'])})
    (out/'validation-report.json').write_text(json.dumps({'input_files':len(list(Path(a.input).glob('*.docx'))),'candidates':len(allrows),'review_required':len(review),'note':'Structural validation only; verify against source PDF before import.'},ensure_ascii=False,indent=2),encoding='utf-8')
    if not allrows:raise SystemExit('No DOCX questions found')
if __name__=='__main__':main()
)
RANGE=re.compile(r'(?:\(|[—–-])\s*প্রশ্ন\s*([০-৯0-9]+)\s*[–—-]\s*([০-৯0-9]+)\s*\)?\s*
    lines=[norm(line) for p in Document(path).paragraphs for line in p.text.splitlines() if norm(line)]
    rows=[]; current=None; section='';topic=''
    def finish():
        if current: rows.append(current)
    for line in lines:
        m=Q.match(line)
        if m:
            finish();current={'number':m[1],'exam':m[2] or '', 'question':m[3], 'chapter':section,'topic':topic,'options':{},'answer':'','explanation':''}; mode='question';continue
        if line.startswith('অধ্যায়'): section=line;continue
        if line.startswith('টপিক'): topic=line;continue
        if not current: continue
        if line.startswith('উত্তর:'):
            m=A.match(line);current['answer']=m[1] if m else '';mode='answer';continue
        if line.startswith('ব্যাখ্যা:'):
            current['explanation']=line.split(':',1)[1].strip();mode='explanation';continue
        matches=list(O.finditer(line))
        if matches:
            for i,m in enumerate(matches):
                current['options'][m[1]]=line[m.end():matches[i+1].start() if i+1<len(matches) else len(line)].strip(' |')
            mode='options';continue
        if mode=='question':current['question']+=' '+line
        elif mode=='explanation':current['explanation']+=' '+line
        elif mode=='options' and current['options']:
            k=list(current['options'])[-1];current['options'][k]+=' '+line
    finish();return rows
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--input',default='data/input-docx/input');ap.add_argument('--output',default='data/input-docx/output');a=ap.parse_args()
    out=Path(a.output);out.mkdir(parents=True,exist_ok=True); allrows=[]
    for f in sorted(Path(a.input).glob('*.docx')):
        for r in parse(f):r['source_file']=f.name;allrows.append(r)
    keys=set();review=[]
    for r in allrows:
        reasons=[]
        if not r['question'] or not r['exam']:reasons.append('missing_question_or_exam')
        if set(r['options'])!=set('কখগঘ') or not all(r['options'].values()):reasons.append('invalid_options')
        if r['answer'] not in r['options']:reasons.append('invalid_answer')
        if not r['explanation']:reasons.append('missing_explanation')
        key=re.sub(r'\s+',' ',r['question']).strip()
        if key in keys:reasons.append('duplicate_question_text')
        keys.add(key);r['review_reasons']=reasons
        if reasons:review.append(r)
    (out/'questions.json').write_text(json.dumps(allrows,ensure_ascii=False,indent=2),encoding='utf-8')
    fields=['source_file','number','exam','chapter','topic','question','ক','খ','গ','ঘ','answer','explanation','review_reasons']
    for name,rows in [('questions.csv',allrows),('review-required.csv',review)]:
        with (out/name).open('w',encoding='utf-8-sig',newline='') as f:
            w=csv.DictWriter(f,fieldnames=fields);w.writeheader()
            for r in rows:w.writerow({**{k:r.get(k,'') for k in fields},**r['options'],'review_reasons':';'.join(r['review_reasons'])})
    (out/'validation-report.json').write_text(json.dumps({'input_files':len(list(Path(a.input).glob('*.docx'))),'candidates':len(allrows),'review_required':len(review),'note':'Structural validation only; verify against source PDF before import.'},ensure_ascii=False,indent=2),encoding='utf-8')
    if not allrows:raise SystemExit('No DOCX questions found')
if __name__=='__main__':main()
)
def metadata(chapter,topic):
    cm=CH.match(chapter);tm=TOP.match(topic)
    result={'chapter_no':int(cm[1].translate(DIGITS)) if cm else None,'topic_no':None,'topic_name':None,'topic_question_count':None}
    if not tm:return result
    result['topic_no']=re.sub(r'\s+','',tm[1]).translate(DIGITS)
    name=tm[2];rm=RANGE.search(name)
    if rm:
        start,end=(int(v.translate(DIGITS)) for v in rm.groups())
        if end>=start:result['topic_question_count']=end-start+1
        name=name[:rm.start()].strip()
    if name:result['topic_name']=name
    return result

def parse(path):
    lines=[norm(line) for p in Document(path).paragraphs for line in p.text.splitlines() if norm(line)]
    rows=[]; current=None; section='';topic=''
    def finish():
        if current: rows.append(current)
    for line in lines:
        m=Q.match(line)
        if m:
            finish();current={'number':m[1],'exam':m[2] or '', 'question':m[3], 'chapter':section,'topic':topic,'options':{},'answer':'','explanation':''}; mode='question';continue
        if line.startswith('অধ্যায়'): section=line;continue
        if line.startswith('টপিক'): topic=line;continue
        if not current: continue
        if line.startswith('উত্তর:'):
            m=A.match(line);current['answer']=m[1] if m else '';mode='answer';continue
        if line.startswith('ব্যাখ্যা:'):
            current['explanation']=line.split(':',1)[1].strip();mode='explanation';continue
        matches=list(O.finditer(line))
        if matches:
            for i,m in enumerate(matches):
                current['options'][m[1]]=line[m.end():matches[i+1].start() if i+1<len(matches) else len(line)].strip(' |')
            mode='options';continue
        if mode=='question':current['question']+=' '+line
        elif mode=='explanation':current['explanation']+=' '+line
        elif mode=='options' and current['options']:
            k=list(current['options'])[-1];current['options'][k]+=' '+line
    finish();return rows
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--input',default='data/input-docx/input');ap.add_argument('--output',default='data/input-docx/output');a=ap.parse_args()
    out=Path(a.output);out.mkdir(parents=True,exist_ok=True); allrows=[]
    for f in sorted(Path(a.input).glob('*.docx')):
        for r in parse(f):r['source_file']=f.name;allrows.append(r)
    keys=set();review=[]
    for r in allrows:
        reasons=[]
        if not r['question'] or not r['exam']:reasons.append('missing_question_or_exam')
        if set(r['options'])!=set('কখগঘ') or not all(r['options'].values()):reasons.append('invalid_options')
        if r['answer'] not in r['options']:reasons.append('invalid_answer')
        if not r['explanation']:reasons.append('missing_explanation')
        key=re.sub(r'\s+',' ',r['question']).strip()
        if key in keys:reasons.append('duplicate_question_text')
        keys.add(key);r['review_reasons']=reasons
        if reasons:review.append(r)
    (out/'questions.json').write_text(json.dumps(allrows,ensure_ascii=False,indent=2),encoding='utf-8')
    fields=['source_file','number','exam','chapter','topic','question','ক','খ','গ','ঘ','answer','explanation','review_reasons']
    for name,rows in [('questions.csv',allrows),('review-required.csv',review)]:
        with (out/name).open('w',encoding='utf-8-sig',newline='') as f:
            w=csv.DictWriter(f,fieldnames=fields);w.writeheader()
            for r in rows:w.writerow({**{k:r.get(k,'') for k in fields},**r['options'],'review_reasons':';'.join(r['review_reasons'])})
    (out/'validation-report.json').write_text(json.dumps({'input_files':len(list(Path(a.input).glob('*.docx'))),'candidates':len(allrows),'review_required':len(review),'note':'Structural validation only; verify against source PDF before import.'},ensure_ascii=False,indent=2),encoding='utf-8')
    if not allrows:raise SystemExit('No DOCX questions found')
if __name__=='__main__':main()
