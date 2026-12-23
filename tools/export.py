"""Convert a subset of the local client to a browser-friendly asset bundle."""
from archive import Reader, read, texture, ROOT, DATA, Image, names
import numpy as np
import re, json, base64, io

out=ROOT/"assets"
out.mkdir(exist_ok=True)
models={}
pictures={}

def array(data,fmt="f"):
    return base64.b64encode(np.asarray(data,dtype="<"+fmt).tobytes()).decode()

def picture(key,path):
    if key not in pictures:
        stream=io.BytesIO()
        if path.startswith("tile2d/"):
            b=read(path,"Map",json.loads((ROOT/".work/Map.json").read_text()))
            im=Image.open(io.BytesIO(b[b.index(b"DDS "):]))
        else: im=texture(path)
        im.save(stream,"WEBP",quality=92,method=4)
        pictures[key]="data:image/webp;base64,"+base64.b64encode(stream.getvalue()).decode()
    return key

def skeleton(file):
    r=Reader(read(file))
    bones={}
    for _ in range(r.u()):
        r.ptr+=1
        bone,parent=r.string(),r.string()
        bones[bone]=[parent,[round(x,7) for x in r.unpack("7f")]]
        r.ptr+=56
        for _ in range(r.u()):
            r.string()
    return bones

def clip(file,bones):
    r=Reader(read(file),20)
    r.string()
    duration,_,_,k=r.unpack("4I")
    ticks=r.unpack(f"{k}I")
    tracks={}
    for _ in range(r.u()):
        name=r.string()
        values=r.unpack("%df"%(r.u()*7))
        if name in bones: tracks[name]=values
    return [duration,ticks,array([tracks.get(b,bones[b][1]*k) for b in bones])]

def mesh(file,bones):
    r=Reader(read(file))
    v,s,t=r.unpack("3I")
    r.ptr=72
    name=r.string()
    material=r.string()
    r.ptr=v
    n=r.u()
    stride=44 if (s-v-4)==44*n else 52
    pos=np.ndarray((n,8),dtype="<f4",buffer=r.data,offset=r.ptr,strides=(stride,4)).copy()
    r.ptr=t
    indices=np.array(r.unpack("%dH"%(r.u()*3))).reshape(-1,3)
    a,b,c=pos[indices,:3].transpose(1,0,2)
    face=np.cross(b-a,c-a)
    if (face*pos[indices[:,0],3:6]).sum()<0: indices=indices[:,::-1]
    submesh=dict(v=array(pos),i=array(indices,"u2"))
    r.ptr=s
    jointNames=[r.string() for _ in range(r.u())]
    if jointNames and bones:
        mapping={i:list(bones).index(b) for i,b in enumerate(jointNames)}
        weights=[]
        for _ in range(n):
            j,a,k,b=r.unpack("BHBH")
            weights.append([mapping.get(j,0),mapping.get(k,0),a/(a+b) if a+b else 1])
        submesh["w"]=array(weights)
    return submesh,material,pos[:,:3]

def files(res):
    return [p.decode().replace("\\","/") for p in re.findall(rb"prim[\w \\.-]+?\.b(?:ms|mt|sk|an)",read("res/"+res+".bsr").lower())]

def mob(key,res,actions):
    paths=files(res)
    sk=skeleton(next(n for n in paths if n.endswith(".bsk")))
    bmt=next(n for n in paths if n.endswith(".bmt"))
    tex=re.search(rb"[\w.\\]+\.ddj",read(bmt).lower())[0].decode().replace("\\","/")
    picture(key,tex if tex.startswith("prim/") else bmt.rsplit("/",1)[0]+"/"+tex)
    parts=[mesh(n,sk) for n in paths if n.endswith(".bms")]
    clips={}
    for action in actions:
        anim=next(n for n in paths if n.endswith(action+".ban"))
        clips[action]=clip(anim,sk)
    v=np.concatenate([p[2] for p in parts])
    print(key,len(v),v.min(axis=0),v.max(axis=0),len(sk),[a[0] for a in clips.values()])
    models[key]=dict(parts=[p[0] for p in parts],bones=[[list(sk).index(parent) if parent else -1,rest] for parent,rest in sk.values()], clips=clips)

def actors():
    mob("movoi","mob/europe/movoi",["stand01","run","die"])
    mob("horse","cos/c_horse1",["run"])
    picture("horse2","prim/mtrl/cos/c_horse_2.ddj")
    picture("horse3","prim/mtrl/cos/c_horse_3.ddj")
    mob("tiger","mob/china/tiger",["run"])
    picture("white","prim/mtrl/mob/china/whitetiger.ddj")
    mob("camel","cos/t_camel1",["walk"])
    music=json.loads((ROOT/".work/Music.json").read_text())
    (out/"jangan.ogg").write_bytes(read("jangan_field.ogg","Music",music))
    (out/"movoi.wav").write_bytes(read("prim/snd/eu_mob/eu_movoi_die.wav"))

def scenery():
    for key,name in dict(snow="oakk_snow_sn_00",trail="oakk_snow_sn_02").items():
        picture(key,"tile2d/"+name+".ddj")
    objects=dict(pine="oas_kk_snow_pine02",fir="oas_kk_snow_pine04_01",spruce="oas_kk_snow_pine06_01",
                 lamp="cj_field_lamp",lantern="cj_lamp01",lion="cj_fdlion02_01",
                 rock="stone_field01",tower="cj5_tem_tower",snowman="x_mas_snowman",xmas="x_mas_tree")
    for key,name in objects.items():
        res=names("res/.*/"+name+r"\.bsr$")[0][4:-4]
        paths=files(res)
        materials={}
        for path in paths:
            if not path.endswith(".bmt"):continue
            r=Reader(read(path))
            for _ in range(r.u()):
                mat=r.string()
                r.ptr+=72
                tex=r.string().replace("\\","/")
                r.ptr+=7
                if not tex: continue
                fn=tex if tex.startswith("prim/") else path.rsplit("/",1)[0]+"/"+tex
                if fn not in DATA:
                    fn=next(p for p in DATA if p.endswith("/"+tex.split("/")[-1]))
                materials[mat]=picture(fn.split("/")[-1],fn)
        parts=[]
        positions=[]
        for path in dict.fromkeys(paths):
            if path.endswith(".bms"):
                geo,material,v=mesh(path,None)
                if material not in materials: continue
                geo["map"]=materials[material]
                parts.append(geo)
                positions.append(v)
        vertices=np.concatenate(positions)
        print(key,len(vertices),vertices.min(axis=0),vertices.max(axis=0))
        models[key]=dict(parts=parts,clips={})

if __name__=="__main__":
    actors()
    scenery()
    (out/"models.js").write_text("window.Archive="+json.dumps([models,pictures],separators=(",",":"))+";")
