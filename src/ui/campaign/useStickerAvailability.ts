import { useMemo } from 'react';
import { stickerAvailability } from '../../campaign/availability';
import type { AvailabilityMap } from '../../campaign/availability';
import { useCampaignStore } from '../../campaign/campaignRuntime';
import { levelById } from '../../campaign/levels';
import { dailyAvailability } from '../../daily/availability';
import { useGameStore } from '../../store/useGameStore';

/** The toybox's sticker states for what is on the board: a campaign level or a daily puzzle limits them, anything else does not. */
export function useStickerAvailability(): AvailabilityMap {
  const levelId = useGameStore((s) => (s.opponentId === 'CAMPAIGN' ? (s.campaign?.levelId ?? null) : null));
  const progress = useCampaignStore((s) => s.progress);
  const dailyRules = useGameStore((s) => (s.opponentId === 'DAILY' ? (s.daily?.rules ?? null) : null));
  return useMemo(
    () => (dailyRules === null ? stickerAvailability(progress, levelId === null ? null : (levelById(levelId) ?? null)) : dailyAvailability(dailyRules)),
    [progress, levelId, dailyRules],
  );
}
