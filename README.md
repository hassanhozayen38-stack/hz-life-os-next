# HZ Life OS

## ملخص التسليم للنموذج التالي — 6 ديسمبر 2026

- **عن المشروع:** تطبيق عربي لإدارة الحياة الشخصية، مبني بواجهة مشتركة للويب وWindows وLinux وAndroid. يشمل المهام والعادات والكتب والمعرفة والعلاقات واليوميات والماليات والتقويم والمزامنة.
- **الطلب الحالي المعتمد من المستخدم (6 ديسمبر 2026 — دفعة العلاقات وGoogle Contacts):**
  1. ربط **Google Contacts** تلقائيًا عند تسجيل الدخول بحساب Google، وإتاحة ربط أي شخص يُضاف أو يُعدّل بجهة اتصال موجودة في Google Contacts، وبالعكس إنشاء/تحديث جهة الاتصال في Google Contacts تلقائيًا إذا لم تكن موجودة.
  2. دعم حفظ نفس البيانات في التطبيق وفي Google Contacts (إضافة عدة أرقام هاتف مع تصنيفاتها، وإضافة البريد الإلكتروني أو عدة عناوين، وتاريخ الميلاد) ومزامنتها ثنائيًا.
  3. إصلاح خطأ ظهور الأشخاص غير المضبوطة لهم خطة متابعة في الصفحة الرئيسية كـ«متابعة مستحقة»، بحيث لا يظهر تذكير التواصل إلا للأشخاص المفعّلة لهم خطة متابعة فقط.
  4. توفير ربط تلقائي للأشخاص الحاليين بجهات اتصالهم الصحيحة في Google Contacts فور الربط (مع إمكانية المراجعة والربط اليدوي داخل التطبيق دون تعديل ملفات Vault الخاصة بالمستخدم يدويًا من خارج التطبيق).
- **الخطة المعتمدة (الإصدار `0.10.0` / Android `versionCode 23`):**
  1. إصلاح منطق استحقاق المتابعة (`isFollowUpDue`) في `src/utils/contacts.ts` و`src/apps/HomeDashboard.tsx` و`src/apps/RelationshipsApp.tsx` و`src/vault/summaries.ts` بحيث يُستبعد أي شخص بلا `nextFollowUpDate`.
  2. توسيع نموذج `PersonItem` في `src/types/lifeos.ts` و`src/utils/contacts.ts` لدعم `phones` متعددة و`emails` متعددة و`googleContactResourceName` و`googleContactSyncedAt` مع الحفاظ الكامل على التوافق الخلفي مع `phone` و`email` و`phoneOrEmail` والديون والـ Widgets.
  3. إضافة `platforms/google-broker/contacts.mjs` (نطاق `https://www.googleapis.com/auth/contacts` + قراءة وإنشاء وتحديث جهات الاتصال عبر Google People API) واختباراته `contacts.test.mjs`، وتحديث `platforms/google-broker/server.mjs` و`scripts/package-web-desktop.py` و`src/vault/nativeGoogle.ts`.
  4. بناء محرك المطابقة والربط التلقائي والمزامنة الثنائية في `src/vault/googleContacts.ts` واختباراته `googleContacts.test.ts`، ودمجه في `src/store/LifeOSContext.tsx` و`src/components/ContactFields.tsx` و`src/apps/RelationshipsApp.tsx`.
  5. تشغيل `tsc --noEmit` وكافة الاختبارات، التحقق المرئي والتفاعلي في المتصفح المحلي، ثم رفع الإصدار إلى `0.10.0` (`versionCode 23`) وبناء ونشر حزم GitHub Release `v0.10.0` وتحديث Flatpak المحلي (مع توضيح خطوة تفعيل `people.googleapis.com` ونشر Cloud Run لتفعيل الصلاحية على الويب الحي).
- **الحالة الجارية:**
  - **آخر ما أُنجز (الإصدار `0.10.0` / Android `versionCode 23` — 6 ديسمبر 2026):**
    1. إصلاح خطأ ظهور الأشخاص غير المضبوطة لهم خطة متابعة في الصفحة الرئيسية (`isFollowUpDue` في `src/utils/contacts.ts` و`src/apps/HomeDashboard.tsx` و`src/vault/summaries.ts`)، وإخفاء صف المتابعة وزر «تواصلت اليوم» من بطاقات الأشخاص الذين بلا خطة متابعة في `src/apps/RelationshipsApp.tsx`.
    2. دعم عدة أرقام هاتف وعدة عناوين بريد إلكتروني وربط Google Contacts في نموذج `PersonItem` (`src/types/lifeos.ts`، `src/utils/contacts.ts`، `src/components/ContactFields.tsx`، `src/vault/debtPlans.ts`، `src/apps/Debts.tsx`) بحيث تُحفظ وتُعرض في العلاقات والمديونيات مع الحفاظ على التوافق الخلفي.
    3. إضافة تكامل **Google Contacts** (نطاق `https://www.googleapis.com/auth/contacts` وواجهات Google People API في `platforms/google-broker/contacts.mjs` و`server.mjs` و`scripts/package-web-desktop.py` و`src/vault/nativeGoogle.ts`) مع اختبارات `platforms/google-broker/contacts.test.mjs`.
    4. بناء محرك المطابقة والربط التلقائي والمزامنة الثنائية في `src/vault/googleContactsMatch.ts` و`src/vault/googleContacts.ts` واختباراته `src/vault/googleContacts.test.ts`، ودمجه في `src/store/LifeOSContext.tsx` و`src/apps/RelationshipsApp.tsx` و`src/components/ContactFields.tsx` و`src/apps/Debts.tsx` (ربط تلقائي للأشخاص الحاليين بما يشمل أشخاص المديونيات، واختيار/استيراد من Google Contacts، وإنشاء وتحديث جهات الاتصال تلقائيًا على Google Contacts عند الحفظ).
    5. **التحقق والبناء المنفذ فعليًا:** اجتياز `tsc --noEmit` و`57/57` اختبارًا في `src/**/*.test.ts` و`15/15` اختبارًا في `platforms/`؛ والتحقق المرئي والتفاعلي في المتصفح المحلي (`127.0.0.1:3000`) من الأرقام والإيميلات المتعددة في العلاقات والمديونيات واختفاء طلب المتابعة للأشخاص غير المضبوطة لهم خطة من الرئيسية والعلاقات؛ وبناء وتوقيع حزم `0.10.0` (الويب وCloud Run وApps Script وLinux Flatpak وAndroid APK/AAB الموقّع والمتحقق منه بـ `apksigner`) وتحديث Flatpak المحلي إلى `0.10.0`.
  - **القاعدة الدائمة المعتمدة من المستخدم (6 ديسمبر 2026):** كل تعديل يُطبّق افتراضيًا على **جميع النسخ** (الويب: Cloud Run وApps Script، ولينكس وويندوز وأندرويد) إلا إذا حُددت نسخة بعينها، ثم يُختبر الكل، ثم يُنشر على نسختَي الويب الحيتين + GitHub Releases + Linux Flatpak المحلي (موثّق أيضًا في `AGENTS.md`).
  - **ما يجري الآن (`0.10.2` / Android `versionCode 25`):** لا يوجد عمل مفتوح حاليًا؛ اكتمل النشر والتحقق عبر **جميع النسخ**:
    - **Google Cloud Run الحي:** تفعيل `people.googleapis.com` ونشر المراجعة **`hz-life-os-contacts-0102`** بـ 100% من المرور والتحقق من `GET /` (`200`) و`GET /assets/index-DjDgvVfL.js` (`200`).
    - **Google Apps Script الحي:** النشر `@23` على الرابط المعتاد (`AKfycbwcUwddtT6TjVE97dAIrmhg8tn9M3AHp_kgBYSXoIbKC2TOx9Hb7GV2xfVSzqwJBE9M`).
    - **GitHub Releases (`latest`):** إصدار **`v0.10.2`** بجميع الحزم الـ 9 (`uploaded`) ونجاح `native-updates.yml` (`47705842221`).
    - **Linux Flatpak المحلي:** محدّث إلى `0.10.2`.
  - **ما بقي:** لا شيء في هذه الدفعة؛ فقط على المستخدم عمل **Refresh** لصفحة الويب والضغط على **«ربط Google Contacts»** مرة واحدة في شاشة العلاقات لمنح صلاحية Google Contacts وبدء الربط التلقائي للأشخاص الحاليين وأشخاص المديونيات.
  - **الخطوة التالية الدقيقة:** انتظار طلب التطوير التالي من المستخدم، مع الالتزام بالسايكل الكاملة الموثّقة في `AGENTS.md`.
- **آخر ما أُنجز سابقًا:** الإصدار **`v0.9.5`** (`1738f2c` / `d10fa18` بتاريخ 6 ديسمبر 2026) نُشر على GitHub Releases بجميع الحزم الـ 9 وتُحدّث Flatpak المحلي إلى `0.9.5` (إصلاح إشعارات الديون للدفعة الحالية فقط، إخفاء زر سلة الديون، تسريع المزامنة بكاش Drive والتنزيل المتوازي، وأيقونة السحابة المتحركة بجانب البحث). يصف `docs/acceptance.md` اختبارات أقدم وحدود قبول ما تزال مفتوحة.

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
