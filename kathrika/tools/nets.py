#!/usr/bin/env python3
"""
Turns the three networks that cut out people and things into the small files the app reads, public/nets/*.net.

  pip install numpy tflite onnx
  python3 -I tools/nets.py <folder with the three files> public/nets

The folder holds, under these names:
  selfie_segmenter.tflite  https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite
  magic_touch.tflite       https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/latest/magic_touch.tflite
  u2netp.onnx              from the npm package @planby-tech/rmbg-webgpu 0.2.1, models/u2netp.onnx
All three are under the Apache License 2.0, see NOTICE.md.

A .net file: "KNET", the length of the description, the description (JSON), then the weights. The description says which steps
to take (`ops`, read by src/engine/cut/net.ts) and where the weights of each step are. Weights keep 16 bits, or 8 with a step
of its own for every output channel where the masks stay the same; what is added after them stays exact.
"""
import json, os, struct, sys
import numpy as np


class Net:
    def __init__(self, inp, small):
        self.inp, self.small, self.ops, self.weights, self.data = inp, small, [], [], bytearray()

    def weight(self, a, axis=None):
        """Stores an array and says which number it has. `axis`: the output channels; without it the numbers stay exact."""
        a = np.asarray(a, np.float32)
        while len(self.data) % 4: self.data += b'\0'
        at = len(self.data)
        if axis is None:
            self.weights.append([list(a.shape), 'f', at])
            self.data += a.tobytes()
        elif self.small and a.size > 600:
            top = np.abs(a).max(axis=tuple(i for i in range(a.ndim) if i != axis), keepdims=True)
            step = np.where(top > 0, top / 127, 1).astype(np.float32)
            self.data += np.round(a / step).astype(np.int8).tobytes()
            while len(self.data) % 4: self.data += b'\0'
            self.weights.append([list(a.shape), 'b', at, len(self.data), axis])
            self.data += step.ravel().tobytes()
        else:
            self.weights.append([list(a.shape), 'h', at])
            self.data += a.astype(np.float16).tobytes()
        return len(self.weights) - 1

    def finish(self, out):
        """Puts a RELU into the step before it, where nothing else needs what comes in between."""
        uses = {}
        for o in self.ops:
            for x in (o['x'] if isinstance(o['x'], list) else [o['x']]) + ([o['like']] if 'like' in o else []): uses[x] = uses.get(x, 0) + 1
        by = {o['y']: o for o in self.ops}
        ops = []
        for o in self.ops:
            b = by.get(o['x']) if o['op'] in ('relu', 'relu6') and not isinstance(o['x'], list) else None
            if b and b['op'] in ('conv', 'dw') and 'act' not in b and uses[o['x']] == 1: b['act'] = o['op']; b['y'] = o['y']; by[o['y']] = b; continue
            ops.append(o)
        # only what the result needs, and short names
        need, keep = {out}, []
        for o in reversed(ops):
            if o['y'] not in need: continue
            keep.append(o); need.update(o['x'] if isinstance(o['x'], list) else [o['x']])
            if 'like' in o: need.add(o['like'])
        keep.reverse()
        names = {}
        name = lambda x: names.setdefault(x, len(names))
        name('in')
        for o in keep:
            o['x'] = [name(x) for x in o['x']] if isinstance(o['x'], list) else name(o['x'])
            if 'like' in o: o['like'] = name(o['like'])
            o['y'] = name(o['y'])
        return {'in': self.inp, 'out': names[out], 'ops': keep, 'w': self.weights}

    def save(self, path, out):
        head = json.dumps(self.finish(out), separators=(',', ':')).encode()
        head += b' ' * (-len(head) % 4)
        with open(path, 'wb') as f: f.write(b'KNET' + struct.pack('<I', len(head)) + head + bytes(self.data))
        print(f'{path}: {os.path.getsize(path) / 1e3:.0f} KB')


def tfl(path, small):
    import tflite
    names = {v: k for k, v in vars(tflite.BuiltinOperator).items() if isinstance(v, int)}
    m = tflite.Model.GetRootAsModel(open(path, 'rb').read(), 0)
    g = m.Subgraphs(0)
    kinds = {tflite.TensorType.FLOAT16: np.float16, tflite.TensorType.FLOAT32: np.float32, tflite.TensorType.INT32: np.int32}
    fixed = {}  # numbers that belong to the network

    def const(i):
        if i in fixed: return fixed[i]
        t = g.Tensors(i); b = m.Buffers(t.Buffer())
        return np.frombuffer(b.DataAsNumpy().tobytes(), kinds[t.Type()]).reshape(t.ShapeAsNumpy()) if b.DataLength() else None

    def opt(o, cls):
        x, t = cls(), o.BuiltinOptions()
        x.Init(t.Bytes, t.Pos)
        return x

    n = Net([int(v) for v in g.Tensors(g.Inputs(0)).ShapeAsNumpy()[1:]], small)
    first = g.Inputs(0)
    name = lambda i: 'in' if i == first else str(i)
    act = {0: None, 1: 'relu', 3: 'relu6'}
    for k in range(g.OperatorsLength()):
        o = g.Operators(k)
        c = m.OperatorCodes(o.OpcodeIndex())
        code = max(c.BuiltinCode(), c.DeprecatedBuiltinCode())
        kind = c.CustomCode().decode() if code == 32 else names[code]
        x, y = [int(v) for v in o.InputsAsNumpy()], int(o.Outputs(0))
        r = {'x': name(x[0]), 'y': name(y)}
        if kind == 'DEQUANTIZE': fixed[y] = const(x[0]).astype(np.float32); continue
        if kind == 'CONV_2D':
            p = opt(o, tflite.Conv2DOptions)
            assert p.Padding() == 0 or const(x[1]).shape[1] == 1
            r.update(op='conv', w=n.weight(const(x[1]).transpose(1, 2, 3, 0), 3), b=n.weight(const(x[2])), s=p.StrideH(), d=p.DilationHFactor())
            if act[p.FusedActivationFunction()]: r['act'] = act[p.FusedActivationFunction()]
        elif kind == 'DEPTHWISE_CONV_2D':
            p = opt(o, tflite.DepthwiseConv2DOptions)
            assert p.Padding() == 0 and p.DepthMultiplier() == 1
            r.update(op='dw', w=n.weight(const(x[1]).transpose(1, 2, 3, 0), 2), b=n.weight(const(x[2])), s=p.StrideH(), d=p.DilationHFactor())
            if act[p.FusedActivationFunction()]: r['act'] = act[p.FusedActivationFunction()]
        elif kind == 'Convolution2DTransposeBias':
            r.update(op='grow', w=n.weight(const(x[1]).transpose(1, 2, 0, 3), 2), b=n.weight(const(x[2])), s=2)
        elif kind in ('AVERAGE_POOL_2D', 'MEAN'):
            assert list(g.Tensors(y).ShapeAsNumpy()[1:3]) == [1, 1]
            r.update(op='mean')
        elif kind == 'RESIZE_BILINEAR':
            p = opt(o, tflite.ResizeBilinearOptions)
            assert p.HalfPixelCenters() and not p.AlignCorners()
            a, b = g.Tensors(x[0]).ShapeAsNumpy(), g.Tensors(y).ShapeAsNumpy()
            assert b[1] == 2 * a[1] and b[2] == 2 * a[2]
            r.update(op='size', by=2)
        elif kind in ('ADD', 'MUL'): r.update(op=kind.lower(), x=[name(x[0]), name(x[1])])
        elif kind == 'CONCATENATION': r.update(op='cat', x=[name(v) for v in x])
        else: r.update(op={'HARD_SWISH': 'hswish', 'RELU': 'relu', 'LOGISTIC': 'sigmoid'}[kind])
        n.ops.append(r)
    return n, name(g.Outputs(0))


def u2net(path, small):
    import onnx
    from onnx import numpy_helper
    g = onnx.load(path).graph
    w = {i.name: numpy_helper.to_array(i) for i in g.initializer}
    made = {v: o for o in g.node for v in o.output}

    def like(v):
        """The picture whose size a RESIZE copies: found by going back from the size it is given."""
        todo = [v]
        while todo:
            o = made.get(todo.pop())
            if o is None: continue
            if o.op_type == 'Shape': shapes.append(o.input[0])
            else: todo += list(o.input)

    n = Net([320, 320, 3], small)
    name = lambda v: 'in' if v == g.input[0].name else v
    for o in g.node:
        at = {a.name: onnx.helper.get_attribute_value(a) for a in o.attribute}
        r = {'x': name(o.input[0]) if o.input else '', 'y': o.output[0]}
        if o.op_type == 'Conv':
            k = w[o.input[1]]
            assert at['pads'][0] == at['dilations'][0] * (k.shape[2] // 2)
            r.update(op='conv', w=n.weight(k.transpose(2, 3, 1, 0), 3), b=n.weight(w[o.input[2]]), s=at['strides'][0], d=at['dilations'][0])
        elif o.op_type == 'Relu': r['op'] = 'relu'
        elif o.op_type == 'Sigmoid': r['op'] = 'sigmoid'
        elif o.op_type == 'MaxPool': assert at['kernel_shape'] == [2, 2]; r['op'] = 'pool'
        elif o.op_type == 'Add': r.update(op='add', x=[name(o.input[0]), name(o.input[1])])
        elif o.op_type == 'Concat' and at['axis'] == 1: r.update(op='cat', x=[name(v) for v in o.input])
        elif o.op_type == 'Resize':
            assert at['coordinate_transformation_mode'] in (b'pytorch_half_pixel', b'half_pixel')
            shapes = []
            like(o.input[3])
            other = [name(s) for s in shapes if s != o.input[0]]
            assert len(set(other)) == 1, other
            r.update(op='size', like=other[0])
        else: continue  # sums about sizes
        n.ops.append(r)
    return n, g.output[0].name


if __name__ == '__main__':
    src, out = sys.argv[1:3]
    os.makedirs(out, exist_ok=True)
    for f, to, read, small in (('selfie_segmenter.tflite', 'people', tfl, False), ('u2netp.onnx', 'thing', u2net, False), ('magic_touch.tflite', 'tap', tfl, True)):
        n, last = read(os.path.join(src, f), small)
        n.save(os.path.join(out, to + '.net'), last)
