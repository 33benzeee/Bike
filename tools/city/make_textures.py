"""Shared texture set for the metropolis. Starts from the CC0 Quaternius Downtown textures and
adds the tiling materials they lack. Usage: make_textures.py <quaternius_png_dir> <out_dir>"""
import sys, os, glob, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7); random.seed(7)
N = 512
def load(n, size=N): return np.asarray(Image.open(f'{SRC}/{n}.png').convert('RGB').resize((size, size), Image.LANCZOS), np.float32) / 255
def save(n, a, q=86):
    if isinstance(a, np.ndarray):
        if a.ndim == 2: a = np.repeat(a[..., None], 3, 2)
        a = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    a.convert('RGB').save(f'{OUT}/{n}.jpg', quality=q, optimize=True)
def lum(a): return a @ np.array([.3, .59, .11], np.float32)
def noise(n=N, beta=1.6, seed=0):
    """tileable 1/f noise, 0..1"""
    r = np.random.default_rng(seed); f = np.fft.fftfreq(n)
    k = np.hypot(*np.meshgrid(f, f)); k[0, 0] = 1
    s = np.fft.fft2(r.standard_normal((n, n))) / k ** beta; s[0, 0] = 0
    v = np.real(np.fft.ifft2(s)); v = (v - v.mean()) / v.std()
    return np.clip(v / 5 + .5, 0, 1).astype(np.float32)
def normal(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5
def neutral(a, mean, contrast=1., hue=.0):
    l = lum(a); g = np.clip(mean + (l - l.mean()) * contrast / max(l.mean(), .2) * mean, 0, 1)[..., None]
    c = a / np.maximum(a.mean((0, 1), keepdims=True), 1e-3); c = c / np.maximum(lum(c)[..., None], 1e-3)
    return np.clip(g * (1 + (c - 1) * hue), 0, 1)

# ---- masonry -----------------------------------------------------------------------------------
save('brick', neutral(load('T_RedBrick_BaseColor'), .74, .9, .45)); save('brick_n', load('T_RedBrick_Normal'), 90)
conc = load('T_Concrete_BaseColor'); g = noise(seed=1); fine = noise(beta=.5, seed=2)
save('concrete', neutral(conc, .72, .55, .3)); save('concrete_n', load('T_Concrete_Normal'), 88)
save('smooth', np.clip(.86 + (lum(neutral(conc, .8, .25)) - .8) + (g - .5) * .10 + (fine - .5) * .05, 0, 1))
def blocks(cols, rows, joint, vary, seed):
    r = np.random.default_rng(seed); v = np.ones((N, N), np.float32); h = np.ones((N, N), np.float32)
    ch = N / rows; cw = N / cols
    for j in range(rows):
        off = (cw / 2 if j % 2 else 0)
        for i in range(cols + 1):
            x0, x1, y0, y1 = i * cw - off, (i + 1) * cw - off, j * ch, (j + 1) * ch
            key = np.random.default_rng(seed * 1000 + j * 50 + i % cols).random()
            v[int(y0):int(y1), max(0, int(x0)):max(0, int(x1))] = 1 + (key - .5) * vary
            for xx in (x0,):
                a = int(xx) % N; h[int(y0):int(y1), a:a + joint] = 0
        h[int(j * ch):int(j * ch) + joint, :] = 0
    return v, h
v, h = blocks(2, 4, 4, .10, 3); hb = np.asarray(Image.fromarray((h * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1)), np.float32) / 255
save('stone', np.clip((.84 + (g - .5) * .16 + (fine - .5) * .08) * v * (.66 + .34 * hb), 0, 1)); save('stone_n', normal(hb + g * .3, 2.2), 90)
v, h = blocks(4, 8, 3, .22, 5); hb = np.asarray(Image.fromarray((h * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255
save('pavers', np.clip((.76 + (g - .5) * .2 + (fine - .5) * .12) * v * (.6 + .4 * hb), 0, 1)); save('pavers_n', normal(hb, 2), 88)
# ---- ground ------------------------------------------------------------------------------------
asp = load('T_Concrete_Asphalt_BaseColor'); grit = noise(beta=.25, seed=9)
a = neutral(asp, .30, .30, .4) + ((grit - .5) * .16 + (noise(seed=11) - .5) * .10)[..., None]
im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
for k in range(5):
    x, y = rng.integers(60, 450, 2)
    for _ in range(26):
        nx, ny = x + rng.integers(-9, 10), y + rng.integers(2, 9); d.line([x, y, nx, ny], fill=(46, 46, 47), width=1); x, y = nx, ny
save('asphalt', im, 82)
j = np.ones((N, N), np.float32); j[:3, :] = 0; j[N // 2:N // 2 + 3, :] = 0; j[:, :3] = 0; j[:, N // 2:N // 2 + 3] = 0
jb = np.asarray(Image.fromarray((j * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255
tone = np.ones((N, N), np.float32); tone[:256, :256] = .97; tone[256:, 256:] = 1.03; tone[:256, 256:] = 1.01
side = neutral(conc, .66, .35, .3) * (tone * (.62 + .38 * jb))[..., None] + ((grit - .5) * .10)[..., None]
for _ in range(38):   # chewing-gum spots: every American sidewalk has them
    x, y = rng.integers(8, N - 8, 2); rr = rng.integers(2, 4); yy, xx = np.ogrid[:N, :N]; side[(xx - x) ** 2 + (yy - y) ** 2 < rr * rr] *= .72
save('sidewalk', side); save('sidewalk_n', normal(jb, 1.6), 88)
gr = noise(beta=.7, seed=21); gl = noise(beta=1.8, seed=22)
save('grass', np.stack([.27 + gr * .16 + gl * .10, .40 + gr * .22 + gl * .07, .17 + gr * .10], -1) * (.86 + .28 * grit[..., None]))
save('dirt', load('T_Dirt_BaseColor') * 1.35)
save('sand', np.stack([.80 + (fine - .5) * .2, .73 + (fine - .5) * .2, .57 + (fine - .5) * .18], -1) * (.9 + .2 * g[..., None]))
save('gravel', np.clip(.62 + (grit - .5) * .55 + (g - .5) * .18, 0, 1))
save('water', np.stack([.10 + gl * .05, .24 + gl * .09, .31 + gl * .10], -1)); save('water_n', normal(noise(beta=1.5, seed=31), 9), 85)
# ---- cladding and roofs --------------------------------------------------------------------------
y = np.arange(N)
s = (y % 64) / 64; prof = np.repeat(s[:, None], N, 1).astype(np.float32)
base = .86 - (s < .06)[:, None] * .34 - ((s >= .06) & (s < .14))[:, None] * .10 + (noise(beta=1., seed=41) - .5) * .08
save('siding', np.clip(base, 0, 1)); save('siding_n', normal(prof, 1.2), 88)
w = np.sin(np.arange(N) / N * 2 * np.pi * 8).astype(np.float32); hh = np.repeat(w[None], N, 0) * .5 + .5
save('corrugated', np.clip(.66 + hh * .22 + (g - .5) * .16, 0, 1)); save('corrugated_n', normal(hh, 9), 88)
save('slate', neutral(load('T_RoofSlate_BaseColor'), .62, .8, .2)); save('slate_n', load('T_RoofSlate_Normal'), 88)
sh = np.zeros((N, N), np.float32); hs = np.zeros((N, N), np.float32)
for r_ in range(16):
    for c in range(9):
        x0 = int(c * 64 - (32 if r_ % 2 else 0)); t = np.random.default_rng(r_ * 97 + c % 8).random()
        ys = slice(r_ * 32, r_ * 32 + 32); xs = slice(max(0, x0), max(0, x0 + 64)); sh[ys, xs] = .62 + t * .20
        sh[r_ * 32:r_ * 32 + 4, xs] *= .55; sh[ys, max(0, x0):max(0, x0) + 2] *= .7; hs[ys, xs] = np.linspace(0, 1, 32)[:, None]
save('shingle', np.clip(sh + (grit - .5) * .22, 0, 1)); save('shingle_n', normal(hs, 1.4), 86)
save('tar', np.clip(.70 + (g - .5) * .22 + (grit - .5) * .18, 0, 1))
wood = np.zeros((N, N, 3), np.float32)
for b in range(8):
    t = .85 + .3 * np.random.default_rng(b).random(); st = np.repeat(noise(beta=1.1, seed=60 + b)[:, b:b + 1], 64, 1) * .35 + noise(beta=.6, seed=70 + b)[:, :64] * .12
    wood[:, b * 64:b * 64 + 64] = (np.array([.66, .53, .40]) * t)[None, None] * (.75 + st[..., None]); wood[:, b * 64:b * 64 + 3] *= .4
save('wood', wood)

# ---- windows: 4x4 cells, one cell is one window (room behind glass) --------------------------------
def font(sz, name='DejaVuSans-Bold.ttf'):
    for p in (f'/usr/share/fonts/truetype/dejavu/{name}', f'/usr/share/fonts/truetype/liberation/{name}', name):
        try: return ImageFont.truetype(p, sz)
        except OSError: pass
    return ImageFont.load_default(sz)
def grad(w, h, c0, c1):
    t = np.linspace(0, 1, h)[:, None, None]; return Image.fromarray(np.clip(np.repeat((np.array(c0) * (1 - t) + np.array(c1) * t), w, 1), 0, 255).astype(np.uint8))
def window_atlas(name, cell, office):
    A = Image.new('RGB', (cell[0] * 4, cell[1] * 4)); W, H = cell
    for k in range(16):
        r = random.Random(k * 13 + office); lit = r.random() < (.30 if office else .22)
        c = grad(W, H, (62, 80, 94) if office else (58, 66, 74), (30, 40, 50) if office else (24, 27, 32)); d = ImageDraw.Draw(c)
        if lit:
            warm = (196, 172, 126) if not office else (190, 198, 192); c = grad(W, H, warm, tuple(int(x * .55) for x in warm)); d = ImageDraw.Draw(c)
        if office:
            for q in range(2): d.rectangle([W * .1 + q * W * .45, H * .06, W * .42 + q * W * .45, H * .10], fill=(226, 232, 226) if lit else (84, 98, 110))
            if r.random() < .6:
                y1 = H * r.choice([.25, .4, .55, .8]); col = r.choice([(150, 152, 148), (124, 130, 134), (168, 164, 152)])
                for yy in range(0, int(y1), 5): d.line([0, yy, W, yy], fill=col, width=3)
            x0 = W * r.random() * .5; d.rectangle([x0, H * .72, x0 + W * (.2 + r.random() * .3), H], fill=(26, 30, 36))
        else:
            m = r.choice(['shade', 'curtain', 'curtain', 'half', 'none', 'blind'])
            col = r.choice([(206, 198, 180), (188, 182, 172), (172, 150, 128), (150, 160, 166), (214, 210, 202), (146, 112, 100)])
            if m == 'shade': d.rectangle([0, 0, W, H * r.choice([.3, .5, .65])], fill=col)
            if m == 'blind':
                for yy in range(0, int(H * r.choice([.5, 1])), 6): d.line([0, yy, W, yy], fill=col, width=3)
            if m in ('curtain', 'half'):
                f = r.choice([.2, .28, .36])
                for s_ in ((0, f), (1 - f, 1)) if m == 'curtain' else ((0, .42),):
                    for q in range(int(W * s_[0]), int(W * s_[1]), 4):
                        t = .82 + .18 * np.sin(q * .55); d.line([q, 0, q, H], fill=tuple(int(x * t) for x in col), width=4)
        im = np.asarray(c, np.float32); xx, yy = np.meshgrid(np.arange(W) / W, np.arange(H) / H)   # sky reflection sweeping across the pane
        ref = np.clip(1 - np.abs(xx * .6 + yy - (.35 + .5 * r.random())) * 4, 0, 1)[..., None] * (.30 if office else .20) + (1 - yy[..., None]) * .10
        im = im * (1 - ref) + np.array([176, 200, 220]) * ref; im[:, :2] *= .6; im[:, -2:] *= .6; im[:3] *= .5
        A.paste(Image.fromarray(im.astype(np.uint8)), ((k % 4) * W, (k // 4) * H))
    save(name, A, 84)
window_atlas('win_res', (128, 192), 0); window_atlas('win_off', (192, 192), 1)

# ---- shopfronts: 4x2 cells; what you see through a shop window --------------------------------------
W, H = 256, 256; A = Image.new('RGB', (W * 4, H * 2)); r = random.Random(4)
kinds = ['deli', 'cloth', 'cafe', 'books', 'phones', 'grocery', 'lobby', 'dark']
for k, kind in enumerate(kinds):
    c = grad(W, H, (208, 196, 164), (124, 108, 88)) if kind != 'dark' else grad(W, H, (50, 58, 66), (22, 25, 30)); d = ImageDraw.Draw(c)
    if kind != 'dark':
        d.polygon([(0, H), (W, H), (W * .8, H * .72), (W * .2, H * .72)], fill=(116, 96, 76)); d.rectangle([W * .2, H * .2, W * .8, H * .72], fill=(178, 164, 138))
        for q in range(3): d.rectangle([W * (.22 + q * .2), H * .05, W * (.36 + q * .2), H * .08], fill=(255, 250, 230))
    if kind in ('deli', 'grocery', 'books', 'phones'):
        for row in range(4):
            yy = H * (.30 + row * .115); d.rectangle([W * .06, yy + 18, W * .94, yy + 22], fill=(92, 74, 58)); x = W * .07
            while x < W * .92:
                w_ = r.randint(5, 13); hh_ = r.randint(9, 18); d.rectangle([x, yy + 18 - hh_, x + w_ - 1, yy + 17], fill=tuple(r.randint(60, 220) for _ in range(3))); x += w_ + 1
    if kind == 'cloth':
        for q in range(4):
            x = W * (.18 + q * .21); col = tuple(r.randint(50, 210) for _ in range(3)); d.ellipse([x - 8, H * .32, x + 8, H * .40], fill=(222, 206, 188)); d.polygon([(x - 17, H * .42), (x + 17, H * .42), (x + 13, H * .66), (x + 19, H * .9), (x - 19, H * .9), (x - 13, H * .66)], fill=col)
    if kind == 'cafe':
        for q in range(3):
            x = W * (.2 + q * .3); d.ellipse([x - 24, H * .70, x + 24, H * .75], fill=(80, 54, 38)); d.line([x, H * .73, x, H * .93], fill=(50, 40, 34), width=4); d.line([x, 0, x, H * .28], fill=(40, 36, 32), width=2); d.ellipse([x - 13, H * .26, x + 13, H * .36], fill=(255, 226, 150))
    if kind == 'lobby': d.rectangle([W * .3, H * .5, W * .7, H * .72], fill=(94, 70, 52)); d.rectangle([W * .36, H * .24, W * .64, H * .44], fill=(86, 104, 118))
    im = np.asarray(c, np.float32) * .86; xx, yy = np.meshgrid(np.arange(W) / W, np.arange(H) / H); ref = np.clip(1 - np.abs(xx * .8 + yy - 1.0) * 3.2, 0, 1)[..., None] * .22
    A.paste(Image.fromarray((im * (1 - ref) + np.array([190, 208, 222]) * ref).astype(np.uint8)), ((k % 4) * W, (k // 4) * H))
save('shop', A, 84)

# ---- shop signs: 4 columns x 16 rows, 8:1 boards; every business is made up ---------------------------
SIGNS = """CORNER DELI & GROCERY|LUCKY SLICE PIZZA|LAUNDROMAT 24 HRS|HARBOR DRUGS|BAGEL WORKS|KIM'S NAILS|UNION HARDWARE|GOLDEN WOK|MERIDIAN BANK|5TH ST BARBER SHOP|JOE'S DINER|LIQUOR & WINE|TAQUERIA EL SOL|FLOWERS|CITY CYCLES|SHOE REPAIR|BROADWAY BOOKS|PAWN - CASH - GOLD|FRESH FISH MARKET|DRY CLEANERS|THE IRON HORSE PUB|NOODLE HOUSE|PHONE FIX|MIDTOWN OPTICAL|SAL'S BAKERY|GYM 24/7|RECORDS & TAPES|TATTOO|JADE GARDEN|DOLLAR DEPOT|CAFE LUNA|THRIFT|HALAL GRILL|MATTRESS BARN|URGENT CARE|PET SUPPLY|SMOKE SHOP|BURGER YARD|COLISEUM THEATRE|HOTEL ASTER|THE PLAZA GRAND|PARKING|SUPERMARKET|AUTO REPAIR|TIRES|GAS|STEAKHOUSE|SUSHI ZEN|JAZZ CELLAR|COMEDY CLUB|ELECTRONICS|FURNITURE OUTLET|TAX SERVICE|LAW OFFICES|DENTIST|KARATE|POST OFFICE|PUBLIC LIBRARY|SELF STORAGE|STEEL SUPPLY CO.|COLD STORAGE|PRINTING CO.|SCHOOL|HOSPITAL""".split('|')
W, H = 512, 64; A = Image.new('RGB', (W * 4, H * 16)); pal = [((150, 28, 30), (250, 240, 220)), ((24, 74, 48), (248, 228, 160)), ((22, 44, 96), (250, 250, 250)), ((240, 234, 218), (150, 26, 28)), ((26, 26, 28), (248, 208, 90)), ((224, 164, 36), (32, 26, 24)), ((250, 250, 250), (20, 60, 130)), ((84, 32, 84), (250, 230, 200)), ((26, 100, 110), (250, 250, 240)), ((60, 40, 28), (236, 212, 170))]
fonts = ['DejaVuSans-Bold.ttf', 'DejaVuSerif-Bold.ttf', 'LiberationSansNarrow-Bold.ttf', 'LiberationSerif-Bold.ttf']
for k, t in enumerate(SIGNS):
    bg, fg = pal[(k * 7) % len(pal)]; c = Image.new('RGB', (W, H), bg); d = ImageDraw.Draw(c); sz = 44; fn = fonts[k % 4]
    while d.textlength(t, font=font(sz, fn)) > W - 36: sz -= 2
    d.text((W / 2, H / 2 + 1), t, font=font(sz, fn), fill=fg, anchor='mm'); d.rectangle([3, 3, W - 4, H - 4], outline=fg, width=2); A.paste(c, ((k % 4) * W, (k // 4) * H))
save('signs', A, 88)
open(f'{OUT}/signs.txt', 'w').write('\n'.join(f'{i} {s}' for i, s in enumerate(SIGNS)))
# ---- billboards: 4x4 square cells --------------------------------------------------------------------
W = 256; A = Image.new('RGB', (W * 4, W * 4)); ads = [('NOVA', 'COLA'), ('FLY', 'MERIDIAN'), ('KICKS', 'by RIVET'), ('LUMEN', 'PHONE 9'), ('GOTHAMESQUE', 'the musical'), ('BITE', 'BURGERS'), ('VOLT', 'e-motos'), ('AURA', 'parfum'), ('CITY FM', '101.9'), ('DENIM', 'EST. 1921'), ('ORBIT', 'SHOES'), ('CHAMPS', 'TONIGHT 8PM'), ('HOTEL ASTER', 'stay up'), ('SNAX', 'crunch loud'), ('METRO BANK', 'since 1888'), ('DRIVE', 'ELECTRIC')]
for k, (a_, b_) in enumerate(ads):
    r = random.Random(k); c0 = tuple(r.randint(20, 235) for _ in range(3)); c1 = tuple(r.randint(20, 235) for _ in range(3)); c = grad(W, W, c0, c1); d = ImageDraw.Draw(c)
    for q in range(3):
        x, y_, s_ = r.randint(0, W), r.randint(40, W), r.randint(40, 150); d.ellipse([x - s_, y_ - s_, x + s_, y_ + s_], fill=tuple(int(v * .55 + w_ * .45) for v, w_ in zip(c1, (r.randint(80, 255), r.randint(80, 255), r.randint(80, 255)))))
    sz = 74
    while d.textlength(a_, font=font(sz)) > W - 24: sz -= 2
    d.text((W / 2 + 3, W * .42 + 3), a_, font=font(sz), fill=(0, 0, 0), anchor='mm'); d.text((W / 2, W * .42), a_, font=font(sz), fill=(255, 255, 255), anchor='mm'); d.text((W / 2, W * .66), b_, font=font(26), fill=(255, 255, 255), anchor='mm'); A.paste(c, ((k % 4) * W, (k // 4) * W))
save('billboards', A, 86)

# ---- distant facades: 4 bays x 4 floors, wall is light so it can be tinted ------------------------------
res = Image.open(f'{OUT}/win_res.jpg'); off = Image.open(f'{OUT}/win_off.jpg')
def far(name, wall, atlas, wx, wy, extra=None):
    A = Image.fromarray((np.clip(wall, 0, 1) * 255).astype(np.uint8)).convert('RGB').resize((512, 512)); cw, ch = atlas.width // 4, atlas.height // 4; d = ImageDraw.Draw(A)
    for k in range(16):
        w_ = atlas.crop(((k % 4) * cw, (k // 4) * ch, (k % 4 + 1) * cw, (k // 4 + 1) * ch)); x0, y0 = (k % 4) * 128 + 64 - wx * 64, (k // 4) * 128 + 64 - wy * 64
        if wy < .95: d.rectangle([x0 - 4, y0 - 5, x0 + wx * 128 + 4, y0], fill=(120, 116, 110)); d.rectangle([x0 - 4, y0 + wy * 128, x0 + wx * 128 + 4, y0 + wy * 128 + 5], fill=(236, 232, 224))
        A.paste(w_.resize((int(wx * 128), int(wy * 128))), (int(x0), int(y0)))
    save(name, A, 82)
def rd(n): return np.asarray(Image.open(f'{OUT}/{n}.jpg').convert('RGB'), np.float32) / 255
def shrink(a, k=4): t = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((N // k, N // k), Image.LANCZOS), np.float32) / 255; return np.tile(t, (k, k, 1))
far('far_brick', shrink(rd('brick'), 4), res, .40, .56); far('far_stone', shrink(rd('stone'), 4), off, .48, .58); far('far_glass', np.full((N, N, 3), .55, np.float32), off, .93, .88); far('far_strip', shrink(rd('smooth'), 2), off, .97, .50)
# ---- trim sheets used by the Quaternius modules -----------------------------------------------------------
save('q_trim', neutral(load('T_Trim_BaseColor'), .80, .8, .35)); save('q_trim_n', load('T_Trim_Normal'), 88)
save('q_metal', load('T_MetalConcrete_BaseColor') * 1.25); save('q_metal_n', load('T_MetalConcrete_Normal'), 88)
save('q_ornament', load('T_Ornaments_BaseColor') * 1.15); save('q_ornament_n', load('T_Ornaments_Normal'), 88)
z = np.zeros((64, 64, 4), np.uint8); z[:, 16:48] = (232, 232, 226, 255); z[..., :3] = (232, 232, 226); Image.fromarray(z).save(f'{OUT}/zebra.png')      # crosswalk bars, 1.2 m repeat
z = np.zeros((128, 16, 4), np.uint8); z[..., :3] = (232, 232, 226); z[32:64] = (232, 232, 226, 255); Image.fromarray(z).save(f'{OUT}/dash.png')               # lane dashes, 12 m repeat
print(len(glob.glob(OUT + '/*.jpg')), 'textures', sum(os.path.getsize(f) for f in glob.glob(OUT + '/*.jpg')) // 1024, 'KB')
