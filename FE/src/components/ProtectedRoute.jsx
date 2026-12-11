import { Navigate, useLocation } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { resolveRoutePath } from '../hooks/usePageSetup';
import { SequencerAPI } from '../services/api';

export default function ProtectedRoute({ nextPage, children }) {
  const { session, ready } = useStore();
  const location = useLocation();

  if (!session || !SequencerAPI.getToken()) {
    const authPath = resolveRoutePath('auth.html', location.pathname);
    const target = nextPage ? `${authPath}?next=${encodeURIComponent(nextPage)}` : authPath;
    return <Navigate to={target} replace />;
  }

  if (!ready) {
    return (
      <main role="status" aria-live="polite" style={{ padding: '3rem', textAlign: 'center' }}>
        Loading your library…
      </main>
    );
  }

  return children;
}
