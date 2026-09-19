import { VIDEOS } from './catalog.js';
import { DEFAULT_SETTINGS, GOALS, THEMES, CATEGORY, FEELINGS, localDay, weekStats, themeFor, makePlan, replacementFor, formatDuration, validateBackup } from './core.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const STORE = 'hibi-move-v1';
let state = { version: 1, settings: { ...DEFAULT_SETTINGS }, history: [], active: null };
let minutes = 15, mood = 'normal', plan = null, variant = 0, feeling = 'good', blocked = [], toastTimer;
let storageAvailable = true;

function warnStorage(message) { $('#storage-warning').hidden = false; $('#storage-warning').textContent = message; }
try {
  const saved = localStorage.getItem(STORE);
  if (saved) {
    const data = validateBackup(JSON.parse(saved));
    state = { version: 1, settings: data.settings, history: data.history, active: validActive(data.active) ? data.active : null };
  }
} catch {
  storageAvailable = false;
  warnStorage('保存済みデータを読み取れませんでした。既存データを保護するため、自動保存を停止しています。記録は書き出して保管してください。');
}

function validActive(a) {
  if (!a || typeof a.id !== 'string' || !Array.isArray(a.ids) || !a.ids.length || a.ids.length>4 || !a.ids.every(id => VIDEOS.some(v=>v.id===id)) || new Set(a.ids).size!==a.ids.length) return false;
  if (!Number.isInteger(a.index) || a.index<0 || a.index>a.ids.length || !Array.isArray(a.completed) || new Set(a.completed).size!==a.completed.length || !a.completed.every(id => a.ids.slice(0,a.index).includes(id))) return false;
  return Object.hasOwn(THEMES,a.theme) && typeof a.date==='string' && Number.isFinite(Date.parse(a.startedAt)) && ['light','normal','energetic'].includes(a.mood) && typeof a.noJump==='boolean' && !!a.settings;
}
function persist() {
  if (!storageAvailable) return false;
  try { localStorage.setItem(STORE, JSON.stringify(state)); return true; }
  catch { warnStorage('このブラウザに保存できませんでした。画面を閉じる前に「きろく」から書き出してください。'); return false; }
}
function toast(message) {
  clearTimeout(toastTimer); $('#toast').textContent=message; $('#toast').hidden=false;
  toastTimer=setTimeout(()=>$('#toast').hidden=true,4500);
}
function setView(view) {
  if (!['today','history','library'].includes(view)) view='today';
  $$('.view').forEach(s=>s.hidden=s.id!==`view-${view}`);
  $$('[data-view]').forEach(b=>{ b.classList.toggle('active',b.dataset.view===view); if(b.dataset.view===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current'); });
  if(view==='history')renderHistory();
  if(view==='library')renderLibrary();
  location.hash=view;
}
function renderOverview() {
  $('#today-date').textContent=new Intl.DateTimeFormat('ja-JP',{month:'long',day:'numeric',weekday:'long'}).format(new Date());
  const focus=themeFor(state.settings,state.history,mood);
  $('#theme-title').textContent=THEMES[focus.theme]; $('#theme-reason').textContent=focus.reason;
  $('#goal-tag').textContent=`${GOALS[state.settings.goal]} · 週${state.settings.days}日`;
  $('#edit-goal').textContent='目標を変更 ↗';
  const stats=weekStats(state.history);
  $('#week-count').textContent=stats.days; $('#week-goal').textContent=`/ ${state.settings.days}日`;
  $('#week-label').textContent=`${Number(stats.dates[0].slice(5,7))}/${Number(stats.dates[0].slice(8))}〜`;
  $('#week-minutes').textContent=`合計 ${formatDuration(stats.seconds)}`;
  $('#week-days').innerHTML=stats.dates.map((date,i)=>{const done=stats.sessions.some(h=>h.date===date);return `<div class="day ${date===localDay()?'today':''} ${done?'done':''}" aria-label="${date} ${done?'運動済み':'未実施'}">${'月火水木金土日'[i]}<span>${done?'✓':Number(date.slice(8))}</span></div>`;}).join('');
  $('#week-message').textContent=stats.days>=state.settings.days?'今週の目標を達成しました。休む日も大切に。':stats.days===0?'短い時間でも、動けたら立派な1日。':`目標まであと${state.settings.days-stats.days}日。自分のペースで続けよう。`;
  $('#resume-banner').hidden=!state.active;
  $('#start').disabled=!!state.active;
}
function generate() {
  const focus=themeFor(state.settings,state.history,mood);
  plan=makePlan({videos:VIDEOS,settings:state.settings,history:state.history,mood,noJump:$('#no-jump').checked,minutes,theme:focus.theme,blocked,variant:variant++});
  renderOverview();renderPlan();
}
function renderPlan() {
  $('#menu-count').textContent=plan?`${plan.items.length}本`:'';
  $('#start').hidden=!plan;
  if(!plan){$('#menu-content').innerHTML='<div class="menu-empty"><div class="empty-symbol">◯</div><h3>条件に合う動画がありません</h3><p>時間や気分、マットの設定を変えてみてください。再生できなかった候補は、ページを開き直すと再び選べます。</p></div>';return;}
  const delta=plan.seconds-minutes*60;
  let explanation=delta===0?'希望の時間ぴったりです。':`希望の${minutes}分より${formatDuration(Math.abs(delta))}${delta>0?'長め':'短め'}の組み合わせです。`;
  if(plan.fallback)explanation+=' 条件に合う候補が少ないため、別の部位・動きを含めています。';
  $('#menu-content').innerHTML=`<div class="menu-summary"><strong>${formatDuration(plan.seconds)}</strong><button class="text-button" id="reshuffle">組み直す ↻</button></div><p class="menu-explain">${esc(explanation)}</p>${plan.items.map((v,i)=>`<div class="menu-row"><span class="number">${String(i+1).padStart(2,'0')}</span><div><h3>${esc(v.label)}</h3><p>${esc(CATEGORY[v.category])} · ${formatDuration(v.seconds)} · ${esc(v.channel)}</p></div><button class="swap" data-swap="${i}" aria-label="${esc(v.label)}を別の動画に変更">↻</button></div>`).join('')}`;
  $('#reshuffle').onclick=generate;
  $$('[data-swap]').forEach(b=>b.onclick=()=>swapPlan(Number(b.dataset.swap)));
  $('#start').disabled=!!state.active;
}
function swapPlan(index) {
  const v=replacementFor({videos:VIDEOS,current:plan.items[index],items:plan.items,settings:state.settings,mood,noJump:$('#no-jump').checked,blocked,history:state.history});
  if(!v){toast('今の条件で交換できる別動画がありません。気分や設定を変えてみてください。');return;}
  plan.items[index]=v;plan.seconds=plan.items.reduce((n,x)=>n+x.seconds,0);renderPlan();toast('動画を入れ替えました。合計時間も更新しました。');
}
function openSettings() {
  const form=$('#settings-form');
  for(const key of ['goal','days','experience'])form.elements[key].value=state.settings[key];
  form.elements.mat.checked=state.settings.mat;$('#settings-dialog').showModal();
}
function createFrame(id,title) {
  const iframe=document.createElement('iframe');
  iframe.src=`https://www.youtube.com/embed/${id}?playsinline=1&rel=0`;
  iframe.title=title;iframe.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';iframe.allowFullscreen=true;iframe.referrerPolicy='strict-origin-when-cross-origin';
  return iframe;
}
function startWorkout() {
  if(!plan||state.active)return;
  state.active={id:crypto.randomUUID(),date:localDay(),startedAt:new Date().toISOString(),ids:plan.items.map(v=>v.id),index:0,completed:[],theme:plan.theme,mood,noJump:$('#no-jump').checked,settings:{...state.settings}};
  persist();renderOverview();openWorkout();
}
function openWorkout() {
  if(!state.active)return;
  if(state.active.index>=state.active.ids.length){finishWorkout();return;}
  if(!$('#workout-dialog').open)$('#workout-dialog').showModal();renderWorkout();
}
function renderWorkout() {
  const a=state.active,v=VIDEOS.find(v=>v.id===a.ids[a.index]);
  $('#workout-step').textContent=`SESSION · ${a.index+1} / ${a.ids.length}`;
  $('#workout-title').textContent=v.label;$('#workout-meta').textContent=`${formatDuration(v.seconds)} · ${v.channel}`;
  $('#workout-progress span').style.width=`${a.index/a.ids.length*100}%`;
  $('#youtube-link').href=v.url;
  $('#player-area').replaceChildren(createFrame(v.id,v.title));
  $('#player-status').textContent='動画内の再生ボタンを押してください。終わったら下の「完了」を押します。';
  $('#complete-video').textContent=a.index===a.ids.length-1?'完了・振り返りへ →':'完了・次へ →';
}
function stopPlayer() { $('#player-area').replaceChildren(); }
function pauseWorkout() { stopPlayer();$('#workout-dialog').close();persist();renderOverview();toast('途中までの進み具合を残しました。'); }
function advance(completed) {
  if(!state.active)return;
  const a=state.active;
  if(completed && !a.completed.includes(a.ids[a.index]))a.completed.push(a.ids[a.index]);
  a.index++;persist();
  if(a.index>=a.ids.length)finishWorkout();else renderWorkout();
}
function finishWorkout() {
  stopPlayer();$('#workout-dialog').close();
  if(!state.active)return;
  if(!state.active.completed.length){state.active=null;persist();renderOverview();toast('今回は記録せずに終了しました。');return;}
  const done=state.active.completed.map(id=>VIDEOS.find(v=>v.id===id));
  $('#finish-summary').textContent=`${done.length}本、${formatDuration(done.reduce((n,v)=>n+v.seconds,0))}を完了しました。`;
  feeling='good';selectChoice('#feeling-choices','feeling',feeling);
  if(!$('#finish-dialog').open)$('#finish-dialog').showModal();
}
function saveSession() {
  if(!state.active)return;
  const a=state.active;
  const videos=a.completed.map(id=>{const v=VIDEOS.find(v=>v.id===id);return {id,label:v.label,seconds:v.seconds};});
  if(videos.length&&!state.history.some(h=>h.id===a.id))state.history.push({id:a.id,date:a.date,startedAt:a.startedAt,finishedAt:new Date().toISOString(),theme:a.theme,feeling,videos,seconds:videos.reduce((n,v)=>n+v.seconds,0)});
  state.active=null;const saved=persist();$('#finish-dialog').close();generate();renderHistory();toast(saved?'今日の運動を記録しました。おつかれさまでした！':'記録は画面上にあります。書き出して保管してください。');
}
function replacePlaying() {
  const a=state.active,current=VIDEOS.find(v=>v.id===a.ids[a.index]);
  blocked.push(current.id);
  const replacement=replacementFor({videos:VIDEOS,current,items:a.ids.map(id=>VIDEOS.find(v=>v.id===id)),settings:a.settings,mood:a.mood,noJump:a.noJump,blocked,history:state.history});
  if(!replacement){$('#player-status').textContent='今の条件で交換できる動画がありません。「今回はスキップ」または「ここまでで終了する」を選べます。';return;}
  a.ids[a.index]=replacement.id;persist();renderWorkout();$('#player-status').textContent='別の動画に入れ替えました。再生ボタンを押してください。';
}
function renderHistory() {
  const total=state.history.reduce((n,h)=>n+h.seconds,0),days=new Set(state.history.map(h=>h.date)).size;
  $('#history-stats').innerHTML=`<div class="stat"><span>運動した日</span><strong>${days}<small> 日</small></strong></div><div class="stat"><span>累計時間</span><strong>${Math.round(total/60)}<small> 分</small></strong></div><div class="stat"><span>完了した動画</span><strong>${state.history.reduce((n,h)=>n+h.videos.length,0)}<small> 本</small></strong></div>`;
  $('#history-list').innerHTML=state.history.length?[...state.history].sort((a,b)=>b.finishedAt.localeCompare(a.finishedAt)).map(h=>`<article class="history-row"><div><p class="eyebrow">${esc(h.date.replaceAll('-',' / '))}</p><h3>${esc(THEMES[h.theme])}</h3><span class="tag">${esc(FEELINGS[h.feeling])}</span><details><summary class="text-button">${h.videos.length}本のメニュー</summary><ul>${h.videos.map(v=>`<li>${esc(v.label)} · ${formatDuration(v.seconds)}</li>`).join('')}</ul></details></div><div class="history-time"><strong>${formatDuration(h.seconds)}</strong><button class="text-button" data-delete="${esc(h.id)}">記録を削除</button></div></article>`).join(''):'<div class="empty-state"><h3>最初の1回を、ここから。</h3><p>運動を完了すると、ここに記録が並びます。</p><button class="text-button" id="empty-start">今日の運動へ →</button></div>';
  $('#empty-start')?.addEventListener('click',()=>setView('today'));
  $$('[data-delete]').forEach(b=>b.onclick=()=>{if(confirm('この運動記録を削除しますか？')){state.history=state.history.filter(h=>h.id!==b.dataset.delete);persist();renderHistory();generate();}});
}
function renderLibrary() {
  const category=$('#library-filter').value,list=VIDEOS.filter(v=>category==='all'||v.category===category);
  $('#library-count').textContent=`${VIDEOS.length}本の動画`;
  $('#library-grid').innerHTML=list.map(v=>`<article class="video-card"><img class="thumbnail" src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" alt="${esc(v.label)}の動画サムネイル" loading="lazy" width="480" height="270"><div class="video-card-content"><span class="tag">${esc(CATEGORY[v.category])}</span> <span class="small-note">${formatDuration(v.seconds)}</span><h2>${esc(v.label)}</h2><p class="muted">${esc(v.channel)}</p><p class="small-note">${['','軽め','中程度','高め'][v.level]} · ${v.noJump?'ジャンプなし':'ジャンプあり／要確認'}${v.mat?' · 床を使う':''}</p><button class="secondary" data-preview="${v.id}">▶ 動画をみる</button><details><summary>元動画・確認情報</summary><p><a href="${v.url}" target="_blank" rel="noopener">${esc(v.title)}</a></p><p>情報確認：${v.checkedAt}<br>埋め込み許可：確認済み<br>この端末での再生：要確認</p></details></div></article>`).join('') || '<p class="empty-state">この種類の動画はまだありません。</p>';
  $$('[data-preview]').forEach(b=>b.onclick=()=>{const v=VIDEOS.find(v=>v.id===b.dataset.preview);$('#preview-title').textContent=v.label;$('#preview-source').href=v.url;$('#preview-player').replaceChildren(createFrame(v.id,v.title));$('#preview-dialog').showModal();});
}
function exportData() {
  const blob=new Blob([JSON.stringify({version:1,settings:state.settings,history:state.history},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`hibi-move-${localDay()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function importData(event) {
  const file=event.target.files[0];if(!file)return;
  try {
    if(file.size>5e6)throw new Error('ファイルが大きすぎます。5MB以内のバックアップを選んでください。');
    const data=validateBackup(JSON.parse(await file.text()));
    if(!confirm(`${data.history.length}件の記録を統合し、目標設定を読み込みますか？`))return;
    const merged=new Map(state.history.map(h=>[h.id,h]));data.history.forEach(h=>{if(!merged.has(h.id))merged.set(h.id,h);});
    state.history=[...merged.values()].sort((a,b)=>a.finishedAt.localeCompare(b.finishedAt));state.settings=data.settings;
    const saved=persist();$('#settings-dialog').close();generate();renderHistory();toast(saved?'バックアップを読み込みました。':'読み込みました。ブラウザに保存できないため、書き出して保管してください。');
  } catch(error){toast(error instanceof SyntaxError?'JSON形式のバックアップを選んでください。':error.message);}
  finally {event.target.value='';}
}
function selectChoice(selector,key,value) {
  $$(`${selector} button`).forEach(b=>{const selected=b.dataset[key]===String(value);b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));});
}

$$('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
window.addEventListener('hashchange',()=>setView(location.hash.slice(1)));
$('#open-settings').onclick=openSettings;$('#edit-goal').onclick=openSettings;
$$('[data-close]').forEach(b=>b.onclick=()=>$('#'+b.dataset.close).close());
$('#settings-form').onsubmit=e=>{e.preventDefault();const f=e.currentTarget;state.settings={goal:f.elements.goal.value,days:Number(f.elements.days.value),experience:f.elements.experience.value,mat:f.elements.mat.checked};persist();$('#settings-dialog').close();generate();toast('目標を更新しました。');};
$$('[data-minutes]').forEach(b=>b.onclick=()=>{minutes=Number(b.dataset.minutes);selectChoice('#time-choices','minutes',minutes);generate();});
$$('[data-mood]').forEach(b=>b.onclick=()=>{mood=b.dataset.mood;selectChoice('#mood-choices','mood',mood);generate();});
$('#no-jump').onchange=generate;$('#generate').onclick=()=>{generate();if(plan){toast('今日のメニューを更新しました。');if(innerWidth<=760)$('#menu-panel').scrollIntoView({block:'start',behavior:'smooth'});}};
$('#start').onclick=startWorkout;$('#resume').onclick=openWorkout;$('#discard').onclick=finishWorkout;
$('#pause-workout').onclick=pauseWorkout;
$('#workout-dialog').addEventListener('cancel',e=>{e.preventDefault();pauseWorkout();});
$('#complete-video').onclick=()=>advance(true);$('#skip-video').onclick=()=>advance(false);
$('#replace-playing').onclick=replacePlaying;$('#finish-early').onclick=finishWorkout;
$('#finish-dialog').addEventListener('cancel',e=>{e.preventDefault();$('#finish-dialog').close();persist();renderOverview();});
$$('[data-feeling]').forEach(b=>b.onclick=()=>{feeling=b.dataset.feeling;selectChoice('#feeling-choices','feeling',feeling);});
$('#save-session').onclick=saveSession;
$('#library-filter').onchange=renderLibrary;
$('#close-preview').onclick=()=>$('#preview-dialog').close();$('#preview-dialog').addEventListener('close',()=>$('#preview-player').replaceChildren());
$('#export').onclick=exportData;$('#export-settings').onclick=exportData;$('#import').onchange=importData;
window.addEventListener('storage',e=>{if(e.key===STORE)warnStorage('別のタブで記録が変更されました。競合を避けるため、このタブを再読み込みしてから続けてください。'),storageAvailable=false;});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)renderOverview();});
selectChoice('#time-choices','minutes',minutes);selectChoice('#mood-choices','mood',mood);
generate();setView(location.hash.slice(1)||'today');
