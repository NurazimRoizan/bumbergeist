/**
 * The four winner illustrations: a mother figure cheering with two little ones. Inline SVG, flat shapes, colors
 * from the palette through CSS classes (`art-*` in index.css), so they follow the theme. Outlines use the dark
 * `--on-bright` color in both themes, so each figure reads on a dark or a light banner.
 *
 * Each character is drawn in a unit space centred on (0, 0), about 110 wide and 130 tall, then placed and scaled.
 */

/** Happy closed eyes and an open, cheering mouth: shared by every character. */
function CheerFace({ y, accent, spread = 24 }: { y: number; accent: string; spread?: number }) {
  return (
    <g>
      <path className="art-line art-nofill" d={`M${-spread - 9} ${y} q9 -11 18 0`} />
      <path className="art-line art-nofill" d={`M${spread - 9} ${y} q9 -11 18 0`} />
      <circle className={accent} cx={-spread - 8} cy={y + 14} r="7" opacity="0.85" />
      <circle className={accent} cx={spread + 8} cy={y + 14} r="7" opacity="0.85" />
      <path className="art-line art-dark" d={`M-13 ${y + 8} q13 26 26 0 z`} />
      <ellipse className={accent} cx="0" cy={y + 18} rx="7" ry="4.5" />
    </g>
  );
}

export function Ghost() {
  return (
    <g>
      <ellipse className="art-line art-player-body" cx="-54" cy="-8" rx="10" ry="19" transform="rotate(28 -54 -8)" />
      <ellipse className="art-line art-player-body" cx="54" cy="-8" rx="10" ry="19" transform="rotate(-28 54 -8)" />
      <path
        className="art-line art-player"
        d="M-45 42 V-12 C-45 -60 -26 -76 0 -76 C26 -76 45 -60 45 -12 V42 Q37.5 54 30 42 Q22.5 30 15 42 Q7.5 54 0 42 Q-7.5 30 -15 42 Q-22.5 54 -30 42 Q-37.5 30 -45 42 Z"
      />
      <CheerFace y={-24} accent="art-player-accent" />
    </g>
  );
}

export function Pumpkin() {
  return (
    <g>
      <ellipse className="art-line art-enemy-body" cx="-58" cy="-2" rx="9" ry="17" transform="rotate(28 -58 -2)" />
      <ellipse className="art-line art-enemy-body" cx="58" cy="-2" rx="9" ry="17" transform="rotate(-28 58 -2)" />
      <ellipse className="art-line art-enemy-body" cx="-27" cy="10" rx="28" ry="42" />
      <ellipse className="art-line art-enemy-body" cx="27" cy="10" rx="28" ry="42" />
      <ellipse className="art-line art-enemy" cx="0" cy="10" rx="30" ry="44" />
      <path className="art-line art-enemy-accent" d="M-9 -32 Q-10 -52 6 -58 Q5 -46 10 -32 Z" />
      {/* Blush and tongue use the pink accent: the pumpkin's own accent is the green stem. */}
      <CheerFace y={0} accent="art-player-accent" />
    </g>
  );
}

export function Duck() {
  return (
    <g>
      <ellipse className="art-line art-player-body" cx="-52" cy="12" rx="10" ry="22" transform="rotate(30 -52 12)" />
      <ellipse className="art-line art-player-body" cx="52" cy="12" rx="10" ry="22" transform="rotate(-30 52 12)" />
      <ellipse className="art-line art-player-accent" cx="-20" cy="68" rx="14" ry="7" />
      <ellipse className="art-line art-player-accent" cx="20" cy="68" rx="14" ry="7" />
      <circle className="art-line art-player" cx="0" cy="26" r="46" />
      <circle className="art-line art-player" cx="0" cy="-30" r="32" />
      <path className="art-line art-nofill" d="M-6 -62 q-4 -12 4 -14 M2 -62 q2 -10 10 -10" />
      <path className="art-line art-nofill" d="M-12 -36 q6 -9 12 0 M2 -36 q6 -9 12 0" transform="translate(-1 -2)" />
      <ellipse className="art-line art-player-accent" cx="0" cy="-17" rx="17" ry="9" />
      <path className="art-line art-nofill" d="M-12 -17 H12" />
      <circle className="art-player-accent" cx="-26" cy="-22" r="6" opacity="0.7" />
      <circle className="art-player-accent" cx="26" cy="-22" r="6" opacity="0.7" />
    </g>
  );
}

export function Crab() {
  return (
    <g>
      <path className="art-line art-nofill" d="M-34 50 L-60 66 M-46 42 L-72 52 M34 50 L60 66 M46 42 L72 52" />
      <path className="art-line art-nofill art-thick" d="M-44 14 Q-66 6 -62 -22" />
      <path className="art-line art-nofill art-thick" d="M44 14 Q66 6 62 -22" />
      <ellipse className="art-line art-enemy-body" cx="-70" cy="-38" rx="12" ry="22" transform="rotate(-24 -70 -38)" />
      <ellipse className="art-line art-enemy-body" cx="-50" cy="-38" rx="12" ry="22" transform="rotate(24 -50 -38)" />
      <ellipse className="art-line art-enemy-body" cx="70" cy="-38" rx="12" ry="22" transform="rotate(24 70 -38)" />
      <ellipse className="art-line art-enemy-body" cx="50" cy="-38" rx="12" ry="22" transform="rotate(-24 50 -38)" />
      <path className="art-line art-nofill art-thick" d="M-16 -8 V-30 M16 -8 V-30" />
      <circle className="art-line art-enemy-accent" cx="-16" cy="-34" r="11" />
      <circle className="art-line art-enemy-accent" cx="16" cy="-34" r="11" />
      <circle className="art-dark" cx="-16" cy="-33" r="4.5" />
      <circle className="art-dark" cx="16" cy="-33" r="4.5" />
      <ellipse className="art-line art-enemy" cx="0" cy="22" rx="56" ry="40" />
      <circle className="art-enemy-accent" cx="-34" cy="26" r="6.5" opacity="0.8" />
      <circle className="art-enemy-accent" cx="34" cy="26" r="6.5" opacity="0.8" />
      <path className="art-line art-dark" d="M-14 18 q14 28 28 0 z" />
      <ellipse className="art-enemy-accent" cx="0" cy="31" rx="7.5" ry="4.5" />
    </g>
  );
}
