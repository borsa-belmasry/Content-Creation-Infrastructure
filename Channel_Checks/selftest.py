#!/usr/bin/env python3
"""selftest.py — بيتأكد إن المقياس العربي بيتحرك مع الجودة، مش واقف على أرقام ثابتة.

    python3 selftest.py
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import hookscore_ar as H
import title_ar as T

def main():
    data = json.load(open(os.path.join(HERE, "tests", "examples_ar.json"), encoding="utf-8"))
    rows = []
    for c in data["hooks"]:
        parts, v = H.score(c["text"], c.get("seconds", 15))
        rows.append((c["id"], c["label"], v, parts, c["source"]))
    print("\n  %-12s %-5s %7s  %s" % ("case", "label", "score", "properties"))
    for cid, lab, v, parts, _ in rows:
        print("  %-12s %-5s %7d  %s" % (cid, lab, v, " ".join("%s=%d" % (k[:4], parts[k]) for k in H.PROPS)))
    good = [v for _, lab, v, _, _ in rows if lab == "good"]
    bad = [v for _, lab, v, _, _ in rows if lab == "bad"]
    print("\n  good: %s   bad: %s" % (good, bad))
    assert min(good) >= 55, "هوك حقيقي طلع تحت ٥٥: %s" % good
    assert max(bad) <= 45, "هوك ضعيف طلع فوق ٤٥: %s" % bad
    assert min(good) - max(bad) >= 20, "الفارق بين الحقيقي والضعيف أقل من ٢٠ نقطة"
    for p in H.PROPS:
        vals = {r[3][p] for r in rows}
        assert len(vals) >= 3, "الخاصية %s واقفة على قيم ثابتة: %s" % (p, vals)
        print("  %-12s قيم مختلفة: %d" % (p, len(vals)))
    trows = []
    for c in data["titles"]:
        r = T.check(c["title"], c.get("thumb"))
        trows.append((c["id"], c["label"], r["score"], len(r["issues"])))
    print("\n  %-12s %-5s %7s %6s" % ("title case", "label", "score", "issues"))
    for cid, lab, s, n in trows:
        print("  %-12s %-5s %7d %6d" % (cid, lab, s, n))
    tg = [s for _, lab, s, _ in trows if lab == "good"]
    tb = [s for _, lab, s, _ in trows if lab == "bad"]
    assert min(tg) > max(tb), "عنوان حقيقي مش أعلى من عنوان ضعيف"
    print("\n  ok — كل الفحوصات عدت\n")

if __name__ == "__main__":
    main()
