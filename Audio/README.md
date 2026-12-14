# Audio — التعليق الصوتي وتنقية الصوت

الهدف من المرحلة: كلام واضح، مستوى ثابت، وموسيقى منفصلة عن الصوت عشان تتحكم فيها في المونتاج.

## الأدوات

### edge-tts — ناقصة (الخدمة بتحدّ الطلبات)

توليد تعليق صوتي مجاني بأصوات مايكروسوفت. الأصوات المصرية: `ar-EG-ShakirNeural` و `ar-EG-SalmaNeural`.

```bash
pip install edge-tts
edge-tts --voice ar-EG-ShakirNeural --text "النص هنا" --write-media line.mp3
```

- الاختبار: ٣ سطور من ٥ نجحوا، و٢ فشلوا بـ `ConnectionClosedBeforeAudio` أو timeout ٢٥ ثانية.
- الحل: سطر سطر، وإعادة محاولة للسطر اللي فشل (السكريبت تحت بيعمل ده لوحده).
- لو التحديد زاد: سجّل بصوتك، أو استخدم صوت محلي.

### Demucs — شغالة

يفصل الغنا عن الموسيقى. لو الفيديو فيه موسيقى خلفية، ده اللي بيفصلها.

```bash
pip install demucs
python3 -m demucs --two-stems=vocals -n htdemucs in.wav
# الناتج: separated/htdemucs/in/vocals.wav و no_vocals.wav
```

- على نواة واحدة: ٨ ثواني صوت في ١٣.٥ ثانية.

### DeepFilterNet — شغالة

يشيل ضوضاء الخلفية من التسجيل.

```python
from df.enhance import init_df, enhance, save_audio
model, state, _ = init_df()
audio, _ = enhance(model, state, "noisy.wav")
save_audio("clean.wav", audio, model.sample_rate)
```

```bash
pip install deepfilternet soundfile
```

### ffmpeg-normalize — شغالة

يظبط مستوى الصوت النهائي على معيار النشر.

```bash
pip install ffmpeg-normalize
python3 -m ffmpeg_normalize mix.wav -o master.wav -t -14 -c:a pcm_s16le
```

- الناتج في الاختبار: −14.3 LUFS.
- لو المدى الديناميكي (LRA) أكبر من ٧، بينزل لوضع dynamic وبيحذّر. ده طبيعي.

### pyannote — متوقفة

فصل المتكلمين. الموديل مقفول على Hugging Face:

```
GatedRepoError 401 … pyannote/speaker-diarization-3.1 is restricted
```

محتاج حساب HF وقبول شروط الموديل وتوكن. مش مستخدم في الشكل الحالي للفيديوهات (صوت واحد)،
فالتوقف مش مؤثر.

## الترتيب الصح

1. Demucs (فصل)
2. DeepFilterNet (تنقية الكلام)
3. ffmpeg-normalize (تطبيع)

لو طبّعت قبل التنقية، التنقية هتخرّب المستوى اللي ظبطته.

## القوالب

- `templates/voiceover-pipeline.sh` — توليد سطر سطر مع إعادة محاولة، بعدين تطبيع.
- `templates/audio-qc.md` — فحص الصوت قبل ما يدخل المونتاج.
