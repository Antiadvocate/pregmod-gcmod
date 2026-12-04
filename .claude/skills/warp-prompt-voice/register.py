#!/usr/bin/env python3
"""How a piece of prompt text reads, measured against the original Free Cities prose.

Usage:
  register.py --diff [BASE]     every string literal added under warp/src since BASE (default origin/main)
  register.py --file PATH       every string literal in one file
  register.py --text "..."      one passage
  register.py --baseline        the original game's event prose, for comparison

A model continues the register it reads. Text the narrator sees that is written in clipped,
precise, rule-sheet sentences comes back as clipped, precise, quippy prose. This flags it.
"""
import re, subprocess, sys, statistics, glob, os

ROOT = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True).stdout.strip() or "."

def sentences(text):
    text = re.sub(r"\$\{[^}]*\}", "X", text)          # template holes count as one word
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"(?m)^\s*##[^\n]*$", " ", text)                     # headings are labels, not prose
    text = re.sub(r"(?:^|(?<=\s))[A-Z][A-Z' ,()/-]{3,}[.:]\s", " ", text)  # "STANDING ORDERS." / "FEAR OF THE OWNER." labels
    text = re.sub(r"\s+", " ", text).strip()
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z\"'(])", text)
    return [p for p in parts if re.search(r"[A-Za-z]{2}", p)]

def words(s): return len(re.findall(r"[A-Za-z0-9'¤$-]+", s))

NEG = re.compile(r"\b(never|don't|do not|doesn't|no one|nobody|avoid|not allowed)\b", re.I)
SHOUT = re.compile(r"\b[A-Z]{4,}(?:\s+[A-Z]{3,}){2,}\b")
APHORISM = re.compile(r"(?:^|\. )([A-Z][^.]{0,40}\.)\s*$")

def measure(text):
    ss = sentences(text)
    if not ss: return None
    lens = [words(s) for s in ss]
    return {
        "sentences": len(ss),
        "words": sum(lens),
        "mean": round(statistics.mean(lens), 1),
        "short": round(sum(1 for n in lens if n <= 6) / len(lens), 2),
        "neg": len(NEG.findall(text)),
        "shout": len(SHOUT.findall(re.sub(r"##[^\n]*", "", text))),
        "colons": text.count(":"),
        "ends_short": bool(lens and lens[-1] <= 6 and len(lens) > 1),
    }

def verdict(m):
    flags = []
    if m["sentences"] >= 2 and m["mean"] < 15: flags.append(f"sentences average {m['mean']} words (Free Cities runs about 20)")
    if m["sentences"] >= 3 and m["short"] > 0.25: flags.append(f"{int(m['short']*100)}% of sentences are 6 words or fewer")
    if m["neg"] >= 3 and m["neg"] * 100 / max(1, m["words"]) > 2: flags.append(f"{m['neg']} don't/never clauses in {m['words']} words; say what happens instead")
    if m["ends_short"]: flags.append("ends on a short punchy line (the aphorism the narrator copies)")
    return flags

def _template(src, i):
    """Read a template literal starting after its opening backtick. Returns (text, end). Holes
    become X, and the literal text of any template nested inside a hole is kept too, since the
    model reads that as well."""
    out, n = [], len(src)
    while i < n:
        c = src[i]
        if c == "\\": out.append(src[i:i + 2]); i += 2; continue
        if c == "`": return "".join(out), i + 1
        if c == "$" and src.startswith("${", i):
            depth, j, inner = 1, i + 2, []
            while j < n and depth:
                if src[j] == "`":
                    txt, j = _template(src, j + 1); inner.append(txt); continue
                if src[j] in "'\"":
                    q = src[j]; k = j + 1
                    while k < n and src[k] != q and src[k] != "\n": k += 2 if src[k] == "\\" else 1
                    s = src[j + 1:k]
                    if len(s) > 30 and " " in s: inner.append(s)
                    j = k + 1; continue
                depth += src[j] == "{"; depth -= src[j] == "}"; j += 1
            out.append(" ".join(x for x in inner if x.strip()) or "X"); i = j; continue
        out.append(c); i += 1
    return "".join(out), n

def literals(src):
    for s, _, _ in spans(src): yield s

def spans(src):
    """Every prose-sized string literal in a source file, with where it starts and ends."""
    i, n = 0, len(src)
    while i < n:
        c = src[i]
        if c == "/" and src.startswith("//", i): i = src.find("\n", i); i = n if i < 0 else i; continue
        if c == "/" and src.startswith("/*", i): i = src.find("*/", i); i = n if i < 0 else i + 2; continue
        if c == "`":
            start = i
            s, i = _template(src, i + 1)
            if len(re.sub(r"\bX\b", "", s)) >= 80 and " " in s: yield s, start, i
            continue
        if c in "\"'":
            k = i + 1
            while k < n and src[k] != c and src[k] != "\n": k += 2 if src[k] == "\\" else 1
            s = src[i + 1:k]
            if c == '"' and len(s) >= 80 and " " in s: yield s, i, k
            i = k + 1; continue
        i += 1

def report(label, text):
    m = measure(text)
    if not m: return 0
    f = verdict(m)
    head = text.strip().replace("\n", " ")[:110]
    print(f"{'FLAG' if f else 'ok  '} {label}: mean {m['mean']} w/sentence, {int(m['short']*100)}% short | {head}")
    for x in f: print(f"       - {x}")
    return 1 if f else 0

def main(a):
    if not a or a[0] in ("-h", "--help"): print(__doc__); return 0
    bad = 0
    if a[0] == "--text":
        bad += report("text", " ".join(a[1:]))
    elif a[0] == "--file":
        for s in literals(open(a[1]).read()): bad += report(os.path.basename(a[1]), s)
    elif a[0] == "--baseline":
        lens, texts = [], []
        for f in glob.glob(os.path.join(ROOT, "src/events/**/*.js"), recursive=True)[:400]:
            for s in re.findall(r"r\.push\(`([^`]{200,})`", open(f, errors="ignore").read()):
                texts.append(s)
        allm = [measure(t) for t in texts]; allm = [m for m in allm if m]
        print(f"{len(allm)} passages of original event prose: mean {round(statistics.mean(m['mean'] for m in allm),1)} words a sentence, "
              f"{int(100*statistics.mean(m['short'] for m in allm))}% of sentences 6 words or fewer")
    elif a[0] == "--diff":
        base = a[1] if len(a) > 1 else "origin/main"
        diff = subprocess.run(["git", "diff", "-U0", base, "--", "warp/src", "warp/tools"], cwd=ROOT, capture_output=True, text=True).stdout
        changed, cur = {}, None
        for line in diff.splitlines():
            if line.startswith("+++ "): cur = None if line.endswith("/dev/null") else line[6:]
            elif line.startswith("@@") and cur:
                m = re.search(r"\+(\d+)(?:,(\d+))?", line)
                start, count = int(m.group(1)), int(m.group(2) or 1)
                if count: changed.setdefault(cur, []).append((start, start + count - 1))
        for f, ranges in changed.items():
            path = os.path.join(ROOT, f)
            if not os.path.exists(path) or not re.search(r"\.(ts|tsx|js)$", f): continue
            src = open(path, encoding="utf-8", errors="ignore").read()
            starts = [0] + [k + 1 for k, ch in enumerate(src) if ch == "\n"]
            line_of = lambda pos: next((ln for ln in range(len(starts), 0, -1) if starts[ln - 1] <= pos), 1)
            for s, a0, a1 in spans(src):
                l0, l1 = line_of(a0), line_of(a1)
                if any(l0 <= r1 and r0 <= l1 for r0, r1 in ranges): bad += report(f"{f}:{l0}", s)
    print(f"\n{bad} flagged")
    return 1 if bad else 0

sys.exit(main(sys.argv[1:]))
