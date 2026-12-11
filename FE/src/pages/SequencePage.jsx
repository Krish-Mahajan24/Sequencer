import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useStore } from '../context/StoreContext';
import { resolveRoutePath, usePageSetup } from '../hooks/usePageSetup';
import { SequencerMedia } from '../services/media';
import {
  MAX_POSSIBLE_DISTANCE,
  MOOD_COLOR,
  SEED_TRACKS,
  buildSequence,
  createGeneratedCover,
  estimateFeatures,
  findTrackOnITunes,
  moodLabel,
  scoreQuality,
} from '../utils/music';

function SongCover({ track }) {
  const [fallback, setFallback] = useState(false);
  const generated = useMemo(() => createGeneratedCover(track), [track]);
  const src = !fallback && track.artwork ? track.artwork : generated;

  return (
    <div className="song-cover">
      <img
        src={src}
        alt={track.title || 'Track'}
        loading="lazy"
        onError={() => setFallback(true)}
      />
    </div>
  );
}

function dotPos(track) {
  return {
    x: ((Number(track.mood) || 0) / 10) * 100,
    y: 100 - ((Number(track.energy) || 0) / 10) * 100,
  };
}

export default function SequencePage() {
  usePageSetup({
    title: 'Sequence — Sequencer',
    bodyClass: 'theme-main theme-sequence',
  });

  const { get, set, ready, recordPlayHistory } = useStore();
  const location = useLocation();
  const to = (target) => resolveRoutePath(target, location.pathname);

  const reduceMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const savedTracks = get('library', null);
  const tracks = useMemo(
    () => (savedTracks === null ? SEED_TRACKS.map((t) => ({ ...t })) : savedTracks),
    [savedTracks]
  );
  const playlists = get('playlists', []);
  const sequences = get('sequences', []);

  // Wizard state
  const [wizStep, setWizStep] = useState(1);
  const [activePlaylistId, setActivePlaylistId] = useState(null);
  const [playlistNameInput, setPlaylistNameInput] = useState('');

  // Track form state
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [bpm, setBpm] = useState(100);
  const [energy, setEnergy] = useState(5);
  const [mood, setMood] = useState(5);
  const [titleShaking, setTitleShaking] = useState(false);
  const [selectedMeta, setSelectedMeta] = useState(null);

  // iTunes search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [searchStatus, setSearchStatus] = useState('');
  const [searchErrorMsg, setSearchErrorMsg] = useState('');

  // Sequence Lab state
  const [targetBpm, setTargetBpm] = useState(100);
  const [sequenceNameInput, setSequenceNameInput] = useState('');
  const [activeSequenceId, setActiveSequenceId] = useState(null);

  // Audio playback state
  const [previewingId, setPreviewingId] = useState(null);

  const titleInputRef = useRef(null);
  const searchWrapRef = useRef(null);
  const sequenceResultRef = useRef(null);
  const searchTimerRef = useRef(null);
  const searchSeqRef = useRef(0);
  const hydratedRef = useRef(false);
  const playbackReqRef = useRef(0);

  // Audio refs (real preview + Web Audio API demo fallback)
  const previewAudioRef = useRef(null);
  const demoCtxRef = useRef(null);
  const demoGainRef = useRef(null);
  const demoOscsRef = useRef([]);
  const demoTimeoutRef = useRef(null);

  const activePlaylist = useMemo(
    () => playlists.find((p) => String(p.id) === String(activePlaylistId)) || null,
    [playlists, activePlaylistId]
  );

  const activeSequence = useMemo(
    () => sequences.find((s) => String(s.id) === String(activeSequenceId)) || null,
    [sequences, activeSequenceId]
  );

  // Initialize audio element and cleanup
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'none';
    audio.addEventListener('ended', () => {
      setPreviewingId(null);
      SequencerMedia.status('Preview finished.');
    });
    previewAudioRef.current = audio;

    return () => {
      try {
        audio.pause();
      } catch {}
      SequencerMedia.clearStatus();
      clearTimeout(demoTimeoutRef.current);
      demoOscsRef.current.forEach((osc) => {
        try {
          osc.stop();
        } catch {}
      });
      if (demoGainRef.current) {
        try {
          demoGainRef.current.disconnect();
        } catch {}
      }
      if (demoCtxRef.current) {
        try {
          demoCtxRef.current.close();
        } catch {}
      }
    };
  }, []);

  // Hydrate old tracks via strict iTunes lookup once after store ready
  useEffect(() => {
    if (!ready || hydratedRef.current) return;
    hydratedRef.current = true;
    let cancelled = false;

    const hydrate = async () => {
      const current = get('library', null);
      if (!Array.isArray(current) || !current.length) return;

      let changed = false;
      const updated = current.map((t) => ({ ...t }));
      for (const track of updated) {
        if (cancelled) return;
        if (SequencerMedia.demoUrl(track) || (track.artwork && track.previewUrl)) continue;
        const result = await findTrackOnITunes(track, { strict: true });
        if (!result) continue;

        if (!track.artwork && (result.artworkUrl100 || result.artworkUrl60)) {
          track.artwork = (result.artworkUrl100 || result.artworkUrl60)
            .replace('100x100', '600x600')
            .replace('60x60', '600x600');
          changed = true;
        }
        if (!track.previewUrl && result.previewUrl) {
          track.previewUrl = result.previewUrl;
          changed = true;
        }
        if (!track.genre && result.primaryGenreName) {
          track.genre = result.primaryGenreName;
          changed = true;
        }
        if (!track.album && result.collectionName) {
          track.album = result.collectionName;
          changed = true;
        }
        if ((track.artwork || track.previewUrl) && !track.source) {
          track.source = 'iTunes';
          changed = true;
        }
      }
      if (changed && !cancelled) {
        set('library', updated);
      }
    };

    hydrate().catch((err) => console.warn('Track metadata repair failed:', err));
    return () => {
      cancelled = true;
    };
  }, [ready, get, set]);

  // Close search dropdown on outside click
  useEffect(() => {
    const onDocClick = (e) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setSearchDropdownOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  // Debounced iTunes search
  const handleSearchChange = (value) => {
    setSearchQuery(value);
    const query = value.trim();
    clearTimeout(searchTimerRef.current);

    if (!query) {
      setSearchDropdownOpen(false);
      setSearchStatus('');
      setSearchErrorMsg('');
      return;
    }

    setSearchStatus('Searching…');
    setSearchErrorMsg('');
    const currentSearch = ++searchSeqRef.current;

    searchTimerRef.current = setTimeout(async () => {
      try {
        const data = await SequencerMedia.search(query, 6);
        if (currentSearch !== searchSeqRef.current) return;
        setSearchResults(data.results || []);
        setSearchDropdownOpen(true);
        setSearchStatus('');
      } catch {
        if (currentSearch !== searchSeqRef.current) return;
        setSearchResults([]);
        setSearchErrorMsg(
          "Couldn't reach the music API right now — you can still tag the track manually."
        );
        setSearchDropdownOpen(true);
        setSearchStatus('');
      }
    }, 350);
  };

  const handleSelectSearchResult = (item) => {
    const nextTitle = item.trackName || '';
    const nextArtist = item.artistName || '';
    const artwork = (item.artworkUrl100 || item.artworkUrl60 || '')
      .replace('100x100', '300x300')
      .replace('60x60', '300x300');
    const genre = item.primaryGenreName || '';

    setTitle(nextTitle);
    setArtist(nextArtist);
    setSelectedMeta({
      artwork,
      previewUrl: item.previewUrl || '',
      genre,
      trackName: nextTitle,
      artistName: nextArtist,
    });

    const estimate = estimateFeatures(nextTitle, genre);
    setBpm(estimate.bpm);
    setEnergy(estimate.energy);
    setMood(estimate.mood);

    setSearchDropdownOpen(false);
    setSearchQuery('');
  };

  const handleGuessFeatures = () => {
    if (!title.trim()) {
      titleInputRef.current?.focus();
      setTitleShaking(true);
      setTimeout(() => setTitleShaking(false), 400);
      return;
    }
    const guess = estimateFeatures(title, selectedMeta?.genre || '');
    setBpm(guess.bpm);
    setEnergy(guess.energy);
    setMood(guess.mood);
  };

  const stopDemoAudio = () => {
    if (demoTimeoutRef.current) {
      clearTimeout(demoTimeoutRef.current);
      demoTimeoutRef.current = null;
    }
    demoOscsRef.current.forEach((osc) => {
      try {
        osc.stop();
      } catch {}
    });
    demoOscsRef.current = [];
    if (demoGainRef.current) {
      try {
        demoGainRef.current.disconnect();
      } catch {}
      demoGainRef.current = null;
    }
  };

  const stopPreview = () => {
    const audio = previewAudioRef.current;
    if (audio) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {}
    }
    stopDemoAudio();
    setPreviewingId(null);
  };

  const playDemoAudio = async (track) => {
    stopDemoAudio();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error('Web Audio API unavailable');
    if (!demoCtxRef.current) {
      demoCtxRef.current = new AudioCtx();
    }
    const ctx = demoCtxRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const trackBpm = Number(track.bpm) || 100;
    const beat = 60 / trackBpm;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.16;
    masterGain.connect(ctx.destination);
    demoGainRef.current = masterGain;

    const baseFrequency = 180 + (Number(track.energy) || 5) * 18;
    const notes = [1, 1.25, 1.5, 1.25, 1.125, 1.5, 1.75, 1.5];
    const startTime = ctx.currentTime + 0.03;

    notes.forEach((multiplier, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = track.energy >= 7 ? 'sawtooth' : 'sine';
      osc.frequency.value = baseFrequency * multiplier;

      const start = startTime + index * beat;
      const end = start + beat * 0.82;

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(start);
      osc.stop(end);
      demoOscsRef.current.push(osc);
    });

    const idStr = String(track.id);
    setPreviewingId(idStr);
    demoTimeoutRef.current = setTimeout(() => {
      setPreviewingId((cur) => {
        if (cur === idStr) {
          stopDemoAudio();
          return null;
        }
        return cur;
      });
    }, beat * 8 * 1000);
  };

  const playTrack = async (id) => {
    let track = tracks.find((t) => String(t.id) === String(id));
    if (!track) return;

    const currentReq = ++playbackReqRef.current;
    if (previewingId === String(track.id)) {
      stopPreview();
      SequencerMedia.status('Playback paused.');
      return;
    }

    stopPreview();
    const audio = previewAudioRef.current;
    if (!audio) return;

    SequencerMedia.prime(audio);
    SequencerMedia.status('Loading preview…');
    const demo = SequencerMedia.demoUrl(track);

    if (demo) {
      try {
        await SequencerMedia.play(audio, demo);
        if (currentReq !== playbackReqRef.current) return;
        recordPlayHistory(track);
        setPreviewingId(String(track.id));
        SequencerMedia.status('Playing generated demo: ' + track.title);
        return;
      } catch (err) {
        if (currentReq !== playbackReqRef.current) return;
        console.warn('Demo WAV failed, falling back to Web Audio:', err);
      }
    }

    try {
      let url = track.previewUrl;
      if (!url) {
        const result = await findTrackOnITunes(track, { strict: true });
        url = result?.previewUrl;
        if (result && url) {
          const repaired = {
            ...track,
            previewUrl: url,
            artwork:
              !track.artwork && (result.artworkUrl100 || result.artworkUrl60)
                ? (result.artworkUrl100 || result.artworkUrl60)
                    .replace('100x100', '600x600')
                    .replace('60x60', '600x600')
                : track.artwork,
            genre: !track.genre && result.primaryGenreName ? result.primaryGenreName : track.genre,
          };
          track = repaired;
          set(
            'library',
            tracks.map((t) => (String(t.id) === String(track.id) ? repaired : t))
          );
        }
      }

      if (currentReq !== playbackReqRef.current) return;
      if (url) {
        try {
          await SequencerMedia.play(audio, url);
        } catch (err) {
          if (currentReq !== playbackReqRef.current) return;
          if (err?.name === 'NotAllowedError') throw err;
          const result = await findTrackOnITunes(track, { strict: true });
          if (currentReq !== playbackReqRef.current) return;
          if (!result?.previewUrl || result.previewUrl === url) throw err;
          const repaired = { ...track, previewUrl: result.previewUrl };
          track = repaired;
          set(
            'library',
            tracks.map((t) => (String(t.id) === String(track.id) ? repaired : t))
          );
          await SequencerMedia.play(audio, repaired.previewUrl);
        }
        if (currentReq !== playbackReqRef.current) return;
        recordPlayHistory(track);
        setPreviewingId(String(track.id));
        SequencerMedia.status('Playing song preview: ' + track.title);
        return;
      }
    } catch (err) {
      if (currentReq !== playbackReqRef.current) return;
      console.warn('Preview playback failed:', err);
    }

    try {
      await playDemoAudio(track);
      if (currentReq !== playbackReqRef.current) return;
      recordPlayHistory(track);
      SequencerMedia.status('Playing generated demo: ' + track.title);
    } catch (err) {
      if (currentReq !== playbackReqRef.current) return;
      console.warn('Demo audio failed:', err);
      stopPreview();
      SequencerMedia.status(SequencerMedia.errorMessage(err));
    }
  };

  const handleToggleLike = (id) => {
    set(
      'library',
      tracks.map((t) => (String(t.id) === String(id) ? { ...t, liked: !t.liked } : t))
    );
  };

  const handleRemoveTrack = (id) => {
    if (previewingId === String(id)) stopPreview();
    set(
      'library',
      tracks.filter((t) => String(t.id) !== String(id))
    );
  };

  const handleCreatePlaylist = () => {
    const name = (playlistNameInput || `Playlist ${playlists.length + 1}`).trim();
    const newPlaylist = {
      id: `pl_${Date.now()}`,
      name,
      trackIds: [],
      createdAt: new Date().toISOString(),
    };
    set('playlists', [...playlists, newPlaylist]);
    setActivePlaylistId(newPlaylist.id);
    setWizStep(2);
    setTimeout(() => titleInputRef.current?.focus(), 0);
  };

  const handleContinuePlaylist = (playlist) => {
    setActivePlaylistId(playlist.id);
    setWizStep(2);
    setTimeout(() => titleInputRef.current?.focus(), 0);
  };

  const handleRemovePlaylist = (id) => {
    set(
      'playlists',
      playlists.filter((p) => String(p.id) !== String(id))
    );
    if (String(activePlaylistId) === String(id)) {
      setActivePlaylistId(null);
      setWizStep(1);
      setPlaylistNameInput('');
    }
  };

  const handleAddTrackSubmit = (e) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      titleInputRef.current?.focus();
      return;
    }

    const newTrack = {
      id: `t${Date.now()}${Math.floor(Math.random() * 1000)}`,
      title: trimmedTitle,
      artist: artist.trim(),
      bpm: Number(bpm),
      energy: Number(energy),
      mood: Number(mood),
      artwork: selectedMeta ? selectedMeta.artwork : '',
      previewUrl: selectedMeta ? selectedMeta.previewUrl : '',
      genre: selectedMeta ? selectedMeta.genre : '',
      source: selectedMeta ? 'iTunes' : 'Tagged',
      liked: false,
    };

    set('library', [...tracks, newTrack]);

    if (activePlaylist) {
      set(
        'playlists',
        playlists.map((p) => {
          if (String(p.id) !== String(activePlaylist.id)) return p;
          const ids = Array.isArray(p.trackIds) ? p.trackIds : [];
          if (ids.some((id) => String(id) === String(newTrack.id))) return p;
          return { ...p, trackIds: [...ids, newTrack.id] };
        })
      );
    }

    setTitle('');
    setArtist('');
    setBpm(100);
    setEnergy(5);
    setMood(5);
    setSelectedMeta(null);
    titleInputRef.current?.focus();
  };

  const handleCreateSequence = () => {
    if (tracks.length < 2) return;
    const result = buildSequence(tracks, Number(targetBpm || 100));
    if (!result) return;

    const seqObj = {
      id: `seq_${Date.now()}`,
      name: (sequenceNameInput || `Flow ${sequences.length + 1}`).trim(),
      tempo: Number(targetBpm || 100),
      trackIds: result.order.map((t) => t.id),
      transitions: result.transitions,
      smoothness: result.smoothness,
      createdAt: new Date().toISOString(),
    };

    set('sequences', [...sequences, seqObj]);
    setSequenceNameInput('');
    setActiveSequenceId(seqObj.id);
    setTimeout(() => {
      sequenceResultRef.current?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }, 50);
  };

  const handleViewSequence = (id) => {
    setActiveSequenceId(id);
    setTimeout(() => {
      sequenceResultRef.current?.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }, 50);
  };

  const handleRemoveSequence = (id) => {
    set(
      'sequences',
      sequences.filter((s) => String(s.id) !== String(id))
    );
    if (String(activeSequenceId) === String(id)) {
      setActiveSequenceId(null);
    }
  };

  // Computed stats
  const stats = useMemo(() => {
    if (!tracks.length) {
      return { count: 0, bpmRange: '—', avgEnergy: '—', spread: '—' };
    }
    const bpms = tracks.map((t) => Number(t.bpm) || 0);
    const energies = tracks.map((t) => Number(t.energy) || 0);
    const moods = tracks.map((t) => Number(t.mood) || 0);
    return {
      count: tracks.length,
      bpmRange: `${Math.min(...bpms)}–${Math.max(...bpms)}`,
      avgEnergy: (energies.reduce((a, b) => a + b, 0) / energies.length).toFixed(1),
      spread: `${Math.max(...moods) - Math.min(...moods)} / 10`,
    };
  }, [tracks]);

  // Scatter edge lines
  const scatterLines = useMemo(() => {
    if (!activeSequence || !activeSequence.trackIds || activeSequence.trackIds.length < 2) {
      return [];
    }
    const byId = new Map(tracks.map((t) => [String(t.id), t]));
    const pts = activeSequence.trackIds
      .map((id) => byId.get(String(id)))
      .filter(Boolean)
      .map(dotPos);
    if (pts.length < 2) return [];
    const lines = [];
    for (let i = 0; i < pts.length - 1; i++) {
      lines.push({ a: pts[i], b: pts[i + 1], idx: i });
    }
    return lines;
  }, [activeSequence, tracks]);

  // Sequence result ordered tracks & transition map
  const orderedSeqTracks = useMemo(() => {
    if (!activeSequence) return [];
    const byId = new Map(tracks.map((t) => [String(t.id), t]));
    return (activeSequence.trackIds || []).map((id) => byId.get(String(id))).filter(Boolean);
  }, [activeSequence, tracks]);

  const transitionsById = useMemo(() => {
    if (!activeSequence) return new Map();
    return new Map(
      (activeSequence.transitions || []).map((t) => [`${t.fromId}->${t.toId}`, t])
    );
  }, [activeSequence]);

  const canSequence = tracks.length >= 2;

  return (
    <div className="theme-main theme-sequence">
      <div className="wave-bg" aria-hidden="true"></div>
      <div className="grain" aria-hidden="true"></div>

      <Navbar active="sequence" />

      <header className="wrap page-head">
        <div className="eyebrow reveal">The sequencing engine</div>
        <h1 className="reveal">Tag every track. Watch the map fill in.</h1>
        <p className="reveal">
          Title, tempo, energy, and mood — that&apos;s all Sequencer needs. Add a track and it
          lands on the map instantly, plotted against everything else you&apos;ve tagged, ready to
          thread into a flow.
        </p>
      </header>

      <main className="wrap page-body">
        <aside className="form-card reveal-left" id="trackFormCard">
          <div className="wizard-steps">
            <span
              className={`wizard-step${wizStep === 1 ? ' is-active' : ''}`}
              id="wizStep1Tab"
            >
              1 · Playlist
            </span>
            <span
              className={`wizard-step${wizStep === 2 ? ' is-active' : ''}`}
              id="wizStep2Tab"
            >
              2 · Add tracks
            </span>
          </div>

          <div id="playlistStep" style={{ display: wizStep === 1 ? 'block' : 'none' }}>
            <h2>Start a playlist</h2>
            <p className="form-sub">
              Name it first — then drop your favorite tracks straight in. Every track you add also
              lands in your library, so it shows up on the map and in Flow Lab.
            </p>

            <div className="field">
              <label htmlFor="playlistName">Playlist name</label>
              <input
                type="text"
                id="playlistName"
                placeholder="e.g. Late Night Drive"
                autoComplete="off"
                value={playlistNameInput}
                onChange={(e) => setPlaylistNameInput(e.target.value)}
              />
            </div>

            <button
              type="button"
              id="createPlaylist"
              className="btn btn-primary"
              onClick={handleCreatePlaylist}
            >
              Create &amp; add tracks <span className="arrow">→</span>
            </button>

            <div id="playlistStepList" style={{ marginTop: '24px' }}>
              <div
                className="wizard-subhead"
                id="existingPlaylistsHead"
                style={{ display: playlists.length ? 'block' : 'none' }}
              >
                Continue an existing playlist
              </div>
              <div id="playlistList">
                {playlists.length ? (
                  playlists
                    .slice()
                    .reverse()
                    .map((pl) => {
                      const ids = Array.isArray(pl.trackIds) ? pl.trackIds : [];
                      return (
                        <div key={pl.id} className="song-row" data-playlist-id={pl.id}>
                          <div className="song-main">
                            <div>
                              <div className="song-title">{pl.name}</div>
                              <div className="song-artist">
                                {ids.length} track{ids.length === 1 ? '' : 's'}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm playlist-continue-btn"
                            onClick={() => handleContinuePlaylist(pl)}
                          >
                            Add tracks
                          </button>
                          <button
                            type="button"
                            className="row-remove"
                            aria-label={`Delete ${pl.name}`}
                            onClick={() => handleRemovePlaylist(pl.id)}
                          >
                            ×
                          </button>
                        </div>
                      );
                    })
                ) : (
                  <p className="form-sub">No playlists yet.</p>
                )}
              </div>
            </div>
          </div>

          <div id="addTrackStep" style={{ display: wizStep === 2 ? 'block' : 'none' }}>
            <div className="active-playlist-banner">
              <div>
                <span className="active-playlist-label">Adding tracks to</span>
                <span className="active-playlist-name" id="activePlaylistName">
                  {activePlaylist?.name || '—'}
                </span>
              </div>
              <button
                type="button"
                className="wizard-back"
                id="backToPlaylists"
                onClick={() => {
                  setActivePlaylistId(null);
                  setWizStep(1);
                  setPlaylistNameInput('');
                }}
              >
                Change
              </button>
            </div>

            <p className="form-sub">
              Search a real song to pull its title, artist, artwork, and preview — Sequencer
              estimates tempo/energy/mood from its genre. Or skip the search and tag anything by
              hand.
            </p>

            <form id="trackForm" noValidate onSubmit={handleAddTrackSubmit}>
              <div className="field search-wrap" ref={searchWrapRef}>
                <label htmlFor="fSearch">
                  Find a real song <span className="val">via iTunes API</span>
                </label>
                <input
                  type="text"
                  id="fSearch"
                  placeholder="Search a title or artist…"
                  autoComplete="off"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                />
                <div className="search-results" id="searchResults" hidden={!searchDropdownOpen}>
                  {searchErrorMsg ? (
                    <div className="search-empty">{searchErrorMsg}</div>
                  ) : !searchResults.length ? (
                    <div className="search-empty">
                      No matches — try a different search, or tag the track by hand below.
                    </div>
                  ) : (
                    searchResults.map((result, index) => (
                      <button
                        key={`${result.trackId || result.trackName}-${index}`}
                        type="button"
                        className="search-result-item"
                        onClick={() => handleSelectSearchResult(result)}
                      >
                        <img
                          className="search-result-thumb"
                          src={result.artworkUrl60 || ''}
                          alt=""
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.style.visibility = 'hidden';
                          }}
                        />
                        <span className="search-result-meta">
                          <span className="search-result-title">
                            {result.trackName || 'Untitled'}
                          </span>
                          <span className="search-result-artist">
                            {result.artistName || ''}
                            {result.primaryGenreName ? ` · ${result.primaryGenreName}` : ''}
                          </span>
                        </span>
                      </button>
                    ))
                  )}
                </div>
                <div className="search-status" id="searchStatus">
                  {searchStatus}
                </div>
              </div>

              {selectedMeta && (
                <div id="matchedPreview" className="matched-preview" style={{ display: 'flex' }}>
                  <img id="matchedArt" src={selectedMeta.artwork || ''} alt="" />
                  <div className="matched-meta">
                    <div className="matched-title" id="matchedTitle">
                      {selectedMeta.trackName || title}
                    </div>
                    <div className="matched-sub" id="matchedSub">
                      {[selectedMeta.artistName, selectedMeta.genre].filter(Boolean).join(' · ') ||
                        'Matched via iTunes'}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="matched-clear"
                    id="matchedClear"
                    aria-label="Clear match"
                    onClick={() => setSelectedMeta(null)}
                  >
                    ×
                  </button>
                </div>
              )}

              <div className="field">
                <label htmlFor="fTitle">Title</label>
                <input
                  ref={titleInputRef}
                  type="text"
                  id="fTitle"
                  name="title"
                  placeholder="e.g. Low Tide"
                  autoComplete="off"
                  required
                  className={titleShaking ? 'shake' : ''}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="fArtist">
                  Artist <span className="val">optional</span>
                </label>
                <input
                  type="text"
                  id="fArtist"
                  name="artist"
                  placeholder="e.g. Nightbound"
                  autoComplete="off"
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                />
              </div>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                id="guessBtn"
                style={{ width: '100%', justifyContent: 'center', marginBottom: '18px' }}
                onClick={handleGuessFeatures}
              >
                ✦ Estimate tempo, energy &amp; mood from title
              </button>

              <div className="field">
                <label htmlFor="fBpm">
                  Tempo{' '}
                  <span className="val" id="fBpmVal">
                    {bpm} bpm
                  </span>
                </label>
                <input
                  type="range"
                  id="fBpm"
                  name="bpm"
                  min="60"
                  max="180"
                  step="1"
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                />
              </div>

              <div className="field">
                <label htmlFor="fEnergy">
                  Energy{' '}
                  <span className="val" id="fEnergyVal">
                    {energy} / 10
                  </span>
                </label>
                <input
                  type="range"
                  id="fEnergy"
                  name="energy"
                  min="0"
                  max="10"
                  step="1"
                  value={energy}
                  onChange={(e) => setEnergy(Number(e.target.value))}
                />
              </div>

              <div className="field">
                <label htmlFor="fMood">
                  Mood{' '}
                  <span className="val" id="fMoodVal">
                    {moodLabel(mood)}
                  </span>
                </label>
                <input
                  type="range"
                  id="fMood"
                  name="mood"
                  min="0"
                  max="10"
                  step="1"
                  value={mood}
                  onChange={(e) => setMood(Number(e.target.value))}
                />
              </div>

              <button type="submit" className="btn btn-primary">
                Add to playlist &amp; library <span className="arrow">→</span>
              </button>
            </form>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              id="finishPlaylist"
              style={{ width: '100%', justifyContent: 'center', marginTop: '10px' }}
              onClick={() => {
                setActivePlaylistId(null);
                setWizStep(1);
                setPlaylistNameInput('');
              }}
            >
              Done — view playlists
            </button>
          </div>
        </aside>

        <div className="library-main reveal-right">
          <div className="stats-bar" id="statsBar">
            <div className="stats-item">
              <span className="stats-num" id="statCount">
                {stats.count}
              </span>
              <span className="stats-label">tracks tagged</span>
            </div>
            <div className="stats-item">
              <span className="stats-num" id="statBpm">
                {stats.bpmRange}
              </span>
              <span className="stats-label">tempo range</span>
            </div>
            <div className="stats-item">
              <span className="stats-num" id="statEnergy">
                {stats.avgEnergy}
              </span>
              <span className="stats-label">avg energy</span>
            </div>
            <div className="stats-item">
              <span className="stats-num" id="statSpread">
                {stats.spread}
              </span>
              <span className="stats-label">mood spread</span>
            </div>
          </div>

          <div className="scatter-card" id="track-map">
            <div className="scatter-card-label">
              <span id="scatterLabel">Energy × Mood map</span>
              <span className="scatter-card-hint" id="scatterHint">
                {scatterLines.length && activeSequence
                  ? `Showing "${activeSequence.name}" — start to finish`
                  : 'Hover a point for the track'}
              </span>
            </div>
            <div className="scatter-plot" id="scatterPlot">
              <div className="scatter-gridline" style={{ top: '50%' }}></div>
              <div className="scatter-gridline vertical" style={{ left: '50%' }}></div>
              <span className="scatter-axis-label axis-top">high energy</span>
              <span className="scatter-axis-label axis-bottom">low energy</span>
              <span className="scatter-axis-label axis-left">chill</span>
              <span className="scatter-axis-label axis-right">peak</span>

              <svg
                id="scatterEdges"
                className="scatter-edges"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                {scatterLines.map(({ a, b, idx }) => (
                  <line
                    key={idx}
                    x1={a.x.toFixed(2)}
                    y1={a.y.toFixed(2)}
                    x2={b.x.toFixed(2)}
                    y2={b.y.toFixed(2)}
                    className="edge-line"
                    style={{ animationDelay: `${Math.min(idx, 20) * 0.04}s` }}
                  />
                ))}
              </svg>

              {!tracks.length && (
                <div className="scatter-empty" id="scatterEmpty" style={{ display: 'flex' }}>
                  Add a track to see it plotted here
                </div>
              )}

              {tracks.map((track, index) => {
                const pos = dotPos(track);
                const label = moodLabel(track.mood);
                return (
                  <div
                    key={track.id}
                    className="scatter-dot"
                    style={{
                      left: `${pos.x}%`,
                      top: `${pos.y}%`,
                      background: MOOD_COLOR[label],
                      ...(reduceMotion
                        ? {}
                        : { animationDelay: `${Math.min(index, 12) * 0.03}s` }),
                    }}
                    data-label={`${track.title} · ${track.bpm} bpm · ${label}`}
                  />
                );
              })}
            </div>
          </div>

          <div className="list-head">
            <h2>Your tracks</h2>
            <span className="count-badge" id="listCount">
              {tracks.length} track{tracks.length === 1 ? '' : 's'}
            </span>
          </div>

          <div id="songList">
            {!tracks.length ? (
              <div className="empty-state">
                <div className="eyebrow">Nothing tagged yet</div>
                <h3>Your library is empty</h3>
                <p>
                  Add a track on the left — title, tempo, energy, and mood — and it&apos;ll show up
                  here and on the map above.
                </p>
              </div>
            ) : (
              tracks.map((track) => {
                const isPlaying = previewingId === String(track.id);
                return (
                  <div key={track.id} className="song-row" data-id={track.id}>
                    <div className="song-main">
                      <button
                        type="button"
                        className={`play-btn${isPlaying ? ' playing' : ''}`}
                        aria-label={`Play ${track.title}`}
                        title={track.previewUrl ? 'Play preview' : 'Play demo preview'}
                        onClick={() => playTrack(track.id)}
                      >
                        {isPlaying ? '❚❚' : '▶'}
                      </button>

                      <SongCover track={track} />

                      <div className="song-info">
                        <div className="song-title">{track.title}</div>
                        <div className="song-artist">{track.artist || 'Unknown artist'}</div>
                      </div>
                    </div>

                    <div className="stat">
                      <div className="stat-val">{track.bpm}</div>
                      <div className="stat-label">bpm</div>
                    </div>

                    <div className="stat">
                      <div className="stat-val">{track.energy}/10</div>
                      <div className="stat-label">energy</div>
                    </div>

                    <span className="mood-chip">{moodLabel(track.mood)}</span>

                    <span className="genre-chip">{track.genre || '—'}</span>

                    <button
                      type="button"
                      className={`like-btn${track.liked ? ' liked' : ''}`}
                      aria-label={`${track.liked ? 'Unlike' : 'Like'} ${track.title}`}
                      title={track.liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
                      onClick={() => handleToggleLike(track.id)}
                    >
                      {track.liked ? '♥' : '♡'}
                    </button>

                    <button
                      type="button"
                      className="row-remove"
                      aria-label={`Remove ${track.title}`}
                      title="Remove track"
                      onClick={() => handleRemoveTrack(track.id)}
                    >
                      ×
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="list-head" style={{ marginTop: '44px' }}>
            <h2>Build your flow</h2>
          </div>

          <section className="workbench workbench-single">
            <div className="route-card">
              <div className="eyebrow">Flow Lab · the anti-cheat algorithm</div>
              <h2>Build a sequence</h2>
              <p className="form-sub">
                Sequencer treats every track as a node and the tempo/energy/mood gap between any
                two tracks as an edge weight. Pick a starting tempo — it walks the nearest unplayed
                node each step (nearest-neighbor), then runs a 2-opt pass that swaps segments of
                the route to iron out any remaining big jumps.
              </p>
              <label className="field-label">
                Start near tempo <span id="targetBpmVal">{targetBpm} bpm</span>
              </label>
              <input
                id="targetBpm"
                type="range"
                min="60"
                max="180"
                value={targetBpm}
                style={{ width: '100%' }}
                onChange={(e) => setTargetBpm(Number(e.target.value))}
              />
              <input
                id="sequenceName"
                className="field-input"
                placeholder="Sequence name"
                style={{ marginTop: '12px' }}
                value={sequenceNameInput}
                onChange={(e) => setSequenceNameInput(e.target.value)}
              />
              <button
                type="button"
                id="createSequence"
                className="btn btn-primary"
                style={{ marginTop: '12px' }}
                disabled={!canSequence}
                onClick={handleCreateSequence}
              >
                Sequence my library <span className="arrow">→</span>
              </button>
              <p className="form-sub" id="sequenceHint" style={{ marginTop: '8px', fontSize: '12px' }}>
                {canSequence
                  ? 'Sequencer walks the nearest unplayed track each step, starting near your target tempo, then refines the route with 2-opt.'
                  : 'Tag at least 2 tracks to build a sequence.'}
              </p>
              <div id="sequenceList" style={{ marginTop: '16px' }}>
                {sequences.length ? (
                  sequences
                    .slice()
                    .reverse()
                    .map((seq) => (
                      <div key={seq.id} className="song-row" data-sequence-id={seq.id}>
                        <div className="song-main">
                          <div>
                            <div className="song-title">{seq.name}</div>
                            <div className="song-artist">
                              {seq.tempo} bpm start · {(seq.trackIds || []).length} tracks ·{' '}
                              {seq.smoothness ?? '—'}% smooth
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleViewSequence(seq.id)}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          className="row-remove"
                          aria-label={`Delete ${seq.name}`}
                          onClick={() => handleRemoveSequence(seq.id)}
                        >
                          ×
                        </button>
                      </div>
                    ))
                ) : (
                  <p className="form-sub">No sequences yet.</p>
                )}
              </div>
            </div>
          </section>

          <section
            ref={sequenceResultRef}
            className="reveal in-view"
            id="sequenceResult"
            style={{ display: activeSequence ? 'block' : 'none', marginTop: '32px' }}
          >
            {activeSequence && (
              <>
                <div className="list-head">
                  <h2>
                    Sequence result —{' '}
                    <span id="sequenceResultName">{activeSequence.name}</span>
                  </h2>
                  <span className="count-badge" id="sequenceResultCount">
                    {orderedSeqTracks.length} track{orderedSeqTracks.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="score-panel">
                  <div className="score-number" id="scoreNumber">
                    {orderedSeqTracks.length ? activeSequence.smoothness : '—'}
                  </div>
                  <div className="score-meta">
                    <div className="score-label">Transition smoothness score</div>
                    <p id="scoreExplain">
                      <strong style={{ color: 'var(--chalk)' }}>
                        {scoreQuality(activeSequence.smoothness || 0)}.
                      </strong>{' '}
                      Every consecutive pair&apos;s distance across normalized tempo, energy, and
                      mood is averaged, then converted to a 0–100 score.
                    </p>
                  </div>
                </div>

                <div className="route-list" id="routeList">
                  {!orderedSeqTracks.length ? (
                    <p className="form-sub">
                      Some tracks in this sequence have been removed from your library.
                    </p>
                  ) : (
                    orderedSeqTracks.map((track, index) => {
                      const prev = orderedSeqTracks[index - 1];
                      const trans = prev ? transitionsById.get(`${prev.id}->${track.id}`) : null;
                      const jumpPct = trans
                        ? Math.round((1 - trans.distance / MAX_POSSIBLE_DISTANCE) * 100)
                        : null;
                      const deltaText = trans
                        ? `Δ${trans.deltaBpm} bpm · Δ${trans.deltaEnergy} energy · Δ${trans.deltaMood} mood`
                        : 'Start';

                      return (
                        <div key={track.id} className="route-item">
                          <span className="route-index">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <div className="route-track">
                            <div className="song-title">{track.title}</div>
                            <div className="song-artist">
                              {track.artist || 'Unknown artist'} · {track.bpm} bpm ·{' '}
                              {moodLabel(track.mood)}
                            </div>
                          </div>
                          <div className="route-transition">
                            {trans ? (
                              <span className="route-jump-chip">{jumpPct}% smooth</span>
                            ) : (
                              <span className="route-start-chip">Start</span>
                            )}
                            <span className="route-delta">{deltaText}</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div
                  className="route-actions"
                  id="sequenceCta"
                  style={{
                    justifyContent: 'flex-end',
                    display: orderedSeqTracks.length ? 'flex' : 'none',
                  }}
                >
                  <Link to={to('library.html')} className="btn btn-primary">
                    View in Library <span className="arrow">→</span>
                  </Link>
                </div>
              </>
            )}
          </section>
        </div>
      </main>

      <Footer variant="compact" />
    </div>
  );
}
