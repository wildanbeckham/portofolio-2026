# People

Everybody in the game is sculpted in code. A recipe in `cast/` dresses a figure with the functions in `kit/`, `bake.mjs` turns it into one small file in `public/people/`, and the game moves it with `src/components/people/motion.ts`. Nothing was downloaded and nothing was modelled by hand, so every change is a change of text.

## Bake

```bash
node scripts/people/bake.mjs squire
```

One or more names from `cast/`. It takes between half a minute and three minutes per person, needs Node 22.18 or newer (it reads TypeScript files directly) and `sharp`, which comes with Next. Then reload the game and walk up to them. Node's note about the module type of `unpack.ts` means nothing.

| flag | |
|---|---|
| none | layers that did not change keep their cut, paint and light are always new |
| `--fresh` | cuts everything again. Use it once before you call somebody finished |
| `--only head,shirt` | cuts only these layers and takes the rest from the last bake. `--only none` paints and packs again |
| `--coarse 2` | a rough and quick first look |
| `--budget 110` | largest file in kB. The pictures get the best quality that still fits. A recipe can say so itself |
| `--debug C:/some/dir` | writes the baked pictures as PNG |

What the log tells:

- `13954 triangles`: stay at or below 14,000.
- `pictures at quality 44`: below about 34 one starts to see blocks. Raise `budget` (150 kB at most), or take away fine cloth.
- Per layer `694/349k 3.1mm 6.4%`: triangles after and before reducing, the largest error, and its share of the picture.

## How it works

Every garment and every part of a body is a layer: a distance field (how far is this point from the cloth), a paint function, bone weights and a surface. The baker cuts each layer into triangles, reduces and unfolds them, bakes colour, relief and shade into two pictures, and packs all of it into one `.clay`. In the game a person is one mesh on the shared skeleton (`src/components/people/skeleton.ts`), drawn in two calls.

Lengths are metres on an average adult of 1.75 and fit every build by themselves. Headwear and faces count in millimetres of the head. People face +z, their own left is +x.

## A recipe

This one works as it stands. Save it as `cast/lamplighter.mjs`, bake it, and there is an old man in a tunic and a tall hat with a lantern in his hand. A recipe always goes in this order:

```js
import { witchHat } from "../kit/brims.mjs";
import { buildOf, faceOf, hairBones } from "../kit/faces.mjs";
import { softShoes } from "../kit/feet.mjs";
import { createFigure } from "../kit/figure.mjs";
import { tunic } from "../kit/fitted.mjs";
import { trousers } from "../kit/garments.mjs";
import { belt } from "../kit/gear.mjs";
import { tuckHair } from "../kit/headspace.mjs";
import { lantern } from "../kit/lights.mjs";

export default function lamplighter() {
  // 1. What the hands hold.
  const light = lantern({ hand: "left" });
  // 2. The figure: build, bones for everything that swings, manners.
  const figure = createFigure({
    name: "lamplighter", build: buildOf("angler"), extras: [...hairBones("angler"), ...light.bones],
    style: { energy: .8, ...light.style }, budget: 130,
  });
  // 3. Body, face and hair.
  const { body, room, skin } = faceOf(figure, "angler", { face: { smile: .6 } });
  // 4. Clothes, the outer ones first, and the hat.
  const shoes = softShoes(room, { height: .15 }), girdle = belt(room, { ease: .022 });
  const cloth = tunic(room, { hex: "#6f7f4a", sleeveHex: "#cfc3aa", under: [girdle[0]] });
  const legs = trousers(room, { hex: "#4a4433", tuck: .14, end: .07, under: [shoes, cloth, girdle[0]] });
  const hat = witchHat(room);
  tuckHair(figure, body, hat);
  // 5. Put everything on.
  figure.wear(skin(), cloth, girdle, legs, shoes, hat, light.layers(room));
  return figure;
}
```

Faces live in the table `people` in `kit/faces.mjs`: `faceOf(figure, name, { face, shape, skin, hair, beard, brows })` takes one and changes single numbers. A new person starts as a new entry there.

Every function explains its options in the comment above it. What there is:

| file in `kit/` | |
|---|---|
| `faces` `head` `age` `skin` `eyes` `mouth` | the twenty faces, bones of a face, years, skin, eyes |
| `groom` `drawn` `drift` `hair` `beard` | short hair, tied hair, long hair that trails, plaits, brows, beards |
| `body` `limbs` `bare` `feet` | builds, hands, a bare chest, bare feet, sandals, soft shoes, socks |
| `garments` `fitted` `small` `gear` | shirt, vest, trousers, boots, padded coat, tunic, doublet, hose, gloves, bracers, neckerchief, belt, strap, pouch |
| `robe` `gown` `setin` `apron` `wraps` `cloak` `fur` | coat, robe, gown with wide sleeves, long skirt, sleeves, apron, sash, tabard, shawl, short cape, scarf, towel, cape, cloak, pelt |
| `armour` | breastplate, collar, shoulders, elbows, arms, gauntlets, legs, shin guards |
| `hats` `brims` `helmets` `hoods` `masks` `feathers` `headspace` | caping, witch's, bard's and doctor's hat, cap, helmets, hood, headscarf, beaked mask, antlers, plume, a long feather |
| `lights` `weapons` `shields` `scabbards` `banners` `bows` `witchcraft` `kitchen` `trinkets` `music` `bags` `necklaces` | everything held, slung or hung |
| `pattern` `patterns` | checks, stripes, buttons, batik, borders, coats of arms |
| `wayfarer` | the visitor in both worlds: his face, his cloak, his hood |
| `mend` | patches sewn on, and stains |
| `stone` `monument` `boulders` `bones` `drapery` `stance` | statue with her plinth and cloak, golem, skeleton, and cloth that lies on somebody who never moves |
| `parts` `props` `sleeves` `cloth` `sdf` | tools for something new |
| `mesh` `atlas` `flatten` `texture` `pack` `worker` `weigh` `figure` | the baker itself |

## Rules that save time

- **Bones first.** What hangs or swings needs its bones in `extras`, or it moves like a board: `robeBones({ hem })` for coats, robes, long skirts, tabards and aprons (one set per person, for the longest one), `capeFor(hem)` for capes and cloaks, `mantleBones()` for anything on the shoulders, `sleeveBones()` for sleeves with a long tip, `gownBones()` for wide ones that hang open, `driftBones()` for long hair that trails, `scarfBones()`, `shoulderBones()` for shoulder plates, `hairBones(name)`, `plumeBones`, `featherBones`, `bagBones(side)`, `scabbardBones(side)`, and whatever a prop brings in `.bones`.
- **Tell clothes about each other.** `under: [layers worn on top of this one]` presses a garment flat, so that it never shows through. `on: [...]` and `over: [...]` name what something lies on. Give layers, not lists: `girdle[0]`, `...shoulders`.
- **Do not build what nobody sees.** Under a closed coat no shirt and no trousers are needed, only skin and boots.
- **Hats after hair.** Make the hat, then `tuckHair(figure, body, hat)`, then `skin()`. For a headscarf or a mask take the hair away: `faceOf(figure, name, { hair: false })`.
- **Trousers meet the shoes.** They end where a boot of 38 cm begins. With low shoes say so: `trousers(room, { tuck: .14, end: .07 })`.
- **Never cut along the cloth.** A `cut` that runs almost parallel to its surface leaves teeth and holes.
- Loud patterns once per person, everything else calm.

## In the hands

Make a prop before the figure. It brings `bones`, `style` and `layers(room)`; the arm then carries it properly in every pose, and every gesture uses the free hand. A hand can hold `lantern sword spear staff banner bow shield reins book bouquet ladle bowl rod`. The origin of a held thing is the grip: +y leaves the fist at the thumb, +z points past the knuckles.

Things worn on the back or at the belt are made after the clothes and get them in `on: [...]`, then they rest on what is really there.

The game may put something into a hand later: `figure.motion.style.right = "bowl"`, then `figure.motion.grip("right", object)`.

## How somebody moves

`style` in `createFigure`. Leave out what is ordinary.

| | |
|---|---|
| `energy` | .6 old and weary, 1 ordinary, 1.3 a child |
| `weight` | .85 light on the feet, 1.2 solid, 1.8 a walking boulder |
| `hunch` | .2 tired, .9 bent with age |
| `limp` | 0 to 1, drags the right leg |
| `sway` `stride` `armSwing` | 1 is ordinary, up to 1.4 |
| `floats` | 1 hovers above the ground |
| `belly` | how far the front stands out, so that hands lie on it: .03 a breastplate, .1 a good belly |
| `lap` | how much thicker than ordinary trousers the lap is, so that hands lie on the knees: .03 a heavy robe, -.065 bare bones |
| `palm` | how much thicker than ordinary ones the hands are: .045 for the golem |
| `brow` | what a helmet adds in front of the forehead, for the hand that shades the eyes: .025 |
| `brim` | how far the brim of a hat reaches from the middle of the head, so that no hand goes through it: .22 for a caping |
| `eats` | eats from the bowl in his hand |
| `pot` | where the pot stands for `stir` and `serve` |

What somebody can be asked to do is the list `Action` in `src/components/people/motion/style.ts`.

## Somebody new in the game

1. Write `cast/<name>.mjs` and bake it.
2. Give them a name, a greeting and small talk in `people` in `src/data/quests.ts`.
3. Give them a place and a day in `createDwellers` (`src/components/swamp-life.ts`) or `createFolk` (`src/components/meadow-life.ts`), and add the name to `names` above it. `top` is the height at which speech appears above the feet.

## Special people

- **Somebody who never moves:** `still: true` and `stance: "sit"`, or turns of single joints. Shade is then baked in that pose. Cloth that lies on somebody who sits is sculpted there, with a layer that says `posed: true` (`cast/resting-knight-cloak.mjs`).
- **Stone:** `petrify(figure, { hex, moss, lichen })` as the last line turns whoever has been dressed into a statue.
- **A ghost:** `look: { ghost: { color, from, to } }`. She thins out into wisps between the two heights.

## Known limits

- Hair is made of flat tresses. Closer than half a metre one can tell single ones apart.
- Clothes are moved by bones, not by simulated cloth. When somebody kneels in a long robe, a knee or a boot can come through for a moment.
- Two people never touch, and nothing passes from hand to hand.
- Tried with nine people at once on a desktop graphics card. On phones everybody except the visitor comes with pictures of half the size.
