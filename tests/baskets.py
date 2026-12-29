"""Check two independent baskets on the local Wrangler site after publish.py."""
import zipfile
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

root = Path(sys.argv[1])
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p = b.new_page(viewport={'width':360,'height':810})
    p.on('pageerror',lambda e: print(e))
    p.goto('http://127.0.0.1:8070/',wait_until='networkidle')
    p.screenshot(path='/tmp/newhome.png')
    for width in (360,390,412,768,801,861,1081,1280):
        p.set_viewport_size({'width':width,'height':800})
        assert p.evaluate('document.documentElement.scrollWidth')<=width, width
        assert p.locator('.brand').bounding_box()['x'] < p.locator('.basket-control').bounding_box()['x']
    p.set_viewport_size({'width':360,'height':810})
    p.fill('#search-input','Identity')
    p.click('.basket-toggle')
    assert p.inner_text('#basket-count')=='1'
    p.click('[data-camera=Z30]')
    assert p.inner_text('#basket-count')=='0'
    assert 'Z30' in p.inner_text('.basket-toggle')
    p.click('.open-detail')
    p.select_option('#dm-slot-select','9')
    assert p.inner_text('#dm-slot-select option:checked')=='LUT09.YF4'
    p.click('#dm-basket-btn')
    p.locator('#dm-dl-yf4').scroll_into_view_if_needed()
    p.screenshot(path='/tmp/newdetail.png')
    p.click('#dm-close')
    p.reload(wait_until='networkidle')
    assert p.get_attribute('[data-camera=Z30]','aria-pressed')=='true'
    for model, slot, filename in [('Z30','9','Z30/LUT/LUT09.YF4'),('Z5','1','LUT/1.L84')]:
        p.click('[data-camera='+model+']')
        p.click('#open-basket')
        assert p.input_value('.basket-slot-select')==slot
        if model=='Z30':
            p.wait_for_timeout(400)
            p.screenshot(path='/tmp/newbasket.png')
        with p.expect_download(timeout=60000) as d:
            p.click('#basket-export')
        assert d.value.suggested_filename==model+'-LUT.zip'
        with zipfile.ZipFile(d.value.path()) as z:
            assert z.namelist()==[filename]
            data=z.read(filename)
            print(filename,len(data))
            if model=='Z30':
                assert data==(root/'Identity.native').read_bytes()
            else:
                assert len(data)==4259840
        p.click('#basket-clear')
        p.click('#close-basket')
    b.close()
