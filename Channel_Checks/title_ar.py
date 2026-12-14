#!/usr/bin/env python3
"""title_ar.py — فحص العنوان والثامبنيل كحاجة واحدة، بالعربي.

نسخة عربية من title.py في حزمة youtube-agent-skill (MIT، Jake Schincariol).
الطريقة وحدود الطول وقاعدة "الثامبنيل ميكررش كلام العنوان" من الأصل. اللي اتغيّر:

  - توكنيزر عربي وقوائم كلمات عربية للمبهم وللحشو.
  - عدّ الأرقام بالحروف (عشرة آلاف، مية) زي الأرقام.
  - الحروف الكابيتال مش موجودة في العربي، فبدلها بنفحص علامات التعجب
    والحرف المكرر (جداااا) كإشارة صراخ.
  - حدود الطول بالحرف زي الأصل: ٦٠ على الديسكتوب، ٤٠ على الموبايل، ١٠٠ الحد الأقصى.

    python3 title_ar.py --title "..." --thumb "كلمتين"
    python3 title_ar.py titles.txt          # عنوان في كل سطر
    python3 title_ar.py --title "..." --json
"""
import json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hookscore_ar import norm, tokens, stems, NUM_WORDS, UNITS

DESKTOP, MOBILE, HARD = 60, 40, 100

VAGUE = {
    "رائع", "مذهل", "خطير", "جامد", "ضخم", "كبير", "عظيم", "مهم", "مهمة", "مهمين",
    "افضل", "اقوى", "اقوي", "سر", "اسرار", "مضمون", "مستحيل", "صادم", "غريب",
    "شامل", "كامل", "حقيقي", "متوقع", "رهيب", "خرافي", "اسطوري", "مختلف", "غير",
    "حاجات", "حاجة", "كلام", "موضوع", "فيديو",
}
STOP = {
    "في", "من", "علي", "على", "عن", "مع", "اللي", "او", "أو", "و", "ثم", "لكن", "ده",
    "دي", "دا", "هو", "هي", "ان", "انه", "الي", "إلى", "كمان", "برضو", "بعد", "قبل",
    "كل", "بس", "لو", "ما", "لا", "هذا", "هذه", "هو", "انت", "انا",
}

def words(t):
    return tokens(t)

def has_number(t, ws):
    if re.search(r"\d", norm(t)):
        return True
    return any(stems(w) & (NUM_WORDS | UNITS) for w in ws)

def check(title, thumb=None):
    t = title.strip()
    n = len(t)
    issues, good = [], []
    if n > HARD:
        issues.append(("length", "%d حرف — الحد الأقصى في يوتيوب %d" % (n, HARD)))
    elif n > DESKTOP:
        issues.append(("length", "%d حرف — بحث الديسكتوب بيقطع عند %d" % (n, DESKTOP)))
    else:
        good.append("%d حرف، جوه حد الديسكتوب" % n)
    if n > MOBILE:
        head = t[:MOBILE].rsplit(" ", 1)[0]
        issues.append(("mobile", "الموبايل بيوري حوالي \"%s...\" — اتأكد إن الموضوع لسه باين" % head))
    bang = t.count("!") + t.count("!")
    elong = len(re.findall(r"([\u0621-\u064A])\1{2,}", t))
    if bang > 1 or elong:
        issues.append(("shouting", "تعجب زيادة أو حرف مكرر — بيقرا كسبام"))
    v = [w for w in words(t) if stems(w) & VAGUE]
    if v:
        issues.append(("vague", "%s — بدلها برقم أو اسم أو تاريخ" % "، ".join(sorted(set(v)))))
        if len(v) > 1:
            issues.append(("vague+", "أكتر من كلمة مبهمة في عنوان واحد"))
    if has_number(t, words(t)):
        good.append("فيها رقم أو مبلغ")
    else:
        issues.append(("no-number", "مفيش رقم ولا تاريخ — أسهل إصلاح واحد"))
    if t.strip().endswith(("؟", "?")):
        good.append("سؤال مفتوح في العنوان")
    front = [w for w in words(t)[:3] if w not in STOP]
    if not front:
        issues.append(("front-load", "أول تلات كلمات كلهم حشو — قدم الموضوع"))
    if thumb:
        tw = {w for w in words(t) if w not in STOP}
        hw = {w for w in words(thumb) if w not in STOP}
        shared = {w for w in (tw & hw)}
        if shared:
            issues.append(("duplicate", "الثامبنيل بيكرر كلام العنوان: %s — الثامبنيل يقول اللي العنوان ميقولوش" % "، ".join(sorted(shared))))
        else:
            good.append("الثامبنيل والعنوان بكلام مختلف")
        if len(words(thumb)) > 3:
            issues.append(("thumb-length", "%d كلمة على الثامبنيل — تلاتة هي السقف على حجم الفيد" % len(words(thumb))))
    score = max(0, min(100, 100 - 14 * len(issues) + 4 * len(good)))
    return {"title": t, "chars": n, "score": score, "issues": issues, "good": good}

def show(r):
    print("\n  \"%s\"" % r["title"])
    print("  %d حرف   النتيجة %d/100" % (r["chars"], r["score"]))
    for k, m in r["issues"]:
        print("    x  %-12s %s" % (k, m))
    for m in r["good"]:
        print("    ok              %s" % m)

def main():
    a = sys.argv[1:]
    as_json = "--json" in a
    a = [x for x in a if x != "--json"]
    thumb = a[a.index("--thumb") + 1] if "--thumb" in a else None
    if thumb:
        i = a.index("--thumb"); del a[i:i + 2]
    if "--title" in a:
        rows = [check(a[a.index("--title") + 1], thumb)]
    elif a and os.path.exists(a[0]):
        rows = [check(l, thumb) for l in open(a[0], encoding="utf-8").read().splitlines() if l.strip()]
    else:
        print(__doc__); sys.exit(1)
    rows.sort(key=lambda r: -r["score"])
    if as_json:
        print(json.dumps(rows, ensure_ascii=False, indent=1)); return
    for r in rows:
        show(r)
    print()

if __name__ == "__main__":
    main()
