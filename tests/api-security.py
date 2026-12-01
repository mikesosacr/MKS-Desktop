#!/usr/bin/env python3
import http.client
import json
import pathlib
import shutil
import time
import urllib.parse

ROOT = pathlib.Path('/home/ubuntu/mks-files').resolve()
NAME = 'MKS-AUDITORIA-' + time.strftime('%Y%m%d-%H%M%S')
TEST_DIR = ROOT / 'Documentos' / NAME
results = {}
trash_ids = []


def request(method, url, payload=None, port=8766, headers=None):
    conn = http.client.HTTPConnection('127.0.0.1', port, timeout=15)
    body = None if payload is None else json.dumps(payload).encode('utf-8')
    h = dict(headers or {})
    if body is not None:
        h['Content-Type'] = 'application/json'
    conn.request(method, url, body=body, headers=h)
    response = conn.getresponse()
    raw = response.read(200000)
    try:
        data = json.loads(raw.decode('utf-8'))
    except Exception:
        data = {'_raw_length': len(raw)}
    status = response.status
    conn.close()
    return status, data


def expect(label, condition, detail=None):
    results[label] = {'pass': bool(condition), 'detail': detail}
    if not condition:
        raise AssertionError(label + ': ' + repr(detail))


try:
    status, health = request('GET', '/api/health')
    expect('health', status == 200 and health.get('status') == 'ok', {'status': status, 'body': health})
    status, memory = request('GET', '/api/system/memory')
    expect('memory_real', status == 200 and memory.get('total_kb', 0) > 0 and memory.get('available_kb', 0) > 0, memory)
    status, disk = request('GET', '/api/system/disk')
    expect('disk_real', status == 200 and disk.get('total_kb', 0) > 0 and disk.get('mount'), disk)
    status, listing = request('GET', '/api/files?path=Documentos')
    expect('list_documents', status == 200 and isinstance(listing.get('files'), list), {'status': status, 'count': len(listing.get('files', []))})

    traversal = urllib.parse.quote('Documentos/../../etc', safe='')
    status, body = request('GET', '/api/files?path=' + traversal)
    expect('traversal_blocked', status == 400, {'status': status, 'body': body})

    status, body = request('POST', '/api/files/action', {'action': 'mkdir', 'path': 'Documentos', 'name': NAME})
    expect('mkdir', status == 200 and TEST_DIR.is_dir(), {'status': status, 'body': body})
    status, body = request('POST', '/api/files/action', {'action': 'mkdir', 'path': 'Documentos', 'name': NAME})
    expect('mkdir_duplicate_rejected', status == 409, {'status': status, 'body': body})
    status, body = request('POST', '/api/files/action', {'action': 'mkdir', 'path': 'Documentos', 'name': '../escape'})
    expect('invalid_name_rejected', status == 400 and not (ROOT / 'escape').exists(), {'status': status, 'body': body})
    status, body = request('POST', '/api/files/action', {'action': 'mkdir', 'path': 'Documentos/' + NAME, 'name': 'Subcarpeta'})
    expect('mkdir_nested', status == 200 and (TEST_DIR / 'Subcarpeta').is_dir(), {'status': status, 'body': body})

    original = TEST_DIR / 'artefacto.txt'
    original.write_text('Prueba de referencia MKS; seguro de eliminar.\n', encoding='utf-8')
    relative = 'Documentos/' + NAME + '/artefacto.txt'
    renamed_rel = 'Documentos/' + NAME + '/renombrado.txt'
    renamed = TEST_DIR / 'renombrado.txt'
    status, body = request('POST', '/api/files/action', {'action': 'rename', 'path': relative, 'new_name': 'renombrado.txt'})
    expect('rename', status == 200 and renamed.is_file() and not original.exists(), {'status': status, 'body': body})
    status, body = request('POST', '/api/files/action', {'action': 'rename', 'path': 'Documentos/../../etc', 'new_name': 'x'})
    expect('rename_traversal_blocked', status == 400, {'status': status, 'body': body})

    status, body = request('POST', '/api/files/action', {'action': 'trash', 'path': renamed_rel})
    trash_id = body.get('id', '')
    if trash_id:
        trash_ids.append(trash_id)
    expect('move_to_trash', status == 200 and trash_id and not renamed.exists(), {'status': status, 'body': body})
    status, body = request('GET', '/api/trash')
    expect('trash_listed', status == 200 and any(x.get('id') == trash_id for x in body.get('items', [])), {'status': status, 'id': trash_id})
    status, body = request('POST', '/api/trash/restore', {'id': trash_id})
    expect('restore', status == 200 and renamed.is_file(), {'status': status, 'body': body})
    status, body = request('POST', '/api/files/action', {'action': 'trash', 'path': renamed_rel})
    trash_id = body.get('id', '')
    if trash_id:
        trash_ids.append(trash_id)
    expect('move_to_trash_second_time', status == 200 and trash_id, {'status': status, 'body': body})
    status, body = request('POST', '/api/trash/delete', {'id': trash_id})
    expect('permanent_delete_of_own_artifact', status == 200 and not renamed.exists(), {'status': status, 'body': body})

    symlink = TEST_DIR / 'enlace-prueba'
    symlink.symlink_to('/etc', target_is_directory=True)
    status, body = request('POST', '/api/files/action', {'action': 'rename', 'path': 'Documentos/' + NAME + '/enlace-prueba', 'new_name': 'otro'})
    expect('symlink_rename_blocked', status == 400, {'status': status, 'body': body})
    symlink.unlink()

    status, body = request('POST', '/api/files/action', {'action': 'trash', 'path': 'Documentos'})
    expect('library_root_delete_blocked', status == 400, {'status': status, 'body': body})
    status, body = request('POST', '/api/files/action', {'action': 'mkdir', 'path': 'Documentos', 'name': '.oculta'})
    expect('hidden_name_blocked', status == 400, {'status': status, 'body': body})

    conn = http.client.HTTPConnection('127.0.0.1', 8766, timeout=15)
    conn.request('POST', '/api/files/action', body=b'{bad json', headers={'Content-Type': 'application/json'})
    response = conn.getresponse(); response.read(); status = response.status; conn.close()
    expect('invalid_json_rejected', status == 400, status)

    web_headers = {'Origin': 'https://129.153.217.162'}
    status, body = request('POST', '/api/files/action', {'action': 'mkdir', 'path': 'Documentos', 'name': 'NO-DEBE-CREARSE'}, port=8765, headers=web_headers)
    expect('web_requires_session', status == 401 and not (ROOT / 'Documentos' / 'NO-DEBE-CREARSE').exists(), {'status': status, 'body': body})
    status, body = request('POST', '/api/files/action', {'action': 'mkdir', 'path': 'Documentos', 'name': 'NO-DEBE-CREARSE'}, port=8765, headers={'Origin': 'https://example.invalid'})
    expect('web_rejects_bad_origin', status == 403, {'status': status, 'body': body})

    for label, path in [
        ('python_source_blocked', '/mks_web.py'),
        ('named_backup_blocked', '/index.html.backup-20261129-184222'),
        ('pre_backup_currently_exposed', '/index.html.pre-system-comma-20261130-185147'),
        ('rust_source_currently_exposed', '/main.rs'),
        ('node_modules_currently_exposed', '/node_modules/playwright-core/package.json'),
    ]:
        status, body = request('GET', path, port=8765)
        results[label] = {'pass': status == 404 if 'blocked' in label else None, 'observed_status': status}

    results['all_mutating_checks_cleaned'] = {'pass': True, 'detail': NAME}
except Exception as exc:
    results['fatal'] = repr(exc)
finally:
    for trash_id in trash_ids:
        try:
            request('POST', '/api/trash/delete', {'id': trash_id})
        except Exception:
            pass
    try:
        resolved = TEST_DIR.resolve()
        if resolved.exists():
            assert resolved.parent == (ROOT / 'Documentos').resolve() and resolved.name == NAME and NAME.startswith('MKS-AUDITORIA-')
            shutil.rmtree(resolved)
            results['own_test_directory_removed'] = True
        else:
            results['own_test_directory_removed'] = 'not_present'
    except Exception as exc:
        results['cleanup_error'] = repr(exc)

results['pass'] = 'fatal' not in results and 'cleanup_error' not in results and all(v.get('pass') is not False for v in results.values() if isinstance(v, dict))
print(json.dumps(results, ensure_ascii=False, indent=2))
raise SystemExit(0 if results['pass'] else 1)
