import { useCallback, useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { SmartDeskDisplay } from '@/components/desk-display/SmartDeskDisplay';
import { useDeskDisplayStore } from '@/stores/useDeskDisplayStore';

export default function DeskDisplayPage() {
  const navigate = useNavigate();
  const customizeDrawerOpen = useDeskDisplayStore((s) => s.customizeDrawerOpen);
  const setCustomizeDrawerOpen = useDeskDisplayStore((s) => s.setCustomizeDrawerOpen);

  const handleExit = useCallback(() => {
    if (customizeDrawerOpen) {
      setCustomizeDrawerOpen(false);
      return;
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    if (window.history.length > 1) {
      window.history.back();
    } else {
      void navigate({ to: '/' });
    }
  }, [customizeDrawerOpen, navigate, setCustomizeDrawerOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleExit]);

  return (
    <div
      data-testid="desk-display-page"
      className="relative h-dvh w-full overflow-hidden"
    >
      <SmartDeskDisplay onExit={handleExit} />
    </div>
  );
}
