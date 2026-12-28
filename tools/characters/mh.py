"""Reads the CC0 MakeHuman base mesh and shape targets and builds people from them."""
import gzip, json, os, sys, glob
import numpy as np
ROOT = os.environ['MPFB2']  # MakeHuman data folder, see README.md
def load_obj():
    V, T, F, FT, G = [], [], [], [], []; names = []; g = -1
    for l in open(f'{ROOT}/3dobjs/base.obj'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': V.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': T.append([float(x) for x in p[1:3]])
        elif p[0] == 'g':
            if p[1] not in names: names.append(p[1])
            g = names.index(p[1])
        elif p[0] == 'f':
            a = [q.split('/') for q in p[1:]]
            if len(a) == 3: a.append(a[2])
            F.append([int(q[0]) - 1 for q in a]); FT.append([int(q[1]) - 1 for q in a]); G.append(g)
    return np.array(V), np.array(T), np.array(F), np.array(FT), np.array(G), names
_t = {}
def target(name):
    if name not in _t:
        f = f'{ROOT}/targets/{name}.target.gz'; i, d = [], []
        for l in gzip.open(f, 'rt'):
            p = l.split()
            if len(p) == 4 and p[0][0] != '#': i.append(int(p[0])); d.append([float(x) for x in p[1:]])
        _t[name] = (np.array(i, int), np.array(d).reshape(-1, 3))
    return _t[name]
def add(V, name, w):
    if abs(w) > 1e-4: i, d = target(name); V[i] += d * w
