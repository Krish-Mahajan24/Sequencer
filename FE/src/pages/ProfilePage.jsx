import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { useStore } from '../context/StoreContext';
import { resolveRoutePath, usePageSetup } from '../hooks/usePageSetup';
import { SequencerAPI } from '../services/api';
import { createProfileSvgAvatar } from '../utils/music';

function formatDate(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString([], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function ProfilePage() {
  usePageSetup({
    title: 'Profile — Sequencer',
    bodyClass: 'theme-main theme-profile',
  });

  const { session, get, set, updateSessionUser, logout, deleteLocalAccountData } = useStore();
  const location = useLocation();
  const navigate = useNavigate();

  const to = (target) => resolveRoutePath(target, location.pathname);

  const [firstName, setFirstName] = useState(session?.firstName || '');
  const [lastName, setLastName] = useState(session?.lastName || '');
  const [email, setEmail] = useState(session?.email || '');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [detailsMsg, setDetailsMsg] = useState({ text: '', type: '' });
  const [passwordMsg, setPasswordMsg] = useState({ text: '', type: '' });
  const [connectMsg, setConnectMsg] = useState({ text: '', type: '' });
  const [linkingProvider, setLinkingProvider] = useState(null);

  const timersRef = useRef({});

  useEffect(() => {
    setFirstName(session?.firstName || '');
    setLastName(session?.lastName || '');
    setEmail(session?.email || '');
  }, [session?.firstName, session?.lastName, session?.email]);

  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach((t) => clearTimeout(t));
    };
  }, []);

  const flashMessage = (setter, key, text, type) => {
    clearTimeout(timersRef.current[key]);
    setter({ text, type });
    timersRef.current[key] = setTimeout(() => {
      setter({ text: '', type: '' });
    }, 4500);
  };

  const tracks = get('library', []);
  const playlists = get('playlists', []);
  const history = get('history', []);

  const initials =
    ((session?.firstName || '')[0] || '').concat((session?.lastName || '')[0] || '').toUpperCase() ||
    'U';
  const displayName = `${session?.firstName || ''} ${session?.lastName || ''}`.trim() || 'User';

  const handleDetailsSubmit = async (e) => {
    e.preventDefault();
    const fn = firstName.trim();
    const ln = lastName.trim();
    const em = String(email || '').trim().toLowerCase();
    if (!fn || !ln) {
      flashMessage(setDetailsMsg, 'details', 'Please enter your first and last name.', 'error');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
      flashMessage(setDetailsMsg, 'details', 'Please enter a valid email address.', 'error');
      return;
    }
    try {
      const result = await SequencerAPI.auth.updateProfile({
        firstName: fn,
        lastName: ln,
        email: em,
      });
      updateSessionUser(result.user);
      flashMessage(setDetailsMsg, 'details', 'Profile details saved.', 'success');
    } catch (err) {
      flashMessage(setDetailsMsg, 'details', err.data?.message || err.message, 'error');
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      flashMessage(
        setPasswordMsg,
        'password',
        'New password must be at least 6 characters.',
        'error'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      flashMessage(setPasswordMsg, 'password', 'New passwords do not match.', 'error');
      return;
    }
    try {
      await SequencerAPI.auth.changePassword({
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      flashMessage(setPasswordMsg, 'password', 'Password changed successfully.', 'success');
    } catch (err) {
      flashMessage(setPasswordMsg, 'password', err.data?.message || err.message, 'error');
    }
  };

  const handleConnectProvider = async (provider) => {
    setLinkingProvider(provider);
    try {
      if (!window.crypto?.subtle) throw new Error('Open this page on localhost or HTTPS.');
      const encode = (bytes) =>
        btoa(String.fromCharCode(...bytes))
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '');
      const verifier = encode(crypto.getRandomValues(new Uint8Array(32)));
      const challenge = encode(
        new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
      );
      sessionStorage.setItem('sequencer_oauth_verifier', verifier);
      const result = await SequencerAPI.auth.linkProvider(provider, challenge);
      window.location.href = result.url;
    } catch (error) {
      flashMessage(setConnectMsg, 'connect', error.data?.message || error.message, 'error');
      setLinkingProvider(null);
    }
  };

  const handleClearHistory = async () => {
    if (!history.length) return;
    if (!window.confirm('Clear your complete song history?')) return;
    try {
      await SequencerAPI.history.clear();
    } catch (e) {
      flashMessage(setDetailsMsg, 'details', e.message, 'error');
      return;
    }
    set('history', [], false);
  };

  const handleDeleteAccount = async () => {
    const confirmation = window.prompt(
      'This permanently deletes your Sequencer account and local music data. Type DELETE to continue.'
    );
    if (confirmation !== 'DELETE') return;
    const uid = session?.id;
    try {
      await SequencerAPI.auth.deleteAccount();
    } catch (e) {
      flashMessage(setDetailsMsg, 'details', e.message, 'error');
      return;
    }
    deleteLocalAccountData(uid);
    navigate(to('auth.html'), { replace: true });
  };

  return (
    <div className="theme-main theme-profile">
      <div className="wave-bg" aria-hidden="true"></div>
      <div className="grain" aria-hidden="true"></div>

      <Navbar active="profile" />

      <main className="profile-page">
        <div className="wrap">
          <header className="profile-header">
            <div>
              <div className="eyebrow">Your account</div>
              <h1>Profile &amp; account</h1>
              <p>
                Manage your details, playlists, listening history and account security in one place.
              </p>
            </div>
            <Link className="btn btn-secondary btn-sm" to={to('library.html')}>
              Open library →
            </Link>
          </header>

          <section className="profile-identity card">
            <div className="identity-avatar" id="profileAvatar">
              {initials}
            </div>
            <div className="identity-copy">
              <span className="identity-kicker">Signed in as</span>
              <h2 id="profileName">{displayName}</h2>
              <p id="profileEmail">{session?.email || '—'}</p>
            </div>
            <div className="identity-actions">
              <a className="btn btn-secondary btn-sm" href="#security">
                Security
              </a>
              <button
                className="btn btn-primary btn-sm"
                id="logoutProfile"
                type="button"
                onClick={() => {
                  logout();
                  navigate(to('index.html'));
                }}
              >
                Log out
              </button>
            </div>
          </section>

          <section className="profile-stats" aria-label="Account overview">
            <div className="stat-card">
              <span id="statTracks">{tracks.length}</span>
              <small>Tracks</small>
            </div>
            <div className="stat-card">
              <span id="statPlaylists">{playlists.length}</span>
              <small>Playlists</small>
            </div>
            <div className="stat-card">
              <span id="statHistory">{history.length}</span>
              <small>History entries</small>
            </div>
            <div className="stat-card">
              <span id="statLiked">{tracks.filter((t) => t.liked).length}</span>
              <small>Liked songs</small>
            </div>
          </section>

          <div className="profile-grid">
            <section className="card profile-section">
              <div className="section-title">
                <div>
                  <span className="section-kicker">Account</span>
                  <h2>Personal details</h2>
                </div>
              </div>
              <form id="detailsForm" className="details-form" onSubmit={handleDetailsSubmit}>
                <label>
                  <span>First name</span>
                  <input
                    id="firstName"
                    autoComplete="given-name"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </label>
                <label>
                  <span>Last name</span>
                  <input
                    id="lastName"
                    autoComplete="family-name"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                </label>
                <label className="full">
                  <span>Email</span>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <div className="form-actions full">
                  <span
                    className={`form-message${detailsMsg.type ? ' ' + detailsMsg.type : ''}`}
                    id="detailsMessage"
                  >
                    {detailsMsg.text}
                  </span>
                  <button className="btn btn-primary" type="submit">
                    Save changes
                  </button>
                </div>
              </form>
            </section>

            <section className="card profile-section" id="security">
              <div className="section-title">
                <div>
                  <span className="section-kicker">Security</span>
                  <h2>Change password</h2>
                </div>
              </div>
              <form id="passwordForm" className="details-form" onSubmit={handlePasswordSubmit}>
                <label className="full">
                  <span>Current password</span>
                  <input
                    id="currentPassword"
                    type="password"
                    autoComplete="current-password"
                    required
                    minLength={6}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </label>
                <label>
                  <span>New password</span>
                  <input
                    id="newPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </label>
                <label>
                  <span>Confirm new password</span>
                  <input
                    id="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </label>
                <div className="form-actions full">
                  <span
                    className={`form-message${passwordMsg.type ? ' ' + passwordMsg.type : ''}`}
                    id="passwordMessage"
                  >
                    {passwordMsg.text}
                  </span>
                  <button className="btn btn-primary" type="submit">
                    Update password
                  </button>
                </div>
              </form>
            </section>

            <section className="card profile-section profile-wide">
              <div className="section-title">
                <div>
                  <span className="section-kicker">Sign-in methods</span>
                  <h2>Connect your accounts</h2>
                </div>
              </div>
              <p>
                Connect Google or GitHub with the same email to sign in to this account and keep
                your saved music.
              </p>
              <div className="connect-actions">
                <button
                  className="btn btn-primary"
                  type="button"
                  data-connect-provider="google"
                  disabled={linkingProvider === 'google'}
                  onClick={() => handleConnectProvider('google')}
                >
                  Connect Google
                </button>
                <button
                  className="btn btn-primary"
                  type="button"
                  data-connect-provider="github"
                  disabled={linkingProvider === 'github'}
                  onClick={() => handleConnectProvider('github')}
                >
                  Connect GitHub
                </button>
              </div>
              <p
                className={`form-message${connectMsg.type ? ' ' + connectMsg.type : ''}`}
                id="connectMessage"
                role="status"
              >
                {connectMsg.text}
              </p>
            </section>

            <section className="card profile-section profile-wide">
              <div className="section-title">
                <div>
                  <span className="section-kicker">Your music</span>
                  <h2>Playlists created</h2>
                </div>
                <Link to={to('sequence.html')} className="text-link">
                  Create playlist →
                </Link>
              </div>
              <div id="playlistList" className="playlist-list">
                {!playlists.length ? (
                  <div className="empty-state">
                    No playlists yet. Create your first playlist from Sequence.
                  </div>
                ) : (
                  playlists
                    .slice()
                    .reverse()
                    .map((p) => (
                      <Link key={p.id} className="playlist-item" to={to('library.html')}>
                        <div className="playlist-art">♫</div>
                        <div className="playlist-meta">
                          <strong>{p.name || 'Untitled playlist'}</strong>
                          <span>
                            {Array.isArray(p.trackIds) ? p.trackIds.length : 0} tracks ·{' '}
                            {formatDate(p.createdAt) || 'Created recently'}
                          </span>
                        </div>
                      </Link>
                    ))
                )}
              </div>
            </section>

            <section className="card profile-section profile-wide">
              <div className="section-title">
                <div>
                  <span className="section-kicker">Recently played</span>
                  <h2>Song history</h2>
                </div>
                <button
                  className="text-button danger-soft"
                  id="clearHistory"
                  type="button"
                  onClick={handleClearHistory}
                >
                  Clear history
                </button>
              </div>
              <div id="historyList" className="history-list">
                {!history.length ? (
                  <div className="empty-state">
                    Songs you play in Library or Sequence will appear here.
                  </div>
                ) : (
                  history.slice(0, 50).map((item, idx) => (
                    <div key={`${item.id || 'h'}-${item.playedAt || idx}`} className="history-item">
                      <img
                        className="history-art"
                        src={item.artwork || createProfileSvgAvatar(item)}
                        alt=""
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                      <div className="history-meta">
                        <strong>{item.title || 'Unknown track'}</strong>
                        <span>{item.artist || 'Unknown artist'}</span>
                      </div>
                      <span className="history-time">{formatDate(item.playedAt)}</span>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="card profile-section danger-zone profile-wide">
              <div className="section-title">
                <div>
                  <span className="section-kicker">Danger zone</span>
                  <h2>Delete account</h2>
                </div>
              </div>
              <p>
                Deleting your account permanently removes your account, playlists, tracks,
                sequences and listening history stored by Sequencer on this device.
              </p>
              <button
                className="btn btn-danger"
                id="deleteAccount"
                type="button"
                onClick={handleDeleteAccount}
              >
                Delete my account
              </button>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
