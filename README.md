# HZ Life OS

## ملخص التسليم للنموذج التالي — 9 ديسمبر 2026

- **عن المشروع:** تطبيق عربي لإدارة الحياة الشخصية، مبني بواجهة مشتركة للويب وWindows وLinux وAndroid. يشمل المهام والعادات والكتب والمعرفة والعلاقات واليوميات والماليات والتقويم والمزامنة.
- **الطلب الحالي المعتمد من المستخدم (9 ديسمبر 2026 — فتح الدخول لأي حساب Google وتجهيز Google OAuth Verification):**
  1. فتح تسجيل الدخول على Cloud Run لأي حساب Google مؤكد (`ALLOWED_GOOGLE_EMAILS=*`) مع بقاء بيانات كل مستخدم معزولة تمامًا في Google Drive وتقويمه وجهات اتصاله الخاصة.
  2. تجهيز ونشر صفحات **سياسة الخصوصية (`/privacy`)** و**شروط الاستخدام (`/terms`)** وتحديث الصفحة الرئيسية (`welcome.html`) ودليل التقديم على **Google OAuth Verification** (`docs/google-oauth-verification.md`) لإزالة شاشة «لم يخضع هذا التطبيق لمراجعة Google» ومنع خطأ `403: access_denied` عن المستخدمين الجدد.
  3. الالتزام بالسايكل الكاملة: اختبار الكل، بناء ونشر الإصدار **`0.10.4`** (`versionCode 27`) على Cloud Run (مع `ALLOWED_GOOGLE_EMAILS=*`) وApps Script وGitHub Releases وLinux Flatpak المحلي.
- **الخطة المعتمدة (الإصدار `0.10.4` / Android `versionCode 27`):**
  1. إنشاء `platforms/google-broker/legal.mjs` واختباراته `legal.test.mjs` لدعم `ALLOWED_GOOGLE_EMAILS=*` وتقديم صفحتَي `/privacy` و`/terms` باللغتين الإنجليزية والعربية شاملةً كل نطاقات Google OAuth وإقرار Google API Services User Data Policy (Limited Use).
  2. تحديث `platforms/google-broker/server.mjs` و`Dockerfile` و`scripts/package-web-desktop.py` لخدمة `/privacy` و`/terms` ودعم `ALLOWED_GOOGLE_EMAILS=*` و`GOOGLE_SITE_VERIFICATION`، وتحديث `src/components/WelcomeScreen.tsx` و`welcome.css` و`scripts/build-welcome.mts` لإظهار وصف التطبيق وروابط `/privacy` و`/terms` على الصفحة الرئيسية العامة.
  3. إضافة `docs/google-oauth-verification.md` بجميع الخطوات والقيم الجاهزة للنسخ في Google Cloud Console لتحويل التطبيق إلى `Production` والتقديم للمراجعة الرسمية.
  4. تشغيل الاختبارات الكاملة، وبناء ونشر الإصدار `0.10.4` عبر جميع المنصات مع تحديث `ALLOWED_GOOGLE_EMAILS=*` على Cloud Run والتحقق الحي من `/` و`/privacy` و`/terms`.
- **الحالة الجارية:**
  - **آخر خطوة مكتملة (الإصدار `0.10.4` / Android `versionCode 27` — 9 ديسمبر 2026):**
    1. دعم تعدد المستخدمين (`ALLOWED_GOOGLE_EMAILS=*`) وصفحتَي **سياسة الخصوصية (`/privacy`)** و**شروط الاستخدام (`/terms`)** باللغتين الإنجليزية والعربية شاملةً إقرار Google API Services User Data Policy (Limited Use) وجميع نطاقات OAuth في `platforms/google-broker/legal.mjs` و`server.mjs` و`Dockerfile` و`scripts/package-web-desktop.py` مع اختبارات `legal.test.mjs`.
    2. تحديث الصفحة الرئيسية العامة `WelcomeScreen.tsx` و`welcome.css` و`scripts/build-welcome.mts` لإظهار وصف التطبيق وروابط `/privacy` و`/terms`، وإضافة دليل التقديم الكامل `docs/google-oauth-verification.md`.
    3. **التحقق والنشر المنفذ فعليًا:** اجتياز `tsc --noEmit` و`62/62` في `src/` و`19/19` في `platforms/`؛ ونشر **Cloud Run `hz-life-os-oauth-0104`** (100% مرور مع `ALLOWED_GOOGLE_EMAILS=*` والتحقق من `GET /`, `/privacy`, `/terms`, `/hz-notifications.js` = `200`)؛ ونشر **Apps Script `@25`**؛ وبناء وتوقيع **Android `0.10.4`** (`versionCode 27`).
  - **ما يجري الآن (`0.10.4` / Android `versionCode 27` — مكتمل ومنشور بالكامل):** لا يوجد عمل مفتوح حاليًا؛ اكتمل النشر والتحقق عبر **جميع النسخ** وإعداد **Google Cloud OAuth & Search Console**:
    - **Google Cloud Run الحي:** المراجعة **`hz-life-os-gsc-0104`** بـ 100% من المرور مع **`ALLOWED_GOOGLE_EMAILS=*`** ووسم التحقق `GOOGLE_SITE_VERIFICATION`، وتم التحقق من `GET /` (`200` ويحوي روابط `/privacy` و`/terms` ووسم التحقق) و`GET /privacy` (`200`) و`GET /terms` (`200`) و`GET /hz-notifications.js` (`200`).
    - **Google Cloud Console (OAuth Auth Platform):** تم تحويل **Audience** إلى **`In production`** (فُكّ حظر `403: access_denied` عن جميع حسابات Google وتوقف انتهاء الـ Refresh Token كل 7 أيام)، وحفظ روابط الهوية (`/`, `/privacy`, `/terms`) في **Branding**، وإضافة وحفظ جميع النطاقات الـ 7 ومبررات الصلاحيات الحساسة الـ 3 (`calendar.events.readonly`, `contacts`, `photospicker.mediaitems.readonly`) في **Data Access**.
    - **Google Search Console:** تم إثبات ملكية `https://hz-life-os-992900006219.us-central1.run.app/` بنجاح عبر `HTML tag` (`Ownership verified`).
    - **Google Apps Script الحي:** النشر `@25` على الرابط المعتاد (`AKfycbwcUwddtT6TjVE97dAIrmhg8tn9M3AHp_kgBYSXoIbKC2TOx9Hb7GV2xfVSzqwJBE9M`).
    - **GitHub Releases (`latest`):** إصدار **`v0.10.4`** (`4e8a5eb`) بجميع الحزم الـ 9 (`uploaded`) ونجاح `native-updates.yml` (`48407115799`).
    - **Linux Flatpak المحلي:** محدّث إلى `0.10.4`.
  - **ما بقي (لإزالة شاشة التحذير نهائيًا عند Google):**
    1. بعد مرور حتى 24 ساعة لتزامن Search Console مع Google Auth Platform: الضغط على **Verify branding** في `Branding` (ورفع الشعار `hz_logo.png` يدويًا إن رغبت).
    2. تسجيل فيديو توضيحي قصير (1–2 دقيقة) ورفعه كـ YouTube Unlisted ووضعه في حقل **YouTube link** داخل **Data Access**، ثم الضغط على **Prepare for verification -> Submit** في **Verification Center**.
  - **الخطوة التالية الدقيقة:** انتظار طلب التطوير التالي من المستخدم أو إكمال خطوة `Verify branding` + رابط فيديو YouTube بعد مزامنة Search Console.
- **آخر ما أُنجز سابقًا (`0.10.3` / Android `versionCode 26` — 9 ديسمبر 2026):**
  - إصلاح مزامنة Apps Script بعد بقاء التبويب مفتوحًا لأيام (`src/vault/syncErrors.ts`, `google.ts`, `nativeGoogle.ts`, `Code.gs`, `Shell.tsx`, `SyncSettingsApp.tsx`).
  - إصلاح إشعارات نظام Android بالكامل (`hz-reminders-v2` `IMPORTANCE_HIGH`, `hz_notification_icon.xml`, `MY_PACKAGE_REPLACED`, طلب `POST_NOTIFICATIONS` تلقائيًا، واستبدال الزر الوهمي في مركز التنبيهات) + إصلاح مجدول Linux/Windows بعد السكون (`platforms/linux/reminders.cjs`) وتوسيع تنبيهات Apps Script داخل التطبيق.
  - نشر `0.10.3` (`1b1ffc6` / `812acce`) على Cloud Run (`hz-life-os-sync-0103`) وApps Script (`@24`) وGitHub Releases (`v0.10.3` بجميع الحزم الـ 9 ونجاح `native-updates.yml` `48403246312`) وLinux Flatpak المحلي.
  - القاعدة الدائمة المعتمدة من المستخدم وموثّقة في `AGENTS.md`: كل تعديل يُطبّق افتراضيًا على جميع النسخ ثم يُختبر ثم يُنشر على Cloud Run وApps Script وGitHub Releases وLinux Flatpak المحلي.

### بنية بيانات المستخدم وتعديل ملفات Markdown

- بيانات المستخدم ليست قاعدة بيانات ثابتة داخل الشيفرة. لكل سجل ملف Markdown مستقل مع YAML front matter؛ `hz_id` هوية ثابتة، و`hz_type` نوع السجل، و`hz_schema` إصدار الصيغة، وروابط مثل `projectId` و`areaId` و`bookId` تحفظ الارتباطات.
- مسارات بيانات التشغيل تتغير حسب المنصة والحساب: IndexedDB أو مجلد يختاره المستخدم على الويب، مجلد Vault محلي في Linux/Android، أو مجلد `My Drive / HZ Life OS` للمزامنة السحابية. لا تفترض أن بيانات المستخدم موجودة في `src/data`؛ افحص `docs/markdown.md` ومسار Vault/المزامنة الفعلي.
- قصاصات PDF JPEG مرفقات منفصلة مرتبطة بملاحظات الكتب/المعرفة. سجل الكتاب قد يشير إلى PDF في Drive، واليوميات قد تشير إلى Photos أو معاينة Drive. النسخ الاحتياطية تشمل نصوص Markdown النشطة وبيانات المرفقات بحسب ما يشرحه دليل Markdown.
- **الشات الثانية (إدارة البيانات):** تنفذ طلبات المستخدم التي تغير سجلاته وملفات Markdown فقط، مثل إضافة أو تعديل أو تنظيم المحتوى. قبل التغيير تحدد الحساب وVault الصحيح ونوع السجل وروابطه، وتحافظ على `hz_id` والمعرّفات والعلاقات والتواريخ والمرفقات وسلامة YAML والنص. لا تطور التطبيق ولا تغيّر الشيفرة أو مخطط البيانات من تلقاء نفسها. تراجع `docs/markdown.md` والمستندات المرتبطة قبل التعديل، وتتأكد من التغييرات الناتجة دون كشف محتوى خاص في المخرجات.
- مراجع أساسية: `docs/markdown.md` لهندسة الملفات، `docs/deployment.md` و`docs/cloud-run.md` للنشر والنقل، `docs/feature-matrix.md` و`docs/acceptance.md` لحالة الوظائف والتحقق. اقرأ أحدث التعديلات في Git لأن بعض الأدلة قد تكون أقدم من المصدر الحالي.
- **مجلد المشروع:** `/home/hassanhozayen/Projects/Personal Life OS`، والمستودع التطبيقي داخله `/home/hassanhozayen/Projects/Personal Life OS/hz-life-os-next`.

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

## تعليمات استمرارية العمل لأي AI

هذا الملف هو سجل التسليم الحي للمشروع. حدّث هذا README لحظيًا أثناء سير العمل، لا في نهايته فقط: سجّل الطلب والخطة فور فهمهما، ثم حدّثه بعد كل مرحلة أو تغيير مهم، وبعد التحقق، وقبل أي تسليم أو انقطاع أو اقتراب من حد السياق/الكوتة. سجّل آخر خطوة مكتملة، والملفات التي تغيرت، وما يجري الآن، وما بقي، والخطوة التالية الدقيقة التي يستطيع نموذج آخر تنفيذها. إذا لم تستطع حفظ التحديث أثناء التنفيذ، افعل ذلك عند أول فرصة وقبل الانتقال إلى عمل آخر. حدّث حالة التسليم الحالية بدل تراكم معلومات قديمة متعارضة، وانقل ما لم يعد جاريًا إلى سجل موجز عند الحاجة. ميّز بوضوح بين الخطة المقترحة والخطة التي وافق عليها المستخدم وبين ما نُفّذ فعلًا؛ لا تكتب أن تغييرًا أو اختبارًا أو نشرًا نجح دون دليل. لا تضع أسرارًا أو بيانات شخصية للمستخدم في README. حافظ على التوثيق التقني الموجود، واجعل تحديث الاستمرارية بالعربية الواضحة ما لم يطلب المستخدم لغة أخرى.
