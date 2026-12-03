# HZ Life OS

مساحة شخصية بالعربي لتسجيل المهام والعادات واليوميات والماليات، وقراءة الكتب ومتابعة الملاحظات. بيانات السجلات بصيغة Markdown وبتتزامن مع مساحة خاصة في Google Drive لما تربط حسابك.

## تشغيل التطبيق وتنزيل النسخ

- **الويب الحالي** هو نسخة [Google Apps Script](https://script.google.com/macros/s/AKfycbwcUwddtT6TjVE97dAIrmhg8tn9M3AHp_kgBYSXoIbKC2TOx9Hb7GV2xfVSzqwJBE9M/exec) لحساب المالك.
- **ويندوز x64** استخدم `HZ-Life-OS-windows-x64-<version>.zip`. فك الضغط وشغّل `HZ Life OS.exe` من المجلد الناتج.
- **لينكس x64** ثبّت `HZ-Life-OS-linux-x86_64-<version>.flatpak` مع Freedesktop Runtime ‏25.08.
- **أندرويد** ثبّت [آخر تحديث لأندرويد](https://github.com/hassanhozayen38-stack/hz-life-os-next/releases/latest) باستخدام ملف `APK`. حزمة `AAB` مخصصة للتوزيع عبر متجر التطبيقات.
- **Google Cloud Run** افتح [نسخة الويب التجريبية الخاصة](https://hz-life-os-992900006219.us-central1.run.app/) بالحساب المسموح له. حزمة `HZ-Life-OS-cloud-run-<version>.zip` للنشر من المصدر. راجع [خطوات تشغيل Cloud Run](docs/cloud-run.md).
- **Apps Script** حزمة `HZ-Life-OS-apps-script-<version>.zip` لإعادة نشر النسخة الحالية. راجع [دليل Apps Script والتوقيع](docs/deployment.md).

[صفحة Releases](https://github.com/hassanhozayen38-stack/hz-life-os-next/releases) تعرض الحزم المرفوعة للإصدارات. ويمكن تحميل مخرجات البناء المتاحة من [GitHub Actions](https://github.com/hassanhozayen38-stack/hz-life-os-next/actions). تحتاج تسجيل الدخول بحساب له صلاحية قراءة المستودع الخاص.

### تحديث النسخ المثبّتة

بعد تثبيت الإصدار 0.8.0 مرة واحدة، النسخ المثبّتة تفحص GitHub تلقائيًا بعد تسجيل الدخول بحساب Google. تقدر تفحص يدويًا من **المزامنة والإعدادات**. زر **تنزيل وتثبيت التحديث** يتحقق من الحزمة ويحدّث التطبيق مع الحفاظ على بياناته.

- **أندرويد** قد يطلب أندرويد السماح بالتثبيت من HZ Life OS أو تأكيد التحديث. التطبيق يسلّم الحزمة مباشرةً لمثبّت النظام، فمش هتلاقي APK إضافي في التنزيلات.
- **لينكس** فعّل التحديث مرة واحدة بفك ملف `HZ-Life-OS-linux-updater-0.8.0.zip` وتشغيل `bash install-update-helper.sh` في مجلده. الأداة تعمل بصلاحيات المستخدم وتحتاج Flatpak مثبتًا للمستخدم وخدمة systemd للمستخدم.
- **ويندوز** فك ملف الإصدار في مجلد مخصص للتطبيق، وشغّله من مكان تقدر تكتب فيه. التحديث يستبدل ملفات النسخة المحمولة ويعيد فتحها تلقائيًا. بياناتك في مجلد المستخدم تظل متاحة.

## مشاركة الماليات

من صفحة الماليات اضغط **رابط مشاهدة** وافتح Cloud Run بالحساب المالك. أنشئ الرابط بكلمة سر خاصة به، ثم شارك الرابط وكلمة السر بشكل منفصل. المشاهد يفتح الأقسام والتقارير والبيانات المتزامنة بوضع القراءة فقط. تقدر توقف الرابط أو تستبدله من نفس الشاشة. صلاحيته لحد ٣٠ يوم، حسب انتهاء جلسة المالك.

## المزامنة ونقل مساحة موجودة

لو بياناتك الحالية بدأت على Apps Script، اعمل مزامنة من الرابط اللي بتستخدمه. افتح [رابط Apps Script الخاص بتجربة نقل البيانات](https://script.google.com/macros/s/AKfycbx9xCTlNh7C5NkjtgEKdcUrO7K0o1joaygqAVi8BdVoEShKcs5yqPRVcJRM-wwLaDWI/exec)، وسجّل بنفس الحساب وبعدين اختار تنزيل نسخة نقل من **المزامنة والإعدادات**. نسخة النقل تشمل سجلات Markdown وقصاصات القراءة وصور اليوميات المخزّنة في Drive. ملفات PDF بتفضل في Drive، وتحتاج منح تطبيق Google الجديد وصولًا لنفس الملفات إذا كان التفويض القديم لا يشملها. ابدأ بالتحقق على Cloud Run قبل تحويل عملاء لينكس وويندوز وأندرويد إلى نفس مساحة Drive. [دليل ملفات البيانات](docs/markdown.md) · [ترتيب نقل البيانات](docs/cloud-run.md#نقل-المساحة-الحالية)

## البناء من المصدر

الواجهة مشتركة بين المتصفح وويندوز ولينكس وأندرويد. يلزم Node.js 24 وnpm لبنائها. للأندرويد يلزم أيضًا JDK 21 وGradle وAndroid SDK 36.

```sh
npm ci
npm run lint
npm test
npm run dev
npm run build:gas
```

يبني `python3 scripts/package-web-desktop.py` حزمتي Cloud Run وApps Script بعد بناء الواجهة. مرّر `--electron` مع حزمة Electron ‏45.5.0 الرسمية لويندوز x64 لبناء نسخة ويندوز. راجع [دليل بناء لينكس وأندرويد](docs/deployment.md) و[نتائج الاختبار](docs/acceptance.md).
