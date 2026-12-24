import * as THREE from 'three';
import { SKIN_GLSL, skinUniforms } from './skins.ts';

export interface ToonUniforms { uFlash: { value: number }; uFlashColor: { value: THREE.Color }; uRim: { value: THREE.Color }; uFade: { value: number } }
type All = ToonUniforms & ReturnType<typeof skinUniforms>;
/**
 * Standard PBR shading that reads roughness, metalness and glow per vertex, plus a
 * coloured rim so characters pop off the sand. `uFade` is the opacity of see-through
 * fighters, and the skin uniforms repaint an outfit without another mesh.
 */
export function toonMaterial(): THREE.MeshStandardMaterial & { u: All } {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 0.9 }) as THREE.MeshStandardMaterial & { u: All };
  m.u = { uFlash: { value: 0 }, uFlashColor: { value: new THREE.Color('#ffffff') }, uRim: { value: new THREE.Color('#ffd9a0').multiplyScalar(0.35) }, uFade: { value: 1 }, ...skinUniforms() };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mat; varying vec4 vMat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = mat;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vMat; uniform float uFlash, uFade; uniform vec3 uFlashColor, uRim;\n' + SKIN_GLSL.head)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + SKIN_GLSL.color)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = uSk.x > 1.5 ? mix(vMat.r, uSk.z, 0.8) : vMat.r;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = uSk.x > 1.5 ? max(vMat.g, uSk.y) : vMat.g;')
      .replace('#include <opaque_fragment>', `
        float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6);
        outgoingLight += uRim * rim * (0.4 + 0.6 * saturate(normal.y + 0.4)) * vMat.a;
        outgoingLight += diffuseColor.rgb * vMat.b * 1.5;
        if (uSk.x > 1.5) outgoingLight += diffuseColor.rgb * uSk.w;
        diffuseColor.a = uFade;
        outgoingLight = mix(outgoingLight, uFlashColor, uFlash);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'toon';
  return m;
}

/** Soft desert sky baked into a reflection map. */
export function skyEnv(r: THREE.WebGLRenderer, top = '#7fc4ee', mid = '#ffe9c4', low = '#c98352'): THREE.Texture {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(mid) }, c: { value: new THREE.Color(low) } },
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 p; uniform vec3 a,b,c; void main(){ vec3 k = p.y > 0.0 ? mix(b, a, smoothstep(0.0, 0.5, p.y)) : mix(b, c, smoothstep(0.0, -0.15, p.y)); float s = pow(max(dot(normalize(p), normalize(vec3(-0.5,0.75,0.45))),0.0), 60.0); gl_FragColor = vec4(k + vec3(9.0,7.5,5.0) * s, 1.0); }',
  })));
  const g = new THREE.PMREMGenerator(r), t = g.fromScene(s, 0.02).texture;
  g.dispose();
  return t;
}
