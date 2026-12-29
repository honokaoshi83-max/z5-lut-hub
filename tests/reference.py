"""Generate native reference files or verify real browser downloads."""
import hashlib
import struct
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'vendor/z30'))
import photo_lut as engine

root = Path(sys.argv[1])
root.mkdir(exist_ok=True)
for n, name in [(2,'Identity'), (17,'Warm'), (33,'Mono'), (65,'Color'), (65,'Precise')]:
    cube = root / (name + '.cube')
    native = cube.with_suffix('.native')
    if len(sys.argv) == 2:
        with cube.open('w') as f:
            print('LUT_3D_SIZE', n, file=f)
            for z in range(n):
                for y in range(n):
                    for x in range(n):
                        r,g,b = [i/(n-1) for i in (x,y,z)]
                        rgb = {2:(r,g,b), 17:(min(1,r+.08*g),.95*g+.05*r,.85*b),
                               33:(.3*r+.6*g+.1*b,)*3, 65:(r**.9,g,b**1.1)}[n]
                        print(*(f'{v:.8g}' for v in rgb),file=f)
        start = time.monotonic()
        engine.build_dltp_from_cube_text(cube.read_text(), native, title=name, precise=name=='Precise')
        print(name, time.monotonic()-start)
    path = native if len(sys.argv)==2 else cube.with_suffix('.YF4')
    header, size, table = engine.read_table_file(path)
    assert len(table)==67108864 and hashlib.sha256(table).digest()==header[16:48]
    assert path.stat().st_size==17306112 and struct.unpack_from('<4I',header)==(0x3446595A,5,1024,17305088)
    assert header[48:80].rstrip(b'\0')==name.encode() and not header[100]&4
    for pos, tag in zip((96,240,512,912),(b'MP01',b'HS01',b'RG01',b'YS01')):
        assert header[pos:pos+4]==tag
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    print(name, header[16:48].hex(), digest)
    if n==2:
        assert digest=='3a8515546ed02e636f4c149fde9e6d38a81e950cc0d065bf8a1892c5765948f2'
    assert path.read_bytes()==native.read_bytes()
