const resolveApiBase = () => {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL;
  }
  if (typeof window !== 'undefined' && window.location.origin.includes('bookeat-frontend')) {
    return 'http://student-alb-1348356853.us-east-1.elb.amazonaws.com';
  }
  return 'http://localhost:3001';
};

export const API_BASE_URL = resolveApiBase();

export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (API_BASE_URL.startsWith('https')
    ? API_BASE_URL.replace(/^https/, 'wss')
    : API_BASE_URL.replace(/^http/, 'ws'));

export const FRONTEND_BASE_URL =
  import.meta.env.VITE_FRONTEND_BASE_URL || window.location.origin;

export const GMAPS_KEY = import.meta.env.VITE_GMAPS_KEY || '';
