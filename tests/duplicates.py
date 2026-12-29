"""Exercise real multipart duplicate checks after publish.py, local Wrangler only."""
from pathlib import Path
import requests
import json

base = 'http://127.0.0.1:8070'
def records():
    return requests.get(base + '/api/luts', timeout=10).json()['userLuts']

items = records()
record = next(x for x in items if x['en']=='Identity')
def get(key):
    resp = requests.get(base + record[key],timeout=30)
    resp.raise_for_status()
    return resp.content

source, l84, yf4 = get('sourceUrl'), get('l84Url'), bytearray(get('yf4Url'))
# A different preview ensures the rejection came from YF4, not the old table check.
meta = dict(zh='另一个名字',en='Renamed',sourceExt='CUBE',tableB64='A'*39304)
def submit(data, code):
    files = {'sourceFile':('renamed.cube',source), 'l84File':('12.L84',l84)}
    if data:
        files['yf4File'] = ('LUT12.YF4', bytes(data))
    res = requests.post(base+'/api/luts',data={'meta':json.dumps(meta)},files=files,timeout=60)
    print(res.status_code,res.text[:120])
    assert res.status_code==code
    if code==409:
        assert 'YF4' in res.json()['error']

submit(None,400)
yf4[48:80] = b'Renamed'.ljust(32,b'\0')
submit(yf4,409)
yf4[16] ^= 1
submit(yf4,409)
yf4[100] |= 4
submit(yf4,400)
assert len(items)==len(records())
