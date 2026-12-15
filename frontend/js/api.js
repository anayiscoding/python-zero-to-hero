/**
 * API client for Python Zero to Hero backend.
 */

async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  let data = {};
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!res.ok) {
    const err = new Error(data.detail || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  // Auth & Profile
  me: () => request('/api/auth/me'),
  signup: (payload) => request('/api/auth/signup', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  forgotPassword: (email) => request('/api/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (token, new_password) => request('/api/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, new_password }) }),
  updateProfile: (payload) => request('/api/auth/profile', { method: 'PUT', body: JSON.stringify(payload) }),
  changePassword: (payload) => request('/api/auth/change-password', { method: 'POST', body: JSON.stringify(payload) }),

  // Curriculum
  getCurriculum: () => request('/api/curriculum'),
  getLesson: (id) => request(`/api/curriculum/lessons/${encodeURIComponent(id)}`),

  // Progress & Gamification
  getDashboard: () => request('/api/progress/dashboard'),
  saveCode: (lessonId, code) => request(`/api/progress/lessons/${encodeURIComponent(lessonId)}/save-code`, { method: 'POST', body: JSON.stringify({ code }) }),
  completePractice: (lessonId, code) => request(`/api/progress/lessons/${encodeURIComponent(lessonId)}/practice`, { method: 'POST', body: JSON.stringify({ code }) }),
  completeLesson: (lessonId) => request(`/api/progress/lessons/${encodeURIComponent(lessonId)}/complete`, { method: 'POST' }),
  recordTime: (minutes) => request('/api/progress/time', { method: 'POST', body: JSON.stringify({ minutes }) }),
  getAchievements: () => request('/api/progress/achievements'),

  // Quizzes & Practice Zone
  submitQuiz: (lessonId, answers) => request(`/api/quizzes/lessons/${encodeURIComponent(lessonId)}/submit`, { method: 'POST', body: JSON.stringify({ answers }) }),
  getQuizHistory: () => request('/api/quizzes/history'),
  getPracticeChallenges: () => request('/api/quizzes/practice-challenges'),
  completeChallenge: (id, code) => request(`/api/quizzes/practice-challenges/${encodeURIComponent(id)}/complete`, { method: 'POST', body: JSON.stringify({ code }) }),

  // AI Tutor
  getTutorHistory: () => request('/api/tutor/history'),
  askTutor: (payload) => request('/api/tutor/ask', { method: 'POST', body: JSON.stringify(payload) }),
  clearTutorHistory: () => request('/api/tutor/history', { method: 'DELETE' }),
};
