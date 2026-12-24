# HZ Life OS

## ملخص التسليم للنموذج التالي — 24 ديسمبر 2026

- **عن المشروع:** تطبيق عربي لإدارة الحياة الشخصية، مبني بواجهة مشتركة للويب وWindows وLinux وAndroid. يشمل المهام والعادات والكتب والمعرفة والعلاقات واليوميات والماليات والتقويم والمزامنة.
- **الطلب الحالي المعتمد من المستخدم (24 ديسمبر 2026 — إصلاح تنبيهات المهام المبكرة + رجوع وتدوير Android + قارئ PDF للصفحات المزدوجة + فتح التسجيل لأي Gmail):**
  1. إصلاح ظهور تذكير المهمة في قائمة **التنبيهات** قبل موعده الفعلي (مثال: مهمة يوم الأحد بتذكير قبلها بيوم ظهرت فورًا يوم الخميس).
  2. إصلاح إيماءة الرجوع (Back Gesture) في تطبيق Android بحيث ترجع للصفحة/القسم السابق أو تغلق الكتاب/النافذة بدل الخروج المباشر من التطبيق.
  3. تحسين قارئ كتب PDF للصفحات الأفقية المزدوجة (صفحتين في صفحة واحدة) بحيث يفتح مكبّرًا بملء الشاشة تلقائيًا، ويتيح السحب يمينًا ويسارًا بين نصفي الصفحة، وعند الوصول للحافة والسحب مجددًا يقلب للصفحة التالية/السابقة.
  4. إصلاح خروج تطبيق Android من الكتاب المفتوح عند تدوير الهاتف بالعرض (`configChanges`).
  5. السماح لأي حساب Gmail بالتسجيل في التطبيق بدون حصره على حسابين (`ALLOWED_GOOGLE_EMAILS=*` دون أي تكلفة إضافية) ونشر الإصدار **`0.11.1`** (`versionCode 31`) على جميع المنصات.
- **الخطة المعتمدة (الإصدار `0.11.1` / Android `versionCode 31`):**
  1. إضافة `buildDueNotifications` في `src/vault/summaries.ts` واستخدامها في `src/store/LifeOSContext.tsx` لعرض التنبيهات المستحقة فعليًا فقط (`at <= now` خلال آخر 48 ساعة) دون عرض التذكيرات المستقبلية قبل موعدها، مع تحديث دوري كل 30 ثانية واختبارات وحدة.
  2. إضافة سجل تنقل داخلي و`window.hzHandleBack()` في `LifeOSContext.tsx` / `Shell.tsx` / `PdfReader.tsx` وربطه بـ `OnBackInvokedCallback` و`onBackPressed` في `MainActivity.java`، وإضافة `android:configChanges` لـ `MainActivity` في `AndroidManifest.xml` لمنع إعادة تحميل WebView عند تدوير الشاشة.
  3. إنشاء `src/apps/pdfSpread.ts` وتطوير `src/apps/PdfReader.tsx` للتكبير التلقائي للصفحات المزدوجة (2-up landscape)، والبدء من نصف الصفحة المناسب للقراءة العربية، والسحب الأفقي السلس مع تقليب الصفحة تلقائيًا عند السحب بعد الحافة.
  4. تحديث `ALLOWED_GOOGLE_EMAILS=*` على Cloud Run، وتشغيل جميع الاختبارات، ثم بناء ونشر `v0.11.1` على Cloud Run وApps Script وGitHub Releases وLinux Flatpak المحلي.
- **الحالة الجارية:**
  - **آخر خطوة مكتملة (الإصدار `0.11.1` / Android `versionCode 31` — 24 ديسمبر 2026):**
    1. إضافة `buildDueNotifications` في `src/vault/summaries.ts` واستخدامها مع تحديث دوري في `src/store/LifeOSContext.tsx` لعرض التنبيهات المستحقة فعليًا فقط (`at <= now` خلال آخر 48 ساعة) دون إظهار تذكيرات المهام المستقبلية قبل موعدها، مع إضافة اختبارات `src/vault/summaries.test.ts`.
    2. إضافة سجل التنقل الداخلي و`window.hzHandleBack()` و`registerBackHandler` في `src/vault/platform.ts` و`src/store/LifeOSContext.tsx` و`src/apps/PdfReader.tsx`، وربطها بـ `OnBackInvokedCallback` و`onBackPressed` في `MainActivity.java`، وإضافة `android:configChanges="orientation|screenSize|screenLayout|smallestScreenSize|keyboardHidden|uiMode"` في `AndroidManifest.xml` لمنع إعادة تحميل WebView أو الخروج من الكتاب عند تدوير الهاتف.
    3. إنشاء `src/apps/pdfSpread.ts` (+ اختبارات `src/apps/pdfSpread.test.ts`) وتحديث `src/apps/PdfReader.tsx` للتكبير التلقائي للصفحات المزدوجة (2-up landscape) بحيث تملأ الشاشة ارتفاعيًا وتبدأ من النصف الأيمن للقراءة العربية، مع سحب سلس بين نصفي الصفحة وتقليب تلقائي للصفحة التالية/السابقة عند السحب بعد الحافة.
    4. فتح `ALLOWED_GOOGLE_EMAILS=*` على Google Cloud Run للسماح لأي حساب Gmail بالتسجيل دون تكلفة إضافية.
    5. **التحقق المنفذ فعليًا:** اجتياز `tsc --noEmit` و`73/73` في `src/` و`20/20` في `platforms/`، بناء وتوقيع APK/AAB (`apksigner verify` ناجح)، نشر Apps Script (`@29`)، ونشر Cloud Run (`hz-life-os-fixes-0111` بـ 100% من المرور و`GET /` و`GET /assets/index-BiEpPrg8.js` = `200`).
  - **ما يجري الآن (`0.11.1` / Android `versionCode 31` — مكتمل ومنشور بالكامل):** لا يوجد عمل مفتوح حاليًا؛ اكتمل النشر والتحقق عبر **جميع النسخ**:
    - **Google Cloud Run الحي:** المراجعة **`hz-life-os-fixes-0111`** بـ 100% من المرور (`GET /` و`GET /assets/index-BiEpPrg8.js` = `200`) مع `ALLOWED_GOOGLE_EMAILS=*` (مفتوح لأي حساب Gmail دون تكلفة).
    - **Google Apps Script الحي:** النشر `@29` على الرابط المعتاد.
    - **GitHub Releases (`latest`):** إصدار **`v0.11.1`** (`daddae9`) بجميع الحزم الـ 9 (`uploaded`) ونجاح `distribution.yml` (`51596811419`) و`native-updates.yml` (`51597342387`).
    - **Linux Flatpak المحلي:** محدّث إلى `0.11.1`.
  - **ما بقي:** لفتح تسجيل أي حساب Gmail بالكامل من جهة Google أيضًا (مجانًا بـ \$0)، اضغط **Publish App** مرة واحدة في صفحة [Google Auth Platform → Audience](https://console.cloud.google.com/auth/audience?project=hz-life-os-next) لتحويل الحالة من `Testing` إلى `In Production`.
  - **الخطوة التالية الدقيقة:** انتظار طلب التطوير التالي من المستخدم.
- **آخر ما أُنجز سابقًا (`0.11.0` / Android `versionCode 30` — 16 ديسمبر 2026):**
  - إضافة كتالوج أشكال الكروت المصرية للبنوك وشركات التمويل والدفع والترقية التلقائية للمحافظ الحالية، ونشر **`v0.11.0`** (`e3b02b3` / `fa86d97`) على Cloud Run (`hz-life-os-cards-0110b`) وApps Script (`@28`) وGitHub Releases (`v0.11.0` بجميع الحزم الـ 9) وLinux Flatpak المحلي.
- **آخر ما أُنجز سابقًا (`0.10.6` / Android `versionCode 29` — 12 ديسمبر 2026):**
  - إصلاح «تجديد ربط حساب Google» وتحديث Android التلقائي، ونشر **`v0.10.6`** (`4bfd31c`) على Cloud Run (`hz-life-os-relink-0106`) وApps Script (`@27`) وGitHub Releases (`v0.10.6` بجميع الحزم الـ 9) وLinux Flatpak المحلي.
- **آخر ما أُنجز سابقًا (`0.10.5` / Android `versionCode 28` — 11 ديسمبر 2026):**
  - تمرير OAuth Callback لنسخة Apps Script عبر `script.google.com` (`doGet` -> `/oauth/gas-callback`) لتجاوز حظر Zscaler لـ `*.run.app`، وإضافة رابط Apps Script في **Authorized redirect URIs** بـ Google Cloud Console، ونشر `v0.10.5` على Cloud Run (`hz-life-os-gas-oauth-0105`) وApps Script (`@26`) وGitHub Releases (`v0.10.5` بجميع الحزم الـ 9) وLinux Flatpak المحلي.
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
