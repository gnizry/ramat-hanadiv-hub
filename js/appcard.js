// כרטיס אחיד לאפליקציה/מפת סיפור/דשבורד/מפה. במקום תמונה ממוזערת מהארגון (לא אחידה ומיושנת)
// יש כותרת בגוון רך לפי הסוג, עם קווי גובה ואייקון. תמונה מותאמת אפשרית רק אם מוגדר cover בפריט ב-config/apps.json.
const LOOK = {
  story:     { icon: 'book',      tint: '#f4eee3', ink: '#8a6d46' },
  analysis:  { icon: 'graph-bar', tint: '#e6f0f1', ink: '#3f7280' },
  dashboard: { icon: 'graph-bar', tint: '#e6f0f1', ink: '#3f7280' },
  app:       { icon: 'apps',      tint: '#ecedf3', ink: '#616a8c' },
  map:       { icon: 'map',       tint: '#e9efe4', ink: '#5b7650' },
  hub:       { icon: 'globe',     tint: '#eef0f1', ink: '#66757d' },
};
// חץ פתיחה: פונה עם כיוון הקריאה (ב-CSS הוא מתהפך בעברית ובערבית)
const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function appCard(app, types) {
  const look = LOOK[app.type] || LOOK.hub;
  const a = document.createElement('a');
  a.className = 'card card--app';
  // דפים של האתר נפתחים באותה לשונית; רק יישומים חיצוניים (ArcGIS וכדומה) בלשונית חדשה
  a.href = app.url;
  if (/^https?:/i.test(app.url)) { a.target = '_blank'; a.rel = 'noopener'; }
  a.style.setProperty('--tint', look.tint);
  a.style.setProperty('--ink-type', look.ink);
  a.innerHTML = `
    <span class="card__thumb">
      <calcite-icon icon="${look.icon}" scale="l" aria-hidden="true"></calcite-icon>
      <span class="card__type"></span>
    </span>
    <span class="card__body"><h3></h3><p></p><span class="card__open"><span>פתיחה</span><i class="card__arrow">${ARROW}</i></span></span>`;
  if (app.cover) {
    const img = document.createElement('img');
    img.alt = ''; img.loading = 'lazy'; img.src = app.cover;
    img.onerror = () => img.remove();
    a.querySelector('.card__thumb').prepend(img);
  }
  if (app.new) a.querySelector('.card__thumb').insertAdjacentHTML('beforeend', '<span class="card__new">חדש</span>');
  if (app.credit) {
    const c = document.createElement('small');
    c.className = 'card__credit';
    c.textContent = `© ${app.credit}`;
    a.querySelector('.card__thumb').append(c);
  }
  a.querySelector('.card__type').textContent = types[app.type] || app.type;
  a.querySelector('h3').textContent = app.title;
  a.querySelector('p').textContent = app.description || '';
  return a;
}
