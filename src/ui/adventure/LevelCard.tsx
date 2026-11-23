import { LockSimple, Play, Star } from '@phosphor-icons/react';
import { stickerAvailability } from '../../campaign/availability';
import type { Progress } from '../../campaign/progress';
import { recordOf } from '../../campaign/progress';
import type { CampaignLevel } from '../../campaign/types';
import { STICKER_TYPES, getSticker } from '../../core';
import { useThemeStore } from '../../store/themeStore';
import { BottomSheet } from '../BottomSheet';
import { WinnerArt } from '../banner/WinnerArt';
import { stickerName } from '../stickerCopy';
import { speciesName } from '../theme/themes';
import { noBonkLine } from '../campaign/howToWin';

interface LevelCardProps {
  level: CampaignLevel | null;
  progress: Progress;
  onClose: () => void;
  onPlay: (level: CampaignLevel) => void;
}

/**
 * The card of an open level (campaign requirement 6.3): its name and blurb, the enemy figure, the stickers it allows
 * (found but not allowed ones are not listed; not-found ones show as locked shapes) and a big Play button. A sheet in
 * the game's convention (D40).
 */
export function LevelCard({ level, progress, onClose, onPlay }: LevelCardProps) {
  const themeId = useThemeStore((s) => s.themeId);
  const record = level === null ? null : recordOf(progress, level.id);
  const availability = level === null ? null : stickerAvailability(progress, level);
  // A level without a usable Mega Bonk can only be won on tiles: say so before Play.
  const noBonk =
    level === null || availability === null
      ? null
      : noBonkLine({ usable: STICKER_TYPES.filter((t) => availability[t] === 'usable'), maxRounds: level.match.maxRounds, enemyName: speciesName(themeId, 'ENEMY') });
  return (
    <BottomSheet open={level !== null} onClose={onClose} title={level === null ? 'Level' : `Level ${level.number}`}>
      {level !== null && record !== null && availability !== null && (
        <div className="level-card-sheet">
          <div className="level-card-sheet__top">
            <span className="level-card-sheet__figure" aria-hidden="true">
              <WinnerArt themeId={themeId} species="ENEMY" />
            </span>
            <div className="level-card-sheet__text">
              <p className="level-card-sheet__name">{level.name}</p>
              <p className="level-card-sheet__blurb">{level.blurb}</p>
              <p className="level-card-sheet__stars" aria-label={record.stars === 0 ? 'No stars yet' : `${record.stars} of 3 stars`}>
                {[1, 2, 3].map((n) => (
                  <Star key={n} size={22} weight={n <= record.stars ? 'fill' : 'bold'} className={n <= record.stars ? 'level-node__star--on' : 'level-node__star--off'} aria-hidden="true" />
                ))}
              </p>
            </div>
          </div>
          {noBonk !== null && <p className="level-card-sheet__tiles">{noBonk}</p>}
          <ul className="level-card-sheet__stickers" aria-label="Stickers for this level">
            {STICKER_TYPES.filter((t) => availability[t] !== 'locked').map((type) =>
              availability[type] === 'usable' ? (
                <li key={type} className="level-card-sheet__sticker" aria-label={stickerName(type)}>
                  <span aria-hidden="true">{getSticker(type).emoji}</span>
                </li>
              ) : (
                <li key={type} className="level-card-sheet__sticker level-card-sheet__sticker--undiscovered" aria-label="A sticker not found yet">
                  <span aria-hidden="true">{getSticker(type).emoji}</span>
                  <LockSimple size={12} weight="bold" aria-hidden="true" className="level-card-sheet__lock" />
                </li>
              ),
            )}
          </ul>
          <button type="button" className="nb-button nb-button--go level-card-sheet__play" onClick={() => onPlay(level)}>
            <Play size={30} weight="fill" aria-hidden="true" />
            <span>Play</span>
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
