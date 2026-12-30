// The game must feel exactly what he felt in training, or his balance would be nonsense.
import fs from 'node:fs'; import loadMujoco from '../vendor/mujoco.js';
import { anatomy, feel, observe, GroundMap, NOBS } from '../src/senses.js';
const mj = await loadMujoco(), xml = fs.readFileSync(new URL('../model/humanoid.xml', import.meta.url), 'utf8').replace('<!--LEVEL-->', '<geom name="floor" type="plane" size="0 0 1"/>');
const m = mj.MjModel.from_xml_string(xml), d = new mj.MjData(m), A = anatomy(mj, m), G = new GroundMap(10); let worst = 0;
for (const c of JSON.parse(fs.readFileSync(new URL('senses.json', import.meta.url)))) {
  d.qpos.set(c.q); d.qvel.set(c.v); mj.mj_kinematics(m, d); mj.mj_comPos(m, d); mj.mj_comVel(m, d); mj.mj_subtreeVel(m, d);
  const f = feel(d, A, G), o = observe(d, A, G, f, { act: c.act, cmd: c.cmd, load: c.load, armBusy: [false, false] }, new Float32Array(NOBS));
  c.obs.forEach((v, i) => { worst = Math.max(worst, Math.abs(v - o[i])); });
}
console.log(worst < 1e-4 ? 'ok' : 'FAIL', 'largest difference between training senses and game senses:', worst.toExponential(1)); process.exit(worst < 1e-4 ? 0 : 1);
