import { useCallback, useEffect, useRef, useState } from 'react';

export function useRafStreamBuffer() {
  const [streamingContent, setStreamingContent] = useState('');
  const [streamingThinking, setStreamingThinking] = useState('');
  const contentRef = useRef('');
  const thinkingRef = useRef('');
  const rafRef = useRef<number | null>(null);

  const flush = useCallback(() => {
    rafRef.current = null;
    setStreamingContent(contentRef.current);
    setStreamingThinking(thinkingRef.current);
  }, []);

  const scheduleFlush = useCallback(() => {
    if (rafRef.current !== null) return;
    if (typeof requestAnimationFrame === 'function') {
      rafRef.current = requestAnimationFrame(flush);
    } else {
      flush();
    }
  }, [flush]);

  const appendContent = useCallback(
    (token: string) => {
      contentRef.current += token;
      scheduleFlush();
    },
    [scheduleFlush],
  );

  const appendThinking = useCallback(
    (token: string) => {
      thinkingRef.current += token;
      scheduleFlush();
    },
    [scheduleFlush],
  );

  const reset = useCallback(() => {
    if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    contentRef.current = '';
    thinkingRef.current = '';
    setStreamingContent('');
    setStreamingThinking('');
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  return {
    streamingContent,
    streamingThinking,
    appendContent,
    appendThinking,
    reset,
  };
}
