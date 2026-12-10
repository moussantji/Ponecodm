'use strict';
/**
 * Générateur de fichier Sketch (.sketch) à partir des maquettes.
 *
 * Un .sketch est une archive zip de JSON : Sketch l'ouvre, et surtout Figma
 * l'importe (File → Import) en frames, groupes et **calques de texte** réels.
 * Ce n'est donc pas une image : tout est éditable.
 *
 * Principe : on lit le SVG déjà produit par src/lib/figma.js (rect, circle,
 * line, text) et on le traduit en calques Sketch (rectangle, oval, text).
 */

const fs = require('fs');
const path = require('path');
const SW = require('./sketch-writer');
const figma = require('./figma');

const C = figma.colors;

/* --------------------------------------------------------------- lecture SVG */

const ENTITIES = {
  '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#x27;': "'", '&nbsp;': ' ',
};
const ENTITY_RE = /&(amp|lt|gt|quot|#39|#x27|nbsp);/g;
const decode = (s) => String(s).replace(ENTITY_RE, (m, k) => ENTITIES['&' + k + ';'] || m);

function attrs(src) {
  const out = {};
  const re = /([a-zA-Z-:]+)\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = re.exec(src))) out[m[1]] = decode(m[2]);
  return out;
}

const n = (v, d = 0) => {
  if (v === undefined || v === null) return d;
  const f = parseFloat(String(v));
  return Number.isFinite(f) ? f : d;
};

/** Couleur CSS → hex + opacité. */
function parseColor(v) {
  if (!v || v === 'none') return null;
  if (v.startsWith('url(')) return { hex: '#3E5C51', alpha: 1 }; // dégradé → aplat
  if (v.startsWith('rgba') || v.startsWith('rgb')) {
    const parts = v.slice(v.indexOf('(') + 1, v.lastIndexOf(')')).split(',').map((s) => s.trim());
    const [r, g, b] = parts.slice(0, 3).map((x) => Math.round(parseFloat(x)));
    const a = parts[3] === undefined ? 1 : parseFloat(parts[3]);
    return { hex: '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join(''), alpha: a };
  }
  if (v.startsWith('#')) return { hex: v, alpha: 1 };
  return null;
}

/** Tokenise le corps SVG en éléments plats (avec translation cumulée). */
function tokenize(svg) {
  const items = [];
  const re = /<(\/?)(g|defs|clipPath|rect|circle|line|text)([^>]*?)(\/?)>|([^<]+)/g;
  const stack = [];
  let tx = 0, ty = 0;
  let skip = 0;
  let curText = null;
  let m;

  while ((m = re.exec(svg))) {
    const [, close, tag, rest, selfClose, textContent] = m;

    if (textContent !== undefined) {
      if (curText && textContent.trim()) curText.chars += decode(textContent);
      continue;
    }
    if (close === '/') {
      if (tag === 'text' && curText) {
        curText.s = (curText.s + curText.chars).trim();
        if (curText.s) items.push(curText);
        curText = null;
      } else if (tag === 'g' || tag === 'defs' || tag === 'clipPath') {
        if (tag !== 'text') {
          const prev = stack.pop();
          if (prev) { tx = prev.tx; ty = prev.ty; }
        }
        if (tag === 'defs' || tag === 'clipPath') skip = Math.max(0, skip - 1);
      }
      continue;
    }
    if (tag === 'defs' || tag === 'clipPath') {
      if (!selfClose) { skip += 1; stack.push({ tx, ty }); }
      continue;
    }
    if (skip > 0) continue;

    if (tag === 'g') {
      const a = attrs(rest);
      const tr = a.transform || '';
      const mt = /translate\(\s*([-\d.]+)[ ,]+([-\d.]+)/.exec(tr);
      stack.push({ tx, ty });
      if (mt) { tx += parseFloat(mt[1]); ty += parseFloat(mt[2]); }
      continue;
    }

    const a = attrs(rest);
    if (tag === 'text') {
      const fill = parseColor(a.fill);
      const op = a['fill-opacity'] !== undefined ? n(a['fill-opacity'], 1) : 1;
      curText = {
        t: 'text',
        x: n(a.x) + tx,
        y: n(a.y) + ty,
        size: n(a['font-size'], 15),
        family: /sora/i.test(a['font-family'] || '') ? 'Sora' : 'Inter',
        weight: n(a['font-weight'], 400),
        fill: fill ? fill.hex : C.ink,
        alpha: fill ? fill.alpha * op : op,
        anchor: a['text-anchor'] || 'start',
        s: '',
        chars: '',
      };
    } else if (tag === 'rect') {
      const fill = parseColor(a.fill);
      const stroke = parseColor(a.stroke);
      const op = a.opacity !== undefined ? n(a.opacity, 1) : 1;
      items.push({
        t: 'rect',
        x: n(a.x) + tx,
        y: n(a.y) + ty,
        w: n(a.width),
        h: n(a.height),
        rx: n(a.rx),
        fill: fill ? fill.hex : null,
        alpha: fill ? fill.alpha * op : 1,
        stroke: stroke ? stroke.hex : null,
        sw: n(a['stroke-width'], 1),
      });
    } else if (tag === 'circle') {
      const r = n(a.r);
      const fill = parseColor(a.fill);
      const stroke = parseColor(a.stroke);
      const op = a.opacity !== undefined ? n(a.opacity, 1) : 1;
      items.push({
        t: 'oval',
        x: n(a.cx) + tx - r,
        y: n(a.cy) + ty - r,
        w: r * 2,
        h: r * 2,
        fill: fill ? fill.hex : null,
        alpha: fill ? fill.alpha * op : 1,
        stroke: stroke ? stroke.hex : null,
        sw: n(a['stroke-width'], 1),
      });
    } else if (tag === 'line') {
      const x1 = n(a.x1) + tx, y1 = n(a.y1) + ty, x2 = n(a.x2) + tx, y2 = n(a.y2) + ty;
      const stroke = parseColor(a.stroke) || { hex: C.line, alpha: 1 };
      const sw = n(a['stroke-width'], 1);
      if (Math.abs(y2 - y1) <= Math.abs(x2 - x1)) {
        items.push({ t: 'rect', x: Math.min(x1, x2), y: y1, w: Math.max(0.5, Math.abs(x2 - x1)), h: sw, fill: stroke.hex, alpha: stroke.alpha, rx: 0 });
      } else {
        items.push({ t: 'rect', x: x1, y: Math.min(y1, y2), w: sw, h: Math.max(0.5, Math.abs(y2 - y1)), fill: stroke.hex, alpha: stroke.alpha, rx: 0 });
      }
    }
  }
  return items;
}

/* --------------------------------------------------------------- calques Sketch */

const FONT = {
  Sora: (w) => (w >= 700 ? 'Sora-Bold' : w >= 600 ? 'Sora-SemiBold' : 'Sora-Regular'),
  Inter: (w) => (w >= 700 ? 'Inter-Bold' : w >= 600 ? 'Inter-SemiBold' : w >= 500 ? 'Inter-Medium' : 'Inter-Regular'),
};

/** Largeur estimée : sert uniquement à cadrer le calque texte dans Figma. */
function textWidth(it) {
  return Math.max(12, it.s.length * it.size * (it.family === 'Sora' ? 0.56 : 0.53) + 12);
}

function layerFor(it) {
  if (it.t === 'text') {
    const w = textWidth(it);
    const x = it.anchor === 'middle' ? it.x - w / 2 : (it.anchor === 'end' ? it.x - w : it.x);
    const align = it.anchor === 'middle' ? 2 : (it.anchor === 'end' ? 1 : 0);
    return SW.textLayer({
      name: it.s,
      string: it.s,
      x,
      y: it.y - it.size * 0.84,
      w,
      h: it.size * 1.45,
      fontName: (FONT[it.family] || FONT.Inter)(it.weight),
      fontSize: it.size,
      colorHex: it.fill,
      alpha: it.alpha === undefined ? 1 : it.alpha,
      align,
    });
  }
  if (it.t === 'oval') {
    return SW.ovalLayer({
      name: 'Ellipse',
      x: it.x, y: it.y, w: it.w, h: it.h,
      fillColor: it.fill, fillAlpha: it.alpha === undefined ? 1 : it.alpha,
      strokeColor: it.stroke, strokeWidth: it.sw,
    });
  }
  return SW.rectLayer({
    name: it.rx >= 999 ? 'Pastille' : 'Forme',
    x: it.x, y: it.y, w: it.w, h: it.h, rx: Math.min(it.rx || 0, Math.min(it.w, it.h) / 2),
    fillColor: it.fill, fillAlpha: it.alpha === undefined ? 1 : it.alpha,
    strokeColor: it.stroke, strokeWidth: it.sw,
  });
}

/* ------------------------------------------------------------------- fichier */

async function build(outputFile, options = {}) {
  const GAP = 160;
  let x = 0;
  const artboards = figma.SCREENS.map((screen) => {
    const { w, h, body } = screen.render();
    const layers = [];
    const bg = SW.rectLayer({ name: 'Fond', x: 0, y: 0, w, h, fillColor: C.bg });
    layers.push(bg);

    tokenize(body).forEach((it) => {
      if (it.t === 'text' ? !it.s : !(it.w > 0.4 && it.h > 0.4)) return;
      layers.push(layerFor(it));
    });

    const ab = SW.artboard({ name: screen.name, x, y: 0, w, h, layers });
    x += w + GAP;
    return ab;
  });

  return SW.writeSketch(outputFile, {
    name: 'Fanga School — maquettes',
    artboards,
    preview: options.preview,
  });
}

module.exports = { build, tokenize };
