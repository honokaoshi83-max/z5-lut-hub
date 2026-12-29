"""Run against a local static server after reference.py."""
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(sys.argv[1])
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page()
    page.on('pageerror', lambda e: print('page error', e))
    requests = []
    page.on('request', lambda r: requests.append((r.method,r.url)))
    page.goto('http://127.0.0.1:8060/', wait_until='networkidle')
    assert not any('pyodide' in url for _,url in requests)
    page.click('#hero-go-convert')
    page.click('[data-format=yf4]')
    requests.clear()
    for i,name in enumerate(['Identity','Warm','Mono','Color','Precise']):
        page.set_input_files('#z30-file',root/(name+'.cube'))
        slot = ['03','01','09','10','16'][i]
        page.select_option('#z30-slot',slot)
        if i==4:
            page.select_option('#z30-quality','precise')
        start = time.monotonic()
        with page.expect_download(timeout=900000) as event:
            page.click('#z30-run')
            page.wait_for_selector('#z30-cancel',state='hidden',timeout=900000)
            status = page.inner_text('#z30-status')
            print(name, time.monotonic()-start,status)
            assert '已生成' in status
        download = event.value
        assert download.suggested_filename == f'LUT{slot}.YF4'
        target = root/(name+'.YF4')
        download.save_as(target)
        assert target.read_bytes()==target.with_suffix('.native').read_bytes()
    assert all(m=='GET' and '/api/' not in url and url.startswith('http://127.0.0.1:8060/') for m,url in requests),requests
    browser.close()
