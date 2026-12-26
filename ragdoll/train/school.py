"""Hands the standing skill of a walking brain to a fresh getting-up brain.

    python school.py walk.npz getup_start.npz

A walking brain has only ever felt the world upright, so its senses are scaled for that and it is
nearly blind on the floor. Here a new brain, with senses scaled for lying about, copies what the
walker does while standing up out of a squat. What to do on the floor it still has to find out itself.
"""
import sys, numpy as np, jax, jax.numpy as jnp
import gym as G, ppo

src, dst = sys.argv[1:3]; NO, NPO, NA = G.NOBS, G.NOBS + G.NPRIV, G.NA
p, on, _ = ppo.load(src); (p, on) = ppo.walker_to_getup(p, on); ot = [jnp.array(a) for a in on]
teach = jax.jit(lambda o: ppo.mlp(p['pi'], jnp.clip((o - ot[0]) / ot[1], -8, 8)))
(op, os_), (pp, ps), (jp, js) = G.mirror(); rng = np.random.default_rng(0)
env = G.Gym(2048, 1); base = dict(ppo.UP_P, LADDER=0)

def roll(brain, spare, T, noise, relabel=True):
    env.params(ppo.UP_W, dict(base, SPARE=spare)); env.reset(False); O, Q, A = [], [], []
    for t in range(T):
        o = env.obs.copy(); a = np.asarray(brain(o)); O.append(o); Q.append(env.priv.copy()); A.append(np.asarray(teach(o)) if relabel else a)
        env.step(a + noise * rng.normal(size=a.shape).astype(np.float32))
    return np.concatenate(O), np.concatenate(Q), np.concatenate(A)

up = roll(teach, 1.0, 150, .2); floor = roll(lambda o: np.zeros((len(o), NA), np.float32), 0.0, 100, .4, False)
def scales(x, y, pe, sg):
    z = np.concatenate([x[::4], y[::2]]); m, v = z.mean(0), z.var(0); m = .5 * (m + m[pe] * sg); v = .5 * (v + v[pe]); s = np.sqrt(v + 1e-4)
    m[78:83] = 0; s[78:83] = 1; m[102:128] = 0; s[102:104] = .5; s[104:128] = .3; m[128:] = 0; s[128:] = 1; return m.astype(np.float32), s.astype(np.float32)
o1, q1 = scales(up[0], floor[0], op, os_), scales(up[1], floor[1], pp, ps)

k = jax.random.PRNGKey(1); new = ppo.init(k, (NO, 256, 192, 128, NA), 0.01); m = jax.tree.map(jnp.zeros_like, new); v = jax.tree.map(jnp.zeros_like, new); t = 0
norm = lambda o: jnp.clip((o - o1[0]) / o1[1], -8, 8)
def loss(n, o, a, w): return jnp.mean(w * jnp.mean((ppo.mlp(n, norm(o)) - a) ** 2, -1)) + jnp.mean(w * jnp.mean((ppo.mlp(n, norm(o[:, op] * os_)) - a[:, jp] * js) ** 2, -1))
@jax.jit
def fit(n, m, v, t, o, a, w, lr):
    l, g = jax.value_and_grad(loss)(n, o, a, w); m = jax.tree.map(lambda x, y: .9 * x + .1 * y, m, g); v = jax.tree.map(lambda x, y: .999 * x + .001 * y * y, v, g)
    return jax.tree.map(lambda q, x, y: q - lr * (x / (1 - .9 ** t)) / (jnp.sqrt(y / (1 - .999 ** t)) + 1e-8), n, m, v), m, v, l
O, A, W = up[0], up[2], np.ones(len(up[0]), np.float32); O = np.concatenate([O, floor[0]]); A = np.concatenate([A, floor[2] * 0]); W = np.concatenate([W, np.full(len(floor[0]), .02, np.float32)])
for lesson in range(4):                                    # watch, copy, try it himself, be corrected
    for i in range(1500):
        t += 1; I = rng.integers(0, len(O), 4096); new, m, v, l = fit(new, m, v, t, O[I], A[I], W[I], 1e-3 * (1 - .8 * i / 1500))
    me = jax.jit(lambda o: ppo.mlp(new, norm(o))); x = roll(me, 1.0, 150, .1); h = env.obs[:, 83] + .945
    print(f'lesson {lesson}: miss {float(l):.4f}, standing after 3 s: {np.mean(h > .84) * 100:.0f}%', flush=True)
    O = np.concatenate([O, x[0]]); A = np.concatenate([A, x[2]]); W = np.concatenate([W, np.ones(len(x[0]), np.float32)])
ppo.save(dst, dict(p=dict(pi=new, v=ppo.init(jax.random.PRNGKey(2), (NPO, 256, 192, 128, 1), 1.0), ls=np.zeros(NA, np.float32)), on=o1, pn=q1))
