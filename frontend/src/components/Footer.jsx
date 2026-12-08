import { Link, useLocation } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { resolveRoutePath } from '../hooks/usePageSetup';

export default function Footer({ variant = 'full' }) {
  const location = useLocation();
  const { session } = useStore();
  const to = (target) => resolveRoutePath(target, location.pathname);

  const handleProtectedClick = (event, target) => {
    if (!session) {
      event.preventDefault();
      window.location.assign(to(`auth.html?next=${encodeURIComponent(target)}`));
    }
  };

  const scrollToTop = () => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  if (variant === 'compact') {
    return (
      <footer className="footer-main">
        <div className="wrap footer-grid">
          <div className="footer-brand">
            <p>
              A mood-transition playlist ordering tool. Tag tempo, energy, and mood — get back the
              smoothest possible route through your library.
            </p>
          </div>
          <div className="footer-col">
            <span className="footer-col-label">Navigate</span>
            <Link to={to('index.html')}>Home</Link>
            <Link to={to('about.html')}>About</Link>
            <Link to={to('library.html')} onClick={(e) => handleProtectedClick(e, 'library.html')}>
              Library
            </Link>
            <Link to={to('sequence.html')} onClick={(e) => handleProtectedClick(e, 'sequence.html')}>
              Sequence
            </Link>
          </div>
          <div className="footer-col">
            <span className="footer-col-label">Project</span>
            <span className="mono">Sequencer — mood-first music</span>
            <span className="mono">Nearest-neighbor + 2-opt engine · React</span>
          </div>
        </div>
        <div className="wrap footer-bottom">
          <span>Built to thread eight songs — or eight hundred.</span>
          <button className="to-top" id="toTop" aria-label="Back to top" onClick={scrollToTop}>
            ↑
          </button>
        </div>
      </footer>
    );
  }

  return (
    <footer className="footer-main">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <p>
            A mood-transition playlist ordering tool. Tag tempo, energy, and mood — get back the
            smoothest possible route through your library.
          </p>
          <div className="footer-social">
            <a href="#" aria-label="GitHub" onClick={(e) => e.preventDefault()}>
              GH
            </a>
            <a href="#" aria-label="Twitter" onClick={(e) => e.preventDefault()}>
              X
            </a>
            <a href="#" aria-label="Instagram" onClick={(e) => e.preventDefault()}>
              IG
            </a>
          </div>
        </div>

        <div className="footer-col">
          <span className="footer-col-label">Navigate</span>
          <Link to={to('index.html')}>Home</Link>
          <Link to={to('about.html')}>About</Link>
          <Link to={to('library.html')} onClick={(e) => handleProtectedClick(e, 'library.html')}>
            Library
          </Link>
          <Link to={to('sequence.html')} onClick={(e) => handleProtectedClick(e, 'sequence.html')}>
            Sequence
          </Link>
        </div>

        <div className="footer-col">
          <span className="footer-col-label">Account</span>
          <Link to={to('auth.html')}>Sign in</Link>
          <Link to={to('signup.html')}>Sign up</Link>
          <Link to={to('profile.html')}>Profile</Link>
          {variant === 'full' && <Link to={to('privacy.html')}>Privacy</Link>}
        </div>

        <div className="footer-col">
          <span className="footer-col-label">Project</span>
          <span className="mono">Sequencer — phase 1</span>
          <span className="mono">v0.1 · React</span>
        </div>
      </div>

      <div className="wrap footer-bottom">
        <span>© 2026 Sequencer. Built to thread eight songs — or eight hundred.</span>
        <span className="footer-status mono">All systems operational</span>
        <button className="to-top" id="toTop" aria-label="Back to top" onClick={scrollToTop}>
          ↑
        </button>
      </div>
    </footer>
  );
}
