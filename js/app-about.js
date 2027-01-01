// "על המחקר והנתונים": הסבר בראש כל אפליקציה, בשלוש השפות. נבנה לפי עמודי המחקר באתר רמת הנדיב
// about: רקע (תמיד גלוי). method: איך אוספים. see: מה רואים כאן. tips: איך להפיק מהדף את המרב
import { lang } from './i18n.js';
import { esc } from './own-common.js';

const RH = 'https://www.ramat-hanadiv.org.il/';
const R = (slug) => `${RH}mehkarim/${encodeURIComponent(slug)}/`;
const L = (he, en, ar) => ({ he, en, ar });
const HEAD = { title: L('על המחקר והנתונים', 'About the study and the data', 'عن البحث والبيانات'), method: L('איך אוספים את הנתונים', 'How the data is collected', 'كيف تُجمع البيانات'), see: L('מה רואים כאן', 'What you can see here', 'ماذا ترون هنا'), tips: L('איך להפיק מהדף את המרב', 'How to get the most out of this page', 'كيف تستفيدون من الصفحة إلى أقصى حد'), link: L('לקריאה נוספת באתר רמת הנדיב', 'Read more on the Ramat Hanadiv website', 'للمزيد في موقع رمات هنديف') };
const FILTER_TIP = L('לחצו על עמודה, משבצת או מקום במפה כדי לסנן את כל הדף. לחיצה נוספת מבטלת.', 'Click a bar, a cell or a place on the map to filter the whole page. Click again to undo.', 'اضغطوا على عمود أو خانة أو مكان في الخريطة لتصفية الصفحة كلها. ضغطة ثانية تلغي.');
const SHARE_TIP = L('אחרי שסיננתם, "העתקת קישור לתצוגה" שומרת בדיוק את מה שאתם רואים, כדי לשלוח לאחרים.', 'After filtering, "copy link to view" saves exactly what you see so you can send it on.', 'بعد التصفية، "نسخ رابط العرض" يحفظ ما ترونه بالضبط لإرساله.');
const DATA_TIP = L('בעמוד "כל הנתונים" אפשר לחפש, למיין ולהוריד את הרשומות לאקסל.', 'The "all data" page lets you search, sort and download the records to Excel.', 'في صفحة "كل البيانات" يمكن البحث والفرز وتنزيل السجلات إلى Excel.');

const ABOUT = {
  bees: {
    link: R('ניטור-דבורים-ברמת-הנדיב'),
    about: L('אוכלוסיות החרקים המעופפים, ובהן הדבורים, מצטמצמות בעולם. מאז 2019 עוקבים ברמת הנדיב אחר שפע ועושר הדבורים, אחר היחסים בין דבורת הדבש לדבורי הבר בבתי גידול שונים, ומזהים צמחי בר שמושכים דבורים. המטרה היא להתאים את ניהול השטחים הפתוחים כך שיתמוך בדבורים.', 'Flying insects, bees among them, are declining worldwide. Since 2019 Ramat Hanadiv has followed the abundance and richness of bees and the relations between honey bees and wild bees in different habitats, and has identified wild plants that attract bees. The aim is to manage the open landscape in a bee-friendly way.', 'تتراجع أعداد الحشرات الطائرة، ومنها النحل، في العالم. منذ 2019 يتابعون في رمات هنديف وفرة النحل وتنوعه والعلاقة بين نحل العسل والنحل البري في موائل مختلفة، ويحددون النباتات البرية التي تجذب النحل. الهدف هو إدارة المناطق المفتوحة بما يدعم النحل.'),
    method: L('בכל בית גידול מסומנים שלושה חתכים של 20 מטר, ובכל חתך סופרים עשר דקות, בין אמצע פברואר לאמצע יוני, פעמיים בחודש. דבורים מצולמות כשאפשר, ופרטים מייצגים מוגדרים בידי מומחים ממוזיאון הטבע ע"ש שטיינהרדט.', 'Each habitat has three 20 m transects. Each is counted for ten minutes, twice a month from mid February to mid June. Bees are photographed when possible, and specimens are identified by experts of the Steinhardt Museum of Natural History.', 'في كل موئل ثلاثة مقاطع بطول 20 مترًا، ويُعدّ النحل في كل مقطع عشر دقائق، مرتين في الشهر من منتصف شباط إلى منتصف حزيران. يُصوّر النحل عند الإمكان ويعرّف خبراء متحف الطبيعة على اسم شتاينهارت عيّنات ممثلة.'),
    see: L('סוגי הדבורים בשלוש רמות (לפי גודל, משפחה וסוג), הצמחים שעליהם נחתו, וההבדלים בין חלקות וחתכים. לפי הממצאים הראשוניים, בשדות המוברים יש פעילות רבה של דבורי בר מאמצע מרץ, כשדבורת הדבש כמעט לא פעילה שם.', 'Bee groups at three levels (size, family, genus), the plants they landed on, and differences between plots and transects. Early findings show much wild bee activity in the fallow fields from mid March, when honey bees are barely active there.', 'مجموعات النحل بثلاثة مستويات (الحجم والعائلة والجنس)، والنباتات التي هبط عليها، والفروق بين القطع والمقاطع. تشير النتائج الأولية إلى نشاط كبير للنحل البري في الحقول البور منذ منتصف آذار، حين يكاد نحل العسل لا ينشط فيها.'),
  },
  gazelles: {
    link: R('ניטור-ארוך-טווח-של-צבאים-וחוגלות'),
    about: L('צבי ישראלי וחוגלה רגישים לשינויים בצומח ובנוף, ולכן הם מינים מסמנים במחקר ארוך הטווח של רמת הנדיב, מאז נובמבר 2003. לפי עמוד המחקר, אוכלוסיית הצבאים ירדה בשנים 2004 עד 2012, התאוששה, ומאז 2018 שוב יורדת, כנראה בקשר לעלייה בצפיפות התנים. הנתונים בדף הזה מסתיימים ב-2012.', 'The mountain gazelle and the chukar respond to changes in vegetation and landscape, so they are indicator species in the long-term study, since November 2003. The study page reports a gazelle decline in 2004 to 2012, a recovery, and a new decline since 2018, apparently linked to more jackals. The data on this page ends in 2012.', 'الغزال الجبلي والحجل حساسان لتغيرات الغطاء النباتي والمشهد، ولذلك هما نوعان دالّان في البحث طويل الأمد منذ تشرين الثاني 2003. بحسب صفحة البحث تراجعت الغزلان بين 2004 و2012 ثم تعافت، ومنذ 2018 تتراجع مجددًا، على ما يبدو بسبب ازدياد بنات آوى. بيانات هذه الصفحة تنتهي في 2012.'),
    method: L('סקר לאורך מסלול של כ-12.5 ק"מ שמכסה את רוב הפארק, פעמיים בבוקר ופעמיים בערב בכל חודש. לכל תצפית נרשמים מקום, שעה, זוויג, גיל ומספר הפרטים.', 'A route of about 12.5 km covering most of the park is surveyed twice in the morning and twice in the evening every month. Each sighting records place, time, sex, age and group size.', 'مسح على مسار طوله نحو 12.5 كم يغطي معظم المتنزه، مرتين صباحًا ومرتين مساءً كل شهر. تُسجّل لكل مشاهدة المكان والساعة والجنس والعمر وعدد الأفراد.'),
    see: L('כמה נצפו בכל שנה ועונה, היכן בפארק, ומה עוד נרשם לאורך המסלול: חיות בר אחרות, אנשים וחיות בית.', 'Numbers by year and season, where in the park, and what else was recorded along the route: other wildlife, people and pets.', 'الأعداد حسب السنة والموسم، وأين في المتنزه، وما سُجّل أيضًا على المسار: حيوانات برية أخرى وبشر وحيوانات أليفة.'),
  },
  roadkill: {
    link: R('roadkill-counts'),
    about: L('תאונות בין כלי רכב לבעלי חיים פוגעות בפרטים ובאוכלוסיות. הסקר לאורך כביש 652, בין בנימינה לזיכרון יעקב, רושם כל דריסה וגם את הימים שבהם לא הייתה דריסה, ולכן אפשר להשוות בין תקופות. לפי הדוח האחרון, בשנים 2021 עד 2025 תועדו כ-400 דריסות של בעלי חוליות, והתן היה הנדרס ביותר.', 'Collisions between vehicles and animals harm individuals and populations. The survey along Road 652, between Binyamina and Zichron Yaakov, records every roadkill and also the days with none, so periods can be compared. The latest report counts about 400 vertebrate roadkills in 2021 to 2025, with the jackal hit most often.', 'حوادث الدهس تضر بالأفراد وبالأعداد. يسجل المسح على شارع 652 بين بنيامينا وزخرون يعقوب كل حالة دهس وأيضًا الأيام الخالية منها، فيمكن المقارنة بين الفترات. بحسب التقرير الأخير وُثّقت في 2021 إلى 2025 نحو 400 حالة دهس لفقاريات، وكان ابن آوى الأكثر تعرضًا.'),
    method: L('סיור קבוע לאורך כ-4 ק"מ של הכביש. לכל ממצא נרשמים המין, המקום והתאריך. מדצמבר 2024 נבחנת במקטע אחד מערכת התרעה להפחתת דריסות.', 'A regular patrol along about 4 km of the road, recording species, place and date. Since December 2024 a warning system to reduce collisions is being tested on one section.', 'جولة ثابتة على نحو 4 كم من الشارع، يُسجّل فيها النوع والمكان والتاريخ. منذ كانون الأول 2024 يُختبر في أحد المقاطع نظام إنذار لتقليل الدهس.'),
    see: L('אילו מינים נדרסים, באיזו עונה, ובאילו קטעים של הכביש יש מוקדים.', 'Which species are hit, in which season, and where the hotspots on the road are.', 'أي الأنواع تُدهس، وفي أي موسم، وأين البؤر على الشارع.'),
  },
  phenology: {
    link: R('ניטור-פנולוגי-ברמת-הנדיב-תיאור-מצב-ה'),
    about: L('האם שינויי האקלים משנים את מועדי הפריחה? מחורף 2014-2015 רושמים ברמת הנדיב אילו צמחים פורחים ומתי. המידע עוזר לזהות שינויים במערכת האקולוגית, לתכנן ממשק כמו רעייה, ולדעת מה פורח בשבילים. בשנים שבהן הגשם מאחר, רוב המינים פורחים מאוחר יותר ולזמן קצר יותר.', 'Is climate change shifting flowering times? Since winter 2014-2015 Ramat Hanadiv records which plants bloom and when. This helps to detect change in the ecosystem, plan management such as grazing, and know what is in bloom on the trails. When rains are late, most species bloom later and for a shorter time.', 'هل يغيّر تغير المناخ مواعيد الإزهار؟ منذ شتاء 2014-2015 يسجلون في رمات هنديف أي النباتات تزهر ومتى. يساعد ذلك على رصد التغيرات في النظام البيئي وتخطيط الإدارة كالرعي ومعرفة ما يزهر على المسارات. حين تتأخر الأمطار تزهر معظم الأنواع متأخرة ولمدة أقصر.'),
    method: L('לאורך מסלול קבוע מסומנות 15 תחנות, במרחק של כ-150 מטר זו מזו. כל שבועיים, מאוקטובר עד מאי, נרשמים המינים הפורחים הבולטים בכל תחנה ושפע הפריחה שלהם.', 'Fifteen stations about 150 m apart are marked along a fixed route. Every two weeks from October to May the prominent flowering species at each station and their abundance are recorded.', 'على مسار ثابت 15 محطة تبعد الواحدة عن الأخرى نحو 150 مترًا. كل أسبوعين من تشرين الأول إلى أيار تُسجّل الأنواع المزهرة البارزة في كل محطة ووفرة إزهارها.'),
    see: L('לוח פריחה לכל מין, השוואה בין עונות, ומפה של התחנות והחתך.', 'A flowering calendar per species, comparison between seasons, and a map of the stations and transect.', 'تقويم إزهار لكل نوع، ومقارنة بين المواسم، وخريطة للمحطات والمقطع.'),
  },
  birds: {
    link: R('lter-nesting-birds'),
    about: L('אילו עופות מקננים ברמת הנדיב ואיך זה משתנה? סקר קינון ראשון נעשה ב-1988, ומשנת 2004 זהו ניטור ארוך טווח בפרוטוקול קבוע. ניתוח שנעשה ב-2024 מצא ש-38 מינים קיננו או ניסו לקנן, השפע של רוב המינים הנפוצים יציב, העורבני בעלייה והתור המצוי בירידה, והרכב המינים השתנה.', 'Which birds nest at Ramat Hanadiv, and how is that changing? A first nesting survey took place in 1988, and since 2004 it is long-term monitoring with a fixed protocol. A 2024 analysis found that 38 species nested or tried to, most common species are stable, the jay is rising and the turtle dove declining, and the species mix has changed.', 'أي الطيور تعشش في رمات هنديف وكيف يتغير ذلك؟ أُجري مسح تعشيش أول في 1988، ومنذ 2004 هو رصد طويل الأمد ببروتوكول ثابت. وجد تحليل في 2024 أن 38 نوعًا عششت أو حاولت، وأن معظم الأنواع الشائعة مستقرة، وأن أبا زريق في ازدياد والقمري في تراجع، وأن تركيبة الأنواع تغيرت.'),
    method: L('שלושה חתכים קבועים שמייצגים את בתי הגידול של הפארק, בעונת הקינון ממרץ עד יוני.', 'Three fixed transects representing the park habitats, during the nesting season from March to June.', 'ثلاثة مقاطع ثابتة تمثل موائل المتنزه، في موسم التعشيش من آذار إلى حزيران.'),
    see: L('מגמות לכל מין, שינוי בהרכב החברה, תצפיות בצעירים, ומפה של התצפיות.', 'Trends per species, changes in the community, sightings of young birds, and a map of sightings.', 'اتجاهات كل نوع، وتغير تركيبة المجتمع، ومشاهدات الصغار، وخريطة المشاهدات.'),
    tips: [L('התחילו ב"מה המצב?", ובחרו שאלה שמעניינת אתכם.', 'Start with "status" and pick a question that interests you.', 'ابدأوا بـ"ما الوضع؟" واختاروا سؤالًا يهمكم.'), L('ב"כל המינים" לחצו על מין כדי לראות אותו על המפה, שנה אחר שנה.', 'In "all species" click a species to see it on the map, year by year.', 'في "كل الأنواع" اضغطوا على نوع لرؤيته على الخريطة سنة بعد سنة.'), FILTER_TIP],
  },
  herb: {
    link: R('ניטור-ארוך-טווח-של-צומח-עשבוני'),
    about: L('ברמת הנדיב כ-670 מיני צמחים, בהם מינים נדירים. כחלק ממחקר ארוך טווח שהחל ב-2003 עוקבים אחר עושר הצמחים העשבוניים והרכבם, ומשווים בין חורשות נטועות, חורש טבעי ושיחייה פתוחה, ובין רעיית בקר, רעיית עיזים ושטח בלי רעייה. כך אפשר לנהל את הפארק ולשמור על המגוון.', 'Ramat Hanadiv has about 670 plant species, some of them rare. As part of long-term research begun in 2003, herbaceous richness and composition are followed and compared between planted groves, natural maquis and open shrubland, and between cattle grazing, goat grazing and no grazing, to guide park management.', 'في رمات هنديف نحو 670 نوعًا من النباتات، بعضها نادر. ضمن بحث طويل الأمد بدأ في 2003 يتابعون غنى النباتات العشبية وتركيبها، ويقارنون بين الأحراج المزروعة والحرج الطبيعي والأحراش المفتوحة، وبين رعي البقر ورعي الماعز وغياب الرعي، لتوجيه إدارة المتنزه.'),
    method: L('אחת לשנתיים, בשיא עונת הצמיחה, בוטנאים בסיוע סטודנטים ומתנדבים מזהים את המינים בריבועי דגימה לאורך חתכים בחלקות קבועות.', 'Every two years, at the peak of the growing season, botanists with students and volunteers identify the species in sampling squares along transects in fixed plots.', 'كل سنتين، في ذروة موسم النمو، يحدد علماء نبات بمساعدة طلاب ومتطوعين الأنواع في مربعات عيّنة على مقاطع في قطع ثابتة.'),
    see: L('מגמות לאורך השנים, השפעת הטיפול מול המקום, והמינים שמאפיינים כל בית גידול.', 'Trends over the years, the effect of treatment versus site, and the species typical of each habitat.', 'الاتجاهات عبر السنين، وأثر المعالجة مقابل الموقع، والأنواع المميزة لكل موئل.'),
    tips: [L('במפה לחצו על חלקה, ואז רדו לחתך ולריבוע.', 'On the map click a plot, then go down to a transect and a square.', 'اضغطوا على قطعة في الخريطة ثم انزلوا إلى مقطع ومربع.'), L('להשוואה הוגנת בין טיפולים השוו תמיד חלקה מטופלת לחלקת ביקורת באותו בית גידול.', 'For a fair comparison, compare a treated plot with its control in the same habitat.', 'لمقارنة عادلة قارنوا قطعة معالجة بقطعة المقارنة في الموئل نفسه.'), FILTER_TIP],
  },
  oaks: {
    link: R('ניטור-ארוך-טווח-של-אוכלוסיית-האלון-המצ'),
    about: L('האלון המצוי ברמת הנדיב גדל בתנאים גבוליים, ובשנות יובש נצפתה התייבשות של עצים. מאז 2009 עוקבים אחר מצבם. נמצא קשר ברור בין כמות הגשם לבין מצב העלווה: בבצורת של 2013-2014 ירדה צפיפות החופה ברוב העצים, ואחרי חורף גשום רבים התאוששו.', 'The common oak grows here near the limit of its conditions, and trees dried out in dry years. Their state has been followed since 2009. Rainfall and canopy condition are clearly linked: in the 2013-2014 drought canopy density fell in most trees, and after a wet winter many recovered.', 'ينمو السنديان هنا على حدود ظروفه، وشوهد جفاف أشجار في سنوات القحط. تُتابع حالتها منذ 2009. العلاقة واضحة بين كمية المطر وحالة الأوراق: في جفاف 2013-2014 انخفضت كثافة التاج في معظم الأشجار، وبعد شتاء ماطر تعافى كثير منها.'),
    method: L('פעם בשנה, בסתיו לפני הגשמים, מעריכים לכל עץ את צפיפות העלווה הירוקה, אחוז העלים היבשים, נוכחות בלוטים וכיסוי במטפסים.', 'Once a year, in autumn before the rains, each tree is scored for green canopy density, share of dry leaves, acorns and climber cover.', 'مرة في السنة، في الخريف قبل المطر، تُقيّم لكل شجرة كثافة الأوراق الخضراء ونسبة اليابسة ووجود البلوط وتغطية المتسلقات.'),
    see: L('מצב כל עץ לאורך השנים, תמונות, ומפה של העצים בחלקות.', 'The state of every tree over the years, photos, and a map of the trees in the plots.', 'حالة كل شجرة عبر السنين وصور وخريطة للأشجار في القطع.'),
    tips: [L('במפה לחצו על עץ כדי לראות את ההיסטוריה והתמונות שלו.', 'Click a tree on the map to see its history and photos.', 'اضغطوا على شجرة لرؤية تاريخها وصورها.'), L('בעמוד "איפה?" הפעילו את ציר השנים כדי לראות את שנות היובש.', 'In the "where" page play the year slider to see the dry years.', 'في صفحة "أين؟" شغّلوا شريط السنين لرؤية سنوات الجفاف.'), FILTER_TIP],
  },
  olives: {
    link: `${RH}${['עולם-הידע-שלנו', 'מחקר-וניהול-שטחים-פתוחים', 'מחקרים-ברמת-הנדיב'].map(encodeURIComponent).join('/')}/`,
    about: L('אוסף הזיתים בפארק מורכב מצאצאים של עצי זית עתיקים ממקומות שונים בארץ. כאן רואים את הקשר בין כל עץ באוסף לבין עצי האם שמהם הגיע.', 'The olive collection in the park holds descendants of ancient olive trees from around the country. This page links each tree in the collection to the mother trees it came from.', 'تضم مجموعة الزيتون في المتنزه أبناء أشجار زيتون قديمة من أنحاء البلاد. تربط هذه الصفحة كل شجرة في المجموعة بالأشجار الأم التي جاءت منها.'),
    method: L('הנתונים כוללים את מקום כל עץ בפארק, מקורו, החלקה ושנת הנטיעה, ולצידם המקומות והמדדים של עצי האם.', 'The data holds each tree location in the park, its origin, orchard and planting year, along with the places and measures of the mother trees.', 'تشمل البيانات موقع كل شجرة في المتنزه ومصدرها وقطعتها وسنة غرسها، مع أماكن الأشجار الأم وقياساتها.'),
    see: L('מפת הארץ של עצי האם לצד מפה קרובה של צאצאיהם בפארק.', 'A country map of the mother trees beside a close-up of their descendants in the park.', 'خريطة البلاد للأشجار الأم بجانب خريطة قريبة لأبنائها في المتنزه.'),
    tips: [L('בעמוד "עצי האם" לחצו על מקום בארץ או על עץ בפארק כדי לראות את הקשר.', 'In "mother trees" click a place in the country or a tree in the park to see the link.', 'في "الأشجار الأم" اضغطوا على مكان في البلاد أو شجرة في المتنزه لرؤية الصلة.'), FILTER_TIP],
  },
  butterflies: {
    link: 'https://agudatparpar.wixsite.com/aguda', linkText: L('לאתר אגודת חובבי הפרפרים בישראל', 'The Israeli Lepidopterists Society website', 'موقع جمعية هواة الفراشات في إسرائيل'),
    about: L('ספירת הפרפרים הגדולה היא יוזמה של אגודת חובבי הפרפרים בישראל, ורמת הנדיב היא אחת השותפות. הציבור סופר פרפרים ומדווח, וכך נאסף לאורך השנים מידע על מינים, מקומות ובתי גידול.', 'The Great Butterfly Count is an initiative of the Israeli Lepidopterists Society, and Ramat Hanadiv is one of its partners. The public counts butterflies and reports, building up information on species, places and habitats over the years.', 'العدّ الكبير للفراشات مبادرة من جمعية هواة الفراشات في إسرائيل، ورمات هنديف أحد الشركاء. يعدّ الجمهور الفراشات ويبلّغ، فتتراكم عبر السنين معلومات عن الأنواع والأماكن والموائل.'),
    method: L('הספירה נערכת כל שנה סביב חול המועד פסח. כל דיווח כולל תאריך, מקום ומספר הפרפרים לפי מין.', 'The count is held every year around the Passover week. Each report has a date, a place and numbers per species.', 'يجري العدّ كل سنة حول أيام عيد الفصح. يتضمن كل بلاغ التاريخ والمكان وعدد الفراشات حسب النوع.'),
    see: L('כמה נספרו ואילו מינים, איך זה משתנה בין שנים, ומפה עם בתי הגידול ברקע.', 'How many and which species, how this changes between years, and a map with habitats behind.', 'كم عُدّ وأي الأنواع، وكيف يتغير بين السنين، وخريطة مع الموائل في الخلفية.'),
    tips: [L('מספר המדווחים משתנה משנה לשנה, ולכן השוו גם לפי ממוצע לדיווח.', 'The number of reporters varies, so compare the average per report too.', 'يتغير عدد المبلّغين، لذا قارنوا أيضًا المعدل لكل بلاغ.'), FILTER_TIP],
  },
  irrigation: {
    link: `${RH}${encodeURIComponent('לגלות-את-המקום')}/${encodeURIComponent('גני-זכרון')}/`,
    about: L('בגני הזיכרון מושקים יותר מאלף שטחים קטנים, מכשלושים וחמישה ראשי מערכת. הכלי ממשיך את חוברת ההשקיה שליאור הרשקוביץ הכין לגנים, כמפה שאפשר לשאול אותה שאלות.', 'More than a thousand small areas are irrigated in the Memorial Gardens, from about thirty-five system heads. This tool continues the irrigation booklet Lior Hershkovitz prepared for the gardens, as a map you can ask questions.', 'تُروى في حدائق الذكرى أكثر من ألف مساحة صغيرة من نحو خمسة وثلاثين رأس نظام. هذه الأداة تكمل كتيّب الري الذي أعدّه ليئور هرشكوفيتس للحدائق، كخريطة يمكن سؤالها.'),
    method: L('הקשר בין שטח, ראש מערכת ומגוף רשום בשכבת אזורי הגנים. המיקום של הראשים, המגופים הראשיים והקווים מגיע משכבות המים של הגנים. המצב של מגופים בשטח אינו נמדד.', 'The link between an area, a head and a valve is recorded in the garden areas layer. Locations of heads, main valves and pipes come from the garden water layers. The real state of valves is not measured.', 'العلاقة بين المساحة ورأس النظام والمحبس مسجلة في طبقة مناطق الحدائق. مواقع الرؤوس والمحابس الرئيسية والخطوط من طبقات المياه. حالة المحابس الفعلية غير مقاسة.'),
    see: L('מה משקה כל ראש ומגוף, מה נפגע בתקלה ומה החלופות, ומה חסר בנתונים.', 'What each head and valve irrigates, what a fault affects and the alternatives, and what data is missing.', 'ما يرويه كل رأس ومحبس، وما يتضرر عند العطل والبدائل، وما ينقص في البيانات.'),
    tips: [L('בתקלה, התחילו מהלשונית "תקלה" ולחצו על הקו.', 'For a fault, start in the "Fault" tab and click the pipe.', 'عند العطل ابدأوا من تبويب "عطل" واضغطوا على الخط.'), SHARE_TIP],
  },
  garden: {
    link: `${RH}${encodeURIComponent('לגלות-את-המקום')}/${encodeURIComponent('גני-זכרון')}/`,
    about: L('גני הזיכרון ברמת הנדיב משתרעים על כ-70 דונם, ובהם גן הוורדים, גן הדקלים, גן הריחות, גן המפלים וגן האיריסים. כאן מכירים את הצמחים שבהם ומוצאים אותם בגן.', 'The Memorial Gardens cover about 70 dunams and include the rose, palm, fragrance, cascade and iris gardens. Here you can get to know their plants and find them.', 'تمتد حدائق الذكرى على نحو 70 دونمًا وتشمل حدائق الورد والنخيل والروائح والشلالات والسوسن. هنا تتعرفون على نباتاتها وتجدونها.'),
    method: L('הנתונים מגיעים משכבות ניהול הגן: מיקום הצמחים, שמותיהם, ותמונות.', 'The data comes from the garden management layers: plant locations, names and photos.', 'البيانات من طبقات إدارة الحديقة: مواقع النباتات وأسماؤها وصورها.'),
    see: L('חיפוש צמח, תמונות, מיקום במפה, ניווט אליו ומשחקים.', 'Plant search, photos, map location, directions and games.', 'البحث عن نبتة وصور وموقع على الخريطة وملاحة وألعاب.'),
    tips: [L('בטלפון לחצו "ניווט לקרוב ביותר" כדי להגיע לצמח בשטח.', 'On a phone use "directions to nearest" to walk to a plant.', 'في الهاتف استخدموا "الملاحة إلى الأقرب" للوصول إلى النبتة.'), L('שמרו צמחים לרשימה אישית ושתפו אותה.', 'Save plants to your own list and share it.', 'احفظوا النباتات في قائمة خاصة وشاركوها.')],
  },
};

// איזו אפליקציה מוצגת: monitor.html?m=... משתמש באותו הסבר של הנושא
function key() {
  const page = location.pathname.split('/').pop().replace('.html', '');
  if (page === 'monitor') return new URLSearchParams(location.search).get('m') || 'roadkill';
  return page === 'dashboard' ? 'butterflies' : page;
}

export function aboutPanel() {
  const a = ABOUT[key()];
  if (!a) return null;
  const s = (x) => esc(x[lang] || x.he);
  const tips = a.tips || [FILTER_TIP, SHARE_TIP, DATA_TIP];
  const box = document.createElement('section');
  box.className = 'about-study'; box.setAttribute('data-i18n-skip', '');
  box.innerHTML = `<h2>${s(HEAD.title)}</h2><p>${s(a.about)}</p>
    <div class="about-more"><details class="acc"><summary>${s(HEAD.method)}</summary><p>${s(a.method)}</p></details>
    <details class="acc"><summary>${s(HEAD.see)}</summary><p>${s(a.see)}</p></details>
    <details class="acc"><summary>${s(HEAD.tips)}</summary><ul>${tips.map((x) => `<li>${s(x)}</li>`).join('')}</ul></details></div>
    <a class="ext" href="${a.link}" target="_blank" rel="noopener">${s(a.linkText || HEAD.link)}</a>`;
  return box;
}
