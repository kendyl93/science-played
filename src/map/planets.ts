import * as THREE from 'three'
import { GL, type Look } from '../look'
import type { ChapterId, ChapterInfo } from '../data/chapters'
import type { Placed } from './layout'

/** Which surface a planet gets. 5 is Space's moon. Each one carries a hint of its chapter's science. */
const KIND: Record<ChapterId, number> = { matter: 0, energy: 1, life: 2, space: 3, earth: 4 }

/** Spin in radians per second; the planets turn at their own gentle pace. */
const SPIN: Record<ChapterId, number> = { matter: 0.055, energy: 0.07, life: 0.04, space: 0.03, earth: 0.045 }
/** Axial tilt in radians. */
const TILT: Record<ChapterId, number> = { matter: 0.32, energy: -0.25, life: 0.4, space: -0.38, earth: 0.55 }

/** 3D value noise, fbm and cellular noise for the surfaces (the look's `GL` only has 2D noise). */
const NOISE = /* glsl */ `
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

const PLANET_VERT = GL + /* glsl */ `
varying vec3 vObj, vN, vV, vTx, vTy, vTz; varying float vF;
void main(){
  vObj=normalize(position);
  vec4 wp=modelMatrix*vec4(position,1.);
  vN=normalize(mat3(modelMatrix)*normal);
  vV=cameraPosition-wp.xyz;
  vTx=normalize(modelMatrix[0].xyz); vTy=normalize(modelMatrix[1].xyz); vTz=normalize(modelMatrix[2].xyz);
  vec4 mv=viewMatrix*wp; vF=fogF(-mv.z);
  gl_Position=projectionMatrix*mv;
}`

const PLANET_FRAG = GL + NOISE + /* glsl */ `
uniform vec3 uCol; uniform float uLit, uHover, uTime;
varying vec3 vObj, vN, vV, vTx, vTy, vTz; varying float vF;

vec3 toW(vec3 o){ return vTx*o.x+vTy*o.y+vTz*o.z; }
vec3 bumpN(vec3 sp, vec3 sn, float h, float k){
  vec3 sx=dFdx(sp), sy=dFdy(sp); vec3 r1=cross(sy,sn), r2=cross(sn,sx); float det=dot(sx,r1);
  vec2 dh=vec2(dFdx(h),dFdy(h))*k; return normalize(abs(det)*sn-sign(det)*(dh.x*r1+dh.y*r2)); }

void main(){
  vec3 N=normalize(vN), V=normalize(vV), LD=normalize(vec3(-.55,.42,.72));
  vec3 P=vObj, WP=cameraPosition-vV;
  vec3 alb=vec3(.05), emi=vec3(0.), Ns=N;
  float spec=0., shin=30., rimK=1., t=uTime;

  #if KIND==0
    /* MATTER: a crystal world. Flat facets catch the light, seams glow teal and in places amber, like a
       solid starting to melt, and a faint lattice of atoms speckles the surface. */
    vec3 cid; vec4 v=vor(P*3.3,cid);
    float edge=v.y-v.x;
    Ns=normalize(N+toW(h33(cid+2.7)-.5)*.95);
    alb=mix(uCol*.035,uCol*.3,v.z)*mix(vec3(.8,1.,1.12),vec3(1.12,1.,.78),v.w);
    spec=.55; shin=46.;
    float seam=smoothstep(.11,.0,edge);
    float warm=smoothstep(.56,.74,n3(P*1.7+vec3(4.,0.,1.)));
    vec3 seamC=mix(uCol*3.2,vec3(2.2,1.05,.16),warm*.9);
    emi=seamC*seam*(.7+.3*sin(t*1.3+v.w*40.));
    emi+=uCol*.7*smoothstep(.0,.25,edge)*(1.-smoothstep(.25,.6,edge))*.3;
    vec3 gc=floor(P*8.5); vec3 g=fract(P*8.5)-.5;
    emi+=uCol*2.2*smoothstep(.17,.04,length(g))*(.45+.55*sin(t*2.+h31(gc)*40.));
    rimK=1.15;
  #elif KIND==1
    /* ENERGY AND FORCES: charred rock cut by arcs of electricity that crawl and flash. */
    vec3 q=P*2.2;
    float b=f3(q*1.4+3.);
    alb=mix(uCol*.035,uCol*.2,smoothstep(.3,.8,b));
    spec=.18; shin=14.;
    float r1=1.-abs(f3(q+vec3(0.,t*.07,t*.05))*2.-1.);
    float r2=1.-abs(f3(q*2.1+vec3(t*.06,0.,9.))*2.-1.);
    float arcs=pow(r1,20.)+.7*pow(r2,28.);
    float pulse=.55+.45*sin(t*2.2+f3(q*.8)*9.);
    float flash=pow(max(0.,sin(t*.9+P.y*3.+P.x*2.)),12.);
    emi=vec3(2.9,.62,.3)*arcs*pulse+vec3(3.2,1.4,.9)*arcs*flash*.9+uCol*.7*pow(b,4.);
    Ns=bumpN(WP,N,b*.6,.32);
    rimK=1.45;
  #elif KIND==2
    /* LIFE: oceans and islands under swirling cloud, glowing with plankton and cell-shaped patterns. */
    vec3 q=P*2.3;
    float lm=f3(q+vec3(3.,1.,2.));
    float land=smoothstep(.5,.54,lm);
    vec3 ocean=mix(uCol*.04,uCol*.3,f3(q*3.1));
    ocean+=vec3(.02,.2,.3)*smoothstep(.43,.5,lm)*(1.-land);
    vec3 isle=mix(vec3(.012,.07,.045),vec3(.045,.21,.1),f3(q*4.3));
    alb=mix(ocean,isle,land);
    float ca=t*.035; vec3 cp=vec3(P.x*cos(ca)-P.z*sin(ca),P.y,P.x*sin(ca)+P.z*cos(ca));
    float cw=f3(cp*2.+f3(cp*3.)*.9+vec3(0.,t*.02,0.));
    float cl=smoothstep(.52,.78,cw);
    alb=mix(alb,vec3(.5,.62,.88),cl*.8);
    spec=.9*(1.-land)*(1.-cl); shin=70.;
    float dark=1.-smoothstep(-.15,.35,dot(N,LD));
    vec3 cid2; vec4 v=vor(P*9.,cid2);
    emi=vec3(.06,1.5,1.25)*smoothstep(.09,.0,v.y-v.x)*land*(1.-cl)*(.3+.7*dark)*.55;
    float sk=h31(floor(P*60.));
    emi+=vec3(.2,1.6,1.4)*smoothstep(.985,1.,sk)*(1.-land)*(1.-cl)*(.5+.5*sin(t*2.+sk*50.))*dark;
    rimK=1.3;
  #elif KIND==3
    /* SPACE: a banded gas giant with a storm. Its ring and moon are separate meshes. */
    float lat=P.y;
    float turb=f3(vec3(P.x*2.6,P.y*4.5,P.z*2.6)+vec3(t*.015,0.,t*.01));
    float band=sin(lat*13.+turb*4.2)*.5+.5;
    float band2=sin(lat*31.+turb*7.)*.5+.5;
    vec3 cD=uCol*.2, cM=uCol*.8, cL=mix(uCol,vec3(1.,.93,.78),.55)*.9;
    alb=mix(cD,cM,smoothstep(.15,.7,band));
    alb=mix(alb,cL,smoothstep(.55,.95,band2)*.5);
    float lon=atan(P.z,P.x);
    float dl=atan(sin(lon-.6),cos(lon-.6))*sqrt(max(1.-lat*lat,0.));
    float sl=length(vec2(dl/.5,(lat+.3)/.2));
    float storm=smoothstep(1.,.35,sl);
    float swirl=sin(atan(lat+.3,dl)*2.+sl*9.-t*.5)*.5+.5;
    alb=mix(alb,mix(vec3(.5,.1,.04),cL*.9,swirl*.6),storm*.85);
    emi=uCol*.06*band+vec3(1.6,.5,.15)*storm*.18;
    spec=.15; shin=12.; rimK=1.2;
  #elif KIND==4
    /* EARTH: strata of purple rock, relief from the bump, and tectonic cracks glowing with magma. */
    float w=f3(P*1.9+1.);
    float s1=sin(P.y*8.+(w-.5)*7.5)*.5+.5;
    float s2=sin(P.y*33.+w*12.)*.5+.5;
    vec3 c0=uCol*.07, c1=uCol*.34, c2=mix(uCol,vec3(1.,.8,.95),.35)*.55;
    alb=mix(c0,c1,smoothstep(.2,.8,s1));
    alb=mix(alb,c2,smoothstep(.62,.95,s2)*.55);
    float hh=f3(P*7.)*.6+s2*.25;
    Ns=bumpN(WP,N,hh,.7);
    vec3 cid3; vec4 v=vor(P*2.4+w*.3,cid3);
    float cr=smoothstep(.09,.0,v.y-v.x);
    emi=vec3(2.5,.45,.8)*cr*(.5+.5*sin(t*1.4+v.w*30.));
    emi+=vec3(2.1,.6,.45)*smoothstep(.62,.76,f3(P*3.2+9.))*.8;
    spec=.3; shin=18.; rimK=1.1;
  #else
    /* the moon of Space: cratered, warm grey rock */
    vec3 cid4; vec4 v=vor(P*4.2,cid4);
    float cr=smoothstep(.1,.45,v.x);
    float hh=f3(P*6.)*.5+cr*.5;
    alb=mix(uCol*.12,vec3(.2,.17,.15),.6)*(.45+hh);
    Ns=bumpN(WP,N,hh,.9);
    spec=.2; shin=10.; rimK=.35;
  #endif

  alb*=mix(.34,1.,uLit); emi*=mix(.1,1.,uLit); rimK*=mix(.28,1.,uLit);
  float dif=smoothstep(-.3,.9,dot(Ns,LD));
  vec3 col=alb*(.07+1.3*dif);
  col+=vec3(1.,.95,.85)*spec*pow(max(dot(Ns,normalize(LD+V)),0.),shin)*dif*mix(.25,1.,uLit);
  float fr=pow(1.-max(dot(N,V),0.),3.4);
  float side=smoothstep(-.5,.7,dot(N,LD));
  col+=uCol*fr*(.25+1.1*side)*rimK*1.25;
  col+=emi;
  col*=1.+uHover*.28;
  col+=uCol*uHover*fr*.5;
  gl_FragColor=vec4(mix(col,fogColor,vF*.85),1.);
}`

const HALO_VERT = /* glsl */ `
varying vec2 vP;
void main(){
  vP=position.xy;
  vec3 c=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;
  float s=length(modelMatrix[0].xyz);
  vec4 mv=viewMatrix*vec4(c,1.);
  mv.xy+=position.xy*s;
  gl_Position=projectionMatrix*mv;
}`

/** A camera-facing glow around the planet: its atmosphere. Each chapter shapes it a little differently. */
const HALO_FRAG = GL + NOISE + /* glsl */ `
uniform vec3 uCol; uniform float uK, uHalo, uTime, uHover;
varying vec2 vP;
void main(){
  float d=length(vP)*uHalo;
  float a=pow(clamp(1.-(d-1.)/(uHalo-1.),0.,1.),3.2)*smoothstep(.97,1.1,d);
  float ang=atan(vP.y,vP.x);
  float m=1.;
  #if KIND==0
    m=1.+.18*sin(ang*6.+uTime*.4);
  #elif KIND==1
    m=1.+.3*pow(max(0.,sin(ang*7.+uTime*1.3+f3(vec3(ang*2.,uTime*.3,1.))*6.)),3.);
  #elif KIND==2
    m=1.+.12*sin(ang*3.-uTime*.2);
  #elif KIND==3
    m=1.+.1*sin(ang*2.+1.);
  #else
    m=1.+.15*sin(ang*4.+uTime*.25);
  #endif
  float lightSide=.6+.4*clamp(dot(normalize(vP+1e-4),normalize(vec2(-.55,.42))),-1.,1.);
  vec3 c=uCol*1.25*uK*(1.+uHover*.5)*a*m*lightSide;
  gl_FragColor=vec4(c,1.);
}`

const RING_VERT = GL + /* glsl */ `
varying vec2 vL; varying vec3 vW; varying float vF;
void main(){
  vL=position.xy; vec4 wp=modelMatrix*vec4(position,1.); vW=wp.xyz;
  vec4 mv=viewMatrix*wp; vF=fogF(-mv.z);
  gl_Position=projectionMatrix*mv;
}`

/** Space's ring: dust bands with a gap, lit by the same light, and in the planet's shadow where the planet blocks it. */
const RING_FRAG = GL + /* glsl */ `
uniform vec3 uCol, uC; uniform float uR, uLit, uTime, uIn, uOut, uHover;
varying vec2 vL; varying vec3 vW; varying float vF;
void main(){
  float k=(length(vL)-uIn)/(uOut-uIn);
  float b=fbm(vec2(k*26.,3.));
  float b2=fbm(vec2(k*70.,9.));
  float gap=1.-smoothstep(.0,.035,abs(k-.62));
  float alpha=smoothstep(0.,.06,k)*smoothstep(1.,.9,k)*(.3+.7*b)*(1.-gap*.9)*(.7+.3*b2);
  vec3 col=mix(uCol*.55,mix(uCol,vec3(1.,.92,.75),.6)*.85,b2);
  vec3 LD=normalize(vec3(-.55,.42,.72));
  vec3 rel=vW-uC; float s=dot(-rel,LD);
  float shadow=1.;
  if(s>0.){ float dd=sqrt(max(dot(rel,rel)-s*s,0.)); shadow=smoothstep(uR*.97,uR*1.1,dd); }
  col*=(.07+1.35*shadow)*mix(.5,1.,uLit)*(1.+uHover*.28);
  gl_FragColor=vec4(mix(col,fogColor,vF*.85),alpha*mix(.6,1.,uLit));
}`

export interface Planet {
  id: ChapterId
  lit: boolean
  /** world position; also where the label and the tap target sit */
  group: THREE.Group
  readonly radius: number
  /** put the planet at a layout slot (called on every resize) */
  place(at: Placed): void
  update(t: number, dt: number): void
  /** hover target 0..1; the planet eases toward it */
  setHover(h: number): void
}

function planetMat(look: Look, kind: number, col: THREE.Color, lit: boolean) {
  return new THREE.ShaderMaterial({
    defines: { KIND: kind },
    uniforms: look.uniforms({ uCol: { value: col }, uLit: { value: lit ? 1 : 0 }, uHover: { value: 0 } }),
    fog: true,
    vertexShader: PLANET_VERT,
    fragmentShader: PLANET_FRAG,
  })
}

/**
 * One chapter planet: a spinning sphere with a surface that hints at the chapter, a glow around it, and
 * (for Space) a ring and a moon. A chapter without a built mission is drawn dim.
 */
export function createPlanet(look: Look, chapter: ChapterInfo, sphere: THREE.BufferGeometry): Planet {
  const id = chapter.id
  const lit = chapter.missions.some((m) => m.built)
  const col = new THREE.Color(chapter.color)
  let R = 1
  const group = new THREE.Group()
  group.rotation.z = TILT[id]

  const mat = planetMat(look, KIND[id], col, lit)
  const body = new THREE.Mesh(sphere, mat)
  body.rotation.y = look.RR(0, 6.28)
  group.add(body)

  const HALO = id === 'space' ? 2.1 : 2.3
  const haloMat = new THREE.ShaderMaterial({
    defines: { KIND: KIND[id] },
    uniforms: look.uniforms({ uCol: { value: col }, uK: { value: lit ? 1.2 : 0.3 }, uHalo: { value: HALO }, uHover: { value: 0 } }),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: HALO_VERT,
    fragmentShader: HALO_FRAG,
  })
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), haloMat)
  halo.renderOrder = 1
  halo.frustumCulled = false
  group.add(halo)

  let moonStep: ((t: number) => void) | null = null
  let plane: THREE.Group | null = null
  let ringU: Record<string, THREE.IUniform> | null = null
  const uHovers = [mat.uniforms.uHover, haloMat.uniforms.uHover]
  if (id === 'space') {
    // the ring and moon share a plane tilted toward the camera; everything in it is in planet radii
    plane = new THREE.Group()
    plane.rotation.x = -1.2
    group.add(plane)
    const IN = 1.35, OUT = 1.95
    const ringMat = new THREE.ShaderMaterial({
      uniforms: look.uniforms({
        uCol: { value: col }, uC: { value: group.position }, uR: { value: 1 }, uLit: { value: lit ? 1 : 0 }, uIn: { value: IN }, uOut: { value: OUT }, uHover: { value: 0 },
      }),
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: RING_VERT,
      fragmentShader: RING_FRAG,
    })
    const ring = new THREE.Mesh(new THREE.RingGeometry(IN, OUT, 128, 1), ringMat)
    ring.renderOrder = 2
    plane.add(ring)
    uHovers.push(ringMat.uniforms.uHover)
    ringU = ringMat.uniforms

    const moon = new THREE.Mesh(sphere, planetMat(look, 5, col, lit))
    moon.scale.setScalar(0.25)
    plane.add(moon)
    uHovers.push((moon.material as THREE.ShaderMaterial).uniforms.uHover)
    const orbit = 2.55
    moonStep = (t) => {
      const a = 1.1 + t * 0.07
      moon.position.set(Math.cos(a) * orbit, Math.sin(a) * orbit, 0)
      moon.rotation.y = t * 0.2
    }
  }

  let hover = 0, hoverTarget = 0
  const breathe = look.RR(0, 6.28)
  return {
    id,
    lit,
    group,
    get radius() {
      return R
    },
    place(at) {
      R = at.r
      group.position.set(at.x, at.y, at.z)
      body.scale.setScalar(R)
      halo.scale.setScalar(R * HALO)
      plane?.scale.setScalar(R)
      if (ringU) ringU.uR.value = R
    },
    update(t, dt) {
      body.rotation.y += dt * SPIN[id]
      hover += (hoverTarget - hover) * Math.min(1, dt * 7)
      for (const u of uHovers) u.value = hover
      haloMat.uniforms.uK.value = (lit ? 1.2 : 0.3) * (1 + (lit ? 0.1 : 0.05) * Math.sin(t * 0.8 + breathe))
      moonStep?.(t)
    },
    setHover(h) {
      hoverTarget = h
    },
  }
}
