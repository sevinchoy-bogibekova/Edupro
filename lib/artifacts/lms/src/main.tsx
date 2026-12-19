import { createRoot } from 'react-dom/client';

import App from './App';

import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// PWA: service worker faqat production build'da ro'yxatga olinadi (dev'da kesh muammosi bo'lmasin).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Yangi versiya chiqib, eski service worker almashtirilsa — sahifani
  // bir marta yangilaymiz, shunda foydalanuvchi eski keshlangan UI'da qolmaydi.
  let refreshing = false;
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' })
      .then((registration) => registration.update().catch(() => undefined))
      .catch(() => {
        // SW ro'yxatga olinmasa ilova baribir ishlaydi — xatoni yutamiz.
      });
  });
}
