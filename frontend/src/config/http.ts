import axios from 'axios';
import { API_BASE_URL } from './env';
import { getAuthToken } from './authToken';

axios.defaults.baseURL = API_BASE_URL;
axios.defaults.withCredentials = false;

axios.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
