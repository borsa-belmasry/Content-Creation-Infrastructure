#!/usr/bin/env bash
# توليد تعليق صوتي سطر سطر + تطبيع المستوى.
#
# الاستخدام:
#   ./voiceover-pipeline.sh script.txt out_dir
#
# كل سطر في script.txt بيتحول ملف mp3 لوحده، وبعدين بيتدمجوا ويتطبّعوا.
# السبب: خدمة edge-tts بتحدّ الطلبات، فلو سطر فشل بنعيده لوحده بدل ما نعمل الملف كله من الأول.
set -uo pipefail

SCRIPT="${1:?ملف السكريبت النصي}"
OUT="${2:-voiceover}"
VOICE="${VOICE:-ar-EG-ShakirNeural}"
RATE="${RATE:-+0%}"
RETRIES="${RETRIES:-5}"

mkdir -p "$OUT/lines"
rm -f "$OUT/lines"/*.mp3 "$OUT/list.txt"

n=0
while IFS= read -r line; do
  [ -z "${line// }" ] && continue
  n=$((n+1))
  f=$(printf "%s/lines/%03d.mp3" "$OUT" "$n")
  echo "[$n] $line"
  ok=0
  for attempt in $(seq 1 "$RETRIES"); do
    if edge-tts --voice "$VOICE" --rate="$RATE" --text "$line" --write-media "$f" >/dev/null 2>&1 && [ -s "$f" ]; then
      ok=1
      break
    fi
    echo "    محاولة $attempt فشلت، استنى $((attempt*5)) ثانية"
    sleep $((attempt*5))
  done
  if [ "$ok" -eq 0 ]; then
    echo "!! السطر $n فشل بعد $RETRIES محاولات. سيبه في الملف وكمّل، وارجع له بعدين." >&2
  fi
done < "$SCRIPT"

# ترتيب الملفات للدمج
for f in "$OUT"/lines/*.mp3; do
  [ -e "$f" ] || continue
  echo "file '$PWD/$f'"
done > "$OUT/list.txt"

# دمج
ffmpeg -y -f concat -safe 0 -i "$OUT/list.txt" -c:a pcm_s16le "$OUT/raw.wav"

# تطبيع على −14 LUFS (معيار النشر)
python3 -m ffmpeg_normalize "$OUT/raw.wav" -o "$OUT/master.wav" -t -14 -c:a pcm_s16le

echo "خلص: $OUT/master.wav"
echo "لو فيه سطور فشلت، شغّل الملف تاني — الملفات الناجحة هتتعمل من الأول، فالأفضل تشيل السطور الناجحة من script.txt"
