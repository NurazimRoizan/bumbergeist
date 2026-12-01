import { CREDITS } from '../credits';

/** The version from package.json, injected at build time; a plain word when it is not defined (for example in tests). */
const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

/** About (requirement 4.1): the game name, its version and the credits (data in `credits.ts`). */
export function AboutSection() {
  return (
    <div className="settings-about">
      <p className="settings-note">
        <strong>Bumbergeist</strong> version {VERSION}
      </p>
      <h4 className="settings-subheading">Credits</h4>
      <ul className="settings-credits">
        {CREDITS.map((credit) => (
          <li key={credit.name}>
            <span className="settings-credits__name">{credit.name}</span>
            <span className="settings-credits__role">
              {credit.role}, {credit.licence} licence
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
