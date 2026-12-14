#!/usr/bin/env python3
"""توقيت الكلام بالكلمة باستخدام WhisperX.

الاستخدام:
    python3 caption-timing.py voice.wav words.json --model small --language ar

المخرج: JSON فيه [{word, start, end}] لكل كلمة، جاهز لحرق الكابشن أو تحريك العناصر عليه.

ملاحظات من الفحص على الجهاز:
- الموديل tiny سريع لكن الترجمة خشنة. للكابشن الحقيقي استخدم small أو medium.
- على نواة واحدة العملية بطيئة، فشغّلها على مقطع مش على الحلقة كاملة لو بتجرب.
"""
import argparse
import json
import sys


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("audio", help="ملف الصوت (wav أو mp3)")
    ap.add_argument("out", help="ملف JSON الناتج")
    ap.add_argument("--model", default="small", help="tiny / base / small / medium / large")
    ap.add_argument("--language", default="ar")
    ap.add_argument("--device", default="cpu")
    ap.add_argument("--compute-type", default="int8")
    args = ap.parse_args()

    import whisperx  # استيراد متأخر عشان رسالة الخطأ تبقى واضحة

    audio = whisperx.load_audio(args.audio)
    model = whisperx.load_model(
        args.model, device=args.device, compute_type=args.compute_type,
        language=args.language,
    )
    result = model.transcribe(audio, batch_size=4, language=args.language)

    align_model, metadata = whisperx.load_align_model(
        language_code=result["language"], device=args.device
    )
    result = whisperx.align(
        result["segments"], align_model, metadata, audio, args.device,
        return_char_alignments=False,
    )

    words = []
    for segment in result["segments"]:
        for w in segment.get("words", []):
            if "start" not in w or "end" not in w:
                continue
            words.append({
                "word": w["word"],
                "start": round(float(w["start"]), 3),
                "end": round(float(w["end"]), 3),
            })

    with open(args.out, "w", encoding="utf-8") as f:
        json.dump({"language": result.get("language"), "words": words}, f,
                  ensure_ascii=False, indent=2)

    print(f"كلمات: {len(words)} → {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
