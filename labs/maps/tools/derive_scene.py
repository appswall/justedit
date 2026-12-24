"""Makes assets/models/maps/scene_areas.onnx (docs/LIGHTING.md) from the published EfficientViT-Seg B2 ADE20K checkpoint.

  python -I labs/maps/tools/derive_scene.py <efficientvit checkout> <efficientvit_seg_b2_ade20k.pt> <out.onnx>

Needs torch, onnx, onnxslim, numpy and the code of github.com/mit-han-lab/efficientvit (made with commit de7d7733).
Input  image [1, 3, H, W], RGB 0..1, sides multiples of 32. Output areas [1, 9, H/8, W/8], adding up to 1.
Convolution weights are stored as 8-bit integers (one scale per output channel); everything still computes in float32."""
import hashlib, os, sys, types, importlib.machinery

code, weights, out = sys.argv[1:4]
sys.path.insert(0, code)
# Parts of the package this model never uses, so their dependencies need not be installed.
def stub(name, **kw):
    m = types.ModuleType(name); m.__spec__ = importlib.machinery.ModuleSpec(name, None); m.__all__ = []; m.__path__ = []
    m.__dict__.update(kw); sys.modules[name] = m
for n in ('onnxsim', 'ipdb', 'torchprofile', 'wandb', 'torch_fidelity', 'diffusers'):
    try: __import__(n)
    except ImportError: stub(n, simplify=None, profile_macs=None)
stub('efficientvit.models.nn.triton_rms_norm', TritonRMSNorm2dFunc=None)
for s in ('', '.modeling', '.modeling.mask_decoder', '.modeling.prompt_encoder', '.utils', '.utils.amg', '.utils.transforms'): stub('segment_anything' + s)
stub('efficientvit.models.efficientvit.sam'); stub('efficientvit.models.efficientvit.dc_ae')

import numpy as np, onnx, onnxslim, torch
from onnx import helper as oh, numpy_helper as nh
from efficientvit.seg_model_zoo import create_efficientvit_seg_model

# ADE20K class numbers (from 0) in each area; the order is the order of LE.lighting.AREAS.
AREAS = dict(
    person=[12], sky=[2], plants=[4, 9, 17, 29, 66, 72], ground=[3, 6, 11, 13, 28, 46, 52, 53, 54, 59, 91, 94, 121, 140],
    water=[21, 26, 60, 104, 109, 113, 128], building=[0, 1, 5, 8, 14, 25, 42, 48, 61, 79, 84, 106, 86, 32, 38, 58, 95],
    mountain=[16, 34, 68], lamp=[36, 82, 85, 87, 134, 136])
used = set(sum(AREAS.values(), []))
AREAS['object'] = [i for i in range(150) if i not in used]

class Grouped(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.m = create_efficientvit_seg_model('efficientvit-seg-b2-ade20k', pretrained=False)
        sd = torch.load(weights, map_location='cpu', weights_only=True)
        self.m.load_state_dict(sd.get('state_dict', sd)); self.m.eval()
        g = torch.zeros(9, 150)   # buffer names are stored in the file: renaming them changes its hash
        for k, ids in enumerate(AREAS.values()): g[k, ids] = 1
        self.register_buffer('M', g[:, :, None, None])
        self.register_buffer('mu', torch.tensor([.485, .456, .406])[None, :, None, None])
        self.register_buffer('sd', torch.tensor([.229, .224, .225])[None, :, None, None])
    def forward(self, x):
        return torch.nn.functional.conv2d(torch.softmax(self.m((x - self.mu) / self.sd).float(), 1), self.M)

fp32 = out + '.fp32.tmp'
torch.onnx.export(Grouped().eval(), (torch.rand(1, 3, 448, 576),), fp32, opset_version=17, input_names=['image'], output_names=['areas'],
                  dynamic_axes={'image': {2: 'h', 3: 'w'}, 'areas': {2: 'h8', 3: 'w8'}}, dynamo=False)
model = onnxslim.slim(fp32); os.remove(fp32)

uses = {}
for n in model.graph.node:
    for i, a in enumerate(n.input): uses.setdefault(a, []).append((n.op_type, i))
nodes, inits = [], []
for t in model.graph.initializer:
    a = nh.to_array(t)
    if a.dtype == np.float32 and a.ndim == 4 and a.size > 512 and uses.get(t.name) and all(u == ('Conv', 1) for u in uses[t.name]):
        s = np.abs(a).reshape(a.shape[0], -1).max(1) / 127; s[s == 0] = 1
        q = np.clip(np.round(a / s[:, None, None, None]), -127, 127).astype(np.int8)
        inits += [nh.from_array(q, t.name + '_q'), nh.from_array(s.astype(np.float32), t.name + '_s'), nh.from_array(np.zeros(a.shape[0], np.int8), t.name + '_z')]
        nodes.append(oh.make_node('DequantizeLinear', [t.name + '_q', t.name + '_s', t.name + '_z'], [t.name], axis=0))
    else: inits.append(t)
nodes += list(model.graph.node)
del model.graph.node[:]; model.graph.node.extend(nodes)
del model.graph.initializer[:]; model.graph.initializer.extend(inits)
onnx.checker.check_model(model); onnx.save(model, out)
print(os.path.getsize(out), 'bytes', hashlib.sha256(open(out, 'rb').read()).hexdigest())
