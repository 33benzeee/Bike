// What he may reach for, and where he believes it is. The one place that decides it: hands.js and
// surroundings.js never look up where a thing is themselves, unless he is holding it.
// `eyes` are his own (eyes.js): where(o) is the place he believes a loose thing is, or null when he
// has not seen it lately; knows(i) whether he has ever seen that wall or rail; touch(o) tells them what
// he feels. Null when he is made without reflexes: then he believes the truth.
// How a thing is turned and how big it is are always true: his eyes keep no track of that.
import { gap, place } from './things.js';

export const FEEL = { near: 0.05, press: 6, bump: 0.24 };   // he feels a thing when his palm is this close to it (m) and something presses this hard on the hand (N). bump: the same for the middle of his legs and trunk, which are thicker (m)
const FRONT = [0, 1, 2, 4, 5, 7, 8];             // hips, thighs, shins, belly, chest

export class Belief {
  constructor(A, V, touch) { Object.assign(this, { A, V, touch, eyes: null }); }

  /** is one of his hands on it, or has he walked into it? */
  feels(o) { const { A, V } = this, at = (b) => V.xpos.subarray(3 * b, 3 * b + 3); return FRONT.some((i) => this.touch.now[i] > FEEL.press && gap(V, o, at(A.partIds[i])) < FEEL.bump) || [0, 1].some((s) => this.touch.now[s ? 15 : 12] > FEEL.press && gap(V, o, V.site_xpos.subarray(3 * A.palms[s], 3 * A.palms[s] + 3)) < FEEL.near); }

  /** a loose thing as he believes it to be: a copy of it with `at`, its believed place. Null: he does not know it is there, so he cannot reach for it */
  thing(o) {
    const { p, R } = place(this.V, o), e = this.eyes; let at = p;
    if (e) { if (this.feels(o)) e.touch(o); else { const w = e.where(o); if (!w) return null; at = w; } }
    return { ...o, at: { p: at, R } };
  }

  /** a wall or a rail, by its number in level.fixed: they stay where they are, so having seen it once is enough */
  fixed(i) { return !this.eyes || this.eyes.knows(i); }
}
