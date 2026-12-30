// Who he is. Everything from 0 to 1; 0.5 is an ordinary person. Nothing in here is a move or a
// pose: these numbers change how soon he notices, how hard he pulls and how much he minds.

export const TRAITS = {
  reflexes: { d: 0.5, label: 'Reflexes', say: 'how soon he reacts: 0.42 s at 0, 0.12 s at 1' },
  balance: { d: 0.8, label: 'Balance', say: 'below 0.8 his sense of balance gets noisy, like being drunk' },
  strength: { d: 0.5, label: 'Strength', say: 'muscle torque: 65% at 0, 135% at 1' },
  stiffness: { d: 0.5, label: 'Joint stiffness', say: 'how firmly joints hold their angle: 70% to 130%' },
  recovery: { d: 0.5, label: 'Recovery', say: 'below 0.5 he stays down longer before getting up' },
  fear: { d: 0.5, label: 'Fear', say: 'how easily he flinches, covers up and backs off' },
  intensity: { d: 0.5, label: 'Reaction size', say: 'how big his reactions are' },
  coordination: { d: 0.6, label: 'Coordination', say: 'how well his hands and timing match what is coming' },
  sturdiness: { d: 0.5, label: 'Sturdiness', say: 'how well he braces, and how much of a knock it takes to daze him' },
};

export const PEOPLE = {
  normal: {},
  alert: { reflexes: 1, coordination: 1, fear: 0.45, strength: 0.65, sturdiness: 0.7 },
  nervous: { reflexes: 0.8, fear: 1, intensity: 1, coordination: 0.35, sturdiness: 0.25 },
  sleepy: { reflexes: 0.05, fear: 0.2, intensity: 0.4, coordination: 0.4, recovery: 0.2 },
  tough: { reflexes: 0.4, fear: 0.05, intensity: 0.4, strength: 1, stiffness: 0.8, sturdiness: 1 },
  frail: { strength: 0.05, stiffness: 0.3, sturdiness: 0, fear: 0.7, recovery: 0.3 },
  drunk: { reflexes: 0.1, balance: 0.2, coordination: 0.05, stiffness: 0.3, fear: 0.2, recovery: 0.4 },
};

export function traits(who = {}) {
  const t = {}; for (const k in TRAITS) t[k] = TRAITS[k].d;
  return Object.assign(t, typeof who === 'string' ? PEOPLE[who] : who);
}

const mix = (a, b, x) => a + (b - a) * x;
/** the numbers the controllers use. bent: how much more (or less) of everything he has by nature, whoever he is today (bodies.js) */
export function character(own, bent) {
  const t = { ...own }; for (const k in bent) t[k] = Math.max(0, Math.min(1, t[k] + bent[k]));
  return {
    delay: mix(0.42, 0.12, t.reflexes), wobble: Math.max(0, 0.8 - t.balance) / 0.8, strength: mix(0.65, 1.35, t.strength), stiffness: mix(0.7, 1.3, t.stiffness),
    rest: Math.max(0, 0.5 - t.recovery) * 4, fear: t.fear, size: mix(0.55, 1.45, t.intensity), miss: mix(0.16, 0, t.coordination), timing: mix(0.35, 0.05, t.coordination),
    brace: mix(1.0, 1.4, t.sturdiness), daze: mix(0.6, 1.4, t.sturdiness),
  };
}
