(()=>{
const root=document.querySelector('#exercise');
const groupsByName=new Map();
function enhance(){root.querySelectorAll('.exercise-block').forEach(block=>{
 if(block.querySelector('.group-editor'))return;
 const list=block.querySelector('.set-list'),inputs=[...list.querySelectorAll('input')];if(!inputs.length)return;
 const name=block.querySelector('h2').textContent,unit=list.querySelector('.unit').textContent;
 const original=inputs.map(x=>Number(x.value));let groups=groupsByName.get(name);
 if(!groups){groups=[];original.forEach(v=>{if(groups.at(-1)?.value===v)groups.at(-1).count++;else groups.push({value:v,count:1});});groupsByName.set(name,groups);}
 list.hidden=true;
 const editor=document.createElement('div');editor.className='group-editor';list.before(editor);
 function draw(){editor.replaceChildren();groups.forEach((group,i)=>{
 const row=document.createElement('div');row.className='group-row';
 function number(value,label,min,max,onchange){const x=document.createElement('input');x.type='number';x.inputMode='numeric';x.min=min;x.max=max;x.step=1;x.value=value;x.setAttribute('aria-label',label);x.style.width=Math.max(1,String(value).length)+'ch';x.oninput=()=>{x.style.width=Math.max(1,x.value.length)+'ch';if(x.value!==''&&x.checkValidity()){onchange(Number(x.value));sync();}};return x;}
 row.append(number(group.value,`${name} ${i+1}行目の${unit}数`,0,9999,v=>group.value=v));
 const u=document.createElement('span');u.textContent=unit;row.append(u);
 const times=document.createElement('span');times.className='times';times.textContent='×';row.append(times);
 row.append(number(group.count,`${name} ${i+1}行目のセット数`,1,20,v=>group.count=v));
 const set=document.createElement('span');set.textContent='set';row.append(set);
 if(groups.length>1){const remove=document.createElement('button');remove.textContent='−';remove.setAttribute('aria-label',`${name} ${i+1}行目を削除`);remove.onclick=()=>{groups.splice(i,1);draw();sync();};row.append(remove);}
 editor.append(row);
 });const add=document.createElement('button');add.textContent='＋ 回数の異なるセットを追加';add.className='add-group';add.onclick=()=>{if(groups.length>=20)return;groups.push({value:groups.at(-1).value,count:1});draw();sync();};editor.append(add);}
 function sync(){const expanded=groups.flatMap(g=>Array(g.count).fill(g.value));if(expanded.length>100){document.querySelector('#message').textContent='1種目の合計セット数は100以下にしてください。';return;}const index=[...root.querySelectorAll('.exercise-block')].indexOf(block);let latest=root.querySelectorAll('.exercise-block')[index];let count=latest.querySelectorAll('.set-list input').length;
 while(count<expanded.length){latest.querySelector('[data-add]').click();latest=root.querySelectorAll('.exercise-block')[index];count++;}
 while(count>expanded.length){latest.querySelectorAll('[data-remove]')[count-2].click();latest=root.querySelectorAll('.exercise-block')[index];count--;}
 latest.querySelectorAll('.set-list input').forEach((x,i)=>{x.value=expanded[i];x.dispatchEvent(new Event('input',{bubbles:true}));});
 // Rebuild after underlying render, keeping groups supplied by this editor.
 if(latest!==block){latest.querySelector('.group-editor')?.remove();enhance();}
 }
 draw();
 const previous=block.querySelector('.previous');if(previous?.textContent==='まだ記録がありません')previous.remove();
 });}
window.validateRoutineGroups=()=>[...root.querySelectorAll('.group-editor input')].every(x=>x.value!==''&&x.checkValidity())&&[...root.querySelectorAll('.exercise-block')].every(b=>[...b.querySelectorAll('.group-row')].reduce((s,r)=>s+Number(r.querySelectorAll('input')[1].value),0)<=100);
new MutationObserver(enhance).observe(root,{childList:true});enhance();
})();
