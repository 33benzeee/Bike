"""Writes test/senses.json: random body states and what the training gym says he feels in them."""
import json, os, sys, numpy as np, mujoco
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gym import *
g = Gym(16, 0); g.params({'alive': 1}, {'EPLEN': 1000, 'STRIDE': .4}); m = mujoco.MjModel.from_xml_string(XML); r = np.random.default_rng(3); out = []
for _ in range(12):
    q, v = np.zeros(g.nq), r.normal(size=g.nq - 1) * .8; q[:3] = [*r.uniform(-1, 1, 2), r.uniform(.4, 1)]; x = r.normal(size=4) * [3, 1, 1, 2]; q[3:7] = x / np.linalg.norm(x)
    for n in NAMES: j = m.joint(n); q[j.qposadr[0]] = r.uniform(*j.range)
    c = r.normal(size=5); e = np.r_[r.normal(size=23), r.uniform(0, 600, 2)]; o = np.zeros(NOBS, np.float32)
    g.lib.env_pose(g.h, 0, g._p(q), g._p(v), g._p(c), g._p(e), g._p(o)); out.append(dict(q=q.tolist(), v=v.tolist(), cmd=c.tolist(), act=e[:23].tolist(), load=e[23:].tolist(), obs=[round(float(x), 6) for x in o]))
json.dump(out, open(os.path.join(HERE, '..', 'test', 'senses.json'), 'w'))
