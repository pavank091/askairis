import axios from "axios";

const baseURL = import.meta.env.VITE_API_URL || "/api";

export const api = axios.create({
  baseURL,
  timeout: 60000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("ragbot_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const isAuthEndpoint =
      error.config?.url?.includes("/auth/login") ||
      error.config?.url?.includes("/auth/register");

    if (status === 401 && !isAuthEndpoint) {
      localStorage.removeItem("ragbot_token");
      window.dispatchEvent(new Event("ragbot:unauthorized"));
    }
    return Promise.reject(error);
  }
);

export function getApiError(err, fallback = "Something went wrong.") {
  return err?.response?.data?.error || err?.message || fallback;
}
