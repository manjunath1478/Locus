import { useNavigate } from '@tanstack/react-router';
import {
  LandingBentoGrid,
  LandingFooter,
  LandingHero,
  LandingLumiStrip,
  LandingNav,
} from '@/components/landing';
import { useAuthStore } from '@/stores/useAuthStore';

/**
 * Flagship Apple Keynote public landing page built strictly with LOCUS's
 * modular Apple UI Kit, Liquid Glass surfaces, and dynamic corner roundness tokens.
 */
export function LandingPage() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const loading = useAuthStore((state) => state.isLoading);
  const error = useAuthStore((state) => state.error);
  const signInAsGuest = useAuthStore((state) => state.signInAsGuest);

  async function handleLaunchApp() {
    if (user) {
      await navigate({ to: '/' });
      return;
    }
    if (await signInAsGuest()) {
      await navigate({ to: '/' });
    }
  }

  return (
    <div
      data-testid="landing-page"
      className="min-h-dvh overflow-x-hidden bg-[#F7F5EE] text-[#1C1917] antialiased transition-colors duration-200 dark:bg-[#000000] dark:text-[#F8FAFC]"
    >
      <LandingNav
        isSignedIn={Boolean(user)}
        loading={loading}
        onLaunchApp={() => void handleLaunchApp()}
      />

      <main>
        <LandingHero
          isSignedIn={Boolean(user)}
          loading={loading}
          error={error}
          onLaunchApp={() => void handleLaunchApp()}
        />

        <LandingBentoGrid />

        <LandingLumiStrip />
      </main>

      <LandingFooter
        isSignedIn={Boolean(user)}
        loading={loading}
        onLaunchApp={() => void handleLaunchApp()}
      />
    </div>
  );
}

export default LandingPage;
