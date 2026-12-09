# HZ Life OS

## ملخص التسليم للنموذج التالي — 9 ديسمبر 2026

- **عن المشروع:** تطبيق عربي لإدارة الحياة الشخصية، مبني بواجهة مشتركة للويب وWindows وLinux وAndroid. يشمل المهام والعادات والكتب والمعرفة والعلاقات واليوميات والماليات والتقويم والمزامنة.
- **الطلب الحالي المعتمد من المستخدم (9 ديسمبر 2026 — إصلاح مزامنة Apps Script وإشعارات Android):**
  1. إصلاح فشل المزامنة مع رسالة الخطأ الحمراء في نسخة **Google Apps Script** (خصوصًا عند بقاء تبويب المتصفح مفتوحًا لأيام على كمبيوتر العمل ثم العودة إليه).
  2. إصلاح عمل **إشعارات تطبيق Android** على نظام إشعارات أندرويد نفسه.
  3. الالتزام بالسايكل الكاملة المعتمدة: تطبيق الإصلاحات على جميع النسخ، اختبار الكل، ونشر الإصدار **`0.10.3`** (`versionCode 26`) على Cloud Run وApps Script وGitHub Releases وLinux Flatpak المحلي.
- **الخطة المعتمدة (الإصدار `0.10.3` / Android `versionCode 26`):**
  1. **مزامنة Apps Script واستقرار الجلسات الطويلة:**
     - إضافة مهلة أمان وتصنيف واضح لأخطاء انتهاء جلسة `google.script.run` / `401` (`src/vault/syncErrors.ts`, `src/vault/google.ts`) مع إعادة المحاولة تلقائيًا مرة واحدة عند `401` بتجديد رمز الدخول (`src/vault/nativeGoogle.ts`) وحماية قراءة JSON في `Code.gs` و`nativeGoogle.ts`.
     - إظهار سبب خطأ المزامنة الفعلي في الشريط العلوي (`src/components/Shell.tsx`) والإعدادات (`src/apps/SyncSettingsApp.tsx`) مع زر **«تحديث الجلسة»** (`target="_top"` لرابط Apps Script) لتجديد الجلسة بنقرة واحدة، وفصل أخطاء التقويم الثانوية عن حالة سحابة Drive (`src/store/LifeOSContext.tsx`)، واستخدام `todayIso()` الحي بدل `TODAY_ISO` الثابت في التذكيرات والميزانيات.
  2. **إشعارات نظام Android:**
     - ترقية قناة التنبيهات إلى `hz-reminders-v2` بأهمية `IMPORTANCE_HIGH` مع الاهتزاز والشارة، واستبدال أيقونة الإشعار الصغيرة بمتجه أحادي اللون (`hz_notification_icon.xml`)، وإضافة `MY_PACKAGE_REPLACED` وإعادة جدولة جميع التنبيهات غير المرسلة تلقائيًا مع منع التكرار (`Reminders.java`, `AndroidManifest.xml`).
     - طلب إذن `POST_NOTIFICATIONS` تلقائيًا على Android 13+ عند الإطلاق وعند التفعيل، ومعالجة `onRequestPermissionsResult` في `MainActivity.java`، وحماية `SyncJob.updateSystem` من أي فشل جانبي في مخزن الأسرار.
     - استبدال الزر الوهمي «أذونات إشعارات Android / محاكاة المنع» في مركز التنبيهات (`src/components/Shell.tsx`) بحالة أذونات النظام الحقيقية مع أزرار التفعيل وإرسال إشعار تجريبي مباشر.
  3. **التحقق والنشر الشامل:** اختبارات TypeScript والوحدات، التحقق المحلي، ثم البناء والتوقيع والنشر على Cloud Run وApps Script وGitHub Releases (`v0.10.3`) وLinux Flatpak المحلي.
- **الحالة الجارية:**
  - **آخر خطوة مكتملة (الإصدار `0.10.3` / Android `versionCode 26` — 9 ديسمبر 2026):**
    1. **مزامنة Google Apps Script واستقرار الجلسات الطويلة:** إضافة `src/vault/syncErrors.ts` واختباراته `src/vault/syncErrors.test.ts`، ومهلة 45 ثانية وتصنيف انتهاء جلسة `google.script.run` في `src/vault/google.ts`، وإعادة المحاولة التلقائية مرة واحدة عند `401` وتجديد التوكن وقراءة JSON الآمنة في `src/vault/nativeGoogle.ts` و`platforms/apps-script/Code.gs`، وشريط استعادة الجلسة مع زر **«تحديث الجلسة»** (`target="_top"`) في `src/components/Shell.tsx` و`src/apps/SyncSettingsApp.tsx`، وفصل أخطاء التقويم الثانوية عن سحابة Drive واستخدام `todayIso()` الحي في `src/store/LifeOSContext.tsx` و`src/vault/summaries.ts`.
    2. **إشعارات نظام Android وكل المنصات:** ترقية قناة Android إلى `hz-reminders-v2` بأهمية `IMPORTANCE_HIGH` وأيقونة `hz_notification_icon.xml`، وإضافة `MY_PACKAGE_REPLACED` وإعادة جدولة المنبّهات غير المرسلة مع منع التكرار وتنبيه انتهاء جلسة التركيز في `Reminders.java` و`FocusWidget.java` و`AndroidManifest.xml`، وطلب إذن `POST_NOTIFICATIONS` تلقائيًا على Android 13+ ومعالجة النتيجة في `MainActivity.java` و`NotificationSetup.java`، وحماية `SyncJob.updateSystem`؛ واستبدال الزر الوهمي «محاكاة المنع» في `Shell.tsx` بحالة أذونات النظام الحقيقية وزر «إشعار تجريبي» لكل المنصات؛ وإضافة `platforms/linux/reminders.cjs` (+ `reminders.test.cjs`) لإعادة المزامنة بعد السكون/فتح الشاشة في **Linux وWindows** وتوسيع التنبيهات داخل التطبيق في **Apps Script/Web** لتشمل جميع أنواع التذكيرات.
    3. **التحقق والاختبار الفعلي المنفذ:**
       - `tsc --noEmit`: نجاح بدون أخطاء.
       - اختبارات الوحدات: `62/62` في `src/**/*.test.ts` و`17/17` في `platforms/` (بما يشمل `reminders.test.cjs` و`syncErrors.test.ts` و`sharedWorkspace.test.ts`).
       - **الويب (Cloud Run / المتصفح):** التحقق الحي في المتصفح المحلي (`127.0.0.1:3000`) من `/hz-notifications.js` (`200`)، ومركز التنبيهات، ونجاح «إشعار تجريبي» للمتصفح؛ والتحقق الحي من Cloud Run `hz-life-os-sync-0103` (`GET /` و`GET /hz-notifications.js` و`GET /assets/index-B0gvzuf4.js` كلها `200`).
       - **Apps Script:** النشر الحي `@24` على `AKfycbwcUwddtT6TjVE97dAIrmhg8tn9M3AHp_kgBYSXoIbKC2TOx9Hb7GV2xfVSzqwJBE9M`، وتوسيع التنبيهات داخل التطبيق لكل التذكيرات.
       - **Linux Flatpak:** بناء وتثبيت `0.10.3` محليًا، واختبار إشعار فعلي من داخل Flatpak إلى KDE Plasma 6.8.3 (`uint32 18`) واختبار Electron المباشر (`ELECTRON_NOTIFICATION_SUPPORTED=true`, `ELECTRON_NOTIFICATION_SHOWN=true`).
       - **Android:** بناء وتوقيع APK/AAB `0.10.3` (`versionCode 26`)، واجتياز `apksigner verify` وفحص `aapt2` (تأكيد `POST_NOTIFICATIONS` و`MY_PACKAGE_REPLACED` و`hz_notification_icon`).
       - **Windows:** التحقق من منطق المجدول المشترك (`reminders.cjs`) واختباراته وتضمينه في حزمة `package-web-desktop.py` (التشغيل الفعلي لملف `.exe` يتطلب نظام Windows).
  - **ما يجري الآن (`0.10.3` / Android `versionCode 26` — مكتمل ومنشور بالكامل):** لا يوجد عمل مفتوح حاليًا؛ اكتمل النشر والتحقق عبر **جميع النسخ**:
    - **Google Cloud Run الحي:** المراجعة **`hz-life-os-sync-0103`** بـ 100% من المرور، وتم التحقق من `GET /` (`200`) و`GET /hz-notifications.js` (`200`) و`GET /assets/index-B0gvzuf4.js` (`200`).
    - **Google Apps Script الحي:** النشر `@24` على الرابط المعتاد (`AKfycbwcUwddtT6TjVE97dAIrmhg8tn9M3AHp_kgBYSXoIbKC2TOx9Hb7GV2xfVSzqwJBE9M`).
    - **GitHub Releases (`latest`):** إصدار **`v0.10.3`** (`1b1ffc6`) بجميع الحزم الـ 9 (`uploaded`) ونجاح `native-updates.yml` (`48403246312`).
    - **Linux Flatpak المحلي:** محدّث إلى `0.10.3`.
  - **ما بقي:** لا شيء؛ على جهاز العمل فقط عمل **Refresh** لصفحة Apps Script مرة واحدة لاستلام النشر `@24` وجلسة جديدة، وعلى هاتف Android تحديث التطبيق إلى **`0.10.3`** (سواء عبر التحديث التلقائي داخل التطبيق أو من Release `v0.10.3`) والسماح بالإشعارات + «المنبّهات والتذكيرات» عند الطلب ثم تجربة **«إشعار تجريبي»** من مركز التنبيهات.
  - **الخطوة التالية الدقيقة:** انتظار طلب التطوير التالي من المستخدم، مع الالتزام بالسايكل الكاملة الموثّقة في `AGENTS.md`.
- **آخر ما أُنجز سابقًا (`0.10.0` – `0.10.2` — 6 ديسمبر 2026):**
  - إصلاح استحقاق المتابعة للأشخاص بلا خطة (`isFollowUpDue`)، ودعم الأرقام والإيميلات المتعددة في العلاقات والمديونيات، وإضافة تكامل **Google Contacts** الثنائي (`platforms/google-broker/contacts.mjs`, `src/vault/googleContacts.ts`) مع تفعيل `people.googleapis.com`.
  - نشر `0.10.2` (`versionCode 25`) على Cloud Run (`hz-life-os-contacts-0102`) وApps Script (`@23`) وGitHub Releases (`v0.10.2` بجميع الحزم الـ 9 ونجاح `native-updates.yml`) وتحديث Linux Flatpak المحلي.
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
