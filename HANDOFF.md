# HZ Life OS — سجل التسليم الداخلي (Developer Handoff)

> ملاحظة: نُقل سجل التسليم الداخلي من `README.md` إلى هذا الملف حتى تبقى صفحة GitHub الرئيسية (`README.md`) نظيفة وجاهزة للجمهور دون روابط نسخ الويب.

## ملخص التسليم — 26 ديسمبر 2026 (`v0.13.5` / Android `versionCode 39`)

- **ما تم تنفيذه والتحقق منه في `v0.13.5`:**
  1. **عرض عنوان المهمة داخل إشعارات المهام على جميع المنصات**: تحديث `buildReminders` و`buildDueNotifications` في [summaries.ts](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/src/vault/summaries.ts) ليظهر عنوان المهمة مباشرة (`تذكير بمهمة: <عنوان المهمة>` / `Task Reminder: <title>`) في إشعارات Android وسطح المكتب والويب ومركز التنبيهات، مع إضافة اختبار وحدة في [summaries.test.ts](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/src/vault/summaries.test.ts).
  2. **نافذة تحديث في منتصف الشاشة مع شريط تحميل حي**: تطوير [NativeUpdateControl.tsx](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/src/components/NativeUpdateControl.tsx) لعرض نافذة واضحة في منتصف الشاشة عند توفر إصدار جديد للتطبيق، وعند الضغط على «تحديث التطبيق الآن» يظهر شريط تحميل حي بالنسبة المئوية والميجابايت ومراحل التنزيل والتحقق والتثبيت، مع دعم تتبع التقدم الحقيقي في [NativeUpdate.java](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/platforms/android/app/src/main/java/io/github/hassanhozayen38_stack/hzlifeos/NativeUpdate.java) و[native-update.cjs](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/platforms/linux/native-update.cjs) و[main.cjs](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/platforms/linux/main.cjs).

## ملخص التسليم — 24 ديسمبر 2026 (`v0.13.4` / Android `versionCode 38`)

- **إصلاح عاجل للمزامنة في جميع المنصات (`v0.13.4`):**
  1. تثبيت عنوان خادم التفويض الافتراضي `https://hz-life-os-992900006219.us-central1.run.app` كقيمة احتياطية آمنة في [nativeGoogle.ts](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/src/vault/nativeGoogle.ts) و[FinanceShare.tsx](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/src/apps/FinanceShare.tsx) و[build-apps-script.mjs](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/scripts/build-apps-script.mjs) لمنع خطأ «خدمة تفويض Google غير مهيأة في هذا الإصدار» نهائيًا حتى عند البناء المحلي بدون متغير بيئة.
  2. عزل فحص `heartbeatAuthorizedDevice` داخل `syncNow()` في [LifeOSContext.tsx](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/src/store/LifeOSContext.tsx) وتجاوزه في وضع Apps Script التقليدي ([google.ts](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/src/vault/google.ts)) بحيث لا يعطّل أي خطأ عابر مزامنة Google Drive (مع استمرار الإيقاف الفوري فقط عند إنهاء الجلسة فعليًا).

## ملخص التسليم — 24 ديسمبر 2026 (`v0.13.3` / Android `versionCode 37`)

- **ما تم تنفيذه والتحقق منه في `v0.13.3`:**
  1. بناء محرك ترجمة إنجليزية شامل للتطبيق بالكامل ([enTranslator.ts](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/src/i18n/enTranslator.ts)) وربطه مع [Shell.tsx](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/src/components/Shell.tsx) و[App.tsx](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/src/App.tsx) (`<Shell key={lang}>`) لترجمة **جميع الـ 12 تطبيقًا بالكامل** (الرئيسية، المهام، التقويم، العادات، مكتبتي، PARA، التركيز، المعرفة وSRS، الماليات بجميع تبويباتها: المعاملات وتقارير المصاريف والأقسام والميزانيات والديون، العلاقات، اليوميات، والمزامنة والإعدادات بجميع تبويباتها) بالإضافة إلى القوائم والنوافذ المنبثقة وتلميحات الأدوات والبحث السريع ومركز التنبيهات.
  2. إجراء فحص آلي حي على المتصفح لكل الصفحات الـ 12 وجميع التبويبات الفرعية والنوافذ في الوضع الإنجليزي (`0` تسربات لواجهة المستخدم) مع التحقق من العودة الفورية النظيفة للغة العربية (`dir="rtl"`, `lang="ar"`) دون أي فقدان.
  3. نجاح كامل الاختبارات: `tsc --noEmit` (0 أخطاء)، اختبارات `src/` (**74/74**)، واختبارات `platforms/` (**21/21**).
  4. بناء ونشر `v0.13.3` على جميع المنصات (Cloud Run، Apps Script، Android APK/AAB `versionCode 37`، Windows Setup `.exe` + Portable `.zip`، Linux Arch/AUR `.pkg.tar.zst` + `.deb` + `Flatpak` + `tar.gz`، وإضافة المتصفح) وتحديث GitHub Release `v0.13.3` بدون أي حزم ويب.

## ملخص التسليم — 24 ديسمبر 2026 (`v0.13.1` / Android `versionCode 35`)

- **ما تم تنفيذه في `v0.13.1`:**
  1. إزالة أيقونة `HZ Life OS` القديمة المتبقية من اختبار Wine السابق (`~/.local/share/applications/wine/Programs/HZ Life OS.desktop` وأيقوناتها ومجلد `build/windows-smoke-*`).
  2. استكمال ترجمة القوائم والنوافذ بين العربية والإنجليزية (`Shell.tsx`، `appRegistry.ts`، `SyncSettingsApp.tsx`، `HomeDashboard.tsx`، `NativeUpdateControl.tsx`).
  3. إخفاء اختصارات لوحة المفاتيح بالكامل على تطبيق المحمول (`Android` والشاشات الضيقة).
  4. نقل صندوق تحديث التطبيق من أعلى الإعدادات إلى تبويبة منفصلة (`التحديثات` / `Updates`) على المنصات الأصلية، مع إبقاء البانر العلوي ظاهرًا تلقائيًا فقط عند وجود تحديث جديد متاح.
  5. قارئ PDF ([PdfReader.tsx](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/src/apps/PdfReader.tsx) و[sound.ts](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/src/utils/sound.ts)): الاحتفاظ بمستوى التكبير عند تقليب الصفحات مع استمرار أنميشن طيّ الصفحة ثلاثي الأبعاد، تحويل زر إظهار الشريط إلى أيقونة العين فقط بدون كلمة «الشريط»، وتطوير صوت تقليب الصفحة باستخدام ضجيج وردي متعدد المراحل ليكون واقعيًا وهادئًا.
  6. حقل الوقت ([DateTimePicker.tsx](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/src/components/DateTimePicker.tsx)): إدخال يدوي مباشر بنظام `AM/PM` على سطح المكتب، وويدجت ساعة تفاعلي (اختيار الساعة أولًا ثم الدقيقة + `AM/PM`) على الموبايل.

## ملخص التسليم السابق — 24 ديسمبر 2026 (`v0.13.0` / Android `versionCode 34`)

- **الطلب الحالي المعتمد من المستخدم:**
  1. بناء جميع النسخ المتبقية ما عدا iOS: **macOS (Apple Silicon + Intel)**، **Windows ARM64**، **Linux ARM64**، وحزم Linux الكاملة (**`.deb`**, **`.rpm` / dnf**, **`AppImage`**, **`AUR PKGBUILD + .SRCINFO`**, **`Flathub manifest`**)، و**إضافة المتصفح (Chrome / Edge Manifest V3)**.
  2. إتاحة **التشغيل التلقائي مع فتح النظام** و**البدء في الخلفية (System Tray)** في نسخ سطح المكتب داخل **تخصيص التطبيق**.
  3. نقل مسار ملفات Markdown المحلية الافتراضي لمكان ظاهر (`~/Documents/HZ Life OS`) مع إتاحة **تغيير مسارها** من **تخصيص التطبيق** (ومع ترحيل آمن تلقائي لأي ملفات قديمة).
  4. تحديث `README.md` بتصميم حديث للمستخدم العادي مع أيقونات التحميل في الأعلى **وإزالة نسخ الويب (Cloud Run / Apps Script) بالكامل من GitHub Releases وREADME** (مع إبقاء نشرهما الحي يعمل خلفيًا لحساب المالك).
  5. إزالة نسخة Flatpak المحلية من جهاز CachyOS وتثبيت حزمة **AUR (`hz-life-os-bin`)** محليًا.
  6. **التوقف قبل جعل المستودع عامًا (Public) وقبل تقديم Google Verification** حتى يراجع المستخدم صفحة GitHub الجديدة أولًا!

- **ما تم تنفيذه والتحقق منه فعليًا (`v0.13.0` / `versionCode 34`):**
  - **الكود والاختبارات:**
    - `tsc --noEmit`: 0 أخطاء؛ اختبارات `src/`: **74/74 ناجحة**؛ اختبارات `platforms/`: **21/21 ناجحة**.
    - التشغيل التلقائي (`system.autostart`) والبدء في الخلفية (`--hidden`) في [main.cjs](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/platforms/linux/main.cjs) و[SyncSettingsApp.tsx](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/src/apps/SyncSettingsApp.tsx).
    - المسار الظاهر لملفات Markdown (`~/Documents/HZ Life OS/<scope>`) مع الترحيل التلقائي الآمن واختيار/فتح/إعادة ضبط المسار من **تخصيص التطبيق**.
    - إضافة المتصفح Manifest V3 في [platforms/browser-extension/](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/platforms/browser-extension/manifest.json).
    - ملفات AUR ([PKGBUILD](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/platforms/aur/PKGBUILD)، [.SRCINFO](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/platforms/aur/.SRCINFO)، [aur-publish.workflow.yml](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/platforms/aur/aur-publish.workflow.yml)) وملفات Flathub ([io.github.hassanhozayen38_stack.HZLifeOS.yml](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/platforms/flathub/io.github.hassanhozayen38_stack.HZLifeOS.yml)، [metainfo.xml](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/platforms/flathub/io.github.hassanhozayen38_stack.HZLifeOS.metainfo.xml)) وسكربت حزم Linux ([package-linux-formats.sh](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/scripts/package-linux-formats.sh)).
    - تحديث [README.md](file:///home/hassanhozayen/Projects/Personal%20Life%20OS/hz-life-os-next/README.md) بتصميم حديث للجمهور وبأيقونات التحميل في الأعلى وبدون أي روابط أو حزم لنسخ الويب.
  - **النشر الحي (داخليًا للويب + GitHub Release `v0.13.0` للبورتات فقط):**
    - Apps Script: منشور حيًا `@32`.
    - Cloud Run: منشور حيًا `hz-life-os-ports-0130` (100% traffic، HTTP 200).
    - GitHub Release `v0.13.0` (الأحدث `--latest`، وتم حذف حزمتي `cloud-run` و`apps-script` منه): يضم `Android APK/AAB`، `Windows x64/ARM64`، `macOS Apple Silicon/Intel`، `Linux Flatpak / AppImage / .deb / Arch .pkg.tar.zst / x86_64 & arm64 tar.gz`، وإضافة المتصفح `browser-extension.zip`، و`SHA256SUMS-native-0.13.0.txt`.
    - تم تشغيل `native-updates.yml` بنجاح لتحديث قناة التحديث التلقائي.
  - **النظام المحلي (CachyOS):**
    - تم حذف نسخة Flatpak المحلية (`io.github.hassanhozayen38_stack.HZLifeOS`) مع إبقاء بيانات المستخدم آمنة.
    - حزمة Arch/AUR مبنية محليًا وجاهزة للتثبيت الفوري عبر `sudo pacman -U` في `artifacts/hz-life-os-bin-0.13.0-1-x86_64.pkg.tar.zst`.

- **الخطوة التالية الدقيقة (بانتظار مراجعة وموافقة المستخدم):**
  1. يراجع المستخدم صفحة GitHub الجديدة (`README.md`) أولًا.
  2. بعد الموافقة: جعل المستودع عامًا (`Public`)، ربط نشر AUR التلقائي (`AUR_SSH_PRIVATE_KEY`) وتقديم طلب Flathub PR، وبدء **Google OAuth App Verification** (مجاني \$0 لأن كل الصلاحيات Sensitive فقط).

- **القواعد الدائمة المعتمدة (`AGENTS.md`):**
  - كل تعديل يُطبّق على جميع المنصات، يُختبر بالكامل، يُنشر على Cloud Run وApps Script (داخليًا) وGitHub Releases (البورتات فقط)، مع إرفاق رابط تحميل APK المباشر تلقائيًا في الرد النهائي.
  - لا يتم تعديل ملفات Markdown الخاصة بالمستخدم يدويًا من خارج التطبيق.
