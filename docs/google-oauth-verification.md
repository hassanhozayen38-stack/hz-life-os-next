# دليل نشر OAuth والتقديم على مراجعة Google الرسمية (HZ Life OS)

تم تجهيز التطبيق والخادم (`Cloud Run`) بجميع المتطلبات البرمجية والقانونية المطلوبة لفتح التسجيل لأي حساب Google والتقديم على **Google OAuth Verification**:

- **الصفحة الرئيسية العامة (Homepage):** `https://hz-life-os-992900006219.us-central1.run.app/`
- **صفحة سياسة الخصوصية (Privacy Policy):** `https://hz-life-os-992900006219.us-central1.run.app/privacy`
- **صفحة شروط الاستخدام (Terms of Service):** `https://hz-life-os-992900006219.us-central1.run.app/terms`
- **دعم تعدد المستخدمين:** متغير `ALLOWED_GOOGLE_EMAILS=*` مفعّل على Cloud Run مع عزل تام لبيانات كل مستخدم في Google Drive وتقويمه وجهات اتصاله الخاصة.

---

## الخطوة 1 — فك الحظر فورًا عن جميع المستخدمين (`403: access_denied`) وإلغاء انتهاء الجلسة كل 7 أيام

1. افتح Google Cloud Console لصفحة **Google Auth Platform -> Audience** للمشروع `hz-life-os-next`:
   - https://console.cloud.google.com/auth/audience?project=hz-life-os-next
2. اضغط زر **Publish App** (نشر التطبيق) ثم **Confirm**.
   - **النتيجة الفورية:**
     - ينتهي خطأ `403: access_denied` عن `esraa.hassanali.16@gmail.com` وأي مستخدم آخر فورًا.
     - تتوقف مشكلة انتهاء صلاحية Refresh Token كل 7 أيام.
   - *(ملاحظة: قبل إتمام مراجعة Google في الخطوة 2، سيظهر للمستخدمين الجدد شاشة تحذير Google المعتادة مع زر «إعدادات متقدمة / Advanced -> الانتقال إلى HZ Life OS»، وبعد موافقة Google تختفي الشاشة نهائيًا).*

---

## الخطوة 2 — تعبئة بيانات الهوية والروابط (Branding)

افتح **Google Auth Platform -> Branding**:
- https://console.cloud.google.com/auth/branding?project=hz-life-os-next

أدخل القيم التالية كما هي:
- **App name:** `HZ Life OS`
- **User support email:** `hassanhozayen38@gmail.com`
- **App logo:** ارفع ملف `platforms/android/app/src/main/res/drawable/hz_logo.png` (حجم 120x120 أو أعلى)
- **Application home page:** `https://hz-life-os-992900006219.us-central1.run.app/`
- **Application privacy policy link:** `https://hz-life-os-992900006219.us-central1.run.app/privacy`
- **Application terms of service link:** `https://hz-life-os-992900006219.us-central1.run.app/terms`
- **Developer contact information:** `hassanhozayen38@gmail.com`

---

## الخطوة 3 — إثبات ملكية النطاق (مهم جدًا للمراجعة الرسمية)

تطلب مراجعة Google الرسمية أن يكون الدومين في **Authorized domains** مُثبّت الملكية في **Google Search Console**.
- إذا قبلت Google التحقق من الرابط عبر `<meta name="google-site-verification">`:
  - ضع كود التحقق فقط في متغير البيئة `GOOGLE_SITE_VERIFICATION` على خدمة Cloud Run (`gcloud run services update hz-life-os --region=us-central1 --project=hz-life-os-next --update-env-vars=GOOGLE_SITE_VERIFICATION=<token>`) وسيُضاف الوسم تلقائيًا في الصفحة الرئيسية `/`.
- إذا طلبت Google نطاقًا مملوكًا لك (لأن `run.app` مملوك لجوجل):
  - اربط نطاقًا شخصيًا تملكه (مثل `hzlifeos.com`) بـ Cloud Run عبر Domain Mapping وأثبت ملكيته بسجل DNS TXT في Search Console، ثم حدّث `PUBLIC_ORIGIN` و`Authorized redirect URI`.

---

## الخطوة 4 — مبررات الصلاحيات (Scope Justifications) جاهزة للنسخ

افتح **Google Auth Platform -> Verification Center**:
- https://console.cloud.google.com/auth/verification?project=hz-life-os-next

انسخ هذه المبررات عند السؤال عن سبب طلب كل صلاحية:

- **`https://www.googleapis.com/auth/drive.file`**
  > HZ Life OS stores each user's personal Markdown workspace (tasks, habits, notes, library metadata, finances, and journal entries) inside a single dedicated "HZ Life OS" folder created by the app in the user's own Google Drive, and lets users explicitly pick their own PDF books via Google Picker. The app only accesses files it creates or files explicitly selected by the user.

- **`https://www.googleapis.com/auth/calendar.events.readonly`**
  > HZ Life OS displays the user's upcoming Google Calendar events inside the in-app Calendar and daily Home dashboard alongside their tasks and reminders.

- **`https://www.googleapis.com/auth/calendar.app.created`**
  > When a user adds birthdays for contacts in HZ Life OS, the app creates and updates a dedicated private birthday calendar owned by the user so annual birthday reminders appear in their Google Calendar.

- **`https://www.googleapis.com/auth/contacts`**
  > HZ Life OS includes a Relationships and Debts contact manager. When users opt in, the app matches, imports, and bidirectionally updates contact names, phone numbers, email addresses, and birthdays in the user's own Google Contacts.

- **`https://www.googleapis.com/auth/photospicker.mediaitems.readonly`**
  > Allows users to select a single photo from Google Photos using the Google Photos Picker to attach to a personal journal entry.

## الخطوة 5 — فيديو التوضيح (YouTube Unlisted Demo Video)

سجّل فيديو قصير (1–2 دقيقة) يظهر فيه بوضوح:
1. شريط العنوان (`https://hz-life-os-992900006219.us-central1.run.app/`) مع `client_id` ظاهرًا في شاشة موافقة Google OAuth.
2. تسجيل الدخول، إنشاء مهمة/ملاحظة ومزامنتها في مجلد `HZ Life OS` في Google Drive، عرض مواعيد Google Calendar، وربط جهة اتصال مع Google Contacts.
3. ارفعه على YouTube كـ **Unlisted** وضع رابطه في نموذج Verification Center ثم اضغط **Submit for Verification**.
