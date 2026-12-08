import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useStore } from '../context/StoreContext';
import { resolveRoutePath, usePageSetup } from '../hooks/usePageSetup';
import { SequencerMedia } from '../services/media';
import {
  MAX_POSSIBLE_DISTANCE,
  fetchWikipediaArtistImage,
  findTrackOnITunes,
  gradientFor,
  moodLabel,
  recomputeSequenceMetrics,
} from '../utils/music';

function TrackArt({ track, className }) {
  const [hidden, setHidden] = useState(false);

  if (track.artwork && !hidden) {
    return (
      <img
        className={className}
        src={track.artwork}
        alt=""
        loading="lazy"
        onError={() => setHidden(true)}
      />
    );
  }

  return (
    <div
      className={className}
      style={{ background: gradientFor((track.title || '') + (track.artist || '')) }}
    />
  );
}

function EmptyBlock({ title, body, href, cta }) {
  const location = useLocation();
  const to = (target) => resolveRoutePath(target, location.pathname);
  return (
    <div className="lib-empty" style={{ gridColumn: '1/-1' }}>
      <strong>{title}</strong>
      <p>{body}</p>
      <Link className="btn btn-secondary btn-sm" to={to(href)}>
        {cta} <span className="arrow">→</span>
      </Link>
    </div>
  );
}

export default function LibraryPage() {
  usePageSetup({
    title: 'Library — Sequencer',
    bodyClass: 'theme-main theme-library',
  });

  const { get, set, ready, recordPlayHistory } = useStore();
  const location = useLocation();
  const to = (target) => resolveRoutePath(target, location.pathname);

  const library = get('library', []);
  const playlists = get('playlists', []);
  const sequences = get('sequences', []);

  const [activeTab, setActiveTab] = useState('overview');
  const [railFilter, setRailFilter] = useState('all');
  const [railQuery, setRailQuery] = useState('');
  const [artistFilter, setArtistFilter] = useState(null);
  const [currentDetail, setCurrentDetail] = useState(null); // { kind, id }
  const [playingId, setPlayingId] = useState(null);

  const audioRef = useRef(null);
  const tabsRef = useRef(null);
  const repairedRef = useRef(false);
  const playbackReqRef = useRef(0);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      SequencerMedia.clearStatus();
    };
  }, []);

  const libraryById = useMemo(() => {
    const map = new Map();
    library.forEach((track) => map.set(String(track.id), track));
    return map;
  }, [library]);

  const resolveTracks = useCallback(
    (item) => {
      const ids = item?.trackIds || [];
      const inline = new Map((item?.tracks || []).map((t) => [String(t.id), t]));
      return ids
        .map((id) => libraryById.get(String(id)) || inline.get(String(id)))
        .filter(Boolean);
    },
    [libraryById]
  );

  const artistEntries = useMemo(() => {
    const map = new Map();
    library.forEach((track) => {
      const name =
        track.artist && String(track.artist).trim()
          ? String(track.artist).trim()
          : 'Unknown artist';
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(track);
    });
    return Array.from(map.entries());
  }, [library]);

  // Repair missing metadata + fetch Wikipedia artist images once after store ready
  useEffect(() => {
    if (!ready || repairedRef.current) return;
    repairedRef.current = true;
    let cancelled = false;

    const runRepair = async () => {
      let currentLib = get('library', []);
      let changed = false;

      const tracksToRepair = currentLib.filter(
        (track) =>
          track.title &&
          !SequencerMedia.demoUrl(track) &&
          (!track.artwork || !track.previewUrl)
      );

      if (tracksToRepair.length) {
        const updated = currentLib.map((t) => ({ ...t }));
        for (const track of updated) {
          if (cancelled) return;
          if (!track.title || (track.artwork && track.previewUrl)) continue;
          const result = await findTrackOnITunes(track);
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
          if (!track.artist && result.artistName) {
            track.artist = result.artistName;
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
          if (track.artwork || track.previewUrl) {
            track.source = track.source || 'iTunes';
          }
        }
        if (changed && !cancelled) {
          currentLib = updated;
          set('library', updated);
        }
      }

      // Load missing Wikipedia artist images
      const artistGroups = new Map();
      currentLib.forEach((track) => {
        const name =
          track.artist && String(track.artist).trim()
            ? String(track.artist).trim()
            : 'Unknown artist';
        if (!artistGroups.has(name)) artistGroups.set(name, []);
        artistGroups.get(name).push(track);
      });

      for (const [artistName, artistTracks] of artistGroups.entries()) {
        if (cancelled) return;
        if (!artistName || artistName === 'Unknown artist') continue;
        if (artistTracks.some((t) => t.artistImage)) continue;

        const existingImage =
          artistTracks.find((t) => t.artistImage)?.artistImage ||
          artistTracks.find((t) => t.artwork)?.artwork ||
          '';
        const wikiImage = await fetchWikipediaArtistImage(artistName);
        const finalImage = wikiImage || existingImage || '';
        if (!finalImage || cancelled) continue;

        let imgChanged = false;
        currentLib = currentLib.map((track) => {
          const trackArtist = String(track.artist || '').trim();
          if (
            trackArtist.toLowerCase() === artistName.toLowerCase() &&
            track.artistImage !== finalImage
          ) {
            imgChanged = true;
            return { ...track, artistImage: finalImage };
          }
          return track;
        });

        if (imgChanged && !cancelled) {
          set('library', currentLib);
        }
      }
    };

    runRepair().catch((error) => {
      console.warn('Library metadata repair failed:', error);
    });

    return () => {
      cancelled = true;
    };
  }, [ready, get, set]);

  const railItems = useMemo(() => {
    let items = [
      ...playlists.map((p) => ({ ...p, __kind: 'Playlist' })),
      ...sequences.map((s) => ({ ...s, __kind: 'Sequence' })),
    ];
    if (railFilter === 'playlists') {
      items = items.filter((item) => item.__kind === 'Playlist');
    } else if (railFilter === 'sequences') {
      items = items.filter((item) => item.__kind === 'Sequence');
    }
    if (railQuery.trim()) {
      const q = railQuery.trim().toLowerCase();
      items = items.filter((item) => (item.name || '').toLowerCase().includes(q));
    }
    items.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return items;
  }, [playlists, sequences, railFilter, railQuery]);

  const likedTracks = useMemo(() => {
    let list = library.filter((t) => t.liked === true).slice().reverse();
    if (artistFilter) {
      list = list.filter((t) => (t.artist || 'Unknown artist') === artistFilter);
    }
    return list;
  }, [library, artistFilter]);

  const totalLikedCount = useMemo(
    () => library.filter((t) => t.liked === true).length,
    [library]
  );

  const recentTracks = useMemo(() => library.slice(-8).reverse(), [library]);

  const switchTab = (tab, scrollToTabs = false) => {
    setActiveTab(tab);
    if (scrollToTabs && tabsRef.current) {
      window.scrollTo({
        top: tabsRef.current.offsetTop - 90,
        behavior: 'smooth',
      });
    }
  };

  const handleNewPlaylist = () => {
    const name = (window.prompt('Playlist name') || '').trim();
    if (!name) return;
    const next = [
      ...playlists,
      {
        id: 'pl_' + Date.now(),
        name,
        trackIds: [],
        tracks: [],
        createdAt: new Date().toISOString(),
      },
    ];
    set('playlists', next);
  };

  const handleToggleLike = (id) => {
    const next = library.map((item) =>
      String(item.id) === String(id) ? { ...item, liked: item.liked !== true } : item
    );
    set('library', next);
  };

  const handleRemoveTrack = (id) => {
    if (playingId === String(id) && audioRef.current) {
      audioRef.current.pause();
      setPlayingId(null);
    }
    const next = library.filter((t) => String(t.id) !== String(id));
    set('library', next);
  };

  const playTrack = async (id) => {
    const audio = audioRef.current;
    if (!audio) return;
    let track = library.find((t) => String(t.id) === String(id));
    if (!track) return;

    const currentReq = ++playbackReqRef.current;
    if (playingId === String(id) && !audio.paused) {
      audio.pause();
      setPlayingId(null);
      SequencerMedia.status('Playback paused.');
      return;
    }

    audio.pause();
    setPlayingId(null);
    SequencerMedia.prime(audio);
    SequencerMedia.status('Loading preview…');
    const demo = SequencerMedia.demoUrl(track);

    try {
      let url = demo || track.previewUrl;
      if (!url) {
        const result = await findTrackOnITunes(track);
        url = result?.previewUrl;
        if (url) {
          const updatedTrack = {
            ...track,
            previewUrl: url,
            artwork:
              !track.artwork && result.artworkUrl100
                ? result.artworkUrl100.replace('100x100', '600x600')
                : track.artwork,
          };
          track = updatedTrack;
          set(
            'library',
            library.map((t) => (String(t.id) === String(id) ? updatedTrack : t))
          );
        }
      }
      if (currentReq !== playbackReqRef.current) return;
      if (!url) throw new Error('No preview is available for this song.');
      try {
        await SequencerMedia.play(audio, url);
      } catch (error) {
        if (currentReq !== playbackReqRef.current) return;
        if (demo || error?.name === 'NotAllowedError') throw error;
        const result = await findTrackOnITunes(track);
        if (currentReq !== playbackReqRef.current) return;
        if (!result?.previewUrl || result.previewUrl === url) throw error;
        const updatedTrack = { ...track, previewUrl: result.previewUrl };
        track = updatedTrack;
        set(
          'library',
          library.map((t) => (String(t.id) === String(id) ? updatedTrack : t))
        );
        await SequencerMedia.play(audio, updatedTrack.previewUrl);
      }
      if (currentReq !== playbackReqRef.current) return;
      recordPlayHistory(track);
      setPlayingId(String(id));
      SequencerMedia.status(
        (demo ? 'Playing generated demo: ' : 'Playing song preview: ') + track.title
      );
    } catch (error) {
      if (currentReq !== playbackReqRef.current) return;
      setPlayingId(null);
      SequencerMedia.status(
        error?.message?.startsWith('No preview')
          ? error.message
          : SequencerMedia.errorMessage(error)
      );
    }
  };

  const playCollection = (item) => {
    const itemTracks = resolveTracks(item);
    const playable = itemTracks.find((t) => t.previewUrl) || itemTracks[0];
    if (playable) {
      playTrack(playable.id);
    }
  };

  const detailItem = useMemo(() => {
    if (!currentDetail) return null;
    const source = currentDetail.kind === 'sequence' ? sequences : playlists;
    return source.find((i) => String(i.id) === String(currentDetail.id)) || null;
  }, [currentDetail, sequences, playlists]);

  const handleRenameDetail = () => {
    if (!currentDetail || !detailItem) return;
    const nextName = (window.prompt('Rename to:', detailItem.name) || '').trim();
    if (!nextName || nextName === detailItem.name) return;
    const resource = currentDetail.kind === 'sequence' ? 'sequences' : 'playlists';
    const source = currentDetail.kind === 'sequence' ? sequences : playlists;
    set(
      resource,
      source.map((entry) =>
        String(entry.id) === String(detailItem.id) ? { ...entry, name: nextName } : entry
      )
    );
  };

  const handleRemoveFromCollection = (trackId) => {
    if (!currentDetail || !detailItem) return;
    const isSequence = currentDetail.kind === 'sequence';
    const resource = isSequence ? 'sequences' : 'playlists';
    const source = isSequence ? sequences : playlists;

    const updated = source.map((entry) => {
      if (String(entry.id) !== String(detailItem.id)) return entry;
      const nextTrackIds = (entry.trackIds || []).filter((id) => String(id) !== String(trackId));
      const updatedEntry = { ...entry, trackIds: nextTrackIds };
      if (isSequence) {
        const remaining = resolveTracks(updatedEntry);
        const result = recomputeSequenceMetrics(remaining);
        updatedEntry.transitions = result.transitions;
        updatedEntry.smoothness = result.smoothness;
      }
      return updatedEntry;
    });

    set(resource, updated);
  };

  const renderCollectionCard = (item, kind) => {
    const resolved = resolveTracks(item);
    const count = item.trackIds ? item.trackIds.length : resolved.length;
    const sub =
      kind === 'Sequence'
        ? `${item.tempo || resolved[0]?.bpm || '—'} bpm start · ${count} track${
            count === 1 ? '' : 's'
          }`
        : `${count} track${count === 1 ? '' : 's'}`;

    const coverStyle = resolved[0]?.artwork
      ? {
          backgroundImage: `url('${resolved[0].artwork}')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : { background: gradientFor(item.name + item.id) };

    return (
      <button
        key={`${kind}-${item.id}`}
        type="button"
        className="lib-card"
        data-open={kind.toLowerCase()}
        data-id={item.id}
        onClick={() => setCurrentDetail({ kind: kind.toLowerCase(), id: item.id })}
      >
        <div className="lib-card-art" style={coverStyle}>
          {kind === 'Sequence' && typeof item.smoothness === 'number' && (
            <span
              className="lib-card-kind"
              style={{
                position: 'absolute',
                left: '10px',
                top: '10px',
                background: 'rgba(0,0,0,.55)',
                padding: '2px 8px',
                borderRadius: '999px',
              }}
            >
              {item.smoothness}% smooth
            </span>
          )}
          <span
            className="lib-card-play"
            aria-label={`Play ${item.name}`}
            onClick={(e) => {
              e.stopPropagation();
              playCollection(item);
            }}
          >
            ▶
          </span>
        </div>
        <span className="lib-card-title">{item.name}</span>
        <span className="lib-card-sub">{sub}</span>
      </button>
    );
  };

  const renderArtistCard = ([name, artistTracks]) => {
    const image =
      artistTracks.find((t) => t.artistImage)?.artistImage ||
      artistTracks.find((t) => t.artwork)?.artwork ||
      '';
    const artworkStyle = image
      ? {
          backgroundImage: `url('${image}')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }
      : { background: gradientFor(name) };

    return (
      <div key={name} className="lib-card artist-card" data-artist-card={name} title={name}>
        <div className="lib-card-art" style={artworkStyle}></div>
        <span className="lib-card-title">{name}</span>
        <span className="lib-card-sub">
          {artistTracks.length} track{artistTracks.length === 1 ? '' : 's'}
        </span>
      </div>
    );
  };

  const detailTracks = detailItem ? resolveTracks(detailItem) : [];
  const isDetailSequence = currentDetail?.kind === 'sequence';
  const detailTransitions = useMemo(() => {
    if (!isDetailSequence || !detailItem) return new Map();
    return new Map(
      (detailItem.transitions || []).map((t) => [`${t.fromId}->${t.toId}`, t])
    );
  }, [isDetailSequence, detailItem]);

  return (
    <div className="theme-main theme-library">
      <div className="wave-bg" aria-hidden="true"></div>
      <div className="grain" aria-hidden="true"></div>

      <Navbar active="library" />

      <main className="wrap lib-page">
        <header className="lib-head">
          <div className="eyebrow reveal">Your collection</div>
          <h1 className="reveal">Everything you&apos;ve saved, in one place.</h1>
          <p className="reveal">
            Every tagged track, playlist, and sequence you&apos;ve built lives here. Head to{' '}
            <Link to={to('sequence.html')} style={{ color: 'var(--signal)' }}>
              Sequence
            </Link>{' '}
            to tag more tracks and thread new flows.
          </p>
        </header>

        <div className="lib-shell">
          <aside className="lib-rail">
            <div className="lib-rail-top">
              <span className="lib-rail-title">Your Library</span>
              <button
                className="lib-icon-btn"
                id="railNewPlaylist"
                title="New playlist"
                aria-label="New playlist"
                type="button"
                onClick={handleNewPlaylist}
              >
                +
              </button>
            </div>
            <div className="lib-rail-search">
              <input
                id="railSearch"
                type="text"
                placeholder="Search your library"
                autoComplete="off"
                value={railQuery}
                onChange={(e) => setRailQuery(e.target.value)}
              />
            </div>
            <div className="lib-rail-filters">
              {[
                ['all', 'All'],
                ['playlists', 'Playlists'],
                ['sequences', 'Sequences'],
              ].map(([filterKey, label]) => (
                <button
                  key={filterKey}
                  type="button"
                  className={`lib-chip${railFilter === filterKey ? ' active' : ''}`}
                  data-filter={filterKey}
                  onClick={() => setRailFilter(filterKey)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="lib-rail-list" id="railList">
              {!railItems.length ? (
                <div className="lib-rail-empty">
                  Nothing here yet. Tag a few tracks and build a playlist or sequence on{' '}
                  <Link to={to('sequence.html')}>Sequence</Link>.
                </div>
              ) : (
                railItems.map((item) => {
                  const itemTracks = resolveTracks(item);
                  const count = item.trackIds ? item.trackIds.length : itemTracks.length;
                  const icon = item.__kind === 'Sequence' ? '〽' : '☰';
                  const sub = `${item.__kind} · ${count} tracks`;
                  const isOpen =
                    currentDetail &&
                    currentDetail.kind === item.__kind.toLowerCase() &&
                    String(currentDetail.id) === String(item.id);
                  return (
                    <button
                      key={`${item.__kind}-${item.id}`}
                      type="button"
                      className={`lib-rail-item${isOpen ? ' is-open' : ''}`}
                      onClick={() =>
                        setCurrentDetail({ kind: item.__kind.toLowerCase(), id: item.id })
                      }
                    >
                      <div
                        className="lib-rail-thumb"
                        style={{ background: gradientFor(item.name + item.id) }}
                      >
                        {icon}
                      </div>
                      <div className="lib-rail-meta">
                        <strong>{item.name}</strong>
                        <span>{sub}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <section className="lib-main">
            <div className="lib-tabs" id="libTabs" ref={tabsRef}>
              {[
                ['overview', 'Overview'],
                ['liked', 'Liked Songs'],
                ['playlists', 'Playlists'],
                ['sequences', 'Sequences'],
              ].map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  className={`lib-tab${activeTab === tabKey ? ' active' : ''}`}
                  data-tab={tabKey}
                  onClick={() => switchTab(tabKey)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="lib-panel" id="panel-overview" hidden={activeTab !== 'overview'}>
              <a
                className="lib-hero-card"
                id="likedHero"
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  switchTab('liked', true);
                }}
              >
                <div className="lib-hero-art">♥</div>
                <div>
                  <span className="lib-hero-label">Liked Songs</span>
                  <span className="lib-hero-count" id="likedCount">
                    {totalLikedCount} liked song{totalLikedCount === 1 ? '' : 's'}
                  </span>
                </div>
              </a>

              <div className="lib-row-head">
                <h2>Recently added</h2>
              </div>
              <div className="lib-scroll-row" id="recentRow">
                {recentTracks.length ? (
                  recentTracks.map((track) => (
                    <button
                      key={track.id}
                      type="button"
                      className="lib-card"
                      onClick={() => playTrack(track.id)}
                    >
                      <div
                        className="lib-card-art"
                        style={
                          track.artwork
                            ? {
                                backgroundImage: `url('${track.artwork}')`,
                                backgroundSize: 'cover',
                                backgroundPosition: 'center',
                              }
                            : { background: gradientFor(track.title + track.artist) }
                        }
                      >
                        <span className="lib-card-kind">{track.source || 'Tagged'}</span>
                        <span
                          className={`lib-card-play${
                            playingId === String(track.id) ? ' is-playing' : ''
                          }`}
                          aria-label={`Play ${track.title}`}
                        >
                          {playingId === String(track.id) ? '❚❚' : '▶'}
                        </span>
                      </div>
                      <span className="lib-card-title">{track.title}</span>
                      <span className="lib-card-sub">{track.artist || 'Unknown artist'}</span>
                    </button>
                  ))
                ) : (
                  <div className="lib-rail-empty" style={{ paddingLeft: 0 }}>
                    No tracks tagged yet —{' '}
                    <Link to={to('sequence.html')}>add some on Sequence</Link>.
                  </div>
                )}
              </div>

              <div className="lib-row-head">
                <h2>Your playlists</h2>
                <span className="lib-see-all" onClick={() => switchTab('playlists', true)}>
                  See all →
                </span>
              </div>
              <div className="lib-grid" id="overviewPlaylists">
                {playlists.length ? (
                  playlists.slice(0, 6).map((p) => renderCollectionCard(p, 'Playlist'))
                ) : (
                  <EmptyBlock
                    title="No playlists yet"
                    body="Create one on the Sequence page once you have tagged a few tracks."
                    href="sequence.html"
                    cta="Go to Sequence"
                  />
                )}
              </div>

              <div className="lib-row-head">
                <h2>Your sequences</h2>
                <span className="lib-see-all" onClick={() => switchTab('sequences', true)}>
                  See all →
                </span>
              </div>
              <div className="lib-grid" id="overviewSequences">
                {sequences.length ? (
                  sequences.slice(0, 6).map((s) => renderCollectionCard(s, 'Sequence'))
                ) : (
                  <EmptyBlock
                    title="No sequences yet"
                    body="Set a target tempo in Flow Lab and thread your first sequence."
                    href="sequence.html"
                    cta="Open Flow Lab"
                  />
                )}
              </div>

              <div className="lib-row-head">
                <h2>Artists in your library</h2>
              </div>
              <div className="lib-scroll-row lib-artist-row" id="artistRow">
                {artistEntries.length ? (
                  artistEntries.slice(0, 10).map(renderArtistCard)
                ) : (
                  <div className="lib-rail-empty" style={{ paddingLeft: 0 }}>
                    Artists show up here once you&apos;ve saved a few tracks.
                  </div>
                )}
              </div>
            </div>

            <div className="lib-panel" id="panel-liked" hidden={activeTab !== 'liked'}>
              <div className="lib-table-head">
                <span>#</span>
                <span>Title</span>
                <span>Source</span>
                <span>BPM / Mood</span>
                <span></span>
              </div>
              <div id="likedList">
                {!likedTracks.length ? (
                  artistFilter ? (
                    <div className="lib-empty">
                      <strong>No liked songs from {artistFilter}</strong>
                      <p>Try clearing the filter.</p>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        id="clearArtistFilter"
                        onClick={() => setArtistFilter(null)}
                      >
                        Clear filter
                      </button>
                    </div>
                  ) : (
                    <div className="lib-empty">
                      <strong>No liked songs yet</strong>
                      <p>Press the heart button on a track to add it to Liked Songs.</p>
                      <Link className="btn btn-secondary btn-sm" to={to('sequence.html')}>
                        Go to Sequence <span className="arrow">→</span>
                      </Link>
                    </div>
                  )
                ) : (
                  <>
                    {artistFilter && (
                      <div className="lib-row-head" style={{ marginTop: 0 }}>
                        <span className="lib-see-all">
                          Filtered by <strong style={{ color: 'var(--chalk)' }}>{artistFilter}</strong>
                        </span>
                        <button
                          className="lib-see-all"
                          id="clearArtistFilter"
                          type="button"
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: 'inherit',
                          }}
                          onClick={() => setArtistFilter(null)}
                        >
                          Clear ×
                        </button>
                      </div>
                    )}
                    {likedTracks.map((track, index) => {
                      const isPlaying = playingId === String(track.id);
                      return (
                        <div key={track.id} className="lib-track-row" data-id={track.id}>
                          <span className="lib-track-num">{index + 1}</span>
                          <div className="lib-track-title-cell">
                            <TrackArt track={track} className="lib-track-art" />
                            <div>
                              <div className="lib-track-title">{track.title}</div>
                              <div className="lib-track-artist">
                                {track.artist || 'Unknown artist'}
                              </div>
                            </div>
                          </div>
                          <span className="lib-track-meta">
                            {track.album || track.source || 'Tagged track'}
                          </span>
                          <span className="lib-track-meta">
                            {track.bpm ? `${track.bpm} bpm` : '—'} · {moodLabel(track.mood)}
                          </span>
                          <div className="lib-track-actions">
                            <button
                              type="button"
                              className={`lib-mini-btn${isPlaying ? ' is-playing' : ''}`}
                              title="Play"
                              onClick={() => playTrack(track.id)}
                            >
                              {isPlaying ? '❚❚' : '▶'}
                            </button>
                            <button
                              type="button"
                              className="lib-mini-btn liked-btn"
                              title="Remove from Liked Songs"
                              aria-label="Remove from Liked Songs"
                              onClick={() => handleToggleLike(track.id)}
                            >
                              ♥
                            </button>
                            <button
                              type="button"
                              className="lib-mini-btn"
                              title="Remove from Library"
                              onClick={() => handleRemoveTrack(track.id)}
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            </div>

            <div className="lib-panel" id="panel-playlists" hidden={activeTab !== 'playlists'}>
              <div className="lib-grid" id="allPlaylists">
                {playlists.length ? (
                  playlists.map((p) => renderCollectionCard(p, 'Playlist'))
                ) : (
                  <EmptyBlock
                    title="No playlists yet"
                    body="Build your first one on the Sequence page."
                    href="sequence.html"
                    cta="Go to Sequence"
                  />
                )}
              </div>
            </div>

            <div className="lib-panel" id="panel-sequences" hidden={activeTab !== 'sequences'}>
              <div className="lib-grid" id="allSequences">
                {sequences.length ? (
                  sequences.map((s) => renderCollectionCard(s, 'Sequence'))
                ) : (
                  <EmptyBlock
                    title="No sequences yet"
                    body="Thread your first one in the Flow Lab."
                    href="sequence.html"
                    cta="Open Flow Lab"
                  />
                )}
              </div>
            </div>
          </section>
        </div>
      </main>

      <div
        className="lib-detail"
        id="libDetail"
        hidden={!detailItem}
        onClick={(e) => {
          if (e.target === e.currentTarget) setCurrentDetail(null);
        }}
      >
        {detailItem && (
          <div className="lib-detail-card">
            <button
              type="button"
              className="lib-detail-close"
              id="detailClose"
              aria-label="Close"
              onClick={() => setCurrentDetail(null)}
            >
              ×
            </button>
            <div className="lib-detail-head">
              <div
                className="lib-detail-art"
                id="detailArt"
                style={{ background: gradientFor(detailItem.name + detailItem.id) }}
              >
                {isDetailSequence ? '〽' : '♪'}
              </div>
              <div>
                <span className="lib-detail-kind" id="detailKind">
                  {isDetailSequence ? 'Sequence' : 'Playlist'}
                </span>
                <h2 id="detailName">{detailItem.name}</h2>
                <span className="lib-detail-meta" id="detailMeta">
                  {isDetailSequence
                    ? `${detailItem.tempo || '—'} bpm start · ${detailTracks.length} track${
                        detailTracks.length === 1 ? '' : 's'
                      }${
                        typeof detailItem.smoothness === 'number'
                          ? ` · ${detailItem.smoothness}% smooth`
                          : ''
                      }`
                    : `${detailTracks.length} track${detailTracks.length === 1 ? '' : 's'}`}
                </span>
              </div>
            </div>
            <div className="lib-detail-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                id="detailRename"
                onClick={handleRenameDetail}
              >
                Rename
              </button>
              <Link className="btn btn-secondary btn-sm" to={to('sequence.html')}>
                Edit in Sequence <span className="arrow">→</span>
              </Link>
            </div>
            <div className="lib-detail-list" id="detailList">
              {detailTracks.length ? (
                detailTracks.map((t, i) => {
                  const prev = detailTracks[i - 1];
                  const trans =
                    isDetailSequence && prev
                      ? detailTransitions.get(`${prev.id}->${t.id}`)
                      : null;
                  const jumpPct = trans
                    ? Math.round((1 - trans.distance / MAX_POSSIBLE_DISTANCE) * 100)
                    : null;
                  const isPlaying = playingId === String(t.id);

                  return (
                    <div
                      key={t.id}
                      className="lib-track-row"
                      style={{ gridTemplateColumns: '34px 1fr 90px 110px' }}
                      data-id={t.id}
                    >
                      <span className="lib-track-num">{isDetailSequence ? i + 1 : '▸'}</span>
                      <div className="lib-track-title-cell">
                        <TrackArt track={t} className="lib-track-art" />
                        <div>
                          <div className="lib-track-title">{t.title}</div>
                          <div className="lib-track-artist">
                            {t.artist || 'Unknown artist'}
                            {isDetailSequence && (
                              <>
                                {' · '}
                                {trans ? (
                                  <span
                                    className="lib-track-meta"
                                    style={{
                                      fontSize: '11px',
                                      color: jumpPct < 55 ? 'var(--ember)' : 'var(--current)',
                                    }}
                                  >
                                    {jumpPct}% smooth transition
                                  </span>
                                ) : (
                                  <span
                                    className="lib-track-meta"
                                    style={{ fontSize: '11px', color: 'var(--signal)' }}
                                  >
                                    Start
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className="lib-track-meta">{t.bpm ? `${t.bpm} bpm` : '—'}</span>
                      <div className="lib-track-actions">
                        <button
                          type="button"
                          className={`lib-mini-btn${isPlaying ? ' is-playing' : ''}`}
                          title="Play"
                          onClick={() => playTrack(t.id)}
                        >
                          {isPlaying ? '❚❚' : '▶'}
                        </button>
                        <button
                          type="button"
                          className="lib-mini-btn"
                          title={`Remove from this ${currentDetail.kind}`}
                          onClick={() => handleRemoveFromCollection(t.id)}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="form-sub" style={{ padding: '10px 4px' }}>
                  No tracks in this {currentDetail.kind} yet.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      <audio
        id="libAudio"
        ref={audioRef}
        preload="none"
        onEnded={() => setPlayingId(null)}
      ></audio>

      <Footer variant="compact" />
    </div>
  );
}
