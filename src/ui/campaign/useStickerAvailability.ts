import { useMemo } from 'react';
import { stickerAvailability } from '../../campaign/availability';
import type { AvailabilityMap } from '../../campaign/availability';
import { useCampaignStore } from '../../campaign/campaignRuntime';
import { levelById } from '../../campaign/levels';
import { useGameStore } from '../../store/useGameStore';

/** The toybox's sticker states for what is on the board: a campaign level limits them, anything else does not. */
export function useStickerAvailability(): AvailabilityMap {
  const levelId = useGameStore((s) => (s.opponentId === 'CAMPAIGN' ? (s.campaign?.levelId ?? null) : null));
  const progress = useCampaignStore((s) => s.progress);
  return useMemo(() => stickerAvailability(progress, levelId === null ? null : (levelById(levelId) ?? null)), [progress, levelId]);
}
