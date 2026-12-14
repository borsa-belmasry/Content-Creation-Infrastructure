#!/usr/bin/env python3
"""hookscore_ar.py — تقييم هوك بالعربي المصري قبل ما تصوّر.

نسخة عربية من hookscore.py في حزمة youtube-agent-skill (MIT، Jake Schincariol).
الطريقة والخمس خصائص ونفس الأوزان من الأصل. اللي اتغيّر:

  - توكنيزر عربي: بيشيل التشكيل والتطويل، ويوحّد الألف والياء والتاء المربوطة،
    ويحوّل الأرقام الهندية، وبيتعامل مع السوابق (و، ب، ل، ال) الملزوقة في الكلمة.
  - عدّ الأرقام بالحروف كمان (عشرة آلاف، مية، مليون)، مش الأرقام بس.
  - قوائم كلمات عربية للفيلر والكلام المبهم ولعلامات "انت" و"الخسارة" و"السؤال".
  - طول الهوك محسوب على ثواني الكلام، مش على نطاق ثابت للإنجليزي.

    python3 hookscore_ar.py hooks.txt            # هوك في كل سطر، مرتبين
    python3 hookscore_ar.py --hook "نص الهوك"
    python3 hookscore_ar.py --hook "..." --seconds 15 --json

الرقم ده تقدير مش تنبؤ. بيقيس خصائص في الكلام، مش أداء الفيديو. الرقم العالي
مش وعد، والرقم الواطي سبب تبص تاني، وخلاص.
"""
import json, os, re, sys

SECONDS = 15.0          # نافذة الهوك اللي بنقيس عليها
WPM = 2.6               # كلمة في الثانية في الكلام المصري العادي

TASHKEEL = re.compile(r"[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]")
AR_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")

FILLER = {
    "يعني", "بص", "خلينا", "طيب", "اه", "امم", "اممم", "كده", "كدة", "كدا", "بصراحة",
    "الحقيقة", "المهم", "عايز", "اقول", "نقول", "فاهم", "ماشي", "يبقى", "بقى", "برضو",
    "طبعا", "الصراحة", "فيه", "فيها", "حاجة", "حاجات", "بس", "كويس", "جميل", "اول",
    "دلوقتي", "النهاردة", "الفيديو", "فيديو", "القناة", "قناة", "اشترك", "اشتركوا",
}
VAGUE = {
    "رائع", "مذهل", "خطير", "جامد", "ضخم", "كبير", "عظيم", "مهم", "مهمة", "مهمين",
    "افضل", "اقوى", "اقوي", "سر", "اسرار", "مضمون", "مستحيل", "صادم", "غريب",
    "شامل", "كامل", "حقيقي", "مختلف", "غير", "متوقع", "رهيب", "خرافي", "اسطوري",
}
YOU = {
    "انت", "انتي", "انتم", "انتو", "انك", "إنك", "لك", "ليك", "معاك", "عليك", "فيك",
    "منك", "بيك", "عندك", "حياتك", "فلوسك", "شغلك", "دماغك", "نفسك", "لوحدك",
    "بتاعك", "بتاعتك", "مصرياتك", "جيبك", "بيتك", "مستقبلك", "اولادك", "اهلك",
}
YOU_K_EXCLUDE = {"كده", "كدة", "كدا", "كمان", "كذلك", "كله", "كلها", "كلهم", "كتاب", "كلام"}
STAKE = {
    "خسر", "خسارة", "خساير", "تخسر", "بتخسر", "خسرت", "ضيع", "بتضيع", "تضيع", "ضياع",
    "ضايع", "تدفع", "بتدفع", "دفعت", "غالي", "غالية", "بتغلى", "غلا", "الغلاء",
    "تضخم", "بتقل", "قلت", "قيمتها", "خطر", "مخاطرة", "مخاطر", "فشل", "بتفشل",
    "تندم", "ندم", "فاتك", "هتفوتك", "متأخر", "تعبان", "بتتعب", "بتاكل", "بياكل",
    "حرام", "مشكلة", "مشاكل", "غلط", "بتخاف", "خوف", "تخاف", "تزعل", "بتزيد",
    "زادت", "غلا", "بتغلي", "هتخسر",
}
CURIOSITY = {
    "ليه", "لية", "ازاي", "إزاي", "ايه", "إيه", "امتى", "فين", "مين", "كام", "هل", "ليش",
    "السبب", "بسبب", "الفرق", "الحقيقة", "قبل", "لحد", "محدش", "معظم", "اغلب", "أغلب",
    "عكس", "لكن", "لسه", "الا", "إلا", "بدل", "والا",
}
RESOLVED = {"لأن", "لان", "عشان", "يعني", "ببساطة", "باختصار"}
# علامات الهوك المصري: كلام بيوعد بكشف جاي
OPENERS = {"تعالى", "تعال", "هقولك", "اقولك", "أقولك", "استنى", "خليني", "خد", "اسمع", "هحكيلك"}

NUM_WORDS = {
    "واحد", "اتنين", "تنين", "تلاتة", "تلات", "اربعة", "أربعة", "خمسة", "ستة", "سبعة",
    "تمانية", "تسعة", "عشرة", "حداشر", "اتناشر", "عشرين", "تلاتين", "اربعين", "خمسين",
    "مية", "ميتين", "تلاتمية", "الف", "ألف", "آلاف", "مليون", "مليونين", "مليار",
    "نص", "ربع", "تلت", "ضعف", "دبل", "تلاتة",
}
UNITS = {
    "جنيه", "جنية", "جنيهات", "دولار", "في", "المية", "بالمية", "بالمية", "ميه",
    "شهر", "شهور", "سنة", "سنين", "يوم", "ايام", "أيام", "ساعة", "ساعات", "دقيقة",
    "ثانية", "ثواني", "فاصلة", "نقطة", "كيلو", "متر", "مرة", "مرات",
}

def norm(t):
    t = TASHKEEL.sub("", t)
    t = t.replace("\u0640", "")
    t = t.translate(AR_DIGITS)
    t = re.sub("[إأآٱ]", "ا", t)
    t = t.replace("ى", "ي").replace("ة", "ه")
    return t

def tokens(t):
    return re.findall(r"[\u0621-\u064A0-9]+", norm(t).lower())

def stems(w):
    """الكلمة وبداياتها المحتملة: و، ب، ل، ال، وال، بال، كال"""
    out = {w}
    for p in ("وال", "بال", "كال", "لل", "ال", "و", "ب", "ل", "ف"):
        if w.startswith(p) and len(w) > len(p) + 1:
            out.add(w[len(p):])
    return out

def hits(words, table):
    return sum(1 for w in words if stems(w) & table)

def has_you(words):
    n = 0
    for w in words:
        if stems(w) & YOU:
            n += 1
        elif len(w) >= 4 and w.endswith("ك") and w not in YOU_K_EXCLUDE:
            n += 1
    return n

def numbers(t, words):
    digits = len(re.findall(r"\d+(?:[.,]\d+)?", norm(t)))
    named = sum(1 for w in words if stems(w) & NUM_WORDS)
    units = sum(1 for w in words if stems(w) & UNITS)
    pct = len(re.findall(r"(%|\u066a)", t))
    return digits + named + pct, units

def specificity(t, words):
    nums, units = numbers(t, words)
    vague = hits(words, VAGUE)
    filler = hits(words, FILLER)
    s = 30 + nums * 20 + min(2, units) * 8 - vague * 16 - filler * 4
    return max(0, min(100, s))

def address(words):
    n = has_you(words)
    early = 30 if has_you(words[:6]) else 0
    return max(0, min(100, 26 + n * 20 + early))

def stakes(t, words):
    n = hits(words, STAKE)
    nums, _ = numbers(t, words)
    return max(0, min(100, 22 + n * 26 + (14 if nums else 0)))

def curiosity(t, words):
    n = hits(words, CURIOSITY)
    q = 18 if ("؟" in t or "?" in t) else 0
    # في هوك ١٥ ثانية، السؤال اللي بيتفتح وبيتأجل جوابه هو الشغل نفسه،
    # فمفيش خصم لوجود "لأن": الأصل الإنجليزي كان بيخصمه في هوك سطر واحد.
    opened = min(2, hits(words, OPENERS)) * 9
    return max(0, min(100, 24 + n * 17 + q + opened))

def brevity(t, seconds):
    """نطاق الطول اللي بيتقال فعلاً في الثواني دي. القصير مش جريمة، الطويل هو اللي بيسرّب."""
    n = len(tokens(t))
    if n == 0:
        return 0
    target = seconds * WPM
    lo, hi = 0.75 * target, 1.2 * target
    if lo <= n <= hi:
        return 100
    if n < lo:
        return max(40, int(100 - (lo - n) * 6))
    return max(5, int(100 - (n - hi) * 7))

PROPS = ["SPECIFICITY", "ADDRESS", "STAKES", "CURIOSITY", "BREVITY"]

FIX = {
    "SPECIFICITY": "بدّل صفة واحدة برقم أو اسم أو تاريخ، وبالفلوس المصري",
    "ADDRESS": "قول \"انت\" في أول ست كلمات",
    "STAKES": "قول الرقم اللي بيخسره لو فضل زي ما هو",
    "CURIOSITY": "افتح سؤال في أول جملتين واتأخر في جوابه (تعالى أقولك / استنى)، أو سيب سؤال معلق",
    "BREVITY": "خلي الهوك في حدود اللي يتقال في SECONDS ثانية من غير ما تاخد نفس",
}

def score(t, seconds=SECONDS):
    w = tokens(t)
    parts = {
        "SPECIFICITY": specificity(t, w),
        "ADDRESS": address(w),
        "STAKES": stakes(t, w),
        "CURIOSITY": curiosity(t, w),
        "BREVITY": brevity(t, seconds),
    }
    vals = list(parts.values())
    verdict = round(0.6 * (sum(vals) / len(vals)) + 0.4 * min(vals))
    return parts, verdict

def band(v):
    return "STRONG" if v >= 72 else "WORKABLE" if v >= 55 else "WEAK"

def report(t, parts, verdict, seconds):
    print("\n  " + t.strip())
    print("  " + "-" * min(72, max(20, len(t.strip()))))
    for k, v in parts.items():
        print("    %-12s %3d  %s" % (k, v, "#" * (v // 5)))
    print("    %-12s %3d  %s" % ("VERDICT", verdict, band(verdict)))
    low = min(parts, key=parts.get)
    print("    weakest      %s - %s" % (low, FIX[low].replace("SECONDS", str(int(seconds)))))

def main():
    a = sys.argv[1:]
    as_json = "--json" in a
    a = [x for x in a if x != "--json"]
    seconds = float(a[a.index("--seconds") + 1]) if "--seconds" in a else SECONDS
    if "--seconds" in a:
        i = a.index("--seconds"); del a[i:i + 2]
    if "--hook" in a:
        lines = [a[a.index("--hook") + 1]]
    elif a and os.path.exists(a[0]):
        lines = [l for l in open(a[0], encoding="utf-8").read().splitlines() if l.strip()]
    else:
        print(__doc__); sys.exit(1 if not a else 0)
    out = []
    for t in lines:
        parts, verdict = score(t, seconds)
        out.append({"hook": t.strip(), "properties": parts, "verdict": verdict, "band": band(verdict)})
    out.sort(key=lambda r: -r["verdict"])
    if as_json:
        print(json.dumps(out, ensure_ascii=False, indent=1)); return
    for r in out:
        report(r["hook"], r["properties"], r["verdict"], seconds)
    if len(out) > 1:
        print("\n  winner: %s  (%d, %s)\n" % (out[0]["hook"], out[0]["verdict"], out[0]["band"]))

if __name__ == "__main__":
    main()
