import axios from "axios";

// Change this to your server's IP address when running on a real device
// For Android emulator: 10.0.2.2 maps to host localhost
// For real device: use your computer's local IP address (e.g., 192.168.1.100)
const BASE_URL = "https://server-code-5l7o.onrender.com/api";

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000, // 15s timeout - Render free tier wakes up in ~10-15s
  headers: {
    "Content-Type": "application/json",
  },
});

// Request interceptor: attach JWT token
api.interceptors.request.use(
  async (config) => {
    // Auto-read token from AsyncStorage so all API calls have auth
    try {
      const { getToken } = require("../utils/storage");
      const token = await getToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch (e) {
      // ignore storage read errors
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Response interceptor: handle common errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response) {
      const { status, data } = error.response;
      if (status === 401) {
        // Token expired or invalid - handled by AuthContext
        console.warn("[API] Unauthorized - token may be expired");
      }
      return Promise.reject(data?.message || error.message || "Request failed");
    }
    if (error.code === "ECONNABORTED") {
      return Promise.reject("Request timed out. Please check your connection.");
    }
    return Promise.reject("Network error. Please check your connection.");
  },
);

export default api;
export { BASE_URL };
