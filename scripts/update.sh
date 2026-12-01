#!/usr/bin/env bash
# Actualiza usando el mismo procedimiento respaldado que la instalación.
set -o pipefail
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
bash "$REPO_DIR/scripts/install.sh"
