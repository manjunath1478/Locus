import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { motion } from 'motion/react';
import authBackdropImg from '@/assets/images/auth_cinematic_backdrop_1795871752892.jpg';
import { FlowButton } from '@/components/ui/FlowButton';
import { LocusBrandMark } from '@/components/ui/LocusBrandMark';
import { useAuthStore } from '@/stores/useAuthStore';

type AuthMode = 'signin' | 'signup';

function GoogleMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4.5 w-4.5 shrink-0"
      fill="none"
    >
      <path
        d="M21.805 12.23c0-.72-.065-1.41-.185-2.075H12v3.93h5.495a4.7 4.7 0 0 1-2.04 3.085v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.5Z"
        fill="#4285F4"
      />
      <path
        d="M12 22c2.76 0 5.075-.915 6.765-2.47l-3.3-2.56c-.915.615-2.085.98-3.465.98-2.665 0-4.92-1.8-5.725-4.22H2.86v2.64A10.22 10.22 0 0 0 12 22Z"
        fill="#34A853"
      />
      <path
        d="M6.275 13.73a6.13 6.13 0 0 1 0-3.46V7.63H2.86a10.22 10.22 0 0 0 0 8.74l3.415-2.64Z"
        fill="#FBBC05"
      />
      <path
        d="M12 6.05c1.5 0 2.85.515 3.91 1.53l2.935-2.935C17.07 2.99 14.755 2 12 2A10.22 10.22 0 0 0 2.86 7.63l3.415 2.64C7.08 7.85 9.335 6.05 12 6.05Z"
        fill="#EA4335"
      />
    </svg>
  );
}

export function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    'google' | 'guest' | 'email' | null
  >(null);

  const isLoading = useAuthStore((s) => s.isLoading);
  const busy = isLoading || pendingAction !== null;
  const error = useAuthStore((s) => s.error);
  const notice = useAuthStore((s) => s.notice);
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const signInWithEmail = useAuthStore((s) => s.signInWithEmail);
  const signUpWithEmail = useAuthStore((s) => s.signUpWithEmail);
  const signInAsGuest = useAuthStore((s) => s.signInAsGuest);
  const clearFeedback = useAuthStore((s) => s.clearFeedback);

  const handleModeToggle = () => {
    setMode((prev) => (prev === 'signin' ? 'signup' : 'signin'));
    clearFeedback();
  };

  const handleEmailSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPendingAction('email');
    try {
      const ok =
        mode === 'signin'
          ? await signInWithEmail(email, password)
          : await signUpWithEmail(email, password, displayName);

      if (ok && useAuthStore.getState().user) {
        await navigate({ to: '/' });
      }
    } finally {
      setPendingAction(null);
    }
  };

  const handleGoogleAuth = async () => {
    setPendingAction('google');
    try {
      const ok = await signInWithGoogle();
      if (ok && useAuthStore.getState().user) {
        await navigate({ to: '/' });
      }
    } finally {
      setPendingAction(null);
    }
  };

  const handleGuestEntry = async () => {
    setPendingAction('guest');
    try {
      const ok = await signInAsGuest();
      if (ok && useAuthStore.getState().user) {
        await navigate({ to: '/' });
      }
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <main className="relative flex min-h-dvh w-full flex-col overflow-x-clip bg-[#050507] text-[#F5F2EC] selection:bg-[#E7D8BE]/25 selection:text-white">
      {/* Full-Bleed Cinematic Architectural Backdrop */}
      <div className="pointer-events-none fixed inset-0 bg-[#050507]">
        {!backdropFailed ? (
          <motion.img
            src={authBackdropImg}
            alt="Quiet basalt architectural library pavilion bathed in twilight"
            referrerPolicy="no-referrer"
            onError={() => setBackdropFailed(true)}
            initial={{ scale: 1.04, opacity: 0.72 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            className="h-full w-full object-cover object-left will-change-transform"
          />
        ) : (
          <div
            className="h-full w-full"
            style={{
              background:
                'radial-gradient(ellipse 60% 55% at 24% 35%, rgba(215, 199, 171, 0.14), transparent 65%), #050507',
            }}
          />
        )}

        {/* Measured Chiaroscuro Vignette — preserves left architectural light while grounding right auth panel */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#050507]/30 via-[#050507]/62 to-[#050507]/94"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#050507]/90 via-transparent to-[#050507]/45"
        />
      </div>

      {/* Quiet Top-Left Return Wordmark */}
      <header className="relative z-20 mx-auto flex h-16 w-full max-w-[1360px] items-center justify-between px-5 sm:px-8 lg:px-12">
        <Link
          to="/"
          data-testid="auth-back-home"
          className="inline-flex items-center gap-2.5 text-sm font-medium text-[#D0CCC4] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-[#E7D8BE]"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <LocusBrandMark size={22} forceDark />
          <span className="font-display text-base font-semibold tracking-tight text-[#FAF8F4]">
            LOCUS
          </span>
        </Link>
      </header>

      {/* Main Split Cinema Composition */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-1 items-center px-5 pt-2 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-8 lg:px-12 lg:py-8">
        <div className="grid w-full grid-cols-1 items-end gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
          {/* Left Cinema Framing (Intentional Negative Space + Minimal Serif Title Card) */}
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="hidden flex-col justify-end lg:flex lg:col-span-7 lg:min-h-[460px] lg:pb-4"
          >
            <LocusBrandMark
              size={64}
              forceDark
              className="mb-5 shadow-[0_14px_38px_rgba(0,0,0,0.5)]"
            />
            <h1
              className="max-w-lg font-serif font-normal tracking-tight text-[#FAF8F4] [text-wrap:balance]"
              style={{
                fontSize: 'clamp(2.1rem, 4.1vw, 3.6rem)',
                lineHeight: 1.07,
              }}
            >
              Your study workspace.
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#CFCBC3] sm:text-base">
              Sign in to return to your courses, notes and focus sessions.
            </p>
          </motion.section>

          {/* Right Sculpted Translucent Apple Auth Panel */}
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            aria-label="Account access"
            className="w-full lg:col-span-5 lg:flex lg:justify-end"
          >
            <div className="mx-auto w-full max-w-[440px] rounded-locus-lg border border-white/15 bg-[#191d20]/80 p-5 sm:p-8 glass-card backdrop-blur-xl">
              <div>
                <h2 className="font-display text-2xl font-semibold tracking-tight text-[#FAF8F4]">
                  {mode === 'signin' ? 'Welcome back' : 'Create your account'}
                </h2>
                <p className="mt-1.5 text-sm text-[#A8A49C]">
                  {mode === 'signin'
                    ? 'Sign in to continue your study session.'
                    : 'Start a private workspace in seconds.'}
                </p>
              </div>

              {/* Primary Direct Access Actions */}
              <div className="mt-6 space-y-2.5">
                <FlowButton
                  variant="accent"
                  size="md"
                  disabled={busy}
                  data-testid="auth-google-btn"
                  onClick={() => void handleGoogleAuth()}
                  leadingIcon={
                    pendingAction === 'google' ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <GoogleMark />
                    )}
                  className="min-h-[46px] w-full"
                >
                  Continue with Google
                </FlowButton>

                <FlowButton
                  variant="ghost"
                  size="md"
                  disabled={busy}
                  data-testid="auth-guest-btn"
                  onClick={() => void handleGuestEntry()}
                  className="min-h-[46px] w-full border border-white/14 hover:border-white/28"
                >
                  {pendingAction === 'guest' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  <span>Continue as Guest</span>
                </FlowButton>
              </div>

              {/* Quiet Divider */}
              <div className="my-6 flex items-center gap-3">
                <span className="h-px flex-1 bg-white/10" aria-hidden="true" />
                <span className="text-xs text-[#8E8A82]">or</span>
                <span className="h-px flex-1 bg-white/10" aria-hidden="true" />
              </div>

              {/* Feedback Alerts */}
              {error ? (
                <div
                  role="alert"
                  className="mb-4 rounded-locus-sm border border-rose-400/30 bg-rose-500/12 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200"
                >
                  {error}
                </div>
              ) : null}

              {notice ? (
                <div
                  role="status"
                  className="mb-4 rounded-locus-sm border border-white/15 bg-white/[0.07] px-3.5 py-2.5 text-xs leading-relaxed text-[#F5F2EC]"
                >
                  {notice}
                </div>
              ) : null}

              {/* Clean Apple-Style Grouped Email & Password Form */}
              <form
                onSubmit={(event) => void handleEmailSubmit(event)}
                noValidate
                className="space-y-3"
              >
                <div className="overflow-hidden rounded-locus-md border border-white/12 bg-white/[0.04] divide-y divide-white/[0.08]">
                  {mode === 'signup' ? (
                    <div className="relative">
                      <label htmlFor="auth-display-name" className="sr-only">
                        Name
                      </label>
                      <User
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8E8A82]"
                      />
                      <input
                        id="auth-display-name"
                        name="displayName"
                        type="text"
                        autoComplete="name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your name"
                        className="h-12 w-full bg-transparent pr-4 pl-10 text-sm text-white placeholder:text-[#78746D] focus:bg-white/[0.03] focus:outline-none ring-1 ring-transparent focus:ring-[var(--accent-primary)] focus:border-[var(--accent-primary)]"
                      />
                    </div>
                  ) : null}

                  <div className="relative">
                    <label htmlFor="auth-email" className="sr-only">
                      Email
                    </label>
                    <Mail
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8E8A82]"
                    />
                    <input
                      id="auth-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      aria-invalid={Boolean(error)}
                      className="h-12 w-full bg-transparent pr-4 pl-10 text-sm text-white placeholder:text-[#78746D] focus:bg-white/[0.03] focus:outline-none ring-1 ring-transparent focus:ring-[var(--accent-primary)] focus:border-[var(--accent-primary)]"
                    />
                  </div>

                  <div className="relative">
                    <label htmlFor="auth-password" className="sr-only">
                      Password
                    </label>
                    <Lock
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8E8A82]"
                    />
                    <input
                      id="auth-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={
                        mode === 'signin' ? 'current-password' : 'new-password'
                      }
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      aria-invalid={Boolean(error)}
                      className="h-12 w-full bg-transparent pr-11 pl-10 text-sm text-white placeholder:text-[#78746D] focus:bg-white/[0.03] focus:outline-none ring-1 ring-transparent focus:ring-[var(--accent-primary)] focus:border-[var(--accent-primary)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-locus-sm text-[#8E8A82] transition-colors hover:text-white"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <FlowButton
                  variant="accent"
                  size="md"
                  type="submit"
                  disabled={busy}
                  data-testid="auth-email-submit-btn"
                  className="min-h-[44px] w-full"
                >
                  <span>
                    {mode === 'signin' ? 'Sign in with email' : 'Create account'}
                  </span>
                  {pendingAction === 'email' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                </FlowButton>

                <p className="pt-1 text-center text-[11px] leading-relaxed text-[#8E8A82]">
                  Offline-first by design: your notes stay on this device until you sign in to sync. By continuing, you agree to LOCUS Terms &amp; Privacy.
                </p>
              </form>

              <p className="mt-6 text-center text-xs text-[#9C9890]">
                {mode === 'signin' ? 'New to LOCUS? ' : 'Already have an account? '}
                <button
                  type="button"
                  data-testid="auth-mode-toggle"
                  onClick={handleModeToggle}
                  className="font-medium text-[#F5F1E8] underline-offset-4 transition hover:underline"
                >
                  {mode === 'signin' ? 'Create an account' : 'Sign in'}
                </button>
              </p>
            </div>
          </motion.section>
        </div>
      </div>
    </main>
  );
}

export default AuthPage;
