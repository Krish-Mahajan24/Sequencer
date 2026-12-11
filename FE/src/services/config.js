export const SEQUENCER_CONFIG = {
  LOCAL_API_URL: 'http://localhost:5050/api',
  getBaseUrl() {
    if (typeof window === 'undefined') return this.LOCAL_API_URL;
    if (window.location.protocol === 'file:') return this.LOCAL_API_URL;
    return window.location.origin + '/api';
  },
};

if (typeof window !== 'undefined') {
  window.SEQUENCER_CONFIG = SEQUENCER_CONFIG;
}
