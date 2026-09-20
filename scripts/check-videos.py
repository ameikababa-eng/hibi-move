"""Refresh public YouTube metadata. Does not download videos or require API keys."""
import concurrent.futures
import datetime
import json
import pathlib
import re
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
CANDIDATES = [
    ('GfJlOoLGgOs', '飛ばない有酸素', 'cardio', 2, True, False),
    ('oAVnyFHYBYA', '飛ばない有酸素メドレー', 'cardio', 2, True, False),
    ('Oz72LuXIfEs', '朝の全身トレーニング', 'full', 1, True, True),
    ('-xfqjfhC68k', 'スクワット・ランジ', 'lower', 3, False, False),
    ('LViAulL--Bg', '集中・腹筋トレーニング', 'core', 3, True, True),
    ('ir74qkkSHXs', '全身の筋力トレーニング', 'full', 3, False, True),
    ('i8CkJ5j_T1g', '腕の集中トレーニング', 'upper', 3, True, True),
    ('x4UHQaRVc44', '肩まわりのストレッチ', 'stretch', 1, True, True),
    ('ow9feBV8eyA', '朝のやさしいストレッチ', 'stretch', 1, True, True),
    ('8P28gJvASnw', '夜のストレッチ', 'stretch', 1, True, True),
    ('aSrdZ4aNRmg', '背中のストレッチ', 'stretch', 1, True, True),
    ('8Qj_v84ds_Y', '脚とお尻のスクワット', 'lower', 2, False, False),
    ('h-ykkLEyEJ0', '寝たまま脚・お尻トレーニング', 'lower', 2, True, True),
    ('o7TyduzeKDQ', '座ったまま二の腕ダンス', 'upper', 2, True, True),
    ('jnhzbGtJvng', '座ったまま腕・背中トレーニング', 'upper', 2, True, True),
    ('zb4aLamf8z8', '座ってできる腕のエクササイズ', 'upper', 1, True, True),
    ('_kPoSaFFRl4', 'はじめての腹筋トレーニング', 'core', 1, True, True),
    ('Hi3H66lWSnE', '短時間の腹筋トレーニング', 'core', 2, True, True),
    ('fk76MjKY4ew', 'デッドバグで体幹トレーニング', 'core', 1, True, True),
]

def fetch(row):
    ident, label, category, level, no_jump, mat = row
    url = 'https://www.youtube.com/watch?v=' + ident
    request = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    html = urllib.request.urlopen(request, timeout=30).read().decode()
    match = re.search(r'ytInitialPlayerResponse\s*=\s*(\{.*?\});', html)
    if not match:
        raise ValueError('YouTube metadata missing: ' + ident)
    player = json.loads(match.group(1))
    details = player.get('videoDetails', {})
    oembed = json.load(urllib.request.urlopen('https://www.youtube.com/oembed?url=' + url + '&format=json', timeout=30))
    result = dict(id=ident, label=label, category=category, level=level,
                  noJump=no_jump, mat=mat, title=details.get('title', oembed['title']),
                  channel=oembed['author_name'], seconds=int(details['lengthSeconds']),
                  url=url, checkedAt=datetime.date.today().isoformat(),
                  embedProvided=bool(oembed.get('html')),
                  playableInEmbed=player.get('playabilityStatus', {}).get('playableInEmbed'),
                  playbackTested=False,
                  classification='タイトル・公開説明に基づくアプリ内分類。全編の動作確認は未実施。')
    print(ident, result['seconds'], result['title'], 'embed:', result['playableInEmbed'])
    return result

if __name__ == '__main__':
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        videos = list(pool.map(fetch, CANDIDATES))
    (ROOT / 'catalog.js').write_text('export const VIDEOS = ' + json.dumps(videos, ensure_ascii=False, indent=2) + ';\n')
