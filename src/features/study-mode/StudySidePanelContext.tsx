import { createContext, useContext } from 'react';
import type { StudyModuleId } from '@/features/study-mode/studyModeUtils';

export interface StudyPanelBatchTarget {
  batchId: string;
  videoId?: string;
  timestampSec?: number;
}

export interface StudyPanelLibraryTarget {
  materialId?: string;
  page?: number;
}

export interface StudySidePanelBridgeValue {
  isEmbeddedInStudyPanel: boolean;
  openModule: (moduleId: StudyModuleId) => void;
  openBatchInPanel: (target: StudyPanelBatchTarget) => void;
  openLibraryInPanel: (target: StudyPanelLibraryTarget) => void;
  openStickyWallsInPanel: () => void;
  openToolInPanel: (toolId?: string) => void;
}

const DEFAULT_BRIDGE: StudySidePanelBridgeValue = {
  isEmbeddedInStudyPanel: false,
  openModule: () => {},
  openBatchInPanel: () => {},
  openLibraryInPanel: () => {},
  openStickyWallsInPanel: () => {},
  openToolInPanel: () => {},
};

const StudySidePanelContext =
  createContext<StudySidePanelBridgeValue>(DEFAULT_BRIDGE);

export const StudySidePanelProvider = StudySidePanelContext.Provider;

export function useStudySidePanelBridge(): StudySidePanelBridgeValue {
  return useContext(StudySidePanelContext);
}
