import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { isUuidString } from '@/lib/qaRules';
import { pushSmartToast } from '@/components/ui/SmartToast';

export type NotificationPermissionStatus =
  | NotificationPermission
  | 'unsupported';

export interface NotificationEnvInfo {
  supported: boolean;
  permission: NotificationPermissionStatus;
  pushSupported: boolean;
  isIosSafari: boolean;
  isStandalone: boolean;
  needsIosHomeScreenInstall: boolean;
}

export function getNotificationEnvInfo(): NotificationEnvInfo {
  if (typeof window === 'undefined') {
    return {
      supported: false,
      permission: 'unsupported',
      pushSupported: false,
      isIosSafari: false,
      isStandalone: false,
      needsIosHomeScreenInstall: false,
    };
  }

  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
  const isIosSafari = isIos && isSafari;
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const supported = 'Notification' in window;
  const permission: NotificationPermissionStatus = supported
    ? Notification.permission
    : 'unsupported';
  const pushSupported =
    supported && 'serviceWorker' in navigator && 'PushManager' in window;

  return {
    supported,
    permission,
    pushSupported,
    isIosSafari,
    isStandalone,
    needsIosHomeScreenInstall: isIosSafari && !isStandalone,
  };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function requestNotificationPermission(): Promise<NotificationPermissionStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showLocalNotification(
  title: string,
  options: {
    body?: string;
    url?: string;
    tag?: string;
  } = {},
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const payload: NotificationOptions = {
    body: options.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: options.tag ?? 'locus-alert',
    data: { url: options.url ?? '/' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, payload);
        return true;
      }
    }
    new Notification(title, payload);
    return true;
  } catch {
    return false;
  }
}

export async function subscribeToBackgroundPush(
  userId: string | null,
  isDemoMode: boolean,
): Promise<{ ok: boolean; reason?: string }> {
  const env = getNotificationEnvInfo();
  if (!env.supported) {
    return { ok: false, reason: 'This browser does not support notifications.' };
  }

  const perm = await requestNotificationPermission();
  if (perm !== 'granted') {
    return {
      ok: false,
      reason: 'Notifications are blocked in your browser settings.',
    };
  }

  // Register Web Push subscription when a public application key is configured
  const publicKey = (
    import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY as string | undefined
  )?.trim();

  if (
    publicKey &&
    env.pushSupported &&
    isSupabaseConfigured &&
    userId &&
    !isDemoMode
  ) {
    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }
      const json = sub.toJSON();
      if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
        await supabase.from('push_subscriptions').upsert(
          {
            user_id: userId,
            endpoint: json.endpoint,
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
            user_agent: navigator.userAgent.slice(0, 200),
          },
          { onConflict: 'endpoint' },
        );
      }
    } catch {
      // Local notifications remain fully active even if background subscription cannot register
    }
  }

  return { ok: true };
}

export async function unsubscribeFromBackgroundPush(
  userId: string | null,
  isDemoMode: boolean,
): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe();
      if (isSupabaseConfigured && userId && !isDemoMode) {
        await supabase
          .from('push_subscriptions')
          .delete()
          .eq('user_id', userId)
          .eq('endpoint', endpoint);
      }
    }
  } catch {
    // Non-blocking cleanup
  }
}

export async function sendTestNotification(
  userId: string | null,
  isDemoMode: boolean,
): Promise<boolean> {
  const perm = await requestNotificationPermission();
  if (perm === 'granted') {
    const delivered = await showLocalNotification('LOCUS Focus Reminder', {
      body: 'Alerts are active! Your timer milestones and countdown reminders will appear here.',
      url: '/study',
      tag: 'locus-test',
    });

    // Also attempt background self-test delivery when signed in with cloud sync
    if (isSupabaseConfigured && userId && isUuidString(userId) && !isDemoMode) {
      try {
        await supabase.functions.invoke('send-push-reminders', {
          body: { testOnly: true },
        });
      } catch {
        // Local alert already succeeded
      }
    }

    if (delivered) {
      pushSmartToast('Test notification delivered', 'success');
      return true;
    }
  }

  pushSmartToast(
    'In-app alerts are active. Allow browser notifications to see desktop banners.',
    'info',
  );
  return false;
}
