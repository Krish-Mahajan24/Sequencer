import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useStore } from '../context/StoreContext';
import { resolveRoutePath, usePageSetup } from '../hooks/usePageSetup';

export default function AboutPage() {
  usePageSetup({
    title: 'About | Sequencer',
    bodyClass: 'theme-about',
  });

  const { session } = useStore();
  const location = useLocation();
  const navigate = useNavigate();
  const videoRef = useRef(null);

  const to = (target) => resolveRoutePath(target, location.pathname);

  const goProtected = (e, target) => {
    if (!session) {
      e.preventDefault();
      navigate(to(`auth.html?next=${encodeURIComponent(target)}`));
    }
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');

    const startVideo = () => {
      video.muted = true;
      const p = video.play();
      if (p !== undefined) {
        p.catch(() => {});
      }
    };

    startVideo();
    video.addEventListener('loadeddata', startVideo, { once: true });
    video.addEventListener('canplay', startVideo, { once: true });

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        startVideo();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <div className="theme-about">
      <Navbar active="about" />

      <main>
        <section className="hero" id="top">
          <video
            ref={videoRef}
            className="hero-video"
            id="heroVideo"
            src="/assets/about-bg.mp4"
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
          />

          <div className="hero-overlay"></div>
          <div className="hero-glow"></div>

          <div className="hero-content">
            <h1 className="hero-title">
              ABOUT
              <br />
              <span>SEQUENCER</span>
            </h1>
            <p className="hero-description">
              A place where sound, rhythm and technology come together to create something worth
              listening to.
            </p>
            <div className="hero-buttons">
              <a href="#story" className="primary-button">
                Discover our story →
              </a>
            </div>
          </div>
        </section>

        <section className="story-section" id="story">
          <div className="story-container">
            <div>
              <h2 className="story-title">
                A HARMONY
                <br />
                OF{' '}
                <span>CREATIVITY</span>
                <br />
                AND SOUND
              </h2>
            </div>

            <div className="story-text">
              <p>
                Sequencer brings together ideas, artists and technology in one space built for
                people who believe music should be experienced, not simply played.
              </p>
              <p>
                We explore new ways to create, arrange and share sound while respecting the craft
                and emotion behind every performance.
              </p>
              <Link
                to={to('library.html')}
                className="text-link"
                onClick={(e) => goProtected(e, 'library.html')}
              >
                Explore the library →
              </Link>
            </div>
          </div>
        </section>

        <section className="musicians-section">
          <div className="musicians-image-wrapper">
            <img
              className="musicians-image"
              src="/assets/img/violin.jpg"
              alt="String musicians performing together"
              loading="eager"
            />
            <div className="musicians-overlay"></div>
            <div className="image-message">
              <h2>
                MUSIC
                <br />
                THAT{' '}
                <span>MOVES.</span>
              </h2>
              <p>
                Every track has a place. Sequencer helps you shape playlists that move naturally
                from one mood, energy, and moment to the next.
              </p>
            </div>
          </div>
        </section>

        <section className="mission-section">
          <div className="mission-container">
            <div>
              <div className="section-number">01 — OUR PURPOSE</div>
              <h2 className="mission-title">
                BUILT FOR
                <br />
                THE
                <br />
                <span style={{ color: 'var(--pink)' }}>SOUND</span>
              </h2>
            </div>

            <div className="mission-copy">
              <p>
                Sequencer is designed around the idea that discovering music should feel as creative
                as making it.
              </p>
              <p>
                From exploring tracks to building sequences, every part of the experience is
                designed to connect people with sound in a more meaningful way.
              </p>
              <p>
                We combine technology, rhythm, mood and human creativity to create a different way
                of experiencing music.
              </p>
            </div>
          </div>

          <div className="stats">
            <div className="stat">
              <div className="stat-number">
                01<span>+</span>
              </div>
              <div className="stat-label">Creative platform</div>
            </div>
            <div className="stat">
              <div className="stat-number">
                03<span>+</span>
              </div>
              <div className="stat-label">Musical dimensions</div>
            </div>
            <div className="stat">
              <div className="stat-number">∞</div>
              <div className="stat-label">Ways to experience sound</div>
            </div>
          </div>
        </section>

        <section className="footer-image-section">
          <img
            className="footer-image"
            src="/assets/img/performer.jpg"
            alt="Musicians performing"
            loading="eager"
          />
          <div className="footer-image-overlay"></div>
          <div className="footer-content">
            <h2 className="footer-title">
              EXPERIENCE
              <br />
              <span>THE SOUND.</span>
            </h2>
            <p className="footer-small">
              Explore music differently. Discover new sounds, create sequences and find your rhythm
              with Sequencer.
            </p>
          </div>
        </section>
      </main>

      <Footer variant="about" />
    </div>
  );
}
