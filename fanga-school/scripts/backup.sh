#!/bin/sh
# Sauvegarde Fanga School : base SQLite (copie cohérente) + documents privés + images publiques.
#   scripts/backup.sh /srv/backups/fanga
# À planifier quotidiennement (cron) et à stocker sur un support chiffré :
# storage/private contient des données personnelles d'enfants.
set -eu

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="${1:-$ROOT/../backups}"
DATA_DIR="${DATA_DIR:-$ROOT/storage/data}"
DB="${SQLITE_FILE:-$DATA_DIR/fanga.db}"
STAMP="$(date +%Y-%m-%d_%H%M)"
OUT="$DEST/$STAMP"

mkdir -p "$OUT"

if [ ! -f "$DB" ]; then
  echo "Base introuvable : $DB" >&2
  exit 1
fi

# .backup produit un fichier cohérent même si l'application écrit en parallèle.
if command -v sqlite3 >/dev/null 2>&1; then
  sqlite3 "$DB" ".backup '$OUT/fanga.db'"
else
  # Repli : copie des trois fichiers WAL (serveur arrêté de préférence).
  cp "$DB" "$OUT/fanga.db"
  [ -f "$DB-wal" ] && cp "$DB-wal" "$OUT/fanga.db-wal" || true
  [ -f "$DB-shm" ] && cp "$DB-shm" "$OUT/fanga.db-shm" || true
fi

if [ -d "$ROOT/storage/private" ]; then
  tar -czf "$OUT/private.tar.gz" -C "$ROOT/storage" private
fi
if [ -d "$ROOT/storage/public/uploads" ]; then
  tar -czf "$OUT/uploads.tar.gz" -C "$ROOT/storage/public" uploads
fi

# Chiffrement facultatif (recommandé) : BACKUP_GPG_RECIPIENT=cle@exemple
if [ -n "${BACKUP_GPG_RECIPIENT:-}" ] && command -v gpg >/dev/null 2>&1; then
  for f in "$OUT"/*.tar.gz; do
    [ -f "$f" ] && gpg --yes --encrypt --recipient "$BACKUP_GPG_RECIPIENT" "$f" && rm -f "$f"
  done
fi

# Rétention : 30 jours
find "$DEST" -maxdepth 1 -type d -mtime +30 -exec rm -rf {} +

echo "Sauvegarde terminée : $OUT"
ls -la "$OUT"
