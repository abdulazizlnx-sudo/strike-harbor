#!/usr/bin/env python3
"""Build fishing-battle.html single file, no blob/module (WhatsApp-safe).
Assets: Poly Haven CC0 buoy (gltf->glb, textures downscaled),
Mint CC0 boats/fish, Polyy CC0 fish, Vinish CC BY fish. JS bundled classic IIFE via esbuild."""
import base64, gzip, io, json, pathlib, shutil, struct, subprocess
from PIL import Image

ROOT = pathlib.Path(__file__).parent
SRC_ASSETS = pathlib.Path.home() / 'workspace/game-assets-realistic/fishing'
LIB = pathlib.Path.home() / 'workspace/submarine-treasure/lib'
BUILD = pathlib.Path('/tmp/fishing-build')
shutil.rmtree(BUILD, ignore_errors=True)
(BUILD / 'lib/loaders').mkdir(parents=True)
(BUILD / 'lib/utils').mkdir(parents=True)

def shrink_image(data, max_px, quality=80):
    try:
        im = Image.open(io.BytesIO(data)).convert('RGB')
    except Exception:
        return data
    if max(im.size) > max_px:
        im.thumbnail((max_px, max_px), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'WEBP', quality=quality, method=6)
    return buf.getvalue()

# Base85 payload encoding (5 chars / 4 bytes vs base64's 4/3): saves ~6%
# of the embedded GLB+audio payload, funding the larger fish/boat atlases.
# Alphabet excludes quote/backslash/</>/& so it is safe inside a <script>
# string literal (no </script> or <!-- sequence can occur).
B85 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%()*+,-./:;=?@^_{|}~'
assert len(B85) == 85
def b85encode(data):
    out = []
    for i in range(0, len(data), 4):
        chunk = data[i:i+4]
        val = int.from_bytes(chunk.ljust(4, b'\0'), 'big')
        chars = []
        for _ in range(5):
            chars.append(B85[val % 85]); val //= 85
        out.append(''.join(reversed(chars))[:len(chunk)+1])
    return ''.join(out)

def pack_glb(gltf, blob):
    js = json.dumps(gltf, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    blob = bytes(blob); blob += b'\0' * ((4 - len(blob) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    return (struct.pack('<III', 0x46546C67, 2, total)
            + struct.pack('<II', len(js), 0x4E4F534A) + js
            + struct.pack('<II', len(blob), 0x004E4942) + blob)

def recolor_lewis(data):
    """Neutral detail map for Lewis: outfit colours come from COLOR_0 vertex
    colours (see lewis_vertex_colors), texture keeps folds/face features."""
    import numpy as np
    im = Image.open(io.BytesIO(data)).convert('RGB')
    rgb = np.asarray(im).astype(float)
    lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    neutral = 188 + 67 * (lum / 255) ** 0.7
    out = 0.72 * neutral[..., None] * np.array([1.02, 0.99, 0.94]) \
        + 0.28 * np.clip(rgb * 1.7, 0, 255)
    buf = io.BytesIO()
    Image.fromarray(np.clip(out, 0, 255).astype('uint8')).save(buf, 'PNG')
    return buf.getvalue()

def lewis_vertex_colors(pos, hair):
    """Sample-3 outfit painted per-vertex from bind-pose position (cm):
    cream safari shirt, brown fishing vest (front sides + back), khaki
    pants, brown boots, light-tan skin, brown hair."""
    import numpy as np
    x, y, z = pos[:, 0], pos[:, 1], pos[:, 2]
    skin = np.array([0.99, 0.72, 0.48]); cream = np.array([1.0, 0.93, 0.76])
    vest = np.array([0.57, 0.33, 0.14]); khaki = np.array([0.80, 0.62, 0.36])
    boot = np.array([0.44, 0.30, 0.19]); hair_c = np.array([0.32, 0.21, 0.14])
    belt = np.array([0.40, 0.27, 0.16])
    col = np.tile(skin, (len(pos), 1))
    def blend(mask, target, w=1.0):
        col[mask] = col[mask] * (1 - w) + target * w
    def ramp(v, a, b):
        return np.clip((v - a) / (b - a), 0, 1)
    # legs + boots
    blend(y < 100, khaki)
    blend(y < 13, boot)
    # torso: cream shirt, brown vest panels
    torso = (y >= 100) & (y < 152) & (np.abs(x) < 26)
    blend(torso, cream)
    front_vest = torso & (z > 1) & (np.abs(x) > 7.5) & (y > 103)
    blend(front_vest, vest, 0.92)
    blend(torso & (z <= 1) & (y > 103), vest, 0.92)      # vest back + sides
    blend(torso & (y <= 103), belt)                       # belt line
    # arms: cream sleeves up top, bare light-tan forearms/hands
    arms = np.abs(x) >= 24
    sleeve_w = ramp(y, 122, 134)
    col[arms] = skin * (1 - sleeve_w[arms, None]) + cream * sleeve_w[arms, None]
    blend(arms & (y > 140), cream)                        # shoulders
    # head/neck skin, hair primitive brown
    blend(y >= 148, skin)
    if hair:
        col[:] = hair_c
    return (np.clip(col, 0, 1) * 255).astype('uint8')

def optimize_glb(path, max_px, recolor=False, quantize=False):
    raw = path.read_bytes()
    jlen = struct.unpack('<I', raw[12:16])[0]
    gltf = json.loads(raw[20:20 + jlen]); bin0 = 20 + jlen + 8
    views = []
    for bv in gltf['bufferViews']:
        o = bv.get('byteOffset', 0)
        views.append(bytearray(raw[bin0 + o:bin0 + o + bv['byteLength']]))
    if recolor:  # neutral detail atlas + vertex-colour outfit; stop the
        for mat in gltf.get('materials', []):  # 0.60 grey factor darkening all
            pbr = mat.get('pbrMetallicRoughness', {})
            if 'baseColorFactor' in pbr:
                pbr['baseColorFactor'] = [1, 1, 1, 1]
        import numpy as np
        for prim in gltf['meshes'][0]['primitives']:
            pa = gltf['accessors'][prim['attributes']['POSITION']]
            pv = views[pa['bufferView']]
            pos = np.frombuffer(bytes(pv), dtype='<f4',
                                count=pa['count'] * 3).reshape(-1, 3).astype(float)
            cols = lewis_vertex_colors(pos, prim.get('material') == 1)
            views.append(bytearray(cols.tobytes()))
            gltf['bufferViews'].append({'buffer': 0, 'byteLength': len(cols) * 3})
            gltf['accessors'].append({'bufferView': len(views) - 1,
                'componentType': 5121, 'normalized': True,
                'count': len(cols), 'type': 'VEC3'})
            prim['attributes']['COLOR_0'] = len(gltf['accessors']) - 1
    for img in gltf.get('images', []):
        bv = img['bufferView']
        raw_img = recolor_lewis(bytes(views[bv])) if recolor else bytes(views[bv])
        views[bv] = bytearray(shrink_image(raw_img, max_px))
        img['mimeType'] = 'image/webp' if views[bv][:4] == b'RIFF' else 'image/png'
    if quantize:
        # Deinterleave accessors + quantize normals/tangents (int8),
        # UVs (uint16) and animation rotations (int16). Positions stay
        # float32. Keeps the single file safely under WhatsApp's 10MB.
        import numpy as np
        comp_dtype = {5120:'<i1',5121:'<u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}
        type_n = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
        normal_acc, tangent_acc, uv_acc, rot_acc = set(), set(), set(), set()
        for mesh in gltf.get('meshes', []):
            for prim in mesh['primitives']:
                at = prim.get('attributes', {})
                if 'NORMAL' in at: normal_acc.add(at['NORMAL'])
                if 'TANGENT' in at: tangent_acc.add(at['TANGENT'])
                if 'TEXCOORD_0' in at: uv_acc.add(at['TEXCOORD_0'])
        for anim in gltf.get('animations', []):
            for ch in anim.get('channels', []):
                if ch['target'].get('path') == 'rotation':
                    rot_acc.add(anim['samplers'][ch['sampler']]['output'])
        image_data = [views[img['bufferView']] for img in gltf.get('images', [])]
        new_views = []
        for ai, acc in enumerate(gltf.get('accessors', [])):
            if 'bufferView' not in acc:
                new_views.append(bytearray()); continue
            bv = gltf['bufferViews'][acc['bufferView']]
            src = bytes(views[acc['bufferView']])
            dt = np.dtype(comp_dtype[acc['componentType']])
            n = type_n[acc['type']]; packed = dt.itemsize * n
            stride = bv.get('byteStride', packed)
            off = acc.get('byteOffset', 0)
            raw = np.lib.stride_tricks.as_strided(
                np.frombuffer(src, dtype=np.uint8)[off:],
                shape=(acc['count'], packed), strides=(stride, 1)).copy()
            arr = raw.view(dt).reshape(acc['count'], n)
            if ai in normal_acc or ai in tangent_acc:
                arr = np.clip(np.round(arr.astype(float) * 127), -127, 127).astype('<i1')
                acc['componentType'] = 5120; acc['normalized'] = True
            elif ai in uv_acc and arr.min() >= 0 and arr.max() <= 1:
                arr = np.round(arr.astype(float) * 65535).astype('<u2')
                acc['componentType'] = 5123; acc['normalized'] = True
            elif ai in rot_acc:
                arr = np.clip(np.round(arr.astype(float) * 32767), -32767, 32767).astype('<i2')
                acc['componentType'] = 5122; acc['normalized'] = True
            acc.pop('min', None); acc.pop('max', None)
            acc['byteOffset'] = 0; acc['bufferView'] = len(new_views)
            new_views.append(bytearray(arr.tobytes()))
        for img, data in zip(gltf.get('images', []), image_data):
            img['bufferView'] = len(new_views)
            new_views.append(data)
        views = new_views
        gltf['bufferViews'] = [{'buffer': 0, 'byteLength': len(v)} for v in views]
    # dedupe identical bufferViews (exporters duplicate shared attributes)
    import hashlib
    seen = {}; remap = []
    for i, v in enumerate(views):
        h = hashlib.md5(bytes(v)).hexdigest()
        if h in seen: remap.append(seen[h])
        else: seen[h] = i; remap.append(i)
    for acc in gltf.get('accessors', []):
        if 'bufferView' in acc: acc['bufferView'] = remap[acc['bufferView']]
    for img in gltf.get('images', []):
        if 'bufferView' in img: img['bufferView'] = remap[img['bufferView']]
    blob = bytearray(); offsets = {}
    for i, bv in enumerate(gltf['bufferViews']):
        if remap[i] != i:
            bv['byteOffset'] = offsets[remap[i]]; bv['byteLength'] = len(views[i])
            bv['buffer'] = 0; continue
        while len(blob) % 4: blob.append(0)
        offsets[i] = len(blob)
        bv['byteOffset'] = len(blob); bv['byteLength'] = len(views[i])
        bv['buffer'] = 0; blob += views[i]
    gltf['buffers'] = [{'byteLength': len(blob)}]
    return pack_glb(gltf, blob)

def polyhaven_to_glb(folder, max_px):
    gltf_path = next(folder.glob('*.gltf'))
    gltf = json.loads(gltf_path.read_text())
    bin_data = (folder / gltf['buffers'][0]['uri']).read_bytes()
    views = []
    for bv in gltf['bufferViews']:
        o = bv.get('byteOffset', 0)
        views.append(bytearray(bin_data[o:o + bv['byteLength']]))
    for img in gltf.get('images', []):
        data = shrink_image((folder / img['uri']).read_bytes(), max_px)
        img.pop('uri', None); img['mimeType'] = 'image/webp'
        img['bufferView'] = len(views); views.append(bytearray(data))
    blob = bytearray()
    for i in range(len(views)):
        while len(blob) % 4: blob.append(0)
        if i < len(gltf['bufferViews']):
            bv = gltf['bufferViews'][i]
        else:
            bv = {}; gltf['bufferViews'].append(bv)
        bv['byteOffset'] = len(blob); bv['byteLength'] = len(views[i]); bv['buffer'] = 0
        blob += views[i]
    for tex in gltf.get('textures', []):
        if 'source' in tex:
            tex['extensions'] = {'EXT_texture_webp': {'source': tex['source']}}
    if gltf.get('textures'):
        gltf.setdefault('extensionsUsed', []).append('EXT_texture_webp')
    gltf['buffers'] = [{'byteLength': len(blob)}]
    return pack_glb(gltf, blob)

def quantize_glb(data, quantize_pos=False):
    """Deinterleave + quantize a GLB in place: float normals/tangents ->
    int8, UVs (0..1) -> uint16, animation rotations -> int16, indices ->
    uint16 when they fit. With quantize_pos (non-skinned only) positions
    -> int16 normalized with a dequant wrapper node per mesh node, same
    scheme as assets-glb/optimize.py. Already-quantized accessors and
    skin/animation translation/scale data are left untouched."""
    import numpy as np
    jlen = struct.unpack('<I', data[12:16])[0]
    gltf = json.loads(data[20:20+jlen]); bin0 = 20 + jlen + 8
    comp_dtype = {5120:'<i1',5121:'<u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}
    type_n = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
    normal_acc, uv_acc, rot_acc, index_acc = set(), set(), set(), set()
    pos_acc_mesh = {}   # accessor -> mesh index
    for mi, mesh in enumerate(gltf.get('meshes', [])):
        for prim in mesh['primitives']:
            at = prim.get('attributes', {})
            if 'NORMAL' in at: normal_acc.add(at['NORMAL'])
            if 'TANGENT' in at: normal_acc.add(at['TANGENT'])
            if 'TEXCOORD_0' in at: uv_acc.add(at['TEXCOORD_0'])
            if 'POSITION' in at: pos_acc_mesh[at['POSITION']] = mi
            if 'indices' in prim: index_acc.add(prim['indices'])
    for anim in gltf.get('animations', []):
        for ch in anim.get('channels', []):
            if ch['target'].get('path') == 'rotation':
                rot_acc.add(anim['samplers'][ch['sampler']]['output'])
    def read_acc(ai):
        acc = gltf['accessors'][ai]; bv = gltf['bufferViews'][acc['bufferView']]
        dt = np.dtype(comp_dtype[acc['componentType']]); n = type_n[acc['type']]
        packed = dt.itemsize * n; stride = bv.get('byteStride', packed)
        off = bin0 + bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
        if stride == packed:
            return np.frombuffer(data, dt, acc['count']*n, off).reshape(acc['count'], n).copy()
        raw = np.lib.stride_tricks.as_strided(
            np.frombuffer(data, np.uint8)[off:],
            shape=(acc['count'], packed), strides=(stride, 1)).copy()
        return raw.view(dt).reshape(acc['count'], n)
    # per-mesh position bbox for quantization
    mesh_dequant = {}
    if quantize_pos and not gltf.get('skins'):
        for mi, mesh in enumerate(gltf.get('meshes', [])):
            pts = [read_acc(pr['attributes']['POSITION']).astype(float)
                   for pr in mesh['primitives'] if 'POSITION' in pr['attributes']]
            if pts:
                allpos = np.concatenate(pts)
                mn, mx = allpos.min(axis=0), allpos.max(axis=0)
                mesh_dequant[mi] = ((mn+mx)/2, np.maximum((mx-mn)/2, 1e-7))
    views = []
    for ai, acc in enumerate(gltf.get('accessors', [])):
        if 'bufferView' not in acc:
            views.append(bytearray()); continue
        arr = read_acc(ai)
        if ai in pos_acc_mesh and pos_acc_mesh[ai] in mesh_dequant \
                and acc['componentType'] == 5126:
            center, half = mesh_dequant[pos_acc_mesh[ai]]
            arr = np.clip(np.round((arr.astype(float)-center)/half*32767),
                          -32767, 32767).astype('<i2')
            acc['componentType'] = 5122; acc['normalized'] = True
            acc['min'] = [float(x) for x in arr.min(axis=0)]
            acc['max'] = [float(x) for x in arr.max(axis=0)]
        elif ai in normal_acc and acc['componentType'] == 5126:
            arr = np.clip(np.round(arr.astype(float)*127), -127, 127).astype('<i1')
            acc['componentType'] = 5120; acc['normalized'] = True
            acc.pop('min', None); acc.pop('max', None)
        elif ai in uv_acc and acc['componentType'] == 5126 \
                and arr.min() >= 0 and arr.max() <= 1:
            arr = np.round(arr.astype(float)*65535).astype('<u2')
            acc['componentType'] = 5123; acc['normalized'] = True
            acc.pop('min', None); acc.pop('max', None)
        elif ai in rot_acc and acc['componentType'] == 5126:
            arr = np.clip(np.round(arr.astype(float)*32767), -32767, 32767).astype('<i2')
            acc['componentType'] = 5122; acc['normalized'] = True
            acc.pop('min', None); acc.pop('max', None)
        elif ai in index_acc and acc['componentType'] == 5125 and arr.max() < 65536:
            arr = arr.astype('<u2'); acc['componentType'] = 5123
            acc.pop('min', None); acc.pop('max', None)
        acc.pop('byteOffset', None); acc['bufferView'] = len(views)
        views.append(bytearray(arr.tobytes()))
    for img in gltf.get('images', []):
        bv = gltf['bufferViews'][img['bufferView']]
        o = bin0 + bv.get('byteOffset', 0)
        img['bufferView'] = len(views)
        views.append(bytearray(data[o:o+bv['byteLength']]))
    if mesh_dequant:
        nodes = gltf.get('nodes', [])
        for nn in list(nodes):
            if 'mesh' in nn and nn['mesh'] in mesh_dequant:
                center, half = mesh_dequant[nn['mesh']]
                wrapper = {'name': 'dequant', 'mesh': nn.pop('mesh'),
                           'translation': [float(x) for x in center],
                           'scale': [float(x) for x in half]}
                nn['children'] = list(nn.get('children', [])) + [len(nodes)]
                nodes.append(wrapper)
        gltf.setdefault('extensionsUsed', []).append('KHR_mesh_quantization')
    # dedupe identical views (shared accessors were duplicated above)
    import hashlib
    seen = {}; remap = []
    for i, v in enumerate(views):
        h = hashlib.md5(bytes(v)).hexdigest()
        if h in seen: remap.append(seen[h])
        else: seen[h] = i; remap.append(i)
    for acc in gltf.get('accessors', []):
        if 'bufferView' in acc: acc['bufferView'] = remap[acc['bufferView']]
    for img in gltf.get('images', []):
        if 'bufferView' in img: img['bufferView'] = remap[img['bufferView']]
    blob = bytearray(); offsets = {}; new_bvs = []
    for i, v in enumerate(views):
        if remap[i] != i:
            new_bvs.append({'buffer': 0, 'byteOffset': offsets[remap[i]],
                            'byteLength': len(v)}); continue
        while len(blob) % 4: blob.append(0)
        offsets[i] = len(blob)
        new_bvs.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(v)})
        blob += v
    gltf['bufferViews'] = new_bvs
    gltf['buffers'] = [{'byteLength': len(blob)}]
    return pack_glb(gltf, blob)

GLB_OPT = ROOT / 'assets-glb/opt'
assets = {
    'buoy':   quantize_glb(polyhaven_to_glb(SRC_ASSETS / 'polyhaven_ocean_buoy', 256), quantize_pos=True),
    # Quaternius Pirate Kit characters (CC0), held props stripped by
    # assets-character/quaternius-pirate/prep.py (clean rod grip)
    **{f'char{i}': quantize_glb(optimize_glb(
        ROOT / 'assets-character/quaternius-pirate/clean' / f, 512))
       for i, f in enumerate(['Characters_Henry.glb',
           'Characters_Captain_Barbarossa.glb', 'Characters_Anne.glb',
           'Characters_Skeleton.glb', 'Characters_Sharky.glb',
           'Characters_Mako.glb'])},
    # real GLB fish: Polyy CC0 + Mint CC0 + Vinish CC BY (assets-glb/optimize.py)
    **{k: (GLB_OPT / ('fish_' + k + '.glb')).read_bytes() for k in
       ['bass','trout','salmon','pike','koi','mackerel','grouper','tuna',
        'marlin','catfish','angler','carp','barracuda','puffer','clownfish',
        'bluetang','yellowtang','lionfish','bluegill','perch','goldfish',
        'sunfish','sturgeon','parrotfish','mandarin','coelacanth','flounder',
        'seahorse','moray','swordfish','hammerhead','manta','arowana','betta',
        'piranha','redsnapper','moorishidol','angelfish','greatwhite']},
    # real GLB boats: Mint CC0
    'boat1': (GLB_OPT / 'boat_bass-fishing-boat.glb').read_bytes(),
    'boat2': (GLB_OPT / 'boat_center-console-fishing-boat.glb').read_bytes(),
    'boat3': (GLB_OPT / 'boat_crab-fishing-boat.glb').read_bytes(),
    'boat4': (GLB_OPT / 'boat_luxury-motor-yacht.glb').read_bytes(),
    # rods: Histatu lore procedural models in game.js (20 Dec Tuan ACC),
    # Vinish GLB rods removed from payload, no stacking
}
for k, v in assets.items():
    print(k, len(v) // 1024, 'KB -> gzip', len(gzip.compress(v, 9)) // 1024, 'KB')
# gzip each GLB (lossless) so the single file stays under WhatsApp's 10MB limit;
# game.js inflates via DecompressionStream before GLTFLoader.parse
glb_script = '<script>window.__GLB={' + ','.join(
    f'{k}:"{b85encode(gzip.compress(v, 9))}"' for k, v in assets.items()) + '};</script>'
# real recorded CC0 audio (see assets-audio/CREDITS.md), embedded base85
audio = {k: (ROOT / 'assets-audio' / (k + '.mp3')).read_bytes()
         for k in ['ambience', 'gull', 'reel', 'splash']}
for k, v in audio.items():
    print('audio', k, len(v) // 1024, 'KB')
glb_script += '<script>window.__AUDIO={' + ','.join(
    f'{k}:"{b85encode(v)}"' for k, v in audio.items()) + '};</script>'

# JS bundle: classic IIFE, GLTFLoader patched to data-URI textures (no blob)
shutil.copy(LIB / 'three.module.js', BUILD / 'lib/three.module.js')
shutil.copy(LIB / 'utils/BufferGeometryUtils.js', BUILD / 'lib/utils/BufferGeometryUtils.js')
gltf_js = (LIB / 'loaders/GLTFLoader.js').read_text()
gltf_js = gltf_js.replace(
    'this.textureLoader = new ImageBitmapLoader( this.options.manager );',
    'this.textureLoader = new TextureLoader( this.options.manager );')
gltf_js = gltf_js.replace("""\t\t\t\tisObjectURL = true;
\t\t\t\tconst blob = new Blob( [ bufferView ], { type: sourceDef.mimeType } );
\t\t\t\tsourceURI = URL.createObjectURL( blob );
\t\t\t\treturn sourceURI;""",
"""\t\t\t\tconst bytes = new Uint8Array( bufferView );
\t\t\t\tlet bin = '';
\t\t\t\tfor ( let i = 0; i < bytes.length; i += 0x8000 ) {
\t\t\t\t\tbin += String.fromCharCode.apply( null, bytes.subarray( i, i + 0x8000 ) );
\t\t\t\t}
\t\t\t\tsourceURI = 'data:' + ( sourceDef.mimeType || 'image/png' ) + ';base64,' + btoa( bin );
\t\t\t\treturn sourceURI;""")
assert 'createObjectURL' not in gltf_js
(BUILD / 'lib/loaders/GLTFLoader.js').write_text(gltf_js)
shutil.copy(ROOT / 'src/game.js', BUILD / 'entry.js')
subprocess.run(['npx', '-y', 'esbuild', str(BUILD / 'entry.js'), '--bundle', '--minify',
                f'--alias:three={BUILD}/lib/three.module.js',
                '--format=iife', '--target=es2019', f'--outfile={BUILD}/bundle.js'],
               check=True, cwd='/tmp')
bundle = (BUILD / 'bundle.js').read_text()
assert 'createObjectURL' not in bundle
# Gzip+base85 the JS bundle (lossless): ~963KB -> ~343KB, funding the
# UV-seam vertices the texture fix needs while staying <10MB. The boot
# guard in template.html already queues START until __boot.ready(), and
# GLB loading already requires DecompressionStream, so the async loader
# adds no new platform dependency. No blob URLs.
bundle_packed = b85encode(gzip.compress(bundle.encode(), 9))
bundle_loader = (
    '<script>(async()=>{try{'
    'const A="' + B85 + '",s="' + bundle_packed + '";'
    'const map=new Uint8Array(128);for(let i=0;i<A.length;i++)map[A.charCodeAt(i)]=i;'
    'const groups=Math.ceil(s.length/5),out=new Uint8Array(groups*4);let o=0;'
    'const full=s.length-(s.length%5);'
    'for(let i=0;i<full;i+=5){const v=((((map[s.charCodeAt(i)]*85+map[s.charCodeAt(i+1)])*85+map[s.charCodeAt(i+2)])*85+map[s.charCodeAt(i+3)])*85+map[s.charCodeAt(i+4)]);'
    'out[o++]=(v>>>24)&255;out[o++]=(v>>>16)&255;out[o++]=(v>>>8)&255;out[o++]=v&255;}'
    'if(full<s.length){let v=0;const n=s.length-full;for(let j=0;j<5;j++)v=v*85+(j<n?map[s.charCodeAt(full+j)]:84);'
    'out[o++]=(v>>>24)&255;out[o++]=(v>>>16)&255;out[o++]=(v>>>8)&255;out[o++]=v&255;}'
    'const bytes=out.subarray(0,Math.floor(s.length/5)*4+(s.length%5?s.length%5-1:0));'
    "const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));"
    'const code=await new Response(stream).text();'
    '(0,eval)(code);'
    '}catch(e){if(window.__boot)window.__boot.fail(e&&e.message);}})();</script>')
print(f'bundle {len(bundle)//1024}KB -> packed {len(bundle_packed)//1024}KB')

template = (ROOT / 'src/template.html').read_text()
out = template.replace('</body></html>',
    glb_script + '\n' + bundle_loader + '</body></html>')
assert 'type="module"' not in out and 'createObjectURL' not in out
dest = ROOT / 'fishing-battle.html'
dest.write_text(out)
print(f'OK {dest} {len(out)/1e6:.2f} MB bundle {len(bundle)/1e3:.0f} KB')
