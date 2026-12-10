'use strict';
/**
 * Couche base de données.
 *
 * Moteur : SQLite (module natif de Node >= 22, aucune dépendance binaire),
 * fichier unique dans storage/data/ — sauvegarde = copie d'un fichier.
 *
 * L'API est volontairement minimale et *synchrone* (`all`, `one`, `exec`,
 * `tx`), ce qui rend le code des routes lisible et sans « callback ». Pour
 * basculer sur PostgreSQL (charge plus élevée, plusieurs serveurs), il faut
 * passer ces quatre fonctions en asynchrone et adapter les appels : la marche
 * à suivre détaillée est dans docs/INSTALLATION.md §7.
 */
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '../../storage/data');
fs.mkdirSync(DATA_DIR, { recursive: true });

let db;
if (process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith('postgres')) {
  // Garde-fou explicite : mieux vaut échouer au démarrage que servir des données
  // incohérentes. La procédure de migration est documentée.
  throw new Error(
    'DATABASE_URL pointe vers PostgreSQL : ce build utilise SQLite (API synchrone).\n' +
    'Suivez docs/INSTALLATION.md §7 (migration PostgreSQL) puis retirez DATABASE_URL pour utiliser SQLite.'
  );
} else {
  const file = process.env.SQLITE_FILE || path.join(DATA_DIR, 'fanga.db');
  db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
}

const isPg = () => false;

function all(sql, params = []) {
  if (isPg()) return pgAll(sql, params);
  return db.prepare(sql).all(...params);
}
function one(sql, params = []) {
  if (isPg()) return pgAll(sql, params).then((r) => r[0] || null);
  return db.prepare(sql).get(...params) || null;
}
function exec(sql, params = []) {
  if (isPg()) return pgExec(sql, params);
  return db.prepare(sql).run(...params);
}
function query(sql, params = []) {
  return /^\s*(select|with)\b/i.test(sql) ? all(sql, params) : exec(sql, params);
}
/** Transaction : tx(fn) où fn peut appeler all/one/exec synchrones. */
function tx(fn) {
  exec('BEGIN');
  try {
    const out = fn();
    exec('COMMIT');
    return out;
  } catch (e) {
    try { exec('ROLLBACK'); } catch { /* ignored */ }
    throw e;
  }
}
async function pgAll() { throw new Error('PostgreSQL non branché'); }
async function pgExec() { throw new Error('PostgreSQL non branché'); }

/** Helpers de dates / identifiants. */
const now = () => new Date().toISOString();
const uid = () => require('crypto').randomBytes(12).toString('hex');

module.exports = { all, one, exec, query, tx, now, uid, DATA_DIR, raw: db };
