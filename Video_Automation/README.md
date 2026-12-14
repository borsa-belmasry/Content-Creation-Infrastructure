# Video_Automation — التركيب والرندر والتصدير

المرحلة اللي بتجمع كل حاجة: الصوت، الصور، الحركة، الكابشن، وتطلع ملف نهائي.

## الأدوات

### Remotion — شغالة (المحرك الأساسي)

محرك موشن بـ React. هو اللي اتعمل بيه المقطع التجريبي (٢٥ ثانية).

- الترخيص: مجاني للأفراد والشركات الصغيرة، لكنه **مش مفتوح المصدر بترخيص OSI**.
  لو الشغل كبر لشركة، راجع الترخيص قبل الاستخدام التجاري.
- على نواة واحدة: `--concurrency=1`، حوالي 0.4 ثانية/فريم على 1080p30.

```bash
npx remotion render src/index.jsx Inflation out.mp4 \
  --frames=0-249 --concurrency=1 --browser-executable=/usr/bin/google-chrome
```

### ffmpeg — شغالة

كل حاجة بعد الرندر: دمج، تطبيع، إضافة صوت، تصدير.

```bash
# دمج الأجزاء
printf "file '%s'\n" part1.mp4 part2.mp4 part3.mp4 > list.txt
ffmpeg -f concat -safe 0 -i list.txt -c copy silent.mp4

# إضافة الصوت
ffmpeg -i silent.mp4 -i master.wav -c:v copy -c:a aac -b:a 192k -shortest final.mp4
```

- الإصدار على الجهاز: 8.1.3، فيه libass و drawtext و xfade و zoompan.

### MoviePy — شغالة

تجميع وتقطيع بسكريبت بايثون، لما Remotion يكون زيادة على اللازم. العربي بيتكتب صح.

```python
from moviepy import ColorClip, TextClip, CompositeVideoClip
bg = ColorClip(size=(640, 360), color=(15, 15, 20), duration=2)
txt = TextClip(font="Tajawal-Bold.ttf", text="البورصة بالمصري", font_size=48, color="white", duration=2)
CompositeVideoClip([bg, txt.with_position("center")]).write_videofile("mp_test.mp4", fps=30)
```

### Motion Canvas — ناقصة

محرك أنيميشن بديل (TypeScript). البناء شغال (`vite build` بنى 1084 module)، لكن
**رندر الفيديو من غير واجهة مش متجرب**. لو اتوصل، يبقى بديل حقيقي لـ Remotion.

```bash
npm i @motion-canvas/core @motion-canvas/2d @motion-canvas/ui @motion-canvas/vite-plugin vite
npx vite build
```

- حاجتين بيوقفوا: الـ plugin بيتصدّر ملفوف مرتين تحت ESM (`mcp.default.default`)،
  وخياره `{project: './src/project.ts'}` مش كائن مشاهد.

### auto-editor — متوقفة

تقطيع الصامت تلقائي. الملف التنفيذي محتاج GLIBC_2.38 والجهاز فيه 2.35.
البديل: `ffmpeg` مع `silencedetect`، أو MoviePy.

## القوالب

- `templates/render.sh` — رندر أجزاء + دمج + صوت + تصدير.
- `templates/episode-config.json` — إعدادات الحلقة (الدقة، الـ fps، مسارات الملفات).
- `templates/pre-export-checklist.md` — فحص قبل التصدير.
