# بناء ونشر HZ Life OS

## تجربة الويب الشخصية

تنشر حزمة Apps Script الحالية بالإتاحة `MYSELF` وتعمل بهوية المستخدم الذي يفتحها. يستخدم النشر المشروع الافتراضي المرتبط بمشروع Apps Script، فيما يظل مشروع Google Cloud ‏`hz-life-os-next` جاهزًا لتكامل عميل النظام. عند فتح نسخة التجربة للمرة الأولى، يعرض Google موافقة الوصول لحساب المالك.

1. ابنِ الحزمة عبر `npm run build:gas`. اربط مجلد `build/apps-script` بالمشروع المخصص للتجربة باستخدام ملف `.clasp.json` محلي.
2. ارفع الملفات وانشر إصدارًا جديدًا على النشر نفسه للحفاظ على عنوان `/exec`. إذا أنشأت نشرًا من المحرر، اختر Web app والمالك فقط تحت **Who has access**.
3. يستخدم Drive صلاحية `drive.file` والتقويم صلاحية `calendar.events.readonly`، إضافة إلى هوية البريد واتصال Apps Script بالخدمات. يقرأ التطبيق أحداث التقويم الأساسي. فتح PDF موجود سابقًا يحتاج منح الوصول إلى الملف عبر Picker عند عدم إتاحته للتطبيق. اضبط `GOOGLE_PROJECT_NUMBER` و`GOOGLE_PICKER_KEY` عند تهيئة Picker و`UNSPLASH_ACCESS_KEY` لتفعيل بحث Unsplash. [نشر Apps Script](https://developers.google.com/apps-script/guides/web) · [صلاحيات Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)

### تفويض Google Photos مع Drive وCalendar

لتفعيل المنتقي الرسمي على الويب، اربط Apps Script بمشروع Google Cloud قياسي مفعّل فيه `photospicker.googleapis.com` وواجهتا Drive وCalendar. ابنِ الحزمة باستخدام `HZ_GOOGLE_PHOTOS_PICKER=1 npm run build:gas`. يصبح نطاق `photospicker.mediaitems.readonly` جزءًا من طلب التفويض نفسه، ويُستخدم فقط للصور التي يختارها المستخدم. يستخدم وسيط OAuth للعملاء الأصليين النطاقات الثلاثة في الطلب نفسه. تحتاج الحسابات القديمة إلى تحديث التفويض مرة واحدة بعد تفعيل النطاق الجديد. [تهيئة Google Photos Picker](https://developers.google.com/photos/overview/configure-your-app)

تجربة المالك الحالية تستخدم مشروع Apps Script الافتراضي. يلزم تدبير نقل مخزن Drive الحالي قبل تبديل المشروع لأن وصول `drive.file` وتفويض المستخدم مرتبطان بمشروع OAuth. تتاح في التجربة روابط Google Photos والنسخ الخاصة في Drive التي يختارها المستخدم من منتقي الجهاز. [مشاريع Cloud في Apps Script](https://developers.google.com/apps-script/guides/cloud-platform-projects)

## وسيط OAuth للينكس وأندرويد

انشر `platforms/google-broker` كخدمة HTTPS، مثل Cloud Run. يتطلب Cloud Run إعداد حساب الفوترة لدى المالك. اضبط عنوان إعادة توجيه OAuth من نوع Web application على `<PUBLIC_ORIGIN>/oauth/callback`. ثبّت Firestore للمشروع، وحدد TTL على حقل `expiresAt` لمجموعة `hzOAuthTickets`. شغّل الخدمة بحساب مخصص يستطيع قراءة وكتابة تلك التذاكر فقط وقراءة أسرار التشغيل المعينة له.

| إعداد التشغيل | القيمة |
|---|---|
| `PUBLIC_ORIGIN` | أصل HTTPS لخدمة الوسيط، بدون الشرطة الأخيرة |
| `GOOGLE_CLIENT_ID` و`GOOGLE_CLIENT_SECRET` | بيانات عميل OAuth في المشروع نفسه. احفظ السر في Secret Manager |
| `TICKET_ENCRYPTION_KEY` | مفتاح عشوائي 32 بايت بترميز base64، محفوظ في Secret Manager |
| `ALLOWED_ORIGINS` | أصول التطبيق `hzlife://app,https://app.hzlife.invalid` |
| `ALLOWED_GOOGLE_EMAILS` | عناوين حسابات Google التي يمكنها الدخول، مفصولة بفواصل |
| `GOOGLE_PROJECT_NUMBER` و`GOOGLE_PICKER_KEY` | إعداد مشروع Drive Picker |
| `UNSPLASH_ACCESS_KEY` | مفتاح Unsplash المقيد بخدمة الوسيط |

يُبنى التطبيقان الأصليان مع `VITE_GOOGLE_BROKER_URL` في ملف بيئة محلي. يفتح عميل النظام المتصفح الافتراضي لطلب حساب Google. يحفظ الجهاز الجلسة المشفرة عند وصول نتيجة التفويض، ثم يفتح مساحة الحساب. يُختبر الإلغاء، تبديل الحساب، تجديد الجلسة في الخلفية، القراءة من جهاز ثانٍ، واحتفاظ كل مساحة بملفاتها غير المزامنة قبل الاعتماد. [Cloud Run](https://cloud.google.com/run/docs/quickstarts/build-and-deploy) · [OAuth للتطبيقات التي تستخدم خادم ويب](https://developers.google.com/identity/protocols/oauth2/web-server)

## توقيع أندرويد

متغيرات Gradle هي `HZ_ANDROID_KEYSTORE` و`HZ_ANDROID_STORE_PASSWORD` و`HZ_ANDROID_KEY_ALIAS` و`HZ_ANDROID_KEY_PASSWORD`. احفظ مخزن المفاتيح خارج المصدر وفي نسخة احتياطية مشفرة يمكن للمالك استعادتها. المفتاح المستخدم هنا أُنشئ محليًا في `~/.local/share/hz-life-os-release/android-release.p12` باسم `hz-life-os` وصلاحية ملف `600`. تبقى كلمة مروره في ملف منفصل في المجلد نفسه.

```sh
npm run build
gradle -p platforms/android assembleRelease bundleRelease
apksigner verify --verbose --print-certs platforms/android/app/build/outputs/apk/release/app-release.apk
```

هوية حزمة الإصدار هي `io.github.hassanhozayen38_stack.hzlifeos.next`. ارفع `versionCode` واستخدم الهوية والشهادة نفسيهما للتحديث المباشر. يحدد مالك التطبيق إعداد Play App Signing قبل أي نشر على Google Play.

## لينكس والتنبيهات

مع تفعيل خيار Tray، يخفي زر إغلاق النافذة واجهة التطبيق ويترك العملية نشطة. يوقف أمر **خروج** العملية وما تديره من مؤقتات ومزامنة، ويوقف تسجيل الخروج من جلسة سطح المكتب العملية أيضًا. Flatpak يعزل العملية عن ملفات المستخدم خارج مساحة التطبيق، ويشغّل Chromium داخل عزل Flatpak باستخدام `--no-sandbox`. يحجب التطبيق تكامل Node عن صفحة الواجهة ويقيّد قناة الأوامر بالصفحة المحلية.

تستخدم تنبيهات Android قناة النظام وAlarmManager. عندما يغيب إذن التنبيه الدقيق يستخدم التطبيق تنبيهًا تقريبيًا. رفض إذن الإشعارات يمنع عرض الإشعار. إيقاف التطبيق إجباريًا يمنع تسليم التنبيهات إلى أن يُفتح من جديد. تُعاد جدولة المواعيد من بيانات الجهاز عند إقلاع Android. يجدول Android مزامنة دورية عند توافر الشبكة بعد ربط حساب بوسيط OAuth. يعيد JobScheduler استخدام الواجهة إن بقيت حية أو يبدأ نسخة مخفية من محرك التطبيق عند إغلاقها. يحدد النظام توقيت التنفيذ الفعلي، وتبدأ دورية الطلب من 15 دقيقة. [Android App Widgets](https://developer.android.com/develop/ui/views/appwidgets/overview)
