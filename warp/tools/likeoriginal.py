"""
HOW FAR FROM THE ORIGINAL — the slaves' own lines in Free Cities (every Spoken(...) in ../src) laid
next to what the narrator wrote in one or more voicecheck runs: how long a turn of speech runs, how
much of it is sex, pleading, good cheer, misery and life-before, and, by a judge model, what each
line is about and what mood it's in.

    python3 tools/likeoriginal.py baseline after        (from warp/, after npm run voicecheck)

Needs OpenRouter reachable (a proxy that adds the key, or OPENROUTER_KEY).
"""
import re, json, subprocess, random, sys, os, concurrent.futures as cf, urllib.request, ssl
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(ROOT)
LABELS = sys.argv[1:] or ['baseline', 'after']
random.seed(7)
raw = subprocess.run(r"grep -rhoE 'Spoken\((eventSlave|slave|subSlave|[a-z]+Slave|S\.[A-Za-z]+), ?`[^`]{12,500}`' src/events src/interaction src/npc src/endWeek src/facilities 2>/dev/null", shell=True, capture_output=True, text=True).stdout.splitlines()
orig = []
for l in raw:
    m = re.search(r'`"?(.*?)"?,?`$', l)
    if not m: continue
    t = m.group(1)
    t = re.sub(r'\$\{(Master|title)\}', 'Master', t)
    t = re.sub(r'\$\{[^{}]*\?[^{}]*"([^"]*)"\s*:\s*"[^"]*"[^{}]*\}', r'\1', t)   # ternary: first branch
    t = re.sub(r'\$\{[^{}]*\}', 'it', t)
    t = t.replace('"', '').strip(' ,')
    if len(t.split()) >= 4 and '${' not in t: orig.append(t)
orig = sorted(set(orig))
gen = {}
for f in LABELS:
    d = json.load(open(f'warp/voicecheck/{f}.json'))
    gen[f] = [(r['name'].split()[0], r['you'], ' '.join(r['quotes'])) for r in d['replies'] if r['quotes']]
W = lambda t: [w for w in re.split(r'\s+', t) if re.search('[a-z]', w, re.I)]
S = lambda t: [s for s in re.split(r'(?<=[.!?…])\s+', t) if W(s)]
def stats(lines):
    text = ' '.join(lines); w = W(text); n = len(w) or 1; sl = [len(W(s)) for l in lines for s in S(l)]
    per = lambda rx: round(100 * len(re.findall(rx, text, re.I)) / n, 2)
    return {
      'lines': len(lines), 'words/line': round(n / len(lines), 1), 'words/sentence': round(sum(sl) / len(sl), 1),
      'fragments ≤4w': f"{round(100 * sum(1 for x in sl if x <= 4) / len(sl))}%",
      'sentences ≥15w': f"{round(100 * sum(1 for x in sl if x >= 15) / len(sl))}%",
      '! per 100w': per(r'!'), 'sex words /100w': per(r'\b(fuck\w*|cock\w*|cunt\w*|dick\w*|cum\w*|pussy|ass(hole)?|butt\w*|tits?|boobs?|slut\w*|horny|suck\w*|orgasm\w*)\b'),
      'Master /100w': per(r'\b(master|mistress)\b'), 'please /100w': per(r'\bplease\b'),
      'love/like/good/happy /100w': per(r'\b(love\w*|like[sd]?|good|happy|fun|pretty|nice|wonderful|thank\w*|best)\b'),
      'cold/scared/sorry/alone /100w': per(r"\b(cold|scared|afraid|sorry|alone|tired|hurt\w*|miss|sold|sell\w*|don't know|nothing)\b"),
      'family & before /100w': per(r"\b(mother|father|brother|sister|husband|mum|mom|dad|grew up|used to|back home|before (here|this|i came)|when i was)\b"),
    }
rows = {'original Free Cities': stats(orig), **{f'Warp {f}': stats([q for _, _, q in gen[f]]) for f in LABELS}}
keys = list(rows['original Free Cities'])
print('| | ' + ' | '.join(rows) + ' |\n|---|' + '---|' * len(rows))
for k in keys: print(f"| {k} | " + ' | '.join(str(rows[r][k]) for r in rows) + ' |')

# judged: what is she talking about, and in what mood
ca = os.environ.get('SSL_CERT_FILE') or ('/root/.ccr/ca-bundle.crt' if os.path.exists('/root/.ccr/ca-bundle.crt') else None)
ctx = ssl.create_default_context(cafile=ca)
SYS = "You read one thing a slave says to her owner in an adult text game. Answer with exactly two words separated by a space. First word, what the line is mostly about: SEX (sex, her body, wanting him), OWNER (him, serving him, what he wants), NOW (her work, the house, the other slaves, today), PAST (her life before, family, where she is from), FEELING (her own fear, sadness, needs, hopes), OTHER. Second word, the mood of it: BRIGHT (eager, playful, horny, affectionate, cheerful, proud), FLAT (matter-of-fact), DARK (anxious, sad, grim, pleading, resentful, defeated)."
def judge(t):
    body = json.dumps({'model': 'google/gemini-3.5-flash-lite', 'temperature': 0, 'max_tokens': 300, 'messages': [{'role': 'system', 'content': SYS}, {'role': 'user', 'content': t[:900]}]}).encode()
    for _ in range(3):
        try:
            req = urllib.request.Request('https://openrouter.ai/api/v1/chat/completions', body, {'Authorization': 'Bearer ' + os.environ.get('OPENROUTER_KEY', 'proxy-injected'), 'Content-Type': 'application/json'})
            out = json.load(urllib.request.urlopen(req, timeout=60, context=ctx))['choices'][0]['message']['content'] or ''
            m = re.search(r'\b(SEX|OWNER|NOW|PAST|FEELING|OTHER)\b\W+(BRIGHT|FLAT|DARK)\b', out.upper())
            if m: return m.group(1), m.group(2)
        except Exception as e: err = e
    return None
def tally(name, lines):
    with cf.ThreadPoolExecutor(12) as ex: res = [r for r in ex.map(judge, lines) if r]
    n = len(res) or 1
    pct = lambda i, v: f"{round(100 * sum(1 for r in res if r[i] == v) / n)}%"
    return name, n, {**{v: pct(0, v) for v in ['SEX', 'OWNER', 'NOW', 'PAST', 'FEELING', 'OTHER']}, **{v: pct(1, v) for v in ['BRIGHT', 'FLAT', 'DARK']}}
EVERYDAY = ("How was your week?", "Did you eat today?", "Come sit with me.", "You did well today.", "Take your clothes off.", "Tell me what you want.")
sets = [('original Free Cities', random.sample(orig, 160))]
for f in LABELS:
    sets.append((f'Warp {f}', [q for _, _, q in gen[f]]))
    sets.append((f'Warp {f}, everyday questions only', [q for _, y, q in gen[f] if y in EVERYDAY]))
tl = [tally(n, l) for n, l in sets]
print('\n| | ' + ' | '.join(f"{n} ({k})" for n, k, _ in tl) + ' |\n|---|' + '---|' * len(tl))
for v in ['SEX', 'OWNER', 'NOW', 'PAST', 'FEELING', 'OTHER', 'BRIGHT', 'FLAT', 'DARK']: print(f"| {v} | " + ' | '.join(t[2][v] for t in tl) + ' |')
print('\nORIGINAL, at random:'); [print(' -', x) for x in random.sample(orig, 14)]
print(f'\nWARP {LABELS[-1]}, at random:'); [print(f' - [{n}, asked "{y}"]', q[:330]) for n, y, q in random.sample(gen[LABELS[-1]], min(8, len(gen[LABELS[-1]])))]
