import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMuted } from '../../../lib/audio'
import { useStore } from '../../../lib/store'
import type { Matter2Game } from '../game'
import { Cards } from './Cards'
import { GoalLine, HintCard, Pointer } from './Guide'
import { Pad } from './Pad'
import { GOAL } from '../sim/elements'

type Props = { game: Matter2Game }

const Lock = () => (
  <svg className="lock" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
    <path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v6.5h-9z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
)

const KIND = { p: 'a proton', n: 'a neutron', e: 'an electron', a: 'an alpha' }

/** The element, its atomic number, the three counts against the goal, the slips, and what Tardi's settings are doing. */
function Readout({ game }: Props) {
  const h = useStore(game.hud)
  const chip = useStore(game.chip)
  // keep the last chip's text while it fades out
  const [shown, setShown] = useState(chip)
  if (chip.on && chip !== shown) setShown(chip)
  const charge = h.setting === 'minus' ? '–' : h.setting === 'plus' ? '+' : 'off'
  return (
    <section className="card read" aria-label="The atom">
      <div className="el" aria-label={`${h.name}, atomic number ${h.z}`}>
        <span className="z">{h.z}</span>
        <b>{h.symbol}</b>
      </div>
      <div className="who">
        <div className="nm">{h.name}</div>
        <div className="sub">atomic number {h.z}</div>
      </div>
      <div className="slips">
        Slips <b>{h.slips}</b>
        <span className="st" title="Three stars for 0 to 2 slips, two for up to 10">{h.stars}</span>
      </div>
      <ul className="cnt">
        <li className="p"><i>+</i><b>{h.protons}</b><em>/{GOAL.protons}</em> <span>protons</span></li>
        <li className="n"><i /><b>{h.neutrons}</b><em>/{GOAL.neutrons}</em> <span>neutrons</span></li>
        <li className="e"><i>–</i><b>{h.electrons}</b><em>/{GOAL.electrons}</em> <span>electrons</span></li>
      </ul>
      <div className="states">
        <span className={'pill ch ' + h.setting}>
          Charge <b>{charge}</b>
          {h.setting === 'minus' && <small> pulls protons, alphas</small>}
          {h.setting === 'plus' && <small> pulls electrons</small>}
        </span>
        <span className={'pill tn ' + (h.setting === 'tun' ? 'tun' : '')}>
          Tun <b>{h.setting === 'tun' ? 'curled' : 'off'}</b>
        </span>
        {h.carry && <span className="pill cr">carrying {KIND[h.carry]}</span>}
      </div>
      <div className={'chip' + (chip.on ? ' on' : '')} role="status">
        {shown.text}
      </div>
    </section>
  )
}

function Nav({ game }: Props) {
  const navigate = useNavigate()
  const muted = useMuted()
  const kit = game.audio.kit
  return (
    <div className="nav">
      <button className="alt" data-sfx onClick={() => navigate('/matter')}>← Planet</button>
      <button className="alt" data-sfx onClick={() => game.reset()}>Restart</button>
      <button className="alt" aria-pressed={!muted} onClick={() => { kit.setMuted(!muted); if (muted) kit.play('button') }}>{muted ? 'Sound off' : 'Sound on'}</button>
    </div>
  )
}

function Toast({ game }: Props) {
  const t = useStore(game.toasts.view)
  return (
    <div className={'toast' + (t.on ? ' on' : '')} role="status">
      {t.text}
    </div>
  )
}

/** the charge flip (–, off, +) and the tun: one setting at a time, the others visibly locked out */
function Controls({ game }: Props) {
  const h = useStore(game.hud)
  const keys = !game.touch
  const charged = h.setting === 'minus' || h.setting === 'plus', curled = h.setting === 'tun'
  // each lock attempt restarts the shake of whatever is locked
  const shake = (locked: boolean) => (locked && h.lockSeq > 0 ? ' shake' : '')
  return (
    <div className="controls">
      <div className={'seg' + (curled ? ' locked' : '') + shake(curled)} key={'c' + (curled ? h.lockSeq : 0)} role="group" aria-label="Charge">
        <button className={'neg' + (h.setting === 'minus' ? ' on' : '')} aria-pressed={h.setting === 'minus'} aria-disabled={curled} onClick={() => game.toggle('minus')}>
          <b>–</b>
          {keys && <small>Q</small>}
        </button>
        <button className={'off' + (h.setting === 'off' ? ' on' : '')} aria-pressed={h.setting === 'off'} onClick={() => game.setSetting('off')}>
          <b>off</b>
        </button>
        <button className={'pos' + (h.setting === 'plus' ? ' on' : '')} aria-pressed={h.setting === 'plus'} aria-disabled={curled} onClick={() => game.toggle('plus')}>
          <b>+</b>
          {keys && <small>E</small>}
        </button>
        {curled && <Lock />}
      </div>
      <button
        key={'t' + (charged ? h.lockSeq : 0)}
        className={'tun' + (curled ? ' on' : '') + (charged ? ' locked' : '') + shake(charged)}
        aria-pressed={curled}
        aria-disabled={charged}
        onClick={() => game.toggle('tun')}
      >
        <b>Tun</b>
        {charged && <Lock />}
        <span className="cap">{keys ? 'T · ' : ''}{curled ? 'curled' : 'curl up'}</span>
      </button>
      {h.carry && (
        <button className="drop" onClick={() => game.release()}>
          <b>Release</b>
          {keys && <small>R</small>}
        </button>
      )}
    </div>
  )
}

export function Hud({ game }: Props) {
  // a first-time card goes away on any key or press, and that key or press still does its job
  useEffect(() => {
    const dismiss = () => game.dismissCard()
    addEventListener('keydown', dismiss, true)
    return () => removeEventListener('keydown', dismiss, true)
  }, [game])
  // a click leaves no button focused, so Space and Enter go on being the keys that fly (a keyboard user who tabs to a button still presses it)
  const unfocus = (e: React.MouseEvent) => {
    const b = (e.target as HTMLElement).closest('button')
    if (b && b.hasAttribute('data-sfx')) game.audio.kit.play('button')
    if (e.detail > 0) b?.blur()
  }
  return (
    <div className="hud" onClick={unfocus}>
      <div className="top">
        <Readout game={game} />
        <Nav game={game} />
        <div className="guide">
          <GoalLine game={game} />
          <HintCard game={game} />
        </div>
      </div>
      <div className="mid">
        <Cards game={game} />
      </div>
      <div className="bottom">
        <Toast game={game} />
        {!game.touch && (
          <div className="keyhelp">
            <b>WASD</b> or <b>arrows</b> fly · <b>Space</b> up · <b>Shift</b> down · drag to look · <b>Q</b> – · <b>E</b> + · <b>T</b> tun · <b>R</b> let go · click a thing to fly to it
          </div>
        )}
        <Controls game={game} />
      </div>
      <Pointer game={game} />
      {game.touch && <Pad game={game} />}
    </div>
  )
}
