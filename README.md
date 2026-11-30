# HZ Life OS Next

إصدار عربي لـ HZ Life OS مبني على موقع React المرفق. تشغّل حزمة الويب المصدر نفسه في المتصفح وداخل Electron على لينكس وWebView على أندرويد. يبدأ التشغيل بمساحة محلية فارغة. استخدم `?demo=1` في المعاينة المحلية لعرض بيانات مرجع التصميم في ذاكرة مؤقتة.

## التشغيل والبناء

يتطلب بناء الواجهة Node.js ‏24 وnpm. بناء أندرويد يستخدم JDK ‏21 وGradle ‏9.5 وAndroid SDK ‏36. بناء لينكس الحالي لعمارة `x86_64` ويستخدم Electron ‏45.5.0 وFreedesktop Runtime ‏25.08.

```sh
npm ci
npm run lint
npm test
npm run dev
npm run build:gas
```

- يكتب بناء Apps Script الملفات الجاهزة للرفع في `build/apps-script`. راجع [إعداد Google والنشر](docs/deployment.md).
- إعداد أندرويد في `platforms/android`. بعد `npm run build` شغّل `gradle -p platforms/android assembleDebug`. للتوقيع المتكرر استخدم متغيرات البناء في دليل النشر.
- استخرج حزمة Electron الرسمية في `build/electron/runtime` ثم شغّل `scripts/build-flatpak.sh`. يمكن تحديد مسار آخر في `HZ_ELECTRON_RUNTIME`.
- تحقق من تنزيل Linux عبر `flatpak install --user --bundle artifacts/HZ-Life-OS-linux-x86_64.flatpak` ثم `flatpak run io.github.hassanhozayen38_stack.HZLifeOS`.
- ثبّت APK من الجهاز أو عبر `adb install -r artifacts/HZ-Life-OS-android.apk` مع تفعيل USB debugging. يبقى `applicationId` ثابتًا وتزداد `versionCode` في كل تحديث.

## الملفات والاختبارات

- [حصر الموقع المرجعي وخطوات التحقق](docs/feature-matrix.md)
- [نتائج الاختبار والفجوات المتبقية](docs/acceptance.md)
- [ملفات Markdown والمزامنة والاستعادة](docs/markdown.md)
- [دليل البناء والتوقيع والنشر](docs/deployment.md)
- [مسودة سياسة الخصوصية](docs/privacy.md)
