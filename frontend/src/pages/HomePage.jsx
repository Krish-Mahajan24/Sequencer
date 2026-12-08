import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useStore } from '../context/StoreContext';
import { resolveRoutePath, usePageSetup } from '../hooks/usePageSetup';
import { SequencerMedia } from '../services/media';

const TRENDING_TRACKS = [
  {
    title: 'Low Tide',
    artistName: 'Nightbound',
    artist: 'Nightbound · 68 bpm · chill',
    duration: '8-beat demo',
    gradient: 'linear-gradient(135deg,#FF3D81,#3B1428)',
    label: 'Toggle Low Tide',
  },
  {
    title: 'Slow Static',
    artistName: 'Nightbound',
    artist: 'Nightbound · 78 bpm · mellow',
    duration: '8-beat demo',
    gradient: 'linear-gradient(135deg,#FF7FAE,#401A2E)',
    label: 'Toggle Slow Static',
  },
  {
    title: 'Half Light',
    artistName: 'Reverie',
    artist: 'Reverie · 96 bpm · groove',
    duration: '8-beat demo',
    gradient: 'linear-gradient(135deg,#FF8FCB,#401A38)',
    label: 'Toggle Half Light',
  },
  {
    title: 'Wire & Wave',
    artistName: 'Reverie',
    artist: 'Reverie · 112 bpm · lift',
    duration: '8-beat demo',
    gradient: 'linear-gradient(135deg,#E8768A,#4A1A3A)',
    label: 'Toggle Wire and Wave',
  },
  {
    title: 'Redline',
    artistName: 'Kilo Sun',
    artist: 'Kilo Sun · 128 bpm · peak',
    duration: '8-beat demo',
    gradient: 'linear-gradient(135deg,#FF4757,#451820)',
    label: 'Toggle Redline',
  },
];

export default function HomePage() {
  usePageSetup({
    title: 'Sequencer — mood-transition playlist ordering',
    bodyClass: 'theme-main',
  });

  const { session } = useStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [playingIdx, setPlayingIdx] = useState(null);
  const audioRef = useRef(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'none';
    audio.addEventListener('ended', () => {
      setPlayingIdx(null);
      SequencerMedia.status('Demo finished.');
    });
    audioRef.current = audio;
    return () => {
      audio.pause();
      SequencerMedia.clearStatus();
    };
  }, []);

  const handleToggleDemo = async (track, idx) => {
    const audio = audioRef.current;
    if (!audio) return;
    const current = ++reqIdRef.current;
    if (playingIdx === idx && !audio.paused) {
      audio.pause();
      setPlayingIdx(null);
      SequencerMedia.status('Demo paused.');
      return;
    }
    audio.pause();
    setPlayingIdx(null);
    SequencerMedia.prime(audio);
    try {
      await SequencerMedia.play(
        audio,
        SequencerMedia.demoUrl({ title: track.title, artist: track.artistName })
      );
      if (current !== reqIdRef.current) return;
      setPlayingIdx(idx);
      SequencerMedia.status('Playing original generated demo: ' + track.title);
    } catch (error) {
      if (current === reqIdRef.current) {
        setPlayingIdx(null);
        SequencerMedia.status(SequencerMedia.errorMessage(error));
      }
    }
  };

  const to = (target) => resolveRoutePath(target, location.pathname);

  const goProtected = (e, target) => {
    if (!session) {
      e.preventDefault();
      navigate(to(`auth.html?next=${encodeURIComponent(target)}`));
    }
  };

  return (
    <div className="theme-main">
      <div className="wave-bg" aria-hidden="true"></div>
      <div className="grain" aria-hidden="true"></div>

      <Navbar active="home" />

      <header className="wrap hero">
        <div className="hero-copy reveal">
          <h1>
            Order your playlist
            <br />
            by <em>feel</em>, not alphabet.
          </h1>
          <p className="hero-sub">
            Tag each track&apos;s tempo, energy, and mood. Sequencer maps the distance between every
            pair of songs and threads the path with the fewest jarring jumps — no shuffle, no
            manual dragging.
          </p>
          <div className="hero-actions">
            <Link
              to={to('sequence.html')}
              className="btn btn-primary"
              onClick={(e) => goProtected(e, 'sequence.html')}
            >
              Start building <span className="arrow">→</span>
            </Link>
            <a href="#how-it-works" className="btn btn-secondary">
              How it works
            </a>
          </div>

          <div className="hero-stats">
            <div className="hero-stat">
              <span className="hero-stat-num">3</span>
              <span className="hero-stat-label">
                axes mapped
                <br />
                tempo · energy · mood
              </span>
            </div>
            <div className="hero-stat-divider"></div>
            <div className="hero-stat">
              <span className="hero-stat-num">0</span>
              <span className="hero-stat-label">
                manual drags
                <br />
                needed to reorder
              </span>
            </div>
            <div className="hero-stat-divider"></div>
            <div className="hero-stat">
              <span className="hero-stat-num">1</span>
              <span className="hero-stat-label">
                smoothest path
                <br />
                found per playlist
              </span>
            </div>
          </div>
        </div>

        <div className="player-card reveal-scale" id="playerCard">
          <div className="player-card-label">
            <span>Original audio demos</span>
            <Link
              to={to('library.html')}
              className="player-card-link"
              onClick={(e) => goProtected(e, 'library.html')}
            >
              Browse Library →
            </Link>
          </div>

          <div className="player-list">
            {TRENDING_TRACKS.map((track, idx) => (
              <div
                key={track.title}
                className={`player-row${playingIdx === idx ? ' playing' : ''}`}
                onClick={() => handleToggleDemo(track, idx)}
              >
                <div className="player-thumb" style={{ background: track.gradient }}>
                  <button
                    className="player-play"
                    aria-label={track.label}
                    aria-pressed={playingIdx === idx ? 'true' : 'false'}
                    type="button"
                  >
                    <span className="player-play-icon">▶</span>
                    <span className="player-eq">
                      <span></span>
                      <span></span>
                      <span></span>
                    </span>
                  </button>
                </div>
                <div className="player-meta">
                  <span className="player-title">{track.title}</span>
                  <span className="player-artist">{track.artist}</span>
                </div>
                <span className="player-duration">{track.duration}</span>
              </div>
            ))}
          </div>
        </div>
      </header>

      <section className="section band-pink" id="how-it-works">
        <div className="wrap">
          <div className="section-head reveal">
            <div className="eyebrow">How it works</div>
            <h2 className="word-reveal">Three steps, one smoother playlist.</h2>
            <p>
              No shuffle, no manual dragging — the sequencer treats each track as a point in
              tempo/mood/energy space and threads the shortest path through all of them.
            </p>
          </div>
          <div className="steps">
            <div className="step reveal">
              <div className="step-icon">
                <svg viewBox="0 0 32 32" fill="none">
                  <path
                    d="M4 20L9 12L14 22L19 8L24 18L28 11"
                    stroke="var(--current)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <div className="step-index">01 — Tag</div>
              <h3>Tag your tracks</h3>
              <p>
                Add each song&apos;s title, tempo, energy level, and mood. Takes a few seconds per
                track.
              </p>
            </div>
            <div className="step reveal">
              <div className="step-icon">
                <svg viewBox="0 0 32 32" fill="none">
                  <circle cx="7" cy="24" r="3" stroke="var(--signal)" strokeWidth="2" />
                  <circle cx="16" cy="9" r="3" stroke="var(--signal)" strokeWidth="2" />
                  <circle cx="25" cy="24" r="3" stroke="var(--signal)" strokeWidth="2" />
                  <path
                    d="M9.5 22L14 11.5M18 11.5L22.5 22M10 25H22"
                    stroke="var(--signal)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <div className="step-index">02 — Map</div>
              <h3>Map the transitions</h3>
              <p>
                Every song becomes a node. The distance between any two tracks is measured across all
                three attributes at once.
              </p>
            </div>
            <div className="step reveal">
              <div className="step-icon">
                <svg viewBox="0 0 32 32" fill="none">
                  <path
                    d="M5 26C5 26 9 8 16 8C23 8 27 26 27 26"
                    stroke="var(--ember)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M11 26L16 15L21 26"
                    stroke="var(--ember)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <div className="step-index">03 — Play</div>
              <h3>Play the smoothest route</h3>
              <p>
                Sequencer walks the nearest unplayed track each time, then scores the whole playlist
                on how smooth the ride is.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section sound-section band-black">
        <div className="wrap">
          <h2 className="sound-heading word-reveal reveal">
            Every set
            <br /> has an architecture.
          </h2>

          <div className="sound-layout">
            <div className="sound-gallery-wrap">
              <div className="sound-gallery">
                <figure className="sound-photo photo-dj reveal-left">
                  <img
                    src="/assets/img/dj-turntable.jpg"
                    alt="DJ cueing a track on a turntable, mid-transition"
                  />
                </figure>
                <figure className="sound-photo photo-dance reveal">
                  <img
                    src="/assets/img/dancer.jpg"
                    alt="Dancer moving through a peak-energy moment on the floor"
                  />
                </figure>
                <figure className="sound-photo photo-headphones reveal-right">
                  <img
                    src="/assets/img/headphones.jpg"
                    alt="Close-up on headphones, eyes closed, deep inside a track"
                  />
                </figure>
              </div>

              <Link
                to={to('sequence.html')}
                className="sound-cta reveal"
                onClick={(e) => goProtected(e, 'sequence.html')}
              >
                Learn more <span className="arrow">→</span>
              </Link>
            </div>

            <div className="sound-copy reveal">
              <p>
                Every good session moves like a story — a slow open, a rising middle, a peak that
                lands right on cue. Sequencer reads the tempo, energy, and mood behind every track
                you tag, then plots the smoothest possible route between them.
              </p>
              <p>
                No more guessing what comes next. No more shuffle. Just the shortest path from chill
                to peak, built one transition at a time.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section formula-section band-pink">
        <div className="wrap">
          <div className="formula-grid">
            <div className="formula-copy reveal-left">
              <div className="eyebrow">Under the hood</div>
              <h2 className="word-reveal">Every pair of songs gets a distance.</h2>
              <p className="hero-sub" style={{ marginBottom: '24px' }}>
                Tempo, energy, and mood are each normalized to a 0–1 scale, then treated as
                coordinates. The gap between any two tracks is just the straight-line distance
                between their points — closer points, smoother transitions.
              </p>
              <ul className="formula-list">
                <li>
                  <span className="formula-key">tempo</span>weighted 1×, normalized against your
                  library&apos;s full BPM range
                </li>
                <li>
                  <span className="formula-key">energy</span>weighted 1×, self-tagged from low to
                  high on a 0–10 scale
                </li>
                <li>
                  <span className="formula-key">mood</span>weighted 1×, mapped from chill to peak
                  on the same scale
                </li>
              </ul>
            </div>

            <div className="formula-visual reveal-right">
              <div className="formula-card">
                <div className="formula-card-label">distance(a, b)</div>
                <div className="formula-eq">
                  √<span className="formula-paren">(</span>Δtempo
                  <span className="formula-sup">2</span> + Δenergy
                  <span className="formula-sup">2</span> + Δmood
                  <span className="formula-sup">2</span>
                  <span className="formula-paren">)</span>
                </div>
                <div className="formula-axes">
                  <div className="formula-axis">
                    <span className="formula-axis-label">tempo</span>
                    <div className="formula-axis-track">
                      <div
                        className="formula-axis-fill"
                        style={{ '--w': '38%', background: 'var(--current)' }}
                      ></div>
                    </div>
                  </div>
                  <div className="formula-axis">
                    <span className="formula-axis-label">energy</span>
                    <div className="formula-axis-track">
                      <div
                        className="formula-axis-fill"
                        style={{ '--w': '64%', background: 'var(--signal)' }}
                      ></div>
                    </div>
                  </div>
                  <div className="formula-axis">
                    <span className="formula-axis-label">mood</span>
                    <div className="formula-axis-track">
                      <div
                        className="formula-axis-fill"
                        style={{ '--w': '52%', background: 'var(--ember)' }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section showcase-section band-black">
        <div className="wrap">
          <div className="section-head reveal">
            <div className="eyebrow">See it in action</div>
            <h2 className="word-reveal">Built for real playlists, not toy demos.</h2>
            <p>
              Same engine, different use — from a 20-track DJ set to a lo-fi study queue, Sequencer
              finds the smoothest route through whatever you throw at it.
            </p>
          </div>

          <div className="showcase-grid reveal">
            <div className="showcase-media reveal-scale">
              <div className="showcase-thumb">
                <button
                  className="showcase-play"
                  aria-label="Play the walkthrough"
                  type="button"
                  onClick={() => navigate(to(session ? 'sequence.html' : 'auth.html?next=sequence.html'))}
                >
                  <span className="showcase-play-icon">▶</span>
                </button>
                <span className="showcase-time">1:42</span>
              </div>
              <span className="showcase-caption">Full sequencing walkthrough — tag, map, play</span>
            </div>

            <div className="showcase-list">
              <a
                href="#"
                className="showcase-item is-active"
                onClick={(e) => {
                  e.preventDefault();
                }}
              >
                <span className="showcase-item-label">Live demo</span>
                <span className="showcase-item-title">
                  Watch a 20-track library get sequenced end to end
                </span>
              </a>
              <Link
                to={to('sequence.html')}
                className="showcase-item"
                onClick={(e) => goProtected(e, 'sequence.html')}
              >
                <span className="showcase-item-label">DJ sets</span>
                <span className="showcase-item-title">
                  Keep the floor moving with zero jarring drops
                </span>
              </Link>
              <Link
                to={to('sequence.html')}
                className="showcase-item"
                onClick={(e) => goProtected(e, 'sequence.html')}
              >
                <span className="showcase-item-label">Study &amp; focus</span>
                <span className="showcase-item-title">
                  Ease from ambient into lo-fi without a jolt
                </span>
              </Link>
              <Link
                to={to('sequence.html')}
                className="showcase-item"
                onClick={(e) => goProtected(e, 'sequence.html')}
              >
                <span className="showcase-item-label">Road trips</span>
                <span className="showcase-item-title">
                  Long drives that build and settle in sync with the road
                </span>
              </Link>
            </div>
          </div>
        </div>

        <div className="tools-bg" aria-hidden="true"></div>
        <div className="wrap tools-wrap">
          <div className="section-head reveal">
            <div className="eyebrow">Smarter workflow</div>
            <h2 className="word-reveal">Smarter tags. Faster playlists.</h2>
            <p>
              Every feature exists to make the sequencing engine work with less input from you.
            </p>
          </div>

          <div className="tools-grid">
            <div className="tool-card reveal">
              <div className="tool-icon">
                <svg viewBox="0 0 32 32" fill="none">
                  <path
                    d="M6 26L14 18M18 14L26 6"
                    stroke="var(--current)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M22 4L23.2 6.8L26 8L23.2 9.2L22 12L20.8 9.2L18 8L20.8 6.8L22 4Z"
                    fill="var(--current)"
                  />
                  <path
                    d="M9 21L9.9 23.1L12 24L9.9 24.9L9 27L8.1 24.9L6 24L8.1 23.1L9 21Z"
                    fill="var(--current)"
                  />
                </svg>
              </div>
              <h3>Auto-tag from a title</h3>
              <p>
                Type a track name and Sequencer estimates tempo, energy, and mood — so you&apos;re
                not tagging blind.
              </p>
            </div>

            <div className="tool-card reveal">
              <div className="tool-icon">
                <svg viewBox="0 0 32 32" fill="none">
                  <circle cx="16" cy="16" r="10" stroke="var(--signal)" strokeWidth="2" />
                  <circle cx="16" cy="16" r="5" stroke="var(--signal)" strokeWidth="2" />
                  <circle cx="16" cy="16" r="1.4" fill="var(--signal)" />
                </svg>
              </div>
              <h3>Live distance preview</h3>
              <p>
                Hover any two tracks to see their exact distance score before you commit to an
                order.
              </p>
            </div>

            <div className="tool-card reveal">
              <div className="tool-icon">
                <svg viewBox="0 0 32 32" fill="none">
                  <circle cx="9" cy="10" r="2" fill="var(--ember)" />
                  <circle cx="9" cy="16" r="2" fill="var(--ember)" />
                  <circle cx="9" cy="22" r="2" fill="var(--ember)" />
                  <path
                    d="M16 10H27M16 16H23M16 22H27"
                    stroke="var(--ember)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <h3>Manual override</h3>
              <p>
                Drag any track out of sequence and Sequencer quietly re-routes everything around your
                move.
              </p>
            </div>

            <div className="tool-card reveal">
              <div className="tool-icon">
                <svg viewBox="0 0 32 32" fill="none">
                  <path
                    d="M5 24C5 24 8 12 16 12C24 12 27 24 27 24"
                    stroke="var(--current)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M16 12V6"
                    stroke="var(--current)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <circle cx="16" cy="4.5" r="1.6" fill="var(--current)" />
                </svg>
              </div>
              <h3>Playlist scoring</h3>
              <p>
                Every playlist gets a 0–100 smoothness score, so you know the sequence is actually
                working.
              </p>
            </div>

            <div className="tool-card reveal">
              <div className="tool-icon">
                <svg viewBox="0 0 32 32" fill="none">
                  <path
                    d="M6 8H20M20 8L15 3M20 8L15 13"
                    stroke="var(--signal)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M26 24H12M12 24L17 19M12 24L17 29"
                    stroke="var(--signal)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <h3>Export anywhere</h3>
              <p>
                Send the finished order to Spotify, Apple Music, or a plain M3U file in one click.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="cta-banner band-pink">
        <div className="wrap cta-inner reveal">
          <div>
            <div className="eyebrow">Ready when you are</div>
            <h2 className="word-reveal">Stop shuffling. Start sequencing.</h2>
          </div>
          <Link
            to={to('sequence.html')}
            className="btn btn-primary"
            onClick={(e) => goProtected(e, 'sequence.html')}
          >
            Tag your first track <span className="arrow">→</span>
          </Link>
        </div>
      </section>

      <Footer variant="full" />
    </div>
  );
}
