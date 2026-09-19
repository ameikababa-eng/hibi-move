export const DEFAULT_SETTINGS = { goal: 'habit', days: 3, experience: 'beginner', mat: true };
export const GOALS = { habit: '運動を習慣に', stamina: '体力をつける', strength: '筋力をつける', mobility: '柔軟性を高める' };
export const THEMES = { full: '全身を動かす日', cardio: 'リズムよく動く日', lower: '脚とお尻を鍛える日', upper: '上半身を鍛える日', core: '体幹を鍛える日', stretch: 'ゆっくり整える日' };
export const CATEGORY = { full: '全身', cardio: '有酸素', lower: '下半身', upper: '上半身', core: '体幹', stretch: 'ストレッチ' };
export const FEELINGS = { easy: '余裕があった', good: 'ちょうどよかった', hard: 'きつかった' };

export function localDay(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}
export function weekDays(now = new Date()) {
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); return localDay(d); });
}
export function weekStats(history, now = new Date()) {
  const dates = weekDays(now);
  const sessions = history.filter(h => dates.includes(h.date) && h.seconds > 0);
  return { dates, days: new Set(sessions.map(h => h.date)).size, seconds: sessions.reduce((s, h) => s + h.seconds, 0), sessions };
}
export function themeFor(settings, history, mood, now = new Date()) {
  const last = [...history].filter(h => h.seconds > 0).sort((a,b) => b.finishedAt.localeCompare(a.finishedAt))[0];
  const recentHard = last?.feeling === 'hard' && (now - new Date(last.finishedAt)) < 48 * 3600e3;
  if (mood === 'light' || settings.goal === 'mobility' || recentHard) return { theme: 'stretch', reason: recentHard ? '前回はきつめだったので、今日は軽めの提案です。' : '今日は気持ちよく体を伸ばしましょう。' };
  const cycles = { habit: ['full', 'cardio', 'stretch'], stamina: ['cardio', 'full', 'stretch'], strength: ['lower', 'upper', 'core', 'stretch'] };
  const cycle = cycles[settings.goal] || cycles.habit;
  const count = new Set(history.filter(h => h.seconds > 0).map(h => h.date)).size;
  let theme = cycle[count % cycle.length];
  if (last?.theme === theme && last.date === localDay(now)) theme = 'stretch';
  return { theme, reason: history.length ? 'これまでの記録に合わせて、部位と動きをローテーション。' : 'まずは無理のないペースで、最初の1回から。' };
}
export function eligibleVideos(videos, settings, mood, noJump, blocked = []) {
  const maxLevel = mood === 'light' ? 1 : settings.experience === 'beginner' ? 2 : mood === 'energetic' ? 3 : 2;
  return videos.filter(v => v.embedProvided && v.playableInEmbed !== false && v.level <= maxLevel && (!noJump || v.noJump) && (settings.mat || !v.mat) && !blocked.includes(v.id));
}
export function makePlan({ videos, settings, history, mood = 'normal', noJump = true, minutes = 15, theme, blocked = [], variant = 0 }) {
  const pool = eligibleVideos(videos, settings, mood, noJump, blocked);
  const recent = new Set(history.slice(-3).flatMap(h => h.videos.map(v => v.id)));
  const target = minutes * 60;
  let best = null;
  function consider(items) {
    if (!items.length) return;
    if (theme === 'stretch' && items.some(v => v.category !== 'stretch')) return;
    if (theme !== 'stretch' && !items.some(v => v.category !== 'stretch')) return;
    const seconds = items.reduce((n,v) => n + v.seconds, 0);
    // Time fit dominates. Variety and theme break near-ties, without relaxing hard filters.
    const difference = Math.abs(seconds - target);
    const match = items.some(v => v.category === theme);
    if (pool.some(v => v.category === theme) && !match) return;
    if (theme !== 'stretch' && items.filter(v => v.category === 'stretch').length > 1) return;
    const fullFallback = items.some(v => v.category === 'full');
    const repeats = items.filter(v => recent.has(v.id)).length;
    const noise = items.reduce((n,v) => n + ((v.id.charCodeAt(0) * (variant + 1) + variant * 37) % 47), 0);
    const score = difference + (seconds > target ? 35 : 0) + repeats * 95 + (match ? 0 : fullFallback ? 65 : 150) + Math.max(0,items.length - 3) * 40 - noise;
    if (!best || score < best.score) best = { items: [...items], seconds, score, matchesTheme: match };
  }
  function visit(start, items) {
    consider(items);
    if (items.length === 4) return;
    for (let i = start; i < pool.length; i++) visit(i + 1, [...items, pool[i]]);
  }
  visit(0, []);
  if (!best && theme !== 'stretch') {
    const fallback = makePlan({ videos, settings, history, mood, noJump, minutes, theme: 'stretch', blocked, variant });
    return fallback ? { ...fallback, fallback: true, theme: 'stretch' } : null;
  }
  if (!best) return null;
  best.items.sort((a,b) => Number(a.category === 'stretch') - Number(b.category === 'stretch'));
  return { ...best, theme, fallback: !best.matchesTheme, difference: best.seconds - target };
}
export function replacementFor({ videos, current, items, settings, mood, noJump, blocked = [], history }) {
  const recent = new Set(history.slice(-3).flatMap(h => h.videos.map(v => v.id)));
  return eligibleVideos(videos, settings, mood, noJump, blocked)
    .filter(v => !items.some(item => item.id === v.id) && (current.category === 'stretch' ? v.category === 'stretch' : v.category !== 'stretch'))
    .sort((a,b) => (Math.abs(a.seconds-current.seconds) + (a.category===current.category?0:180) + (recent.has(a.id)?90:0)) - (Math.abs(b.seconds-current.seconds) + (b.category===current.category?0:180) + (recent.has(b.id)?90:0)))[0] || null;
}
export function formatDuration(seconds) {
  return `${Math.floor(seconds / 60)}分${seconds % 60 ? `${seconds % 60}秒` : ''}`;
}
export function validateBackup(data) {
  if (!data || data.version !== 1 || !data.settings || !Array.isArray(data.history) || data.history.length > 10000) throw new Error('対応するバックアップファイルではありません。');
  const s = data.settings;
  if (!Object.hasOwn(GOALS,s.goal) || ![2,3,4,5].includes(s.days) || !['beginner','regular'].includes(s.experience) || typeof s.mat !== 'boolean') throw new Error('目標設定を読み取れませんでした。');
  const ids = new Set();
  for (const h of data.history) {
    if (!h || typeof h.id !== 'string' || ids.has(h.id) || !/^\d{4}-\d{2}-\d{2}$/.test(h.date) || !Number.isFinite(Date.parse(h.finishedAt)) || !Object.hasOwn(THEMES,h.theme) || !Object.hasOwn(FEELINGS,h.feeling) || !Array.isArray(h.videos) || !h.videos.length || h.videos.length>20) throw new Error('運動記録の形式が正しくありません。');
    ids.add(h.id);
    let total = 0;
    for (const v of h.videos) {
      if (!v || !/^[\w-]{11}$/.test(v.id) || typeof v.label !== 'string' || v.label.length>200 || !Number.isInteger(v.seconds) || v.seconds<1 || v.seconds>14400) throw new Error('動画記録の形式が正しくありません。');
      total += v.seconds;
    }
    if (h.seconds !== total) throw new Error('記録時間が一致しません。');
  }
  return data;
}
