// Runs the real game physics without a screen, so every stage can be checked by numbers.
import fs from 'node:fs';
import { Sim } from '../src/sim.js';
import loadMujoco from '../vendor/mujoco.js';
const at = (p) => new URL('../' + p, import.meta.url);
const bin = (p) => { const b = fs.readFileSync(p[0] === '/' ? p : at(p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
export async function make(opts = {}) {
  const mj = await loadMujoco();
  const xml = (n) => fs.readFileSync(at(`model/${n}.xml`), 'utf8');      // BODY=round: the same exam for the other character
  return new Sim(mj, { humanoid: xml('humanoid'), round: xml('round'), wobbly: xml('wobbly'), walk: bin(opts.walk || process.env.WALK || 'model/walk.bin'), getup: bin(opts.getup || 'model/getup.bin') }, { body: process.env.BODY, wear: process.env.HAT, ...opts });      // HAT=cone puts one on him in any test
}
export const run = (sim, secs, each) => { const n = Math.round(secs / 0.005); for (let i = 0; i < n; i++) { sim.step(); if (each && i % 4 === 3) each(sim, i * 0.005); } };
