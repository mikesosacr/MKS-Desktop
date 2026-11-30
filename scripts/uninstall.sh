#!/usr/bin/env bash
# Retira los servicios de MKS. Conserva código, datos y respaldos.

if [ "$EUID" -ne 0 ]; then
  if command -v sudo >/dev/null 2>&1; then
    exec sudo -E bash "$0" "$@"
  fi
  printf 'ERROR: se requiere sudo.\n'
  exit 2
fi

printf 'Se detendrán y deshabilitarán únicamente los servicios de MKS.\n'
printf 'El código, /home/ubuntu/mks-files y los respaldos se conservarán.\n'

systemctl disable --now mks-desktop.service mks-api.service
rm -f /etc/systemd/system/mks-desktop.service
rm -f /etc/systemd/system/mks-api.service
systemctl daemon-reload
systemctl reset-failed mks-desktop.service mks-api.service

printf 'Servicios retirados. Código, biblioteca y respaldos conservados.\n'
