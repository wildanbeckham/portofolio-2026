/**
 * What a body should do this frame, in terms a person would use. Everything is written for an adult
 * 1.75 tall and scaled by the rig. Sideways values count outward, so both arms and both legs of a
 * symmetrical pose carry the same numbers.
 */
import { hypot } from "./math";

export type Side = 0 | 1;
/**
 * What a reaching hand is measured from. "body" rides along with the pelvis but stays level and calm, "chest"
 * and "hips" move with that part, all three written as if standing. "ground" is the floor, seen from the root.
 * "knee" and "across" start at the own or the other knee. "tool" runs along whatever the other hand holds:
 * y along the tool, z past the knuckles. "head" turns with the head.
 */
export type Frame = "body" | "chest" | "hips" | "head" | "ground" | "knee" | "across" | "tool";

export type ArmPose = {
  /** Upper arm, radians: forward, away from the body, and turned so that a bent forearm points inward. */
  fore: number; out: number; turn: number;
  elbow: number;
  /** Forearm roll, positive turns the palm down. Then the wrist: toward the palm, and toward the thumb. */
  roll: number; wrist: number; side: number;
  /** 0 open hand, 1 fist. */
  curl: number; thumb: number;
  /** Tilt of a held tool inside the fist, from the thumb side toward the fingers. */
  cant: number;
  /** Turn of a held tool about its own length, away from the body: a bowstring then passes outside the forearm instead of through it. */
  spin: number;
  /** True while the tool in this hand stands on the ground: the fist then slides along it to whatever height it takes. */
  planted: boolean;
  /** Shoulder raised or pushed forward beyond what the arm needs by itself. */
  shrug: number; push: number;
  /** 0 uses the angles above, 1 brings the palm to (x, y, z), given for someone standing at the origin. */
  reach: number; x: number; y: number; z: number; frame: Frame;
  /** Above 0 the place only gives the direction: the arm is this straight, 1 being fully, whatever the build. */
  stretch: number;
  /** Where the elbow points while reaching. */
  ex: number; ey: number; ez: number;
  /** 0 leaves the wrist to the arm, 1 points the fingers along f and the thumb side along t (x outward). */
  aim: number; fx: number; fy: number; fz: number; tx: number; ty: number; tz: number;
};
export type FootPose = {
  /** Where the ankle stands: outward from the middle and forward, plus the outward turn. */
  x: number; z: number; yaw: number;
  /** Heel raised, in radians; the ball of the foot stays down. */
  heel: number;
};
export type LegPose = {
  /** Only used while a leg hangs free: thigh forward and outward, knee, toes pointed. */
  fore: number; out: number; knee: number; point: number;
};
export type Pose = {
  /** Pelvis moved from standing, metres, and turned, radians. Like every turn here: pitch forward, yaw to the left, roll to the right. */
  x: number; y: number; z: number; pitch: number; yaw: number; roll: number;
  /** Curve of the back, shared by spine and chest: forward, turned left, leaning to the right. */
  bend: number; twist: number; lean: number;
  /** A back that is only round between the shoulders, as age makes it. */
  round: number;
  /** Head on top of that. follow 0 keeps it level whatever the back does, 1 lets it ride along. */
  nod: number; turn: number; tilt: number; follow: number;
  /** Lids lowered, 0 to 1. */
  squint: number;
  /** Mouth open beyond what talking does: .1 parted lips, .5 a laugh, 1 a yawn. */
  jaw: number;
  /** 1 follows whatever there is to see, 0 is lost in what it is doing. */
  attend: number;
  /** 1 while the weight rests on a seat, so cloth knows it has to make way. */
  seated: number;
  arms: [ArmPose, ArmPose];
  feet: [FootPose, FootPose];
  legs: [LegPose, LegPose];
  /** Metres above the ground under someone's own power. Above zero the legs hang free. */
  lift: number;
  /** How fast this pose is taken; 1 settles in about .35 s. */
  pace: number;
  /** A new number means: a new pose starts here, so ease into it instead of jumping. */
  beat: number;
};

const arm = (): ArmPose => ({ fore: 0, out: 0, turn: 0, elbow: 0, roll: 0, wrist: 0, side: 0, curl: 0, thumb: 0, cant: 0, spin: 0, planted: false, shrug: 0, push: 0, reach: 0, x: 0, y: 0, z: 0, frame: "chest", stretch: 0, ex: 0, ey: 0, ez: 0, aim: 0, fx: 0, fy: -1, fz: 0, tx: 0, ty: 0, tz: 1 });
const foot = (): FootPose => ({ x: 0, z: 0, yaw: 0, heel: 0 });
const leg = (): LegPose => ({ fore: 0, out: 0, knee: 0, point: 0 });
export const createPose = (): Pose => ({
  x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, bend: 0, twist: 0, lean: 0, round: 0, nod: 0, turn: 0, tilt: 0, follow: 0, squint: 0, jaw: 0, attend: 1, seated: 0,
  arms: [arm(), arm()], feet: [foot(), foot()], legs: [leg(), leg()], lift: 0, pace: 1, beat: 0,
});

/** A relaxed arm hanging beside the body. */
export function restArm(limb: ArmPose) {
  limb.fore = -.02; limb.out = .13; limb.turn = .12;
  limb.elbow = .26; limb.roll = .3; limb.wrist = .06; limb.side = 0;
  limb.curl = .28; limb.thumb = .2; limb.cant = limb.spin = 0; limb.planted = false; limb.shrug = 0; limb.push = 0;
  limb.reach = limb.stretch = 0; limb.x = .24; limb.y = .8; limb.z = .05; limb.frame = "chest";
  limb.ex = .5; limb.ey = -.6; limb.ez = -.6;
  limb.aim = 0; limb.fx = 0; limb.fy = -1; limb.fz = 0; limb.tx = 0; limb.ty = 0; limb.tz = 1;
  return limb;
}
export function resetPose(pose: Pose) {
  pose.x = pose.y = pose.z = pose.pitch = pose.yaw = pose.roll = 0;
  pose.bend = pose.twist = pose.lean = pose.round = 0;
  pose.nod = pose.turn = pose.tilt = pose.squint = pose.jaw = pose.seated = 0;
  pose.follow = .12; pose.attend = 1;
  pose.lift = 0; pose.pace = 1; pose.beat = 0;
  for (const limb of pose.arms) restArm(limb);
  for (const item of pose.feet) { item.x = .1; item.z = 0; item.yaw = .13; item.heel = 0; }
  for (const item of pose.legs) { item.fore = .12; item.out = .04; item.knee = .3; item.point = .5; }
}

/** Bring a hand to a place. The elbow keeps pointing where it did unless told otherwise. */
export function reachTo(limb: ArmPose, frame: Frame, x: number, y: number, z: number, amount = 1) {
  limb.reach = amount; limb.frame = frame; limb.x = x; limb.y = y; limb.z = z;
  return limb;
}
export function elbowTo(limb: ArmPose, x: number, y: number, z: number) {
  limb.ex = x; limb.ey = y; limb.ez = z;
  return limb;
}
/** Set the hand itself: where the fingers point and where the thumb side points. */
export function handTo(limb: ArmPose, fx: number, fy: number, fz: number, tx: number, ty: number, tz: number, amount = 1) {
  limb.aim = amount;
  limb.fx = fx; limb.fy = fy; limb.fz = fz; limb.tx = tx; limb.ty = ty; limb.tz = tz;
  return limb;
}
/** Bring the fingertips to a place instead of the palm: a cheek to scratch, a strap to pull. The rest as in handTo. */
export function tipsTo(limb: ArmPose, frame: Frame, x: number, y: number, z: number, fx: number, fy: number, fz: number, tx: number, ty: number, tz: number, curl = .25) {
  const long = 1 / hypot(fx, fy, fz); fx *= long; fy *= long; fz *= long;
  const along = tx * fx + ty * fy + tz * fz; tx -= along * fx; ty -= along * fy; tz -= along * fz;
  const wide = 1 / Math.max(hypot(tx, ty, tz), 1e-6); tx *= wide; ty *= wide; tz *= wide;
  // From the middle of the palm the fingers go on along the hand and close toward the side it faces.
  const bend = 1.75 * curl; const far = .024 + .082 * Math.cos(bend); const deep = .082 * Math.sin(bend) - .02;
  elbowTo(reachTo(limb, frame, x - fx * far - (fy * tz - fz * ty) * deep, y - fy * far - (fz * tx - fx * tz) * deep, z - fz * far - (fx * ty - fy * tx) * deep), .5, -.95, -.12);
  handTo(limb, fx, fy, fz, tx, ty, tz);
  return grasp(limb, curl, curl * .8);
}
export function grasp(limb: ArmPose, curl: number, thumb = curl) {
  limb.curl = curl; limb.thumb = thumb;
  return limb;
}
