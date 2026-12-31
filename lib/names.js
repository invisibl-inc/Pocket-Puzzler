// Which names may go on the board. Kept off the page itself; only the servers load it.
// Sees through accents, look-alike letters, digits for letters, stretched and spaced-out words.

// Blocked wherever they appear, even split over spaces.
const ANYWHERE = 'fuck nigger nigga faggot motherf'.split(' ');
// Blocked inside a single word.
const INSIDE = 'cunt bitch whore slut pussy asshole arsehole bullshit horseshit dipshit dickhead cocksuck jizz rapist retard hitler dildo blowjob handjob wetback'.split(' ');
// Blocked only as a whole word (or its plural): these letters also sit inside ordinary names and words.
const WHOLE = `fuk fck ass arse shit shitty shithead shitface shitter crap cock cum tit titty boob penis vagina anus anal porn porno twat wank wanker prick
  fag dyke tranny spic chink gook coon kike paki raghead rape raper molester pedo paedo pedophile paedophile nazi kkk incest`.split(/\s+/);
const INNOCENT = /scunthorpe/g;

const stretch = w => [...w].map(c => c + '+').join('');
const anywhere = new RegExp(ANYWHERE.map(stretch).join('|'));
const inside = new RegExp([...ANYWHERE, ...INSIDE].map(stretch).join('|'));
const whole = new RegExp(`^(?:${WHOLE.map(stretch).join('|')})(?:e*s+|z+)?$`);

const TWINS = {
  а: 'a', в: 'b', с: 'c', е: 'e', н: 'h', і: 'i', ј: 'j', к: 'k', м: 'm', о: 'o', р: 'p', ѕ: 's', т: 't', у: 'y', х: 'x',
  α: 'a', β: 'b', ε: 'e', η: 'n', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', ı: 'i', ø: 'o', ß: 'ss', æ: 'ae',
};
const DIGITS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i', '|': 'i' };

/** The words a reader would see, in plain letters. */
function words(name, one) {
  const plain = [...name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()].map(c => TWINS[c] ?? c).join('');
  const out = [];
  let spelled = '';
  for (const raw of plain.split(/[^a-z0-9@$!|]+/)) {
    // Plain numbers stay numbers, and a closing "!" is only punctuation.
    const w = /[a-z]/.test(raw) ? [...raw.replace(/!+$/, '')].map(c => (c === '1' ? one : DIGITS[c] ?? c)).join('') : '';
    if (w.length === 1) { spelled += w; continue; }     // "s h i t"
    if (spelled) out.push(spelled);
    spelled = '';
    if (w) out.push(w);
    // "Rude123" should be read as "rude" too.
    const bare = raw.replace(/^[^a-z]+|[^a-z]+$/g, '');
    if (bare.length > 1 && bare !== w) out.push(bare);
  }
  if (spelled) out.push(spelled);
  return out.map(w => w.replace(INNOCENT, ''));
}
const rude = list => anywhere.test(list.join('')) || list.some(w => inside.test(w) || whole.test(w));

export function nameAllowed(name) {
  // A star hides a letter: try each vowel in its place.
  const tries = /[*#]/.test(name) ? [...'aeiou'].map(v => name.replace(/[*#]/g, v)).concat(name) : [name];
  return !tries.some(t => rude(words(t, 'i')) || rude(words(t, 'l')));
}
