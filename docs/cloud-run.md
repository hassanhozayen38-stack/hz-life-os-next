# HZ Life OS على Google Cloud Run

حزمة Cloud Run تشغّل الواجهة ووسيط OAuth على عنوان HTTPS واحد. طلبات التقويم ومزامنة Drive وقراءة أجزاء الـPDF تعمل مع واجهات Google مباشرة. ينتهي الطلب قبل تحميل صفحات PDF الباقية، وتبقى الأجزاء المقروءة في ذاكرة جلسة القارئ. ينفذ الخادم تسجيل الدخول والتحقق من قائمة الحسابات المسموح لها وتخزين جلسات الويب المشفرة.

## إعداد الخدمة

1. اربط مشروع Google Cloud بحساب فوترة. فعّل Cloud Run وCloud Build وArtifact Registry وFirestore وSecret Manager وDrive وGoogle Picker وCalendar وPhotos Picker. استخدم قاعدة Firestore بوضع Native، وفعّل TTL على حقل `expiresAt` لمجموعتي `hzOAuthTickets` و`hzWebSessions`. يحتفظ `hzDriveWorkspaces` بمرجع المجلد المحجوز لكل حساب لمنع إنشاء مجلدات متكررة عند أول مزامنة متزامنة.
2. أنشئ عميل OAuth من نوع Web application في المشروع القياسي. عيّن عنوان الخدمة HTTPS في `PUBLIC_ORIGIN` بدون شرطة في النهاية، وأضف عنوان الإرجاع `<PUBLIC_ORIGIN>/oauth/callback` في إعدادات العميل. سجّل حسابات الاختبار في إعداد OAuth عند النشر في وضع Testing.
3. أنشئ هوية تشغيل للخدمة بصلاحيات قراءة وكتابة Firestore وقراءة الأسرار المعيّنة للخدمة. استخدم Secret Manager لمتغير `GOOGLE_CLIENT_SECRET` ولمفتاح التشفير `TICKET_ENCRYPTION_KEY` المكوّن من 32 بايت عشوائية بترميز base64.
4. عيّن `GOOGLE_CLIENT_ID` و`GOOGLE_PROJECT_NUMBER` و`GOOGLE_PICKER_KEY` و`ALLOWED_GOOGLE_EMAILS`. قيمة قائمة البريد عناوين الحسابات المصرح لها مفصولة بفواصل. عيّن `ALLOWED_ORIGINS=hzlife://app,https://app.hzlife.invalid` لعملاء ويندوز ولينكس وأندرويد. صلاحيات GitHub تتحكم في تنزيل المصدر، وقائمة البريد على الخادم تتحكم في الدخول للتطبيق.
5. فك `HZ-Life-OS-cloud-run.zip` وانشر محتواه كمصدر Dockerfile. اسمح بالوصول الشبكي إلى مسارات تسجيل الدخول فقط عن طريق حارس التطبيق، والذي يتحقق من هوية Google قبل إرجاع الواجهة أو بيانات الجلسة. ابدأ بـ 0 كحد أدنى للحاويات. بعد تعريف عنوان الخدمة، ابنِ نسخ الأجهزة مع `VITE_GOOGLE_BROKER_URL` مساويًا إلى نفس عنوان HTTPS. للبناء الآلي اجعل هذا المتغير باسم `VITE_GOOGLE_BROKER_URL` في إعدادات المستودع.
6. تحقق من رفض حساب خارج القائمة، ومن ظهور التقويم، ومن أن أي تعديل في ملف Markdown واختيار صور اليوميات يظهران على عميلين مختلفين.

[نشر Cloud Run من المصدر](https://docs.cloud.google.com/run/docs/deploying-source-code) · [إعداد Drive Picker](https://developers.google.com/workspace/drive/picker/guides/web-picker)

## نقل المساحة الحالية

1. ابدأ من رابط Apps Script الموجود. شغّل **مزامنة الآن** وتحقق من أن عدد التعديلات المعلقة صفر. استخدم **تنزيل نسخة نقل تشمل صور اليوميات** في حزمة Apps Script الجديدة. إذا كان رابطك يشغّل إصدارًا أقدم، استخدم حزمة Apps Script الجديدة على نفس مشروعه بنفس الصلاحيات لإظهار هذا الخيار، أو صدّر النسخة العادية واحتفظ بمراجع الصور للمراجعة.
2. استورد النسخة إلى حسابك في Cloud Run من تبويب ملفات Markdown. تستورد الواجهة صور اليوميات إلى Drive ثم تحدّث مراجعها داخل التدوينات. راجع عدد السجلات ومحافظك وملحوظات القراءة. امنح Picker حق فتح ملفات PDF الخاصة الموجودة في Drive التي تستخدمها.
3. افتح نفس الحساب في ويندوز ولينكس وأندرويد المبنية مع عنوان الوسيط نفسه. تحقق من أن نفس السجلات تظهر، وأن تعديلًا تجريبيًا ينتقل بين جميع العملاء المتصلين بالمشروع القياسي.
4. ابنِ حزمة Apps Script مع `VITE_GOOGLE_BROKER_URL` مساويًا لعنوان Cloud Run. افتح النشر التجريبي وأضف `?workspace=connect` إلى عنوانه. وافق على التفويض من حساب Google نفسه ثم افتح المساحة المشتركة. نسخة Apps Script المرتبطة تستخدم نفس عميل Google الذي يستخدمه Cloud Run وعملاء الأجهزة، ويُحفظ رمز التجديد في خصائص المستخدم داخل Apps Script.
5. اختبر ظهور تعديل من Cloud Run في Apps Script وظهور تعديل من Apps Script في Cloud Run. من إعدادات المزامنة في Apps Script اختَر **استخدم المساحة المشتركة على الرابط المعتاد**. يتحقق التطبيق من وجود سجلات Apps Script الأصلية ومطابقتها قبل التفعيل. إذا ظهرت اختلافات، راجع النسختين واستورد التعديلات المطلوبة أولًا. لفتح المساحة الأصلية على نفس الرابط استخدم `?workspace=legacy`.

[صلاحيات Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) · [مشاريع Apps Script](https://developers.google.com/apps-script/guides/cloud-platform-projects)
