import type { ReactNode } from 'react';
import { BottomSheet } from '../BottomSheet';
import { useIsWide } from './shellMedia';

/** A drawer of the Darwin screen: rises from the bottom on phones and comes in from the side from 1,000 px. */
export function Drawer({ open, onClose, title, children, tall }: { open: boolean; onClose: () => void; title: string; children: ReactNode; tall?: boolean }) {
  const isWide = useIsWide();
  return (
    <BottomSheet open={open} onClose={onClose} title={title} placement={isWide ? 'side' : 'bottom'} tall={tall}>
      {children}
    </BottomSheet>
  );
}
