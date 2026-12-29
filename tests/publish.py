"""Run once on an empty local Wrangler D1/R2 sandbox. Never send test posts to production."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
import hashlib

root = Path(sys.argv[1])
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    p = b.new_page()
    p.on('pageerror', lambda e: print('error',e))
    p.goto('http://127.0.0.1:8070/', wait_until='networkidle')
    assert p.evaluate('Z5Storage.LocalDB.isCloudOnline()')
    p.click('#hero-publish')
    p.set_input_files('#conv-file-input','assets/cubes/1-FILM.cube')
    p.wait_for_function("document.querySelector('#conv-error').innerText.includes('重复')")
    assert p.is_disabled('#btn-conv-submit')
    p.set_input_files('#conv-file-input',root/'Identity.cube')
    p.wait_for_selector('#btn-conv-submit:enabled')
    p.fill('#f-zh','测试')
    p.fill('#f-en','Identity')
    p.click('#btn-conv-submit')
    p.click('#publish-cancel')
    p.wait_for_selector('#btn-conv-submit:enabled')
    assert '取消' in p.inner_text('#conv-error')
    with p.expect_response(lambda r: r.request.method=='POST' and r.url.endswith('/api/luts'),timeout=300000) as event:
        p.click('#btn-conv-submit')
    print('post',event.value.status)
    assert event.value.status==201
    p.wait_for_selector('#view-gallery.active')
    p.reload(wait_until='networkidle')
    p.fill('#search-input','Identity')
    assert p.locator('.lut-card').count()==1
    p.click('.open-detail')
    p.select_option('#dm-slot-select','6')
    for kind,name in [('yf4','LUT06.YF4'),('l84','6.L84'),('src','Identity.cube')]:
        with p.expect_download(timeout=60000) as d:
            p.click('#dm-dl-'+kind)
        assert d.value.suggested_filename == name
        data = d.value.path().read_bytes()
        print(name,len(data),hashlib.sha256(data).hexdigest())
        if kind=='l84':
            assert len(data)==4259840 and data[65520:65524]==b'Z84A'
        else:
            assert data==(root/('Identity.native' if kind=='yf4' else name)).read_bytes()
    b.close()
