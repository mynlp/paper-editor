/* Copying, cutting and pasting citations: they stay citations, and two next to each other become one. */
if (top === window) setTimeout(async()=>{const $=i=>document.getElementById(i),q=(s,d=document)=>[...d.querySelectorAll(s)],until=async(f,s)=>{for(let i=0;i<s*20;i++){if(f())return true;await w(50)}return false},eq=(n,a,b)=>ok(n,JSON.stringify(a)===JSON.stringify(b),[a,b]);try{
await until(()=>DBS.head?.now&&!$('sync').disabled&&document.querySelector('#p1 .tl'),50);await w(300);
const g=getSelection(),T=(id)=>$(id).querySelector('.t'),now=(id)=>TEX.serialise(T(id)),saved=(id)=>DBS.edits?.[id]?.tex,
ev=(k,t,d)=>{const e=new ClipboardEvent(k,{clipboardData:d||new DataTransfer(),bubbles:true,cancelable:true});t.dispatchEvent(e);return e},
range=(f)=>{const r=document.createRange();f(r);g.removeAllRanges();g.addRange(r)},
put=(id,tex)=>{const t=T(id);t.focus();t.replaceChildren(TEX.render(tex));t.dispatchEvent(new Event('input'))},
/* cursor after the n-th letter of the text, a citation counts as one step: `|` in a pattern of the visible text */
at=(id,before)=>{const t=T(id);t.focus();const m=MARK.text(t),i=m.s.indexOf(before)+before.length;range(r=>{const p=i<m.p.length?m.p[i]:null;p?r.setStart(p[0],p[1]):(r.selectNodeContents(t),r.collapse(false));r.collapse(true)})},
dt=(tex,plain='x')=>{const d=new DataTransfer();d.setData('text/x-paper-latex',tex);d.setData('text/plain',plain);return d},undo=async()=>{$('un').click();await w(120)};
const P=q('#paper .b.p:not(.abstract)').filter(b=>b.querySelector('.t').textContent.length>40).map(b=>b.id),id=P[0],id2=P[1]||P[0];
/* copy */
put(id,'One early idea \\citep{aaa2020} was simple. A later one \\citet[p.~3]{bbb2021} was not.');let c=T(id).querySelector('.chip');range(r=>r.selectNode(c));let e=ev('copy',T(id));
eq('a copied citation takes its LaTeX along',[e.clipboardData.getData('text/x-paper-latex'),e.defaultPrevented],['\\citep{aaa2020}',true]);ok('and words for other programs',e.clipboardData.getData('text/plain')===c.textContent&&/data-paper-latex/.test(e.clipboardData.getData('text/html')),e.clipboardData.getData('text/plain'));
range(r=>{const n=document.createTreeWalker(c,4).nextNode();r.setStart(n,1);r.setEnd(n,Math.min(4,n.length))});eq('half of one is the whole one',ev('copy',T(id)).clipboardData.getData('text/x-paper-latex'),'\\citep{aaa2020}');
range(r=>r.selectNodeContents(T(id)));eq('a sentence with citations',ev('copy',T(id)).clipboardData.getData('text/x-paper-latex').trim(),now(id));
range(r=>{const n=document.createTreeWalker(T(id),4).nextNode();r.setStart(n,0);r.setEnd(n,3)});ok('plain words are left to the browser',!ev('copy',T(id)).defaultPrevented);
/* paste into words */
await w(900);const html=new DataTransfer();html.setData('text/html',e.clipboardData.getData('text/html'));html.setData('text/plain',c.textContent);
put(id2,'Some words here, and more.');at(id2,'words');ev('paste',T(id2),html);eq('pasted into words, from the web format only',now(id2),'Some words \\citep{aaa2020} here, and more.');await w(900);eq('saved',saved(id2),'Some words \\citep{aaa2020} here, and more.');
await undo();eq('undo',now(id2),'Some words here, and more.');
/* next to another one */
const J=(name,tex,place,p,want)=>{put(id2,tex);place();ev('paste',T(id2),dt(p));eq(name,now(id2),want)},chip=(n=0)=>q('.chip',T(id2))[n],aft=()=>range(r=>{r.setStartAfter(chip());r.collapse(true)}),bef=()=>range(r=>{r.setStartBefore(chip());r.collapse(true)}),ins=()=>range(r=>{const n=document.createTreeWalker(chip(),4).nextNode();r.setStart(n,2);r.collapse(true)});
J('right after one: one with both','Known \\citep{aaa2020}.',aft,'\\citep{bbb2021}','Known \\citep{aaa2020,bbb2021}.');J('right before one','Known \\citep{aaa2020}.',bef,'\\citep{bbb2021}','Known \\citep{aaa2020,bbb2021}.');J('inside one','Known \\citep{aaa2020}.',ins,'\\citep{bbb2021}','Known \\citep{aaa2020,bbb2021}.');
J('one with two','Known \\citep{aaa2020}.',aft,'\\citep{bbb2021,ccc2022}','Known \\citep{aaa2020,bbb2021,ccc2022}.');J('the same one stays single','Known \\citep{aaa2020}.',aft,'\\citep{aaa2020}','Known \\citep{aaa2020}.');J('a half known pair adds the new one','Known \\citep{aaa2020}.',aft,'\\citep{aaa2020,bbb2021}','Known \\citep{aaa2020,bbb2021}.');
J('with a space between','Known \\citep{aaa2020} already.',()=>range(r=>{r.setStart(chip().nextSibling,1);r.collapse(true)}),'\\citep{bbb2021}','Known \\citep{aaa2020,bbb2021} already.');J('a word between: two citations','Known \\citep{aaa2020} and later.',()=>at(id2,'and'),'\\citep{bbb2021}','Known \\citep{aaa2020} and \\citep{bbb2021} later.');
J('one with a page number is left alone','Known \\citep[p.~3]{aaa2020}.',aft,'\\citep{bbb2021}','Known \\citep[p.~3]{aaa2020} \\citep{bbb2021}.');J('a chosen citation is replaced','Known \\citep{aaa2020} already.',()=>range(r=>r.selectNode(chip())),'\\citep{bbb2021}','Known \\citep{bbb2021} already.');
J('words with a formula stay so','Known fact.',()=>at(id2,'Known'),' as $x^2$ and \\textbf{bold}','Known as $x^2$ and \\textbf{bold} fact.');put(id2,'Known fact.');at(id2,'Known');const pl=new DataTransfer();pl.setData('text/plain',' 5% of A_1');ev('paste',T(id2),pl);eq('text from elsewhere stays text',now(id2),'Known 5\\% of A\\_1 fact.');
/* cut */
put(id2,'Known \\citep{aaa2020}, and more.');range(r=>r.selectNode(chip()));e=ev('cut',T(id2));eq('cut takes it away with its space',[e.clipboardData.getData('text/x-paper-latex'),now(id2)],['\\citep{aaa2020}','Known, and more.']);
/* the window of a citation */
put(id2,'Known \\citep{aaa2020}.');await w(900);chip().click();await w(400);const open=()=>$('cd').open;if(!open()){chip().dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));await w(300)}ok('its window opens',open());if(open()){ok('with a button to copy',!$('ccopy').hidden&&/Copy/.test($('ccopy').textContent));ev('paste',$('cq'),dt('\\citep{bbb2021}'));ok('pasted there it is added',q('#cp .pick:not(.out)').length===2&&$('cq').value==='',[q('#cp .pick').length,$('cq').value]);$('ck').click();await w(300);eq('and OK puts both in',now(id2),'Known \\citep{aaa2020,bbb2021}.')}
/* taking a citation apart */
const S=async(name,tex,press,want)=>{put(id2,tex);await w(900);chip().click();await w(300);if(!$('cd').open){chip().dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));await w(300)}press();await w(200);eq(name,now(id2),want);ok('- the window is closed',!$('cd').open)},outs=()=>q('#cp .out');
await S('take the middle one out','Known \\citep{aaa2020,bbb2021,ccc2022} so.',()=>outs()[1].click(),'Known \\citep{aaa2020,ccc2022} \\citep{bbb2021} so.');await undo();eq('one undo',now(id2),'Known \\citep{aaa2020,bbb2021,ccc2022} so.');
await S('all apart','Known \\citep{aaa2020,bbb2021,ccc2022}.',()=>$('csplit').click(),'Known \\citep{aaa2020} \\citep{bbb2021} \\citep{ccc2022}.');await w(900);T(id2).dispatchEvent(new FocusEvent('blur'));await w(200);eq('they stay apart',saved(id2),'Known \\citep{aaa2020} \\citep{bbb2021} \\citep{ccc2022}.');
await S('notes go with the first and the last','Known \\citep[see][p.~3]{aaa2020,bbb2021}.',()=>$('csplit').click(),'Known \\citep[see][]{aaa2020} \\citep[p.~3]{bbb2021}.');await S('and stay with the rest','Known \\citep[p.~3]{aaa2020,bbb2021}.',()=>outs()[0].click(),'Known \\citep[p.~3]{bbb2021} \\citep{aaa2020}.');
put(id2,'Known \\citep{aaa2020}.');await w(900);chip().click();await w(300);if($('cd').open)ok('nothing to take apart in a single one',$('csplit').hidden&&!outs().length);$('cd').close();
}catch(e){R.push('ERR '+(e.stack||JSON.stringify(e)))}await fetch('r.txt',{method:'POST',body:R.join('\n')+'\n'})},1500)
