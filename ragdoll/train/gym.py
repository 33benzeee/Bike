"""ctypes wrapper round env.cpp, plus the levels he trains on."""
import hashlib, ctypes as C, os, subprocess, sys, tempfile
import numpy as np, mujoco

HERE = os.path.dirname(os.path.abspath(__file__))
NA, NOBS, NPRIV, NW, NP = 23, 128, 5, 40, 24
XML = open(os.path.join(HERE, '..', 'model', 'humanoid.xml')).read()
_ref = mujoco.MjModel.from_xml_string(XML)
NAMES = [_ref.actuator(i).name for i in range(NA)]

def by_name(table, default):
    return np.array([table.get(n[:-2] if n[-2:] in ('_L', '_R') else n, default) for n in NAMES], float)

NEUTRAL = by_name({'hip_pitch': -0.15, 'knee': 0.3, 'ankle_pitch': -0.15, 'shoulder_roll': 0.12, 'elbow': -0.25}, 0.0)
SCALE_WALK = by_name({'waist_yaw': .25, 'waist_roll': .2, 'waist_pitch': .25, 'hip_yaw': .3, 'hip_roll': .3, 'hip_pitch': .5,
                      'knee': .5, 'ankle_pitch': .4, 'ankle_roll': .25, 'shoulder_pitch': .4, 'shoulder_roll': .25,
                      'shoulder_yaw': .25, 'elbow': .4}, .3)
SCALE_UP = by_name({'waist_yaw': .35, 'waist_roll': .3, 'waist_pitch': .6, 'hip_yaw': .4, 'hip_roll': .5, 'hip_pitch': 1.0,
                    'knee': 1.0, 'ankle_pitch': .5, 'ankle_roll': .3, 'shoulder_pitch': 1.2, 'shoulder_roll': .9,
                    'shoulder_yaw': .7, 'elbow': 1.0}, .5)

W2 = dict(calm=0, head=1, trunk=2, hands=3, shock=4, rest=5, head_low=6, whirl=7, act_rate=11, act_jerk=12, torque=13, acc=14, limits=15, power=19, joint_speed=26)      # falling
P = {k: i for i, k in enumerate('VXMAX VXMIN VY WZ PUSH CROUCH BEND ARM LOAD STAND TERRAIN EPLEN NOISE STRIDE FALLH STRONG ACC SPARE LADDER DRAG'.split())}
W0 = {k: i for i, k in enumerate(
    'track_lin track_yaw alive height torso stride both_feet slide clearance gap toes act_rate act_jerk torque acc limits '
    'hip_dev arm_dev waist_dev power impact angmom bounce fall pelvis_up stand_still joint_speed headway step_time limp'.split())}
W1 = {k: i for i, k in enumerate(
    'head_h head_h3 chest_up pelvis_up feet_under up up_pose up_still up_feet crossed hips_h act_rate act_jerk torque acc limits '
    'hip_dev x17 x18 power impact speed spin fall airborne feet_up joint_speed'.split())}


def build():
    src = os.path.join(HERE, 'env.cpp'); so = os.path.join(HERE, 'env_' + hashlib.md5(open(src, 'rb').read()).hexdigest()[:8] + '.so')      # a new name per version: older lessons may still be running
    if not os.path.exists(so):
        mj = os.path.dirname(mujoco.__file__)
        lib = [f for f in os.listdir(mj) if f.startswith('libmujoco.so')][0]
        subprocess.check_call(['g++', '-O3', '-march=native', '-ffast-math', '-fno-finite-math-only', '-std=c++17', '-shared', '-fPIC', '-pthread',
                               src, '-I', mj + '/include', '-L', mj, '-l:' + lib, '-Wl,-rpath,' + mj, '-o', so])
    return so


def level_xml(kind, rng, friction=1.0, hard=1.0):
    """Floor plus things to trip over. Same shapes the game uses."""
    g = ['<geom name="floor" type="plane" size="0 0 1"/>']
    box = lambda x, y, z, a, b, c, yaw=0, pitch=0: g.append(
        f'<geom type="box" pos="{x:.3f} {y:.3f} {z:.3f}" size="{a:.3f} {b:.3f} {c:.3f}" euler="0 {pitch:.4f} {yaw:.4f}"/>')
    if kind == 'stairs':
        for cx in (-5.5, 0, 5.5):
            for cy in (-5.5, 0, 5.5):                    # square step pyramids, walkable from all sides
                h, dep, n = rng.uniform(.135, .165) * hard, rng.uniform(.32, .42), rng.integers(3, 7)
                top = rng.uniform(.6, .9)
                for i in range(n):
                    r = top + dep * (n - 1 - i)
                    box(cx, cy, h * (i + .5), r, r, h / 2)
    if kind == 'slopes':
        for cx in (-5.5, 0, 5.5):
            for cy in (-5.5, 0, 5.5):
                a, L, w = rng.uniform(.2, .32) * hard, 1.5, rng.uniform(1.0, 2.2)
                H = 2 * L * np.sin(a); run = 2 * L * np.cos(a)
                box(cx, cy, H / 2, .8, w, H / 2)         # platform with a ramp each side
                t = .05
                for s in (-1, 1):
                    box(cx + s * (.8 + run / 2 - t * np.sin(a)), cy, H / 2 - t * np.cos(a), L, w, t, 0, s * a)
    if kind == 'rubble':
        for _ in range(110):
            h = rng.uniform(.01, .07) * hard
            box(*rng.uniform(-8.5, 8.5, 2), h - .02, rng.uniform(.12, .7), rng.uniform(.12, .7), h, rng.uniform(-3, 3))
    if kind == 'ice':
        mu = float(np.exp(rng.uniform(np.log(.05), np.log(.45)))); g[0] = f'<geom name="floor" type="plane" size="0 0 1" priority="1" friction="{mu:.3f} 0.005 0.0005"/>'
    deck = '' if kind != 'deck' else ('<body name="deck" pos="0 0 0.7"><joint name="deck_x" type="slide" axis="1 0 0" damping="0" armature="0"/><joint name="deck_y" type="slide" axis="0 1 0" damping="0" armature="0"/>'
        '<joint name="deck_r" axis="1 0 0" damping="0" armature="0"/><joint name="deck_p" axis="0 1 0" damping="0" armature="0"/><geom type="box" size="2.6 2.6 0.12" mass="200000"/></body>\n')
    x = XML.replace('</worldbody>', deck + '</worldbody>').replace('<!--LEVEL-->', '\n'.join(g)).replace('friction="0.9 ', f'friction="{.9 * friction:.3f} ').replace('friction="1.0 ', f'friction="{1.0 * friction:.3f} ')
    return x


class Gym:
    def __init__(self, n, mode=0, kinds=('flat',), nthr=4, seed=0, variants=1):
        self.lib = C.CDLL(build()); L = self.lib
        L.env_new.restype = C.c_void_p
        rng = np.random.default_rng(seed + 7)
        self.dir = tempfile.mkdtemp(); paths = []
        self.kinds = []
        for v in range(variants):
            for k in kinds:
                p = os.path.join(self.dir, f'{v}_{len(paths)}.xml')
                m = mujoco.MjModel.from_xml_string(level_xml(k, rng, rng.uniform(.6, 1.2) if variants * len(kinds) > 1 else 1.0, (v + 1) / variants))
                if variants * len(kinds) > 1:
                    s = rng.uniform(.88, 1.12) if v % 2 == 0 else rng.uniform(.62, 1.35); m.actuator_forcerange[:] *= min(1.2, max(s, .7)); m.actuator_gainprm[:, 0] *= s; m.actuator_biasprm[:, 1] *= s; m.actuator_biasprm[:, 2] *= rng.uniform(.85, 1.2)
                    f = rng.uniform(.92, 1.08, m.nbody); m.body_mass[:] *= f; m.body_inertia[:] *= f[:, None]
                p = p[:-3] + 'mjb'; mujoco.mj_saveModel(m, p, None); paths.append(p); self.kinds.append(k)
        self.scale = SCALE_WALK if mode == 0 else SCALE_UP
        arr = (C.c_char_p * len(paths))(*[p.encode() for p in paths])
        ne, sc = NEUTRAL.copy(), self.scale.copy()
        self.h = C.c_void_p(L.env_new(n, nthr, mode, arr, len(paths), ne.ctypes.data_as(C.c_void_p), sc.ctypes.data_as(C.c_void_p), C.c_uint64(seed)))
        assert self.h.value
        self.n = n; self.mode = mode
        self.obs = np.zeros((n, NOBS), np.float32); self.priv = np.zeros((n, NOBS + NPRIV), np.float32)
        self.rew = np.zeros(n, np.float32); self.done = np.zeros(n, np.uint8); self.tout = np.zeros(n, np.uint8)
        self.nq = L.env_nq(self.h)

    def params(self, w, p):
        names = (W0, W1, W2)[self.mode]
        a = np.zeros(NW, np.float32); b = np.zeros(NP, np.float32)
        for k, v in w.items(): a[names[k]] = v
        for k, v in p.items(): b[P[k]] = v
        self.lib.env_param(self.h, a.ctypes.data_as(C.c_void_p), b.ctypes.data_as(C.c_void_p))

    def reset(self, stagger=False):
        self.lib.env_reset(self.h, self._p(self.obs), self._p(self.priv), int(stagger)); return self.obs, self.priv

    def step(self, a):
        a = np.ascontiguousarray(a, np.float32)
        self.lib.env_step(self.h, self._p(a), self._p(self.obs), self._p(self.priv), self._p(self.rew), self._p(self.done), self._p(self.tout))
        return self.obs, self.priv, self.rew, self.done, self.tout

    def stats(self):
        o = np.zeros(NW); self.lib.env_stats(self.h, self._p(o)); return o

    def ladder(self):
        o = np.zeros(48); self.lib.env_ladder(self.h, self._p(o)); return o

    def cmd(self, i, c, hold=10**8):
        c = np.array(c, float); self.lib.env_cmd(self.h, i, self._p(c), hold)

    def qpos(self, i):
        q = np.zeros(self.nq); self.lib.env_qpos(self.h, i, self._p(q)); return q

    _p = staticmethod(lambda a: a.ctypes.data_as(C.c_void_p))


# left/right mirror of the observation and the action, used to teach both sides at once
def mirror():
    def swap_joint(n):
        return n[:-2] + ('_R' if n[-2:] == '_L' else '_L') if n[-2:] in ('_L', '_R') else n
    jp = np.array([NAMES.index(swap_joint(n)) for n in NAMES])
    js = np.array([-1.0 if n in ('waist_yaw', 'waist_roll') else 1.0 for n in NAMES])
    perm, sign = np.arange(NOBS), np.ones(NOBS)
    sign[[1, 3, 5, 7]] = -1
    for b in (9, 32, 55): perm[b:b + 23] = b + jp; sign[b:b + 23] = js
    sign[[79, 80]] = -1; sign[85] = -1
    perm[87:93] = [90, 91, 92, 87, 88, 89]; sign[[88, 91]] = -1
    perm[93:97] = [95, 96, 93, 94]; sign[[94, 96]] = -1
    perm[97:99] = [98, 97]; sign[100] = -1; perm[102:104] = [103, 102]
    for a in range(8):
        for b in range(3): perm[104 + 3 * a + b] = 104 + 3 * a + 2 - b
    pp = np.concatenate([perm, NOBS + np.array([0, 1, 2, 4, 3])]); ps = np.concatenate([sign, [1, -1, 1, 1, 1]])
    return (perm, sign.astype(np.float32)), (pp, ps.astype(np.float32)), (jp, js.astype(np.float32))
