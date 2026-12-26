// Every scene of the test lab in the order it is shown: the tests first, then the bad ideas.
import { SCENES } from './scenes.js';
import { SILLY } from './silly.js';

export const LAB = [...SCENES, ...SILLY].map((s) => ({ s, silly: s.group === 'silly' || SILLY.includes(s) })).sort((a, b) => a.silly - b.silly).map(({ s, silly }, i) => Object.assign(s, { group: silly ? 'silly' : 'tests', no: String(i + 1).padStart(2, '0') }));
export const GROUPS = { tests: 'Tests', silly: 'Bad ideas' };
