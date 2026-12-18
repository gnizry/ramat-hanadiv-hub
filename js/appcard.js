// כרטיס אחיד לאפליקציה/מפת סיפור/דשבורד/מפה. במקום תמונה ממוזערת מהארגון (לא אחידה ומיושנת)
// יש כותרת צבעונית עם אייקון לפי הסוג. תמונה מותאמת אפשרית רק אם מוגדר cover בפריט ב-config/apps.json.
const LOOK = {
  story:     { icon: 'book',      from: '#b45309', to: '#f59e0b' },
  dashboard: { icon: 'graph-bar', from: '#0e6b87', to: '#2bb3c0' },
  app:       { icon: 'apps',      from: '#4338ca', to: '#7c83fd' },
  map:       { icon: 'map',       from: '#166534', to: '#4ade80' },
  hub:       { icon: 'globe',     from: '#475569', to: '#94a3b8' },
};

export function appCard(app, types) {
  const look = LOOK[app.type] || LOOK.hub;
  const a = document.createElement('a');
  a.className = 'card card--app';
  a.href = app.url; a.target = '_blank'; a.rel = 'noopener';
  a.style.setProperty('--from', look.from);
  a.style.setProperty('--to', look.to);
  a.innerHTML = `
    <span class="card__thumb">
      <calcite-icon icon="${look.icon}" scale="l" aria-hidden="true"></calcite-icon>
      <span class="card__type"></span>
    </span>
    <span class="card__body"><h3></h3><p></p><span class="card__open">פתיחה ↗</span></span>`;
  if (app.cover) {
    const img = document.createElement('img');
    img.alt = ''; img.loading = 'lazy'; img.src = app.cover;
    img.onerror = () => img.remove();
    a.querySelector('.card__thumb').prepend(img);
  }
  a.querySelector('.card__type').textContent = types[app.type] || app.type;
  a.querySelector('h3').textContent = app.title;
  a.querySelector('p').textContent = app.description || '';
  return a;
}
