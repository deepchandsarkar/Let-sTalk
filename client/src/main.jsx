import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { ChatProvider } from './chat.jsx';
import { CallProvider } from './call.jsx';
import { SettingsProvider } from './settings.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <SettingsProvider>
        <ChatProvider>
          <CallProvider>
            <App />
          </CallProvider>
        </ChatProvider>
      </SettingsProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
