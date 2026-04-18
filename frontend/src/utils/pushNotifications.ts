const apiBaseUrl = import.meta.env.DEV
  ? ''
  : (
      import.meta.env.VITE_API_URL ||
      window.location.origin ||
      ''
    ).replace(/\/$/, '');

let pushRegistrationPromise: Promise<boolean> | null = null;

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

async function parseJsonSafely(response: Response) {
  const rawText = await response.text();

  try {
    return rawText ? JSON.parse(rawText) : {};
  } catch (error) {
    console.error('Push debug: failed to parse JSON response', { rawText, error });
    return {};
  }
}

function serializeSubscription(subscription: PushSubscription) {
  const serialized =
    typeof subscription.toJSON === 'function'
      ? subscription.toJSON()
      : JSON.parse(JSON.stringify(subscription));

  return {
    endpoint: serialized.endpoint,
    expirationTime: serialized.expirationTime ?? null,
    keys: {
      p256dh: serialized.keys?.p256dh || '',
      auth: serialized.keys?.auth || '',
    },
  };
}

function getDeviceType() {
  const userAgent = navigator.userAgent.toLowerCase();
  if (/android|iphone|ipad|ipod|mobile/.test(userAgent)) {
    return 'mobile';
  }
  if (/tablet/.test(userAgent)) {
    return 'tablet';
  }
  return 'desktop';
}

function getStoredUserId() {
  const rawUserId = localStorage.getItem('userId');
  if (!rawUserId || rawUserId === 'undefined' || rawUserId === 'null') {
    return 'guest';
  }
  return rawUserId;
}

export async function ensurePushRegistered(requestPermission: boolean) {
  if (pushRegistrationPromise) {
    return pushRegistrationPromise;
  }

  pushRegistrationPromise = (async () => {
    try {
      if (
        !window.isSecureContext ||
        !('Notification' in window) ||
        !('serviceWorker' in navigator) ||
        !('PushManager' in window) ||
        !apiBaseUrl
      ) {
        console.log('Push debug: prerequisites missing', {
          isSecureContext: window.isSecureContext,
          hasNotification: 'Notification' in window,
          hasServiceWorker: 'serviceWorker' in navigator,
          hasPushManager: 'PushManager' in window,
          apiBaseUrl,
        });
        return false;
      }

      let permission = Notification.permission;
      console.log('Push debug: current notification permission', permission);

      if (permission === 'default' && requestPermission) {
        permission = await Notification.requestPermission();
        console.log('Push debug: notification permission after request', permission);
      }

      if (permission !== 'granted') {
        console.log('Push debug: notification permission not granted');
        return false;
      }

      const tenentId = localStorage.getItem('tenentid') || '';
      const userId = getStoredUserId();
      if (!tenentId) {
        return false;
      }

      const existingRegistration = await navigator.serviceWorker.getRegistration();
      const registration =
        existingRegistration || (await navigator.serviceWorker.register('/sw.js'));
      await navigator.serviceWorker.ready;
      console.log('Push debug: service worker ready', registration);

      const keyResponse = await fetch(`${apiBaseUrl}/api/webpushroute/public-key`);
      const keyData = await parseJsonSafely(keyResponse);
      console.log('Push debug: public key response', keyData);

      if (!keyResponse.ok) {
        throw new Error(`Failed to load public key: ${keyResponse.status}`);
      }

      if (!keyData?.configured || !keyData?.publicKey) {
        console.log('Push debug: web push not configured on backend');
        return false;
      }

      const deviceType = getDeviceType();
      let subscription = await registration.pushManager.getSubscription();
      console.log('Push debug: existing subscription', subscription);
      const createdNewSubscription = !subscription;

      if (subscription && deviceType === 'mobile') {
        console.log('Push debug: forcing mobile re-subscribe');
        await subscription.unsubscribe();
        subscription = null;
      }

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyData.publicKey),
        });
        console.log('Push debug: created subscription', subscription);
      }

      const subscriptionPayload = serializeSubscription(subscription);

      const subscribeResponse = await fetch(`${apiBaseUrl}/api/webpushroute/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...subscriptionPayload,
          userId,
          device: deviceType,
          tenentId,
        }),
      });
      const subscribeData = await parseJsonSafely(subscribeResponse);

      if (!subscribeResponse.ok) {
        throw new Error(`Failed to save subscription: ${subscribeResponse.status}`);
      }

      console.log('Push debug: subscribe API response', subscribeData);

      if (createdNewSubscription) {
        const testResponse = await fetch(`${apiBaseUrl}/api/webpushroute/test-subscription`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(subscriptionPayload),
        });
        const testData = await parseJsonSafely(testResponse);
        console.log('Push debug: test notification response', testData);
      }

      return true;
    } catch (error) {
      console.error('Push registration failed:', error);
      return false;
    } finally {
      pushRegistrationPromise = null;
    }
  })();

  return pushRegistrationPromise;
}

