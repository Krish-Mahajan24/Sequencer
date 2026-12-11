import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { SequencerAPI } from '../services/api';
import { useStore } from '../context/StoreContext';
import { resolveRoutePath, usePageSetup } from '../hooks/usePageSetup';

const ALLOWED_NEXT = ['library.html', 'sequence.html', 'profile.html'];

function normalizeNextTarget(raw) {
  if (!raw) return 'index.html';
  const cleaned = String(raw).replace(/^\/+/, '').replace(/^frontend\//, '');
  if (ALLOWED_NEXT.includes(cleaned)) return cleaned;
  const withHtml = cleaned.endsWith('.html') ? cleaned : `${cleaned}.html`;
  return ALLOWED_NEXT.includes(withHtml) ? withHtml : 'index.html';
}

export default function AuthPage({ mode = 'signin' }) {
  const isSignup = mode === 'signup';
  usePageSetup({
    title: isSignup ? 'Create account — Sequencer' : 'Sign in — Sequencer',
    bodyClass: 'auth-page theme-auth',
  });

  const location = useLocation();
  const navigate = useNavigate();
  const { completeAuth } = useStore();

  const [notice, setNotice] = useState({ message: '', type: '' });
  const [submitting, setSubmitting] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const to = (target) => resolveRoutePath(target, location.pathname);

  useEffect(() => {
    const hash = window.location.hash || '';
    if (!hash) return;
    const fragment = new URLSearchParams(hash.slice(1));
    if (!fragment.has('oauth_code') && !fragment.has('oauth_error')) return;

    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);

    if (fragment.has('oauth_error')) {
      setNotice({ message: fragment.get('oauth_error') || 'OAuth sign-in failed.', type: 'error' });
      return;
    }

    setOauthBusy(true);
    setNotice({ message: 'Completing sign-in…', type: 'success' });
    const verifier = sessionStorage.getItem('sequencer_oauth_verifier');
    sessionStorage.removeItem('sequencer_oauth_verifier');
    SequencerAPI.auth
      .exchangeOAuth({ code: fragment.get('oauth_code'), verifier })
      .then(async (result) => {
        if (!result.success || !result.user) throw new Error('Unable to authenticate.');
        await completeAuth(result.user);
        const target = normalizeNextTarget(fragment.get('next'));
        navigate(to(target), { replace: true });
      })
      .catch((error) => {
        setOauthBusy(false);
        setNotice({ message: error.data?.message || error.message, type: 'error' });
      });
  }, [completeAuth, navigate, location.pathname]);

  const handleOAuth = async (provider) => {
    setOauthBusy(true);
    try {
      if (!window.crypto?.subtle) {
        throw new Error('Please open Sequencer on localhost or HTTPS to sign in.');
      }
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      const encode = (array) =>
        btoa(String.fromCharCode(...array))
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '');
      const verifier = encode(bytes);
      const challenge = encode(
        new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
      );
      sessionStorage.setItem('sequencer_oauth_verifier', verifier);
      const url = new URL(SequencerAPI.getBaseUrl() + '/auth/' + provider);
      url.searchParams.set('challenge', challenge);
      url.searchParams.set(
        'next',
        new URLSearchParams(location.search).get('next') || 'index.html'
      );
      window.location.href = url.toString();
    } catch (error) {
      setNotice({ message: error.message, type: 'error' });
      setOauthBusy(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const email = String(form.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setNotice({ message: 'Please enter a valid email address.', type: 'error' });
      return;
    }
    if (String(form.password || '').length < 6) {
      setNotice({ message: 'Password must be at least 6 characters.', type: 'error' });
      return;
    }

    const payload = { email, password: form.password };
    if (isSignup) {
      payload.firstName = String(form.firstName || '').trim();
      payload.lastName = String(form.lastName || '').trim();
      if (!payload.firstName || !payload.lastName) {
        setNotice({ message: 'Please enter your first and last name.', type: 'error' });
        return;
      }
      if (form.password !== form.confirmPassword) {
        setNotice({ message: 'Passwords do not match.', type: 'error' });
        return;
      }
    }

    setSubmitting(true);
    try {
      const result = isSignup
        ? await SequencerAPI.auth.signup(payload)
        : await SequencerAPI.auth.login(payload);
      if (!result.success || !result.user) throw new Error('Unable to authenticate.');
      await completeAuth(result.user);
      setNotice({
        message: isSignup ? 'Account created. Redirecting…' : 'Signed in. Redirecting…',
        type: 'success',
      });
      const target = normalizeNextTarget(new URLSearchParams(location.search).get('next'));
      navigate(to(target), { replace: true });
    } catch (error) {
      setNotice({
        message:
          error.data?.message ||
          error.message ||
          'Unable to connect to the server. Please try again.',
        type: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page theme-auth">
      <div className="auth-noise"></div>
      <main className="auth-shell">
        <section className={`auth-visual${isSignup ? ' signup-visual' : ''}`}>
          <div className="visual-copy">
            <span>SEQUENCER</span>
            <h1>
              {isSignup ? 'Make the' : 'Book the'}
              <br />
              <em>vibe.</em>
            </h1>
            <p>
              {isSignup
                ? 'Your playlists, your sound, your smoothest route.'
                : 'Build smoother playlists. Keep every transition moving.'}
            </p>
          </div>
        </section>

        <section className="auth-panel">
          <Link className="back" to={to('index.html')}>
            ← Back to Sequencer
          </Link>
          <div className="auth-card">
            <div className="eyebrow">{isSignup ? 'New account' : 'Welcome back'}</div>
            <h2>{isSignup ? 'Sign up' : 'Sign in'}</h2>
            <p className="muted">
              {isSignup
                ? 'Create your account and save your playlists.'
                : 'Enter your details to continue to your library.'}
            </p>

            <div
              id="notice"
              className={`notice${notice.message ? ' show ' + notice.type : ''}`}
              role="alert"
            >
              {notice.message}
            </div>

            <form id={isSignup ? 'signupForm' : 'signinForm'} noValidate onSubmit={handleSubmit}>
              {isSignup && (
                <div className="two">
                  <label>
                    First name
                    <input
                      name="firstName"
                      autoComplete="given-name"
                      placeholder="First name"
                      required
                      value={form.firstName}
                      onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))}
                    />
                  </label>
                  <label>
                    Last name
                    <input
                      name="lastName"
                      autoComplete="family-name"
                      placeholder="Last name"
                      required
                      value={form.lastName}
                      onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))}
                    />
                  </label>
                </div>
              )}

              <label>
                Email
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                />
              </label>

              <label>
                Password
                <input
                  name="password"
                  type="password"
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  placeholder={isSignup ? 'At least 6 characters' : '••••••••'}
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                />
              </label>

              {isSignup && (
                <label>
                  Confirm password
                  <input
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Repeat password"
                    required
                    minLength={6}
                    value={form.confirmPassword}
                    onChange={(e) => setForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                  />
                </label>
              )}

              <button className="main-btn" type="submit" disabled={submitting}>
                {isSignup ? 'Create account' : 'Sign in'} <span>→</span>
              </button>
            </form>

            <div className="divider">
              <span>or continue with</span>
            </div>

            <div className="social-row">
              <button
                className="social"
                data-provider="google"
                type="button"
                aria-label="Continue with Google"
                disabled={oauthBusy}
                onClick={() => handleOAuth('google')}
              >
                <b>G</b>
                <span>Google</span>
              </button>
              <button
                className="social"
                data-provider="github"
                type="button"
                aria-label="Continue with GitHub"
                disabled={oauthBusy}
                onClick={() => handleOAuth('github')}
              >
                <b>●</b>
                <span>GitHub</span>
              </button>
            </div>

            <p className="switch">
              {isSignup ? (
                <>
                  Already have an account? <Link to={to('auth.html')}>Sign in</Link>
                </>
              ) : (
                <>
                  Don&apos;t have an account? <Link to={to('signup.html')}>Create one</Link>
                </>
              )}
            </p>
            <p className="switch">
              <Link to={to('privacy.html')}>Privacy policy</Link>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
