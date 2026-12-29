"""Local gallery, Z5 export, mobile layout and Z30 failures. Never target production."""
from pathlib import Path
import sys
import zipfile
from playwright.sync_api import sync_playwright

root = Path(sys.argv[1])
def download(button):
    with page.expect_download(timeout=90000) as event:
        page.locator(button).first.click()
    return event.value

def check_l84(data):
    assert len(data)==4259840 and data[65520:65524] in (b'Z84A', b'Z8NU')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page = browser.new_page()
    page.on('pageerror', lambda e: print('page error',e))
    page.goto('http://127.0.0.1:8060/', wait_until='networkidle')
    cards = page.locator('.lut-card')
    print('cards',cards.count())
    assert cards.count()==10
    page.fill('#search-input',page.locator('.card-title').first.inner_text())
    assert cards.count()==1
    page.fill('#search-input','')
    page.locator('.cat-pill').nth(1).click()
    assert cards.count()<10
    page.locator('.cat-pill').first.click()
    page.locator('.like-btn').first.click()
    page.wait_for_selector('.liked')
    canvas = cards.first.locator('canvas')
    canvas.hover()
    graded = canvas.evaluate('c=>c.toDataURL()')
    page.mouse.down()
    page.wait_for_timeout(300)
    assert graded!=canvas.evaluate('c=>c.toDataURL()')
    page.mouse.up()
    assert graded==canvas.evaluate('c=>c.toDataURL()')
    page.locator('.basket-toggle').first.click()
    page.locator('.open-detail').first.click()
    data = download('#dm-dl-l84').path().read_bytes()
    check_l84(data)
    page.click('#dm-close')
    page.click('#open-basket')
    with zipfile.ZipFile(download('#basket-export').path()) as archive:
        print(archive.namelist())
        assert archive.read('LUT/1.L84')==data
    page.reload(wait_until='networkidle')
    page.click('#hero-go-convert')
    page.click('[data-mode=local]')
    page.set_input_files('#conv-file-input',root/'Warm.cube')
    page.fill('#f-en','Warm')
    z5 = download('#btn-conv-submit')
    assert z5.suggested_filename=='11.L84'
    check_l84(z5.path().read_bytes())
    print('Z5 passed')
    page.click('[data-view=z30]')
    for width in [360,390,412,641,801,861,1081,1280]:
        page.set_viewport_size({'width':width,'height':850})
        print(width, page.evaluate('document.documentElement.scrollWidth'))
        assert page.evaluate('document.documentElement.scrollWidth')<=width
        assert page.locator('.nav-tab').evaluate_all('els=>els.every(e=>e.scrollWidth<=e.clientWidth)')
    downloads = []
    page.on('download',lambda d:downloads.append(d))
    def submit(content):
        page.set_input_files('#z30-file',dict(name='test.cube',mimeType='text/plain',buffer=content))
        page.click('#z30-run')
        page.wait_for_selector('#z30-status.field-error')
        print(page.inner_text('#z30-status'))
        assert not downloads
    valid = (root/'Identity.cube').read_bytes()
    page.set_input_files('#z30-file',root/'Identity.cube')
    page.fill('#z30-title','中文')
    page.click('#z30-run')
    assert 'ASCII' in page.inner_text('#z30-status')
    page.fill('#z30-title','Identity')
    page.click('#z30-run')
    page.click('#z30-cancel')
    assert '取消' in page.inner_text('#z30-status')
    page.route('**/pyodide.js', lambda route: route.abort())
    submit(valid)
    assert '加载失败' in page.inner_text('#z30-status')
    page.unroute('**/pyodide.js')
    for bad in [b'\xff',valid[:-7], valid+b'0 0 0', valid.replace(b'0 0 0',b'NaN 0 0'),
                b'DOMAIN_MIN -1 0 0\n'+valid,b'LUT_1D_SIZE 2\n'+valid]:
        submit(bad)
    browser.close()
