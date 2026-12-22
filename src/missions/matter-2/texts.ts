import type { BounceKind, HitKind, Kind } from './sim/forge'
import type { HintId } from './sim/hints'

/** The one sentence on why, for each kind of bounce: a card the first time it happens, a chip after that. */
export const BOUNCES: Record<BounceKind, { title: string; why: string; chip: string }> = {
  repel: {
    title: 'Bounce: like charges repel',
    why: 'Two protons both carry + charge and push each other away; a neutron between them holds the nucleus together, so add one first.',
    chip: 'Bounce · like charges repel',
  },
  full: {
    title: 'Bounce: the orbital is full',
    why: 'An orbital holds at most 2 electrons, so a third one has nowhere to sit and spins off.',
    chip: 'Bounce · an orbital holds 2',
  },
  fall: {
    title: 'Bounce: electrons fill from the nucleus out',
    why: 'An electron drops to the lowest orbital that has room, and gives off its extra energy as a flash of light.',
    chip: 'Bounce · fills from the nucleus out',
  },
  neutral: {
    title: 'Bounce: one electron for each proton',
    why: 'An atom keeps as many electrons as protons; an extra electron is pushed away, because like charges repel.',
    chip: 'Bounce · one electron per proton',
  },
}

/** `({Q})` style key hints in a text: kept on a keyboard, dropped on a touch screen, where the buttons carry the labels */
export const withKeys = (s: string, touch: boolean) => s.replace(/ \(\{(\w)\}\)/g, (_, k) => (touch ? '' : ` (${k})`))

export const HITS: Record<HitKind, { first: string; again: string }> = {
  charge: {
    first: 'Thrown back! You carried a particle with the same charge as yours, and like charges repel. Your charge is off now: carry protons at charge –, electrons at charge +, or either one at off.',
    again: 'Thrown back: same charge as the particle you carried.',
  },
  alpha: {
    first: 'Hit by a stray alpha particle! It is heavy (2 protons and 2 neutrons) and does not stop for Tardi. Curl into a tun ({T}) when one crosses your way, or pull it in with charge –.',
    again: 'Hit by a stray alpha. Curl up ({T}) or pull it in with charge –.',
  },
}

const SIGN = (k: Kind) => (k === 'e' ? '–' : '+')
export const HINTS = {
  pull: (k: Kind) =>
    k === 'e'
      ? 'Electrons are –. Flip your charge to + ({E}) and they come to you.'
      : `${k === 'a' ? 'Alpha particles' : 'Protons'} are ${SIGN(k)}. Flip your charge to – ({Q}) and they come to you.`,
  busy: () => 'Tardi carries one particle at a time. Put this one into the nucleus or an orbital first.',
  'wrong-place': (k: Kind) => (k === 'e' ? 'Electrons go into an orbital, not the nucleus. Tap a glowing orbital.' : 'Protons, neutrons and alphas go into the nucleus, not an orbital. Tap the nucleus.'),
}

export const WELCOME = 'Forge neon: 10 protons, 10 neutrons, 10 electrons.'

/** The four first-run hints, for a keyboard and for a touch screen. */
export const HINT_TEXT: Record<HintId, [keys: string, touch: string]> = {
  fly: ['Fly with WASD or the arrow keys. Space goes up, Shift goes down. Drag to look around.', 'Drag under your left thumb to fly, drag on the right to look around, and use ▲ ▼ to go up and down.'],
  charge: ['Flip your charge to catch: – ({Q}) pulls protons and alphas, + ({E}) pulls electrons. Neutrons need only a touch.', 'Flip your charge to catch: – pulls protons and alphas, + pulls electrons. Neutrons need only a touch.'],
  nucleus: ['Bring it to the nucleus and let go ({R}), or tap the nucleus.', 'Bring it to the nucleus and tap Release, or tap the nucleus.'],
  orbital: ['Fly into a glowing orbital and let go ({R}), or tap the orbital.', 'Fly into a glowing orbital and tap Release, or tap the orbital.'],
}

export const LOCKED = {
  tun: 'Charge and tun lock each other out: turn the charge off to curl up.',
  charge: 'Curled in a tun, Tardi cannot flip its charge. Uncurl first ({T}).',
}

export const EXIT_OPEN = 'The glow opened an exit. Tap it, or fly Tardi into the light.'

/** the neon card: every orbital full is what makes the atom stable, and why neon glows red-orange */
export const FINALE_CARD = {
  title: 'Full orbitals = stable',
  why: 'Neon has 10 protons and 10 electrons, and every orbital holds the 2 it can. With nowhere to put another electron and nothing to share, it hardly reacts with anything. Shaken by electricity, its atoms give off the red-orange light of a neon sign (its strongest lines are near 640 nm).',
}

/** the captions of the zoom intro */
export const INTRO_TEXT = {
  fall: 'Tardi lands in the electron cloud, and drifts down through it. An atom is almost all empty space: its nucleus is about 60,000 times narrower than the atom itself.',
  short: 'Tap to skip',
}
