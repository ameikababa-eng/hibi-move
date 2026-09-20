import test from 'node:test';
import assert from 'node:assert/strict';
import { VIDEOS } from '../catalog.js';
import { DEFAULT_SETTINGS, eligibleVideos, makePlan, replacementFor, themeFor, weekStats, validateBackup } from '../core.js';

test('all proposed combinations respect hard constraints and have truthful totals',()=>{
  for(const experience of ['beginner','regular'])for(const mat of [true,false])for(const mood of ['light','normal','energetic'])for(const noJump of [true,false])for(const minutes of [5,10,15,20,30])for(const theme of ['full','lower','upper','core','cardio','stretch']){
    const settings={...DEFAULT_SETTINGS,experience,mat};
    const plan=makePlan({videos:VIDEOS,settings,history:[],mood,noJump,minutes,theme});
    if(!plan)continue;
    const eligible=new Set(eligibleVideos(VIDEOS,settings,mood,noJump).map(v=>v.id));
    assert.ok(plan.items.every(v=>eligible.has(v.id)));
    assert.equal(new Set(plan.items.map(v=>v.id)).size,plan.items.length);
    assert.equal(plan.seconds,plan.items.reduce((n,v)=>n+v.seconds,0));
    if(plan.theme==='stretch')assert.ok(plan.items.every(v=>v.category==='stretch'));
  }
});
test('time solver prefers exact fit, then unseen videos for near ties',()=>{
  const v=(id,seconds)=>({id,seconds,category:'full',level:1,noJump:true,mat:false,embedProvided:true});
  const videos=[v('aaaaaaaaaaa',300),v('bbbbbbbbbbb',600),v('ccccccccccc',600)];
  const plan=makePlan({videos,settings:DEFAULT_SETTINGS,history:[{videos:[{id:'bbbbbbbbbbb'}]}],minutes:15,theme:'full'});
  assert.equal(plan.seconds,900);assert.deepEqual(plan.items.map(v=>v.id),['aaaaaaaaaaa','ccccccccccc']);
});
test('blocked and already selected videos cannot be replacements',()=>{
  const settings={...DEFAULT_SETTINGS,experience:'regular'};
  const current=VIDEOS.find(v=>v.category==='stretch');
  const blocked=VIDEOS.filter(v=>v.id!==current.id).map(v=>v.id);
  assert.equal(replacementFor({videos:VIDEOS,current,items:[current],settings,mood:'normal',noJump:true,blocked,history:[]}),null);
});
test('weekly progress counts unique dates and handles month boundaries',()=>{
  const history=[{date:'2026-08-31',seconds:300},{date:'2026-08-31',seconds:200},{date:'2026-09-01',seconds:400},{date:'2026-08-30',seconds:900}];
  const result=weekStats(history,new Date(2026,8,1,12));assert.equal(result.days,2);assert.equal(result.seconds,900);assert.equal(result.dates[0],'2026-08-31');
});
test('recent hard feedback changes next focus to lighter movement',()=>{
  assert.equal(themeFor(DEFAULT_SETTINGS,[{finishedAt:'2026-09-19T10:00:00Z',feeling:'hard',seconds:300}], 'normal',new Date('2026-09-19T11:00:00Z')).theme,'stretch');
});
test('backup rejects corrupted totals and duplicate record ids',()=>{
  const h={id:'one',date:'2026-09-19',finishedAt:'2026-09-19T10:00:00Z',theme:'full',feeling:'good',videos:[{id:VIDEOS[0].id,label:'test',seconds:300}],seconds:300};
  const backup={version:1,settings:DEFAULT_SETTINGS,history:[h]};assert.equal(validateBackup(backup),backup);
  assert.throws(()=>validateBackup({...backup,history:[{...h,seconds:301}]}));
  assert.throws(()=>validateBackup({...backup,history:[h,h]}));
});
