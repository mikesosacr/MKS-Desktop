#!/usr/bin/env python3
"""make_release.py: convierte una carpeta de extension en un paquete de
actualizacion .zip con manifest.json (sha256 por archivo), listo para
subir a ~/update/ del VPS y aplicar con mks_updater.py.

Uso:
  python make_release.py CARPETA_FUENTE --id aero-desktop --version 1.2.0 \
      [--notes notes.json] [--out dist] [--name "Aero Desktop"]

notes.json (opcional):
  {"notes": ["texto..."], "new_features": [{"name": "...", "description": "..."}]}

Reglas (deben coincidir con mks_updater.py del VPS):
  - Extensiones permitidas: .html .css .js .mjs .svg .json .png .jpg .jpeg
    .webp .woff2 .ico .md .txt
  - Rutas relativas seguras (sin .., sin absolutas, sin backslash)
  - Sin enlaces simbolicos
  - Total <= 50 MB
  - version X.Y.Z estrictamente mayor que la instalada
"""
import argparse
import hashlib
import json
import os
import re
import sys
import time
import zipfile

ALLOWED = {'.html', '.css', '.js', '.mjs', '.svg', '.json', '.png', '.jpg',
           '.jpeg', '.webp', '.woff2', '.ico', '.md', '.txt'}
MAX_TOTAL = 50 * 1024 * 1024


def sha(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def safe(p: str) -> bool:
    return bool(p) and not p.startswith('/') and '\\' not in p and '\x00' not in p \
        and all(x not in ('', '.', '..') for x in p.split('/'))


def build(src: str, ext_id: str, version: str, name: str, notes: dict, out: str) -> str:
    src = os.path.abspath(src)
    if not os.path.isdir(src):
        sys.exit(f'no existe la carpeta fuente: {src}')
    if not re.fullmatch(r'\d+\.\d+\.\d+', version):
        sys.exit('version invalida: usa X.Y.Z (ej. 1.2.0)')

    files = []
    total = 0
    for root, dirs, names in os.walk(src):
        dirs[:] = [d for d in dirs if not os.path.islink(os.path.join(root, d))]
        for n in sorted(names):
            full = os.path.join(root, n)
            if os.path.islink(full):
                sys.exit(f'enlace simbolico no permitido: {full}')
            rel = os.path.relpath(full, src).replace(os.sep, '/')
            if not safe(rel):
                sys.exit(f'ruta no permitida: {rel}')
            ext = os.path.splitext(rel)[1].lower()
            if ext and ext not in ALLOWED:
                sys.exit(f'tipo de archivo no permitido: {rel} ({ext})')
            data = open(full, 'rb').read()
            total += len(data)
            if total > MAX_TOTAL:
                sys.exit('el paquete supera los 50 MB')
            files.append({'path': rel, 'sha256': sha(data), 'size': len(data)})
    if not files:
        sys.exit('la carpeta fuente esta vacia')

    manifest = {
        'id': ext_id,
        'name': name,
        'version': version,
        'date': time.strftime('%Y-%m-%d'),
        'host': {'api': 1},
        'notes': notes.get('notes', []),
        'new_features': notes.get('new_features', []),
        'files': sorted(files, key=lambda f: f['path']),
    }

    os.makedirs(out, exist_ok=True)
    zpath = os.path.join(out, f'{ext_id}-{version}.zip')
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('manifest.json', json.dumps(manifest, indent=1, ensure_ascii=False))
        for f in manifest['files']:
            z.write(os.path.join(src, f['path']), f['path'])

    # Autochequeo: el paquete debe pasar la misma inspeccion del updater
    with zipfile.ZipFile(zpath) as z:
        infos = {i.filename: i for i in z.infolist() if not i.is_dir()}
        assert 'manifest.json' in infos
        for n, i in infos.items():
            if n == 'manifest.json':
                continue
            assert safe(n), n
            assert os.path.splitext(n)[1].lower() in ALLOWED, n
            assert (i.external_attr >> 16) & 0o170000 != 0o120000, n
            assert sha(z.read(n)) == next(f['sha256'] for f in manifest['files'] if f['path'] == n), n
    print(f'OK {zpath}')
    print(f'   version={version} archivos={len(files)} total={total/1024:.1f} KB sha256(manifest)={sha(json.dumps(manifest,indent=1,ensure_ascii=False).encode())[:16]}...')
    return zpath


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('--id', default='aero-desktop')
    ap.add_argument('--version', required=True)
    ap.add_argument('--name', default=None)
    ap.add_argument('--notes', default=None, help='JSON con notes/new_features')
    ap.add_argument('--out', default='dist')
    a = ap.parse_args()
    notes = {}
    if a.notes:
        notes = json.load(open(a.notes, encoding='utf-8'))
    name = a.name or a.id
    build(a.src, a.id, a.version, name, notes, a.out)
