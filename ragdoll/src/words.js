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
  Shoving: ['Shoving', 'It started it', 'Move, please', 'Removals, no job too big'],
  Waving: ['Hello there', 'Hi, mum', 'Over here!'],
  'Thumbs up': ['All good', 'Ten out of ten', 'Approves'],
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
  // reactions. The plain name is not in the lists: what he does is on screen already
  'Watches': ['Watching it go', 'Keeping an eye on that', 'Interesting'],
  'Shrugs it off': ['Seen worse', 'Was that it?', 'He has had worse Mondays'],
  'Lets it come': ['Go on, then', 'Not worth lifting a hand for', 'Bring it'],
  'Leans away': ['Personal space, please', 'Leaning out of this one', 'Not today'],
  'Ducks': ['Ducks!', 'Suddenly very short', 'Nobody home'],
  'Slips it': ['Too slow!', 'Missed him', 'Smooth. Mostly'],
  'Steps aside': ['After you', 'Mind the shins', 'Letting that one through'],
  'Dodges': ['Nope', 'Absolutely not', 'He was never here'],
  'Braces': ['Here it comes', 'Bracing. Allegedly', 'Everything clenched'],
  'Hunches': ['Turtle mode', 'What neck?', 'Making himself small'],
  'Guards': ['Not the face!', 'Arms up, hope for the best', 'Please hold'],
  'Pushes at it': ['Return to sender', 'No thank you', 'Hands off, box'],
  'Puts an arm up': ['One arm should do it', 'Talk to the hand', 'Stop, in the name of physics'],
  'Crosses his arms': ['Closed for business', 'X marks the spot', 'Denied'],
  'Curls up': ['Hedgehog mode', 'Do not disturb', 'Folding himself away'],
  'Turns a shoulder': ['Talk to the shoulder', 'Shoulder first', 'He has a spare one'],
  'Turns away': ['Cannot see it, so it is gone', 'Not his problem', 'Showing it his good side'],
  'Cowers': ['It is a very small ball', 'Dignity can wait', 'Mummy'],
  'Freezes': ['Buffering', 'Still thinking about it', 'Any moment now'],
  'Scrambles': ['Go, go, go!', 'Legs first, plan later', 'Left! No, right!'],
  'Flinches': ['Who threw that?', 'Eek', 'Saw that coming. Did not'],
  'Staggers': ['Going along with it', 'New direction, not his idea', 'Physics has the wheel'],
  'Windmills': ['Trying to take off', 'Wind power', 'Flapping helps. It does not'],
  'Is on edge': ['Try that again, he dares you', 'Hands up, just in case', 'Trusts nobody'],
  'Covers his head': ['Tell him when it is over', 'Not coming out', 'Closed until further notice'],
  'Holds his head': ['Ow, his head', 'Checking it is still on', 'It rings'],
  'Holds his chest': ['Ow, his chest', 'Right in the chest', 'Oof'],
  'Holds his belly': ['Ow, his belly', 'There goes lunch', 'Regrets the big breakfast'],
  'Holds his leg': ['Ow, his leg', 'Walking it off', 'He liked that leg'],
  'Holds his arm': ['Ow, his arm', 'That was the good arm', 'He needs that for guarding'],
  // and what he makes of it
  'Looks at it': ['Having a word with it', 'Taking it personally', 'You again'],
  'Looks what hit him': ['So that was you', 'Taking down its number', 'Really? That?'],
  'Looks round': ['It could be anywhere', 'Trusts no corner', 'Hello?'],
  'Looks at what hit him': ['So that was you', 'Taking down its number', 'Really? That?'],
  'Looks at where that came from': ['Who is throwing these?', 'Rude', 'Looking for the manager'],
  'Looks at whether more is coming': ['There is always another one', 'Is that all of them?', 'Checking for more'],
  'Looks at where it went': ['And stay out', 'Watching it leave', 'Bye, then'],
  'Looks at what that noise was': ['What was that noise?', 'It was not him', 'Heard something'],
  'Looks at someone fall': ['Glad that was not him', 'Eight out of ten', 'He should help. He will not'],
  'Looks at someone get hit': ['Ooh. Better them than him', 'That looked sore', 'Taking notes'],
  'Looks at what he dropped': ['That was important', 'It was like that already', 'Whoops'],
  'Looks at round, back on his feet': ['Where was he?', 'Did anybody see that?', 'Acting natural'],
  'Asks who did that': ['Who did that?', 'Asking for witnesses', 'Anyone? No?'],
  'Glances at it': ['Oh, a box', 'Hm', 'Noted'],
  'Thinks nothing of it': ['Probably fine', 'Hands on hips, all is well', 'Nothing to see here'],
  'Does a double take': ['Wait, WHAT', 'Not fine. Not fine at all', 'Hang on'],
  'Hides behind his arms': ['You cannot see him', 'These arms are a wall', 'He has left the building'],
  'Peeks out': ['Is it gone?', 'Safe? Safe', 'One eye at a time'],
  'Hops about on one leg': ['Ow, ow, ow', 'Hopping mad', 'The other leg is fine'],
  'Holds his backside': ['Right in the dignity', 'Ow, his backside', 'That was personal'],
  'Shakes a fist': ['A strongly worded fist', 'Why, you', 'Shaking a fist at physics'],
  'Seeing stars': ['Seeing stars', 'Counting birds', 'Which way is up?'],
  'Double take': ['Wait, WHAT', 'Hang on', 'Was that a box?'],
  'Hypnotised by a ball': ['Ball', 'So round', 'He likes the ball'],
  'Watching someone fall over': ['Glad that was not him', 'Eight out of ten', 'Taking notes'],
  'Phew': ['Phew', 'He had it under control', 'Never in doubt'],
  'Holds his head in horror': ['Oh no', 'Cannot watch. Is watching', 'Somebody call somebody'],
};

export const TOASTS = {
  fall: ['Whoops', 'He meant to do that', 'Floor!', 'Down he goes', 'Gravity 1, him 0'],
  slip: ['Lost his grip', 'Butterfingers', 'It got away'],
  dropped: ['He did not need that', 'It jumped', 'Fragile, was it?'],
  hat: ['There goes his hat', 'Hat down', 'That was a good hat'],
};

let last = '';
/** some of them have more to say for themselves (bodies.js) */
export const ALSO = {
  wobbly: {
    'Standing': ['Standing, more or less', 'Holding very still', 'Both eyes on it. Somewhere'],
    'Walking': ['Wobbling along', 'Swaying in a forward direction', 'Legs first, the rest follows', 'Going that way. Probably'],
    'Running': ['All limbs for themselves', 'Running, in several directions', 'Brakes sold separately'],
    'Losing his balance': ['Wibble', 'Too many arms', 'Bending like a reed'],
    'Falling': ['Folding up', 'Noodle down'],
    'Limp': ['Overcooked'],
    'Getting up': ['Collecting his limbs', 'Half an effort', 'One bit at a time'],
    'Carrying': ['Carrying it, sort of'],
  },
};

/** one of a few, but not the same one twice in a row */
export function pick(list) { let t; do t = list[Math.floor(Math.random() * list.length)]; while (list.length > 1 && t === last); return (last = t); }

/** keeps one way of putting it for as long as he keeps at it, and long enough to be read */
export class Mood {
  constructor() { this.plain = ''; this.text = ''; this.age = 9; }
  of(plain, dt, who) { this.age += dt; if (plain !== this.plain && (this.age > 0.7 || plain === 'Falling')) { this.plain = plain; this.age = 0; this.text = pick([...(MOODS[plain] || [plain]), ...(ALSO[who]?.[plain] || [])]); } return this.text; }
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
