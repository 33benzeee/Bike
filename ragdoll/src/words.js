// Everything the page says about him that is not strictly necessary. dummy.js knows what he is
// doing and calls it by a plain name; here each name has a few ways of putting it. A name that is
// not in the table is shown as it is.

export const MOODS = {
  'Standing': ['Standing', 'Standing. Nailed it', 'Upright, for now', 'Being vertical', 'Perfectly normal'],
  'Walking': ['Walking', 'Out for a stroll', 'One foot, then the other'],
  'Running': ['Running', 'Late for something', 'Legs doing their best'],
  'Stumbling': ['Stumbling', 'That was not the plan', 'Improvising'],
  'Crouching': ['Crouching', 'Being small'],
  'Carrying': ['Carrying it', 'Moving house'],
  'Holding': ['Holding it', 'This is his now'],
  'Losing his balance': ['Losing his balance', 'Whoa, whoa, whoa', 'Negotiating with gravity'],
  'Slipping': ['Slipping', 'No grip, no plan', 'New dance move'],
  'Reaching for support': ['Looking for support', 'Looking for a handle'],
  'Holding on': ['Holding on', 'Not letting go of this', 'Best friends with a rail'],
  'Falling': ['Falling', 'Timber!', 'Going to meet the floor', 'Gravity remembered him'],
  'Is in the air': ['In the air', 'Flying, technically', 'Between floors'],
  'Limp': ['Out cold', 'Not in right now', 'Restarting'],
  'Down, on his back': ['On his back', 'Admiring the ceiling'],
  'Down, on his belly': ['On his belly', 'Inspecting the floor'],
  'Down, on his side': ['On his side', 'Having a little lie-down'],
  'Down, sitting': ['Sitting down', 'Taking a seat'],
  'Down, crouched': ['Nearly down', 'Checking his shoelaces'],
  'Down, in a heap': ['In a heap', 'Some assembly required'],
  'Getting up': ['Getting up', 'Nobody saw that', 'Take two', 'Five more minutes'],
  // reactions
  'Watches': ['Watching it go', 'Keeping an eye on that'],
  'Shrugs it off': ['Shrugs it off', 'Seen worse', 'Was that it?'],
  'Leans away': ['Leaning away', 'Personal space, please'],
  'Ducks': ['Ducks!', 'Suddenly very short'],
  'Slips it': ['Slips it', 'Too slow!'],
  'Steps aside': ['Steps aside', 'After you'],
  'Dodges': ['Dodges', 'Nope'],
  'Braces': ['Braces', 'Here it comes'],
  'Hunches': ['Hunches up', 'Turtle mode'],
  'Guards': ['Arms up', 'Not the face!'],
  'Turns a shoulder': ['Shoulder first', 'Talk to the shoulder'],
  'Flinches': ['Flinches', 'Who threw that?'],
  'Holds his head': ['Ow, his head', 'Checking it is still on'],
  'Holds his chest': ['Ow, his chest', 'Right in the chest'],
  'Holds his belly': ['Ow, his belly', 'There goes lunch'],
  'Holds his leg': ['Ow, his leg', 'Walking it off'],
  'Holds his arm': ['Ow, his arm', 'That was the good arm'],
};

export const TOASTS = {
  fall: ['Whoops', 'He meant to do that', 'Floor!', 'Down he goes', 'Gravity 1, him 0'],
  slip: ['Lost his grip', 'Butterfingers', 'It got away'],
  hat: ['There goes his hat', 'Hat down', 'That was a good hat'],
};

let last = '';
/** one of a few, but not the same one twice in a row */
export function pick(list) { let t; do t = list[Math.floor(Math.random() * list.length)]; while (list.length > 1 && t === last); return (last = t); }

/** keeps one way of putting it for as long as he keeps at it, and long enough to be read */
export class Mood {
  constructor() { this.plain = ''; this.text = ''; this.age = 9; }
  of(plain, dt) { this.age += dt; if (plain !== this.plain && (this.age > 0.7 || plain === 'Falling')) { this.plain = plain; this.age = 0; this.text = pick(MOODS[plain] || [plain]); } return this.text; }
}

/** what this session has cost him so far. Dignity grows back, slowly, while nothing happens to him */
export class Tally {
  constructor() { this.hits = 0; this.floor = 0; this.dignity = 100; this.last = new Map(); }
  note(e, time) {
    if (e.type === 'hit') { const t = this.last.get(e.by); this.last.set(e.by, time); if (t != null && time >= t && time - t < 1) return; this.hits++; this.lose(1 + Math.min(3, e.force / 1500)); }      // one box, one hit, however many parts of him it finds
    else if (e.type === 'fall') { this.floor++; this.lose(9); } else if (e.type === 'up') this.lose(-3);
  }
  lose(n) { this.dignity = Math.min(100, Math.max(0, this.dignity - n)); }
  rest(dt) { this.lose(-0.25 * dt); }
  say() {
    if (!this.hits && !this.floor) return 'Dignity: intact'; const d = Math.round(this.dignity), n = this.floor;
    return `${this.hits} ${this.hits === 1 ? 'hit' : 'hits'} · ${n ? `on the floor ${n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'}` : 'still standing'} · dignity\u00a0${d ? d + '%' : 'all\u00a0gone'}`;
  }
}
