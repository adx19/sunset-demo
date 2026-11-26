import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import flagsmith from '@flagsmith/flagsmith';
import { FlagsmithProvider } from '@flagsmith/flagsmith/react';
import { App } from './App';
import { getIdentity } from './lib/identity';
import './styles.css';

const env = import.meta.env;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FlagsmithProvider
      flagsmith={flagsmith}
      options={{
        environmentID: env.VITE_FLAGSMITH_ENVIRONMENT_KEY,
        api: env.VITE_FLAGSMITH_API_URL ?? 'http://localhost:8000/api/v1/',
        identity: getIdentity(),
        enableEvents: true,
        eventProcessorConfig: {
          eventsApiUrl: env.VITE_FLAGSMITH_EVENTS_URL ?? 'http://localhost:8000/api/',
        },
      }}
    >
      <App />
    </FlagsmithProvider>
  </StrictMode>,
);
