import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function safeJsonParse<T>(
  raw: string | null | undefined,
  fallback: T,
): T {
  if (!raw) {
    return fallback;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) {
    return '0:00';
  }

  const totalSeconds = Math.floor(sec);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const paddedSeconds = String(seconds).padStart(2, '0');
  if (hours > 0) {
    const paddedMinutes = String(minutes).padStart(2, '0');
    return `${hours}:${paddedMinutes}:${paddedSeconds}`;
  }

  return `${minutes}:${paddedSeconds}`;
}

export function formatRelativeTime(
  iso: string | Date,
  now: Date = new Date(),
): string {
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Unknown time';
  }

  const diffMs = now.getTime() - date.getTime();
  const absSeconds = Math.floor(Math.abs(diffMs) / 1000);
  const isFuture = diffMs < 0;

  if (absSeconds < 45) {
    return 'Just now';
  }

  const wrap = (value: number, unit: string): string =>
    isFuture ? `in ${value}${unit}` : `${value}${unit} ago`;

  const minutes = Math.floor(absSeconds / 60);
  if (minutes < 60) {
    return wrap(minutes, 'm');
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return wrap(hours, 'h');
  }

  const days = Math.floor(hours / 24);
  if (days < 7) {
    return wrap(days, 'd');
  }

  const weeks = Math.floor(days / 7);
  if (weeks < 5) {
    return wrap(weeks, 'w');
  }

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
