import { useEffect, useState } from "react";
import NotificationBell from "./NotificationBell";

// id must match the id of a section in App.jsx
const LINKS = [
  { id: "top", label: "Dashboard" },
  { id: "tasks", label: "Tasks" },
  { id: "focus", label: "Focus" },
  { id: "ai", label: "AI Assistant" },
  { id: "habits", label: "Habits" },
  { id: "planner", label: "Planner" },
  { id: "notes", label: "Notes" },
];

function SunIcon() {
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
      <circle cx="12" cy="12" r="5" />
      <line x1="12" y1="1" x2="12" y2="3" />
      <line x1="12" y1="21" x2="12" y2="23" />
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
      <line x1="1" y1="12" x2="3" y2="12" />
      <line x1="21" y1="12" x2="23" y2="12" />
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
    </svg>
  );
}

function MoonIcon() {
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
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

// smooth scroll to a section
function goTo(e, id) {
  e.preventDefault();
  if (id === "top") {
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function Navbar({ user, onLogout, dark, onToggleTheme }) {
  const [active, setActive] = useState("top");

  // highlight the link of the section that is on screen
  useEffect(() => {
    const sections = LINKS.map((l) => document.getElementById(l.id)).filter(
      Boolean
    );
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActive(entry.target.id);
        });
      },
      { rootMargin: "-30% 0px -60% 0px" }
    );

    sections.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <nav className="sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 bg-slate-900 px-4 py-3 text-white sm:px-6">
      <h1 className="order-1 text-lg font-bold sm:text-xl">Smart Desk Buddy</h1>

      {/* notifications, theme toggle and account, always visible */}
      <div className="order-2 ml-auto flex items-center gap-3 text-sm md:order-3">
        {user && <NotificationBell userId={user.id} />}
        <button
          onClick={onToggleTheme}
          title={dark ? "Switch to light mode" : "Switch to dark mode"}
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-700 hover:bg-slate-600"
        >
          {dark ? <MoonIcon /> : <SunIcon />}
        </button>
        {user && (
          <>
            <span className="hidden border-l border-slate-700 pl-3 text-slate-300 lg:inline">
              {user.email}
            </span>
            <button
              onClick={onLogout}
              className="rounded bg-slate-700 px-3 py-1 hover:bg-slate-600"
            >
              Logout
            </button>
          </>
        )}
      </div>

      {/* links: a swipeable row on phones, inline on larger screens */}
      <ul className="no-scrollbar order-3 flex w-full gap-5 overflow-x-auto whitespace-nowrap pb-1 text-sm md:order-2 md:w-auto md:min-w-0 md:flex-1 md:pb-0">
        {LINKS.map((link) => (
          <li key={link.id}>
            <a
              href={`#${link.id}`}
              onClick={(e) => goTo(e, link.id)}
              className={
                active === link.id
                  ? "font-medium text-sky-400"
                  : "hover:text-sky-400"
              }
            >
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default Navbar;