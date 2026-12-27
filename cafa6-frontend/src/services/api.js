// src/services/api.js
import axios from 'axios';

// Set VITE_API_URL in cafa6-frontend/.env to point at a backend on another machine.
const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000/api').replace(/\/+$/, '');

const api = axios.create({
  baseURL: API_URL,
});

// When the login has expired (401 on a protected call), clear it and go to the login page
// instead of leaving every page silently failing.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    const isAuthCall = url.startsWith('/auth/');
    if (status === 401 && !isAuthCall && localStorage.getItem('token')) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  }
);

// Add a request interceptor to include the JWT token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

const backendApi = {
  // Authentication
  login: async (credentials) => {
    const response = await api.post('/auth/login', credentials);
    return {
      data: {
        token: response.data.access_token,
        user: {
          role: response.data.role,
          email: response.data.email,
          name: response.data.full_name || response.data.email,
        },
        requires_password_update: response.data.requires_password_update,
      },
    };
  },
  register: async (data) => {
    await api.post('/auth/register', {
      full_name: data.name,
      email: data.email,
      password: data.password,
      role: data.role.toLowerCase(),
    });
    // Auto-login after successful registration
    return backendApi.login({ email: data.email, password: data.password });
  },
  forgotPassword: async (email) => {
    const response = await api.post('/auth/forgot-password', { email });
    return response;
  },
  verifyResetToken: async (token) => {
    const response = await api.get(`/auth/verify-reset-token?token=${token}`);
    return response;
  },
  resetPassword: async (data) => {
    const response = await api.post('/auth/reset-password', data);
    return response;
  },
  updatePassword: async (data) => {
    const response = await api.put('/auth/update-password', data);
    return response;
  },

  // Sequence submission and results
  submitSequence: async (name, fasta) => {
    const response = await api.post('/sequences/submit', {
      sequence_name: name || 'Unnamed_Sequence',
      fasta_string: fasta,
    });
    return { data: { jobId: response.data.job_id, status: 'completed' } };
  },
  getResults: async (id) => {
    const response = await api.get(`/predictions/${id}`);
    return { data: response.data };
  },
  getHistory: async () => {
    const response = await api.get('/sequences/history');
    const formattedData = response.data.map((job) => ({
      id: job.job_id,
      sequenceName: job.sequence_name,
      date: job.upload_date,
      status: (job.status || '').toLowerCase(),
    }));
    return { data: formattedData };
  },

  // Evaluation & admin
  getEvaluationStats: async () => {
    const response = await api.get('/evaluation/stats');
    return response;
  },
  getAdminStats: async () => {
    const response = await api.get('/admin/stats');
    return response;
  },
  getAdminUsers: async () => {
    const response = await api.get('/admin/users');
    const formattedData = response.data.map((user) => ({
      id: user.id || user._id || user.email,
      _id: user._id || user.id,
      name: user.full_name || user.name || user.email,
      full_name: user.full_name || user.name || user.email,
      email: user.email,
      role: user.role,
      submissions: typeof user.submissions === 'number' ? user.submissions : 0,
      createdAt: user.created_at,
    }));
    return { data: formattedData };
  },
  updateUserRole: async (userId, role) => {
    const response = await api.put(`/admin/users/${userId}/role`, { role });
    return response;
  },
  deleteUser: async (userId) => {
    const response = await api.delete(`/admin/users/${userId}`);
    return response;
  },
};

export { api };
export default backendApi;
