#!/usr/bin/env bash
# رندر حلقة كاملة: أجزاء + دمج + صوت + تصدير.
#
# الاستخدام:
#   ./render.sh <composition-id> <عدد-الفريمات> <ملف-الصوت>
# مثال:
#   ./render.sh Inflation 750 ../Audio/voiceover/master.wav
#
# ليه أجزاء؟ على نواة واحدة الرندر بياخد وقت طويل، ولو فشل في الفريم ٦٠٠
# بتخسر ٤ دقايق شغل. ٢٥٠ فريم لكل جزء بيخلي الفشل رخيص.
set -euo pipefail

COMP="${1:?اسم الـ composition في Remotion}"
FRAMES="${2:?عدد الفريمات الكلي}"
AUDIO="${3:?ملف الصوت النهائي}"

CHUNK="${CHUNK:-250}"
OUT="${OUT:-out}"
mkdir -p "$OUT"

# ١. رندر أجزاء
start=0
part=0
parts=()
while [ "$start" -lt "$FRAMES" ]; do
  end=$((start + CHUNK - 1))
  [ "$end" -ge "$FRAMES" ] && end=$((FRAMES - 1))
  file=$(printf "%s/part-%02d.mp4" "$OUT" "$part")
  echo "== جزء $part: فريم $start → $end"
  npx remotion render src/index.jsx "$COMP" "$file" \
    --frames="$start-$end" \
    --concurrency=1 \
    --browser-executable="${CHROME:-/usr/bin/google-chrome}"
  parts+=("$file")
  part=$((part + 1))
  start=$((end + 1))
done

# ٢. دمج الأجزاء
: > "$OUT/list.txt"
for p in "${parts[@]}"; do echo "file '$PWD/$p'" >> "$OUT/list.txt"; done
ffmpeg -y -f concat -safe 0 -i "$OUT/list.txt" -c copy "$OUT/silent.mp4"

# ٣. تطبيع الصوت على −14 LUFS
python3 -m ffmpeg_normalize "$AUDIO" -o "$OUT/master.wav" -t -14 -c:a pcm_s16le

# ٤. الصوت + الصورة
ffmpeg -y -i "$OUT/silent.mp4" -i "$OUT/master.wav" \
  -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart \
  "$OUT/final.mp4"

echo "خلص: $OUT/final.mp4"
echo "قبل النشر: Video_Automation/templates/pre-export-checklist.md"
