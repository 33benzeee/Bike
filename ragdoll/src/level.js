// The playground, as plain data: fixed blocks, loose things with real masses, and a few
// machines on hinges and slides. The same list builds the colliders and the pictures, so
// what you see is what he bumps into. x is ahead of the start, y is left, z is up.

const D = Math.PI / 180;

export function buildLevel() {
  const fixed = [], loose = [], machines = [], xml = { world: [], act: [], sensor: [], eq: [] };
  const box = (mat, x, y, z, sx, sy, sz, o = {}) => fixed.push({ mat, p: [x, y, z], s: [sx / 2, sy / 2, sz / 2], yaw: o.yaw || 0, pitch: o.pitch || 0, roll: o.roll || 0, ...o });
  /** a block standing on the ground, from its footprint */
  const block = (mat, x0, x1, y0, y1, top, o) => box(mat, (x0 + x1) / 2, (y0 + y1) / 2, top / 2, x1 - x0, y1 - y0, top, o);
  const crate = (name, mass, size, x, y, z = 0, o = {}) => {
    const s = Array.isArray(size) ? size : [size, size, size];
    loose.push({ name, kind: 'box', mass, s: s.map((v) => v / 2), p: [x, y, z + s[2] / 2 + 0.002], yaw: o.yaw || 0, mat: o.mat || 'crate', tag: o.tag, set: o.set });
  };
  const ball = (name, mass, r, x, y, z = 0, mat = 'ball') => loose.push({ name, kind: 'ball', mass, r, s: [r, r, r], p: [x, y, z + r + 0.002], yaw: 0, mat });

  // --- the terrace from the video: coral stairs up to a tiled platform with a ring on it
  const TOP = 1.05, N = 7, RISE = TOP / N, RUN = 0.38, X0 = 5.2;
  for (let i = 0; i < N - 1; i++) block(i % 2 ? 'coralLight' : 'coral', X0 + i * RUN, X0 + (N - 1) * RUN + 0.02, 0.4, 3.6, (i + 1) * RISE, { step: true });
  const PX = X0 + (N - 1) * RUN;
  block('tile', PX, 14, -6, 3.6, TOP, { cap: true });
  ring(10.6, -2.7, TOP - 0.36, 1.95, 1.5, 0.8, 0);
  const rampL = TOP / Math.sin(12 * D);
  ramp('coralLight', 14, -1.2, TOP, rampL, 3, 12 * D);

  // --- a second, bigger ring standing on the ground behind
  ring(13.5, 9.5, -0.5, 3.1, 2.5, 1.2, 25 * D);

  // --- uneven ground: low slabs at odd angles
  const seed = [.2, .7, .4, .9, .1, .6, .3, .8, .55, .15, .75, .35, .95, .45, .05, .65];
  for (let i = 0; i < 26; i++) {
    const a = seed[i % 16], b = seed[(i * 7 + 3) % 16], c = seed[(i * 5 + 9) % 16];
    box(i % 3 ? 'tile' : 'coralLight', 1.2 + (i % 6) * 0.95 + a * 0.4, 6.4 + Math.floor(i / 6) * 0.95 + b * 0.4, 0.02 + c * 0.05, 0.8 + b * 0.6, 0.7 + a * 0.6, 0.06 + c * 0.1, { yaw: a * 3 });
  }
  // --- a hill: gentle one side, steeper the other
  block('tile', -8.6, -6.6, 5, 8, 0.7, { cap: true });
  ramp('coral', -6.6, 6.5, 0.7, 0.7 / Math.sin(9 * D), 3, 9 * D);
  ramp('coralLight', -8.6, 6.5, 0.7, 0.7 / Math.sin(16 * D), 3, 16 * D, Math.PI);
  // --- stepping blocks, each a bit higher
  [[0.12, 0], [0.24, 1], [0.36, 2], [0.24, 3], [0.12, 4]].forEach(([h, i]) => block(i % 2 ? 'coralLight' : 'coral', -4.4 - i * 1.0, -3.4 - i * 1.0, -8.2, -6.2, h, { step: true }));

  // --- loose things: same look, very different weights
  crate('crate_terrace', 9, 0.52, PX + 0.65, 2.9, TOP);
  crate('crate_4', 4, 0.36, 2.6, -2.6, 0, { yaw: 0.3, tag: '4 kg' });
  crate('crate_10', 10, 0.44, 3.6, -3.5, 0, { yaw: -0.2, tag: '10 kg' });
  crate('crate_25', 25, 0.6, 2.3, -4.6, 0, { yaw: 0.1, tag: '25 kg', mat: 'crateDark' });
  crate('crate_60', 60, 0.8, 4.0, -5.6, 0, { yaw: 0.5, tag: '60 kg', mat: 'crateDark' });
  crate('long', 6, [1.1, 0.34, 0.34], 0.8, -4.2, 0, { yaw: 1.2, tag: '6 kg' });
  let t = 0;                                                       // a tower to walk through
  for (let r = 0; r < 4; r++) for (let i = 0; i < 4 - r; i++) crate(`tower_${t++}`, 1.6, 0.42, 1.6, -9.6 + r * 0.22 + i * 0.44, r * 0.422, { mat: (r + i) % 2 ? 'crate' : 'crateLight', set: 'tower' });
  ball('beach', 1.2, 0.36, 1.2, 3.2);
  ball('bowling', 7, 0.13, 2.0, 2.4, 0, 'ballDark');
  ball('gym', 3, 0.42, -2.4, 3.0, 0, 'ballLight');

  // --- machines
  // punch bags: heavy, on hinges, they only swing if something swings them
  for (const [i, y] of [[0, -2.2], [1, -3.6]]) {
    xml.world.push(`<body name="bag_${i}" pos="-5.2 ${y} 2.35"><joint name="bag_${i}x" axis="1 0 0" damping="1.2"/><joint name="bag_${i}y" axis="0 1 0" damping="1.2"/>
      <geom type="box" pos="0 0 -0.95" size="0.17 0.17 0.42" mass="24" contype="1" conaffinity="1"/></body>`);
    machines.push({ body: `bag_${i}`, parts: [{ mat: 'coral', s: [0.17, 0.17, 0.42], p: [0, 0, -0.95] }, { mat: 'metal', s: [0.012, 0.012, 0.27], p: [0, 0, -0.27] }] });
  }
  box('tile', -5.2, -1.3, 1.2, 0.22, 0.22, 2.4); box('tile', -5.2, -4.5, 1.2, 0.22, 0.22, 2.4); box('coral', -5.2, -2.9, 2.44, 0.26, 3.5, 0.14);
  // sweeper: a padded bar on a motor with limited torque, so he can hold it back or be floored by it
  xml.world.push(`<body name="sweeper" pos="-6 1.6 0"><joint name="sweeper" axis="0 0 1" damping="4"/>
      <geom type="box" pos="0 0 0.55" size="0.16 0.16 0.55" mass="20"/><geom type="box" pos="0.95 0 0.82" size="1.0 0.09 0.09" mass="7"/><geom type="box" pos="-0.95 0 0.3" size="1.0 0.09 0.09" mass="7"/></body>`);
  xml.act.push('<velocity name="sweeper" joint="sweeper" kv="70" ctrlrange="-2 2" forcerange="-85 85"/>');
  machines.push({ body: 'sweeper', parts: [{ mat: 'tile', s: [0.16, 0.16, 0.55], p: [0, 0, 0.55] }, { mat: 'coral', s: [1, 0.09, 0.09], p: [0.95, 0, 0.82] }, { mat: 'crate', s: [1, 0.09, 0.09], p: [-0.95, 0, 0.3] }] });
  // seesaw
  xml.world.push('<body name="seesaw" pos="7.5 -9.5 0.34"><joint name="seesaw" axis="0 1 0" damping="6" range="-0.3 0.3"/><geom type="box" size="1.7 0.55 0.04" mass="28" friction="1.1"/></body>');
  machines.push({ body: 'seesaw', parts: [{ mat: 'coralLight', s: [1.7, 0.55, 0.04], p: [0, 0, 0] }] });
  box('tile', 7.5, -9.5, 0.14, 0.2, 1.1, 0.28);
  // pressure plate on a spring; its weight reading drives a gate on a motor
  xml.world.push('<body name="plate" pos="-1.6 8.4 0.05"><joint name="plate" type="slide" axis="0 0 1" range="-0.035 0" stiffness="1400" damping="60" springref="0.004"/><geom type="box" size="0.55 0.55 0.03" mass="2"/></body>');
  machines.push({ body: 'plate', parts: [{ mat: 'mint', s: [0.55, 0.55, 0.03], p: [0, 0, 0] }] });
  xml.world.push('<body name="gate" pos="-3.27 11.2 1.05"><joint name="gate" type="slide" axis="0 0 1" range="0 2.2" damping="30"/><geom type="box" size="0.07 0.95 1.0" mass="22"/></body>');
  xml.act.push('<position name="gate" joint="gate" kp="4000" kv="500" ctrlrange="0 2.2" forcerange="-60 520"/>');
  machines.push({ body: 'gate', parts: [{ mat: 'coral', s: [0.07, 0.95, 1.0], p: [0, 0, 0] }] });
  for (const y of [10.15, 12.25]) box('tile', -3.6, y, 1.7, 0.4, 0.36, 3.4);
  box('tile', -3.66, 11.2, 3.5, 0.5, 2.6, 0.24);      // the gate runs up in front of it
  block('tile', -7.4, -7.0, 9.2, 13.2, 2.1); block('tile', -7.0, -3.8, 12.9, 13.2, 2.1); block('tile', -7.0, -3.8, 9.2, 9.5, 2.1);
  block('tile', -3.8, -3.4, 9.2, 9.97, 2.1); block('tile', -3.8, -3.4, 12.43, 13.2, 2.1);

  // --- ammo for the box thrower, parked far away until thrown
  for (let i = 0; i < 10; i++) loose.push({ name: `shot_${i}`, kind: 'box', mass: 3, s: [0.15, 0.15, 0.15], p: [60 + i * 2, 60, 0.16], yaw: 0, mat: 'crate', shot: true });

  function ring(x, y, z, R, r, depth, yaw) {                        // eight slabs in an octagon
    const mid = (R + r) / 2, th = R - r, len = 2 * R * Math.tan(Math.PI / 8);
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, cy = mid * Math.sin(a), cz = z + R - mid * Math.cos(a) * 1;
      fixed.push({ mat: 'ring', p: [x - Math.sin(yaw) * cy, y + Math.cos(yaw) * cy, cz], s: [depth / 2, len / 2, th / 2], yaw, pitch: 0, roll: a, ring: true });
    }
  }
  /** slab whose top edge meets (x, top) and runs down along yaw */
  function ramp(mat, x, y, top, L, w, a, yaw = 0) {
    const t = 0.08, dir = Math.cos(yaw), cx = x + dir * (Math.cos(a) * L / 2 - Math.sin(a) * t), cz = top - Math.sin(a) * L / 2 - Math.cos(a) * t;
    fixed.push({ mat, p: [cx, y, cz], s: [L / 2, w / 2, t], yaw: 0, pitch: dir * a, roll: 0, ramp: true });
  }
  // what he can see, hear and bump into like any other thing. arm: how far out it swings (m); still: a floor
  const solid = (name) => machines.find((q) => q.body === name).parts.filter((q) => q.mat !== 'metal');
  const movers = [
    { name: 'sweeper', kind: 'box', mass: 34, s: [1.95, 0.16, 0.55], p: [-6, 1.6, 0], arm: 1.95, parts: solid('sweeper') },
    { name: 'bag_0', kind: 'box', mass: 24, s: [0.17, 0.17, 0.42], p: [-5.2, -2.2, 2.35], arm: 1, parts: solid('bag_0') }, { name: 'bag_1', kind: 'box', mass: 24, s: [0.17, 0.17, 0.42], p: [-5.2, -3.6, 2.35], arm: 1, parts: solid('bag_1') },
    { name: 'gate', kind: 'box', mass: 22, s: [0.07, 0.95, 1.0], p: [-3.27, 11.2, 1.05] },
    { name: 'seesaw', kind: 'box', mass: 28, s: [1.7, 0.55, 0.04], p: [7.5, -9.5, 0.34], still: true, deck: true }, { name: 'plate', kind: 'box', mass: 2, s: [0.55, 0.55, 0.03], p: [-1.6, 8.4, 0.05], still: true },
  ];
  return { fixed, loose, movers, machines, xml, top: TOP, spots: { ring: [10.6, -2.7], plate: [-1.6, 8.4], gate: [-3.6, 11.2], vault: [-5.4, 11.2] } };
}

/** euler (roll about x, then pitch about y, then yaw about z) -> quaternion w,x,y,z */
export function quat({ yaw = 0, pitch = 0, roll = 0 }) {
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2), cr = Math.cos(roll / 2), sr = Math.sin(roll / 2);
  return [cr * cp * cy + sr * sp * sy, sr * cp * cy - cr * sp * sy, cr * sp * cy + sr * cp * sy, cr * cp * sy - sr * sp * cy];
}

export function matrix([w, x, y, z]) {
  return [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
}

/** Put the level into the dummy's XML. Two surfaces meet at the grippier one's friction: wood on tile 0.5, his soles on anything 1.0. */
export function assemble(humanoid, level, parts, tags = ['']) {
  const f = (a) => a.map((v) => v.toFixed(4)).join(' ');
  const world = [level.slick ? `<geom name="floor" type="plane" size="0 0 1" group="1" priority="1" friction="${level.slick} 0.005 0.0005"/>` : '<geom name="floor" type="plane" size="0 0 1" group="1" friction="0.5 0.01 0.001"/>'];
  // a thin plate on the floor reaches down into it: a hand that slaps through the middle of a loose one would be pushed out on the wrong side, hard
  const deep = (b) => { const low = b.p[2] - b.s[2]; if (b.pitch || b.roll || b.s[2] > 0.1 || Math.abs(low) > 0.005) return b; const top = b.p[2] + b.s[2], h = (top + 0.5) / 2; return { p: [b.p[0], b.p[1], top - h], s: [b.s[0], b.s[1], h] }; };
  level.fixed.forEach((b) => world.push(`<geom type="box" pos="${f(deep(b).p)}" size="${f(deep(b).s)}" quat="${f(quat(b))}" group="1" ${b.slick ? `priority="1" friction="${b.slick} 0.005 0.0005"` : 'friction="0.5 0.01 0.001"'}/>`));
  level.loose.forEach((o) => world.push(`<body name="${o.name}" pos="${f(o.p)}" quat="${f(quat(o))}"><freejoint name="${o.name}"/>`
    + `<geom name="${o.name}" type="${o.kind === 'ball' ? 'sphere' : 'box'}" size="${o.kind === 'ball' ? o.r : f(o.s)}" mass="${o.mass}" friction="${o.kind === 'ball' ? '0.6 0.01 0.004' : '0.5 0.01 0.001'}" ${o.kind === 'ball' ? 'condim="6"' : ''}/></body>`));
  world.push(...level.xml.world);
  // hands can hold anything loose: one joint per hand and thing, switched on by touch
  const eq = [], sensors = [], bodies = [], muscles = [], skip = [], soft = 'active="false" solref="0.012 1" solimp="0.8 0.95 0.01"';
  const part = (a, b) => humanoid.slice(humanoid.indexOf(a) + a.length, humanoid.indexOf(b)), own = [part('<!--LEVEL-->', '</worldbody>'), part('<contact>', '</contact>'), part('<actuator>', '</actuator>')];
  for (const t of tags) {                                        // everyone gets a body of his own; names are told apart by a prefix
    const mine = own.map((x) => (t ? x.replace(/\b(name|joint|body1|body2)="/g, `$1="${t}`) : x)); bodies.push(mine[0]); skip.push(mine[1]); muscles.push(mine[2]);
    for (const p of parts) sensors.push(`<contact name="${t}press_${p}" body1="${t}${p}" num="1" data="force" reduce="netforce"/>`);
    for (const s of ['L', 'R']) { eq.push(`<connect name="hold_${t}${s}" body1="${t}hand_${s}" body2="world" anchor="0 0 -0.07" ${soft}/>`); for (const o of level.loose) eq.push(`<connect name="grip_${t}${s}_${o.name}" body1="${t}hand_${s}" body2="${o.name}" anchor="0 0 -0.07" ${soft}/>`); }
  }
  return humanoid.replace(own[0], () => '\n' + bodies.join('\n')).replace(own[1], () => skip.join('\n')).replace(own[2], () => muscles.join('\n')).replace('<!--LEVEL-->', world.join('\n')).replace('<!--EQUALITY-->', eq.join('\n') + (level.xml.eq || []).join('\n'))
    .replace('</actuator>', level.xml.act.join('\n') + '\n</actuator>\n<sensor>\n' + sensors.join('\n') + '\n</sensor>')
    .replace('memory="2M"', 'memory="24M"').replace('ls_iterations="12"/>', 'ls_iterations="12"><flag sleep="enable"/></option>');
}
