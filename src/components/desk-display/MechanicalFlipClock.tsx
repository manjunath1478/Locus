import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import {
  useDeskDisplayStore,
  type FlipClockStyle,
} from '@/stores/useDeskDisplayStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { useThemeStore } from '@/stores/useThemeStore';

interface MechanicalFlipClockProps {
  embedded?: boolean;
  compact?: boolean;
  einkMode?: boolean;
  styleOverride?: FlipClockStyle;
}

interface SplitFlapDigitProps {
  value: string;
  label?: string;
  compact?: boolean;
  monochrome?: boolean;
  nightRed?: boolean;
  lightMode?: boolean;
  testFlipSignal?: number;
}

/**
 * Hinged 3D Split-Flap Digit Pair Card.
 */
function SplitFlapCard({
  value,
  label,
  compact,
  monochrome = false,
  nightRed = false,
  lightMode = false,
  testFlipSignal = 0,
}: SplitFlapDigitProps) {
  const motionMode = useThemeStore((s) => s.motionMode);
  const reducedMotion = motionMode === 'minimal';

  const [prevValue, setPrevValue] = useState(value);
  const [flipKey, setFlipKey] = useState(0);
  const [isFlipping, setIsFlipping] = useState(false);
  const lastTestRef = useRef(testFlipSignal);

  useEffect(() => {
    const manualTest = testFlipSignal !== lastTestRef.current;
    lastTestRef.current = testFlipSignal;

    if (value !== prevValue || manualTest) {
      if (reducedMotion) {
        setPrevValue(value);
        setIsFlipping(false);
        return;
      }
      setFlipKey((k) => k + 1);
      setIsFlipping(true);
      const t = window.setTimeout(() => {
        setPrevValue(value);
        setIsFlipping(false);
      }, 500);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [value, prevValue, testFlipSignal, reducedMotion]);

  const cardSize = compact
    ? 'h-20 w-24 text-4xl sm:h-24 sm:w-28 sm:text-5xl'
    : 'h-32 w-32 text-[4rem] sm:h-44 sm:w-44 sm:text-[6rem] lg:h-56 lg:w-56 lg:text-[7.5rem]';

  const surfaceTopClass = lightMode
    ? 'bg-gradient-to-b from-[#F8F8FA] to-[#EBEBED] text-[#111114] border-black/10'
    : 'bg-gradient-to-b from-[#16171B] to-[#0D0E11] border-white/12';

  const surfaceBottomClass = lightMode
    ? 'bg-gradient-to-b from-[#E5E5E8] to-[#F4F4F6] text-[#111114] border-black/10'
    : 'bg-gradient-to-b from-[#0B0C0E] to-[#131418] border-white/12';

  const textColorStyle = nightRed
    ? { color: '#F87171' }
    : monochrome
      ? lightMode
        ? { color: '#111114' }
        : { color: '#F5F5F7' }
      : lightMode
        ? { color: '#111114' }
        : { color: '#F5F5F7' };

  const badgeColorStyle = nightRed
    ? { color: '#F87171' }
    : monochrome
      ? { color: lightMode ? 'rgba(17,17,20,0.55)' : 'rgba(255,255,255,0.58)' }
      : { color: 'var(--accent-primary)' };

  const renderGlyph = (text: string, half: 'top' | 'bottom') => (
    <span
      className={
        half === 'top'
          ? 'font-sans absolute inset-x-0 top-0 flex h-[200%] w-full items-center justify-center font-bold leading-none tracking-tight tabular-nums'
          : 'font-sans absolute inset-x-0 bottom-0 flex h-[200%] w-full items-center justify-center font-bold leading-none tracking-tight tabular-nums'
      }
      style={textColorStyle}
    >
      {text}
    </span>
  );

  return (
    <div
      data-testid="split-flap-card"
      data-flipping={isFlipping ? 'true' : 'false'}
      className={`locus-flip-stage relative select-none ${cardSize}`}
      style={{ borderRadius: '22px' }}
    >
      <div
        className={`relative h-full w-full overflow-hidden border shadow-[0_24px_56px_rgba(0,0,0,0.5)] ${
          lightMode ? 'border-black/10 shadow-[0_14px_34px_rgba(0,0,0,0.1)]' : 'border-white/12'
        }`}
        style={{ borderRadius: '22px' }}
      >
        {/* Static Top Half */}
        <div
          className={`absolute inset-x-0 top-0 h-1/2 overflow-hidden ${surfaceTopClass}`}
          style={{ borderTopLeftRadius: '22px', borderTopRightRadius: '22px' }}
        >
          {renderGlyph(value, 'top')}
        </div>

        {/* Static Bottom Half */}
        <div
          className={`absolute inset-x-0 bottom-0 h-1/2 overflow-hidden ${surfaceBottomClass}`}
          style={{ borderBottomLeftRadius: '22px', borderBottomRightRadius: '22px' }}
        >
          {renderGlyph(isFlipping ? prevValue : value, 'bottom')}
        </div>

        {/* Animated Top Flap */}
        {isFlipping ? (
          <div
            key={`top-${flipKey}`}
            className={`locus-flip-plane locus-flip-top-anim pointer-events-none absolute inset-x-0 top-0 z-20 h-1/2 overflow-hidden border-b border-black/45 shadow-[0_10px_20px_rgba(0,0,0,0.35)] ${surfaceTopClass}`}
            style={{ borderTopLeftRadius: '22px', borderTopRightRadius: '22px' }}
          >
            {renderGlyph(prevValue, 'top')}
          </div>
        ) : null}

        {/* Animated Bottom Flap */}
        {isFlipping ? (
          <div
            key={`bot-${flipKey}`}
            className={`locus-flip-plane locus-flip-bottom-anim pointer-events-none absolute inset-x-0 bottom-0 z-20 h-1/2 overflow-hidden border-t border-white/15 shadow-[0_14px_26px_rgba(0,0,0,0.35)] ${surfaceBottomClass}`}
            style={{ borderBottomLeftRadius: '22px', borderBottomRightRadius: '22px' }}
          >
            {renderGlyph(value, 'bottom')}
          </div>
        ) : null}

        {/* Split Hinge Line */}
        <div
          className={`pointer-events-none absolute inset-x-0 top-1/2 z-30 h-[2px] -translate-y-1/2 ${
            lightMode ? 'bg-black/15' : 'bg-black/95'
          }`}
        />

        {label ? (
          <span
            className="absolute right-3 bottom-2 z-30 font-mono text-[10px] font-semibold tracking-[0.2em] uppercase"
            style={badgeColorStyle}
          >
            {label}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function MechanicalFlipClock({
  compact = false,
  styleOverride,
}: MechanicalFlipClockProps) {
  const storeFlipStyle = useDeskDisplayStore((s) => s.flipStyle);
  const use24HourClock = useDeskDisplayStore((s) => s.use24HourClock);
  const standbyColorMode = useDeskDisplayStore((s) => s.standbyColorMode);
  const oledNightMode = useDeskDisplayStore((s) => s.oledNightMode);
  const testFlipSignal = useDeskDisplayStore((s) => s.testFlipSignal);
  const colorMode = useThemeStore((s) => s.colorMode);

  const flipStyle = styleOverride ?? storeFlipStyle;
  const monochrome = standbyColorMode === 'monochrome';
  const nightRed = oledNightMode;
  const lightMode = colorMode === 'light' && !nightRed && !monochrome;

  const pomoMode = usePomodoroStore((s) => s.mode);
  const pomoRunning = usePomodoroStore((s) => s.isRunning);
  const pomoSeconds = usePomodoroStore((s) => s.timeLeftSec);
  const togglePomo = usePomodoroStore((s) => s.toggleRun);
  const resetPomo = usePomodoroStore((s) => s.reset);

  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const rawHours = now.getHours();
  const displayHours = use24HourClock ? rawHours : rawHours % 12 || 12;
  const amPm = rawHours >= 12 ? 'PM' : 'AM';
  const hh = String(displayHours).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');

  const pomoM = String(Math.floor(pomoSeconds / 60)).padStart(2, '0');
  const pomoS = String(pomoSeconds % 60).padStart(2, '0');

  const secondAngle = now.getSeconds() * 6;
  const minuteAngle = now.getMinutes() * 6 + now.getSeconds() * 0.1;
  const hourAngle = (rawHours % 12) * 30 + now.getMinutes() * 0.5;

  const inkColor = nightRed
    ? '#F87171'
    : monochrome
      ? lightMode
        ? '#111114'
        : '#FFFFFF'
      : lightMode
        ? 'var(--text-primary)'
        : '#FFFFFF';

  const accentColor = nightRed
    ? '#EF4444'
    : monochrome
      ? lightMode
        ? '#111114'
        : '#FFFFFF'
      : 'var(--accent-primary)';

  return (
    <div
      data-testid="mechanical-flip-clock"
      className={`flex w-full flex-col items-center justify-center ${compact ? 'p-2' : 'px-4 py-2'}`}
    >
      {/* 1. Mechanical 3D Flip */}
      {flipStyle === 'flip' ? (
        <div className="flex items-center gap-3 sm:gap-5">
          <SplitFlapCard
            value={hh}
            label={!use24HourClock ? amPm : undefined}
            compact={compact}
            monochrome={monochrome}
            nightRed={nightRed}
            lightMode={lightMode}
            testFlipSignal={testFlipSignal}
          />
          <div className="flex flex-col gap-3">
            <span
              className="h-2.5 w-2.5 rounded-full opacity-75"
              style={{ backgroundColor: accentColor }}
            />
            <span
              className="h-2.5 w-2.5 rounded-full opacity-75"
              style={{ backgroundColor: accentColor }}
            />
          </div>
          <SplitFlapCard
            value={mm}
            label={ss}
            compact={compact}
            monochrome={monochrome}
            nightRed={nightRed}
            lightMode={lightMode}
            testFlipSignal={testFlipSignal}
          />
        </div>
      ) : null}

      {/* 2. Minimal SF Digital */}
      {flipStyle === 'digital' ? (
        <div className="flex flex-col items-center text-center">
          <div
            data-testid="standby-digital-readout"
            className="font-sans font-bold tracking-[-0.04em] tabular-nums leading-none"
            style={{
              fontSize: 'clamp(4.5rem, 19vw, 12.5rem)',
              color: inkColor,
            }}
          >
            {hh}
            <span style={{ color: accentColor }} className="opacity-85">
              :
            </span>
            {mm}
          </div>
          {!use24HourClock ? (
            <span
              className="mt-2 font-mono text-xs font-semibold tracking-[0.25em] uppercase opacity-75"
              style={{ color: accentColor }}
            >
              {amPm} · {ss}s
            </span>
          ) : null}
        </div>
      ) : null}

      {/* 3. Precision Analog */}
      {flipStyle === 'analog' ? (
        <div
          data-testid="standby-analog-dial"
          className={`relative flex h-56 w-56 items-center justify-center rounded-full border-2 sm:h-72 sm:w-72 lg:h-80 lg:w-80 ${
            lightMode
              ? 'border-black/15 bg-black/[0.03]'
              : 'border-white/15 bg-white/[0.03]'
          }`}
        >
          {Array.from({ length: 12 }, (_, idx) => (
            <div
              key={idx}
              className="absolute inset-3 flex justify-center"
              style={{ transform: `rotate(${idx * 30}deg)` }}
            >
              <span
                className={`rounded-full ${
                  idx % 3 === 0 ? 'h-3.5 w-1' : 'h-2 w-0.5 opacity-45'
                }`}
                style={{ backgroundColor: inkColor }}
              />
            </div>
          ))}
          <div
            className="absolute bottom-1/2 left-1/2 h-16 w-1.5 origin-bottom -translate-x-1/2 rounded-full sm:h-20 lg:h-24"
            style={{
              backgroundColor: inkColor,
              transform: `translateX(-50%) rotate(${hourAngle}deg)`,
            }}
          />
          <div
            className="absolute bottom-1/2 left-1/2 h-24 w-1 origin-bottom -translate-x-1/2 rounded-full opacity-90 sm:h-28 lg:h-32"
            style={{
              backgroundColor: inkColor,
              transform: `translateX(-50%) rotate(${minuteAngle}deg)`,
            }}
          />
          <div
            className="absolute bottom-1/2 left-1/2 h-24 w-[2px] origin-bottom -translate-x-1/2 rounded-full sm:h-30 lg:h-34"
            style={{
              backgroundColor: accentColor,
              transform: `translateX(-50%) rotate(${secondAngle}deg)`,
            }}
          />
          <div
            className="z-10 h-3 w-3 rounded-full"
            style={{ backgroundColor: accentColor }}
          />
        </div>
      ) : null}

      {/* 4. Focus Timer */}
      {flipStyle === 'pomodoro' ? (
        <div
          data-testid="standby-focus-timer"
          className="flex flex-col items-center gap-4 text-center"
        >
          <span
            className="font-mono text-[11px] font-semibold tracking-[0.26em] uppercase opacity-75"
            style={{ color: accentColor }}
          >
            Focus · {pomoMode}
          </span>
          <div
            className="font-sans font-bold tracking-[-0.04em] tabular-nums leading-none"
            style={{
              fontSize: 'clamp(4.25rem, 18vw, 11rem)',
              color: inkColor,
            }}
          >
            {pomoM}:{pomoS}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="standby-focus-toggle-btn"
              onClick={togglePomo}
              style={{
                borderColor: nightRed
                  ? 'rgba(248,113,113,0.35)'
                  : lightMode
                    ? 'rgba(0,0,0,0.14)'
                    : 'rgba(255,255,255,0.16)',
                color: inkColor,
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border bg-white/[0.06] px-4 text-xs font-semibold backdrop-blur-md transition hover:bg-white/[0.12] active:scale-95"
            >
              {pomoRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Start Focus</span>
                </>
              )}
            </button>
            <button
              type="button"
              data-testid="standby-focus-reset-btn"
              onClick={resetPomo}
              aria-label="Reset timer"
              title="Reset"
              style={{
                borderColor: nightRed
                  ? 'rgba(248,113,113,0.3)'
                  : lightMode
                    ? 'rgba(0,0,0,0.14)'
                    : 'rgba(255,255,255,0.14)',
                color: inkColor,
              }}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border bg-white/[0.04] opacity-75 transition hover:opacity-100 active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
