import { useEffect, useState } from 'react';

interface BatteryManagerLike extends EventTarget {
  charging: boolean;
  level: number;
  addEventListener: (type: 'chargingchange' | 'levelchange', listener: () => void) => void;
  removeEventListener: (type: 'chargingchange' | 'levelchange', listener: () => void) => void;
}

export interface DeviceBatteryState {
  supported: boolean;
  levelPct: number | null;
  charging: boolean;
}

/**
 * Reads live device battery percentage and charging state via the browser
 * Battery Status API (`navigator.getBattery()`). Returns `{ supported: false, levelPct: null, charging: false }`
 * cleanly on browsers that do not expose battery telemetry (never fakes values).
 */
export function useDeviceBattery(): DeviceBatteryState {
  const [state, setState] = useState<DeviceBatteryState>({
    supported: false,
    levelPct: null,
    charging: false,
  });

  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<BatteryManagerLike>;
    };
    if (typeof nav.getBattery !== 'function') {
      return;
    }

    let disposed = false;
    let manager: BatteryManagerLike | null = null;

    const sync = () => {
      if (!manager || disposed) return;
      const pct = Math.max(0, Math.min(100, Math.round(manager.level * 100)));
      setState({
        supported: true,
        levelPct: pct,
        charging: Boolean(manager.charging),
      });
    };

    nav
      .getBattery()
      .then((bat) => {
        if (disposed) return;
        manager = bat;
        sync();
        bat.addEventListener('levelchange', sync);
        bat.addEventListener('chargingchange', sync);
      })
      .catch(() => {
        // Leave unsupported cleanly if blocked by browser policy
      });

    return () => {
      disposed = true;
      if (manager) {
        manager.removeEventListener('levelchange', sync);
        manager.removeEventListener('chargingchange', sync);
      }
    };
  }, []);

  return state;
}
