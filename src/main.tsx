import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { useStudioStore } from './store/useStudioStore';

// Render /ar in Arabic from the first frame (no English flash over the prerendered page)
if (window.location.pathname.startsWith('/ar')) {
  useStudioStore.setState({ uiLanguage: 'ar' });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
