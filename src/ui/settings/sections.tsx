import type { ComponentType } from 'react';
import { AboutSection } from './sections/AboutSection';
import { LookSection } from './sections/LookSection';
import { MotionSection } from './sections/MotionSection';
import { SavedDataSection } from './sections/SavedDataSection';
import { SoundSection } from './sections/SoundSection';

export interface SettingsSectionDef {
  readonly id: string;
  readonly title: string;
  readonly Component: ComponentType;
}

/** The sections of the settings sheet, in order. A later spec adds a section by adding one entry here. */
export const SECTIONS: readonly SettingsSectionDef[] = [
  { id: 'look', title: 'Look', Component: LookSection },
  { id: 'sound', title: 'Sound', Component: SoundSection },
  { id: 'motion', title: 'Motion', Component: MotionSection },
  { id: 'about', title: 'About', Component: AboutSection },
  { id: 'saved', title: 'Saved data', Component: SavedDataSection },
];
