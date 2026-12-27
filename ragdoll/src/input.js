// Keyboard, mouse, touch and gamepad, boiled down to a few wishes. He decides how.
export class Input {
  constructor(canvas) {
    this.k = new Set(); this.move = [0, 0]; this.look = [0, 0]; this.zoom = 0; this.taps = []; this.once = new Set(); this.touch = false; this.hold = { grab: false, crouch: false, limp: false };
    // keys that belong to whatever has the focus, and not to him
    const taken = (e) => { const t = e.target.closest?.('input,select,button'), c = e.code; if (c === 'Tab') return !!e.target.closest?.('#inspector,#scenes,#menu'); if (!t) return false; return t.tagName === 'SELECT' ? c !== 'Escape' : t.type === 'range' ? /^(Arrow|Home|End|Page)/.test(c) : /^(Space|Enter)/.test(c); };
    addEventListener('keydown', (e) => { if (taken(e) || e.metaKey || e.ctrlKey) return; const c = e.code; if (!e.repeat) { this.k.add(c); this.once.add(c); } if (/^(Arrow|Space|Tab)/.test(c)) e.preventDefault(); this.mode(false); });
    addEventListener('keyup', (e) => this.k.delete(e.code)); addEventListener('blur', () => this.k.clear());
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    const P = new Map(); let pinch = 0;
    canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') this.mode(true); P.set(e.pointerId, { x: e.clientX, y: e.clientY, d: 0, t: performance.now(), b: e.button }); try { canvas.setPointerCapture(e.pointerId); } catch { /* gone already */ } });
    canvas.addEventListener('pointermove', (e) => {
      const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.d += Math.abs(dx) + Math.abs(dy);
      if (P.size === 2) { const [a, b] = [...P.values()], q = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) this.zoom += (pinch - q) * 0.01; pinch = q; } else if (p.d > 5) { this.look[0] += dx; this.look[1] += dy; }
    });
    const end = (e) => { const p = P.get(e.pointerId); P.delete(e.pointerId); pinch = 0; if (p && e.type === 'pointerup' && p.d < 8 && performance.now() - p.t < 350) this.taps.push([e.clientX, e.clientY]); };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('wheel', (e) => { this.zoom += e.deltaY * 0.004; e.preventDefault(); }, { passive: false });
    const st = document.getElementById('stick'), kn = st.firstElementChild; let id = null; this.stick = [0, 0];
    const mv = (e) => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.stick = [x, -y]; kn.style.transform = `translate(${x * 40}px,${y * 40}px)`; };
    st.addEventListener('pointerdown', (e) => { id = e.pointerId; st.setPointerCapture(id); mv(e); }); st.addEventListener('pointermove', (e) => { if (e.pointerId === id) mv(e); });
    const off = this.stickOff = () => { id = null; this.stick = [0, 0]; kn.style.transform = ''; }; st.addEventListener('pointerup', off); st.addEventListener('pointercancel', off);
    for (const b of document.querySelectorAll('#pads button')) {
      const a = b.dataset.act;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (a === 'grab' || a === 'crouch') { this.hold[a] = !this.hold[a]; b.classList.toggle('on', this.hold[a]); } else if (a === 'limp') { this.hold.limp = true; b.classList.add('on'); } else this.once.add(a); });
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => { if (a === 'limp') { this.hold.limp = false; b.classList.remove('on'); } });
    }
    this.mode(matchMedia('(pointer: coarse)').matches);
  }
  mode(t) { if (t === this.touch && this.set) return; this.set = true; this.touch = t; document.body.classList.toggle('touch', t); this.onmode?.(t); }
  /** let go of the stick, and of everything that was left on */
  rest(all = true) { this.stickOff(); if (all) for (const a in this.hold) this.letGo(a); }
  letGo(a) { this.hold[a] = false; document.querySelector(`#pads [data-act=${a}]`)?.classList.remove('on'); }
  /** a button that works while another finger is busy (a second finger makes no click), and from the keyboard */
  static press(b, fn) { let down = false; b.addEventListener('pointerdown', (e) => { if (e.button) return; down = true; fn(); }); b.addEventListener('click', (e) => { if (e.detail && down) down = false; else fn(); }); }
  hit(...c) { let r = false; for (const x of c) if (this.once.delete(x)) r = true; return r; }
  any(...c) { return c.some((x) => this.k.has(x)); }

  read() {
    let x = 0, y = 0; if (this.any('KeyW', 'ArrowUp')) y++; if (this.any('KeyS', 'ArrowDown')) y--; if (this.any('KeyA', 'ArrowLeft')) x--; if (this.any('KeyD', 'ArrowRight')) x++;
    let l = Math.hypot(x, y), run = this.any('ShiftLeft', 'ShiftRight'), speed = l ? 1 : 0; if (l) { x /= l; y /= l; }
    let grab = this.any('KeyE') || this.hold.grab, crouch = this.any('KeyC') || this.hold.crouch, limp = this.any('KeyX') || this.hold.limp, bend = this.any('KeyB');
    const s = Math.hypot(...this.stick); if (s > 0.12) { x = this.stick[0] / s; y = this.stick[1] / s; speed = Math.min(1, (s - 0.05) / 0.6); run = s > 0.93; }
    const g = navigator.getGamepads?.().find((p) => p && p.connected);
    if (g) { const [a, b, c, d] = g.axes, q = Math.hypot(a, b); if (q > 0.2) { x = a / q; y = -b / q; speed = Math.min(1, q / 0.7); run = q > 0.95 || g.buttons[7]?.pressed; } if (Math.abs(c) > 0.15) this.look[0] += c * 12; if (Math.abs(d) > 0.15) this.look[1] += d * 9; grab ||= g.buttons[2]?.pressed || g.buttons[6]?.pressed; crouch ||= g.buttons[1]?.pressed; limp ||= g.buttons[3]?.pressed;
      const t = g.buttons[0]?.pressed; if (t && !this.gp) this.once.add('toss'); this.gp = t; }
    return { x, y, speed, run, grab, crouch, limp, bend };
  }
}
