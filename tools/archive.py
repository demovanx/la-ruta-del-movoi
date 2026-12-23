"""Inspect the read-only asset directory produced by catalogue.py."""
import io, json, struct, re, sys
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
CLIENT=Path.home()/"Documents/Games/Srl"
DATA=json.loads((ROOT/'.work/Data.json').read_text())
def read(path,archive="Data",index=DATA):
    offset,size=index[path.lower().replace("\\","/")]
    with open(CLIENT/(archive+".pk2"),"rb") as stream:
        stream.seek(offset)
        return stream.read(size)
def texture(path):
    data=read(path)
    return Image.open(io.BytesIO(data[data.index(b'DDS '):]))
def names(pattern, suffix="",table=DATA):
    return [n for n in table if n.endswith(suffix) and re.search(pattern,n)]
class Reader:
    def __init__(self,data,ptr=12):
        self.data=data
        self.ptr=ptr
    def unpack(self,fmt):
        result=struct.unpack_from("<"+fmt,self.data,self.ptr)
        self.ptr+=struct.calcsize("<"+fmt)
        return result
    def u(self):
        return self.unpack("I")[0]
    def string(self):
        return self.unpack("%ds"%self.u())[0].decode("cp949",errors="replace").lower()
if __name__=="__main__":
    for n in names(sys.argv[1],sys.argv[2] if len(sys.argv)>2 else ""):
        print(n, DATA[n][1])
