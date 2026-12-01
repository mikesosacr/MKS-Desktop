#!/usr/bin/env bash

FAILED=0

check() {
  LABEL="$1"
  shift
  printf '\n=== %s ===\n' "$LABEL"
  "$@"
  RESULT=$?
  if [ "$RESULT" -eq 0 ]; then
    printf 'RESULTADO: OK\n'
  else
    printf 'RESULTADO: FALLO (código %s)\n' "$RESULT"
    FAILED=1
  fi
}

check "Servicio API" systemctl is-active --quiet mks-api.service
check "Servicio web" systemctl is-active --quiet mks-desktop.service
check "Salud HTTP" curl --max-time 5 -fsS http://127.0.0.1:8765/api/health
check "Explorador de archivos" curl --max-time 5 -fsS 'http://127.0.0.1:8765/api/files?path=Escritorio'
check "Memoria" curl --max-time 5 -fsS http://127.0.0.1:8765/api/system/memory
check "Disco" curl --max-time 5 -fsS http://127.0.0.1:8765/api/system/disk

printf '\n=== PUERTOS ===\n'
if ss -lnt | grep -E ':(8765|8766)([[:space:]]|$)'; then
  printf 'RESULTADO: OK\n'
else
  printf 'RESULTADO: FALLO; no se detectaron los puertos esperados\n'
  FAILED=1
fi

if [ "$FAILED" -eq 0 ]; then
  printf '\nMKS Desktop superó todas las comprobaciones.\n'
else
  printf '\nATENCION: una o más comprobaciones fallaron.\n'
fi

exit "$FAILED"
