
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
import SharedView from './SharedView.tsx';
import { readShareToken } from './utils/shareLink.ts';
import { ToastProvider } from './contexts/ToastContext.tsx';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const Root: React.FC = () => {
  const [shareToken, setShareToken] = React.useState(() => readShareToken(window.location.hash));

  React.useEffect(() => {
    const onHashChange = () => setShareToken(readShareToken(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  if (!shareToken) return <App />;
  return (
    <SharedView
      token={shareToken}
      onStart={() => {
        window.history.replaceState(null, '', '/');
        setShareToken(null);
      }}
    />
  );
};

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ToastProvider>
      <Root />
    </ToastProvider>
  </React.StrictMode>
);
