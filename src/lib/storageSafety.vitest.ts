import { describe, expect, it } from 'vitest';
import {
  classifyStorageError,
  safeLocalStorageRead,
  safeLocalStorageWrite,
} from '@/lib/storageSafety';

describe('storageSafety error classification and guarded I/O', () => {
  it('classifies QuotaExceededError into a clear recovery message', () => {
    const err = new Error('Storage quota exceeded');
    err.name = 'QuotaExceededError';
    const info = classifyStorageError(err);
    expect(info.ok).toBe(false);
    expect(info.quotaExceeded).toBe(true);
    expect(info.privateModeBlocked).toBe(false);
    expect(info.message).toContain('quota is full');
  });

  it('classifies SecurityError and InvalidStateError honestly', () => {
    const sec = new Error('Blocked');
    sec.name = 'SecurityError';
    const secInfo = classifyStorageError(sec);
    expect(secInfo.privateModeBlocked).toBe(true);
    expect(secInfo.quotaExceeded).toBe(false);

    const inv = new Error('Storage disabled');
    inv.name = 'InvalidStateError';
    expect(classifyStorageError(inv).privateModeBlocked).toBe(true);
  });

  it('returns structured ok/error results for safeLocalStorageWrite and safeLocalStorageRead', () => {
    const data = new Map<string, string>();
    const fakeStorage = {
      getItem(key: string) {
        return data.get(key) ?? null;
      },
      setItem(key: string, val: string) {
        if (val.length > 20) {
          const e = new Error('Quota');
          e.name = 'QuotaExceededError';
          throw e;
        }
        data.set(key, val);
      },
    };

    const okRes = safeLocalStorageWrite('k1', 'hello', fakeStorage);
    expect(okRes.ok).toBe(true);
    const readRes = safeLocalStorageRead('k1', fakeStorage);
    expect(readRes.ok).toBe(true);
    if (readRes.ok) {
      expect(readRes.value).toBe('hello');
    }

    const failRes = safeLocalStorageWrite(
      'k2',
      'this payload exceeds our simulated 20-byte storage quota',
      fakeStorage,
    );
    expect(failRes.ok).toBe(false);
    if (!failRes.ok) {
      expect(failRes.quotaExceeded).toBe(true);
    }
  });
});
