// What he may reach for, and where he believes it is. The one place that decides it: hands.js and
// surroundings.js never look up where a thing is themselves, unless he is holding it.
//
// TO WHOEVER MERGES THIS WITH THE EYES: here `eyes` is null, and he believes the truth. Set
// `belief.eyes` to his own eyes (eyes.js). Wanted from them:
//   where(o)  the believed position of the track he has of a loose thing, [x, y, z], or null when he has
//             not seen it lately. An older sees(o), true or false, will do, but then the place is the true one
//   knows(i)  has he ever seen fixed thing number i of level.fixed (a wall, a rail)?
//   touch(o)  told whenever he feels a thing with his hand or bumps into it, so that his eyes can learn from it. Optional
// How a thing is turned and how big it is are still true: the eyes keep no track of that.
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
    if (e) { if (this.feels(o)) e.touch?.(o); else { const w = e.where ? e.where(o) : e.sees(o); if (!w) return null; if (w !== true) at = w; } }
    return { ...o, at: { p: at, R } };
  }

  /** a wall or a rail, by its number in level.fixed: they stay where they are, so having seen it once is enough */
  fixed(i) { return !this.eyes?.knows || this.eyes.knows(i); }
}
