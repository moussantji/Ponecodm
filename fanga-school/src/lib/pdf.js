'use strict';
/**
 * Générateur PDF minimal (sans dépendance) pour les listes d'élèves.
 * Utilise la police standard Helvetica (WinAnsi), pagination A4 paysage.
 */
const PAGE_W = 842;
const PAGE_H = 595;
const MARGIN = 36;

/** Encode une chaîne pour une chaîne littérale PDF (WinAnsi, accents échappés). */
function pdfString(s) {
  const map = {
    '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88,
    '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94,
    '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'Ÿ': 0x9f,
  };
  let out = '';
  for (const ch of String(s === null || s === undefined ? '' : s)) {
    const code = ch.charCodeAt(0);
    if (map[ch]) out += '\\' + map[ch].toString(8).padStart(3, '0');
    else if (code > 255) out += '?';
    else if (ch === '(' || ch === ')' || ch === '\\') out += '\\' + ch;
    else if (code < 32) out += ' ';
    else if (code > 127) out += '\\' + code.toString(8).padStart(3, '0');
    else out += ch;
  }
  return `(${out})`;
}

/** Largeur approximative (Helvetica) pour tronquer proprement. */
function textWidth(text, size) { return String(text).length * size * 0.5; }
function truncate(text, maxWidth, size) {
  let t = String(text === null || text === undefined ? '' : text);
  while (t.length > 1 && textWidth(t, size) > maxWidth) t = t.slice(0, -1);
  return t;
}

class Content {
  constructor() { this.ops = []; }
  text(x, y, str, size = 9, font = 'F1', color = null) {
    if (color) this.ops.push(`${color[0]} ${color[1]} ${color[2]} rg`);
    this.ops.push(`BT /${font} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td ${pdfString(str)} Tj ET`);
    if (color) this.ops.push('0 0 0 rg');
    return this;
  }
  rect(x, y, w, h, color) {
    this.ops.push(`${color[0]} ${color[1]} ${color[2]} rg ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f 0 0 0 rg`);
    return this;
  }
  line(x1, y1, x2, y2, color = [0.85, 0.88, 0.86], width = 0.6) {
    this.ops.push(`${color[0]} ${color[1]} ${color[2]} RG ${width} w ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S 0 0 0 RG`);
    return this;
  }
  toString() { return this.ops.join('\n'); }
}

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return [0.05, 0.35, 0.27];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function buildPdf(pages) {
  const objs = [];
  // 1: Catalog, 2: Pages, puis pour chaque page: Page + Contents
  const pageObjNums = [];
  const firstPage = 3;
  pages.forEach((p, i) => pageObjNums.push(firstPage + i * 2));
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  objs.push(`<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>`);

  pages.forEach((content, i) => {
    const pageNum = firstPage + i * 2;
    const contentNum = pageNum + 1;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Contents ${contentNum} 0 R
      /Resources << /Font << /F1 ${firstPage + pages.length * 2} 0 R /F2 ${firstPage + pages.length * 2 + 1} 0 R >> >> >>`);
    const stream = content.toString();
    objs.push(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
  });
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((off) => { out += `${String(off).padStart(10, '0')} 00000 n \n`; });
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/**
 * Liste des élèves (A4 paysage).
 */
function studentListPdf({ school, rows, year, cls, printedAt }) {
  const primary = hexToRgb(school.primary || '#0E5A46');
  const perPage = 22;
  const pages = [];
  const chunks = [];
  for (let i = 0; i < Math.max(1, Math.ceil(rows.length / perPage)); i++) chunks.push(rows.slice(i * perPage, (i + 1) * perPage));

  const cols = [
    { k: 'index', label: 'N°', w: 26 },
    { k: 'reference', label: "N° d'inscription", w: 92 },
    { k: 'student_last_name', label: 'Nom', w: 110 },
    { k: 'student_first_names', label: 'Prénom(s)', w: 120 },
    { k: 'class_name', label: 'Classe', w: 70 },
    { k: 'student_dob', label: 'Naissance', w: 74 },
    { k: 'parent_name', label: 'Parent / tuteur', w: 130 },
    { k: 'parent_phone', label: 'Téléphone', w: 96 },
  ];
  const tableW = cols.reduce((s, c) => s + c.w, 0);

  chunks.forEach((chunk, pageIdx) => {
    const c = new Content();
    // En-tête
    c.rect(0, PAGE_H - 74, PAGE_W, 74, primary);
    c.text(MARGIN, PAGE_H - 40, truncate(school.name || 'École', 420, 17), 17, 'F2', [1, 1, 1]);
    c.text(MARGIN, PAGE_H - 58, 'Liste officielle des élèves inscrits', 9.5, 'F1', [1, 1, 1]);
    const right = `Année scolaire : ${year ? year.label : '—'}${cls ? '   |   Classe : ' + cls.name : '   |   Toutes les classes'}`;
    c.text(PAGE_W - MARGIN - textWidth(right, 9.5), PAGE_H - 40, right, 9.5, 'F1', [1, 1, 1]);
    const printed = `Édité le ${printedAt.toLocaleDateString('fr-FR')} à ${printedAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
    c.text(PAGE_W - MARGIN - textWidth(printed, 8.5), PAGE_H - 58, printed, 8.5, 'F1', [1, 1, 1]);

    // Tableau
    let y = PAGE_H - 104;
    let x = MARGIN;
    c.rect(MARGIN, y - 4, tableW, 18, [0.94, 0.96, 0.95]);
    cols.forEach((col) => {
      c.text(x + 4, y + 1, col.label, 8, 'F2');
      x += col.w;
    });
    y -= 22;

    chunk.forEach((r, i) => {
      if (i % 2 === 1) c.rect(MARGIN, y - 5, tableW, 18, [0.985, 0.99, 0.985]);
      x = MARGIN;
      const line = {
        index: String(pageIdx * perPage + i + 1),
        reference: r.reference,
        student_last_name: (r.student_last_name || '').toUpperCase(),
        student_first_names: r.student_first_names || '',
        class_name: r.class_name || '—',
        student_dob: r.student_dob || '—',
        parent_name: r.parent_name || '—',
        parent_phone: r.parent_phone || '—',
      };
      cols.forEach((col) => {
        const size = 8.5;
        c.text(x + 4, y, truncate(line[col.k] || '', col.w - 8, size), size, col.k === 'student_last_name' ? 'F2' : 'F1', [0.12, 0.16, 0.15]);
        x += col.w;
      });
      c.line(MARGIN, y - 6, MARGIN + tableW, y - 6);
      y -= 18;
    });

    if (!chunk.length) c.text(MARGIN, y, 'Aucun élève enregistré pour ces critères.', 10);

    // Pied de page
    c.line(MARGIN, 46, PAGE_W - MARGIN, 46);
    c.text(MARGIN, 32, `${school.name || ''}${school.address ? ' — ' + school.address : ''}`, 8, 'F1', [0.4, 0.45, 0.43]);
    const foot = `Page ${pageIdx + 1} / ${chunks.length}`;
    c.text(PAGE_W - MARGIN - textWidth(foot, 8), 32, foot, 8, 'F1', [0.4, 0.45, 0.43]);
    pages.push(c);
  });

  return buildPdf(pages);
}

module.exports = { studentListPdf, buildPdf, pdfString };
