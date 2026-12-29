"""Check real touch events at the edges, switching without rebuilding previews."""
from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page = browser.new_page(has_touch=True,is_mobile=True,viewport={'width':390,'height':844})
    page.on('pageerror',lambda e:print(e))
    page.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8060/',wait_until='networkidle')
    print('cards',page.locator('.lut-card').count())
    assert page.locator('.lut-card').count()>=44
    page.evaluate('window.initialCard=document.querySelector(".lut-card")')
    for width in (320,340,360,375,386,390,412,640,801):
        page.set_viewport_size({'width':width,'height':844})
        page.wait_for_timeout(200)
        a=page.locator('.brand').bounding_box()
        b=page.locator('.basket-control').bounding_box()
        print(width,a,b)
        assert b['x']>a['x'] and b['x']+b['width']<=width
        for cam in ['Z30','Z5']:
            el=page.locator('[data-camera='+cam+']')
            box=el.bounding_box()
            assert min(box['width'],box['height'])>=44
            page.touchscreen.tap(box['x']+box['width']/2,box['y']+(4 if cam=='Z5' else box['height']-4))
            assert el.get_attribute('aria-pressed')=='true'
            assert cam in page.locator('.basket-toggle').first.inner_text()
            assert page.evaluate('window.initialCard===document.querySelector(".lut-card")')
    page.fill('#search-input','富士')
    page.wait_for_timeout(500)
    assert page.locator('.lut-card').count()>=7
    assert page.locator('article canvas').first.evaluate("c=>c.getContext('2d').getImageData(1,1,1,1).data[3]") == 255
    browser.close()
