import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import './styles.css';
import App from './App.jsx';
import { AuthProvider } from './features/auth/AuthContext.jsx';

// Pasang aplikasi React ke elemen #root pada index.html. #titik-masuk
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      {/* Bagikan sesi ke semua halaman di dalam router. #sesi */}
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
