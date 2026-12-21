import * as THREE from 'three'
import { GL, NOISE3, fbm3, sstep, type Look } from '../look'
import type { PlanetPath } from './path'

/**
 * The ground of the Matter planet view. It is the Matter planet's surface seen from the inside: flat crystal facets
 * (each cell of a 3D cellular noise tilts its own way and catches the light), glowing seams that turn amber in
 * patches (a solid starting to melt), a sparse lattice of atoms, and the seabed's drifting caustics.
 * The path is a flat, polished lane laid into it: a dotted line that glows amber where missions are done, teal
 * where the next one is open, and dim where it is still locked.
 */

/** half width of the lane's flat bed, in world units */
export const LANE_HALF = 0.95

export interface Surface {
  mesh: THREE.Mesh
  /** ground height at (x, z); 0 on the lane, hills beyond */
  heightAt(x: number, z: number): number
  /** shader values the scene animates */
  u: {
    /** path arc length up to which missions are done (amber) */
    uDone: { value: number }
    /** path arc length up to which the path is open (teal); beyond it is locked (dim) */
    uReach: { value: number }
    /** arc length of a travelling pulse; far negative when none */
    uPulse: { value: number }
  }
}

const VERT = GL + /* glsl */ `
attribute float aLane; attribute float aS;
varying vec3 vW, vN; varying float vLane, vS, vF;
void main(){
  vec4 wp=modelMatrix*vec4(position,1.); vW=wp.xyz;
  vN=normalize(mat3(modelMatrix)*normal);
  vLane=aLane; vS=aS;
  vec4 mv=viewMatrix*wp; vF=fogF(-mv.z);
  gl_Position=projectionMatrix*mv;
}`

const FRAG = GL + NOISE3 + /* glsl */ `
uniform vec3 uCol; uniform float uTime, uDone, uReach, uPulse;
varying vec3 vW, vN; varying float vLane, vS, vF;
void main(){
  vec3 N=normalize(vN), V=normalize(cameraPosition-vW), LD=normalize(vec3(-.5,.62,.45));
  float t=uTime;
  float bed=smoothstep(${(LANE_HALF + 0.6).toFixed(2)},${(LANE_HALF - 0.05).toFixed(2)},vLane);
  vec3 P=vec3(vW.x,vW.y*.6,vW.z);

  /* the ground is brightest around the lane and falls into the dark of the seabed beyond it */
  float focus=1.-smoothstep(3.,16.,vLane)*.7;

  /* crystal facets: each cell tilts its own way */
  vec3 cid; vec4 v=vor(P*.36,cid);
  float edge=v.y-v.x;
  vec3 tilt=(h33(cid+2.7)-.5)*vec3(1.,.5,1.);
  vec3 Ns=normalize(N+tilt*.95*(1.-bed*.92));
  vec3 alb=mix(uCol*.03,uCol*.22,v.z)*mix(vec3(.8,1.,1.12),vec3(1.12,1.,.78),v.w)*focus;
  alb=mix(alb,uCol*.05,bed);

  /* seams: teal, amber in patches */
  float seam=smoothstep(.07,.0,edge)*(1.-bed);
  float warm=smoothstep(.56,.74,n3(P*.25+vec3(4.,0.,1.)));
  vec3 seamC=mix(uCol*1.9,vec3(1.9,.9,.14),warm*.9);
  vec3 emi=seamC*seam*(.7+.3*sin(t*1.3+v.w*40.))*focus;
  emi+=uCol*.7*smoothstep(.0,.25,edge)*(1.-smoothstep(.25,.6,edge))*.16*(1.-bed)*focus;

  /* a sparse lattice of atoms */
  vec2 gc=floor(vW.xz*1.6); vec2 g=fract(vW.xz*1.6)-.5;
  float on=step(.8,h21(gc));
  emi+=uCol*1.8*on*smoothstep(.2,.04,length(g))*(.45+.55*sin(t*2.+h21(gc+3.)*40.))*(1.-bed)*focus;

  /* seabed caustics */
  emi+=vec3(.1,.55,.6)*caus(vW.xz*.5,t*.5)*.13*(1.-bed)*focus;

  /* the lane: rails and a dotted centre line, amber (done) -> teal (open) -> dim (locked) */
  float lit=smoothstep(uReach+.8,uReach-.8,vS);
  float done=smoothstep(uDone+.8,uDone-.8,vS);
  vec3 laneC=mix(vec3(.34,.55,1.)*.55,uCol*2.2,lit);
  laneC=mix(laneC,vec3(2.3,1.1,.2),done);
  float rail=smoothstep(.07,.0,abs(vLane-${LANE_HALF.toFixed(2)}));
  float cell=fract(vS/.85)-.5;
  float dotK=smoothstep(.27,.1,length(vec2(cell*.85,vLane*1.1)));
  float wave=.65+.35*sin(vS*.9-t*2.6);
  float fp=(vS-uPulse)*.8;
  float front=exp(-fp*fp);
  emi+=laneC*(dotK*(.9+.6*wave*lit)+rail*.8+bed*.09);
  emi+=vec3(1.,1.7,1.8)*front*(dotK*2.2+rail*1.2+bed*.25);

  float dif=smoothstep(-.3,.9,dot(Ns,LD));
  vec3 col=alb*(.07+1.3*dif);
  col+=vec3(1.,.95,.85)*.45*focus*pow(max(dot(Ns,normalize(LD+V)),0.),46.)*dif*(1.-bed*.7);
  float fr=pow(1.-max(dot(N,V),0.),3.4);
  col+=uCol*fr*.4*focus;
  col+=emi;
  gl_FragColor=vec4(mix(col,fogColor,vF),1.);
}`

/** The ground's size, past the path in every direction. Fog hides the edge. */
const MARGIN = 62

export function createSurface(look: Look, path: PlanetPath, color: THREE.Color): Surface {
  // the straight line from the start to the end of the path, for the far hills' base
  const a = path.at(0), b = path.at(path.length)
  const cdx = b.x - a.x, cdz = b.z - a.z, cl2 = cdx * cdx + cdz * cdz || 1
  const chord = (x: number, z: number) => {
    const k = Math.min(1, Math.max(0, ((x - a.x) * cdx + (z - a.z) * cdz) / cl2))
    return Math.hypot(x - a.x - cdx * k, z - a.z - cdz * k)
  }

  const heightAt = (x: number, z: number) => {
    const d = path.nearest(x, z, 16).d
    const near = sstep(3.2, 15, d)
    const hills = (fbm3(x * 0.06 + 3, z * 0.06, 3) - 0.45) * 11 * near
    const micro = (fbm3(x * 0.5, z * 0.5, 1) - 0.5) * 0.4 * sstep(1.2, 3.6, d)
    // far from the path the ground rises into a ring of crystal mountains
    const far = Math.max(0, chord(x, z) - 24)
    return Math.min(hills + micro, 9) + far * far * 0.013 + far * 0.12
  }

  const xs = [a.x, b.x], zs = path.samples.map((s) => s.z)
  const x0 = Math.min(...xs) - MARGIN, x1 = Math.max(...xs) + MARGIN
  const z0 = Math.min(...zs) - MARGIN, z1 = Math.max(...zs) + MARGIN
  // keep the vertex count in check as chapters get more missions
  const step = Math.max(look.small ? 0.85 : 0.65, Math.sqrt(((x1 - x0) * (z1 - z0)) / (look.small ? 26000 : 46000)))
  const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step)
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz)
  g.rotateX(-Math.PI / 2)
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2)
  const pos = g.attributes.position as THREE.BufferAttribute
  const lane = new Float32Array(pos.count), along = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i)
    const n = path.nearest(x, z, 18)
    lane[i] = n.d
    along[i] = n.s
    pos.setY(i, heightAt(x, z))
  }
  g.setAttribute('aLane', new THREE.BufferAttribute(lane, 1))
  g.setAttribute('aS', new THREE.BufferAttribute(along, 1))
  g.computeVertexNormals()

  const u = { uDone: { value: -10 }, uReach: { value: 0 }, uPulse: { value: -100 } }
  const mat = new THREE.ShaderMaterial({
    uniforms: look.uniforms({ uCol: { value: color }, ...u }),
    fog: true,
    vertexShader: VERT,
    fragmentShader: FRAG,
  })
  const mesh = new THREE.Mesh(g, mat)
  return { mesh, heightAt, u }
}
