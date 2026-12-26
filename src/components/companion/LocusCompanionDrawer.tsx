import {SelectionAIBar} from '@/components/ai/SelectionAIBar';
import {SpotlightAIBar} from '@/components/ai/SpotlightAIBar';
import { LumiActionToastViewport } from '@/components/lumi/LumiActionToast';
import { LumiPopover } from '@/components/lumi/LumiPopover';

export function LocusCompanionDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <>
      <SelectionAIBar/><SpotlightAIBar/><LumiPopover open={open} onClose={onClose} />
      <LumiActionToastViewport />
    </>
  );
}
