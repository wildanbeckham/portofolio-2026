import { ShaderChunk } from "three";
import { ghostHead, ghostShines, ghostThins, ghostVertexHead } from "./ghost";
import { mirror } from "./mirror";

/**
 * GLSL that turns three's standard material into skin, eyes, hair, cloth, leather, metal, stone, wood and light.
 * Shape comes from the baked normal map; everything finer than a texel is drawn here and fades out
 * before it could shimmer.
 */
/** As many different surfaces as one person may wear. The baker counts them. */
export const surfaceLimit = 24;
/** How many numbers along each edge the block of noise has, see clayNoise. */
export const grainSize = 32;
export const vertexHead = /* glsl */`
attribute vec4 surface;
uniform vec4 surfaces[${surfaceLimit}];
uniform vec4 trims[${surfaceLimit}];
uniform vec3 skull;
flat varying vec4 vClay;
flat varying vec4 vTrim;
varying float vEdge;
varying vec3 vBind;
varying vec3 vAlong;${ghostVertexHead}`;

/** Hair on the head is lit partly as the round mass it forms; lit one by one, its locks would look like scales. */
export const vertexNormal = /* glsl */`
#ifdef STRANDS
  vec3 away = position - skull;
  objectNormal = normalize(objectNormal + normalize(away) * 2.4 * (1. - smoothstep(.13, .17, length(away))));
#endif`;

/** What every vertex hands on. The last two numbers of `surface` are the way the grain runs, see layGrain in unpack.ts. */
export const vertexBody = (steps: number) => /* glsl */`
vClay = surfaces[int(surface.x)];
vTrim = trims[int(surface.x)];
vEdge = surface.y / ${steps}.;
vBind = position;
vAlong = vec3(surface.zw / 127.5 - 1., 0.);
vAlong.z = 1. - abs(vAlong.x) - abs(vAlong.y);
if (vAlong.z < 0.) vAlong.xy = (1. - abs(vAlong.yx)) * vec2(vAlong.x < 0. ? -1. : 1., vAlong.y < 0. ? -1. : 1.);
#ifdef USE_SKINNING
  vAlong = vec4(skinMatrix * vec4(vAlong, 0.)).xyz;
#endif
vAlong = normalMatrix * vAlong;
#ifdef GHOST
  clayDrift(transformed);
#endif`;

export const fragmentHead = /* glsl */`
uniform vec3 iris;
uniform vec3 hairTones[2];
uniform float clayThin;
uniform float clayHere;
uniform float clayShine;
uniform float clayTime;
uniform sampler3D clayGrain;
flat varying vec4 vClay;
flat varying vec4 vTrim;
varying float vEdge;
varying vec3 vBind;
varying vec3 vAlong;
vec2 clayTexel;
vec3 clayTrim;
float clayLight, clayPixel, clayStrand, clayRough, clayTone, clayAcross;
vec3 clayAlong;
#define SKIN 0.
#define EYE 1.
#define HAIR 2.
#define CLOTH 3.
#define LEATHER 4.
#define METAL 5.
#define STONE 6.
#define WOOD 7.
#define GLOW 8.
// Hair has a material of its own; knowing that beforehand lets the compiler drop what the other one never needs.
#ifdef STRANDS
bool clayIs(float kind) { return kind == HAIR; }
#else
bool clayIs(float kind) { return kind != HAIR && abs(vClay.x - kind) < .5; }
#endif
// Value noise after Inigo Quilez, https://iquilezles.org. The random numbers lie ready in a small block that repeats, and the
// graphics card blends between them by itself. Worked out here, eight for each call, they took longer to build than all the rest.
float clayHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float clayNoise(vec3 x) { vec3 i = floor(x), f = x - i; return textureLod(clayGrain, (i + f * f * (3. - 2. * f) + .5) / ${grainSize}., 0.).r; }
float clayRow(float x) { float i = floor(x), f = x - i; return mix(clayHash(vec3(i, 3.1, 7.7)), clayHash(vec3(i + 1., 3.1, 7.7)), f * f * (3. - 2. * f)); }
vec3 clayLinear(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }

/** Falls softly from 1 to 0. With its edges swapped, smoothstep would do the same on most graphics cards, but on none is it promised. */
float clayFall(float from, float to, float x) { return 1. - smoothstep(from, to, x); }
/** How far a detail of this size in metres may still show: gone once it gets close to a pixel. */
float clayShows(float size) { return clayFall(.24, .62, clayPixel / size); }

/** Height in metres of the finest relief, and in clayRough what it does to the shine. */
float clayRelief() {
  vec3 p = vBind;
  float height = 0.;
  if (clayIs(CLOTH)) {
    // Uneven threads both ways, and the nap of worn cloth. A thread that is hardly wider than a pixel would break up into a maze.
    float show = clayShows(.00125), nap = clayNoise(p * 330.) - .5;
    height = nap * .0005 * clayShows(.0038);
    if (show > 0.) {
      float warp = clayNoise(vec3(p.x * 830., p.y * 95., p.z * 830.)), weft = clayNoise(vec3(p.x * 95., p.y * 830., p.z * 95.));
      height = ((warp + weft) * .00042 * vClay.w + nap * .0005) * show;
    }
  } else
  if (clayIs(LEATHER)) { float grain = clayNoise(p * 620.), pore = clayNoise(p * 1500.); clayRough = (clayNoise(p * 38.) - .5) * .26; height = grain * grain * .00055 * clayShows(.0021) + pore * .00012 * clayShows(.001); }
  else if (clayIs(SKIN)) { float pores = clayNoise(p * 1700.); clayRough = (clayNoise(p * 60.) - .5) * .12; height = pores * .00011 * clayShows(.0009) + clayNoise(p * 420.) * .00016 * clayShows(.0032); }
  else if (clayIs(METAL)) {
    // Hammered by hand, then rubbed with sand: long soft dents and fine scratches.
    float dents = clayNoise(p * 46.) + .5 * clayNoise(p * 90. + 4.), scratch = clayNoise(vec3(p.x * 1900., p.y * 90., p.z * 1900.));
    clayRough = (clayNoise(p * 24.) - .5) * .16 + (clayNoise(p * 210.) - .5) * .1 + (scratch - .5) * .22 * clayShows(.0008);
    height = dents * .00026 + scratch * .000035 * clayShows(.0008);
  } else if (clayIs(STONE)) {
    // Grain, and what a few hundred years of rain have done: a surface that is nowhere quite even, with pits that hold dirt.
    // The noise is built from cubes; turned and bent, nobody sees that.
    vec3 q = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6) * p; q += .006 * (clayNoise(q.yzx * 130.) - .5) * vec3(1., -1., 1.);
    float large = smoothstep(.66, .92, clayNoise(q * 82.)) * clayShows(.014), small = smoothstep(.64, .94, clayNoise(q.zxy * 190.)) * clayShows(.006);
    clayTone = 1. - vClay.w * (large * .42 + small * .3);
    height = clayNoise(p * 300.) * .0011 * clayShows(.004) + clayNoise(p * 900.) * .0006 * clayShows(.0014) + vClay.w * (clayNoise(q * 31.) * .0042 * clayShows(.034) - large * .0028 - small * .0012);
  }
  else if (clayIs(WOOD)) {
    // Fibres run the whole length of the timber: noise pulled long in that direction, which two numbers of the surface hold.
    vec3 along = vec3(vClay.zw, 1. - abs(vClay.z) - abs(vClay.w));
    if (along.z < 0.) along.xy = (1. - abs(along.yx)) * vec2(along.x < 0. ? -1. : 1., along.y < 0. ? -1. : 1.);
    along = normalize(along);
    p -= along * dot(p, along) * .955;
    float fibre = clayNoise(p * 1050.) - .5, year = clayNoise(p * 290. + 3.) - .5, few = clayShows(.0018), many = clayShows(.0065);
    clayTone = 1. + fibre * .5 * few + year * .62 * many;
    clayRough = -year * .16;
    height = fibre * .00034 * few + year * .0006 * many;
  }
  return height;
}
/**
 * Leans a normal by how a height in metres changes from pixel to pixel, both in view space. Where cloth is pulled so
 * far that it stands across its own smooth normal, the relief fades instead of tipping over.
 */
vec3 clayTilt(vec3 n, vec2 rise) {
  vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition), r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1), least = .35 * length(cross(dx, dy)) + 1e-12;
  return normalize(max(abs(det), least) * n + clamp(det / least, -1., 1.) * (rise.x * r1 + rise.y * r2));
}

float clayLine(float d, float thick, float soft) { return clayFall(thick - soft, thick + soft, d) * min(1., thick * 2.4 / soft); }
/** Height of the edging in metres: a rounded rim with a groove beside it on metal, sewn-on braid on cloth. */
float clayRim(float e, float soft) {
  if (clayIs(METAL)) return max(1. - pow(abs(min(e, 1.) * 2. - 1.), 4.), 0.) * .15 * vTrim.w - clayLine(abs(e - 1.42), .07, soft) * .0003 * clayFall(.03, .09, soft);
  if (vTrim.w < 0.) return 0.;
  return (smoothstep(.3 - soft, .3 + soft, e) * clayFall(1. - soft, 1. + soft, e) + clayLine(abs(e - 1.32), .07, soft)) * .0007;
}
/**
 * Edging, drawn from the distance to the edge and therefore sharp at any size. Counted in widths of the
 * trim: x how much of it covers this place, y how much the engraved line beside it darkens, z its slope in metres.
 */
vec3 clayEdging(float soft) {
  float wide = abs(vTrim.w), e = vEdge;
  if (wide == 0. || clayIs(HAIR)) return vec3(0.);
  float reach = max(soft, .04), slope = 0.;
  if (clayIs(METAL)) {
    float under = 0.; // the shadow a plate throws on the one tucked below it
    if (vClay.w > 0.) { e = mod(e + .01, vClay.w); under = smoothstep(vClay.w - 1.3, vClay.w - .2, e); }
    slope = (clayRim(e + reach, soft) - clayRim(e - reach, soft)) / (2. * reach);
    return vec3(clayFall(1. - soft, 1. + soft, e), max(clayLine(abs(e - 1.42), .07, soft) * .7, under), slope);
  }
  if (e > 2.2) return vec3(0.);
  if (vTrim.w < 0.) { // two threads and a row of small diamonds
    float u = atan(vBind.x, -vBind.z) * .26 / wide, diamond = abs(fract(u / .47) - .5) * .47 + abs(e - .7);
    float ink = max(max(clayLine(abs(e - .39), .036, soft), clayLine(abs(e - 1.), .036, soft)), clayFall(.165 - soft, .165 + soft, diamond) * smoothstep(.065 - soft, .065 + soft, diamond));
    return vec3(ink * .85, 0., 0.);
  }
  float band = smoothstep(.3 - soft, .3 + soft, e) * clayFall(1. - soft, 1. + soft, e);
  slope = (clayRim(e + reach, soft) - clayRim(e - reach, soft)) / (2. * reach);
  return vec3(max(band, clayLine(abs(e - 1.32), .07, soft)), 0., slope);
}

/** An iris with depth: dark rim, fibres, light from above that gathers in its lower half, and the shadow of the lid. */
vec3 clayEye(vec2 p) {
  float r = length(p), angle = atan(p.y, p.x), soft = fwidth(r) + .004;
  float fibres = clayNoise(vec3(cos(angle) * 9., sin(angle) * 9., r * 5.)) * .6 + clayNoise(vec3(cos(angle) * 23., sin(angle) * 23., 4.)) * .4;
  vec3 white = mix(vec3(.43, .385, .35), vec3(.36, .22, .19), smoothstep(.6, 1., r) * .8);
  vec3 ring = iris * mix(1.35, .8, smoothstep(.2, .5, r)) * (.5 + fibres) * mix(2., .45, smoothstep(-.42, .26, p.y));
  ring = mix(ring, iris * .08, smoothstep(.4, .53, r));
  vec3 color = mix(ring, white, smoothstep(.54 - soft, .54 + soft * 2., r));
  color = mix(vec3(.004), color, smoothstep(.21 - soft, .21 + soft, r));
  return color * mix(1., .3, smoothstep(.08, .5, p.y)) * mix(1., .7, smoothstep(.4, .8, abs(p.x)));
}${ghostHead}`;

/** Light that behaves differently per surface: soft red edges on skin, two shines on hair, a dull glow on cloth. */
const directLight = /* glsl */`${mirror}
void RE_Direct_Clay(const in IncidentLight givenLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  // Nothing here has tone mapping. Right beside a lamp skin would burn to orange and white cloth to lemon, so what is
  // brighter than any daylight rises ever slower, and pales a little on the way, as it does to an eye.
  IncidentLight directLight = givenLight;
  float top = max(max(givenLight.color.r, givenLight.color.g), max(givenLight.color.b, 1e-4)), over = max(top - 4.05, 0.);
  directLight.color = mix(givenLight.color * ((min(top, 4.05) + over / (1. + over / 1.2)) / top), vec3(min(top, 4.05)), .3 * smoothstep(0., 1.2, over));
  vec3 l = directLight.direction, v = geometryViewDir;
  float facing = dot(geometryNormal, l);
  if (clayIs(HAIR)) {
    vec3 h = normalize(l + v);
    float jitter = (clayStrand - .5) * .22, one = dot(clayAlong, h) + .07 + jitter, two = dot(clayAlong, h) - .1 + jitter * 1.4;
    float lit = smoothstep(-.25, .55, facing);
    float sharp = pow(max(1. - one * one, 0.), 95.), wide = pow(max(1. - two * two, 0.), 16.);
    reflectedLight.directSpecular += directLight.color * lit * (sharp * .035 * (.4 + clayStrand) + wide * (material.diffuseColor * .55 + .006));
    reflectedLight.directDiffuse += directLight.color * lit * .75 * BRDF_Lambert(material.diffuseColor);
    return;
  }
  vec3 before = reflectedLight.directSpecular, dark = reflectedLight.directDiffuse;
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, v, geometryClearcoatNormal, material, reflectedLight);
  // Without tone mapping a mirrored sun would burn a hard white hole into the plate, so it swells softly towards a limit.
  if (clayIs(METAL)) { vec3 sun = (reflectedLight.directSpecular - before) * smoothstep(0., .45, facing); reflectedLight.directSpecular = before + sun / (1. + sun / .9) * .25; }
  else reflectedLight.directDiffuse = dark + (reflectedLight.directDiffuse - dark) * smoothstep(0., .3, facing); // hides the facets where shadow begins
  if (clayIs(SKIN)) {
    // Light creeps past the edge of the shadow and comes out red.
    vec3 reach = vec3(.34, .13, .07), soft = saturate((facing + reach) / (1. + reach));
    reflectedLight.directDiffuse += directLight.color * max(soft * soft - saturate(facing), 0.) * BRDF_Lambert(material.diffuseColor);
  }
  if (clayIs(CLOTH)) {
    float rim = 1. - saturate(dot(geometryNormal, v));
    reflectedLight.directDiffuse += directLight.color * (saturate((facing + .25) / 1.25) * rim * rim * .22) * BRDF_Lambert(material.diffuseColor + .05);
  }
}
#undef RE_Direct
#define RE_Direct RE_Direct_Clay

/** Hair is a bundle of cylinders: it mirrors across the strands, never along them. */
vec3 clayMirror(vec3 v, vec3 n, float roughness) {
  float share = 1., spark = 0.;
  if (clayIs(HAIR)) { n = normalize(mix(n, normalize(v - clayAlong * dot(v, clayAlong)), .55)); roughness = .46; share = .1 + .9 * clayStrand * clayStrand; }
  if (clayIs(EYE)) {
    // A wet eye mirrors the whole sky as a grey veil; keep little of that, and one clear spark high on the iris.
    spark = smoothstep(.978, .99, dot(reflect(-v, n), normalize(vec3(-.4, .62, .78)))) * 17. * sqrt(clayWorld);
    share = .22;
  }
  // Rough things gather light around their normal rather than around the mirrored ray.
  vec3 ray = normalize(mix(reflect(-v, n), n, pow4(roughness)));
  return claySky(transformDirectionByInverseViewMatrix(ray, viewMatrix), roughness) * share + spark;
}`;

type Edit = (original: string) => string;
export const fragmentParts: Record<string, Edit> = {
  map_fragment: () => /* glsl */`
#ifndef GHOST
if (clayHere < 1. && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) >= clayHere) discard;
#endif
// The inside of an opening turns its smooth normals away from us. Where they still face us, a crease has folded over itself.
// Sheets are spared: they have two good sides, and pulled wide between two legs they stand across their own normals.
if (!gl_FrontFacing && vClay.y > 0. && !clayIs(HAIR) && dot(vNormal, vViewPosition) > 0.) discard;
clayTexel = texture2D(normalMap, vNormalMapUv).xy;
vec3 clayPaint = texture2D(map, vec2(vMapUv.x, vMapUv.y * .5)).rgb;
clayLight = texture2D(map, vec2(vMapUv.x, vMapUv.y * .5 + .5)).g;
clayPixel = max(length(dFdx(vBind)), length(dFdy(vBind)));
clayRough = 0.;
clayTone = 1.;
clayStrand = .5;
clayAcross = 0.;
if (clayIs(EYE)) { diffuseColor.rgb = clayEye(vMapUv * 2. - 1.); clayLight = 1.; }
else if (clayIs(HAIR)) {
  // A lock's uv holds the millimetres across it and its share of light. Tresses, bundles, then single strands.
  clayLight = .1 + .9 * vMapUv.y;
  float flat64 = vMapUv.x * 64., w = length(vec2(dFdx(flat64), dFdy(flat64)));
  clayAcross = flat64 + (clayNoise(vBind * 30.) - .5) * 1. + (clayNoise(vBind * 110.) - .5) * .25;
  // Strands stop one by one, so neither hairline nor tip is ever cut in a straight line. Here vEdge is millimetres.
  // Where they are too fine to draw, hair gets thinner towards its end instead: alpha picks how many samples of a pixel it covers.
  float fine = clayFall(.24, .62, w * 2.6), broad = clayFall(.3, .75, w * .8), ends = clayRow(clayAcross * .6 + 7.) * 4. * broad + clayRow(clayAcross * 2.6 + 40.) * 7. * fine;
  diffuseColor.a = saturate((vEdge - ends) / (7. * (1. - fine) * clayFall(.9, 2.6, w) + w * .7) + .1);
  if (diffuseColor.a < clayThin) discard;
  clayStrand += (clayRow(clayAcross * .24 + 13.) - .5) * .2 * clayFall(.4, .9, w * .24) + (clayRow(clayAcross * .8) - .5) * .5 * broad + (clayRow(clayAcross * 2.6 + 40.) - .5) * .55 * fine;
  diffuseColor.rgb = mix(hairTones[0], hairTones[1], saturate(clayStrand * 1.5 - .45 + (clayNoise(vBind * 22.) - .5) * .4)) * mix(.6, 1.2, clayStrand);
}
else diffuseColor.rgb *= clayLinear(clayPaint);
// Some light comes through the back of a sheet of cloth, little through leather or steel, next to none into a trouser leg. Carved cloth is as pale behind as in front.
if (!gl_FrontFacing && !clayIs(HAIR)) { float dim = vClay.y > 0. ? .3 : clayIs(CLOTH) ? .74 : clayIs(STONE) ? .92 : .5; diffuseColor.rgb *= dim; clayLight *= dim; }
clayTrim = clayEdging(clamp(fwidth(vEdge) * .7, .004, 2.));
diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .75 * clayTrim.y), vTrim.rgb * (clayIs(CLOTH) ? .75 + .5 * clayNoise(vBind * vec3(700., 1100., 700.)) : mix(.6, 1.05, clayLight)), clayTrim.x);${ghostThins}`,
  normal_fragment_maps: () => /* glsl */`
if (!clayIs(EYE)) {
  vec2 lean = clayTexel * 2. - 1.;
  clayAlong = normalize(vAlong - normal * dot(vAlong, normal) + normal * 1e-6);
  if (clayIs(HAIR)) {
    normal = clayTilt(normal, vec2(dFdx(clayStrand), dFdy(clayStrand)) * .0011);
  } else {
    normal = normalize(cross(clayAlong, normal) * lean.x + clayAlong * faceDirection * lean.y + normal * sqrt(saturate(1. - dot(lean, lean))));
    float relief = clayRelief();
    normal = clayTilt(normal, vec2(dFdx(relief), dFdy(relief)) + clayTrim.z * vec2(dFdx(vEdge), dFdy(vEdge)));
    diffuseColor.rgb *= clayIs(CLOTH) ? 1. + relief * 420. : clayTone;
  }
}
roughnessFactor = clamp(roughnessFactor + clayRough, .06, 1.);
if (clayIs(CLOTH)) roughnessFactor = mix(roughnessFactor, .5, clayTrim.x); // gold thread
// Dirt and shade take the polish off metal.
if (clayIs(METAL)) roughnessFactor = mix(max(roughnessFactor, .62), roughnessFactor, smoothstep(.12, .5, clayLight));`,
  roughnessmap_fragment: () => "float roughnessFactor = abs(vClay.y);",
  metalnessmap_fragment: () => "float metalnessFactor = clayIs(WOOD) ? 0. : mix(vClay.z, max(vClay.z, .5), clayTrim.x);",
  // What glows shows its own colour, the brighter the paler, and hardly cares about light and fog.
  emissivemap_fragment: () => /* glsl */`
if (clayIs(GLOW)) { totalEmissiveRadiance = 1. - exp(-diffuseColor.rgb * vClay.w * (.95 + .1 * clayNoise(vec3(vBind.xz * 9., clayTime * 2.1)))); diffuseColor.rgb *= .1; }
if (clayIs(EYE)) totalEmissiveRadiance += diffuseColor.rgb * clayShine;${ghostShines}`,
  fog_fragment: () => /* glsl */`
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clayIs(GLOW) ? fogFactor * .4 : fogFactor);
#endif`,
  lights_physical_pars_fragment: (original) => original + directLight,
  // Three writes the whole calculation down once for every lamp in the world. Here it stands once, and skips the lamps that do not reach this far.
  lights_fragment_begin: () => ShaderChunk.lights_fragment_begin.replace(/#pragma unroll_loop_start\s+for \( int i = 0; i < NUM_POINT_LIGHTS;[\s\S]*?#pragma unroll_loop_end/, `for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
    getPointLightInfo(pointLights[i], geometryPosition, directLight);
    if (directLight.visible) RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }`),
  lights_fragment_maps: () => /* glsl */`
iblIrradiance += PI * claySky(transformNormalByInverseViewMatrix(geometryNormal, viewMatrix), 1.);
radiance += clayMirror(geometryViewDir, geometryNormal, material.roughness);`,
  aomap_fragment: () => /* glsl */`
{
  // Light bounces inside a crease, so shadows there take on the colour of the surface.
  vec3 a = 2.0404 * diffuseColor.rgb - .3324, b = -4.7951 * diffuseColor.rgb + .6417, c = 2.7552 * diffuseColor.rgb + .6903;
  float ao = clayLight, shine = 1., view = saturate(dot(geometryNormal, geometryViewDir));
  vec3 bounced = max(vec3(ao), ((ao * a + b) * ao + c) * ao);
  if (clayIs(SKIN)) {
    bounced = pow(bounced, vec3(.56, .72, .8)); // light travels inside skin and lifts eye sockets
    shine = smoothstep(.01, .07, diffuseColor.g); // painted scalp does not shine like skin
    float open = mix(.12, 1., smoothstep(.15, .36, ao)); // the shadow map is too coarse to keep the sun out of a nostril
    reflectedLight.directDiffuse *= open;
    reflectedLight.directSpecular *= open;
  }
  if (clayIs(CLOTH)) bounced *= 1. + .3 * pow(1. - view, 3.);
  reflectedLight.indirectDiffuse *= bounced;
  reflectedLight.directDiffuse *= mix(vec3(1.), bounced, .45);
  float occluded = computeSpecularOcclusion(view, ao, material.roughness);
  reflectedLight.indirectSpecular *= occluded * shine;
  reflectedLight.directSpecular *= mix(1., ao, .6) * shine;
}`,
};
