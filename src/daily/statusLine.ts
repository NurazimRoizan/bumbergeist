import type { DailyStatus } from './dailyStore';

/**
 * The small line under the home screen's Today's puzzle button (daily-puzzle requirement 4.1): not played, won today
 * with its stars, or the streak. Pure.
 */
export function dailyStatusLine(status: DailyStatus, stars: 0 | 1 | 2 | 3, streak: number): string {
  if (status === 'won') return stars > 0 ? `Won today! ${'★'.repeat(stars)}` : 'Won today!';
  if (streak > 0) return streak === 1 ? '1 day streak' : `${streak} day streak`;
  return status === 'tried' ? 'Keep going!' : 'Not played yet';
}