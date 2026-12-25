'use strict';
// Финальная картинка: свечение, мягкая глубина резкости, цвет, виньетка, зерно.
class Post {
  constructor(R) {
    this.R = R; const T = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { ...T, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.L = [0, 1, 2, 3, 4, 5].map(() => new THREE.WebGLRenderTarget(4, 4, { ...T, depthBuffer: false })); this.B = this.L.slice(0, 5).map(() => new THREE.WebGLRenderTarget(4, 4, { ...T, depthBuffer: false }));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad);
    const vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', M = (fs, u) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 v;' + fs, uniforms: u, depthTest: false, depthWrite: false });
    const t = () => ({ value: null }), px = () => ({ value: new THREE.Vector2() });
    this.down = M(`uniform sampler2D a;uniform vec2 px;void main(){vec4 s=vec4(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);s+=min(texture2D(a,v+o*px),vec4(24.));}gl_FragColor=(s+min(texture2D(a,v),vec4(24.))*2.)/6.;}`, { a: t(), px: px() });
    this.up = M(`uniform sampler2D a,b;uniform vec2 px;uniform float k;void main(){vec4 s=texture2D(a,v)*4.;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);s+=texture2D(a,v+o*px)*2.;}s+=texture2D(a,v+vec2(px.x*1.5,0.))+texture2D(a,v-vec2(px.x*1.5,0.))+texture2D(a,v+vec2(0.,px.y*1.5))+texture2D(a,v-vec2(0.,px.y*1.5));gl_FragColor=mix(texture2D(b,v),s/16.,k);}`, { a: t(), b: t(), px: px(), k: { value: .62 } });
    this.fin = M(`uniform sampler2D a,b,d,m1,m2;uniform float t,exp0,bl,nr,fr,foc,dof,vig,warm;
      float lin(float z){return nr*fr/(fr-z*(fr-nr));}
      vec3 tone(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec3 c=texture2D(a,v).rgb;float z=lin(texture2D(d,v).r);float co=clamp(abs(z-foc)/z*dof-.08*dof,0.,1.);
      vec3 f1=texture2D(m1,v).rgb,f2=texture2D(m2,v).rgb;c=mix(c,f1,smoothstep(0.,.45,co));c=mix(c,f2,smoothstep(.45,1.,co)*.85);
      c=mix(c,texture2D(b,v).rgb,bl);c*=exp0;float l=dot(c,vec3(.3,.55,.15));c*=mix(vec3(.94,.98,1.10),vec3(1.05,1.,.94),smoothstep(.05,.75,l));
      c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.13);vec2 q=v-.5;c*=1.-dot(q,q)*vig;c=tone(c*.9);c=mix(c,c*c*(3.-2.*c),.35);c+=vec3(.004,.005,.012)*(1.-l);
      c=pow(max(c,0.),vec3(1./2.2));float g=fract(sin(dot(v*vec2(1231.,1733.)+t,vec2(12.9898,78.233)))*43758.5);c+=(g-.5)*.018;gl_FragColor=vec4(c,1.);}`,
      { a: t(), b: t(), d: t(), m1: t(), m2: t(), t: { value: 0 }, exp0: { value: 1 }, bl: { value: .11 }, nr: { value: .1 }, fr: { value: 400 }, foc: { value: 6 }, dof: { value: .5 }, vig: { value: .75 }, warm: { value: 0 } });
  }
  size(w, h) { this.rt.setSize(w, h); this.L.forEach((r, i) => r.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); this.B.forEach((r, i) => r.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); }
  pass(m, target) { this.quad.material = m; this.R.setRenderTarget(target); this.R.render(this.sc, this.cam); }
  render(scene, cam, t) {
    const R = this.R; R.setRenderTarget(this.rt); R.render(scene, cam); let src = this.rt;
    for (const l of this.L) { this.down.uniforms.a.value = src.texture; this.down.uniforms.px.value.set(.75 / src.width, .75 / src.height).multiplyScalar(1.35); this.pass(this.down, l); src = l; }
    for (let i = this.B.length - 1; i >= 0; i--) { const u = this.up.uniforms; u.a.value = src.texture; u.b.value = this.L[i].texture; u.px.value.set(1 / src.width, 1 / src.height); this.pass(this.up, this.B[i]); src = this.B[i]; }
    const u = this.fin.uniforms; u.a.value = this.rt.texture; u.b.value = this.B[0].texture; u.d.value = this.rt.depthTexture; u.m1.value = this.L[0].texture; u.m2.value = this.L[1].texture; u.nr.value = cam.near; u.fr.value = cam.far; u.t.value = t % 10; this.pass(this.fin, null);
  }
}
