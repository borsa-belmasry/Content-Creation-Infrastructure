# Scripts — البحث والسكريبت وتوقيت الكلام

المرحلة دي بتحدد الفيديو كله. السكريبت الوحيد اللي بيتكتب هنا هو اللي بيتقال في التعليق الصوتي،
والتوقيت اللي بيطلع منها هو اللي الحركة والكابشن بيتحركوا عليه.

## الأدوات

### WhisperX — شغالة

بتاخد ملف صوت وترجّع **توقيت لكل كلمة**. ده اللي بيخلي الكلام على الشاشة ينزل مع الصوت بالظبط
بدل ما يكون ترجمة ماشية لوحدها.

```bash
pip install whisperx
python3 Scripts/templates/caption-timing.py voice.wav words.json --model small --language ar
```

- على الجهاز ده: موديل `tiny` للتجربة، `small` أو `medium` للشغل الحقيقي.
- `tiny` سريع لكن الترجمة خشنة. الكابشن بيتحط من `small`.
- المخرج JSON فيه `start` و `end` لكل كلمة.

### yt-dlp — شغالة بتحفظ

لسحب فيديو مرجعي أو مادة بحث.

```bash
pip install yt-dlp
yt-dlp -f "bv*+ba/b" -o "ref/%(title)s.%(ext)s" "https://example.com/video"
```

- **التحفظ:** يوتيوب بيرفض اتصال السيرفر (`Sign in to confirm you're not a bot`). على جهازك العادي:
  `yt-dlp --cookies-from-browser chrome "URL"`.
- المواقع العادية (مش يوتيوب) بتنزل عادي.

## القوالب

- `templates/episode-script-template.md` — هيكل الحلقة: هوك، فكرة، نقاط، إغلاق.
- `templates/research-sources.md` — جدول المصادر اللي كل رقم لازم يعدي عليه.
- `templates/caption-timing.py` — سكريبت WhisperX جاهز.

## القاعدة

مفيش رقم في السكريبت من غير سطر في جدول المصادر. لو المصدر مش موجود، الرقم بيتشال أو بيتقال تقديري.
