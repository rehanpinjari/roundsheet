import '@fontsource-variable/hanken-grotesk';
import { createRoot } from 'react-dom/client';
import '@/components/lime/styles.css';
import { LimePortalProvider } from '@/lib/lime/portal';
import { App } from './app/App';

createRoot(document.getElementById('root')!).render(
  <LimePortalProvider>
    <App />
  </LimePortalProvider>,
);
