#!/usr/bin/env sh
# Skrypt codziennej kopii zapasowej bazy danych PostgreSQL (Wymaganie WN-02)
set -eu

BACKUP_DIR="${BACKUP_DIR:-./backups}"
CONTAINER_NAME="${CONTAINER_NAME:-wypozyczalnia-postgres}"
DB_USER="${DB_USER:-wypozyczalnia}"
DB_NAME="${DB_NAME:-wypozyczalnia}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

mkdir -p "$BACKUP_DIR"
TIMESTAMP=$(date +"%Y-%m-%d_%H-%M-%S")
OUT_FILE="$BACKUP_DIR/wypozyczalnia_${TIMESTAMP}.sql.gz"

echo "[WN-02] Tworzenie kopii zapasowej bazy $DB_NAME -> $OUT_FILE"
docker exec "$CONTAINER_NAME" pg_dump -U "$DB_USER" -d "$DB_NAME" --clean --if-exists | gzip > "$OUT_FILE"

echo "[WN-02] Usuwanie kopii starszych niz $RETENTION_DAYS dni..."
find "$BACKUP_DIR" -name "wypozyczalnia_*.sql.gz" -type f -mtime +"$RETENTION_DAYS" -delete

echo "[WN-02] Kopia zapasowa zakonczona sukcesem: $OUT_FILE"
