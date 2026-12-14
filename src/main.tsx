import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { APP_NAME } from './config/app';
import { initAuth } from './data/auth';
import { applyTheme } from './data/profiles';
import { App } from './App';
import { applyLang } from './i18n';
import '@fontsource-variable/archivo/standard.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-500.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-600.css';
import '@fontsource/ibm-plex-sans-arabic/arabic-700.css';
import './styles.css';

document.title = APP_NAME;
applyTheme();
applyLang();
initAuth();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
