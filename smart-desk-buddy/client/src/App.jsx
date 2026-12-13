import { useEffect, useState } from "react";
import Navbar from "./components/Navbar";
import TaskBoard from "./components/TaskBoard";
import FocusTimer from "./components/FocusTimer";
import AIAssistant from "./components/AIAssistant";
import Notes from "./components/Notes";
import Habits from "./components/Habits";
import StudyPlanner from "./components/StudyPlanner";
import Login from "./components/Login";
import { BASE } from "./api";

const AUTH_API = `${BASE}/api/auth`;

// id lets the navbar scroll to this card
function Card({ id, title, children }) {
  return (
    <div id={id} className="scroll-mt-24 rounded-xl bg-white p-4 shadow sm:p-5">
      <h2 className="mb-3 text-lg font-semibold text-slate-700">{title}</h2>
      {children}
    </div>
  );
}

function App() {
  const [time, setTime] = useState(new Date());
  const [user, setUser] = useState(null);
  // only "checking" if a saved token exists
  const [checking, setChecking] = useState(() => !!localStorage.getItem("token"));

  // dark mode: use the saved choice, otherwise follow the device setting
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem("theme");
    if (saved) return saved === "dark";
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // on page load, ask the server if the saved token is still valid
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return;

    fetch(`${AUTH_API}/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => setUser(data.user))
      .catch(() => localStorage.removeItem("token"))
      .finally(() => setChecking(false));
  }, []);

  const handleLogin = (token, loggedInUser) => {
    localStorage.setItem("token", token);
    setUser(loggedInUser);
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    setUser(null);
  };

  if (checking) {
    return <p className="p-6 text-slate-500">Loading...</p>;
  }

  if (!user) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <Navbar
        user={user}
        onLogout={handleLogout}
        dark={dark}
        onToggleTheme={() => setDark(!dark)}
      />
      <main className="mx-auto grid max-w-5xl gap-4 p-3 sm:gap-5 sm:p-6 md:grid-cols-2">
        <Card id="top" title="Time">
          <p className="text-4xl font-bold text-slate-800">
            {time.toLocaleTimeString()}
          </p>
          <p className="text-slate-500">{time.toDateString()}</p>
        </Card>
        <Card id="tasks" title="Today's Tasks">
          <TaskBoard />
        </Card>
        <Card id="focus" title="Focus Timer">
          <FocusTimer />
        </Card>
        <Card id="ai" title="AI Study Assistant">
          <AIAssistant />
        </Card>
        <div className="md:col-span-2">
          <Card id="habits" title="Habit Tracker">
            <Habits />
          </Card>
        </div>
        <div className="md:col-span-2">
          <Card id="planner" title="AI Study Planner">
            <StudyPlanner />
          </Card>
        </div>
        <div className="md:col-span-2">
          <Card id="notes" title="Notes">
            <Notes />
          </Card>
        </div>
      </main>
    </div>
  );
}

export default App;