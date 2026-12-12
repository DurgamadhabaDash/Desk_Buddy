export const BASE = import.meta.env.VITE_API_URL || "http://localhost:5000";

// calls the backend with the saved login token
export async function api(path, options = {}) {
  const token = localStorage.getItem("token");

  const res = await fetch(BASE + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  // token expired or invalid: log out and show the login page
  if (res.status === 401) {
    localStorage.removeItem("token");
    window.location.reload();
  }

  return { ok: res.ok, status: res.status, data };
}