import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { SequencerAPI } from '../services/api';

const SESSION_KEY = 'sequencer_current_user_v1';
const RESOURCES = ['library', 'playlists', 'sequences', 'history'];

const StoreContext = createContext(null);

function readSessionStorage() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
  } catch {
    return null;
  }
}

function keyFor(name, userId) {
  return `sequencer_${name}_${userId || 'guest'}`;
}

function readResource(name, userId, fallback) {
  try {
    const raw = localStorage.getItem(keyFor(name, userId));
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function StoreProvider({ children }) {
  const [session, setSession] = useState(() => readSessionStorage());
  const [ready, setReady] = useState(false);
  const [syncVersion, setSyncVersion] = useState(0);
  const [dbStatus, setDbStatus] = useState(null); // { message, failed }
  const queuesRef = useRef(new Map());
  const readyPromiseRef = useRef(null);

  const userId = session?.id || 'guest';

  const get = useCallback(
    (name, fallback) => readResource(name, session?.id || 'guest', fallback),
    [session?.id]
  );

  const syncWithCloud = useCallback(async () => {
    const currentSession = readSessionStorage();
    const uid = currentSession?.id || 'guest';
    const result = await SequencerAPI.auth.getMe();
    const updatedUser = { ...result.user, signedInAt: currentSession?.signedInAt };
    localStorage.setItem(SESSION_KEY, JSON.stringify(updatedUser));
    setSession(updatedUser);

    for (const name of RESOURCES) {
      const pendingKey = keyFor('pending_' + name, result.user.id || uid);
      const pending = localStorage.getItem(pendingKey);
      if (pending !== null) {
        await SequencerAPI.syncToCloud(name, JSON.parse(pending));
        if (localStorage.getItem(pendingKey) === pending) {
          localStorage.removeItem(pendingKey);
        }
      }
    }

    const data = await SequencerAPI.pullFromCloud();
    for (const name of RESOURCES) {
      localStorage.setItem(keyFor(name, result.user.id), JSON.stringify(data[name]));
    }
    setSyncVersion((v) => v + 1);
    return updatedUser;
  }, []);

  const initializeStore = useCallback(async () => {
    const current = readSessionStorage();
    if (!current || !SequencerAPI.getToken()) {
      setReady(true);
      return false;
    }
    try {
      await syncWithCloud();
      setReady(true);
      return true;
    } catch (error) {
      if (error.status === 401) {
        SequencerAPI.auth.logout();
        localStorage.removeItem(SESSION_KEY);
        setSession(null);
      }
      setDbStatus({
        message: 'Unable to load your database data. ' + (error.data?.message || error.message) + ' Reload to retry.',
        failed: true,
      });
      setReady(true);
      return false;
    }
  }, [syncWithCloud]);

  useEffect(() => {
    readyPromiseRef.current = initializeStore();
  }, [initializeStore]);

  useEffect(() => {
    const handleBeforeUnload = (event) => {
      const uid = readSessionStorage()?.id || 'guest';
      if (RESOURCES.some((name) => localStorage.getItem(keyFor('pending_' + name, uid)))) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const set = useCallback(
    (name, value, syncCloud = true) => {
      const uid = readSessionStorage()?.id || 'guest';
      localStorage.setItem(keyFor(name, uid), JSON.stringify(value));
      setSyncVersion((v) => v + 1);

      if (syncCloud && RESOURCES.includes(name)) {
        const pendingKey = keyFor('pending_' + name, uid);
        const snapshot = JSON.stringify(value);
        localStorage.setItem(pendingKey, snapshot);
        setDbStatus({ message: 'Saving…', failed: false });

        const prevTask = queuesRef.current.get(name) || Promise.resolve();
        const task = prevTask
          .catch(() => {})
          .then(async () => {
            if (readyPromiseRef.current) await readyPromiseRef.current;
            await SequencerAPI.syncToCloud(name, JSON.parse(snapshot));
            if (localStorage.getItem(pendingKey) === snapshot) {
              localStorage.removeItem(pendingKey);
            }
          });
        queuesRef.current.set(name, task);

        task
          .then(() => {
            if (!RESOURCES.some((r) => localStorage.getItem(keyFor('pending_' + r, uid)))) {
              setDbStatus({ message: 'Saved to database', failed: false });
            }
          })
          .catch((error) => {
            setDbStatus({
              message: 'Not saved to database. ' + error.message + ' Your changes are kept on this device for retry.',
              failed: true,
            });
          });
      }
      return value;
    },
    []
  );

  const completeAuth = useCallback(
    (user) => {
      const sessionObj = { ...user, signedInAt: new Date().toISOString() };
      localStorage.setItem(SESSION_KEY, JSON.stringify(sessionObj));
      setSession(sessionObj);
      setReady(false);
      setDbStatus(null);
      // Authentication is complete. Let the caller navigate immediately while
      // protected pages and queued writes wait for the initial library sync.
      readyPromiseRef.current = syncWithCloud()
        .catch((error) => {
          setDbStatus({
            message: 'Signed in, but unable to load your saved music. ' + error.message + ' Reload to retry.',
            failed: true,
          });
        })
        .finally(() => setReady(true));
    },
    [syncWithCloud]
  );

  const updateSessionUser = useCallback((user) => {
    const existing = readSessionStorage();
    const updated = {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      signedInAt: existing?.signedInAt || new Date().toISOString(),
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
    setSession(updated);
  }, []);

  const logout = useCallback(() => {
    SequencerAPI.auth.logout();
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setDbStatus(null);
  }, []);

  const deleteLocalAccountData = useCallback((uid) => {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith('sequencer_') && k.endsWith('_' + uid)) {
        localStorage.removeItem(k);
      }
    }
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setDbStatus(null);
  }, []);

  const recordPlayHistory = useCallback(
    (track) => {
      if (!track) return;
      const history = get('history', []);
      const entry = {
        id: track.id,
        title: track.title || 'Unknown track',
        artist: track.artist || 'Unknown artist',
        artwork: track.artwork || '',
        playedAt: new Date().toISOString(),
      };
      const filtered = Array.isArray(history)
        ? history.filter(
            (item) =>
              !(
                String(item.id) === String(entry.id) &&
                Date.now() - new Date(item.playedAt || 0).getTime() < 60000
              )
          )
        : [];
      set('history', [entry, ...filtered].slice(0, 100));
    },
    [get, set]
  );

  return (
    <StoreContext.Provider
      value={{
        session,
        userId,
        ready,
        syncVersion,
        get,
        set,
        key: (name) => keyFor(name, userId),
        syncWithCloud,
        completeAuth,
        updateSessionUser,
        logout,
        deleteLocalAccountData,
        recordPlayHistory,
      }}
    >
      {children}
      {dbStatus && (
        <div
          id="databaseStatus"
          role="status"
          style={{
            position: 'fixed',
            bottom: '16px',
            left: '16px',
            zIndex: 10000,
            maxWidth: '420px',
            padding: '12px 18px',
            borderRadius: '10px',
            background: '#21141b',
            color: '#fff',
            font: '14px system-ui',
            boxShadow: '0 4px 20px #0006',
            border: dbStatus.failed ? '1px solid #ff3d81' : '1px solid #555',
          }}
        >
          {dbStatus.message}
        </div>
      )}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
