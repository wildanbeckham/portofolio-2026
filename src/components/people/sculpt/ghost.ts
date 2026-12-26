/** Turns somebody into a ghost, see `ghostly`. Heights are metres in the sculpt: whole above `from`, gone at `to`. */
export type Ghost = {
  /** The light along the outline. Default a pale teal. */
  color?: string;
  /** Default: from the knees (.52) down to just above the ground (.06). */
  from?: number; to?: number;
  /** How much of the world is kept out where we look straight at the body, 0 to 1. Default .86. */
  solid?: number;
  /** Strength of the light. Default 1. */
  glow?: number;
};

/** Below the knees the body narrows and sways like smoke. */
export const ghostVertexHead = /* glsl */`
#ifdef GHOST
uniform vec2 veilSpan;
uniform float clayTime;
void clayDrift(inout vec3 p) {
  float down = clamp((veilSpan.x - p.y) / (veilSpan.x - veilSpan.y), 0., 1.2), loose = down * down;
  p.xz *= 1. - .3 * loose;
  p.x += (sin(p.y * 7. + clayTime * .8) * .05 + sin(p.y * 15. - clayTime * 1.3 + p.z * 9.) * .018) * loose;
  p.z += (cos(p.y * 6. + clayTime * .6 + 1.) * .045 - .06) * loose;
}
#endif`;

/**
 * A ghost is drawn twice: first nothing but its depth, then, blended, whatever is nearest. So no back shines through
 * a front and nothing has to be sorted. The soft ends of the wisps come from blending, not from a pattern of dots.
 */
export const ghostHead = /* glsl */`
#ifdef GHOST
uniform vec2 veilSpan;
uniform vec4 veil;
uniform float veilGlow;
float clayVeil;
float clayWisps() {
  float down = saturate((veilSpan.x - vBind.y) / (veilSpan.x - veilSpan.y));
  // Long strands that stream upwards; some are eaten away early, others reach almost to the ground.
  vec3 p = vec3(vBind.x * 15., vBind.y * 2.4 + clayTime * .14, vBind.z * 15.);
  float n = smoothstep(.24, .74, clayNoise(p) * .55 + clayNoise(p * 2.1 + 5.) * .3 + clayNoise(p * 4.7 - clayTime * .1) * .15);
  return smoothstep(0., .75, n * 1.3 + .8 - down * 1.75) * (1. - .5 * down);
}
#endif`;

/** After the paint: how much is left here. The first pass ends at this point. */
export const ghostThins = /* glsl */`
#ifdef GHOST
clayVeil = clayWisps();
if (clayVeil < .008) discard;
#ifdef VEIL
  #ifdef STRANDS
  if (diffuseColor.a < .5) discard;
  #endif
  gl_FragColor = vec4(0.);
  return;
#endif
#endif`;

/** After the normals: cold colours, and light where we look along the surface or where it dissolves. */
export const ghostShines = /* glsl */`
#ifdef GHOST
{
  float edge = 1. - abs(dot(normalize(mix(nonPerturbedNormal, normal, .3)), normalize(vViewPosition))), rim = edge * edge * mix(edge, 1., .3);
  float grey = dot(diffuseColor.rgb, vec3(.3, .6, .1));
  diffuseColor.rgb = mix(diffuseColor.rgb, veil.rgb * grey * 1.25, .5);
  // It gives light of its own, a little everywhere, so that a dark night does not swallow the face. Black hair keeps its outline dark, or every gap between two locks would shine.
  totalEmissiveRadiance += veil.rgb * (rim * .72 * smoothstep(.02, .22, grey) + clayVeil * (1. - clayVeil) * .5 + .03 + grey * .4 * clayLight) * veilGlow;
  diffuseColor.a *= clayVeil * mix(veil.a * mix(.82, 1., smoothstep(veilSpan.x, veilSpan.x + .55, vBind.y)), 1., rim) * clayHere;
}
#endif`;
