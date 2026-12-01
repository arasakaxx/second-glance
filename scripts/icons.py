"""Draw the two-lens app mark with a supersampled raster, using only the stdlib."""
import math
import struct
import zlib
from pathlib import Path

def color(x,y):
    ink=(32,48,72)
    for center in (.33,.67):
        d=math.hypot((x-center)/.183,(y-.5)/.185)
        if d<1:
            if d>.79 or math.hypot((x-center-.036)/.044,(y-.48)/.056)<1:
                return ink
            return (246,201,103)
    return (232,237,248)

def chunk(kind,data):
    return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data))
for size,name in [(192,'icon.png'),(512,'icon-512.png')]:
    pixels=bytearray()
    for y in range(size):
        pixels.append(0)
        for x in range(size):
            cs=[color((x+dx)/size,(y+dy)/size) for dx in (.25,.75) for dy in (.25,.75)]
            pixels.extend(sum(c[i] for c in cs)//4 for i in range(3))
    header=struct.pack('>IIBBBBB',size,size,8,2,0,0,0)
    (Path(__file__).resolve().parents[1]/'app'/name).write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',header)+chunk(b'IDAT',zlib.compress(pixels,9))+chunk(b'IEND',b''))
