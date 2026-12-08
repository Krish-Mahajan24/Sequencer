import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import ProtectedRoute from './components/ProtectedRoute';
import HomePage from './pages/HomePage';
import AboutPage from './pages/AboutPage';
import LibraryPage from './pages/LibraryPage';
import SequencePage from './pages/SequencePage';
import ProfilePage from './pages/ProfilePage';
import AuthPage from './pages/AuthPage';
import PrivacyPage from './pages/PrivacyPage';

export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/index.html" element={<HomePage />} />
          <Route path="/frontend" element={<HomePage />} />
          <Route path="/frontend/" element={<HomePage />} />
          <Route path="/frontend/index.html" element={<HomePage />} />

          <Route path="/about" element={<AboutPage />} />
          <Route path="/about.html" element={<AboutPage />} />
          <Route path="/frontend/about" element={<AboutPage />} />
          <Route path="/frontend/about.html" element={<AboutPage />} />

          <Route
            path="/library"
            element={
              <ProtectedRoute nextPage="library.html">
                <LibraryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/library.html"
            element={
              <ProtectedRoute nextPage="library.html">
                <LibraryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/frontend/library"
            element={
              <ProtectedRoute nextPage="library.html">
                <LibraryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/frontend/library.html"
            element={
              <ProtectedRoute nextPage="library.html">
                <LibraryPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/sequence"
            element={
              <ProtectedRoute nextPage="sequence.html">
                <SequencePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sequence.html"
            element={
              <ProtectedRoute nextPage="sequence.html">
                <SequencePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/frontend/sequence"
            element={
              <ProtectedRoute nextPage="sequence.html">
                <SequencePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/frontend/sequence.html"
            element={
              <ProtectedRoute nextPage="sequence.html">
                <SequencePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/profile"
            element={
              <ProtectedRoute nextPage="profile.html">
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile.html"
            element={
              <ProtectedRoute nextPage="profile.html">
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/frontend/profile"
            element={
              <ProtectedRoute nextPage="profile.html">
                <ProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/frontend/profile.html"
            element={
              <ProtectedRoute nextPage="profile.html">
                <ProfilePage />
              </ProtectedRoute>
            }
          />

          <Route path="/auth" element={<AuthPage mode="signin" />} />
          <Route path="/auth.html" element={<AuthPage mode="signin" />} />
          <Route path="/frontend/auth" element={<AuthPage mode="signin" />} />
          <Route path="/frontend/auth.html" element={<AuthPage mode="signin" />} />

          <Route path="/signup" element={<AuthPage mode="signup" />} />
          <Route path="/signup.html" element={<AuthPage mode="signup" />} />
          <Route path="/frontend/signup" element={<AuthPage mode="signup" />} />
          <Route path="/frontend/signup.html" element={<AuthPage mode="signup" />} />

          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/privacy.html" element={<PrivacyPage />} />
          <Route path="/frontend/privacy" element={<PrivacyPage />} />
          <Route path="/frontend/privacy.html" element={<PrivacyPage />} />

          <Route path="*" element={<HomePage />} />
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  );
}
