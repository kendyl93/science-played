import { useEffect, useMemo, useRef } from 'react'
import { useStore } from '../../../lib/store'
import { makeRng } from '../../../look'
import type { Matter2Game } from '../game'
import { NUCLEON_R, packNucleus } from '../sim/atom'
import type { CardView } from '../sim/cards'
import { ORBITAL_LABEL } from '../sim/elements'
import type { MomentView, Nucleus } from '../sim/moments'
import { FINALE_CARD } from '../texts'
import { Electrons } from './Electrons'

/** a nucleus drawn flat: each nucleon a shaded ball, the far ones first. The same packing the scene draws. */
function NucleusPic({ nuc, extent }: { nuc: Nucleus; extent: number }) {
  const balls = useMemo(() => {
    const pack = packNucleus(makeRng(12 + nuc.protons * 37 + nuc.neutrons), nuc.protons, nuc.neutrons)
    return pack.pos.map((v, i) => ({ x: v[0], y: -v[1], z: v[2], k: pack.kind[i] })).sort((a, b) => a.z - b.z)
  }, [nuc.protons, nuc.neutrons])
  return (
    <svg viewBox={`${-extent} ${-extent} ${extent * 2} ${extent * 2}`} role="img" aria-label={`${nuc.protons} protons and ${nuc.neutrons} neutrons`}>
      {balls.map((b, i) => (
        <circle key={i} cx={b.x} cy={b.y} r={NUCLEON_R * (1 + b.z * 0.012)} fill={`url(#${b.k ? 'mn' : 'mp'})`} />
      ))}
    </svg>
  )
}

/** the shared ball shading, defined once for every picture on the page */
const Defs = () => (
  <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
    <defs>
      <radialGradient id="mp" cx=".35" cy=".3" r=".8">
        <stop offset="0" stopColor="#bcd0ff" />
        <stop offset=".45" stopColor="#5b8dff" />
        <stop offset="1" stopColor="#1f3f9c" />
      </radialGradient>
      <radialGradient id="mn" cx=".35" cy=".3" r=".8">
        <stop offset="0" stopColor="#ffc2b8" />
        <stop offset=".45" stopColor="#ff5a48" />
        <stop offset="1" stopColor="#9c1f14" />
      </radialGradient>
    </defs>
  </svg>
)

/** the real size, drawn to scale: the element it came from as a dashed ring, the new one solid */
function SizeRow({ m }: { m: MomentView }) {
  const k = 26 / 224 // the biggest atom here (beryllium, 224 pm across) is 52 px wide
  const d = (pm: number) => pm * k * 2
  const w = Math.max(d(m.pm), d(m.prev.pm))
  return (
    <div className="msize" aria-hidden="true">
      <svg width={w + 4} height={w + 4} viewBox={`${-w / 2 - 2} ${-w / 2 - 2} ${w + 4} ${w + 4}`}>
        <circle r={d(m.prev.pm) / 2} fill="none" stroke="rgba(255,200,130,.55)" strokeDasharray="3 3" />
        <circle r={d(m.pm) / 2} fill="rgba(255,170,80,.22)" stroke="#ffc87a" />
      </svg>
      <span>
        <b>{m.pm} pm</b> across <small>({m.prev.symbol}: {m.prev.pm} pm)</small>
      </span>
    </div>
  )
}

function MomentBody({ m }: { m: MomentView }) {
  // both nuclei share one scale, so the growth shows
  const extent = useMemo(() => {
    const pack = packNucleus(makeRng(12 + m.to.protons * 37 + m.to.neutrons), m.to.protons, m.to.neutrons)
    return Math.max(...pack.pos.map((v) => Math.hypot(v[0], v[1]))) + NUCLEON_R * 1.4
  }, [m])
  return (
    <>
      <div className="mk">Element change</div>
      <div className="mhead">
        <span className="msym">{m.symbol}</span>
        <div>
          <h3>{m.name}</h3>
          <div className="mnums">
            <b>{m.z}</b> protons · mass <b>{m.mass}</b>
          </div>
        </div>
      </div>
      <div className="mpics">
        <figure>
          <NucleusPic nuc={m.from} extent={extent} />
          <figcaption>{m.prev.symbol}: {m.from.protons}p {m.from.neutrons}n</figcaption>
        </figure>
        <span className="marrow" aria-hidden="true">→</span>
        <figure>
          <NucleusPic nuc={m.to} extent={extent} />
          <figcaption>{m.symbol}: {m.to.protons}p {m.to.neutrons}n</figcaption>
        </figure>
        <SizeRow m={m} />
      </div>
      <p>{m.why}</p>
    </>
  )
}

function FinaleBody({ game }: { game: Matter2Game }) {
  const h = useStore(game.hud)
  return (
    <>
      <div className="mk">Neon is made</div>
      <h3>{FINALE_CARD.title}</h3>
      <div className="orbs" aria-label="every orbital full">
        {(['s1', 's2', 'px', 'py', 'pz'] as const).map((id) => (
          <i key={id} className={h.orbitals[id] >= 2 ? 'full' : ''}>
            {ORBITAL_LABEL[id]} <Electrons n={h.orbitals[id]} />
          </i>
        ))}
      </div>
      <p>{FINALE_CARD.why}</p>
    </>
  )
}

/**
 * The one card slot: the first time a bounce happens, an element change (He, C, Ne), and the neon card. The game slows
 * for the first two. Any key or the button closes it; otherwise it goes by itself, and the bar shows how long is left.
 */
export function Cards({ game }: { game: Matter2Game }) {
  const card = useStore(game.cards.current)
  const bar = useRef<HTMLElement>(null)
  useEffect(
    () =>
      game.onFrame(() => {
        if (bar.current) bar.current.style.transform = `scaleX(${Math.max(0, 1 - game.cards.age / (game.cards.life || 1)).toFixed(3)})`
      }),
    [game],
  )
  if (!card) return null
  return <Card key={cardKey(card)} card={card} game={game} bar={bar} />
}

const cardKey = (c: CardView) => (c.type === 'bounce' ? 'b' + c.kind : c.type === 'moment' ? 'm' + c.moment.z : 'finale')

function Card({ card, game, bar }: { card: CardView; game: Matter2Game; bar: React.RefObject<HTMLElement | null> }) {
  return (
    <div className={'bcard ' + card.type} role="alert">
      <Defs />
      {card.type === 'bounce' && (
        <>
          <div className="mk">Slip +1 · a bounce, Tardi is fine</div>
          <h3>{card.title}</h3>
          <p>{card.why}</p>
        </>
      )}
      {card.type === 'moment' && <MomentBody m={card.moment} />}
      {card.type === 'finale' && <FinaleBody game={game} />}
      <div className="cfoot">
        <button onClick={() => game.dismissCard()}>Got it</button>
        <div className="cbar"><i ref={bar} /></div>
      </div>
    </div>
  )
}
