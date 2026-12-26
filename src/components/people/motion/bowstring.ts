import { palm } from "./limbs";
import { mix, rotate, unrotate } from "./math";
import { ARMS, type Rig } from "./rig";

const v = new Float64Array(6);

/**
 * A sculpted bow brings two bones: `nock`, where both halves of the string meet, and `arrow` on it. The nock goes along with
 * the fingers that draw, and the arrow lies on it, pointing over the grip, for as long as there is one.
 */
export function createBowstring(rig: Rig) {
  const { person, nodes, at, world, rest } = rig;
  if (!person.has("nock")) return null;
  const nock = person.index("nock"); const bow = rig.parents[nock];
  const arrow = person.has("arrow") ? nodes[person.index("arrow")] : null;
  /** The hand that draws is the one without the bow. */
  const pulls = rig.under(bow, ARMS[0]) ? 1 : 0;
  const hand = ARMS[pulls] + 3;
  return {
    update(strain: number, nocked: boolean) {
      const { unit } = person;
      rotate(v, 0, world, hand * 4, (pulls ? 1 : -1) * palm.side * unit, -palm.down * unit, palm.thumb * unit);
      for (let k = 0; k < 3; k++) v[k] += at[hand * 3 + k] - at[bow * 3 + k];
      unrotate(v, 3, world, bow * 4, v[0], v[1], v[2]);
      const drawn = Math.min(1, strain * 8);
      const x = mix(rest[nock * 3], v[3], drawn); const y = mix(rest[nock * 3 + 1], v[4], drawn); const z = mix(rest[nock * 3 + 2], v[5], drawn);
      nodes[nock].position.set(x, y, z);
      if (!arrow) return;
      arrow.scale.setScalar(nocked ? 1 : .001);
      // The short way from +z to the line over the grip.
      const dx = -x; const dy = .012 * unit - y; const dz = -z;
      const size = 1 / Math.max(Math.sqrt(dx * dx + dy * dy + dz * dz), 1e-6);
      arrow.quaternion.set(-dy * size, dx * size, 0, 1 + dz * size).normalize();
    },
  };
}
