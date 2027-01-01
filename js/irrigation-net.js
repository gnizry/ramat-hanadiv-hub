// רשת המים של הגנים כגרף: אילו ראשי מערכת מקבלים מים, ומה קורה כשקו מתפוצץ או כשמגוף נסגר.
// הקווים בשכבה מצוירים בנפרד, ולכן מחברים כאן קצה שנמצא עד מטר מקו אחר, וכל מתקן לקו הקרוב אליו.
// חישוב בלבד, בלי מפה ובלי ממשק.
const M_LON = 93900, M_LAT = 110900; // מטרים למעלה בקו הרוחב של רמת הנדיב
const SNAP = 1, REACH = 3; // מטרים: חיבור בין קווים, וחיבור מתקן לקו
export const meters = (a, b) => Math.hypot((a[0] - b[0]) * M_LON, (a[1] - b[1]) * M_LAT);

// הענפים של מערכת ההשקיה לפי שם הקו. כל ענף מתחיל בתחנת המים, ואפשר לסגור אותו שם
export const BRANCH = {
  'Irrigation water west line': 'west', 'Irrigation water east line': 'east', 'Irrigation water new parking': 'parking', 'Irrigation water main Inlet Graff': 'well',
};
// המקום הקרוב ביותר על קטע: המרחק, והנקודה עצמה
function project(p, a, b) {
  const ax = a[0] * M_LON, ay = a[1] * M_LAT, dx = b[0] * M_LON - ax, dy = b[1] * M_LAT - ay, l = dx * dx + dy * dy;
  const k = l ? Math.max(0, Math.min(1, ((p[0] * M_LON - ax) * dx + (p[1] * M_LAT - ay) * dy) / l)) : 0;
  const at = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  return { k, at, d: meters(p, at) };
}

// lines: [{ branch, path }]. things: [{ id, at, kind: 'head' | 'valve' }]. station: מקום תחנת המים
export function buildNet(lines, things, station) {
  const nodes = [], edges = [];
  const nodeAt = (at) => { let i = nodes.findIndex((n) => meters(n.at, at) < 0.15); if (i < 0) i = nodes.push({ at, edges: [], valves: [] }) - 1; return i; };
  const nearest = (p, skip = null, max = REACH) => {
    let best = null;
    lines.forEach((l, i) => { if (i === skip) return; for (let j = 0; j < l.path.length - 1; j++) { const x = project(p, l.path[j], l.path[j + 1]); if (x.d <= max && (!best || x.d < best.d)) best = { ...x, line: i, seg: j }; } });
    return best;
  };
  // נקודות חיתוך על כל קו: קצוות של קווים אחרים ומתקנים
  const cuts = lines.map(() => []), links = [];
  const cut = (x) => { cuts[x.line].push({ seg: x.seg, k: x.k, at: x.at }); return x.at; };
  // תחנת המים היא נקודה אחת: הקווים מתחילים סביבה במרחק של עד 4 מטרים זה מזה, ולא מחוברים זה לזה מעבר לה
  const atStation = (p) => meters(p, station) < 4;
  lines.forEach((l, i) => [l.path[0], l.path.at(-1)].forEach((end) => {
    if (atStation(end)) return;
    const x = nearest(end, i, SNAP); if (x) links.push([end, cut(x)]);
  }));
  const spots = things.map((x) => { const n = nearest(x.at, null, REACH); return n ? { ...x, on: cut(n) } : { ...x, on: null }; });
  lines.forEach((l, i) => {
    const pts = [];
    l.path.forEach((p, j) => { pts.push(p); cuts[i].filter((c) => c.seg === j).sort((a, b) => a.k - b.k).forEach((c) => pts.push(c.at)); });
    for (let j = 0; j < pts.length - 1; j++) {
      const a = nodeAt(pts[j]), b = nodeAt(pts[j + 1]); if (a === b) continue;
      const e = edges.push({ a, b, branch: l.branch, line: i }) - 1; nodes[a].edges.push(e); nodes[b].edges.push(e);
    }
  });
  links.forEach(([p, q]) => { const a = nodeAt(p), b = nodeAt(q); if (a === b) return; const near = nodes[b].edges[0], e = edges.push({ a, b, branch: edges[near]?.branch, line: -1 }) - 1; nodes[a].edges.push(e); nodes[b].edges.push(e); });
  const roots = new Set(nodes.map((n, i) => (atStation(n.at) ? i : -1)).filter((i) => i >= 0));
  const where = new Map();
  spots.forEach((s) => { if (!s.on) return; const n = nodeAt(s.on); where.set(s.id, n); if (s.kind === 'valve') nodes[n].valves.push(s.id); });

  // כל הקטעים שמגיעים אליהם מקטע אחד בלי לעבור מגוף, ומה עוצר: מגופים, או תחנת המים
  function section(edge) {
    const seen = new Set([edge]), stop = new Set(), queue = [edge]; let station2 = false;
    while (queue.length) {
      const e = edges[queue.pop()];
      for (const n of [e.a, e.b]) {
        if (roots.has(n)) { station2 = true; continue; }
        if (nodes[n].valves.length) { nodes[n].valves.forEach((v) => stop.add(v)); continue; }
        nodes[n].edges.forEach((x) => { if (!seen.has(x)) { seen.add(x); queue.push(x); } });
      }
    }
    return { edges: seen, valves: [...stop], station: station2 };
  }
  // לאן מגיעים מים מהתחנה, כשחלק מהמגופים סגורים וחלק מהקטעים מנותקים. off: ענפים שסגורים בתחנה
  function wet(closed = new Set(), cutEdges = new Set(), off = new Set()) {
    const got = new Set(), queue = [...roots], seen = new Set(queue);
    while (queue.length) {
      const n = queue.pop();
      if (nodes[n].valves.some((v) => closed.has(v))) continue;
      nodes[n].edges.forEach((i) => {
        const e = edges[i];
        if (got.has(i) || cutEdges.has(i) || e.branch === 'well' || off.has(e.branch)) return;
        got.add(i); const o = e.a === n ? e.b : e.a; if (!seen.has(o)) { seen.add(o); queue.push(o); }
      });
    }
    return got;
  }
  // האם מתקן מקבל מים: אחד הקטעים שנוגעים בו רטוב. undefined = לא מחובר לקו במיפוי
  const isWet = (id, got) => { const n = where.get(id); return n === undefined ? undefined : nodes[n].edges.some((e) => got.has(e)); };
  const edgeAt = (p, max) => { let best = null; edges.forEach((e, i) => { const x = project(p, nodes[e.a].at, nodes[e.b].at); if (x.d <= max && (!best || x.d < best.d)) best = { edge: i, at: x.at, d: x.d }; }); return best; };
  // הרשת כעץ מהתחנה והלאה, רק עם מה שחשוב: מגופים, ראשים והסתעפויות. edges: הקטעים שבין צומת לקודם שלו
  function tree() {
    const at = new Map(); where.forEach((n, id) => at.set(n, [...(at.get(n) || []), id]));
    const seen = new Set(roots);
    const grow = (n, path) => {
      for (;;) {
        const next = nodes[n].edges.filter((e) => edges[e].branch !== 'well').map((e) => [e, edges[e].a === n ? edges[e].b : edges[e].a]).filter(([, o]) => !seen.has(o));
        next.forEach(([, o]) => seen.add(o));
        const ids = at.get(n) || [];
        if (next.length === 1 && !ids.length) { path.push(next[0][0]); n = next[0][1]; continue; }
        return { node: n, ids, edges: path, kids: next.map(([e, o]) => grow(o, [e])).filter((k) => k.ids.length || k.kids.length) };
      }
    };
    return [...roots].flatMap((r) => nodes[r].edges.filter((e) => edges[e].branch !== 'well').map((e) => { const o = edges[e].a === r ? edges[e].b : edges[e].a; if (seen.has(o)) return null; seen.add(o); return { branch: edges[e].branch, ...grow(o, [e]) }; })).filter((x) => x && (x.ids.length || x.kids.length));
  }
  const shape = (i) => [nodes[edges[i].a].at, nodes[edges[i].b].at];
  return { nodes, edges, where, section, wet, isWet, edgeAt, shape, tree, roots };
}
