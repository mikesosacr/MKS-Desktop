#!/usr/bin/env bash
# Instalador nativo de MKS Desktop para Ubuntu.
# No utiliza Docker ni modifica otros proyectos.

set -o pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_USER="${SUDO_USER:-ubuntu}"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="/home/ubuntu/mks-backups/install-$STAMP"

if [ "$EUID" -ne 0 ]; then
  if command -v sudo >/dev/null 2>&1; then
    exec sudo -E bash "$0" "$@"
  fi
  printf 'ERROR: se requiere acceso administrativo.\n'
  exit 2
fi

if [ "$APP_USER" != "ubuntu" ] || ! id ubuntu >/dev/null 2>&1; then
  printf 'ERROR: esta versión está preparada para el usuario ubuntu.\n'
  printf 'No se han modificado archivos ni servicios.\n'
  exit 2
fi

for f in index.html mks_web.py Cargo.toml Cargo.lock src/main.rs \
         deploy/mks-api.service deploy/mks-desktop.service icons/mks-aero/folder.svg; do
  if [ ! -f "$REPO_DIR/$f" ]; then
    printf 'ERROR: falta el archivo requerido: %s\n' "$f"
    exit 2
  fi
done

for cmd in systemctl python3 cargo curl runuser install; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    printf 'ERROR: falta la herramienta requerida: %s\n' "$cmd"
    exit 2
  fi
done

printf '\n=== COMPILANDO ANTES DE MODIFICAR LA INSTALACION ===\n'
runuser -u ubuntu -- cargo build --release --locked \
  --manifest-path "$REPO_DIR/Cargo.toml"
BUILD_RESULT=$?
if [ "$BUILD_RESULT" -ne 0 ]; then
  printf 'ERROR: compilación fallida. La instalación activa no se ha cambiado.\n'
  exit 2
fi

printf '\n=== RESPALDANDO ARCHIVOS EXISTENTES ===\n'
mkdir -p "$BACKUP_DIR"
for f in /home/ubuntu/mks-desktop/index.html \
         /home/ubuntu/mks-desktop/mks_web.py \
         /home/ubuntu/mks-api/Cargo.toml \
         /home/ubuntu/mks-api/Cargo.lock \
         /home/ubuntu/mks-api/src/main.rs \
         /home/ubuntu/mks-api/target/release/mks-api \
         /etc/systemd/system/mks-api.service \
         /etc/systemd/system/mks-desktop.service; do
  if [ -f "$f" ]; then
    DEST="$BACKUP_DIR$f"
    mkdir -p "$(dirname "$DEST")"
    cp -a "$f" "$DEST"
  fi
done
printf 'Respaldo creado: %s\n' "$BACKUP_DIR"

printf '\n=== PREPARANDO CARPETAS SIN BORRAR DATOS ===\n'
mkdir -p /home/ubuntu/mks-desktop
mkdir -p /home/ubuntu/mks-api/src
mkdir -p /home/ubuntu/mks-api/target/release
mkdir -p /home/ubuntu/mks-files/Escritorio
mkdir -p /home/ubuntu/mks-files/Documentos
mkdir -p /home/ubuntu/mks-files/Descargas
mkdir -p /home/ubuntu/mks-files/Imágenes
mkdir -p /home/ubuntu/mks-files/Música
mkdir -p /home/ubuntu/mks-files/Vídeos

printf '\n=== INSTALANDO ARCHIVOS WEB Y API ===\n'
install -o ubuntu -g ubuntu -m 0644 \
  "$REPO_DIR/index.html" /home/ubuntu/mks-desktop/index.html
install -o ubuntu -g ubuntu -m 0644 \
  "$REPO_DIR/mks_web.py" /home/ubuntu/mks-desktop/mks_web.py
install -d -o ubuntu -g ubuntu -m 0755 /home/ubuntu/mks-desktop/icons
cp -a "$REPO_DIR/icons/." /home/ubuntu/mks-desktop/icons/
chown -R ubuntu:ubuntu /home/ubuntu/mks-desktop/icons
find /home/ubuntu/mks-desktop/icons -type d -exec chmod 0755 {} +
find /home/ubuntu/mks-desktop/icons -type f -exec chmod 0644 {} +
install -o ubuntu -g ubuntu -m 0644 \
  "$REPO_DIR/Cargo.toml" /home/ubuntu/mks-api/Cargo.toml
install -o ubuntu -g ubuntu -m 0644 \
  "$REPO_DIR/Cargo.lock" /home/ubuntu/mks-api/Cargo.lock
install -o ubuntu -g ubuntu -m 0644 \
  "$REPO_DIR/src/main.rs" /home/ubuntu/mks-api/src/main.rs
install -o ubuntu -g ubuntu -m 0755 \
  "$REPO_DIR/target/release/mks-api" \
  /home/ubuntu/mks-api/target/release/mks-api

printf '\n=== INSTALANDO UNIDADES SYSTEMD ===\n'
install -m 0644 "$REPO_DIR/deploy/mks-api.service" \
  /etc/systemd/system/mks-api.service
install -m 0644 "$REPO_DIR/deploy/mks-desktop.service" \
  /etc/systemd/system/mks-desktop.service

systemctl daemon-reload
systemctl enable mks-api.service mks-desktop.service

printf '\n=== REINICIANDO SERVICIOS MKS ===\n'
systemctl restart mks-api.service
API_RESULT=$?
if [ "$API_RESULT" -ne 0 ]; then
  printf 'ERROR: no se pudo reiniciar la API. Respaldo: %s\n' "$BACKUP_DIR"
  exit 2
fi

sleep 2
systemctl restart mks-desktop.service
WEB_RESULT=$?
sleep 2

printf '\n=== COMPROBACION FINAL ===\n'
systemctl --no-pager --full status mks-api.service mks-desktop.service
STATUS_RESULT=$?

printf '\n=== PRUEBAS HTTP ===\n'
curl --max-time 5 -fsS http://127.0.0.1:8765/ -o /dev/null
WEB_HTTP_RESULT=$?
if [ "$WEB_HTTP_RESULT" -eq 0 ]; then
  printf 'Web principal: OK\n'
else
  printf 'Web principal: FALLO\n'
fi

curl --max-time 5 -fsS http://127.0.0.1:8766/api/health -o /dev/null
API_HTTP_RESULT=$?
if [ "$API_HTTP_RESULT" -eq 0 ]; then
  printf 'Salud API local: OK\\n'
else
  printf 'Salud API local: FALLO\\n'
fi

curl --max-time 5 -fsS http://127.0.0.1:8765/auth/session -o /dev/null
SESSION_HTTP_RESULT=$?
if [ "$SESSION_HTTP_RESULT" -eq 0 ]; then
  printf 'Sesion web: OK\\n'
else
  printf 'Sesion web: FALLO\\n'
fi

curl --max-time 5 -fsS http://127.0.0.1:8765/icons/mks-aero/folder.svg -o /dev/null
ICONS_HTTP_RESULT=$?
if [ "$ICONS_HTTP_RESULT" -eq 0 ]; then
  printf 'Iconos Aero: OK\\n'
else
  printf 'Iconos Aero: FALLO\\n'
fi
FILES_HTTP_RESULT=$SESSION_HTTP_RESULT

printf '\nRespaldo: %s\n' "$BACKUP_DIR"

if [ "$API_RESULT" -ne 0 ] || [ "$WEB_RESULT" -ne 0 ] ||
   [ "$STATUS_RESULT" -ne 0 ] || [ "$WEB_HTTP_RESULT" -ne 0 ] ||
   [ "$API_HTTP_RESULT" -ne 0 ] || [ "$SESSION_HTTP_RESULT" -ne 0 ] ||
   [ "$ICONS_HTTP_RESULT" -ne 0 ]; then
  printf 'ERROR: la instalación no superó todas las comprobaciones.\n'
  printf 'El respaldo se conserva en: %s\n' "$BACKUP_DIR"
  exit 2
fi

printf 'OK: servicios y endpoints principales responden correctamente.\n'
