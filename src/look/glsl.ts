import * as THREE from 'three'

/** Fog uniforms for a ShaderMaterial with `fog: true`. */
export const fogU = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog)

/**
 * Shared GLSL: the fog falloff the custom shaders apply by hand, plus hash noise, fbm and caustics.
 * Prepend it to any vertex or fragment shader of the look.
 */
export const GL = `
uniform float fogDensity; uniform vec3 fogColor;
float fogF(float d){ return 1.-exp(-fogDensity*fogDensity*d*d); }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x), mix(h21(i+vec2(0.,1.)),h21(i+1.),f.x), f.y); }
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*vn(p); p=p*2.03+17.1; a*=.5; } return v; }
float caus(vec2 p, float t){
  vec2 q=p+vec2(sin(p.y*1.7+t), cos(p.x*1.3-t*.8))*.55;
  q+=vec2(sin(q.y*2.6-t*1.1), cos(q.x*2.2+t*.7))*.35;
  float v=sin(q.x*2.8)*sin(q.y*2.8);
  return pow(1.-abs(v), 7.);
}`
