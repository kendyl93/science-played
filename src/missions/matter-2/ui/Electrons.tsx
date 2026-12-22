/**
 * Electrons as the player sees them in the game: a bright round badge with a minus in it (a proton has its plus). A full orbital
 * is two lit badges, an empty one two dim badges. The badge is drawn with CSS, so it stays sharp and readable at phone size.
 */
export function Electrons({ n, of = 2 }: { n: number; of?: number }) {
  return (
    <span className="ebs" aria-label={`${n} of ${of} electrons`}>
      {Array.from({ length: of }, (_, i) => (
        <i key={i} className={'eb' + (i < n ? ' on' : '')} aria-hidden="true">
          –
        </i>
      ))}
    </span>
  )
}
