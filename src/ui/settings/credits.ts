/**
 * The credits list of the About section (home-and-settings requirement 4.1): the bundled font, the icon library
 * and the main libraries, each with its licence. Data only; `credits.test.ts` compares it with the
 * `dependencies` in `package.json`, so a new runtime dependency cannot be added without a decision (credit it
 * here, or list it in `NOT_CREDITED` with a reason).
 */
export interface Credit {
  /** The name the player sees. */
  readonly name: string;
  /** What it is used for, in plain words. */
  readonly role: string;
  /** The licence's short name (an SPDX identifier). */
  readonly licence: string;
  /** The npm packages this entry covers, as named in `package.json`. */
  readonly packages: readonly string[];
}

export const CREDITS: readonly Credit[] = [
  { name: 'Fredoka', role: 'Rounded display font', licence: 'OFL-1.1', packages: ['@fontsource-variable/fredoka'] },
  { name: 'Phosphor Icons', role: 'Icons', licence: 'MIT', packages: ['@phosphor-icons/react'] },
  { name: 'React', role: 'User interface', licence: 'MIT', packages: ['react', 'react-dom'] },
  { name: 'Three.js', role: '3D graphics', licence: 'MIT', packages: ['three'] },
  { name: 'React Three Fiber', role: 'Three.js for React', licence: 'MIT', packages: ['@react-three/fiber'] },
  { name: 'Drei', role: 'React Three Fiber helpers', licence: 'MIT', packages: ['@react-three/drei'] },
  { name: 'Anime.js', role: 'Animation', licence: 'MIT', packages: ['animejs'] },
  { name: 'Zustand', role: 'State', licence: 'MIT', packages: ['zustand'] },
];

/** Runtime packages that need no mention on screen, each with the reason. Empty today. */
export const NOT_CREDITED: readonly { readonly name: string; readonly reason: string }[] = [];
