export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (API_BASE_URL.startsWith('https')
    ? API_BASE_URL.replace(/^https/, 'wss')
    : API_BASE_URL.replace(/^http/, 'ws'));

export const FRONTEND_BASE_URL =
  import.meta.env.VITE_FRONTEND_BASE_URL || window.location.origin;

export const GMAPS_KEY = import.meta.env.VITE_GMAPS_KEY || '';
