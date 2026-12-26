import * as THREE from "three";

/**
 * A slack rope or a taut line between two points. The curve is computed in the shader, so moving
 * an end costs two vectors and no geometry is rebuilt.
 */
export type Cord = { mesh: THREE.Mesh; span: (from: THREE.Vector3, to: THREE.Vector3, sag: number) => void; dispose: () => void };

export function createCord(color: string, thickness: number, { segments = 18, sides = 6, twist = 0 } = {}): Cord {
  const uniforms = { from: { value: new THREE.Vector3() }, to: { value: new THREE.Vector3() }, sag: { value: 0 }, twist: { value: twist } };
  const geometry = new THREE.CylinderGeometry(thickness, thickness, 1, sides, segments, true).translate(0, .5, 0);
  const material = new THREE.MeshStandardMaterial({ color, roughness: .9 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        uniform vec3 from; uniform vec3 to; uniform float sag; varying float vAlong; varying float vRound;
        vec3 cordAt(float t) { vec3 p = mix(from, to, t); p.y -= sag * 4.0 * t * (1.0 - t); return p; }`)
      .replace("#include <beginnormal_vertex>", `float along = position.y;
        vec3 ahead = normalize(cordAt(min(along + .02, 1.0)) - cordAt(max(along - .02, 0.0)));
        vec3 sideways = normalize(cross(ahead, abs(ahead.y) > .95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
        vec3 upward = cross(sideways, ahead);
        vec3 objectNormal = normalize(sideways * normal.x + upward * normal.z);
        vAlong = along * length(to - from); vRound = atan(normal.z, normal.x);`)
      .replace("#include <begin_vertex>", "vec3 transformed = cordAt(along) + sideways * position.x + upward * position.z;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vAlong; varying float vRound; uniform float twist;")
      // Darker grooves wind around a twisted rope.
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - twist * smoothstep(.2, 1.0, sin(vAlong * 95.0 + vRound * 2.0));");
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    span(from, to, sag) {
      uniforms.from.value.copy(from);
      uniforms.to.value.copy(to);
      uniforms.sag.value = sag;
      mesh.visible = true;
    },
    dispose() { material.dispose(); },
  };
}
