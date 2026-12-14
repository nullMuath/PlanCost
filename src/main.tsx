import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { APP_NAME } from './config/app';
import { initAuth } from './data/auth';
import { applyTheme } from './data/profiles';
import { App } from './App';
import '@fontsource-variable/archivo/standard.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import './styles.css';

document.title = APP_NAME;
applyTheme();
initAuth();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
