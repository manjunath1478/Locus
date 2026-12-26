import { useState, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, Layers } from 'lucide-react';
import { useDeskDisplayStore } from '@/stores/useDeskDisplayStore';
import { StandbyExam } from '@/components/countdowns/ExamCountdownCard';
import { HabitStamp } from '@/components/habits/HabitStamp';
import { StudyQuote } from '@/components/quotes/StudyQuote';
import { TimeBlocks } from '@/components/schedule/TimeBlocks';
import { DailyConceptWidget } from './DailyConceptWidget';
import { WebShortcutsWidget } from './WebShortcutsWidget';
const cards = {
  'Exam countdown': StandbyExam,
  'Daily concept': DailyConceptWidget,
  'Habit stamp': HabitStamp,
  'Web shortcuts': WebShortcutsWidget,
  'Daily quote': StudyQuote,
  Timeline: TimeBlocks,
};
type Card = keyof typeof cards;
const options = Object.keys(cards) as Card[];
function load(key: string): Card[] {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (
      Array.isArray(list) &&
      list.length >= 2 &&
      list.length <= 4 &&
      new Set(list).size === list.length &&
      list.every((c) => typeof c === 'string' && Object.hasOwn(cards, c))
    )
      return list;
  } catch {}
  return options.slice(0, 4);
}
export function SmartWidgetStack({ id, now }: { id: string; now: Date }) {
  const key = 'locus_smart_stack_v1_' + id;
  const [list, setList] = useState(() => load(key));
  const [index, setIndex] = useState(0);
  const [edit, setEdit] = useState(false);
  const peek = useDeskDisplayStore((s) => s.smartStackPeekCards);
  const last = useRef(0),
    touch = useRef([0, 0]);
  const reduced = useReducedMotion();
  const [direction, setDirection] = useState(1);
  function move(delta: number) {
    setDirection(Math.sign(delta));
    setIndex((i) => (i + delta + list.length) % list.length);
  }
  const Active = cards[list[index]];
  return (
    <section className="study-ui study-face">
      {edit ? (
        <div className="space-y-2">
          <h3>Choose 2–4 cards</h3>
          <div className="grid grid-cols-2 gap-1">
            {options.map((c) => {
              const has = list.includes(c);
              return (
                <button
                  key={c}
                  aria-pressed={has}
                  disabled={has ? list.length <= 2 : list.length >= 4}
                  className="disabled:opacity-60"
                  onClick={() => {
                    const next = has ? list.filter((v) => v !== c) : [...list, c];
                    setIndex(0);
                    setList(next);
                    try {
                      localStorage.setItem(key, JSON.stringify(next));
                    } catch {}
                  }}
                >
                  {c}
                </button>
              );
            })}
          </div>
          <button onClick={() => setEdit(false)}>Done</button>
        </div>
      ) : (
        <>
          <div
            className="relative flex flex-1 flex-col overflow-hidden"
            onWheel={(e) => {
              const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
              if (Math.abs(delta) > 18 && Date.now() - last.current > 480) {
                last.current = Date.now();
                move(Math.sign(delta));
              }
            }}
            onTouchStart={(e) => {
              touch.current = [e.touches[0].clientX, e.touches[0].clientY];
            }}
            onTouchEnd={(e) => {
              const t = e.changedTouches[0],
                dx = touch.current[0] - t.clientX;
              if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(touch.current[1] - t.clientY))
                move(Math.sign(dx));
            }}
          >
            {peek && (
              <div
                data-testid="stack-peek"
                className="mx-4 h-3 rounded-t-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)]"
              />
            )}
            <motion.div
              className="flex-1"
              key={list[index]}
              initial={reduced ? false : { opacity: 0, x: direction * 22 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.2 }}
            >
              <Active now={now} />
            </motion.div>
          </div>
          <div className="flex flex-wrap justify-center">
            <button aria-label="Previous card" onClick={() => move(-1)}>
              <ChevronLeft size={16} />
            </button>
            {list.map((name, i) => (
              <button
                key={name}
                aria-label={name}
                aria-current={i === index}
                onClick={() => move(i - index)}
              >
                <span
                  className={
                    'mx-auto block h-2 rounded-full ' +
                    (i === index
                      ? 'w-4 bg-[var(--accent-primary)]'
                      : 'w-2 bg-[var(--text-muted)]')
                  }
                />
              </button>
            ))}
            <button aria-label="Next card" onClick={() => move(1)}>
              <ChevronRight size={16} />
            </button>
            <button aria-label="Configure stack" onClick={() => setEdit(true)}>
              <Layers size={16} />
            </button>
          </div>
        </>
      )}
    </section>
  );
}
