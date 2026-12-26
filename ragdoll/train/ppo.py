"""Trial and error (PPO) for the dummy's brain, on the CPU.

  python train/ppo.py walk  runs/walk  --iters 1500
  python train/ppo.py getup runs/getup --iters 1500
  python train/ppo.py walk  runs/walk2 --init runs/walk/last.npz --set VXMAX=3.2 --w slide=-0.3

There is no motion data anywhere in here: the only teacher is the reward in env.cpp.
"""
import argparse, json, os, sys, time
import numpy as np, jax, jax.numpy as jnp
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gym as G

HID = (256, 192, 128)
WALK_W = dict(track_lin=2.0, headway=1.0, step_time=2.0, limp=-0.7, track_yaw=1.0, alive=0.4, height=2.4, torso=1.8, stride=2.0, both_feet=0.5, slide=-0.25, clearance=-0.6,
              gap=-1.0, toes=-0.5, act_rate=-0.012, act_jerk=-0.004, torque=-0.15, acc=-0.0012, limits=-1.0, hip_dev=-0.8, arm_dev=-0.12,
              waist_dev=-0.6, power=-0.15, impact=-0.5, angmom=-0.15, bounce=-0.4, fall=-2.0, pelvis_up=-1.0, stand_still=-0.25)
WALK_P = dict(VXMAX=1.6, VXMIN=-0.6, VY=0.4, WZ=1.0, PUSH=0, CROUCH=0, BEND=0, ARM=0, LOAD=0, STAND=0.3, EPLEN=1000, NOISE=1, STRIDE=0.38)
UP_W = dict(head_h=1.0, head_h3=2.0, chest_up=0.4, pelvis_up=0.4, feet_under=1.5, hips_h=1.5, up=1.5, up_pose=1.5, up_still=1.0, up_feet=0.5, crossed=-1.0,
            act_rate=-0.012, act_jerk=-0.004, torque=-0.06, acc=-0.0008, limits=-0.3, hip_dev=-0.1, power=-0.15, impact=-0.3, speed=-1.0, spin=-0.15, airborne=-2.0, feet_up=-0.3, joint_speed=-0.1)
UP_P = dict(EPLEN=350, NOISE=1, FALLH=1.1, SPARE=0.35, LADDER=0.6)
FALL_W = dict(calm=1.0, head=-8.0, trunk=-6.0, hands=5.0, shock=-2.5, rest=0.8, head_low=-1.5, whirl=-0.05, act_rate=-0.01, act_jerk=-0.003, torque=-0.05, acc=-0.0004, limits=-0.3, power=-0.05, joint_speed=-0.03)
FALL_P = dict(EPLEN=110, NOISE=1, FALLH=2.2)
LESSONS = dict(walk=(WALK_W, WALK_P), getup=(UP_W, UP_P), fall=(FALL_W, FALL_P))


def init(key, sizes, last):
    ks = jax.random.split(key, len(sizes)); out = []
    for i, (a, b) in enumerate(zip(sizes[:-1], sizes[1:])):
        W = jax.nn.initializers.orthogonal(last if i == len(sizes) - 2 else 1.41)(ks[i], (a, b), jnp.float32)
        out.append((W, jnp.zeros(b, jnp.float32)))
    return out


def mlp(ps, x):
    for W, b in ps[:-1]: x = jax.nn.elu(x @ W + b)
    return x @ ps[-1][0] + ps[-1][1]


def rungs(q): return ''.join(str(int(min(9, 10 * x))) for x in q)      # squat ... floor, 0 never to 9 always


def logp(mu, ls, a):
    return jnp.sum(-0.5 * ((a - mu) / jnp.exp(ls)) ** 2 - ls - 0.9189385, -1)


def save(path, st):
    d = {'std': np.asarray(st['p']['ls']), 'on': np.stack([st['on'][0], st['on'][1]]), 'pn': np.stack([st['pn'][0], st['pn'][1]])}
    for k in ('pi', 'v'):
        for i, (W, b) in enumerate(st['p'][k]): d[f'{k}_W{i}'] = np.asarray(W); d[f'{k}_b{i}'] = np.asarray(b)
    np.savez(path + ".tmp.npz", **d); os.replace(path + ".tmp.npz", path)


def load(path):
    z = np.load(path); p = {'ls': jnp.array(z['std'])}
    for k in ('pi', 'v'):
        n = len([f for f in z.files if f.startswith(k + '_W')]); p[k] = [(jnp.array(z[f'{k}_W{i}']), jnp.array(z[f'{k}_b{i}'])) for i in range(n)]
    return p, list(z['on']), list(z['pn'])


def walker_to_getup(p, on):
    """Same thoughts, bigger muscles range: a walking brain re-scaled so that it moves the joints identically as a getting-up brain."""
    r = (G.SCALE_UP / G.SCALE_WALK).astype(np.float32); W, b = p['pi'][-1]; p['pi'][-1] = (W / r, b / r); on = [a.copy() for a in on]; on[0][55:78] /= r; on[1][55:78] /= r
    return p, on


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('mode'); ap.add_argument('out'); ap.add_argument('--iters', type=int, default=1000)
    ap.add_argument('--n', type=int, default=2048); ap.add_argument('--T', type=int, default=24)
    ap.add_argument('--init'); ap.add_argument('--from-walker', action='store_true'); ap.add_argument('--std', type=float); ap.add_argument('--lr', type=float, default=1e-3); ap.add_argument('--lrmax', type=float, default=1e-3)
    ap.add_argument('--ent', type=float, default=0.004); ap.add_argument('--gamma', type=float, default=0.99)
    ap.add_argument('--epochs', type=int, default=4); ap.add_argument('--mb', type=int, default=4); ap.add_argument('--kl', type=float, default=0.01)
    ap.add_argument('--kinds', default='flat'); ap.add_argument('--variants', type=int, default=8); ap.add_argument('--seed', type=int, default=0)
    ap.add_argument('--w', nargs='*', default=[]); ap.add_argument('--set', nargs='*', default=[]); ap.add_argument('--ramp', nargs='*', default=[], help='PARAM=from:to:start:end')
    ap.add_argument('--gentle', default='', help='from:to:start:end scale on the effort/style penalties, so he learns to stand before he learns to be tidy')
    ap.add_argument('--minstd', type=float, default=0.12)
    A = ap.parse_args(); os.makedirs(A.out, exist_ok=True)
    mode = list(LESSONS).index(A.mode); w, prm = map(dict, LESSONS[A.mode])
    for s in A.w: k, v = s.split('='); w[k] = float(v)
    for s in A.set: k, v = s.split('='); prm[k] = float(v)
    ramps = {s.split('=')[0]: tuple(map(float, s.split('=')[1].split(':'))) for s in A.ramp}
    json.dump(dict(args=vars(A), w=w, p=prm), open(A.out + '/config.json', 'w'), indent=1)

    env = G.Gym(A.n, mode, tuple(A.kinds.split(',')), seed=A.seed, variants=A.variants)
    env.params(w, prm); gentle = tuple(map(float, A.gentle.split(':'))) if A.gentle else None
    (op, os_), (pp, ps), (jp, js) = [(jnp.array(a), jnp.array(b)) for a, b in G.mirror()]
    NO, NPO, NA = G.NOBS, G.NOBS + G.NPRIV, G.NA
    k = jax.random.PRNGKey(A.seed); k, k1, k2 = jax.random.split(k, 3)
    if A.init:
        params, on, pn = load(A.init)
        if A.from_walker:                              # keep the body sense and balance, start judging from scratch
            params, on = walker_to_getup(params, on); pn[0][:NO] = on[0]; pn[1][:NO] = on[1]; params['v'] = init(k2, (NPO,) + HID + (1,), 1.0)
        if A.std: params['ls'] = jnp.full(NA, np.log(A.std), jnp.float32)
    else:
        params = {'pi': init(k1, (NO,) + HID + (NA,), 0.01), 'v': init(k2, (NPO,) + HID + (1,), 1.0), 'ls': jnp.full(NA, np.log(A.std or 0.8), jnp.float32)}
        on = [np.zeros(NO, np.float32), np.ones(NO, np.float32)]; pn = [np.zeros(NPO, np.float32), np.ones(NPO, np.float32)]
    count = 1e-2 if not A.init else 5e7

    def fix(st):                                       # orders, flags and the ground scan keep fixed scales
        st[0][78:83] = 0; st[1][78:83] = 1; st[0][102:128] = 0; st[1][102:104] = .5; st[1][104:128] = .3
        st[0][128:] = 0; st[1][128:] = 1
    fix(on); fix(pn)
    vals = [1.0]

    @jax.jit
    def act(p, on, pn, o, q, key):
        mu = mlp(p['pi'], jnp.clip((o - on[0]) / on[1], -8, 8)); a = mu + jnp.exp(p['ls']) * jax.random.normal(key, mu.shape)
        return a, logp(mu, p['ls'], a), mu, mlp(p['v'], jnp.clip((q - pn[0]) / pn[1], -8, 8))[:, 0]

    @jax.jit
    def value(p, pn, q): return mlp(p['v'], jnp.clip((q - pn[0]) / pn[1], -8, 8))[:, 0]

    def loss(p, on, pn, b):
        o, q, a, lp0, mu0, ls0, adv, ret, v0 = b
        # learn the left-handed and right-handed version of every experience together
        o = jnp.concatenate([o, o[:, op] * os_]); q = jnp.concatenate([q, q[:, pp] * ps]); a = jnp.concatenate([a, a[:, jp] * js]); mu0 = jnp.concatenate([mu0, mu0[:, jp] * js])
        lp0, adv, ret, v0 = [jnp.concatenate([x, x]) for x in (lp0, adv, ret, v0)]
        mu = mlp(p['pi'], jnp.clip((o - on[0]) / on[1], -8, 8)); lp = logp(mu, p['ls'], a); r = jnp.exp(lp - lp0)
        pl = -jnp.mean(jnp.minimum(r * adv, jnp.clip(r, 0.8, 1.2) * adv))
        v = mlp(p['v'], jnp.clip((q - pn[0]) / pn[1], -8, 8))[:, 0]; vc = v0 + jnp.clip(v - v0, -0.2, 0.2)
        vl = jnp.mean(jnp.maximum((v - ret) ** 2, (vc - ret) ** 2))
        half = mu0.shape[0] // 2                       # how far he moved from what he actually did (not from its mirror image)
        kl = jnp.mean(jnp.sum(p['ls'] - ls0 + (jnp.exp(2 * ls0) + (mu0 - mu)[:half] ** 2) / (2 * jnp.exp(2 * p['ls'])) - 0.5, -1))
        return pl + vl - A.ent * jnp.sum(p['ls']), (kl, vl)

    @jax.jit
    def update(p, m, v, t, lr, on, pn, b):
        (_, (kl, vl)), g = jax.value_and_grad(loss, has_aux=True)(p, on, pn, b)
        gn = jnp.sqrt(sum(jnp.sum(x ** 2) for x in jax.tree.leaves(g))); g = jax.tree.map(lambda x: x * jnp.minimum(1, 1 / (gn + 1e-8)), g)
        lr = jnp.where(kl > 2 * A.kl, jnp.maximum(1e-5, lr / 1.5), jnp.where(kl < A.kl / 2, jnp.minimum(A.lrmax, lr * 1.5), lr))
        m = jax.tree.map(lambda a, x: 0.9 * a + 0.1 * x, m, g); v = jax.tree.map(lambda a, x: 0.999 * a + 0.001 * x * x, v, g)
        p = jax.tree.map(lambda q, a, c: q - lr * (a / (1 - 0.9 ** t)) / (jnp.sqrt(c / (1 - 0.999 ** t)) + 1e-8), p, m, v)
        p['ls'] = jnp.maximum(p['ls'], jnp.log(A.minstd))
        return p, m, v, lr, kl, vl

    m = jax.tree.map(jnp.zeros_like, params); v = jax.tree.map(jnp.zeros_like, params); lr = A.lr; t = 0
    T, N = A.T, A.n; B = {k: np.zeros((T, N) + s, np.float32) for k, s in dict(o=(NO,), q=(NPO,), a=(NA,), lp=(), mu=(NA,), v=(), r=(), d=(), z=()).items()}
    env.reset(True); names = {v: k for k, v in (G.W0, G.W1, G.W2)[mode].items()}; t0 = time.time(); rng = np.random.default_rng(A.seed); best = -1e9
    log = open(A.out + '/log.txt', 'a')
    for it in range(1, A.iters + 1):
        if gentle:
            a, b, i0, i1 = gentle; f = a + (b - a) * min(1, max(0, (it - i0) / (i1 - i0)))
            env.params({kk: v * f if v < 0 and kk != 'fall' else v for kk, v in w.items()}, prm)
        if ramps:
            for kk, (a, b, i0, i1) in ramps.items(): prm[kk] = a + (b - a) * min(1, max(0, (it - i0) / (i1 - i0)))
            env.params({kk: v * f if gentle and v < 0 and kk != 'fall' else v for kk, v in w.items()}, prm)
        for s in range(T):
            o, q = env.obs.copy(), env.priv.copy(); k, kk = jax.random.split(k)
            a, lp, mu, val = [np.asarray(x) for x in act(params, on, pn, o, q, kk)]
            _, _, r, d, z = env.step(a)
            B['o'][s] = o; B['q'][s] = q; B['a'][s] = a; B['lp'][s] = lp; B['mu'][s] = mu; B['v'][s] = val
            B['r'][s] = r + A.gamma * val * z; B['d'][s] = d | z
        nv = np.asarray(value(params, pn, env.priv)); adv = np.zeros((T, N), np.float32); g = 0
        for s in reversed(range(T)):
            nd = 1 - B['d'][s]; delta = B['r'][s] + A.gamma * nv * nd - B['v'][s]; g = delta + A.gamma * 0.95 * nd * g; adv[s] = g; nv = B['v'][s]
        ret = adv + B['v']; adv = (adv - adv.mean()) / (adv.std() + 1e-8)
        fl = lambda x: x.reshape((-1,) + x.shape[2:])
        data = [fl(x) for x in (B['o'], B['q'], B['a'], B['lp'], B['mu'])]; ls0 = params['ls']; rest = [fl(adv), fl(ret), fl(B['v'])]
        idx = rng.permutation(T * N); sz = T * N // A.mb; kls = []
        for ep in range(A.epochs):
            for j in range(A.mb):
                I = idx[j * sz:(j + 1) * sz]; t += 1
                b = [x[I] for x in data] + [ls0] + [x[I] for x in rest]
                params, m, v, lr, kl, vl = update(params, m, v, t, lr, on, pn, b); kls.append(float(kl))
        # running scales for the senses, kept left/right symmetric
        for st, x, pe, sg in ((on, data[0], np.asarray(op), np.asarray(os_)), (pn, data[1], np.asarray(pp), np.asarray(ps))):
            mu_, va = x.mean(0), x.var(0); mu_ = .5 * (mu_ + mu_[pe] * sg); va = .5 * (va + va[pe]); f = min(1.0, len(x) / (count + len(x))); f = max(f, 1e-3 if not A.init else 2e-4)
            var = st[1] ** 2; dlt = mu_ - st[0]; var = (1 - f) * var + f * va + f * (1 - f) * dlt ** 2; st[0] = (st[0] + f * dlt).astype(np.float32); st[1] = np.sqrt(var + 1e-4).astype(np.float32)
            fix(st)
        count += T * N
        s_ = env.stats() / (T * N); score = B['r'].mean()
        if it % 10 == 0 or it == 1:
            tl = ' '.join(f'{names[i]}={s_[i] * w.get(names[i], 0):.3f}' for i in range(30) if i in names and w.get(names[i], 0))
            msg = (f'it {it} {time.time() - t0:.0f}s rew {score * 50:.3f} fall/s {s_[39] * 50:.4f} {f'low {s_[35]:.3f} popup/s {s_[37] / max(s_[35], 1e-9) * 50:.2f}' if mode == 0 else f'up {s_[37]:.2f} upEnd {s_[35] / max(s_[38], 1e-9):.2f} back {rungs(env.ladder()[:24])} belly {rungs(env.ladder()[24:])}'} dvx {s_[34] / max(s_[36], 1e-9):.3f} '
                   f'std {float(jnp.exp(params["ls"]).mean()):.3f} lr {float(lr):.1e} kl {np.mean(kls):.4f} vl {float(vl):.3f} | {tl}')
            print(msg, flush=True); log.write(msg + '\n'); log.flush()
        if it % 50 == 0 or it == A.iters: save(A.out + '/last.npz', dict(p=params, on=on, pn=pn))
        if it % 500 == 0: save(A.out + f'/it{it}.npz', dict(p=params, on=on, pn=pn))


if __name__ == '__main__': main()
