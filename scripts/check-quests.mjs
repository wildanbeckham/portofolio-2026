// Plays every side quest from the first hello to the keepsake with real input, then tries to break them.
// Serve out/ on port 4173, then run with Playwright installed or PLAYWRIGHT_PATH set. `--part name` runs one part.
import { runParts } from "./checks/kit.mjs";
import { ending, journal, saves } from "./checks/memory.mjs";
import { overhead } from "./checks/overhead.mjs";
import { stories } from "./checks/stories.mjs";
import { touch } from "./checks/touch.mjs";
import { carrying, freedom, halfway, interrupted, latecomers, leftovers, travel } from "./checks/trouble.mjs";

/** The same stories for whoever asked for reduced motion. */
const calm = Object.fromEntries(Object.entries(stories).map(([id, play]) => [`calm-${id}`, (stage) => play(stage, { reduced: true })]));

await runParts({
  ...stories,
  ...calm,
  saves,
  journal,
  ending,
  touch,
  overhead,
  "free-swamp": freedom("swamp"),
  "free-meadow": freedom("meadow"),
  interrupted,
  halfway,
  carrying,
  latecomers,
  leftovers,
  travel,
});
