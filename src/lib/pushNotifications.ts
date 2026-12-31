/** Native Android/iOS FCM Push Notification registration + deep-link tap handling. */
import { Capacitor } from '@capacitor/core';
import { API_BASE, getSession } from './backend';

declare const __HAS_GOOGLE_SERVICES__: boolean;

let initialized = false;
let latestToken: string | null = null;

async function syncTokenToBackend(fcmToken: string) {
  const session = getSession();
  if (!session?.token || !fcmToken) return;
  try {
    await fetch(`${API_BASE}/auth/me/push-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({
        token: fcmToken,
        platform: Capacitor.getPlatform(),
      }),
    });
  } catch {
    // ignore transient offline errors; next launch will sync
  }
}

export async function initNativePushNotifications(
  onForegroundNotice?: (title: string, body: string) => void
): Promise<void> {
  // Never invoke PushNotifications.register() without google-services.json — Firebase throws a fatal native IllegalStateException.
  if (!Capacitor.isNativePlatform() || typeof __HAS_GOOGLE_SERVICES__ === 'undefined' || !__HAS_GOOGLE_SERVICES__) return;
  if (latestToken) {
    await syncTokenToBackend(latestToken);
  }
  if (initialized) return;
  initialized = true;

  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');

    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt') {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== 'granted') return;

    await PushNotifications.createChannel?.({
      id: 'urban_crave_orders',
      name: 'Orders & Offers',
      description: 'Live order updates, table assignments, and exclusive cafe offers',
      importance: 5,
      visibility: 1,
      vibration: true,
    }).catch(() => undefined);

    await PushNotifications.addListener('registration', (tok) => {
      if (tok?.value) {
        latestToken = tok.value;
        void syncTokenToBackend(tok.value);
      }
    });

    await PushNotifications.addListener('pushNotificationReceived', (notif) => {
      const title = notif.title || 'Urban Crave';
      const body = notif.body || '';
      if (body && onForegroundNotice) {
        onForegroundNotice(title, body);
      }
    });

    await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      const link = action.notification?.data?.deep_link;
      if (typeof link === 'string' && link.startsWith('#/')) {
        window.location.hash = link;
      }
    });

    await PushNotifications.register();
  } catch (err) {
    console.warn('Native push setup skipped:', err);
  }
}
