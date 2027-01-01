/**
 * The Orrery mark.
 *
 * An orrery is a clockwork model of a solar system: a sun, a planet, and the
 * arm that carries one round the other. So is this, and the orbit is also the
 * letter the name starts with.
 *
 * The arm is the part that matters. The mark before this was two crossed
 * ellipses round a dot, which is the sign for an atom, on a blue to violet
 * gradient, which is the sign for nothing in particular. Without the arm this
 * one would be a ring with a dot in it, which is an eye.
 *
 * Three flat colours and four shapes, with the orbit opened round the planet so
 * the two stay apart at 16 pixels, where a window icon lives. It brings its own
 * ground rather than following the theme, because it has to be the same mark in
 * a dock as it is in the app.
 *
 * Inline SVG so it stays crisp at any size. `build/icon.png` is generated from
 * this by `./orrery.sh icon`, so the window icon and the mark in the app cannot
 * drift apart.
 */
export function Logo({ size = 40 }: { size?: number }): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" role="img" aria-label="Orrery">
      <rect x="3" y="3" width="42" height="42" rx="9.5" fill="#1b2430" />
      <path
        d="M28.15 11.94A12.75 12.75 0 1 0 36.06 19.85"
        stroke="#f4efe4"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path d="M24 24L33.02 14.98" stroke="#e3a53b" strokeWidth="2.8" />
      <circle cx="24" cy="24" r="3.9" fill="#e3a53b" />
      <circle cx="33.02" cy="14.98" r="4.5" fill="#e3a53b" />
    </svg>
  )
}
