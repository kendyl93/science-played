/**
 * The shared look of Science, Played: the rendering approach every mission and the map reuse.
 * A mission picks its own palette and layout; this module supplies the machinery.
 *
 *   const look = new Look({ small, reduced })          // shared time / tint uniforms + seeded random
 *   const atm = addAtmosphere(look, root, theme)       // sky gradient, base lights; atm.fog goes on the scene
 *   look.rockMat(), blobRock(...)                      // 3D rock with caustics, rim glow and moss
 *   createSeabed(), createCrystals()                   // terrain
 *   addDust(), addBokeh(), addForegroundMotes(), addLightShafts()   // depth layers and motes
 *   addCloud(), addBeams(), addSkyDome()               // an orbiting view: point clouds from a sampler, camera-facing beams, a world-fixed sky
 *   makeTrails(), makeBolt(), trailPush/Build, regenBolt            // ribbon trails and lightning
 *   createTardi(look)                                  // the Matter hero, built in code
 *   createPost(renderer, scene, camera, { small })     // bloom, tone map, fringe, vignette, grain
 *
 * Builders that scatter things draw from `look.RR`, so call them in a fixed order for a repeatable scene.
 */
export { Look, type LookOptions, type LookUniforms } from './look'
export { lin, sstep, clamp, makeRng, disposeTree, type Rng } from './util'
export { GL, NOISE3, fogU } from './glsl'
export { blobRock, fbm3, type BlobOptions, type RockMatOptions } from './rock'
export { createSeabed, createCrystals, type CrystalCluster, type CrystalOptions } from './terrain'
export { pointsGeo, addPoints, addCloud, type CloudOptions } from './points'
export { addBeams, type BeamsOptions } from './beams'
export { addDust, addBokeh, addForegroundMotes, addLightShafts, type Box, type ShaftDef } from './motes'
export { makeTrails, makeBolt, trailPush, trailBuild, regenBolt, type Trails } from './ribbons'
export { addAtmosphere, addSkyDome, type Atmosphere, type AtmosphereTheme, type SkyDomeTheme } from './atmosphere'
export { createTardi, type TardiRig, type TardiPose } from './tardi'
export { createPost, type Post, type PostOptions } from './post'
