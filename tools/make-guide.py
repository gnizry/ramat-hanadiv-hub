#!/usr/bin/env python3
"""בונה את guide.html (המדריך למשתמש) בשלוש שפות. להרצה מתיקיית הריפו: python3 tools/make-guide.py

עורכים כאן ולא ב-guide.html. כל טקסט הוא שלישייה (עברית, אנגלית, ערבית), כך ששפה לא נשארת מאחור.
{שם בעברית} בתוך טקסט = שם של כפתור או כלי, ומתורגם לפי js/i18n-dict.js (כמו בממשק עצמו).
הסקריפט נכשל אם כלי מתפריט "כלים" לא מוזכר במדריך, או ששם כפתור חסר במילון.
צילומי המסך: node tools/guide-shots.js
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DICT = {p[0]: p for p in (l.split('|') for l in (ROOT / 'js/i18n-dict.js').read_text().split('\n')) if len(p) == 3}
LANGS = ['he', 'en', 'ar']

def ui(text, i):
    def name(m):
        he = m.group(1)
        if i == 0:
            return he
        if he not in DICT:
            raise SystemExit(f'שם חסר במילון js/i18n-dict.js: {he}')
        return DICT[he][i]
    return re.sub(r'\{([^{}]+)\}', name, text)

def path(*parts):  # מיקום הכלי: "Tools ← Measure"
    return tuple((' → ' if i == 1 else ' ← ').join('{%s}' % p for p in parts) for i in range(3))

# ---- מבנה הדף ----
def card(title, text, where=None, href=None):
    return ('card', title, text, where, href)

def tool(name, text, group):  # כרטיס של כלי מתפריט "כלים": הכותרת היא שם הכלי בממשק
    return card(('{%s}' % name,) * 3, text, path('כלים', group))

PAGE_TITLE = ('מדריך למשתמש', 'User guide', 'دليل المستخدم')
PAGE_LEAD = ('כל מה שאפשר לעשות באטלס רמת הנדיב', 'Everything you can do in the Ramat Hanadiv Atlas', 'كل ما يمكن فعله في أطلس رمات هنديف')
OPEN = ('פתיחת האטלס', 'Open the atlas', 'افتحوا الأطلس')
TOC = ('תוכן העניינים', 'Contents', 'المحتويات')

SECTIONS = [
  dict(id='start', title=('צעדים ראשונים', 'Getting started', 'الخطوات الأولى'),
    lead=('שלושה צעדים ואתם בפנים.', 'Three steps and you are in.', 'ثلاث خطوات وتبدؤون.'),
    steps=[
      ('פותחים את <a href="map.html">{אטלס רמת הנדיב}</a>.', 'Open the <a href="map.html">{אטלס רמת הנדיב}</a>.', 'افتحوا <a href="map.html">{אטלס רמת הנדיב}</a>.'),
      ('בוחרים <b>מפה מוכנה</b> בראש חלונית השכבות, למשל "{טיילו בפארק}" או "{גני הזיכרון}".', 'Pick a <b>ready-made map</b> at the top of the layers panel, for example "{טיילו בפארק}" or "{גני הזיכרון}".', 'اختاروا <b>خريطة جاهزة</b> في أعلى لوحة الطبقات، مثل "{טיילו בפארק}" أو "{גני הזיכרון}".'),
      ('לוחצים על כל דבר במפה כדי לקרוא עליו.', 'Click anything on the map to read about it.', 'انقروا على أي شيء في الخريطة لتقرؤوا عنه.')],
    shot=('layers', ('חלונית השכבות וסרגל הכלים, מפת הרקע והמקרא.', 'The layers panel, the toolbar, the base map button and the legend.', 'لوحة الطبقات وشريط الأدوات وزر الخلفية ومفتاح الخريطة.'))),
  dict(id='layers', title=('{שכבות}', '{שכבות}', '{שכבות}'),
    lead=('כל המידע של רמת הנדיב מסודר לפי נושאים. מדליקים רק את מה שצריך.', 'All Ramat Hanadiv information is arranged by topic. Turn on only what you need.', 'كل معلومات رمات هنديف مرتبة حسب المواضيع. شغّلوا ما تحتاجونه فقط.'),
    cards=[
      card(('{מפות מוכנות}',) * 3, ('לחיצה אחת מדליקה צירוף שכבות לנושא. הכפתור האחרון בשורה מציג מפות נוספות.', 'One click turns on a set of layers for a topic. The last button in the row shows more maps.', 'نقرة واحدة تشغّل مجموعة طبقات لموضوع. الزر الأخير في الصف يعرض خرائط أخرى.')),
      card(('חיפוש שכבות', 'Layer search', 'البحث عن طبقة'), ('כותבים חלק מהשם. "{כבה הכול}" מנקה את המפה.', 'Type part of the name. "{כבה הכול}" clears the map.', 'اكتبوا جزءًا من الاسم. "{כבה הכול}" يفرغ الخريطة.')),
      card(('הגדרות שכבה', 'Layer settings', 'إعدادات الطبقة'), ('הכפתור עם המחוונים ליד שכבה דולקת: צבע לפי שדה, עובי, אטימות, תוויות וחלונית מידע. בשכבת נקודות בוחרים גם צורה ואייקון לסמל, ודגם תלת־ממדי (עצים, ספסל, שער, מגדל תצפית ועוד).', 'The sliders button next to a visible layer: color by field, width, opacity, labels and pop-up. Point layers also offer a symbol shape, an icon and a 3D model (trees, bench, gate, watchtower and more).', 'زر أشرطة التمرير بجانب طبقة ظاهرة: لون حسب حقل، السمك، الشفافية، التسميات ونافذة المعلومات. في طبقات النقاط يمكن أيضًا اختيار شكل الرمز وأيقونته ومجسم ثلاثي الأبعاد (أشجار، مقعد، بوابة، برج مراقبة وغير ذلك).')),
      card(('טבלה', 'Table', 'جدول'), ('בהגדרות השכבה, "{הצג כטבלה}": חיפוש, מיון, ולחיצה על שורה מתמקדת בה במפה.', 'In the layer settings, "{הצג כטבלה}": search, sort, and click a row to zoom to it.', 'في إعدادات الطبقة، "{הצג כטבלה}": بحث وفرز، والنقر على صف يقرّب إليه في الخريطة.')),
      card(('מחקר וניטור', 'Research and monitoring', 'البحث والرصد'), ('בסקרים עם הרבה נקודות מופיעים אשכולות, ובהתקרבות כל תצפית מקבלת סמל של מה שנצפה, למשל צבי, חוגלה או ציפור. המפה המוכנה לניטור דבורים מציגה את חתכי הניטור והתצפיות.', 'Surveys with many points show clusters; as you zoom in, each sighting gets a symbol of what was seen, such as a gazelle, a chukar or a bird. The ready-made bee monitoring map shows the transects and the records.', 'في المسوحات ذات النقاط الكثيرة تظهر تجمعات، وعند التقريب تحصل كل مشاهدة على رمز لما شوهد، مثل غزال أو حجل أو طائر. تعرض الخريطة الجاهزة لرصد النحل مقاطع الرصد والمشاهدات.')),
      card(('שכבות בטלפון', 'Layers on a phone', 'الطبقات في الهاتف'), ('בטלפון רשימת השכבות נפתחת על רוב המסך, וגוללים את כולה יחד. "{הצגת המפה}" מקטין אותה לשליש המסך כדי לראות את השינוי, ו"{הגדלת הרשימה}" מחזיר. בכלי ההדפסה הכפתור "{הצגת המפה}" מכווץ את החלונית כדי להזיז את המפה בתוך המסגרת.', 'On a phone the layer list opens over most of the screen and scrolls as one. "{הצגת המפה}" shrinks it to a third of the screen so you can see the change, and "{הגדלת הרשימה}" brings it back. In the print tool, "{הצגת המפה}" folds the panel so you can move the map inside the frame.', 'في الهاتف تُفتح قائمة الطبقات على معظم الشاشة ويتم تمريرها كلها معًا. "{הצגת המפה}" يصغرها إلى ثلث الشاشة لرؤية التغيير، و"{הגדלת הרשימה}" يعيدها. في أداة الطباعة يطوي "{הצגת המפה}" اللوحة لتحريك الخريطة داخل الإطار.')),
      card(('שמות במפה', 'Names on the map', 'الأسماء على الخريطة'), ('שמות המקומות במפת הרקע ובמפות האפליקציות מוצגים בשפת הממשק בלבד.', 'Place names on the base map and on the app maps are shown in the interface language only.', 'تظهر أسماء الأماكن في خريطة الأساس وخرائط التطبيقات بلغة الواجهة فقط.')),
      card(('{הוספת שכבות}',) * 3, ('הכפתור בראש חלונית השכבות. מחפשים שכבות ציבוריות ב-ArcGIS Online או מדביקים כתובת שירות. שכבה שנוספה מקבלת צבע ואייקון לפי הנושא שלה, ואפשר לשנות אותם בהגדרות השכבה. בלשונית "מקורות נוספים" יש גם שכבות OpenStreetMap של האזור (כבישים, שבילים, מבנים, נחלים ועוד), ובכל קבוצה אפשר להוסיף או להסיר את כל השכבות בלחיצה.', 'The button at the top of the layers panel. Search public ArcGIS Online layers or paste a service address. An added layer gets a colour and icon that fit its topic, and you can change them in the layer settings. The "More sources" tab also has OpenStreetMap layers of the area (roads, paths, buildings, streams and more), and each group can be added or removed with one click.', 'الزر في أعلى لوحة الطبقات. ابحثوا عن طبقات عامة في ArcGIS Online أو ألصقوا عنوان خدمة. تحصل الطبقة المضافة على لون وأيقونة حسب موضوعها، ويمكن تغييرهما في إعدادات الطبقة. في تبويب "مصادر أخرى" توجد أيضًا طبقات OpenStreetMap للمنطقة (طرق ومسارات ومبانٍ وأودية وغيرها)، ويمكن إضافة كل مجموعة أو إزالتها بنقرة واحدة.'), ('{שכבות}',) * 3),
      card(('{התחברות}',) * 3, ('בסמל האדם שבראש הדף, עם כל חשבון ArcGIS Online (אחרי הכניסה מופיע לידו השם). משתמשי רמת הנדיב רואים ברשימה גם את שכבות הארגון שאינן ציבוריות. משתמשים מארגונים אחרים רואים את השכבות שבבעלותם, ודרך "{הוספת שכבות}" גם את שכבות הקבוצות והארגון שלהם.', 'Click the person icon at the top of the page and use any ArcGIS Online account (your name appears next to it). Ramat Hanadiv users also get the organization\'s non-public layers in the list. Users of other organizations see the layers they own, and through "{הוספת שכבות}" also their groups and organization.', 'انقروا على رمز الشخص في أعلى الصفحة وادخلوا بأي حساب ArcGIS Online (يظهر اسمكم بجانبه). مستخدمو رمات هنديف يرون أيضًا طبقات المؤسسة غير العامة. مستخدمو المؤسسات الأخرى يرون الطبقات التي يملكونها، ومن خلال "{הוספת שכבות}" أيضًا طبقات مجموعاتهم ومؤسستهم.')),
      card(('אורתופוטו להורדה', 'Orthophoto download', 'تنزيل الصور الجوية'), ('ליד תצלומי אוויר שיש להם קובץ מקור מופיע כפתור הורדה.', 'Aerial photos that have a source file show a download button.', 'تظهر بجانب الصور الجوية التي لها ملف مصدر أيقونة تنزيل.'))],
    shot=('options', ('הגדרות של שכבה דולקת: צבע, מראה, תוויות ופופאפ.', 'Settings of a visible layer: color, appearance, labels and pop-up.', 'إعدادات طبقة ظاهرة: اللون والمظهر والتسميات ونافذة المعلومات.'))),
  dict(id='info', title=('מידע על המפה', 'Information on the map', 'المعلومات على الخريطة'),
    lead=('הכול לחיץ.', 'Everything is clickable.', 'كل شيء قابل للنقر.'),
    cards=[
      card(('חלונית מידע', 'Pop-up', 'نافذة المعلومات'), ('לחיצה על נקודה, קו או שטח. כשיש כמה ישויות זו על זו, מדפדפים בחיצים. תמונות וקבצים מצורפים מופיעים בחלונית.', 'Click a point, line or area. When features overlap, page through them with the arrows. Photos and attachments appear in the pop-up.', 'انقروا على نقطة أو خط أو مساحة. عند تراكب العناصر تنقّلوا بالأسهم. تظهر الصور والمرفقات في النافذة.')),
      card(('טבלאות קשורות', 'Related tables', 'الجداول المرتبطة'), ('בשכבות ניטור אפשר לפתוח את הרשומות הקשורות, לחפש, למיין ולבחור שדות.', 'In monitoring layers you can open related records, search, sort and choose fields.', 'في طبقات الرصد يمكن فتح السجلات المرتبطة والبحث والفرز واختيار الحقول.')),
      card(('מידע בנקודה', 'Point info', 'معلومات النقطة'), ('קליק ימני (בנייד: לחיצה ארוכה): קואורדינטות בשלוש מערכות, גובה, שיפוע ומפנה. לחיצה על ערך מעתיקה אותו.', 'Right-click (on a phone: long press): coordinates in three systems, height, slope and aspect. Click a value to copy it.', 'النقر بالزر الأيمن (في الهاتف: ضغط مطوّل): الإحداثيات بثلاثة أنظمة، الارتفاع والميل والاتجاه. النقر على قيمة ينسخها.')),
      card(('{מקרא}',) * 3, ('הכפתור "{מקרא}" מציג את הסמלים של השכבות הדולקות.', 'The "{מקרא}" button shows the symbols of the visible layers.', 'زر "{מקרא}" يعرض رموز الطبقات الظاهرة.'))],
    shot=('popup', ('חלונית מידע על אתר היסטורי.', 'Pop-up of a historic site.', 'نافذة معلومات عن موقع تاريخي.'))),
  dict(id='view', title=('תצוגה ורקע', 'View and base map', 'العرض والخلفية'),
    lead=('מסתכלים על הפארק בדרך שנוחה לכם.', 'See the park the way that suits you.', 'شاهدوا المنتزه بالطريقة المريحة لكم.'),
    cards=[
      card(('2D ו-3D', '2D and 3D', '2D و‑3D'), ('בתלת־ממד רואים את פני השטח והעצים. בגני הזיכרון גובה רוב העצים לפי מדידה משנת 2021, והשאר לפי הערכה. גוררים עם הכפתור הימני (בנייד: שתי אצבעות) כדי להטות ולסובב.', '3D shows the terrain and the trees. In the Memorial Gardens most tree heights follow 2021 measurements and the rest are estimates. Drag with the right button (on a phone: two fingers) to tilt and rotate.', 'يعرض الوضع ثلاثي الأبعاد التضاريس والأشجار. في حدائق الذكرى ارتفاع معظم الأشجار حسب قياسات من عام 2021 والباقي تقديري. اسحبوا بالزر الأيمن (في الهاتف: بإصبعين) للإمالة والتدوير.')),
      card(('{הגדרות}',) * 3, ('הכפתור בסרגל הכלים: קווי גובה, המראה שלהם (מרווח, צבע ותוויות), ובתלת־ממד גם הגזמת גובה שמבליטה הרים ועמקים.', 'The toolbar button: contour lines, their look (interval, colour and labels), and in 3D also height exaggeration, which makes hills and valleys stand out.', 'زر شريط الأدوات: خطوط الارتفاع ومظهرها (الفاصل واللون والتسميات)، وفي الوضع ثلاثي الأبعاد أيضًا المبالغة في الارتفاع التي تبرز التلال والأودية.')),
      card(('מפת רקע', 'Base map', 'خريطة الخلفية'), ('הכפתור "{רקע}" מחליף בין מפה לבין לוויין וצילום אוויר: בתוך רמת הנדיב מוצג אורתופוטו 2025 מעל תצלום הלוויין. בחזרה למפה גם שכבת האורתופוטו 2025 נכבית. רקעים נוספים בתחתית רשימת השכבות.', 'The "{רקע}" button switches between the map and satellite and aerial imagery: inside Ramat Hanadiv the 2025 orthophoto is shown over the satellite image. Going back to the map also turns the 2025 orthophoto layer off. More base maps are at the bottom of the layer list.', 'زر "{רקע}" يبدّل بين الخريطة وصورة القمر الصناعي والصورة الجوية: داخل رمات هنديف يظهر أورثوفوتو 2025 فوق صورة القمر. عند العودة إلى الخريطة تُطفأ أيضًا طبقة أورثوفوتو 2025. خلفيات أخرى في أسفل قائمة الطبقات.')),
      card(('קואורדינטות', 'Coordinates', 'الإحداثيات'), ('בסרגל שבתחתית המפה: מיקום העכבר בשתי מערכות לבחירה (ברשת ישראל החדשה ובמעלות כברירת מחדל) וגובה. בכפתור ⋯ מוסיפים שיפוע, מפנה וקנה מידה. לחיצה על ערך מעתיקה אותו, והחץ מסתיר את הסרגל.', 'The bar at the bottom of the map shows the pointer position in two systems of your choice (Israel TM and degrees by default) and elevation. The ⋯ button adds slope, aspect and scale. Click a value to copy it; the arrow hides the bar.', 'يعرض الشريط أسفل الخريطة موقع المؤشر بنظامين تختارونهما (شبكة إسرائيل والدرجات افتراضيًا) والارتفاع. زر ⋯ يضيف الميل والاتجاه ومقياس الرسم. النقر على قيمة ينسخها، والسهم يخفي الشريط.')),
      card(('רשת קואורדינטות', 'Coordinate grid', 'شبكة الإحداثيات'), ('כפתור "▦ רשת" בסרגל התחתון (או "{הגדרות}") פותח את הבחירה: רשת ישראל החדשה, UTM או גיאוגרפי, עם מרווח שמתאים את עצמו לזום או מרווח קבוע.', 'The "▦ Grid" button on the bottom bar (or {הגדרות}) opens the choice: Israel TM, UTM or geographic lines, with an interval that follows the zoom or a fixed one.', 'زر "▦ شبكة" في الشريط السفلي (أو {הגדרות}) يفتح الاختيار: شبكة إسرائيل أو UTM أو جغرافية، بتباعد يتبع التكبير أو ثابت.')),
      card(('חיפוש מקום', 'Place search', 'البحث عن مكان'), ('תיבת החיפוש שמעל המפה.', 'The search box above the map.', 'مربع البحث أعلى الخريطة.')),
      card(('תצוגת רחוב', 'Street View', 'عرض الشارع'), ('גוררים את האיש הכתום אל המפה. התצוגה נפתחת בלשונית חדשה, ולכן צריך לאשר חלונות קופצים אם הדפדפן חוסם. גני הזיכרון ושביל ישראל ממופים בתצוגת רחוב. "{איפה יש כיסוי?}" פותח את Google Maps עם קווי הכיסוי.', 'Drag the orange person onto the map. The view opens in a new tab, so allow pop-ups if your browser blocks it. The Memorial Gardens and the Israel Trail are covered. "{איפה יש כיסוי?}" opens Google Maps with the coverage lines.', 'اسحبوا الشخص البرتقالي إلى الخريطة. يُفتح العرض في علامة تبويب جديدة، فاسمحوا بالنوافذ المنبثقة إذا حظرها المتصفح. حدائق الذكرى ومسار إسرائيل مغطاة. "{איפה יש כיסוי?}" يفتح خرائط Google مع خطوط التغطية.')),
      card(('המיקום שלי ואיפוס', 'My location and reset', 'موقعي وإعادة الضبط'), ('כפתור הבית, ליד + ו-, מחזיר את המבט לרמת הנדיב בלי לשנות את השכבות. כפתור המיקום ממרכז עליכם. "{איפוס}" מחזיר את המפה למצב ההתחלתי.', 'The home button next to + and - brings the view back to Ramat Hanadiv without changing layers. The location button centers on you. "{איפוס}" returns the map to its starting state.', 'زر البيت بجانب + و - يعيد المنظر إلى رمات هنديف دون تغيير الطبقات. زر الموقع يمركز الخريطة عليكم. "{איפוס}" يعيد الخريطة إلى حالتها الأولى.')),
      card(('שפה', 'Language', 'اللغة'), ('עברית, אנגלית או ערבית: לוחצים על סמל הגלובוס בראש הדף ובוחרים מהרשימה. סימן השאלה שלידו פותח את המדריך הזה.', 'Hebrew, English or Arabic: click the globe icon at the top of the page and pick from the list. The question mark beside it opens this guide.', 'العبرية أو الإنجليزية أو العربية: انقروا على رمز الكرة الأرضية في أعلى الصفحة واختاروا من القائمة. علامة الاستفهام بجانبه تفتح هذا الدليل.'))],
    shot=('3d', ('גני הזיכרון בתלת־ממד עם עצים.', 'The Memorial Gardens in 3D with trees.', 'حدائق الذكرى بالأبعاد الثلاثة مع الأشجار.'))),
  dict(id='find', title=('חיפוש וניתוח', 'Search and analysis', 'البحث والتحليل'),
    lead=('שואלים את המפה שאלות.', 'Ask the map questions.', 'اطرحوا أسئلة على الخريطة.'),
    cards=[
      tool('מה יש כאן?', ('בוחרים נקודה ומקבלים את כל מה שנמצא סביבה בשכבות הדולקות.', 'Pick a point and get everything around it in the visible layers.', 'اختاروا نقطة لتحصلوا على كل ما حولها في الطبقات الظاهرة.'), 'מה נמצא איפה'),
      tool('הקרוב ביותר', ('האתרים הקרובים אליכם והמרחק אליהם.', 'The sites closest to you and their distance.', 'أقرب المواقع إليكم ومسافاتها.'), 'מה נמצא איפה'),
      tool('ניתוח ושאילתות', ('ארגז של 24 כלים בסגנון Map Viewer שמפעילים על שכבות: סיכום בתוך אזורים, צבירה לתאים, צירוף שכבות, הקרוב ביותר, צפיפות, אזורים חמים, אשכולות, אינטרפולציה, אזורי חיץ, חפיפה, גזירה, איחוד, מיזוג, רשת, חישוב שדה, גובה ועוד. במקום שכבה קיימת אפשר לשרטט על המפה נקודות, קו או שטח. באזורים חמים וקרים ובצבירה אפשר לנתח לאורך קו (למשל דריסות לאורך כביש), ובמפות חום אפשר לבחור ריבועים או משושים. בבחירת שכבה אפשר לחפש לפי שם, וב"סינון ישויות" לבחור רק חלק מהן לפי תנאים או מיקום (שטח משורטט, מרחק מנקודה או משכבה אחרת). התוצאה נוספת כשכבה חדשה (חוץ מטבלאות), ואפשר להפעיל עליה כלי נוסף או להוריד אותה.', 'A box of 24 Map Viewer style tools that run on layers: summarize within, aggregate, joins, nearest, density, hot spots, clusters, interpolation, buffers, overlay, clip, dissolve, merge, grid, field calculation, elevation and more. Instead of an existing layer you can draw points, a line or an area on the map. Hot spots and aggregation can also run along a line (for example road kills along a road), and heat maps can use squares or hexagons. Layer pickers are searchable, and "Filter features" picks only some features by conditions or location (a drawn area, distance from a point or from another layer). The result is added as a new layer (tables excepted) that you can analyze again or download.', 'صندوق من 24 أداة على نمط Map Viewer تعمل على الطبقات: التلخيص داخل المناطق والتجميع وربط الطبقات والأقرب والكثافة والمناطق الساخنة والتجمعات والاستيفاء والمناطق العازلة والتراكب والقص والدمج والضم والشبكة وحساب الحقول والارتفاع وغيرها. بدل طبقة موجودة يمكن رسم نقاط أو خط أو منطقة على الخريطة. يمكن تحليل المناطق الساخنة والتجميع على امتداد خط (مثل حوادث دهس الحيوانات على طريق)، واختيار مربعات أو سداسيات في الخرائط الحرارية. يمكن البحث عن الطبقة بالاسم، وبواسطة "تصفية العناصر" اختيار جزء منها فقط حسب شروط أو موقع (منطقة مرسومة أو مسافة من نقطة أو من طبقة أخرى). تُضاف النتيجة كطبقة جديدة (ما عدا الجداول) يمكن تحليلها مجددًا أو تنزيلها.'), 'מה נמצא איפה'),
      tool('מפת צפיפות', ('איפה מרוכזות הנקודות בשכבה.', 'Where the points of a layer are concentrated.', 'أين تتركز نقاط الطبقة.'), 'מה נמצא איפה')],
    shot=('tools', ('כל הכלים מרוכזים בתפריט "{כלים}", בקבוצות ועם הסבר קצר.', 'All tools are in the "{כלים}" menu, grouped and with a short description.', 'كل الأدوات في قائمة "{כלים}"، في مجموعات مع شرح قصير.'))),
  dict(id='measure', title=('מדידה ונוף', 'Measuring and views', 'القياس والمشهد'),
    lead=('לוחצים להוספת נקודות, ולחיצה כפולה לסיום.', 'Click to add points, double-click to finish.', 'انقروا لإضافة نقاط، ونقرة مزدوجة للإنهاء.'),
    cards=[
      tool('מדידת מרחק ושטח', ('משרטטים קו ורואים אורך לכל מקטע וסכום מצטבר. לחיצה על הנקודה הראשונה (או "סגירה לשטח") סוגרת את הצורה ומציגה שטח והיקף. בסיום מוצגים גם הערכים על פני השטח: אורך או שטח לפי השיפועים, והגבהים. לחיצה כפולה או Enter מסיימים קו פתוח. אפשר לגרור נקודות לתיקון, להצמיד לשכבות, לבחור יחידות, לשמור כמה מדידות ולהוריד GeoJSON. בזמן סימון הסמן הוא צלב, ולחיצה עם גרירה מזיזה את המפה בלי להוסיף נקודה (כך בכל כלי השרטוט; ביד חופשית לוחצים רגע בלי לזוז ואז גוררים).', 'Draw a line and see the length of each segment and the running total. Clicking the first point (or "Close to area") closes the shape and shows area and perimeter. When you finish you also get the values on the terrain: length or area following the slopes, and elevations. Double-click or Enter finishes an open line. You can drag points, snap to layers, choose units, keep several measurements and download GeoJSON. While marking, the cursor is a crosshair, and press-and-drag moves the map without adding a point (in all drawing tools; in freehand, hold still for a moment and then drag).', 'ارسموا خطًا لرؤية طول كل مقطع والمجموع التراكمي. النقر على النقطة الأولى (أو "إغلاق كمساحة") يغلق الشكل ويعرض المساحة والمحيط. عند الانتهاء تظهر أيضًا القيم على سطح الأرض: الطول أو المساحة حسب الانحدارات، والارتفاعات. النقر المزدوج أو Enter ينهي خطًا مفتوحًا. يمكن سحب النقاط والالتصاق بالطبقات واختيار الوحدات وحفظ عدة قياسات وتنزيل GeoJSON. أثناء التحديد يظهر المؤشر على شكل تقاطع، والضغط مع السحب يحرك الخريطة دون إضافة نقطة (في كل أدوات الرسم؛ في الرسم الحر اضغطوا لحظة دون تحريك ثم اسحبوا).'), 'מדידה'),
      tool('מדידת רדיוס', ('לחיצה למרכז ולחיצה לרדיוס: רדיוס, שטח והיקף של עיגול.', 'Click the center, then the edge: radius, area and circumference.', 'انقروا على المركز ثم الطرف: نصف القطر والمساحة والمحيط.'), 'מדידה'),
      tool('חתך גבהים', ('גרף גבהים לאורך קו שמשרטטים. אפשר גם מלחיצה על קו קיים.', 'A height graph along a line you draw, or from a click on an existing line.', 'رسم بياني للارتفاع على طول خط ترسمونه، أو بالنقر على خط موجود.'), 'מדידה'),
      tool('חתך גובה לאורך שביל', ('עליות וירידות בשביל קיים. שם השביל מופיע בכותרת החתך, והשביל מובלט במפה בצבע שלו.', 'Ascents and descents of an existing trail. The trail name appears in the profile title and the trail is highlighted on the map in its own colour.', 'الصعود والنزول في مسار موجود. يظهر اسم المسار في عنوان المقطع ويُبرز المسار على الخريطة بلونه الأصلي.'), 'גובה ונוף'),
      tool('קו ראייה', ('האם רואים מנקודה לנקודה, ואפשר להוסיף כמה קווים. על החתך מופיעים שמות מקומות שהקו עובר בהם או לידם, וריחוף על החתך מסמן את הנקודה במפה. החישוב לא כולל עצים ומבנים.', 'Can one point be seen from another? You can add several lines. The chart names places the line passes through or near, and hovering over it marks the point on the map. Trees and buildings are not included.', 'هل تُرى نقطة من أخرى؟ يمكن إضافة عدة خطوط. يظهر على المقطع أسماء الأماكن التي يمر بها الخط أو بقربها، والتمرير فوقه يحدد النقطة على الخريطة. الحساب لا يشمل الأشجار والمباني.'), 'גובה ונוף'),
      tool('ניתוח נצפוּת', ('כל השטח שרואים מנקודה. בלי עצים ומבנים.', 'All the ground visible from a point. Trees and buildings are not included.', 'كل المساحة المرئية من نقطة، دون الأشجار والمباني.'), 'גובה ונוף')],
    shot=('profile', ('חתך גבהים בגני הזיכרון.', 'An elevation profile in the Memorial Gardens.', 'مقطع ارتفاع في حدائق الذكرى.'))),
  dict(id='nature', title=('לוויין, מזג אוויר ומים', 'Satellite, weather and water', 'الأقمار الصناعية والطقس والمياه'),
    lead=('כלים לניטור ולתכנון. התוצאות הן הערכה ולא מדידה בשטח.', 'Tools for monitoring and planning. Results are estimates, not field measurements.', 'أدوات للرصد والتخطيط. النتائج تقديرية وليست قياسات ميدانية.'),
    cards=[
      tool('חישה מרחוק (לוויין)', ('תצלומי Sentinel-2 (פיקסל של 10 מטר): צמחייה, לחות ושריפות, השוואה בין תאריכים ומגמה לאורך זמן. אפשר לנתח את כל הפארק, שטח, קו, נקודה או ישות משכבה קיימת, בלחיצה עליה במפה, ולבחור פלטת צבעים. בלשונית "עזרה" יש הסבר בתוך הכלי.', 'Sentinel-2 images (10 m pixels): vegetation, moisture and fires, date comparison and trend over time. Analyse the whole park, an area, a line, a point or a feature from an existing layer (click it on the map), and choose a colour palette. The Help tab explains the tool.', 'صور Sentinel-2 (بكسل 10 أمتار): الغطاء النباتي والرطوبة والحرائق، مقارنة بين تواريخ واتجاه عبر الزمن. يمكن تحليل المنتزه كله أو مساحة أو خط أو نقطة أو عنصر من طبقة قائمة (بالنقر عليه في الخريطة)، واختيار لوحة ألوان. تبويب المساعدة يشرح الأداة.'), 'לוויין ומזג אוויר'),
      card(('שינויים, סיווג ותובנות', 'Changes, classification and insights', 'التغيّرات والتصنيف والاستنتاجات'), ('בתוך חישה מרחוק. "שינויים" משווה בין שני תאריכים ומראה איפה הייתה ירידה או עלייה וכמה דונם. "סיווג" מחלק את השטח לסוגי כיסוי. את התוצאה אפשר להפוך לשכבה במפה או להוריד כקובץ. "תובנות" סורק את הפארק ומציע איפה כדאי לבדוק. כדאי לאמת בשטח.', 'Inside remote sensing. Changes compares two dates and shows where values dropped or rose and over how many dunams. Classification splits the ground into cover types. Turn a result into a map layer or download it. Insights scans the park and suggests places to check. Verify in the field.', 'داخل الاستشعار عن بعد. تقارن "التغيّرات" بين تاريخين وتبيّن أين انخفضت القيم أو ارتفعت وعلى كم دونم. يقسم "التصنيف" الأرض إلى أنواع غطاء. يمكن تحويل النتيجة إلى طبقة في الخريطة أو تنزيلها. تفحص "الاستنتاجات" المنتزه وتقترح أماكن للفحص. يُستحسن التحقق ميدانيًا.')),
      tool('מפת מזג אוויר', ('מפה מונפשת של תחזית, היסטוריה ותצלומי לוויין.', 'An animated map of forecast, history and satellite images.', 'خريطة متحركة للتوقعات والتاريخ وصور الأقمار الصناعية.'), 'לוויין ומזג אוויר'),
      tool('מזג אוויר ומשקעים', ('בלשונית "{נתונים}" בוחרים מה להציג (גשם, טמפרטורה, לחות, רוח, אידוי, מאזן מים, קרינה ועוד), טווח זמן משנת 1940 ועד תחזית ל-16 יום, ורזולוציה משעה עד שנה. אפשר להשוות לשנה קודמת, להרחיב את החלון, לפתוח טבלה ולהוריד CSV. הנתונים ממודל, לא מתחנה ברמת הנדיב.', 'In the {נתונים} tab choose what to show (rain, temperature, humidity, wind, evaporation, water balance, radiation and more), a time range from 1940 to a 16-day forecast, and a resolution from hour to year. Compare with the year before, widen the window, open a table or download CSV. The data comes from a model, not from a station at Ramat Hanadiv.', 'في تبويب {נתונים} تختارون ما تريدون عرضه (المطر والحرارة والرطوبة والرياح والتبخر والميزان المائي والإشعاع وغيرها)، ومدى زمنيًا من عام 1940 حتى توقعات 16 يومًا، ودقة من ساعة إلى سنة. يمكن المقارنة بالسنة السابقة وتوسيع النافذة وفتح جدول وتنزيل CSV. البيانات من نموذج وليست من محطة في رمات هنديف.'), 'לוויין ומזג אוויר'),
      tool('מדד סכנת שריפה', ('הערכה יומית ושבועית. אינה תחליף להנחיות כבאות והצלה.', 'A daily and weekly estimate. It does not replace Fire and Rescue instructions.', 'تقدير يومي وأسبوعي. لا يغني عن تعليمات الإطفاء والإنقاذ.'), 'לוויין ומזג אוויר'),
      tool('אגנים ומי נגר', ('ערוצי זרימה, אגן הניקוז של כל נקודה, אומדן נגר וסימולציית גשם.', 'Flow channels, the catchment of any point, runoff estimate and rain simulation.', 'مجاري الجريان وحوض تصريف أي نقطة وتقدير الجريان ومحاكاة المطر.'), 'שיתוף וכלי מפה'),
      tool('ליידר: מבנה הצומח', ('גובה וכיסוי צומח וחתך ענן נקודות, מסריקה משנת 2012.', 'Vegetation height, cover and point cloud sections, from a 2012 scan.', 'ارتفاع الغطاء النباتي ونسبته ومقطع سحابة النقاط، من مسح عام 2012.'), 'שיתוף וכלי מפה')]),
  dict(id='field', title=('טיולים ושטח', 'Hiking and field work', 'الرحلات والميدان'),
    lead=('מהמסך אל השביל.', 'From the screen to the trail.', 'من الشاشة إلى المسار.'),
    cards=[
      tool('מתכנן טיול', ('לוחצים לאורך הדרך והמסלול נצמד לשבילים: אורך, עליות, זמן הליכה וקובץ GPX.', 'Click along the way and the route follows the trails: length, climb, walking time and a GPX file.', 'انقروا على طول الطريق ليتبع المسار الدروب: الطول والصعود وزمن المشي وملف GPX.'), 'שיתוף וכלי מפה'),
      tool('מצב שטח', ('המיקום שלכם, מה קרוב, הקלטת מסלול ושמירת האזור לקליטה חלשה.', 'Your location, what is nearby, track recording and saving the area for weak reception.', 'موقعكم وما هو قريب وتسجيل المسار وحفظ المنطقة عند ضعف الشبكة.'), 'שיתוף וכלי מפה'),
      tool('דיווח מהשטח', ('מפגע או תצפית עם תמונה ומיקום. <b>הדיווח נשמר במכשיר שלכם ולא נשלח לרמת הנדיב</b>, ואפשר לשתף או לייצא אותו.', 'A hazard or sighting with photo and location. <b>The report is saved on your device and is not sent to Ramat Hanadiv</b>; you can share or export it.', 'خطر أو مشاهدة مع صورة وموقع. <b>يُحفظ البلاغ في جهازكم ولا يُرسل إلى رمات هنديف</b>، ويمكن مشاركته أو تصديره.'), 'שיתוף וכלי מפה'),
      card(('{סקר פוטוגרמטרי 2025}',) * 3, ('שכבות שמופו מצילום אווירי מ-27.10.2025: מבנים, שבילים, שטחי שבילים ודרכים, קירות, צמחייה ועוד. כל שכבה נדלקת בנפרד, ופרטים קטנים מופיעים כשמתקרבים. את צילום האוויר של אותו סקר מוצאים ב"צילומי אוויר" (2025). אחרי כניסה לחשבון הארגון מופיעות באותה קטגוריה גם שכבות התשתית.', 'Layers mapped from aerial photography of 27 October 2025: buildings, paths, path and road areas, walls, vegetation and more. Each layer is switched on separately, and small details appear as you zoom in. The aerial photo from the same survey is under Aerial photos (2025). After signing in with an organization account, the infrastructure layers appear in the same category.', 'طبقات رُسمت من تصوير جوي بتاريخ 27.10.2025: مبانٍ ومسارات ومساحات المسارات والطرق وجدران ونباتات وغيرها. تُشغَّل كل طبقة على حدة، وتظهر التفاصيل الصغيرة عند التقريب. الصورة الجوية من المسح نفسه موجودة ضمن الصور الجوية (2025). بعد تسجيل الدخول بحساب المؤسسة تظهر في الفئة نفسها أيضًا طبقات البنية التحتية.')),
      card(('{חירום וביטחון}',) * 3, ('קטגוריה ברשימת השכבות עם מפת חירום בלחיצה אחת: נקודות דיווח, דרכי רכב, שערים והידרנטים.', 'A category in the layer list with a one-click emergency map: reporting points, vehicle roads, gates and hydrants.', 'فئة في قائمة الطبقات مع خريطة طوارئ بنقرة واحدة: نقاط الإبلاغ وطرق المركبات والبوابات وصنابير الإطفاء.'))],
    shot=('phone', ('בטלפון סרגל הכלים בתחתית. גוללים אותו לצדדים כדי להגיע לכל הכפתורים.', 'On a phone the toolbar is at the bottom. Scroll it sideways to reach all the buttons.', 'في الهاتف يكون شريط الأدوات في الأسفل. مرّروه جانبيًا للوصول إلى كل الأزرار.'))),
  dict(id='out', title=('הדפסה, שיתוף וקבצים', 'Printing, sharing and files', 'الطباعة والمشاركة والملفات'),
    lead=('מוציאים את המפה החוצה, או מביאים אליה מידע משלכם.', 'Take the map with you, or bring your own data into it.', 'أخرجوا الخريطة، أو أضيفوا إليها بياناتكم.'),
    cards=[
      card(('הדפסה וייצוא', 'Print and export', 'الطباعة والتصدير'), ('PDF, PNG או JPEG עם כותרת, מקרא, חץ צפון, קנה מידה וגריד קואורדינטות, בגדלים A5 עד A2. כשפותחים את הכלי מתקבלת מפה דו-ממדית של כל הפארק בעמוד A4 לאורך, בקנה מידה 1:15,000, עם רשת ישראל החדשה. אפשר לשנות כל הגדרה.', 'PDF, PNG or JPEG with title, legend, north arrow, scale and coordinate grid, in sizes A5 to A2. The tool opens with a 2D map of the whole park on a portrait A4 page at 1:15,000, with the Israeli Transverse Mercator grid. Every setting can be changed.', 'PDF أو PNG أو JPEG مع عنوان ومفتاح وسهم الشمال ومقياس وشبكة إحداثيات، بمقاسات A5 حتى A2. عند فتح الأداة تظهر خريطة ثنائية الأبعاد للمنتزه كله على صفحة A4 طولية بمقياس 1:15,000 مع شبكة إسرائيل الجديدة. يمكن تغيير كل إعداد.'), ('{הדפסה}',) * 3),
      tool('דוח אזור', ('מסמנים שטח ומקבלים סיכום להדפסה: שטח, גבהים, מה יש בו, צמחייה וגשם.', 'Mark an area and get a printable summary: size, heights, what is inside, vegetation and rain.', 'حددوا مساحة لتحصلوا على ملخص للطباعة: المساحة والارتفاعات والمحتوى والنبات والمطر.'), 'שיתוף וכלי מפה'),
      tool('שיתוף וקישור (QR)', ('קישור וקוד QR ששומרים את המיקום, התצוגה והשכבות הדולקות.', 'A link and QR code that keep the location, view and visible layers.', 'رابط ورمز QR يحفظان الموقع والعرض والطبقات الظاهرة.'), 'שיתוף וכלי מפה'),
      tool('ציור והערות', ('נקודות, טקסט, קווים וצורות על המפה, עם עריכה וייצוא.', 'Points, text, lines and shapes on the map, with editing and export.', 'نقاط ونص وخطوط وأشكال على الخريطة، مع التحرير والتصدير.'), 'שיתוף וכלי מפה'),
      tool('השוואת תצלומי אוויר', ('מסך השוואה בין שני תצלומים משנים שונות (מ-1956), וגם מול לוויין או מפה. נפתח גם מהכפתור "{השוואה בין שנים}" בקטגוריית צילומי האוויר. בוחרים שנה בציר השנים, ואחת מהדרכים: וילון, עדשה, זה לצד זה, מעבר הדרגתי, הבהוב, הדגשת הבדלים או ציר זמן שרץ לבד. אפשר לסמן שינויים, להוריד אותם או להוסיף כשכבה, לשמור תמונה ולהעתיק קישור. מקשים: רווח מחליף צדדים, [ ו-] עוברים שנה, Esc סוגר.', 'Compare two aerial photos from different years (from 1956), or a photo with satellite or map. Also opens from the {השוואה בין שנים} button in the aerial photos category. Pick years on the year strip and a mode: swipe, lens, side by side, fade, blink, highlight differences or an automatic timeline. Mark changes, download them or add them as a layer, save an image and copy a link. Keys: space swaps sides, [ and ] change year, Esc closes.', 'مقارنة صورتين جويتين من سنوات مختلفة (منذ 1956)، أو صورة مع القمر الصناعي أو الخريطة. تُفتح أيضًا من زر {השוואה בין שנים} في فئة الصور الجوية. اختاروا السنة من شريط السنوات وطريقة: ستارة، عدسة، جنبًا إلى جنب، تلاشٍ، وميض، إبراز الفروق أو خط زمني تلقائي. يمكن تحديد التغييرات وتنزيلها أو إضافتها كطبقة، وحفظ صورة ونسخ رابط. المفاتيح: المسافة تبدل الجانبين، [ و ] تغيّر السنة، Esc يغلق.'), 'שיתוף וכלי מפה'),
      tool('קפיצה לקואורדינטות', ('גיאוגרפי, ITM או UTM.', 'Geographic, ITM or UTM.', 'جغرافية أو ITM أو UTM.'), 'שיתוף וכלי מפה'),
      tool('קבצים ושרטוטים', ('פתיחת AutoCAD (DWG, DXF), Shapefile (ZIP), KML, GPX, GeoJSON, CSV ו-Excel. הקבצים נקראים בדפדפן ולא נשלחים לשום שרת.', 'Open AutoCAD (DWG, DXF), Shapefile (ZIP), KML, GPX, GeoJSON, CSV and Excel. Files are read in your browser and are not sent to any server.', 'افتحوا AutoCAD (DWG, DXF) وShapefile (ZIP) وKML وGPX وGeoJSON وCSV وExcel. تُقرأ الملفات في المتصفح ولا تُرسل إلى أي خادم.'), 'שיתוף וכלי מפה'),
      tool('ייצוא השכבות הגלויות', ('הורדת מה שדולק כ-GeoJSON או KML.', 'Download what is visible as GeoJSON or KML.', 'تنزيل ما هو ظاهر بصيغة GeoJSON أو KML.'), 'שיתוף וכלי מפה')],
    shot=('print', ('המסגרת על המפה מראה מה ייכנס לדף.', 'The frame on the map shows what will be on the page.', 'الإطار على الخريطة يبيّن ما سيدخل في الصفحة.'))),
  dict(id='more', title=('עוד באתר', 'More on the site', 'المزيد في الموقع'), lead=None,
    cards=[
      card(('מידע על כל שכבה', 'About every layer', 'معلومات عن كل طبقة'), ('הכפתור i שליד כל שכבה ברשימה פותח את המטה-דאטה שלה: תקציר ותיאור, מספר רשומות, תאריך עדכון, מקור ותנאי שימוש ושדות. שכבות שמוסיפים ממקורות אחרים נדלקות מיד.', 'The i button next to each layer in the list opens its metadata: summary and description, record count, update date, source, terms of use and fields. Layers you add from other sources are switched on right away.', 'الزر i بجانب كل طبقة في القائمة يفتح بياناتها الوصفية: ملخص ووصف وعدد السجلات وتاريخ التحديث والمصدر وشروط الاستخدام والحقول. الطبقات المضافة من مصادر أخرى تُشغَّل فورًا.'), href='map.html'),
      card(('{נתונים}',) * 3, ('הורדת שכבות בפורמטים פתוחים, עם תצוגה מקדימה.', 'Download layers in open formats, with a preview.', 'تنزيل الطبقات بصيغ مفتوحة مع معاينة.'), href='data.html'),
      card(('{אפליקציות}',) * 3, ('מפות סיפור ויישומים של רמת הנדיב, כולל גרסאות חדשות שנבנו באתר: סיור וירטואלי בגנים עם מפה שעוקבת אחרי התחנות, דשבורד ספירת הפרפרים ודשבורד סקר העשבוניים. בסיור: מעבר בין תחנות בחצים, רשימת כל התחנות, השמעת הטקסט, ניווט והמיקום שלכם על המפה. בדשבורד: סינון לפי שנה, מין, בית גידול, גיל, ניסיון, שעה וישוב או לפי מה שרואים במפה, מפת חום, טבלת מינים לפי שנים, רשימת דיווחים, הורדת CSV וקישור לשיתוף התצוגה. בדשבורד הפרפרים יש גם אינפוגרפיקות: משפחות, תרשים עכביש להשוואת שנים, שעון ספירה, לוח שנה ומפת מינים. סקר העשבוניים נפתח בשאלות המחקר ובמה שנמצא, עם קישור להרצאה ולתרשים המתאים. בלשוניות: האתר מול הטיפול (מפת דמיון של הרכב המינים, אפשר לבחור חלקה ולראות את המסלול שלה), טיפול מול ביקורת בכל בית גידול לפי חמישה מדדים שבוחרים בכפתורים, טבלת עושר לכל חלקה, התמדה ותחלופה, מינים בעלייה ובירידה, ומינים לפי בית גידול ושכיחות. בלשונית "חלקה, חתך וריבוע" עוברים בין ארבע רמות (חלקה, חתך, ריבוע ומין) בלחיצה על כרטיס, משבצת או המפה, מסננים לפי שנה, קבוצה תפקודית ומין, משווים טיפולים ומורידים CSV. בשני הדשבורדים יש לשונית לכל שאלה (מה המצב, מה השתנה, איפה, כמה לסמוך ועוד), פס מדדים עם גרף זעיר לאורך השנים, ועמוד איכות נתונים. בדשבורד הפרפרים מפת "איפה?" כוללת ציר זמן עם כפתור {הפעלה}. לכולם כפתור חזרה לכל האפליקציות, והם מותאמים גם לטלפון ולטאבלט. אפליקציות שנבנו באתר נפתחות באותה לשונית, ואפליקציות חיצוניות בלשונית חדשה.', 'Ramat Hanadiv story maps and apps, including new versions built into this site: a virtual garden tour with a map that follows the stops, and a butterfly count dashboard and a herbaceous survey dashboard. In the tour: arrows between stops, a list of all stops, text read aloud, directions and your location on the map. In the dashboard: filter by year, species, habitat, age, experience, time of day and town or by what the map shows, a heat map, a species by year table, the list of reports, CSV download and a link that shares the view. The butterfly dashboard also has infographics: families, a radar chart comparing years, a counting clock, a calendar and a species map. The herbaceous survey opens on the research questions and what was found, with links to the talk and to the matching chart. Its tabs cover site against treatment (a similarity map of species composition, where you can pick a plot and see its path), treatment against control in each habitat by five measures you choose with buttons, a richness table for every plot, persistence and turnover, rising and declining species, and species by habitat and by how common they are. In the "Plot, transect, quadrat" tab you move between four levels (plot, transect, quadrat and species) by clicking a card, a cell or the map, filter by year, functional group and species, compare treatments and download CSV. Both dashboards have a tab for each question (where things stand, what changed, where, how reliable and more), a strip of figures with a small chart over the years, and a data quality page. In the butterfly dashboard the "Where?" map has a time slider with a "{הפעלה}" button. All have a button back to all apps and work on phones and tablets. Apps built into this site open in the same tab; external apps open in a new one.', 'خرائط قصصية وتطبيقات رمات هنديف، ومنها نسخ جديدة داخل الموقع: جولة افتراضية في الحدائق مع خريطة تتبع المحطات، ولوحة إحصاء الفراشات ولوحة مسح الأعشاب. في الجولة: أسهم للتنقل بين المحطات وقائمة بكل المحطات وقراءة النص بصوت واتجاهات وموقعكم على الخريطة. في اللوحة: تصفية حسب السنة والنوع والموئل والعمر والخبرة والساعة والبلدة أو حسب ما يظهر على الخريطة، وخريطة حرارية، وجدول الأنواع عبر السنين، وقائمة التقارير، وتنزيل CSV، ورابط لمشاركة العرض. في لوحة الفراشات أيضًا إنفوغرافيك: العائلات ومخطط عنكبوت لمقارنة السنوات وساعة العد وتقويم وخريطة الأنواع. يفتح مسح الأعشاب بأسئلة البحث وما وُجد، مع روابط للمحاضرة وللرسم المناسب. وفي الألسنة: الموقع مقابل المعالجة (خريطة تشابه لتركيبة الأنواع، ويمكن اختيار قطعة ورؤية مسارها)، والمعالجة مقابل الضابطة في كل موئل حسب خمسة مقاييس تختارونها بالأزرار، وجدول الغنى لكل قطعة، والثبات والتبدل، والأنواع المتزايدة والمتراجعة، والأنواع حسب الموئل ومدى شيوعها. في لسان "قطعة ومقطع ومربع" تنتقلون بين أربعة مستويات (قطعة ومقطع ومربع ونوع) بالنقر على بطاقة أو خانة أو على الخريطة، وتصفون حسب السنة والمجموعة الوظيفية والنوع، وتقارنون المعالجات وتنزلون CSV. في اللوحتين لسان لكل سؤال (ما الوضع، ماذا تغير، أين، ما مدى الموثوقية وغيرها)، وشريط مؤشرات مع رسم صغير عبر السنين، وصفحة لجودة البيانات. في لوحة الفراشات تتضمن خريطة "أين؟" خطًا زمنيًا مع زر "{הפעלה}". في جميعها زر للعودة إلى كل التطبيقات، وهي ملائمة للهاتف واللوح. تُفتح التطبيقات المبنية داخل الموقع في علامة التبويب نفسها، والتطبيقات الخارجية في علامة تبويب جديدة.'), href='apps.html'),
      card(('{אודות}',) * 3, ('מקורות המידע, רישיונות וקרדיטים.', 'Data sources, licenses and credits.', 'مصادر البيانات والتراخيص والإسناد.'), href='about.html')]),
]

# ---- יצירת ה-HTML ----
def render(i):
    lang = LANGS[i]
    q = '' if i == 0 else f'?lang={lang}'
    def tx(t):
        return ui(t[i], i).replace('href="map.html"', f'href="map.html{q}"')
    out = [f'<section class="page-head"><h1>{tx(PAGE_TITLE)}</h1><p>{tx(PAGE_LEAD)}</p><p><a class="g-go" href="map.html{q}">{tx(OPEN)}</a></p></section>',
           f'<nav class="g-toc" aria-label="{tx(TOC)}">' + ''.join(f'<a href="#{s["id"]}">{tx(s["title"])}</a>' for s in SECTIONS) + '</nav>',
           '<div class="g-body">']
    for s in SECTIONS:
        out.append(f'<section id="{s["id"]}" class="g-sec"><h2>{tx(s["title"])}</h2>' + (f'<p class="g-lead">{tx(s["lead"])}</p>' if s['lead'] else ''))
        if 'steps' in s:
            out.append('<ol class="g-steps">' + ''.join(f'<li>{tx(x)}</li>' for x in s['steps']) + '</ol>')
        if 'cards' in s:
            out.append('<div class="g-grid">')
            for _, title, text, where, href in s['cards']:
                h = f'<a href="{href}{q}">{tx(title)}</a>' if href else tx(title)
                w = f'<small>{tx(where)}</small>' if where else ''
                out.append(f'<article class="g-card"><h3>{h}</h3><p>{tx(text)}</p>{w}</article>')
            out.append('</div>')
        if 'shot' in s:
            name, cap = s['shot']
            src = f'assets/guide/{"" if i == 0 else lang + "/"}{name}.jpg'
            cls = 'g-shot g-phone' if name == 'phone' else 'g-shot'
            out.append(f'<figure class="{cls}"><a href="{src}" target="_blank" rel="noopener"><img src="{src}" alt="{tx(cap)}" loading="lazy"></a><figcaption>{tx(cap)}</figcaption></figure>')
        out.append('</section>')
    out.append('</div>')
    d = 'ltr' if lang == 'en' else 'rtl'
    return f'<template id="guide-{lang}"><div lang="{lang}" dir="{d}">\n' + '\n'.join(out) + '\n</div></template>'

html = '''<!doctype html>
<html lang="he" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>מדריך למשתמש – רמת הנדיב</title>
  <link rel="stylesheet" href="css/main.css">
  <link rel="stylesheet" href="css/guide.css">
</head>
<body>
  <!-- הקובץ נוצר על ידי tools/make-guide.py. לא לערוך כאן. -->
  <header id="site-header"></header>
  <main data-i18n-skip></main>
  <footer id="site-footer"></footer>
''' + '\n'.join(render(i) for i in range(3)) + '''
  <script type="module">
    import { loadConfig } from './js/config.js';
    import { renderLayout } from './js/layout.js';
    import { lang } from './js/i18n.js';
    document.querySelector('main').append(document.getElementById(`guide-${lang}`).content.cloneNode(true));
    document.title = ''' + repr(dict(zip(LANGS, [t + ' – ' + n for t, n in zip(PAGE_TITLE, ('רמת הנדיב', 'Ramat Hanadiv', 'رمات هنديف'))]))) + '''[lang];
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
    const { site } = await loadConfig();
    renderLayout('guide', site);
  </script>
</body>
</html>
'''

# כל כלי בתפריט "כלים" חייב להופיע במדריך
menu = (ROOT / 'js/mapgl-menu.js').read_text()
selectors = re.findall(r"\['\[(data-[a-z]+=\"[a-z]+\")\]'", menu)
names = {}
for f in (ROOT / 'js').glob('mapgl*.js'):
    for sel, name in re.findall(r'<button[^>]*?(data-[a-z]+="[a-z]+")[^>]*>([^<$]+)</button>', f.read_text()):
        names.setdefault(sel, name)
covered = {m for s in SECTIONS for c in s.get('cards', []) for m in re.findall(r'\{([^{}]+)\}', c[1][0])}
missing = [names.get(s, s) for s in selectors if names.get(s) not in covered]
if missing:
    raise SystemExit('כלים שחסרים במדריך: ' + ', '.join(missing))
(ROOT / 'guide.html').write_text(html)
print(f'guide.html: {len(selectors)} כלים מכוסים, {len(SECTIONS)} פרקים, 3 שפות')
