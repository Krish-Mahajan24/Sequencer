import { SequencerAPI } from './api';

const demos = new Map([
  ['low tide|nightbound', 'low-tide'],
  ['slow static|nightbound', 'slow-static'],
  ['half light|reverie', 'half-light'],
  ['wire & wave|reverie', 'wire-and-wave'],
  ['redline|kilo sun', 'redline'],
]);

const primed = new WeakMap();
const searches = new Map();

const trackKey = (track) =>
  `${String(track?.title || '').trim().toLowerCase()}|${String(track?.artist || '')
    .trim()
    .toLowerCase()}`;

export function demoUrl(track) {
  const name = demos.get(trackKey(track));
  return name ? `/assets/audio/${name}.wav` : '';
}

export function status(message) {
  if (typeof document === 'undefined') return;
  let node = document.getElementById('playbackStatus');
  if (!node) {
    node = document.createElement('div');
    node.id = 'playbackStatus';
    node.setAttribute('role', 'status');
    node.style.cssText =
      'position:fixed;bottom:18px;right:18px;z-index:10001;max-width:380px;padding:12px 16px;background:#21141b;color:#fff;border:1px solid #ff3d81;border-radius:10px;font:14px/1.5 system-ui';
    document.body.appendChild(node);
  }
  node.textContent = message;
}

export function clearStatus() {
  if (typeof document === 'undefined') return;
  document.getElementById('playbackStatus')?.remove();
}

export function prime(audio) {
  if (!audio) return Promise.resolve();
  if (primed.has(audio)) return primed.get(audio);
  const silence = '/assets/audio/silence.wav';
  audio.src = silence;
  let attempt;
  try {
    attempt = audio.play();
  } catch (error) {
    attempt = Promise.reject(error);
  }
  const ready = Promise.resolve(attempt)
    .then(() => {
      if (audio.src.endsWith(silence)) audio.pause();
    })
    .catch(() => {
      primed.delete(audio);
    });
  primed.set(audio, ready);
  return ready;
}

export async function play(audio, url) {
  const ready = primed.get(audio);
  if (ready) await ready;
  audio.pause();
  audio.src = url;
  audio.load();
  let timeout;
  try {
    await Promise.race([
      audio.play(),
      new Promise((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error('The preview could not load. Please try again.')),
          15000
        );
      }),
    ]);
  } catch (error) {
    if (audio.src === url) audio.pause();
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function errorMessage(error) {
  return error?.name === 'NotAllowedError'
    ? 'Your browser blocked audio. Tap Play again, and check this site’s sound permission.'
    : 'This preview could not play. Please try another song or search for it again.';
}

export async function search(term, limit = 10) {
  const query = String(term || '').trim();
  const cacheKey = query.toLowerCase() + ':' + limit;
  if (!searches.has(cacheKey)) {
    const request = fetch(
      SequencerAPI.getBaseUrl() + '/catalog/search?' + new URLSearchParams({ term: query, limit }),
      { signal: AbortSignal.timeout(12000) }
    )
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || 'Song search is temporarily unavailable.');
        return data;
      })
      .catch((error) => {
        searches.delete(cacheKey);
        throw error;
      });
    if (searches.size >= 100) searches.delete(searches.keys().next().value);
    searches.set(cacheKey, request);
  }
  return searches.get(cacheKey);
}

export const SequencerMedia = {
  demoUrl,
  prime,
  play,
  status,
  clearStatus,
  errorMessage,
  search,
};

if (typeof window !== 'undefined') {
  window.SequencerMedia = SequencerMedia;
}
