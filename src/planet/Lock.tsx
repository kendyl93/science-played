/**
 * A padlock drawn in SVG. With `breaking` it plays the lock giving way: a shake, the shackle springing open, the
 * body splitting into two halves that fall away. The halves are separate shapes so CSS can move them.
 */
export function Lock({ breaking }: { breaking?: boolean }) {
  return (
    <svg className={'lock' + (breaking ? ' breaking' : '')} viewBox="0 0 24 28" width="18" height="21" aria-hidden="true" focusable="false">
      <path className="shackle" d="M7 12V8.5a5 5 0 0 1 10 0V12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path className="half l" d="M4 12h8.2l-1.4 5 1.8 3.2-1.6 5.8H6a2 2 0 0 1-2-2z" fill="currentColor" />
      <path className="half r" d="M12.2 12H20v11.9a2 2 0 0 1-2 2h-5l1.6-5.8-1.8-3.2z" fill="currentColor" />
      <circle className="keyhole" cx="12" cy="18" r="1.7" fill="#04121c" />
      <circle className="flash" cx="12" cy="17" r="3" fill="none" stroke="#fff3b8" strokeWidth="1.4" />
    </svg>
  )
}
