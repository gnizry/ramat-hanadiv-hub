// בניית קובץ Excel בדפדפן: גיליון לכל שכבה וטבלה בשירות, ישירות משאילתות ה-REST.
// נדרש כי לא לכל פריט מופעל יצוא (Extract), ואז ArcGIS Hub לא מפיק Excel. בלי ספריות חיצוניות.
import { isPrivate } from './private-fields.js';

const get = async (url, params) => {
  for (let tries = 0; ; tries++) {
    try {
      const r = await fetch(url, params ? { method: 'POST', body: new URLSearchParams(params) } : undefined);
      const d = await r.json();
      if (d.error) throw new Error(d.error.message || 'שגיאה מהשרת');
      return d;
    } catch (e) { if (tries >= 2) throw e; await new Promise((res) => setTimeout(res, 1500 * (tries + 1))); }
  }
};

// --- ZIP: כל קובץ נדחס תוך כדי כתיבה, כדי שטבלאות גדולות לא יתפוסו את כל הזיכרון ----------------
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function zipWriter() {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  const u = (bytes) => { const b = new Uint8Array(bytes.reduce((n, [, s]) => n + s, 0)), v = new DataView(b.buffer); let p = 0; for (const [val, s] of bytes) { if (s === 2) v.setUint16(p, val, true); else v.setUint32(p, val, true); p += s; } return b; };
  return {
    entry(name) {
      const cs = new CompressionStream('deflate-raw'), writer = cs.writable.getWriter(), packed = new Response(cs.readable).arrayBuffer();
      let crc = 0xffffffff, size = 0;
      return {
        async write(text) {
          const b = enc.encode(text);
          for (let i = 0; i < b.length; i++) crc = CRC[(crc ^ b[i]) & 255] ^ (crc >>> 8);
          size += b.length;
          await writer.ready; writer.write(b);
        },
        async close() {
          await writer.close();
          const data = new Uint8Array(await packed), n = enc.encode(name), sum = (crc ^ 0xffffffff) >>> 0;
          const common = [[20, 2], [0x800, 2], [8, 2], [0, 2], [0x21, 2], [sum, 4], [data.length, 4], [size, 4], [n.length, 2], [0, 2]];
          parts.push(u([[0x04034b50, 4], ...common]), n, data);
          central.push(u([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), n);
          offset += 30 + n.length + data.length;
        },
      };
    },
    blob() {
      const len = central.reduce((n, a) => n + a.length, 0), count = central.length / 2;
      return new Blob([...parts, ...central, u([[0x06054b50, 4], [0, 2], [0, 2], [count, 2], [count, 2], [len, 4], [offset, 4], [0, 2]])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    },
  };
}

// --- XML של Excel ------------------------------------------------------------------------------
const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const text = (v, style) => `<c t="inlineStr"${style ? ` s="${style}"` : ''}><is><t xml:space="preserve">${esc(String(v).slice(0, 32767))}</t></is></c>`;
function cell(v, col) {
  if (v == null || v === '') return '<c/>';
  if (col.domain?.has(v)) return text(col.domain.get(v));
  if (col.date && Number.isFinite(v)) return `<c s="1"><v>${v / 86400000 + 25569}</v></c>`;
  return typeof v === 'number' && Number.isFinite(v) ? `<c><v>${v}</v></c>` : text(v);
}
const sheetName = (name, used) => {
  const base = name.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31) || 'Sheet';
  let n = base;
  for (let i = 2; used.has(n.toLowerCase()); i++) n = `${base.slice(0, 27)} (${i})`;
  used.add(n.toLowerCase());
  return n;
};

// קובצי המבנה של החוברת, אחרי שהגיליונות נכתבו
async function finish(zip, sheets) {
  const file = async (name, body) => { const e = zip.entry(name); await e.write(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${body}`); await e.close(); };
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  await file('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
  await file('_rels/.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  await file('xl/workbook.xml', `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${sheets.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  await file('xl/_rels/workbook.xml.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`);
  // סגנונות: 1 = תאריך ושעה, 2 = כותרת מודגשת
  await file('xl/styles.xml', `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy hh:mm"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf numFmtId="164" applyNumberFormat="1"/><xf fontId="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  return zip.blob();
}

// serviceUrl – כתובת ה-FeatureServer. onProgress(טקסט) מדווח התקדמות. מחזיר Blob של xlsx
export async function buildWorkbook(serviceUrl, onProgress = () => {}, skip = isPrivate) {
  const meta = await get(`${serviceUrl}/layers?f=json`);
  const all = [...(meta.layers || []), ...(meta.tables || [])].filter((l) => l.type !== 'Group Layer');
  const zip = zipWriter(), used = new Set(), sheets = [];
  for (const [i, l] of all.entries()) {
    const url = `${serviceUrl}/${l.id}`;
    const total = (await get(`${url}/query`, { f: 'json', where: '1=1', returnCountOnly: 'true' })).count;
    const isPoint = l.geometryType === 'esriGeometryPoint';
    const cols = (l.fields || []).filter((f) => f.type !== 'esriFieldTypeGeometry' && !/^shape__/i.test(f.name) && !skip(f)).map((f) => ({
      name: f.name, label: f.alias || f.name, date: f.type === 'esriFieldTypeDate',
      domain: f.domain?.codedValues ? new Map(f.domain.codedValues.map((c) => [c.code, c.name])) : null,
    }));
    const oid = l.objectIdField || (l.fields || []).find((f) => f.type === 'esriFieldTypeOID')?.name;
    const page = Math.min(l.maxRecordCount || 1000, 2000);
    const name = sheetName(l.name, used);
    sheets.push(name);
    const out = zip.entry(`xl/worksheets/sheet${i + 1}.xml`);
    await out.write(`<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15" defaultColWidth="18"/><sheetData>`);
    await out.write(`<row>${cols.map((c) => text(c.label, 2)).join('')}${isPoint ? text('קו אורך', 2) + text('קו רוחב', 2) : ''}</row>`);
    // כמה עמודים במקביל, ונכתבים לפי הסדר
    const fetchPage = (offset) => get(`${url}/query`, { f: 'json', where: '1=1', outFields: cols.map((c) => c.name).join(','), returnGeometry: String(isPoint), outSR: '4326', ...(oid ? { orderByFields: oid } : {}), resultOffset: String(offset), resultRecordCount: String(page) });
    let done = 0;
    for (let start = 0; start < total; start += page * 4) {
      const batch = [0, 1, 2, 3].map((k) => start + k * page).filter((o) => o < total).map(fetchPage);
      for (const d of await Promise.all(batch)) {
        await out.write(d.features.map((f) => `<row>${cols.map((c) => cell(f.attributes[c.name], c)).join('')}${isPoint ? (f.geometry ? `<c><v>${f.geometry.x}</v></c><c><v>${f.geometry.y}</v></c>` : '') : ''}</row>`).join(''));
        done += d.features.length;
        onProgress(`${i + 1}/${all.length} · ${done.toLocaleString('he')} מתוך ${total.toLocaleString('he')}`);
      }
    }
    if (done < total) throw new Error(`התקבלו ${done} מתוך ${total} רשומות`); // לא מוסרים קובץ חלקי
    await out.write('</sheetData></worksheet>');
    await out.close();
  }
  return finish(zip, sheets);
}

// גיליון אחד מטבלה שכבר נמצאת בדפדפן (הנתונים המסוננים של דשבורד)
export async function tableWorkbook(name, header, rows, rtl = true) {
  const zip = zipWriter(), out = zip.entry('xl/worksheets/sheet1.xml');
  await out.write(`<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="${rtl ? 1 : 0}" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15" defaultColWidth="18"/><sheetData>`);
  await out.write(`<row>${header.map((h) => text(h, 2)).join('')}</row>`);
  for (let i = 0; i < rows.length; i += 2000) await out.write(rows.slice(i, i + 2000).map((r) => `<row>${r.map((v) => cell(v, {})).join('')}</row>`).join(''));
  await out.write('</sheetData></worksheet>');
  await out.close();
  return finish(zip, [sheetName(name, new Set())]);
}
