import { useSyncExternalStore } from 'react';
import { PHONE_MEDIA_QUERY } from './phoneLayout';

const subscribe = (onChange: () => void): (() => void) => {
  const query = window.matchMedia(PHONE_MEDIA_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

const getSnapshot = (): boolean => window.matchMedia(PHONE_MEDIA_QUERY).matches;

/**
 * True while the phone layout is active (the same media query the stylesheet uses). Only for the few
 * things CSS cannot switch, such as which component fills the tray. It follows rotation and resizing.
 */
export function usePhoneLayout(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
