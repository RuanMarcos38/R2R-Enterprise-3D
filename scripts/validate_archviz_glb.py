#!/usr/bin/env python3
"""Validate an exported GLB before publishing it as the office's 360-degree mesh.

The image-to-3D output is NOT guaranteed to match unseen rooms or facades;
this checks only the archive's structure and basic mesh presence.
"""
from pathlib import Path
import json,struct,sys
p=Path(sys.argv[1])
raw=p.read_bytes()
if len(raw)<32 or len(raw)>95_000_000:
    raise SystemExit(f"Invalid model size: {len(raw)} bytes")
magic,version,size=struct.unpack_from("<4sII",raw)
if magic!=b"glTF" or version!=2 or size!=len(raw):
    raise SystemExit("Invalid GLB header")
at=12
data=None
while at+8<=len(raw):
    ln,kind=struct.unpack_from("<I4s",raw,at)
    at+=8
    if ln<0 or at+ln>len(raw):raise SystemExit("Invalid GLB chunk length")
    if kind==b"JSON":
        data=json.loads(raw[at:at+ln].decode("utf-8"))
    at+=ln
if data is None or at!=len(raw):
    raise SystemExit("Missing GLB JSON chunk")
meshes=data.get("meshes",[])
if not meshes or not any(m.get("primitives") for m in meshes):
    raise SystemExit("GLB has no visible mesh primitives")
accessors=data.get("accessors",[])
counts=[v.get("count",0) for v in accessors if v.get("type")=="VEC3"]
if max(counts,default=0)<300:
    raise SystemExit("GLB seems too simple to represent the office building")
materials=len(data.get("materials",[]))
images=len(data.get("images",[]))
print(f"GLB valid: {len(raw):,} bytes; {len(meshes)} meshes; {materials} materials; {images} images")
if materials<1 or images<1:
    raise SystemExit("GLB has no texture materials; not suitable for ArchViz")
