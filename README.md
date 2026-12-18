# רמת הנדיב – אתר מפות ציבורי

אתר סטטי (HTML, CSS ו-JavaScript, בלי שלב build) שמציג את השכבות הציבוריות של רמת הנדיב מ-ArcGIS Online,
על גבי [ArcGIS Maps SDK for JavaScript](https://developers.arcgis.com/javascript/latest/) (גרסה 5.2, נטען מה-CDN של Esri).

## הרצה מקומית
```
python3 -m http.server 8000
```
ואז לפתוח http://localhost:8000 (צריך שרת, לא פתיחת קובץ ישירה, כי הקוד טוען קבצי JSON).

## מבנה
| נתיב | תפקיד |
|---|---|
| `index.html`, `map.html` | הדפים |
| `config/layers.json` | הקטגוריות והשכבות. **כאן מוסיפים שכבה** |
| `config/site.json` | כותרת, טקסטי דף הנחיתה, מיקום ומפת רקע |
| `css/main.css` | עיצוב משותף |
| `js/` | `map.js` (המפה), `sidebar.js` (סרגל השכבות), `urlstate.js` (מצב המפה בכתובת), `layout.js` (כותרת ותחתית) |

## הוספת שכבה
בקובץ `config/layers.json`, בתוך `layers` של הקטגוריה המתאימה, שורה אחת:
```json
{ "title": "שם בעברית", "itemId": "מזהה הפריט ב-ArcGIS Online" }
```
אפשרויות נוספות: `layerId` (שכבה מסוימת בשירות עם כמה שכבות), `visible: true` (דלוקה בפתיחה), `download: false`.
השכבה חייבת להיות משותפת לציבור.

## אירוח
כל הנתיבים יחסיים, ואין תלות ב-GitHub Pages או ב-Actions. מעלים את התיקייה כמות שהיא לכל שרת סטטי
(שרת רמת הנדיב, Netlify, Cloudflare Pages ועוד). אין בקוד מפתחות או סודות.
