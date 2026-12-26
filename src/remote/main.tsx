import React from 'react';
import { createRoot } from 'react-dom/client';
import { RemoteApp } from './RemoteApp';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import '../core/styles/globals.css';
import '../core/styles/fonts';
import '../core/i18n';

const container = document.getElementById('remote-root');
const root = createRoot(container!);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <RemoteApp />
    </ErrorBoundary>
  </React.StrictMode>
);
