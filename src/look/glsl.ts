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

/**
 * 3D value noise (`n3`), fbm (`f3`) and cellular noise (`vor`, with the nearest cell's id and hashes) for procedural
 * surfaces. The look's `GL` only has 2D noise. Prepend after `GL`. Used by the map's planets and the planet view's ground.
 */
export const NOISE3 = /* glsl */ `
float h31(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1.,0.,0.)),f.x), mix(h31(i+vec3(0.,1.,0.)),h31(i+vec3(1.,1.,0.)),f.x),f.y),
             mix(mix(h31(i+vec3(0.,0.,1.)),h31(i+vec3(1.,0.,1.)),f.x), mix(h31(i+vec3(0.,1.,1.)),h31(i+vec3(1.,1.,1.)),f.x),f.y), f.z); }
float f3(vec3 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*n3(p); p=p*2.02+vec3(5.2,1.3,8.7); a*=.5; } return v; }
/* cellular noise: x = distance to the nearest point, y = to the second nearest, z/w = hashes of the nearest cell */
vec4 vor(vec3 p, out vec3 cid){ vec3 i=floor(p), f=fract(p); float d1=8., d2=8.; cid=i;
  for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec3 g=vec3(float(x),float(y),float(z)); vec3 r=g+h33(i+g)-f; float d=dot(r,r);
    if(d<d1){ d2=d1; d1=d; cid=i+g; } else if(d<d2) d2=d; }
  return vec4(sqrt(d1), sqrt(d2), h31(cid), h31(cid+7.7)); }
`
