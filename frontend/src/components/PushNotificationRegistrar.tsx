import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ensurePushRegistered } from '../utils/pushNotifications';

export default function PushNotificationRegistrar() {
  const location = useLocation();

  useEffect(() => {
    const hasTenant = Boolean(localStorage.getItem('tenentid'));
    ensurePushRegistered(hasTenant);
  }, [location.pathname]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) {
      return undefined;
    }

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      console.log('Foreground message:', event.data);
      if (event.data?.body) {
        alert(event.data.body);
      }
    };

    navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);

    return () => {
      navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
    };
  }, []);

  return null;
}

