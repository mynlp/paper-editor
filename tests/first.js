/* A new page: says what it is doing, and starts again when somebody closed it during the first build. */
if(top===window)setTimeout(async()=>{const $=i=>document.getElementById(i),until=async(f,s)=>{for(let i=0;i<s*20;i++){if(f())return true;await w(50)}return false};try{
ok('says that the first build runs',/first time/.test($('wait')?.textContent||''),document.getElementById('paper').textContent.slice(0,80));
ok('waits for a lock that was left behind',await until(()=>/closed while doing so/.test($('waits')?.textContent||''),5)&&!DBS.head.now,$('msg').textContent);
ok('then builds by itself',await until(()=>DBS.head.now&&!$('sync').disabled,45),$('msg').textContent);ok('the notice is gone, the text is there',!$('wait')&&document.querySelectorAll('#paper .b').length>5);ok('no lock is left',await until(()=>!DBS.head.lock,3));
}catch(e){R.push('ERR '+(e.stack||JSON.stringify(e)))}await fetch('r.txt',{method:'POST',body:R.join('\n')+'\n'})},400);
/* before the page starts: a lock of 88 s ago */
DBS.head={lock:{by:'u_a',at:new Date(Date.now()-88000).toISOString()}};
