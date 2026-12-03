#!/usr/bin/env python3
"""add_manifest.py — Agrega (o reemplaza) manifest.json a un zip de actualización
para que el mks_updater.py del VPS lo acepte como paquete válido.

Uso:
  python3 add_manifest.py /home/ubuntu/update/mks-desktop.zip --id mks-desktop \
      --version 1.2.2 --name "MKS Desktop"

El script:
  1. Lee todos los archivos del zip (excepto manifest.json si existe).
  2. Calcula sha256 de cada uno.
  3. Genera manifest.json con id, version, name, date, host.api, notes y files.
  4. Lo reempaqueta en el zip (reemplazando cualquier manifest previo).
  5. Valida que el resultado pase la inspección del updater.
"""
import argparse
import hashlib
import json
import os
import sys
import zipfile

ALLOWED = {'.html', '.css', '.js', '.mjs', '.svg', '.json', '.png', '.jpg',
           '.jpeg', '.webp', '.woff2', '.ico', '.md', '.txt', '.toml', '.lock'}


def sha(b):
    return hashlib.sha256(b).hexdigest()


def safe(p):
    return bool(p) and not p.startswith('/') and '\\' not in p and '\x00' not in p \
        and all(x not in ('', '.', '..') for x in p.split('/'))


def add_manifest(zpath, ext_id, version, name, notes=None):
    zpath = os.path.abspath(zpath)
    if not os.path.isfile(zpath):
        sys.exit(f'no existe el zip: {zpath}')

    tmp = zpath + '.tmp'
    files = []
    total = 0

    with zipfile.ZipFile(zpath, 'r') as zin:
        infos = [i for i in zin.infolist() if not i.is_dir()]
        for info in infos:
            rel = info.filename
            if rel == 'manifest.json':
                continue  # se regenera
            if not safe(rel):
                sys.exit(f'ruta no permitida en el zip: {rel}')
            ext = os.path.splitext(rel)[1].lower()
            if ext and ext not in ALLOWED:
                sys.exit(f'tipo de archivo no permitido: {rel} ({ext})')
            data = zin.read(info.filename)
            total += len(data)
            files.append({'path': rel, 'sha256': sha(data), 'size': len(data)})

    if not files:
        sys.exit('el zip no tiene archivos para empaquetar')

    manifest = {
        'id': ext_id,
        'name': name,
        'version': version,
        'date': __import__('time').strftime('%Y-%m-%d'),
        'host': {'api': 1},
        'notes': notes or [],
        'new_features': [],
        'files': sorted(files, key=lambda f: f['path']),
    }

    with zipfile.ZipFile(zpath, 'r') as zin, zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            if item.filename == 'manifest.json':
                continue
            zout.writestr(item, zin.read(item.filename))
        zout.writestr('manifest.json', json.dumps(manifest, indent=1, ensure_ascii=False))

    os.replace(tmp, zpath)

    # Autoverificación: el updater debe aceptar el resultado
    with zipfile.ZipFile(zpath, 'r') as z:
        names = z.namelist()
        if 'manifest.json' not in names:
            sys.exit('error: manifest.json no se escribió')
        m = json.loads(z.read('manifest.json'))
        if m.get('id') != ext_id:
            sys.exit('error: id del manifest no coincide')
        for info in z.infolist():
            if info.is_dir() or info.filename == 'manifest.json':
                continue
            data = z.read(info.filename)
            expected = next(f['sha256'] for f in manifest['files'] if f['path'] == info.filename)
            if sha(data) != expected:
                sys.exit(f'error: hash no coincide para {info.filename}')

    print(f'OK: {zpath}')
    print(f'   id={ext_id} version={version} archivos={len(files)} '
          f'total={total/1024:.1f} KB')
    print('   listo para: python3 mks_updater.py install mks-desktop.zip')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('zip')
    ap.add_argument('--id', default='mks-desktop')
    ap.add_argument('--version', required=True)
    ap.add_argument('--name', default='MKS Desktop')
    ap.add_argument('--notes', default=None)
    a = ap.parse_args()
    notes = [a.notes] if a.notes else []
    add_manifest(a.zip, a.id, a.version, a.name, notes)
