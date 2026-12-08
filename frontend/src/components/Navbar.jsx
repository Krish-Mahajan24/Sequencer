import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { resolveRoutePath } from '../hooks/usePageSetup';

export default function Navbar({ active }) {
  const { session, logout } = useStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef(null);

  const to = (target) => resolveRoutePath(target, location.pathname);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onDocClick = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const handleProtectedClick = (event, target) => {
    if (!session) {
      event.preventDefault();
      navigate(to(`auth.html?next=${encodeURIComponent(target)}`));
    }
  };

  const first = session?.firstName || '';
  const last = session?.lastName || '';
  const initials = ((first[0] || '') + (last[0] || '')).toUpperCase() || 'U';
  const displayName = `${first} ${last}`.trim() || 'User';

  return (
    <nav className={`nav${scrolled ? ' scrolled' : ''}`} id="siteNav">
      <div className="nav-inner">
        <Link to={to('index.html')} className="logo">
          Sequencer
          <span className="nav-viz" aria-hidden="true">
            <span></span>
            <span></span>
            <span></span>
            <span></span>
          </span>
        </Link>

        <div className="nav-links">
          <Link to={to('index.html')} className={active === 'home' ? 'active' : ''}>
            Home
          </Link>
          <Link to={to('about.html')} className={active === 'about' ? 'active' : ''}>
            About
          </Link>
          <Link
            to={to('library.html')}
            className={active === 'library' ? 'active' : ''}
            onClick={(e) => handleProtectedClick(e, 'library.html')}
          >
            Library
          </Link>
          <Link
            to={to('sequence.html')}
            className={active === 'sequence' ? 'active' : ''}
            onClick={(e) => handleProtectedClick(e, 'sequence.html')}
          >
            Sequence
          </Link>
        </div>

        <div className="nav-right">
          {!session ? (
            <>
              <Link to={to('auth.html')} className="btn btn-secondary btn-sm">
                Sign in
              </Link>
              <Link to={to('signup.html')} className="btn btn-primary btn-sm">
                Sign up
              </Link>
            </>
          ) : (
            <>
              <Link to={to('sequence.html')} className="btn btn-primary btn-sm nav-build-btn">
                Start building <span className="arrow">→</span>
              </Link>
              <div className="profile-wrap" ref={wrapRef}>
                <button
                  className="profile-btn"
                  id="profileBtn"
                  type="button"
                  aria-expanded={menuOpen ? 'true' : 'false'}
                  aria-haspopup="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen((prev) => !prev);
                  }}
                >
                  <span className="profile-avatar">{initials}</span>
                  <span className="profile-name">{first || 'Profile'}</span>
                  <span className="profile-chevron">⌄</span>
                </button>

                <div className="profile-menu" id="profileMenu" hidden={!menuOpen}>
                  <div className="profile-menu-head">
                    <div className="profile-avatar large">{initials}</div>
                    <div>
                      <strong>{displayName}</strong>
                      <span>{session.email || ''}</span>
                    </div>
                  </div>
                  <div className="profile-menu-divider"></div>
                  <Link to={to('profile.html')} className="profile-option">
                    Profile
                  </Link>
                  <Link to={to('library.html')} className="profile-option">
                    My Library
                  </Link>
                  <button
                    type="button"
                    className="profile-option disabled-option"
                    onClick={() => {
                      setMenuOpen(false);
                      alert('Settings is coming soon.');
                    }}
                  >
                    Settings
                  </button>
                  <button
                    type="button"
                    className="profile-option disabled-option"
                    onClick={() => {
                      setMenuOpen(false);
                      alert('Help & support is coming soon.');
                    }}
                  >
                    Help &amp; support
                  </button>
                  <div className="profile-menu-divider"></div>
                  <button
                    type="button"
                    className="profile-option logout-option"
                    id="logoutBtn"
                    onClick={() => {
                      logout();
                      navigate(to('index.html'));
                    }}
                  >
                    Log out
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
