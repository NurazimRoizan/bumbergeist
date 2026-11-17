import { SlidersHorizontal } from '@phosphor-icons/react';
import { SoundSettingsPanel } from './SoundSettingsPanel';
import { ThemeToggle } from './theme/ThemeToggle';
import { useHeaderPopover } from './useHeaderPopover';

/**
 * Narrow screens only (decision D16): the sound and theme controls would push the header to a third row, so on
 * phones they live in this one menu. It shows the sound controls directly (no menu inside a menu) and the theme
 * switch. Wider screens show the SoundToggle and ThemeToggle in the header (CSS picks one). The mobile-ui and
 * home-and-settings specs later move these into the settings sheet.
 */
export function HeaderMenu() {
  const { open, toggle, anchorRef, popoverRef, firstRef, style, className } = useHeaderPopover();

  return (
    <div className="header-menu">
      <button
        ref={anchorRef}
        type="button"
        aria-label="Sound and theme"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="nb-button header-menu__button"
        onClick={toggle}
      >
        <SlidersHorizontal size={28} weight="bold" aria-hidden="true" />
      </button>
      {open && (
        <div ref={popoverRef} role="dialog" aria-label="Sound and theme" className={className('header-menu__popover')} style={style}>
          <SoundSettingsPanel firstRef={firstRef} />
          <div className="header-menu__theme">
            <ThemeToggle />
          </div>
        </div>
      )}
    </div>
  );
}
