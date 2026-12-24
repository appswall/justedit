"""Makes assets/models/maps/scene_figures.onnx (docs/LIGHTING.md) from an ONNX conversion of OpenMMLab's RTMDet-Ins small (COCO).

  python -I labs/maps/tools/derive_figures.py <rtmdet-ins_s_640x640.onnx> <out.onnx>

Needs onnx, onnxslim, numpy. Source file, licence and hashes: assets/vendor/LICENSES.md.
Input  image [1, 3, 640, 640], RGB 0..1, the photo at the top left, the rest filled with 114/255.
Output dets [1, N, 5] (x0, y0, x1, y1 in input pixels, score), labels [1, N] (COCO, 0 = person), masks [1, N, 80, 80] (before the sigmoid).
What changes: colour order and scale move into the file, at most 24 finds above 0.2 are kept, masks stay at an eighth of the size (enlarged
later, only for the finds in use), and convolution weights are stored as 8-bit integers (one scale per output channel, float32 maths)."""
import hashlib, os, sys
import numpy as np, onnx, onnxslim
from onnx import TensorProto as TP, helper as oh, numpy_helper as nh

src, out = sys.argv[1:3]
m = onnxslim.slim(src); g = m.graph
init = {t.name: t for t in g.initializer}
val = lambda n: nh.to_array(init[n]) if n in init else None
extra = []
def const(name, a): extra.append(nh.from_array(np.asarray(a), name)); return name

for n in g.node:
    if n.op_type == 'NonMaxSuppression':
        n.input[2] = const('keep_class', np.array(24, np.int64).reshape(val(n.input[2]).shape))
        n.input[4] = const('keep_score', np.array([0.2], np.float32))
    if n.op_type in ('Less', 'Where'):
        for i, a in enumerate(n.input):
            if a in init and val(a).size == 1 and val(a).item() == 100: n.input[i] = const('keep_' + n.op_type, np.array(24, val(a).dtype).reshape(val(a).shape))
end = [n for n in g.node if n.output[0] == 'masks'][0]; big = [n for n in g.node if n.output[0] == end.input[0]][0]
assert end.op_type == 'Sigmoid' and big.op_type == 'Resize'
small = [n for n in g.node if n.output[0] == big.input[0]][0]
g.node.remove(end); g.node.remove(big); small.output[0] = 'masks'

first = [n for n in g.node if 'input' in n.input]
for n in first: n.input[list(n.input).index('input')] = 'bgr'
pre = [oh.make_node('Gather', ['image', const('bgr_order', np.array([2, 1, 0], np.int64))], ['bgr01'], axis=1),
       oh.make_node('Sub', ['bgr01', const('mean', (np.array([103.53, 116.28, 123.675], np.float32) / 255).reshape(1, 3, 1, 1))], ['bgr0']),
       oh.make_node('Div', ['bgr0', const('std', (np.array([57.375, 57.12, 58.395], np.float32) / 255).reshape(1, 3, 1, 1))], ['bgr'])]
uses, exact = {}, set()   # this one small layer loses every find with 8-bit weights, so it stays float32
for n in g.node:
    for i, a in enumerate(n.input): uses.setdefault(a, []).append((n.op_type, i))
    if n.op_type == 'Conv' and n.output[0].startswith('/backbone/stage2/stage2.1/blocks/blocks.0/conv2/pointwise_conv/'): exact.add(n.input[1])
assert exact
nodes, inits = [], []
for t in g.initializer:
    if t.name not in uses: continue
    a = nh.to_array(t)
    if a.dtype == np.float32 and a.ndim == 4 and a.size > 512 and t.name not in exact and all(u == ('Conv', 1) for u in uses[t.name]):
        s = np.abs(a).reshape(a.shape[0], -1).max(1) / 127; s[s == 0] = 1
        q = np.clip(np.round(a / s[:, None, None, None]), -127, 127).astype(np.int8)
        inits += [nh.from_array(q, t.name + '_q'), nh.from_array(s.astype(np.float32), t.name + '_s'), nh.from_array(np.zeros(a.shape[0], np.int8), t.name + '_z')]
        nodes.append(oh.make_node('DequantizeLinear', [t.name + '_q', t.name + '_s', t.name + '_z'], [t.name], axis=0))
    else: inits.append(t)
nodes = nodes + pre + list(g.node)
graph = oh.make_graph(nodes, 'figures', [oh.make_tensor_value_info('image', TP.FLOAT, [1, 3, 640, 640])],
    [oh.make_tensor_value_info('dets', TP.FLOAT, [1, None, 5]), oh.make_tensor_value_info('labels', TP.INT64, [1, None]), oh.make_tensor_value_info('masks', TP.FLOAT, [1, None, 80, 80])], inits + extra)
# per-channel DequantizeLinear needs opset 13, which moved some attributes to inputs
model = oh.make_model(graph, opset_imports=[oh.make_opsetid('', m.opset_import[0].version)], ir_version=8)
for n in graph.node: pass
base = onnx.ModelProto(); base.CopyFrom(model)
if model.opset_import[0].version < 13:
    plain = onnx.ModelProto(); plain.CopyFrom(model)
    dq = [n for n in plain.graph.node if n.op_type == 'DequantizeLinear']; keep = [oh.make_node(n.op_type, n.input, n.output, axis=0) for n in dq]
    for n in dq: plain.graph.node.remove(n)
    by = {t.name: t for t in plain.graph.initializer}; tmp = []
    for n in keep:   # stand-ins with the right shape while the version changes
        a = nh.to_array(by[n.input[0]]); plain.graph.initializer.append(nh.from_array(np.zeros(a.shape, np.float32), n.output[0])); tmp.append(n.output[0])
    from onnx import version_converter
    plain = version_converter.convert_version(plain, 13)
    left = [t for t in plain.graph.initializer if t.name not in tmp]; del plain.graph.initializer[:]; plain.graph.initializer.extend(left)
    body = list(plain.graph.node); del plain.graph.node[:]; plain.graph.node.extend(keep + body); model = plain
onnx.checker.check_model(model); onnx.save(model, out)
print(os.path.getsize(out), 'bytes', hashlib.sha256(open(out, 'rb').read()).hexdigest())
