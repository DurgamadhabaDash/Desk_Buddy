import { useEffect, useRef, useState } from "react";

const MAX_ITEMS = 30;

const TYPE_LABEL = {
  timer: "Focus timer",
  planner: "Planner",
  info: "Update",
};

function BellIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function load(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    return Array.isArray(saved) ? saved.slice(0, MAX_ITEMS) : [];
  } catch {
    return [];
  }
}

function timeAgo(ms, now) {
  const s = Math.max(0, Math.floor((now - ms) / 1000));
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(ms).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function NotificationBell({ userId }) {
  // each user has their own list in this browser
  const storageKey = `notifications:${userId}`;

  const [items, setItems] = useState(() => load(storageKey));
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const wrapRef = useRef(null);

  // save the list whenever it changes
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(items));
    } catch {
      // storage can be unavailable, the bell still works
    }
  }, [items, storageKey]);

  // listen for notifications sent from anywhere in the app
  useEffect(() => {
    const handler = (e) => {
      const { title, body, type } = e.detail || {};
      if (!title) return;

      const item = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: String(title).slice(0, 80),
        body: String(body || "").slice(0, 200),
        type: type || "info",
        time: Date.now(),
        read: false,
      };
      setItems((prev) => [item, ...prev].slice(0, MAX_ITEMS));
    };

    window.addEventListener("app-notify", handler);
    return () => window.removeEventListener("app-notify", handler);
  }, []);

  // close on outside click or Escape
  useEffect(() => {
    if (!open) return;

    const onClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const unread = items.filter((n) => !n.read).length;

  const toggle = () => {
    setNow(Date.now());
    setOpen(!open);
  };

  const markRead = (id) =>
    setItems(items.map((n) => (n.id === id ? { ...n, read: true } : n)));

  const markAllRead = () => setItems(items.map((n) => ({ ...n, read: true })));

  const clearAll = () => setItems([]);

  return (
    <div ref={wrapRef} className="sm:relative">
      <button
        onClick={toggle}
        title="Notifications"
        aria-label={`Notifications, ${unread} unread`}
        className="relative flex h-8 w-8 items-center justify-center rounded-full bg-slate-700 text-white hover:bg-slate-600"
      >
        <BellIcon />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute left-3 right-3 top-full z-20 mt-1 rounded-xl border border-slate-300 bg-white shadow-lg sm:left-auto sm:right-0 sm:w-80">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <span className="text-sm font-semibold text-slate-800">
              Notifications
            </span>
            <div className="flex gap-3 text-xs">
              {unread > 0 && (
                <button
                  onClick={markAllRead}
                  className="text-sky-600 hover:text-sky-800"
                >
                  Mark all read
                </button>
              )}
              {items.length > 0 && (
                <button
                  onClick={clearAll}
                  className="text-red-500 hover:text-red-700"
                >
                  Clear all
                </button>
              )}
            </div>
          </div>

          {items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-slate-500">
              No notifications yet. Focus timer alerts and other updates will
              appear here.
            </p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {items.map((n) => (
                <li key={n.id} className="border-t border-slate-100 first:border-t-0">
                  <button
                    onClick={() => markRead(n.id)}
                    className={`block w-full px-3 py-2 text-left ${
                      n.read ? "" : "bg-sky-50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-slate-800">
                        {n.title}
                      </p>
                      {!n.read && (
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sky-500" />
                      )}
                    </div>
                    {n.body && (
                      <p className="text-xs text-slate-600">{n.body}</p>
                    )}
                    <p className="mt-0.5 text-xs text-slate-400">
                      {TYPE_LABEL[n.type] || "Update"} · {timeAgo(n.time, now)}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default NotificationBell;