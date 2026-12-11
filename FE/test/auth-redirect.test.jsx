// @vitest-environment jsdom
import { StrictMode } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import AuthPage from '../src/pages/AuthPage';
import ProtectedRoute from '../src/components/ProtectedRoute';
import { StoreProvider, useStore } from '../src/context/StoreContext';

let finishSync;
let fetchMock;
let syncFails;
const user = { id: 'oauth-user', firstName: 'Google', lastName: 'Listener', email: 'listener@example.com' };
function Destination() {
  const { session, ready } = useStore();
  return <div>{session ? `Signed in as ${session.firstName}` : 'Guest'} {ready ? 'Library loaded' : 'Library pending'}</div>;
}
function renderAuth() {
  render(<StrictMode><StoreProvider><BrowserRouter><Routes>
    <Route path="/auth.html" element={<AuthPage />} />
    <Route path="/index.html" element={<Destination />} />
    <Route path="/library.html" element={<ProtectedRoute nextPage="library.html"><Destination /></ProtectedRoute>} />
  </Routes></BrowserRouter></StoreProvider></StrictMode>);
}
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  syncFails = false;
  sessionStorage.setItem('sequencer_oauth_verifier', 'v'.repeat(43));
  window.matchMedia = () => ({ matches: true });
  window.scrollTo = vi.fn();
  const cloud = new Promise(resolve => { finishSync = resolve; });
  fetchMock = vi.fn(async (url, options) => {
    if (url.endsWith('/auth/oauth/exchange')) {
      expect(JSON.parse(options.body)).toEqual({ code: 'c'.repeat(43), verifier: 'v'.repeat(43) });
      return { ok: true, json: async () => ({ success: true, token: 'test-token', user }) };
    }
    if (url.endsWith('/auth/me')) return { ok: true, json: async () => ({ success: true, user }) };
    await cloud;
    if (syncFails) throw new Error('Sync unavailable');
    return { ok: true, json: async () => ({ success: true, data: [] }) };
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(async () => {
  await act(async () => { finishSync(); });
  cleanup(); vi.unstubAllGlobals();
});
test('OAuth returns home immediately while saved music is still loading', async () => {
  window.history.replaceState({}, '', '/auth.html#oauth_code=' + 'c'.repeat(43) + '&next=index.html');
  renderAuth();
  await waitFor(() => expect(window.location.pathname).toBe('/index.html'));
  expect(screen.getByText(/Signed in as Google Library pending/)).toBeTruthy();
  expect(window.location.hash).toBe('');
  expect(sessionStorage.getItem('sequencer_oauth_verifier')).toBeNull();
  expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/oauth/exchange'))).toHaveLength(1);
  await act(async () => { finishSync(); });
  await screen.findByText(/Library loaded/);
});
test('OAuth navigates to the requested protected route and shows loading until sync completes', async () => {
  window.history.replaceState({}, '', '/auth.html#oauth_code=' + 'c'.repeat(43) + '&next=library.html');
  renderAuth();
  await waitFor(() => expect(window.location.pathname).toBe('/library.html'));
  expect(screen.getByRole('status').textContent).toMatch(/Loading/);
  await act(async () => { finishSync(); });
  await screen.findByText(/Signed in as Google Library loaded/);
});

test('a failed library sync keeps the successful sign-in and explains how to retry', async () => {
  syncFails = true;
  window.history.replaceState({}, '', '/auth.html#oauth_code=' + 'c'.repeat(43));
  renderAuth();
  await waitFor(() => expect(window.location.pathname).toBe('/index.html'));
  await act(async () => { finishSync(); });
  await screen.findByText(/Signed in, but unable to load your saved music/);
  expect(localStorage.getItem('sequencer_token')).toBe('test-token');
  expect(screen.getByText(/Signed in as Google/)).toBeTruthy();
});
test('a rejected OAuth exchange stays on sign-in and never authenticates', async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({ message: 'Sign-in expired or already used.' }) });
  window.history.replaceState({}, '', '/auth.html#oauth_code=' + 'c'.repeat(43));
  renderAuth();
  await screen.findByText('Sign-in expired or already used.');
  expect(window.location.pathname).toBe('/auth.html');
  expect(localStorage.getItem('sequencer_token')).toBeNull();
  expect(screen.getByRole('button', { name: 'Continue with Google' }).disabled).toBe(false);
});
