// localStorage that never throws (private mode, quota, bad json)

export const KEYS = {
  quiz: 'carapace.quiz.v1',
  last: 'carapace.last.v1',
  feedback: 'carapace.feedback.v1',
};

export const store = {
  get(key, fallback = null) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
  },
  del(key) {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
  },
};
