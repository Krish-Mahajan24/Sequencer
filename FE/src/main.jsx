import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/style.css';
import './styles/about.css';
import './styles/auth.css';
import './styles/profile.css';
import './styles/library.css';
import './styles/sequence.css';
import './styles/privacy.css';
import App from './App';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
