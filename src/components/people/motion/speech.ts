/** How far the mouth opens for a, a, e, o, unstressed e, i and u. */
const vowels = [1, .85, .55, .6, .4, .3, .24];

/**
 * A mouth that says something, whatever it is: syllables of uneven length with a vowel each, three to a dozen in one go,
 * short stops between phrases and a real breath after a few of them. `voice`, `stress` and `open` run from 0 to 1.
 */
export function createSpeech(random: () => number) {
  let since = 0; let long = .2; let vowel = .5; let shut = 0;
  /** Syllables left in this phrase, phrases left before a breath. */
  let left = 0; let phrases = 1; let beat = 0; let heavy = false;

  function next() {
    since = 0;
    if (left === 1) {
      // End of the phrase.
      left = 0; phrases--;
      long = phrases > 0 ? .14 + random() * .32 : .65 + random() * 1.1;
      if (phrases <= 0) phrases = 1 + Math.floor(random() * 3.5);
      heavy = false;
      return true;
    }
    if (left > 1) left--; else { left = 4 + Math.floor((random() + random()) * 5); beat = Math.floor(random() * 2); }
    heavy = beat-- <= 0;
    if (heavy) beat = 1 + Math.floor(random() * 3);
    vowel = vowels[Math.floor(random() * vowels.length)] * (heavy ? 1.1 : .8);
    // Lips meet for a b, m or p, and only come close for the rest.
    shut = random() < .34 ? 0 : .1 + .22 * vowel;
    // The last word is drawn out.
    long = left === 1 ? .22 + random() * .12 : (heavy ? .15 : .1) + random() * .08;
    return false;
  }

  const speech = {
    voice: 0, stress: 0, open: 0,
    reset() { since = left = 0; speech.voice = speech.stress = speech.open = 0; },
    /** Returns true at the end of a phrase, when people like to blink. */
    update(dt: number, talking: boolean) {
      let ended = false;
      if (talking) {
        since += dt;
        if (since >= long) ended = next();
      } else if (left) left = 0;
      const saying = talking && left > 0;
      const arc = saying ? Math.sin(Math.PI * Math.min(since / long, 1)) : 0;
      speech.open += ((saying ? shut + (vowel - shut) * arc : 0) - speech.open) * (1 - Math.exp(-dt / .022));
      speech.voice += ((saying ? 1 : 0) - speech.voice) * (1 - Math.exp(-dt / .07));
      speech.stress += ((saying && heavy ? 1 : 0) - speech.stress) * (1 - Math.exp(-dt / (heavy ? .06 : .13)));
      return ended;
    },
  };
  return speech;
}
