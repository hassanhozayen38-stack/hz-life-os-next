"""Generate the 24 standalone picker previews and their sizing resources (Pillow with libraqm)."""
from pathlib import Path
import re
from xml.sax.saxutils import escape
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

app = Path(__file__).resolve().parents[1] / 'platforms/android/app/src/main'
res = app / 'res'
catalog = {
    "Tasks": ("tasks", "المهام", [
        ("قائمة اليوم", "tall", ("✔  مراجعة العرض", "✔  شراء حاجات البيت", "✔  إرسال الملاحظات")),
        ("المهمة التالية", "square", ("مراجعة العرض", "+تم")),
        ("خطة اليوم", "wide", ("٠٩:٣٠ · مراجعة العرض", "أي وقت · شراء حاجات البيت"))]),
    "Habits": ("habits", "العادات", [
        ("بطاقات بألوانها", "tall", ("✔  مشي ٢٠ دقيقة", "✔  قراءة ١٠ صفحات", "✓  شرب المياه")),
        ("عادة واحدة", "square", ("قراءة ١٠ صفحات", "+السابق    التالي    تم")),
        ("شريط الأسبوع", "wide", ("مشي ٢٠ دقيقة", "✓   ·   ✓   ✓   ·   ✓   ·"))]),
    "Library": ("library", "الكتب", [
        ("آخر كتاب", "wide", ("فن التركيز · ص ٨٦", "+كمّل القراءة")),
        ("رف القراءة", "tall", ("فن التركيز | رحلة قصيرة | يوم هادئ", "+كمّل القراءة")),
        ("علامة الصفحة", "square", ("#٨٦", "فن التركيز", "+كمّل"))]),
    "Focus": ("focus", "البومودورو", [
        ("حلقة التركيز", "square", ("@18:42", "+Ⅱ     ⏭     ↺")),
        ("لوحة التحكّم", "wide", ("#18:42", "+استئناف      تخطّي      إعادة")),
        ("خريطة الجولات", "tall", ("#18:42", "تركيز  |  استراحة  |  راحة طويلة", "+Ⅱ     ⏭     ↺"))]),
    "Knowledge": ("knowledge", "المراجعة", [
        ("سؤال اليوم", "wide", ("إيه أول خطوة عشان تبدأ عادة؟", "+راجع البطاقة")),
        ("قائمة المراجعة", "tall", ("عادات صغيرة", "ملاحظة عن التركيز", "أسئلة عن كتاب")),
        ("جلسة سريعة", "square", ("#٣", "بطاقات متبقية", "+كمّل"))]),
    "Finances": ("finances", "الماليات", [
        ("الرصيد المحمي", "wide", ("••••••", "+إظهار الرصيد       معاملة")),
        ("معاملة سريعة", "square", ("#معاملة", "+إظهار الرصيد")),
        ("المحافظ بالألوان", "tall", ("••••••", "بنكي | محفظة موبايل | كاش", "+الرصيد       معاملة"))]),
    "Relationships": ("relationships", "العلاقات", [
        ("متابعات النهارده", "tall", ("مريم · تواصلت", "كريم · تواصلت", "نور · تواصلت")),
        ("متابعة واحدة", "square", ("مريم · متابعة", "+السابق    التالي    تواصلت")),
        ("مكالمات ورسائل", "wide", ("مكالمة · مريم", "رسالة · نور"))]),
    "Journal": ("journal", "اليوميات", [
        ("تدوينة اليوم", "square", ("تدوينة اليوم", "+اكتب")),
        ("سؤال للكتابة", "wide", ("إيه حاجة صغيرة فرّقت معاك النهارده؟", "+ابدأ الكتابة")),
        ("أسبوع من الكتابة", "tall", ("✓   ·   ✓   ·   ·   ✓   ·", "+اكتب النهارده"))]),
}

fontdir = Path('/usr/share/fonts/noto')
def font(size, bold=False):
    weight = 'Bold' if bold else 'Regular'
    return ImageFont.truetype(str(fontdir / f'NotoSansArabic-{weight}.ttf'), size)

def preview(key, title, size, lines, output):
    width, height = {"square": (280, 265), "wide": (470, 218), "tall": (470, 311)}[size]
    art = Image.new('RGBA', (width, height), (19, 31, 63, 242))
    glow = Image.new('RGBA', art.size)
    brush = ImageDraw.Draw(glow)
    brush.ellipse((-60, -75, width * .74, height * .71), fill=(42, 157, 236, 101))
    brush.ellipse((width * .36, height * .39, width + 62, height + 55), fill=(123, 67, 202, 126))
    art = Image.alpha_composite(art, glow.filter(ImageFilter.GaussianBlur(55)))
    draw = ImageDraw.Draw(art)
    draw.rounded_rectangle((1, 1, width-2, height-2), radius=30, outline='#608ac3', width=2)
    glyph = Image.open(res / 'drawable' / f'widget_{key}.png').convert('RGBA')
    glyph = ImageOps.contain(glyph, (28,28))
    art.alpha_composite(glyph, (width-47, 18))
    draw.text((width-53, 32), title, '#f0f6ff', font=font(21, True), anchor='rm', direction='rtl')
    part = (height - 64) / len(lines)
    for index, line in enumerate(lines):
        y = 55 + part * index
        center = y + part / 2
        if line.startswith('@'):
            r = 42
            draw.arc((width/2-r, center-r, width/2+r, center+r), 0, 360, '#52649b', width=5)
            draw.arc((width/2-r, center-r, width/2+r, center+r), -95, 173, '#72dbff', width=5)
            draw.text((width/2,center), line[1:], '#eef7ff', font=font(25,True), anchor='mm')
        elif line.startswith('#'):
            draw.text((width/2,center), line[1:], '#f0f6ff', font=font(37,True), anchor='mm')
        elif ' | ' in line:
            columns = line.split(' | ')
            cell = (width - 36) / len(columns)
            for i,label in enumerate(columns):
                right = width - 18 - i*cell
                draw.rounded_rectangle((right-cell+2,y+4,right-2,y+part-4), radius=10, fill='#344577')
                draw.text((right-cell/2,center),label,'#dceaff',font=font(16,True),anchor='mm',direction='rtl')
        elif line == '••••••' or set(line) <= {'✓', '·', ' '}:
            values = list(line) if line == '••••••' else list(reversed(line.split()))
            step = 14 if line == '••••••' else 30
            start = width/2 - (len(values)-1)*step/2
            for i, value in enumerate(values):
                x = start + i*step
                if value == '✓':
                    draw.rounded_rectangle((x-9,center-9,x+9,center+9),radius=4,fill='#5692c8')
                    draw.line((x-5,center,x-1,center+4,x+5,center-4),fill='#f1fbff',width=2)
                else:
                    draw.ellipse((x-3,center-3,x+3,center+3),fill='#c6ddfe')
        elif line == '+Ⅱ     ⏭     ↺':
            for i in range(3):
                x = width/2 + 36*(i-1)
                box=(x-14,center-13,x+14,center+13)
                draw.rounded_rectangle(box,radius=6,fill='#325f97')
                if i == 0:
                    for offset in (-3,3):
                        draw.line((x+offset,center-5,x+offset,center+5),fill='#f1fbff',width=2)
                elif i == 1:
                    draw.polygon((x-5,center-5,x+4,center,x-5,center+5),fill='#f1fbff')
                    draw.line((x+6,center-5,x+6,center+5),fill='#f1fbff',width=2)
                else:
                    draw.arc((x-6,center-6,x+6,center+6),30,320,fill='#f1fbff',width=2)
                    draw.polygon((x-7,center-6,x-7,center-1,x-1,center-1),fill='#f1fbff')
        else:
            strong = line.startswith('+')
            check = line.startswith(('✓','✔'))
            text = (line[1:] if strong or check else line).strip().replace('·', ' ')
            color = '#325f97' if strong else '#253860'
            if key == 'habits' and size == 'tall': color = ('#265b59','#4e3d76','#345a83')[index]
            draw.rounded_rectangle((16,y+4,width-16,y+part-4),radius=12,fill=color)
            fitted = 18
            while fitted > 11 and draw.textlength(text,font=font(fitted),direction='rtl') > width-48:
                fitted -= 1
            draw.text((width/2,center),text,'#f0f8ff',font=font(fitted,strong),anchor='mm',direction='rtl')
            if check: draw.line((width-38,center,width-34,center+4,width-28,center-4),fill='#8df0d2',width=2)
    mask = Image.new('L', art.size)
    ImageDraw.Draw(mask).rounded_rectangle((0,0,width-1,height-1),radius=31,fill=255)
    art.putalpha(ImageChops.multiply(art.getchannel('A'), mask))
    art.save(output, optimize=True)

def generate():
    manifest = app / 'AndroidManifest.xml'
    content = re.sub(r'        <receiver android:name="\.Widgets\$[^"]+"[\s\S]*?</receiver>\n', '', manifest.read_text())
    declarations = []
    dims = {'square': (132, 122, 2, 2), 'wide': (235, 105, 4, 2), 'tall': (235, 166, 4, 3)}
    for group, (key, label, options) in catalog.items():
        for index, (title,size,lines) in enumerate(options):
            suffix = ['', '_b', '_c'][index]
            receiver = group + ['', 'B', 'C'][index]
            name = key + suffix
            icon = f'preview_{name}'
            preview(key,title,size,lines,res / 'drawable-nodpi' / f'{icon}.png')
            (res/'layout'/f'{icon}.xml').write_text(
                '<!-- Generated by scripts/build-android-widget-previews.py -->\n'
                '<ImageView xmlns:android="http://schemas.android.com/apk/res/android"\n'
                '  android:layout_width="match_parent" android:layout_height="match_parent" android:scaleType="fitCenter"\n'
                f'  android:src="@drawable/{icon}" android:contentDescription="@null" />\n')
            width,height,cells_x,cells_y = dims[size]
            (res/'xml'/f'hz_widget_{name}.xml').write_text(
                '<!-- Generated by scripts/build-android-widget-previews.py -->\n'
                '<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"\n'
                f'  android:minWidth="{width}dp" android:minHeight="{height}dp" android:minResizeWidth="100dp" android:minResizeHeight="88dp"\n'
                f'  android:targetCellWidth="{cells_x}" android:targetCellHeight="{cells_y}" android:resizeMode="horizontal|vertical"\n'
                f'  android:previewImage="@drawable/{icon}" android:previewLayout="@layout/{icon}"\n'
                '  android:initialLayout="@layout/hz_widget" android:widgetCategory="home_screen" android:updatePeriodMillis="1800000" />\n')
            declarations.append(
                f'        <receiver android:name=".Widgets${receiver}" android:label="{escape(label+" · "+title)}" android:exported="false">\n'
                '            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE"/></intent-filter>\n'
                f'            <meta-data android:name="android.appwidget.provider" android:resource="@xml/hz_widget_{name}"/>\n'
                '        </receiver>\n')
    manifest.write_text(content.replace('    </application>', ''.join(declarations)+'    </application>'))

if __name__ == '__main__':
    generate()
