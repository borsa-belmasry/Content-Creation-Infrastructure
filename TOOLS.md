# جدول الأدوات السبعتاشر — نتيجة الفحص

كل أداة اتثبتت من مصدرها الرسمي واتجربت على شغل صغير حقيقي، مش مجرد `import`.
"شغالة" معناها إن الاختبار طلّع مخرَج فعلي.

**النتيجة: ٨ شغالة، ٣ ناقصة، ٦ متوقفة.** كل التوقفات سببها خارجي (موديل مقفول، أوزان على Google Drive، إصدار نظام قديم، مفيش شاشة، مفيش كارت شاشة)، مش غلطة في التثبيت.

## الجدول

| # | الأداة | المجلد | الحالة | الاختبار اللي أثبتها / سبب التوقف |
|---|---|---|---|---|
| 1 | edge-tts | Audio | **ناقصة** | الأصوات `ar-EG-ShakirNeural` و `ar-EG-SalmaNeural` موجودة والتوليد بيشتغل، لكن الخدمة بتحدّ سرعة الجهاز: ٣ سطر من ٥ طلعوا، و٢ فشلوا بـ `ConnectionClosedBeforeAudio` أو timeout ٢٥ ثانية. الحل: إعادة محاولة بطيئة، أو صوت محلي كخطة بديلة. |
| 2 | WhisperX | Scripts | **شغالة** | نسخ مقطع عربي ٤.٧ ثانية ورجّع **توقيت لكل كلمة**: الأصار 0.29–0.81، بتال 0.85–1.84، والفلوس 1.92–2.56. موديل `tiny` على المعالج. الدقة خشنة، استخدم `small` أو `medium` للكابشن الحقيقي. |
| 3 | ffmpeg-normalize | Audio | **شغالة — مستخدمة في المقطع** | `python3 -m ffmpeg_normalize mix.wav -o master.wav -t -14 -c:a pcm_s16le` → الناتج −14.3 LUFS. لما LRA يعدّي ٧ بينزل لوضع dynamic وبيحذّر. |
| 4 | DeepFilterNet | Audio | **شغالة** | `init_df()` ثم `enhance()` على صوت فيه ضوضاء ٤.٧ ثانية، الداخل والخارج (1, 224640). محتاج `soundfile` لوحده. مثبّت `numpy<2` لكن شغال على numpy 2.2 عادي. |
| 5 | pyannote | Audio | **متوقفة** | `pyannote.audio` بيتثبت (كاعتمادية لـ WhisperX)، لكن فصل المتكلمين موديل **مقفول على Hugging Face**: `GatedRepoError 401 … pyannote/speaker-diarization-3.1 is restricted`. محتاج حساب HF وقبول الشروط وتوكن. |
| 6 | Demucs | Audio | **شغالة** | `python3 -m demucs --two-stems=vocals -n htdemucs in.wav` → `vocals.wav` + `no_vocals.wav`. ٨ ثواني صوت في ١٣.٥ ثانية على نواة واحدة (حوالي ١.٥× الزمن الحقيقي). الأوزان بتنزّل لوحدها. |
| 7 | auto-editor | Video_Automation | **متوقفة** | `pip install auto-editor` (29.3.1) بيتثبت، لكن الملف التنفيذي الجاهز محتاج **GLIBC_2.38** والجهاز فيه 2.35 → `version 'GLIBC_2.38' not found`. بينزّل نفس الملف من GitHub releases وبيوقف عند نفس الحاجة. مفيش نسخة بايثون خالصة على PyPI. |
| 8 | MoviePy | Video_Automation | **شغالة** | `pip install moviepy` (2.1.2). بنى مقطع ٢ ثانية 640×360: `ColorClip` + `TextClip` بخط Tajawal + `CompositeVideoClip` → `mp_test.mp4` (2.000 ثانية). العربي بيتكتب صح من مسار PIL. |
| 9 | rembg | Visuals | **شغالة بتحفظ** | `pip install rembg onnxruntime`. موديل `u2net.onnx` (176 MB) نزّل لوحده، وقص شكل من صورة وطلّع RGBA فيه 191,389 بكسل شفاف. **التحفظ:** محتاج `numpy<2` لأن `cv2` بيفشل على numpy 2.2، و WhisperX محتاج `numpy>=2.1` → **مش ينفعوا في نفس البيئة**، كل أداة في venv لوحدها. |
| 10 | Real-ESRGAN | Visuals | **شغالة** | `pip install realesrgan` + أوزان `RealESRGAN_x2plus.pth` من الـ release الرسمي. كبّر قص 320×180 لـ 640×360 (٢ tiles على المعالج). محتاج باتش `basicsr` (تحت) وإلا مش هيفتح أصلاً. |
| 11 | GFPGAN | Visuals | **ناقصة** | `pip install gfpgan` + `GFPGANv1.4.pth` (348 MB) + موديل تحليل الوشوش. الموديل بيحمّل والكشف والتحليل بيشتغلوا و`enhance()` بترجع. **إصلاح الوش مش متجرب** لأن مفيش صورة وش على الجهاز. نفس باتش `basicsr`. |
| 12 | Motion Canvas | Video_Automation | **ناقصة** | `npm i @motion-canvas/core @motion-canvas/2d @motion-canvas/ui @motion-canvas/vite-plugin vite` (3.17.2). مشهد حقيقي (مستطيل متحرك + نص عربي) و `npx vite build` بنى: 1084 module و `dist/src/project-*.js` (166.9 kB). **اللي مش متجرب:** رندر الفيديو من غير واجهة (headless)، لأن المسار ده بيمر على محرر في المتصفح. |
| 13 | Inochi2D | Visuals | **متوقفة** | الـ release الرسمي `v0.8.6` بينزل `inochi-creator-linux.zip` / `.msi` / `.dmg`: محرر واجهة رسومية بس. مفيش CLI ولا رندر من غير واجهة، والجهاز مفيش عليه شاشة (`X11: The DISPLAY environment variable is missing`). |
| 14 | Wav2Lip | Visuals | **متوقفة** | `git clone` بيشتغل. أوزان الموديل موجودة **على Google Drive بس** في الـ README (Wav2Lip، Wav2Lip+GAN، s3fd) ومحتاجة تأكيد تفاعلي، مفيش ملف على الـ release. وكمان نسخة torch قديمة. |
| 15 | AnimatedDrawings | Visuals | **متوقفة (الرندر)** | التثبيت من GitHub بيشتغل و `import animated_drawings` بيشتغل، لكن الرندر بيمر على OpenGL: `glfw.init()` بترجع 0 مع `X11: The DISPLAY environment variable is missing`. وكمان بيثبّت `Pillow==10.1.0` و `scipy==1.10.0` وده بيكسر أدوات تانية. |
| 16 | RIFE | Visuals | **متوقفة** | المستودع الرسمي (`hzwer/ECCV2022-RIFE`) مفيش فيه ملفات release — الأوزان على Google Drive. وطريق pip `rife-ncnn-vulkan-python` بيفشل في البناء (محتاج Vulkan SDK وجهاز Vulkan). مفيش مسار على المعالج من غير أوزان. |
| 17 | yt-dlp | Scripts | **شغالة بتحفظ** | `pip install yt-dlp` (2026.10.21). نزّل mp4 ١٠ ثواني (967 KB) من خلال الـ extractor العام. **يوتيوب نفسه بيرفض الجهاز ده**: `Sign in to confirm you're not a bot`. ده فحص على IP السيرفر مش مشكلة في yt-dlp. الحل على جهاز حقيقي: `--cookies-from-browser`. |

## الإصلاحات اللي اتطبقت

**١. باتش `basicsr`** (لازم لـ Real-ESRGAN و GFPGAN)
`basicsr` بيستورد `torchvision.transforms.functional_tensor` اللي اتشال من torchvision 0.17.
باتش سطر واحد في `site-packages/basicsr/data/degradations.py`:

```python
from torchvision.transforms.functional import rgb_to_grayscale
```

**٢. انقسام numpy**
WhisperX و pyannote عايزين `numpy>=2.1`، و rembg (عن طريق cv2) و DeepFilterNet عايزين `<2`.
الحالة الحالية: numpy 2.2.6 و scipy 1.15.3 و pillow 12.3.0 — كله بيستورد ما عدا rembg.
لشغل rembg: **بيئة افتراضية منفصلة**.

**٣. auto-editor و Inochi2D** محتاجين glibc أحدث أو جلسة سطح مكتب. مش متاحين على الجهاز ده.

## ترتيب الأدوات اللي بتفرق فعلاً في الفيديو

1. **WhisperX** — كابشن متوقّت بالكلمة ومتحروق في المونتاج. ده أكبر فرق في الإحساس بالحركة.
2. **Remotion** — الحركة نفسها (المحرك اللي اتعمل بيه المقطع التجريبي).
3. **Demucs + DeepFilterNet + ffmpeg-normalize** — صوت نضيف، فصل الموسيقى، تسليم على −14 LUFS.
4. **Real-ESRGAN** — تكبير الصور والثمبنيل والفوتاج القديم قبل حركة الكاميرا.
5. **rembg** — قص عنصر من صورة ثابتة عشان يتحرك أمام خلفية.
6. **yt-dlp** — سحب فيديو مرجعي (بالكوكيز على اتصال عادي).
7. **MoviePy** — تجميع وتقطيع بسكريبت لما Remotion يكون زيادة على اللازم.
8. **Motion Canvas** — محرك بديل حقيقي، لما نوصّل مسار رندر من غير واجهة.

## حقائق عن البيئة تستاهل تتسجل

- نواة معالج واحدة → Remotion concurrency 1، حوالي 0.4 ثانية/فريم على 1080p30؛ 750 فريم = ٣ أجزاء × 250 + دمج.
- ffmpeg 8.1.3 فيه libass و drawtext و xfade و zoompan. مفيش GPU، مفيش شاشة، مفيش sudo.
- pip و npm بيوصلوا للشبكة، وتنزيل releases من GitHub بسرعة حوالي 100 MB/s.
