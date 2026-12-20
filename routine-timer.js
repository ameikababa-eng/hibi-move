(()=>{
const key='hibi-routine-timer-v1';let timer={startedAt:null,elapsed:0},available=true;
try{const saved=JSON.parse(localStorage.getItem(key)||'null');if(saved&&Number.isFinite(saved.elapsed)&&saved.elapsed>=0&&(saved.startedAt===null||Number.isFinite(saved.startedAt)))timer=saved;}catch{available=false;}
const box=document.createElement('section');box.className='routine-timer';box.innerHTML='<span>今日のトレーニング時間</span><output aria-label="経過時間">00:00</output><button type="button" class="primary">開始</button><p class="timer-status" role="status"></p>';document.querySelector('.routine-tabs').after(box);
const output=box.querySelector('output'),button=box.querySelector('button');
const duration=()=>Math.max(0,Math.floor((timer.elapsed+(timer.startedAt===null?0:Date.now()-timer.startedAt))/1000));
const format=s=>`${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
function persist(){try{localStorage.setItem(key,JSON.stringify(timer));}catch{box.querySelector('p').textContent='タイマーを端末に保存できません。';}}
function update(){output.textContent=format(duration());button.textContent=timer.startedAt===null?(timer.elapsed?'再開':'開始'):'一時停止';}
button.onclick=()=>{if(timer.startedAt===null)timer.startedAt=Date.now();else{timer.elapsed+=Date.now()-timer.startedAt;timer.startedAt=null;}persist();update();};
window.routineTiming={snapshot:()=>({durationSeconds:duration(),startedAt:timer.startedAt===null?null:new Date(timer.startedAt).toISOString()}),finish:()=>{timer={elapsed:0,startedAt:null};persist();update();box.querySelector('p').textContent='運動時間を記録しました。';}};
setInterval(update,500);update();if(!available)box.querySelector('p').textContent='タイマーの再開情報を読み込めませんでした。';
})();
