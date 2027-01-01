// מדריך צעד אחר צעד לכל אפליקציה: צעדים ראשונים, ושאלות נפוצות עם הדרך לתשובה.
// מופיע בחלונית "איך משתמשים", ובכל עמוד בכפתור "מה אפשר לגלות כאן?" (רק השאלות של אותו עמוד).
// p = מזהה העמוד בתפריט הצד (או בלי p, אם אין עמודים). q = השאלה. s = הצעדים.
// כאן שלוש השפות כתובות זו לצד זו, כמו ב-app-about.js
import { lang, t } from './i18n.js';
import { esc } from './own-common.js';

const L = (he, en, ar) => ({ he, en, ar });
const s = (x) => esc(x[lang] || x.he);

// --- צעדים שחוזרים בכמה אפליקציות ---
const MENU = L('בוחרים עמוד בתפריט הצד. כל עמוד עונה על שאלה אחת. בטלפון התפריט נפתח מהכפתור שבראש הדף.', 'Choose a page in the side menu. Each page answers one question. On a phone the menu opens from the button at the top.', 'نختار صفحة من القائمة الجانبية. كل صفحة تجيب عن سؤال واحد. في الهاتف تُفتح القائمة من الزر أعلى الصفحة.');
const FILTER = L('מצמצמים בשורת הסינון שלמעלה: שנים, חודש, מין ועוד. "עוד מסננים" פותח את השאר. הסינון נשמר כשעוברים עמוד.', 'Narrow down in the filter row at the top: years, month, species and more. "More filters" opens the rest. Filters stay on when you change page.', 'نضيّق في صف التصفية أعلاه: السنوات والشهر والنوع وغيرها. "المزيد من عوامل التصفية" يفتح الباقي. تبقى التصفية عند تغيير الصفحة.');
const CLICK = L('לוחצים על עמודה, שורה או משבצת בתרשים כדי להתמקד בה. לחיצה נוספת מבטלת.', 'Click a bar, row or square in a chart to focus on it. Click again to undo.', 'نضغط على عمود أو صف أو مربع في الرسم للتركيز عليه. ضغطة أخرى تلغي.');
const READ = L('לא ברור איך לקרוא תרשים? לוחצים על i ליד הכותרת שלו.', 'Not sure how to read a chart? Click the i next to its title.', 'غير واضح كيف تُقرأ الرسوم؟ نضغط على i بجانب العنوان.');
const TAKE = L('בסוף לוקחים את התוצאה: "העתקת קישור לתצוגה" שומר את הסינון בקישור, ובעמוד "כל הנתונים" מורידים ל-Excel או ל-CSV.', 'Take the result with you: "Copy link to this view" keeps the filters in the link, and "All the data" downloads to Excel or CSV.', 'في النهاية نأخذ النتيجة: "نسخ رابط العرض" يحفظ التصفية في الرابط، وفي صفحة "كل البيانات" ننزّل إلى Excel أو CSV.');
const DATA_Q = { p: 'data', q: L('איך מורידים נתונים לעבודה ב-Excel?', 'How do I download data for Excel?', 'كيف ننزّل البيانات إلى Excel؟'), s: [
  L('מסננים קודם למה שצריך. הטבלה מציגה רק את מה שעבר את הסינון.', 'Filter first. The table shows only what passes the filters.', 'نصفّي أولًا. يعرض الجدول فقط ما اجتاز التصفية.'),
  L('מחפשים בתיבת החיפוש, וממיינים בלחיצה על כותרת עמודה.', 'Search in the box, and sort by clicking a column heading.', 'نبحث في خانة البحث، ونرتّب بالضغط على عنوان عمود.'),
  L('לוחצים על Excel או על CSV.', 'Click Excel or CSV.', 'نضغط على Excel أو CSV.')] };
const GALLERY_Q = { p: 'info', q: L('איך בונים לעצמי לוח תרשימים?', 'How do I build my own chart board?', 'كيف أبني لوحة رسوم خاصة بي؟'), s: [
  L('גוללים בין התרשימים. כולם מציגים את אותם נתונים מזוויות שונות, ולפי הסינון שלמעלה.', 'Scroll through the charts. They all show the same data from different angles, using the filters above.', 'نمرّر بين الرسوم. كلها تعرض البيانات نفسها من زوايا مختلفة وحسب التصفية أعلاه.'),
  L('לוחצים על עריכת הסידור, גוררים תרשימים למקום ומגדילים או מקטינים אותם.', 'Choose to edit the layout, drag charts into place and make them bigger or smaller.', 'نختار تعديل الترتيب، نسحب الرسوم إلى مكانها ونكبّرها أو نصغّرها.')] };
const QUALITY_Q = { p: 'quality', q: L('האם אפשר להסתמך על המספרים?', 'Can I rely on the numbers?', 'هل يمكن الاعتماد على الأرقام؟'), s: [
  L('בודקים כמה ימי סקר היו וכמה רשומות חסרות מקום או תאריך.', 'Check how many survey days there were, and how many records lack a place or date.', 'نفحص كم يوم مسح كان وكم سجلًا ينقصه مكان أو تاريخ.'),
  L('אם מספר ימי הסקר משתנה בין השנים, משווים לפי "ממוצע ליום סקר" ולא לפי הסך.', 'If survey days differ between years, compare the "average per survey day", not the total.', 'إذا اختلف عدد أيام المسح بين السنوات، نقارن حسب "المعدل ليوم مسح" وليس المجموع.')] };
// שאלות שמתאימות לכל ניתוח מסוג monitor.html
const monitorQ = (what) => [
  { p: 'overview', q: L('האם יש עלייה או ירידה לאורך השנים?', 'Is there a rise or a fall over the years?', 'هل هناك ارتفاع أو انخفاض عبر السنين؟'), s: [
    L('מסתכלים בכרטיסי המדדים: העמודות הקטנות מראות כל שנה.', 'Look at the measure cards: the small bars show each year.', 'ننظر إلى بطاقات المؤشرات: الأعمدة الصغيرة تعرض كل سنة.'),
    L('מסמנים "ממוצע ליום סקר", אם הוא מופיע, כדי ששנה עם יותר יציאות לא תיראה גבוהה יותר.', 'Tick "average per survey day", if shown, so that a year with more outings does not look higher.', 'نعلّم "المعدل ليوم مسح"، إن ظهر، كي لا تبدو سنة فيها خرجات أكثر أعلى.'),
    L('לוחצים על שורה ברשימה שבתחתית ורואים אם המגמה נכונה גם לה.', 'Click a row in the list at the bottom to see whether the trend holds for it too.', 'نضغط على صف في القائمة أسفل الصفحة ونرى إن كان الاتجاه ينطبق عليه أيضًا.')] },
  { p: 'breakdown', q: L('איך מצליבים שני נתונים, למשל מין מול שנה?', 'How do I cross two fields, such as species by year?', 'كيف نقاطع معطيين، مثل النوع مقابل السنة؟'), s: [
    L('ב"שורות" בוחרים את הנתון הראשון וב"עמודות" את השני.', 'Pick the first field in "Rows" and the second in "Columns".', 'نختار المعطى الأول في "صفوف" والثاني في "أعمدة".'),
    L('מחפשים משבצות כהות: שם נרשם הכי הרבה. משבצת ריקה פירושה שלא נרשם דבר.', 'Look for dark squares: that is where most was recorded. An empty square means nothing was recorded.', 'نبحث عن المربعات الداكنة: هناك سُجّل الأكثر. المربع الفارغ يعني أنه لم يُسجّل شيء.'),
    L('לחיצה על שם שורה מסננת את כל העמודים לפיו.', 'Click a row name to filter every page by it.', 'الضغط على اسم صف يصفّي كل الصفحات حسبه.')] },
  { p: 'map', q: what, s: [
    L('לוחצים על מקום במפה. נפתח כרטיס עם כל מה שנרשם בו, בכל השנים.', 'Click a place on the map. A card opens with everything recorded there, in all years.', 'نضغط على مكان في الخريطة. تُفتح بطاقة فيها كل ما سُجّل فيه في كل السنين.'),
    L('בסיכום לוחצים על שנה כדי לראות רק אותה.', 'In the summary, click a year to see only that year.', 'في الملخص نضغط على سنة لنرى تلك السنة فقط.'),
    L('בלשונית השנייה בוחרים ערך מהרשימה, ומגיעים לכל התצפיות שלו במקום.', 'In the second tab choose a value from the list to reach all its observations there.', 'في التبويب الثاني نختار قيمة من القائمة ونصل إلى كل مشاهداتها في المكان.'),
    L('בלשונית "ימי סקר" פותחים יום ורואים כל תצפית עם כל הפרטים.', 'In "Survey days", open a day to see each observation with all its details.', 'في "أيام المسح" نفتح يومًا ونرى كل مشاهدة بكل تفاصيلها.')] },
  GALLERY_Q, DATA_Q, QUALITY_Q,
];
const FIRST = [MENU, FILTER, CLICK, READ, TAKE];

export const GUIDES = {
  phenology: { first: FIRST, ask: [
    { p: 'season', q: L('מתי פורח מין מסוים?', 'When does a species flower?', 'متى يزهر نوع معيّن؟'), s: [
      L('ב"עוד מסננים" בוחרים את המין.', 'Choose the species under "More filters".', 'نختار النوع من "المزيد من عوامل التصفية".'),
      L('ב"לוח הפריחה" רצף של משבצות כהות הוא תקופת הפריחה העיקרית.', 'In the flowering calendar, a run of dark squares is the main flowering period.', 'في تقويم الإزهار، تتابع المربعات الداكنة هو فترة الإزهار الرئيسية.'),
      L('ב"השוואה לאורך השנה" מסמנים כמה עונות ורואים אם הפריחה הקדימה או איחרה.', 'In "Comparison along the year", tick several seasons to see whether flowering came earlier or later.', 'في "مقارنة على مدار السنة" نعلّم عدة مواسم ونرى إن تقدّم الإزهار أو تأخر.')] },
    { p: 'season', q: L('מה פורח עכשיו?', 'What is in flower now?', 'ماذا يزهر الآن؟'), s: [
      L('בוחרים את החודש בשורת הסינון, ומשאירים את כל השנים.', 'Choose the month in the filter row and keep all years.', 'نختار الشهر في صف التصفية ونبقي كل السنوات.'),
      L('פותחים את "טבלה מלאה עם מספרים": המינים בראשה הם אלה שנצפו הכי הרבה בחודש הזה.', 'Open "Full table with numbers": the species at the top are those seen most in that month.', 'نفتح "الجدول الكامل مع الأرقام": الأنواع في أعلاه هي الأكثر مشاهدة في هذا الشهر.')] },
    { p: 'weather', q: L('האם הגשם משפיע על הפריחה?', 'Does rain affect flowering?', 'هل يؤثر المطر في الإزهار؟'), s: [
      L('בכלי "גשם ומועדים" בוחרים מין ומדד גשם.', 'In the rain and dates tool, choose a species and a rain measure.', 'في أداة المطر والمواعيد نختار نوعًا ومقياس مطر.'),
      L('כל נקודה היא עונה. אם הנקודות מסתדרות בקו, יש קשר. אם הן מפוזרות, אין.', 'Each dot is a season. If the dots line up there is a link. If they are scattered there is none.', 'كل نقطة موسم. إذا اصطفّت النقاط فهناك علاقة، وإذا تبعثرت فلا.'),
      L('זכרו שמדובר במעט עונות, ולכן קשר הוא רמז לבדיקה ולא הוכחה.', 'Remember there are only a few seasons, so a link is a hint to check, not proof.', 'تذكّروا أن عدد المواسم قليل، لذلك العلاقة تلميح للفحص وليست إثباتًا.')] },
    ...monitorQ(L('מה נצפה בתחנה מסוימת, לאורך כל השנים?', 'What was seen at one station, over all the years?', 'ماذا شوهد في محطة معيّنة عبر كل السنين؟'))] },
  bees: { first: FIRST, ask: [
    { p: 'links', q: L('אילו דבורים מבקרות על צמח מסוים?', 'Which bees visit a plant?', 'أي نحل يزور نبتة معيّنة؟'), s: [
      L('בוחרים ברמה: סוג דבורה, משפחה או סוג מדעי.', 'Choose the level: bee type, family or genus.', 'نختار المستوى: نوع النحلة أو العائلة أو الجنس.'),
      L('מחפשים את הצמח בטבלה. משבצת כהה: יותר נחיתות.', 'Find the plant in the table. Darker square: more landings.', 'نبحث عن النبتة في الجدول. مربع أغمق: هبوط أكثر.'),
      L('לחיצה על שם מסננת את כל העמודים לפיו.', 'Click a name to filter every page by it.', 'الضغط على اسم يصفّي كل الصفحات حسبه.')] },
    { p: 'weather', q: L('באיזה מזג אוויר רואים יותר דבורים?', 'In what weather are more bees seen?', 'في أي طقس نرى نحلًا أكثر؟'), s: [
      L('בראש העמוד משווים ימי שמש לימים מעוננים.', 'At the top of the page, compare sunny and cloudy days.', 'في أعلى الصفحة نقارن الأيام المشمسة بالغائمة.'),
      L('ב"מה קשור למה" כתום פירושו יותר דבורים כשהערך גבוה, וכחול פחות.', 'In "What goes with what", orange means more bees when the value is high, blue means fewer.', 'في "ما المرتبط بماذا" البرتقالي يعني نحلًا أكثر عندما تكون القيمة عالية، والأزرق أقل.')] },
    ...monitorQ(L('מה נרשם בחתך או בחלקה מסוימים?', 'What was recorded in one transect or plot?', 'ماذا سُجّل في مقطع أو قطعة معيّنة؟'))] },
  gazelles: { first: FIRST, ask: monitorQ(L('איפה נצפו צבאים או חוגלות?', 'Where were gazelles or partridges seen?', 'أين شوهدت الغزلان أو الحجل؟')) },
  roadkill: { first: FIRST, ask: [
    { p: 'map', q: L('איפה הקטעים המסוכנים בכביש?', 'Where are the dangerous road sections?', 'أين المقاطع الخطرة في الطريق؟'), s: [
      L('מסננים לפי מין, או משאירים הכול.', 'Filter by species, or keep everything.', 'نصفّي حسب النوع أو نبقي الكل.'),
      L('מחפשים צבירי נקודות לאורך הכביש ומקרבים אליהם.', 'Look for clusters of points along the road and zoom in.', 'نبحث عن تجمعات نقاط على طول الطريق ونقرّب إليها.'),
      L('משנים את טווח השנים ובודקים אם הצביר חוזר. צביר שחוזר הוא ממצא חזק יותר.', 'Change the year range and check whether the cluster repeats. A repeating cluster is a stronger finding.', 'نغيّر مدى السنوات ونفحص إن كان التجمع يتكرر. التجمع المتكرر نتيجة أقوى.')] },
    { p: 'season', q: L('באיזו עונה נדרסים יותר?', 'In which season are more animals hit?', 'في أي موسم يُدهس أكثر؟'), s: [
      L('מסמנים "ממוצע ליום סקר", כי לא בכל חודש היו אותו מספר יציאות.', 'Tick "average per survey day", because not every month had the same number of outings.', 'نعلّم "المعدل ليوم مسح"، لأن عدد الخرجات لم يكن متساويًا في كل شهر.'),
      L('משווים את גובה העמודות, ואז בוחרים מין ורואים אם העונה שלו שונה.', 'Compare bar heights, then choose a species and see whether its season differs.', 'نقارن ارتفاع الأعمدة، ثم نختار نوعًا ونرى إن كان موسمه مختلفًا.')] },
    ...monitorQ(L('מה נרשם במקום מסוים?', 'What was recorded at one place?', 'ماذا سُجّل في مكان معيّن؟'))] },
  birds: { first: [MENU, CLICK, READ, L('עמודי "חקר ונתונים" שבתחתית התפריט מאפשרים לסנן, להצליב ולהוריד את כל התצפיות.', 'The "Explore and data" pages at the bottom of the menu let you filter, cross and download all observations.', 'صفحات "الاستكشاف والبيانات" أسفل القائمة تتيح التصفية والمقاطعة وتنزيل كل المشاهدات.')], ask: [
    { p: 'trends', q: L('אילו מינים בעלייה ואילו בירידה?', 'Which species are rising and which are falling?', 'أي الأنواع في ارتفاع وأيها في انخفاض؟'), s: [
      L('מסתכלים על הכיוון של כל גרף לאורך זמן, ולא על שנה אחת.', 'Look at the direction of each graph over time, not at a single year.', 'ننظر إلى اتجاه كل رسم عبر الزمن وليس إلى سنة واحدة.'),
      L('מחפשים את הסימון "מובהק": שינוי שקשה להסביר במקריות.', 'Look for "significant": a change that is hard to explain by chance.', 'نبحث عن إشارة "دالّ": تغيّر يصعب تفسيره بالصدفة.')] },
    { p: 'young', q: L('אילו מינים מתרבים בפארק?', 'Which species breed in the park?', 'أي الأنواع تتكاثر في المتنزه؟'), s: [
      L('בוחנים את אחוז התצפיות עם צעירים או משפחה בכל מין.', 'Check the share of observations with young or a family for each species.', 'نفحص نسبة المشاهدات مع صغار أو عائلة لكل نوع.'),
      L('אחוז שחוזר שנה אחר שנה הוא סימן טוב לקינון קבוע.', 'A share that repeats year after year is a good sign of regular nesting.', 'النسبة التي تتكرر سنة بعد سنة دليل جيد على تعشيش ثابت.')] },
    { p: 'community', q: L('האם הרכב הציפורים משתנה?', 'Is the bird community changing?', 'هل يتغيّر تركيب الطيور؟'), s: [
      L('כל נקודה היא יום סקר. נקודות קרובות: ציפורים דומות.', 'Each dot is a survey day. Close dots: similar birds.', 'كل نقطة يوم مسح. النقاط القريبة: طيور متشابهة.'),
      L('אם הצבעים של השנים נפרדים לקבוצות, ההרכב השתנה.', 'If the colours of the years form separate groups, the community changed.', 'إذا انفصلت ألوان السنين إلى مجموعات فقد تغيّر التركيب.')] },
    { p: 'map', q: L('איפה נצפה מין מסוים?', 'Where was a species seen?', 'أين شوهد نوع معيّن؟'), s: [
      L('בוחרים מין ושנה, ורואים את הנקודות לאורך החתכים.', 'Choose a species and a year, and see the points along the transects.', 'نختار نوعًا وسنة ونرى النقاط على طول المقاطع.'),
      L('מחליפים שנה ובודקים אם המקומות נשארים קבועים.', 'Change the year and check whether the places stay the same.', 'نغيّر السنة ونفحص إن بقيت الأماكن ثابتة.')] },
    QUALITY_Q] },
  herb: { first: [MENU, CLICK, READ, L('עמודי "חקר ונתונים" שבתחתית התפריט מאפשרים לסנן, להצליב ולהוריד את כל הרשומות.', 'The "Explore and data" pages at the bottom of the menu let you filter, cross and download all records.', 'صفحات "الاستكشاف والبيانات" أسفل القائمة تتيح التصفية والمقاطعة وتنزيل كل السجلات.')], ask: [
    { p: 'treatment', q: L('האם הרעייה משנה את מספר המינים?', 'Does grazing change the number of species?', 'هل يغيّر الرعي عدد الأنواع؟'), s: [
      L('בוחרים מדד, למשל מספר מינים בריבוע.', 'Choose a measure, such as species per quadrat.', 'نختار مقياسًا، مثل عدد الأنواع في المربع.'),
      L('משווים בכל בית גידול בין חלקה מטופלת לחלקת ביקורת.', 'In each habitat, compare the treated plot with the control.', 'في كل موئل نقارن القطعة المعالجة بقطعة المراقبة.'),
      L('בודקים את הקו הדק שמעל העמודה. אם ההבדל קטן ממנו, ייתכן שהוא מקרי.', 'Check the thin line above the bar. If the difference is smaller than it, it may be chance.', 'نفحص الخط الرفيع فوق العمود. إذا كان الفرق أصغر منه فقد يكون صدفة.')] },
    { p: 'explore', q: L('מה גדל בריבוע מסוים, בכל שנה?', 'What grows in one quadrat, each year?', 'ماذا ينمو في مربع معيّن كل سنة؟'), s: [
      L('לוחצים על חלקה במפה, אחר כך על חתך, ואז על ריבוע.', 'Click a plot on the map, then a transect, then a quadrat.', 'نضغط على قطعة في الخريطة، ثم على مقطع، ثم على مربع.'),
      L('רשימת המינים והתרשימים מתעדכנים לפי הבחירה.', 'The species list and the charts follow your choice.', 'تتحدث قائمة الأنواع والرسوم حسب الاختيار.'),
      L('חוזרים רמה אחת למעלה בשורת הניווט שמעל.', 'Go back up a level with the trail above.', 'نعود مستوى إلى الأعلى من شريط التنقل أعلاه.')] },
    { p: 'trends', q: L('האם המגוון משתנה עם השנים?', 'Is diversity changing over the years?', 'هل يتغيّر التنوع مع السنين؟'), s: [
      L('עלייה או ירידה בכל בתי הגידול יחד נובעת לרוב ממזג האוויר.', 'A rise or fall in all habitats together is usually due to the weather.', 'الارتفاع أو الانخفاض في كل الموائل معًا يعود غالبًا إلى الطقس.'),
      L('שינוי בבית גידול אחד בלבד הוא סימן מעניין יותר, שכדאי לבדוק.', 'A change in only one habitat is more interesting and worth checking.', 'التغيّر في موئل واحد فقط أكثر إثارة للاهتمام ويستحق الفحص.')] },
    { p: 'habitats', q: L('אילו מינים אופייניים לבית גידול?', 'Which species are typical of a habitat?', 'أي الأنواع مميزة لموئل؟'), s: [
      L('בוחרים בית גידול ומחפשים משבצות כהות שאינן כהות בבתי הגידול האחרים.', 'Choose a habitat and look for squares that are dark there and pale elsewhere.', 'نختار موئلًا ونبحث عن مربعات داكنة فيه وفاتحة في غيره.')] },
    { p: 'composition', q: L('מה משפיע יותר, המקום או הטיפול?', 'What matters more, the place or the treatment?', 'ما الأكثر تأثيرًا، المكان أم المعالجة؟'), s: [
      L('כל נקודה היא חלקה בשנה אחת. מסתכלים אם הנקודות מתקבצות לפי צבע (בית גידול) או לפי צורה (טיפול).', 'Each dot is a plot in one year. See whether dots group by colour (habitat) or by treatment.', 'كل نقطة قطعة في سنة واحدة. ننظر إن تجمعت النقاط حسب اللون (الموئل) أو حسب المعالجة.')] },
    QUALITY_Q] },
  oaks: { first: [MENU, CLICK, READ], ask: [
    { p: 'map', q: L('איפה האלונים במצב פחות טוב?', 'Where are the oaks doing less well?', 'أين حال أشجار البلوط أقل جودة؟'), s: [
      L('בוחרים שנה ומסתכלים על צבע הנקודות: הוא מראה כמה העלווה צפופה.', 'Choose a year and look at the dot colours: they show how dense the foliage is.', 'نختار سنة وننظر إلى لون النقاط: يبيّن كثافة الأوراق.'),
      L('מזיזים בין השנים ומחפשים אזור שמשתנה יחד.', 'Move between years and look for an area that changes together.', 'ننتقل بين السنين ونبحث عن منطقة تتغير معًا.'),
      L('לוחצים על עץ ומגיעים להיסטוריה שלו.', 'Click a tree to reach its history.', 'نضغط على شجرة ونصل إلى تاريخها.')] },
    { p: 'tree', q: L('מה עבר על עץ מסוים?', 'What happened to one tree?', 'ماذا مرّ على شجرة معيّنة؟'), s: [
      L('בוחרים עץ מהרשימה, או עוברים ביניהם ב"הקודם" וב"הבא".', 'Choose a tree from the list, or step with "Previous" and "Next".', 'نختار شجرة من القائمة أو ننتقل بـ"السابق" و"التالي".'),
      L('משווים את התמונות משנים שונות לצד המדדים.', 'Compare photos from different years beside the measures.', 'نقارن صور سنوات مختلفة بجانب المقاييس.')] },
    { p: 'climate', q: L('האם הגשם או החום קשורים למצב העצים?', 'Are rain or heat linked to the trees condition?', 'هل المطر أو الحرارة مرتبطان بحال الأشجار؟'), s: [
      L('לוחצים על משבצת צבועה בטבלה. צבע חזק: קשר חזק יותר.', 'Click a coloured square in the table. Strong colour: stronger link.', 'نضغط على مربع ملوّن في الجدول. لون قوي: علاقة أقوى.'),
      L('בודקים בתרשים שנפתח אם הקשר נשען על שנה חריגה אחת.', 'In the chart that opens, check whether the link rests on one unusual year.', 'نفحص في الرسم الذي يُفتح إن كانت العلاقة تستند إلى سنة استثنائية واحدة.')] },
    QUALITY_Q] },
  olives: { first: [MENU, CLICK, READ], ask: [
    { p: 'mothers', q: L('מאיפה הגיע עץ באוסף?', 'Where did a tree in the collection come from?', 'من أين جاءت شجرة في المجموعة؟'), s: [
      L('לוחצים על עץ במפת הפארק. במפת הארץ מסומן עץ האם שלו.', 'Click a tree on the park map. Its mother tree is marked on the country map.', 'نضغط على شجرة في خريطة المتنزه. تُعلَّم شجرتها الأم في خريطة البلاد.'),
      L('או להיפך: לוחצים על מקום בארץ ורואים את הצאצאים שלו בפארק.', 'Or the other way: click a place in the country to see its descendants in the park.', 'أو العكس: نضغط على مكان في البلاد ونرى أبناءه في المتنزه.')] },
    { p: 'park', q: L('איפה בפארק גדלים עצים ממקור מסוים?', 'Where in the park do trees of one origin grow?', 'أين تنمو في المتنزه أشجار من مصدر معيّن؟'), s: [
      L('מסננים לפי מקור או חלקה. הצבע במפה הוא המקור.', 'Filter by origin or orchard. The colour on the map is the origin.', 'نصفّي حسب المصدر أو القطعة. اللون في الخريطة هو المصدر.')] }] },
  butterflies: { first: [MENU, FILTER, CLICK, READ], ask: [
    { p: 'compare', q: L('האם יש השנה יותר פרפרים?', 'Are there more butterflies this year?', 'هل هناك فراشات أكثر هذه السنة؟'), s: [
      L('בוחרים שתי שנים להשוואה.', 'Choose two years to compare.', 'نختار سنتين للمقارنة.'),
      L('משווים קודם את הממוצע לדיווח, כי מספר המדווחים משתנה משנה לשנה.', 'Compare the average per report first, since the number of reporters changes every year.', 'نقارن أولًا المعدل لكل بلاغ، لأن عدد المبلّغين يتغير كل سنة.'),
      L('לוחצים על מין ברשימה ורואים אם הוא זה שגרם לשינוי.', 'Click a species in the list to see whether it drove the change.', 'نضغط على نوع في القائمة ونرى إن كان هو سبب التغيّر.')] },
    { p: 'species', q: L('אילו מינים נפוצים ואילו נדירים?', 'Which species are common and which are rare?', 'أي الأنواع شائعة وأيها نادرة؟'), s: [
      L('במפת המינים שטח גדול יותר הוא מין נפוץ יותר. לחיצה בוחרת מין.', 'In the species map, a larger area is a more common species. Click to choose one.', 'في خريطة الأنواع المساحة الأكبر نوع أكثر شيوعًا. الضغط يختار نوعًا.'),
      L('עוברים ל"איפה?" ורואים היכן דווח המין שנבחר.', 'Go to "Where?" to see where the chosen species was reported.', 'ننتقل إلى "أين؟" ونرى أين أُبلغ عن النوع المختار.')] },
    { p: 'map', q: L('איפה ספרו, ומה דווח שם?', 'Where were counts made, and what was reported?', 'أين أُجري العد وماذا أُبلغ عنه؟'), s: [
      L('עוברים בין נקודות למפת חום. נקודה פותחת את פרטי הדיווח.', 'Switch between points and a heat map. A point opens the report details.', 'ننتقل بين النقاط وخريطة الحرارة. النقطة تفتح تفاصيل البلاغ.')] },
    { p: 'reports', q: L('איך מוצאים דיווח מסוים?', 'How do I find a particular report?', 'كيف نجد بلاغًا معيّنًا؟'), s: [
      L('מסננים לפי שנה ומין, ואז ממיינים לפי החדשים או הגדולים.', 'Filter by year and species, then sort by newest or largest.', 'نصفّي حسب السنة والنوع ثم نرتّب حسب الأحدث أو الأكبر.')] },
    QUALITY_Q] },
  challenges: { first: [
    L('בוחרים תחום, למשל מים או מגוון ביולוגי, ואז נושא.', 'Choose a field, such as water or biodiversity, then a topic.', 'نختار مجالًا، مثل المياه أو التنوع الحيوي، ثم موضوعًا.'),
    L('קוראים מה האתגר, רואים אותו על המפה, ועוברים לנתונים שמאחוריו.', 'Read what the challenge is, see it on the map, and move on to the data behind it.', 'نقرأ ما هو التحدي، نراه على الخريطة، وننتقل إلى البيانات وراءه.'),
    L('בתחתית כל נושא יש קישורים לניתוחי הנתונים ולקריאה נוספת.', 'At the bottom of each topic are links to data analysis and further reading.', 'أسفل كل موضوع روابط لتحليل البيانات ولقراءة إضافية.')], ask: [] },
  garden: { first: [], ask: [
    { q: L('איך מזהים צמח שראיתי בגן?', 'How do I identify a plant I saw?', 'كيف أتعرّف على نبتة رأيتها؟'), s: [
      L('לוחצים על המקום שלו במפה. מקרבים עד שרואים נקודות נפרדות.', 'Click its place on the map. Zoom in until you see separate points.', 'نضغط على مكانها في الخريطة. نقرّب حتى نرى نقاطًا منفصلة.'),
      L('משווים לתמונות שבכרטיס.', 'Compare with the photos in the card.', 'نقارن بالصور في البطاقة.')] },
    { q: L('איך מגיעים לצמח?', 'How do I get to a plant?', 'كيف أصل إلى نبتة؟'), s: [
      L('מחפשים את שמו ופותחים את הכרטיס.', 'Search its name and open the card.', 'نبحث عن اسمها ونفتح البطاقة.'),
      L('לוחצים "ניווט לקרוב ביותר".', 'Click "directions to nearest".', 'نضغط "الملاحة إلى الأقرب".')] }] },
  story: { first: [], ask: [] },
  activities: { first: [], ask: [
    { q: L('איך מכינים מסלול לקבוצה שלי?', 'How do I prepare a route for my group?', 'كيف أعدّ مسارًا لمجموعتي؟'), s: [
      L('לוחצים על בניית מסלול חדש ומוסיפים תחנות על המפה.', 'Start a new route and add stops on the map.', 'نبدأ مسارًا جديدًا ونضيف محطات على الخريطة.'),
      L('כותבים לכל תחנה שאלה או משימה.', 'Write a question or task for each stop.', 'نكتب لكل محطة سؤالًا أو مهمة.'),
      L('משתפים בקישור או בקוד QR, או מדפיסים.', 'Share by link or QR code, or print.', 'نشارك برابط أو برمز QR أو نطبع.')] }] },
  irrigation: { first: [
    L('בוחרים ראש מערכת מהרשימה או מהמפה. השטחים שהוא משקה נצבעים, כל מגוף בצבע משלו.', 'Choose a system head from the list or the map. The areas it irrigates are coloured, one colour per valve.', 'نختار رأس نظام من القائمة أو الخريطة. تُلوَّن المساحات التي يرويها، لكل محبس لون.'),
    L('לוחצים על מגוף ורואים רק את השטחים שלו.', 'Click a valve to see only its areas.', 'نضغط على محبس ونرى مساحاته فقط.'),
    L('ובכיוון ההפוך: לוחצים על שטח במפה ורואים איזה ראש מערכת ואיזה מגוף משקים אותו.', 'And the other way: click an area on the map to see which head and valve irrigate it.', 'وبالاتجاه المعاكس: نضغط على مساحة في الخريطة ونرى أي رأس نظام وأي محبس يرويانها.')], ask: [
    { q: L('יש יובש בערוגה. מה בודקים?', 'A bed is dry. What should I check?', 'هناك جفاف في حوض. ماذا نفحص؟'), s: [
      L('לוחצים על הערוגה במפה, או על "איפה אני?" בשטח.', 'Click the bed on the map, or "Where am I?" in the garden.', 'نضغط على الحوض في الخريطة أو على "أين أنا؟" في الميدان.'),
      L('לוחצים על המגוף שבכרטיס ורואים אילו שטחים נוספים תלויים בו.', 'Click the valve in the card to see which other areas depend on it.', 'نضغط على المحبس في البطاقة ونرى أي مساحات أخرى تعتمد عليه.'),
      L('אם גם הם יבשים, כנראה שהבעיה במגוף או בראש המערכת. אם לא, כדאי לבדוק את הערוגה עצמה.', 'If they are dry too, the problem is probably the valve or the head. If not, check the bed itself.', 'إذا كانت جافة أيضًا فالمشكلة على الأرجح في المحبس أو الرأس. وإلا فنفحص الحوض نفسه.')] },
    { q: L('עומדים לסגור ראש מערכת. מה יישאר בלי מים?', 'A head is about to be shut. What will be left dry?', 'سيُغلق رأس نظام. ماذا سيبقى بلا ماء؟'), s: [
      L('בוחרים את הראש ורואים את כל השטחים, הסוגים והמגופים שלו.', 'Choose the head to see all its areas, types and valves.', 'نختار الرأس ونرى كل مساحاته وأنواعها ومحابسه.'),
      L('שטח שמושקה משני ראשים מקבל מים גם מהראש השני. שימו לב: בדרך כלל מגוף אחד מיועד לעצים והשני לשיחים, ולכן זה לא תמיד גיבוי.', 'An area watered from two heads also gets water from the second one. Note that usually one valve is for the trees and the other for the shrubs, so it is not always a backup.', 'المساحة التي تُروى من رأسين تحصل على ماء من الرأس الثاني أيضًا. انتبهوا: عادة يكون أحد المحبسين للأشجار والآخر للشجيرات، لذلك ليس احتياطيًا دائمًا.')] },
    { q: L('איפה יש שטחים שמושקים משני מגופים?', 'Which areas are watered by two valves?', 'أين توجد مساحات تُروى من محبسين؟'), s: [
      L('במפה הם מסומנים בפסים: צבע אחד לכל ראש או מגוף.', 'On the map they are striped: one colour for each head or valve.', 'في الخريطة تظهر بخطوط: لون لكل رأس أو محبس.'),
      L('לוחצים על "מספר מגופים" מעל המקרא, ורואים בכתום שני מגופים מאותו ראש ובסגול מגופים משני ראשים.', 'Click "Number of valves" above the legend: orange shows two valves of the same head, purple shows valves from two heads.', 'نضغط على "عدد المحابس" فوق المفتاح: البرتقالي محبسان من الرأس نفسه والبنفسجي محابس من رأسين.'),
      L('בלשונית "שטחים" לוחצים על "מושקים משני מגופים" ומקבלים רשימה של הזוגות. לחיצה על זוג מסמנת את השטחים שלו.', 'In the "Areas" tab click "Watered by two valves" for a list of the pairs. Click a pair to mark its areas.', 'في تبويب "مساحات" نضغط على "تُروى من محبسين" فنحصل على قائمة الأزواج. الضغط على زوج يحدد مساحاته.')] },
    { q: L('איפה יש שיחים, מדשאות או חורשה?', 'Where are the shrubs, lawns or woodland?', 'أين الشجيرات أو المروج أو الأحراج؟'), s: [
      L('לוחצים על "סוג שטח" מעל המקרא שבמפה. כל סוג מקבל צבע, ולידו השטח הכולל שלו.', 'Click "Area type" above the map legend. Each type gets a colour, with its total area beside it.', 'نضغط على "نوع المساحة" فوق مفتاح الخريطة. لكل نوع لون وإلى جانبه مساحته الكلية.'),
      L('לחיצה על סוג במקרא מציגה רק אותו, ומי משקה אותו.', 'Click a type in the legend to show only that type, and what irrigates it.', 'الضغط على نوع في المفتاح يعرضه وحده مع من يرويه.')] },
    { q: L('מי משקה את המדשאות, או מקום מסוים?', 'What irrigates the lawns, or a certain place?', 'من يروي المروج أو مكانًا معينًا؟'), s: [
      L('עוברים ללשונית "שטחים" ובוחרים סוג, למשל "מדשאות", או כותבים שם של מקום או צמח.', 'Go to the "Areas" tab and choose a type, such as "Lawns", or type the name of a place or plant.', 'ننتقل إلى تبويب "مساحات" ونختار نوعًا مثل "مروج" أو نكتب اسم مكان أو نبات.'),
      L('רואים אילו ראשים משקים אותם, מהגדול לקטן. פותחים ראש כדי לראות את המגופים.', 'See which heads irrigate them, largest first. Open a head to see its valves.', 'نرى أي رؤوس ترويها من الأكبر إلى الأصغر. نفتح رأسًا لنرى محابسه.'),
      L('לוחצים על "תרשים" מעל המפה כדי לראות את הקשרים במבט אחד.', 'Click "Chart" above the map to see the connections at a glance.', 'نضغط على "رسم" فوق الخريطة لنرى العلاقات بنظرة واحدة.')] },
    { q: L('הנתונים לא נכונים. איך מעדכנים?', 'The data is wrong. How do I update it?', 'البيانات غير صحيحة. كيف نحدّثها؟'), s: [
      L('מתחברים עם משתמש של רמת הנדיב שיש לו הרשאת עריכה. מופיעה הלשונית "עדכון".', 'Sign in with a Ramat Hanadiv user who has editing permission. The "Update" tab appears.', 'نسجل الدخول بمستخدم رمات هنديف لديه صلاحية تحرير. يظهر تبويب "تحديث".'),
      L('מתחילים מאחת הרשימות של מה שחסר. הכלי מציע ראש ומגוף לפי השטחים הסמוכים, ועובר לשטח הבא אחרי כל שמירה.', 'Start with one of the lists of missing data. The tool suggests a head and valve from nearby areas, and moves on after each save.', 'نبدأ بإحدى قوائم ما ينقص. تقترح الأداة رأسًا ومحبسًا حسب المساحات المجاورة وتنتقل إلى التالية بعد كل حفظ.'),
      L('או לוחצים במפה על שטח אחד או יותר, ומשנים סוג, ראש או מגוף. שם של מגוף משנים מהעמוד של הראש שלו.', 'Or click one or more areas on the map and change the type, head or valve. Rename a valve from its head\'s page.', 'أو نضغط في الخريطة على مساحة أو أكثر ونغيّر النوع أو الرأس أو المحبس. اسم المحبس نغيّره من صفحة رأسه.'),
      L('חסר שטח, ראש או צינור במפה? ב"ארגז הכלים" מציירים שטח חדש, מפצלים שטח בקו, מאחדים שטחים צמודים, או מוסיפים ראש, מתקן וקו מים. לפני השמירה רואים תצוגה מקדימה.', 'Is an area, head or pipe missing? Use the "Toolbox" to draw a new area, split an area with a line, merge adjoining areas, or add a head, a facility or a water line. You see a preview before saving.', 'هل تنقص مساحة أو رأس أو أنبوب؟ في "صندوق الأدوات" نرسم مساحة جديدة أو نقسم مساحة بخط أو ندمج مساحات متلاصقة أو نضيف رأسًا أو مرفقًا أو خط مياه. نرى معاينة قبل الحفظ.'),
      L('בודקים ברשימה מה ישתנה ושומרים. אפשר להחזיר למצב הקודם מהרשימה בתחתית.', 'Check the list of changes and save. You can undo from the list at the bottom.', 'نفحص قائمة التغييرات ونحفظ. يمكن الإعادة من القائمة في الأسفل.')] },
    { q: L('התפוצץ קו. מה סוגרים ומה נפגע?', 'A pipe burst. What do I close and what is affected?', 'انفجر خط. ماذا نغلق وماذا يتضرر؟'), s: [
      L('עוברים ללשונית "תקלה" ולוחצים על הקו הכחול במקום הפיצוץ.', 'Go to the "Fault" tab and click the blue line where it burst.', 'ننتقل إلى تبويب "عطل" ونضغط على الخط الأزرق في مكان الانفجار.'),
      L('בשלב 1 מופיעים המגופים הראשיים שמבודדים את המקום. "במפה" מראה איפה כל אחד.', 'Step 1 lists the main valves that isolate the spot. "On the map" shows where each one is.', 'في الخطوة 1 تظهر المحابس الرئيسية التي تعزل المكان. "على الخريطة" يبيّن موقع كل منها.'),
      L('בשלב 2 רואים אילו ראשים ושטחים נשארים בלי מים, לפי דחיפות.', 'Step 2 shows which heads and areas are left without water, by urgency.', 'في الخطوة 2 نرى أي رؤوس ومساحات تبقى بلا ماء حسب الأولوية.'),
      L('בשלב 3 רואים איזה ראש אחר כבר מחובר לאותם שטחים, ומה מקור המים הקרוב לחיבור זמני.', 'Step 3 shows which other head already serves those areas, and the nearest water source for a temporary hose.', 'في الخطوة 3 نرى أي رأس آخر متصل بالمساحات نفسها وأقرب مصدر ماء لتوصيل مؤقت.'),
      L('מדפיסים או שולחים קישור למי שיוצא לשטח.', 'Print, or send a link to whoever goes out.', 'نطبع أو نرسل رابطًا لمن يخرج إلى الميدان.')] },
    { q: L('איך מעדכנים את הנתונים?', 'How is the data updated?', 'كيف تُحدَّث البيانات؟'), s: [
      L('בלשונית "מה חסר" יש רשימה של שטחים בלי ראש מערכת או מגוף, ואפשר להוריד אותה ל-Excel.', 'The "What is missing" tab lists areas without a head or valve, and downloads to Excel.', 'في تبويب "ما الناقص" قائمة بالمساحات دون رأس أو محبس، ويمكن تنزيلها إلى Excel.'),
      L('משלימים את השדות בשכבת אזורי הגנים ב-ArcGIS. הכלי קורא ממנה ישירות, ולכן השינוי מופיע כאן ברענון הדף.', 'Fill in the fields in the garden areas layer in ArcGIS. This tool reads it directly, so changes appear here on refresh.', 'نكمل الحقول في طبقة مناطق الحدائق في ArcGIS. الأداة تقرأ منها مباشرة، فيظهر التغيير هنا عند تحديث الصفحة.')] }] },
};

export function guideKey() {
  const page = location.pathname.split('/').pop().replace('.html', '');
  if (page !== 'monitor') return page === 'dashboard' ? 'butterflies' : page;
  return new URLSearchParams(location.search).get('m') || 'roadkill';
}
// בדף החקר של אפליקציה שיש לה גם דף שאלות, מצטרפות השאלות הכלליות של חקר הנתונים
function questions() {
  const g = GUIDES[guideKey()];
  if (!g) return [];
  const extra = ['birds', 'herb', 'butterflies'].includes(guideKey()) ? monitorQ(L('מה נרשם במקום מסוים?', 'What was recorded at one place?', 'ماذا سُجّل في مكان معيّن؟')).filter((x) => !g.ask.some((y) => y.p === x.p)) : [];
  return [...g.ask, ...extra];
}
const steps = (list) => `<ol>${list.map((x) => `<li>${s(x)}</li>`).join('')}</ol>`;

// התוכן של "איך משתמשים"
export function guideBody() {
  const g = GUIDES[guideKey()], ask = questions();
  if (!g) return '';
  return `${g.first.length ? `<h3>${t('צעד אחר צעד')}</h3>${steps(g.first)}` : ''}${ask.length ? `<h3>${t('מה רוצים לגלות?')}</h3><p class="gq-lead">${t('בוחרים שאלה ורואים את הדרך לתשובה.')}</p>${ask.map((x) => `<details class="acc gq"><summary>${s(x.q)}</summary>${steps(x.s)}${x.p ? `<button type="button" class="db-btn" data-go-page="${x.p}">${t('לעמוד הזה')}</button>` : ''}</details>`).join('')}` : ''}`;
}
// השאלות של עמוד אחד, לשורה שמתחת לכותרת שלו
export function pageGuide(id) {
  const ask = questions().filter((x) => x.p === id);
  return ask.map((x) => `<h3>${s(x.q)}</h3>${steps(x.s)}`).join('');
}
// מעבר לעמוד מתוך החלונית: לוחצים במקום המשתמש על השורה בתפריט הצד
export function goPage(id) {
  const nav = document.querySelector('.dsh-nav');
  const b = nav?.querySelector(`[data-page="${id}"]`) || [...(nav?.querySelectorAll('a') || [])].find((a) => a.href.endsWith(`=${id}`));
  b?.click();
  return Boolean(b);
}
