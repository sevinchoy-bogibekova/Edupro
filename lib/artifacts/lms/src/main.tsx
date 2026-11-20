import { createRoot } from 'react-dom/client';

import App from './App';

import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// PWA: service worker faqat production build'da ro'yxatga olinadi (dev'da kesh muammosi bo'lmasin).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .catch(() => {
        // SW ro'yxatga olinmasa ilova baribir ishlaydi — xatoni yutamiz.
      });
  });
}
