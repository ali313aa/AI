# SIRO AI — Foundation 0.1

هذه حزمة الأساس البرمجي الأولى لمشروع SIRO AI. تحتوي على:
- نواة API محلية باستخدام Python وFastAPI.
- تخزين المحادثات في SQLite.
- موصل اختياري لنموذج محلي عبر Ollama.
- واجهة سطح مكتب أولية بـ C++ وQt 6.
- اختبارات أساسية لواجهة API.

## المتطلبات
- Python 3.11 أو أحدث.
- Windows 10/11 أو Linux أو macOS.
- لتشغيل واجهة C++: Qt 6 (Modules: Widgets, Network) وCMake 3.21+ ومترجم C++17.
- لتفعيل الذكاء المحلي: تثبيت Ollama وتنزيل نموذج متوافق بشكل منفصل.

## تشغيل النواة على Windows
افتح PowerShell داخل مجلد `backend` ثم نفّذ:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

على Linux/macOS:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

افتح:
- فحص الحالة: http://127.0.0.1:8000/health
- توثيق API: http://127.0.0.1:8000/docs

## تشغيل واجهة C++ / Qt
من مجلد `desktop`:

```bash
cmake -S . -B build
cmake --build build --config Release
```

ثم شغّل الملف التنفيذي الناتج داخل مجلد `build`.

## تفعيل نموذج Ollama المحلي
1. شغّل Ollama.
2. نزّل نموذجاً مناسباً من مكتبة Ollama.
3. اضبط المتغير `SIRO_PROVIDER=ollama`.
4. اضبط `SIRO_OLLAMA_MODEL` باسم النموذج الموجود لديك.
5. أعد تشغيل خادم SIRO.

مثال PowerShell:
```powershell
$env:SIRO_PROVIDER="ollama"
$env:SIRO_OLLAMA_MODEL="llama3.2"
```

## موصل سحابي
النواة تتضمن واجهة موصل OpenAI-compatible اختيارية. لا يوجد مفتاح API مضمّن.
اضبط `SIRO_PROVIDER=openai_compatible` و`SIRO_API_KEY` و`SIRO_API_BASE_URL` و`SIRO_MODEL`.
لا تضع المفاتيح داخل الكود أو ترفعها إلى Git.

## حدود الإصدار 0.1
- هذا إصدار تأسيسي محلي، وليس منتجاً جاهزاً للنشر العام.
- لا يتضمن بعد تسجيل دخول عائلياً أو مزامنة سحابية أو تطبيق هاتف.
- لا يتضمن تحكماً بالكمبيوتر أو تنفيذاً تلقائياً للأوامر.
- لا تضع الخادم على الإنترنت؛ فهو مضبوط افتراضياً على 127.0.0.1.
- لا تُدخل بيانات شخصية حساسة في هذه النسخة التجريبية.

## خارطة التنفيذ
1. Foundation: API + SQLite + واجهة سطح المكتب (هذه الحزمة).
2. Identity & Security: حسابات وصلاحيات عائلية ومصادقة قوية.
3. AI Routing: مزودات محلية وسحابية مع سياسة خصوصية واختيار النموذج.
4. Memory & Knowledge: ذاكرة اختيارية قابلة للمراجعة والحذف.
5. Voice & Vision: صوت وصورة.
6. Mobile & Web: Flutter وReact.
7. Tools & Automation: أدوات بموافقة صريحة وسجل تدقيق.
8. 3D Persona: شخصية ثلاثية الأبعاد بعد استقرار الأساس.

## بنية المجلدات
```text
SIRO_AI_Foundation_0_1/
  backend/
    app/
      main.py
      config.py
      database.py
      providers.py
    tests/
      test_api.py
    requirements.txt
  desktop/
    CMakeLists.txt
    main.cpp
```

## محرك التطوير الذاتي الآمن (الإصدار التجريبي)
أضيف إلى الإصدار 0.1 مخطط تحسين قائم على التقييمات:
- `POST /v1/improvement/feedback` لحفظ تقييم من 1 إلى 5 وملاحظة اختيارية.
- `POST /v1/improvement/analyze` لتحليل التقييمات وإنشاء مقترح تحسين.
- `GET /v1/improvement/proposals` لعرض المقترحات.
- `POST /v1/improvement/proposals/{id}/decision?decision=approved` أو `rejected` لتسجيل قرار المراجعة.
- `GET /v1/improvement/status` لعرض حالة المحرك.

**ضابط أمان أساسي:** هذا المحرك لا يشغّل كوداً مولداً ولا يحرر ملفات المصدر ولا ينشر تحديثات. الموافقة تسجل قرار المراجعة فقط. مرحلة التنفيذ التلقائي، إن أضيفت مستقبلاً، يجب أن تكون عبر CI معزول، واختبارات، ومراجعة تغييرات، ونسخة احتياطية، وإمكانية rollback، وصلاحيات محدودة.

## محرك SIRO Brain — الإصدار 0.2

- `POST /v1/brain/process`: يصنف النية ويكوّن خطة للمهمة ويرسل السياق والذاكرة المزودة للمستخدم إلى المزود.
- `GET /v1/brain/status`: يعرض قدرات المحرك وضوابط الأمان.
- `POST /v1/memory`: يحفظ معلومة صريحة وموافق عليها في SQLite.
- `GET /v1/memory`: يعرض الذكريات المحفوظة.
- `DELETE /v1/memory/{memory_id}`: يحذف ذكراً محدداً.

يمكنك حفظ معلومة صريحة أثناء المحادثة بعبارات مثل:
`تذكر أن لغتي المفضلة هي العربية`

الـ Brain لا ينفذ أوامر النظام ولا يحرر ملفات ولا ينفذ كوداً تلقائياً. تصرفات `system` و`coding` و`improvement` تُصنف وتُخطط ويظل التنفيذ الفعلي محكوماً بموافقة ومراجعة خارجية.
