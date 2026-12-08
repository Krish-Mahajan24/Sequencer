import { SequencerMedia } from '../services/media';

export const MOOD_STEPS = [
  'chill',
  'chill',
  'mellow',
  'mellow',
  'mellow',
  'groove',
  'groove',
  'lift',
  'lift',
  'peak',
  'peak',
];

export const MOOD_COLOR = {
  chill: 'var(--signal)',
  mellow: 'var(--signal)',
  groove: 'var(--current)',
  lift: 'var(--current)',
  peak: 'var(--ember)',
};

export const SEED_TRACKS = [
  { id: 't1', title: 'Low Tide', artist: 'Nightbound', bpm: 68, energy: 2, mood: 1, genre: 'Ambient' },
  { id: 't2', title: 'Slow Static', artist: 'Nightbound', bpm: 78, energy: 3, mood: 3, genre: 'Electronic' },
  { id: 't3', title: 'Half Light', artist: 'Reverie', bpm: 96, energy: 5, mood: 5, genre: 'Electronic' },
  { id: 't4', title: 'Wire & Wave', artist: 'Reverie', bpm: 112, energy: 7, mood: 7, genre: 'R&B/Soul' },
  { id: 't5', title: 'Redline', artist: 'Kilo Sun', bpm: 128, energy: 9, mood: 9, genre: 'Electronic' },
];

export function moodLabel(value) {
  const number = Math.max(0, Math.min(10, Math.round(Number(value) || 0)));
  return MOOD_STEPS[number];
}

export function hashString(value) {
  let hash = 0;
  const string = String(value || '');
  for (let i = 0; i < string.length; i++) {
    hash = ((hash << 5) - hash + string.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function gradientFor(seed) {
  const h = hashString(seed);
  const hue1 = 330 + (h % 30) - 15;
  const hue2 = (hue1 + 30 + (h % 20)) % 360;
  return `linear-gradient(135deg, hsl(${hue1},85%,58%), hsl(${hue2},60%,22%))`;
}

export function estimateFeatures(title, genre = '') {
  const text = `${title} ${genre}`.toLowerCase();
  const h = hashString(text);
  let profile = { bpm: [80, 125], energy: [3, 7], mood: [3, 7] };

  if (/ambient|chill|acoustic|folk|classical/.test(text)) {
    profile = { bpm: [65, 105], energy: [1, 5], mood: [0, 5] };
  } else if (/rock|metal|punk/.test(text)) {
    profile = { bpm: [90, 155], energy: [6, 10], mood: [5, 10] };
  } else if (/dance|electronic|house|techno/.test(text)) {
    profile = { bpm: [110, 145], energy: [6, 10], mood: [5, 10] };
  } else if (/hip hop|rap|r&b|soul/.test(text)) {
    profile = { bpm: [75, 120], energy: [3, 9], mood: [3, 9] };
  }

  const bpmSpan = profile.bpm[1] - profile.bpm[0];
  const energySpan = profile.energy[1] - profile.energy[0];
  const moodSpan = profile.mood[1] - profile.mood[0];

  return {
    bpm: Math.round(profile.bpm[0] + (h % (bpmSpan + 1))),
    energy: Math.round(profile.energy[0] + ((h >> 3) % (energySpan + 1))),
    mood: Math.round(profile.mood[0] + ((h >> 7) % (moodSpan + 1))),
  };
}

function escapeXml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

export function createGeneratedCover(track) {
  const title = String(track?.title || 'Track');
  const artist = String(track?.artist || 'Unknown');
  const titleWords = title.split(/\s+/).filter(Boolean);
  const artistWords = artist.split(/\s+/).filter(Boolean);

  let initials = titleWords.map((w) => w.charAt(0)).join('').slice(0, 2).toUpperCase();
  if (!initials) initials = '♪';
  const artistInitials = artistWords.map((w) => w.charAt(0)).join('').slice(0, 3).toUpperCase();

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
    <rect width="300" height="300" fill="#191017"/>
    <rect x="18" y="18" width="264" height="264" rx="20" fill="none" stroke="#ff3d81" stroke-opacity=".55" stroke-width="2"/>
    <circle cx="245" cy="55" r="26" fill="#ff3d81" fill-opacity=".12"/>
    <circle cx="55" cy="245" r="38" fill="#ff3d81" fill-opacity=".08"/>
    <text x="150" y="155" text-anchor="middle" dominant-baseline="middle" fill="#f7f1f4" font-family="Arial, Helvetica, sans-serif" font-size="76" font-weight="700">${escapeXml(initials)}</text>
    <text x="150" y="220" text-anchor="middle" fill="#b6a7ae" font-family="Arial, Helvetica, sans-serif" font-size="16" letter-spacing="3">${escapeXml(artistInitials)}</text>
  </svg>`;

  return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
}

export function createProfileSvgAvatar(track) {
  const seed = String(track?.title || 'Track').slice(0, 2).toUpperCase();
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#21141b"/><text x="50" y="56" text-anchor="middle" fill="#ff3d81" font-family="Arial" font-size="28" font-weight="700">${escapeXml(seed)}</text></svg>`
  )}`;
}

export const MAX_POSSIBLE_DISTANCE = Math.sqrt(3);
const MAX_2OPT_PASSES = 40;

export function normalizeTracks(list) {
  const bpms = list.map((t) => Number(t.bpm) || 0);
  const minBpm = Math.min(...bpms);
  const maxBpm = Math.max(...bpms);
  const bpmRange = maxBpm - minBpm || 1;

  return list.map((track) => ({
    ...track,
    _ntempo: ((Number(track.bpm) || 0) - minBpm) / bpmRange,
    _nenergy: (Number(track.energy) || 0) / 10,
    _nmood: (Number(track.mood) || 0) / 10,
  }));
}

export function nodeDistance(a, b) {
  return Math.sqrt(
    (a._ntempo - b._ntempo) ** 2 +
      (a._nenergy - b._nenergy) ** 2 +
      (a._nmood - b._nmood) ** 2
  );
}

export function twoOptImprove(order) {
  if (order.length < 4) return order;
  let route = order.slice();
  let improved = true;
  let pass = 0;

  while (improved && pass < MAX_2OPT_PASSES) {
    improved = false;
    pass++;
    for (let i = 0; i < route.length - 2; i++) {
      for (let j = i + 2; j < route.length; j++) {
        const a = route[i];
        const b = route[i + 1];
        const c = route[j];
        const d = route[j + 1];

        const before = nodeDistance(a, b) + (d ? nodeDistance(c, d) : 0);
        const after = nodeDistance(a, c) + (d ? nodeDistance(b, d) : 0);

        if (after < before - 1e-9) {
          const segment = route.slice(i + 1, j + 1).reverse();
          route = route.slice(0, i + 1).concat(segment, route.slice(j + 1));
          improved = true;
        }
      }
    }
  }
  return route;
}

export function buildSequence(rawTracks, requestedBpm) {
  if (rawTracks.length < 2) return null;
  const nodes = normalizeTracks(rawTracks);
  const remaining = nodes.slice();

  let startIndex = 0;
  let bestGap = Infinity;
  remaining.forEach((node, index) => {
    const gap = Math.abs(Number(node.bpm) - Number(requestedBpm));
    if (gap < bestGap) {
      bestGap = gap;
      startIndex = index;
    }
  });

  let current = remaining.splice(startIndex, 1)[0];
  let order = [current];

  while (remaining.length) {
    let bestIndex = 0;
    let bestDistance = Infinity;
    remaining.forEach((candidate, index) => {
      const distance = nodeDistance(current, candidate);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });
    current = remaining.splice(bestIndex, 1)[0];
    order.push(current);
  }

  order = twoOptImprove(order);

  const transitions = [];
  for (let i = 0; i < order.length - 1; i++) {
    const from = order[i];
    const to = order[i + 1];
    transitions.push({
      fromId: from.id,
      toId: to.id,
      distance: nodeDistance(from, to),
      deltaBpm: Math.abs(Number(to.bpm) - Number(from.bpm)),
      deltaEnergy: Math.abs(Number(to.energy) - Number(from.energy)),
      deltaMood: Math.abs(Number(to.mood) - Number(from.mood)),
    });
  }

  const totalDistance = transitions.reduce((sum, t) => sum + t.distance, 0);
  const avgDistance = transitions.length ? totalDistance / transitions.length : 0;
  const smoothness = transitions.length
    ? Math.max(0, Math.min(100, Math.round(100 * (1 - avgDistance / MAX_POSSIBLE_DISTANCE))))
    : 100;

  return { order, transitions, smoothness, avgDistance, totalDistance };
}

export function recomputeSequenceMetrics(orderedTracks) {
  if (orderedTracks.length < 2) {
    return { transitions: [], smoothness: orderedTracks.length ? 100 : 0 };
  }
  const nodes = normalizeTracks(orderedTracks);
  const transitions = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    transitions.push({
      fromId: a.id,
      toId: b.id,
      distance: nodeDistance(a, b),
      deltaBpm: Math.abs((Number(b.bpm) || 0) - (Number(a.bpm) || 0)),
      deltaEnergy: Math.abs((Number(b.energy) || 0) - (Number(a.energy) || 0)),
      deltaMood: Math.abs((Number(b.mood) || 0) - (Number(a.mood) || 0)),
    });
  }
  const total = transitions.reduce((sum, t) => sum + t.distance, 0);
  const smoothness = Math.max(
    0,
    Math.min(100, Math.round(100 * (1 - total / transitions.length / MAX_POSSIBLE_DISTANCE)))
  );
  return { transitions, smoothness };
}

export function scoreQuality(score) {
  if (score >= 85) return 'Buttery smooth';
  if (score >= 65) return 'Solid flow';
  if (score >= 40) return 'A few noticeable jumps';
  return 'Choppy — try a wider tempo start';
}

export async function findTrackOnITunes(track, { strict = false } = {}) {
  const title = String(track?.title || '').trim();
  const artist = String(track?.artist || '').trim();
  if (!title) return null;

  const query = `${title} ${artist}`.trim();
  try {
    const data = await SequencerMedia.search(query, 10);
    const results = Array.isArray(data?.results) ? data.results : [];
    if (!results.length) return null;

    const normalize = (v) => String(v || '').toLowerCase().replace(/[^\w\s]/g, '').trim();
    const wantedTitle = normalize(title);
    const wantedArtist = normalize(artist);

    let match = results.find((result) => {
      const rt = normalize(result.trackName);
      const ra = normalize(result.artistName);
      return rt === wantedTitle && (!wantedArtist || ra === wantedArtist);
    });

    if (!match && strict) {
      match = results.find((result) => normalize(result.trackName) === wantedTitle);
      return match || null;
    }

    if (!match) {
      match = results.find((result) => {
        const rt = normalize(result.trackName);
        const ra = normalize(result.artistName);
        const titleMatches = rt === wantedTitle || rt.includes(wantedTitle) || wantedTitle.includes(rt);
        const artistMatches = !wantedArtist || ra.includes(wantedArtist) || wantedArtist.includes(ra);
        return titleMatches && artistMatches;
      });
    }

    return match || (strict ? null : results[0]) || null;
  } catch (error) {
    console.warn('iTunes lookup failed:', track?.title, error);
    return null;
  }
}

const artistImageCache = new Map();

export async function fetchWikipediaArtistImage(artistName) {
  const cleanName = String(artistName || '').trim();
  if (!cleanName || cleanName === 'Unknown artist') return '';
  const cacheKey = cleanName.toLowerCase();
  if (artistImageCache.has(cacheKey)) return artistImageCache.get(cacheKey);

  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanName)}&format=json&origin=*&srlimit=5`;
    const response = await fetch(searchUrl);
    if (!response.ok) throw new Error('Wikipedia search failed');
    const data = await response.json();
    const results = data?.query?.search || [];
    if (!results.length) {
      artistImageCache.set(cacheKey, '');
      return '';
    }

    for (const result of results) {
      const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(result.title)}`;
      try {
        const summaryResponse = await fetch(summaryUrl);
        if (!summaryResponse.ok) continue;
        const summary = await summaryResponse.json();
        const image = summary?.thumbnail?.source || summary?.originalimage?.source || '';
        if (image) {
          artistImageCache.set(cacheKey, image);
          return image;
        }
      } catch {
        // try next result
      }
    }
  } catch {
    // Wikipedia unavailable
  }

  artistImageCache.set(cacheKey, '');
  return '';
}
