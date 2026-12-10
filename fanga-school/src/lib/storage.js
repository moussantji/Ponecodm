'use strict';
/**
 * Stockage des fichiers.
 *
 *  - PUBLIC  : storage/public/uploads/…  (images des filières, réalisations, logo)
 *              servi par express.static sous /uploads — SÉPARÉ des données élèves.
 *  - PRIVÉ   : storage/private/applications/…, storage/private/payments/…
 *              JAMAIS servi statiquement. Uniquement accessible via une route
 *              authentifiée (admin) ou via le suivi parent vérifié.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = process.env.STORAGE_DIR
  ? path.resolve(process.env.STORAGE_DIR)
  : path.join(__dirname, '../../storage');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PRIVATE_DIR = path.join(ROOT, 'private');
fs.mkdirSync(PUBLIC_DIR, { recursive: true });
fs.mkdirSync(PRIVATE_DIR, { recursive: true });

const MAX_DOC_BYTES = 8 * 1024 * 1024;      // 8 Mo par document
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;    // 6 Mo par image publique
const DOC_MIMES = ['image/jpeg', 'image/png', 'application/pdf'];
const IMG_MIMES = ['image/jpeg', 'image/png', 'image/webp'];

/** Détection du type réel par signature (pas de confiance au Content-Type). */
function sniff(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) return 'image/png';
  if (buf.slice(0, 4).toString() === '%PDF') return 'application/pdf';
  if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

function extFor(mime) {
  return { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf', 'image/webp': 'webp' }[mime] || 'bin';
}

/**
 * Valide et enregistre un document privé.
 * @returns {{ok:true, relPath:string, mime:string, size:number}|{ok:false,error:string}}
 */
function savePrivateDoc(file, subdir) {
  if (!file || !file.buffer) return { ok: false, error: 'Aucun fichier reçu.' };
  if (file.size > MAX_DOC_BYTES) return { ok: false, error: 'Fichier trop volumineux (maximum 8 Mo).' };
  const mime = sniff(file.buffer);
  if (!mime || !DOC_MIMES.includes(mime)) {
    return { ok: false, error: 'Format non accepté. Utilisez JPG, JPEG, PNG ou PDF.' };
  }
  const rel = path.join(subdir, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${extFor(mime)}`);
  const abs = path.join(PRIVATE_DIR, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, file.buffer, { mode: 0o600 });
  return { ok: true, relPath: rel, mime, size: file.size };
}

/** Valide et enregistre une image publique. */
function savePublicImage(file, subdir = 'plein') {
  if (!file || !file.buffer) return { ok: false, error: 'Aucune image reçue.' };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: 'Image trop volumineuse (maximum 6 Mo).' };
  const mime = sniff(file.buffer);
  if (!mime || !IMG_MIMES.includes(mime)) return { ok: false, error: 'Format non accepté (JPG, PNG ou WEBP).' };
  const rel = path.join(subdir, `${Date.now()}-${crypto.randomBytes(5).toString('hex')}.${extFor(mime)}`);
  const abs = path.join(PUBLIC_DIR, 'uploads', rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, file.buffer);
  return { ok: true, relPath: rel, url: `/uploads/${rel.split(path.sep).join('/')}`, size: file.size };
}

function privatePath(rel) {
  const abs = path.resolve(PRIVATE_DIR, rel || '');
  if (!abs.startsWith(path.resolve(PRIVATE_DIR) + path.sep)) return null; // anti path traversal
  return abs;
}
function deletePrivate(rel) {
  const abs = privatePath(rel);
  if (abs && fs.existsSync(abs)) { try { fs.unlinkSync(abs); } catch { /* ignore */ } }
}
function publicAbs(urlPath) {
  if (!urlPath || !urlPath.startsWith('/uploads/')) return null;
  const rel = urlPath.replace('/uploads/', '');
  const abs = path.resolve(PUBLIC_DIR, 'uploads', rel);
  if (!abs.startsWith(path.resolve(PUBLIC_DIR, 'uploads') + path.sep)) return null;
  return abs;
}
function deletePublic(urlPath) {
  const abs = publicAbs(urlPath);
  if (abs && fs.existsSync(abs)) { try { fs.unlinkSync(abs); } catch { /* ignore */ } }
}

const DOC_LABELS = {
  'image/jpeg': 'JPG', 'image/png': 'PNG', 'application/pdf': 'PDF',
  'image/webp': 'WEBP',
};

module.exports = {
  PUBLIC_DIR, PRIVATE_DIR, MAX_DOC_BYTES, MAX_IMAGE_BYTES, DOC_MIMES, IMG_MIMES,
  sniff, savePrivateDoc, savePublicImage, privatePath, deletePrivate, publicAbs, deletePublic, DOC_LABELS,
};
