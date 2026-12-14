# Visuals — الصور والعناصر البصرية

المرحلة دي بتجهّز الصور اللي الحركة هتشتغل عليها: خلفيات، عناصر مقصوصة، صور مكبّرة، وثمبنيل.

## الأدوات

### rembg — شغالة بتحفظ

يقص العنصر من الصورة ويطلعها بخلفية شفافة، عشان تتحرك أمام خلفية تانية.

```bash
pip install rembg onnxruntime
rembg i input.png cutout.png
```

- الموديل `u2net.onnx` (176 MB) بينزّل لوحده أول مرة.
- **التحفظ المهم:** محتاج `numpy<2`، و WhisperX محتاج `numpy>=2.1`. **مينفعوش في نفس البيئة.**
  اعمل venv لوحده لـ rembg.
- في الاختبار: القص طلّع 191,389 بكسل شفاف.

### Real-ESRGAN — شغالة

يكبّر الصور الصغيرة قبل حركة الكاميرا عليها، عشان متبقاش مبكسلة.

```bash
pip install realesrgan
# الأوزان: RealESRGAN_x2plus.pth من الـ release الرسمي
python3 -c "
from realesrgan import RealESRGANer
from basicsr.archs.rrdbnet_arch import RRDBNet
m = RRDBNet(num_in_ch=3, num_out_ch=3, num_feat=64, num_block=23, num_grow_ch=32, scale=2)
up = RealESRGANer(scale=2, model_path='RealESRGAN_x2plus.pth', model=m, tile=2)
"
```

- محتاج باتش `basicsr` وإلا مش هيفتح (تحت).
- في الاختبار: 320×180 → 640×360.

### GFPGAN — ناقصة

إصلاح الوشوش في الصور القديمة. الموديل بيحمّل والكشف بيشتغل، لكن **الإصلاح نفسه متجربش**
لأن مفيش صورة وش على الجهاز وقت الفحص. أول استخدام حقيقي: قارن الصورة قبل وبعد.

```bash
pip install gfpgan
# GFPGANv1.4.pth (348 MB) + موديل تحليل الوشوش من الـ release الرسمي
```

### Inochi2D — متوقفة

أنيميشن كاراكتر (VTuber). الـ release بينزل محرر واجهة رسومية بس، مفيش CLI ولا رندر من غير شاشة.

### AnimatedDrawings — متوقفة

تحريك رسمة يد. التثبيت شغال، لكن الرندر بيمر على OpenGL ومحتاج شاشة.
وكمان بيثبّت `Pillow==10.1.0` و `scipy==1.10.0` وبيكسر أدوات تانية.

### Wav2Lip — متوقفة

تحريك الشفايف على صوت. الأوزان على Google Drive بس (تأكيد تفاعلي)، مفيش ملف على release.

### RIFE — متوقفة

تكبير عدد الإطارات (interpolation). مفيش أوزان على release، وطريق pip محتاج Vulkan.

## باتش basicsr (لازم لـ Real-ESRGAN و GFPGAN)

`basicsr` بيستورد `torchvision.transforms.functional_tensor` اللي اتشال من torchvision 0.17.
في `site-packages/basicsr/data/degradations.py` غيّر السطر:

```python
from torchvision.transforms.functional import rgb_to_grayscale
```

## القوالب

- `templates/still-preparation.md` — من صورة خام لعنصر جاهز للحركة.
- `templates/thumbnail-brief.md` — بريف الثمبنيل: الفكرة، النص، الألوان، المقاس.
