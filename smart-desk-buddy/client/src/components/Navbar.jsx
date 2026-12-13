function Navbar({ user, onLogout, dark, onToggleTheme }) {
  return (
    <nav className="flex items-center justify-between bg-slate-900 px-6 py-4 text-white">
      <h1 className="text-xl font-bold">Smart Desk Buddy</h1>
      <ul className="flex items-center gap-6 text-sm">
        <li className="cursor-pointer hover:text-sky-400">Dashboard</li>
        <li className="cursor-pointer hover:text-sky-400">Tasks</li>
        <li className="cursor-pointer hover:text-sky-400">Focus</li>
        <li className="cursor-pointer hover:text-sky-400">Notes</li>
        <li className="cursor-pointer hover:text-sky-400">AI Assistant</li>
        <li>
          <button
            onClick={onToggleTheme}
            className="rounded bg-slate-700 px-3 py-1 hover:bg-slate-600"
          >
            {dark ? "Light mode" : "Dark mode"}
          </button>
        </li>
        {user && (
          <li className="flex items-center gap-3 border-l border-slate-700 pl-6">
            <span className="text-slate-300">{user.email}</span>
            <button
              onClick={onLogout}
              className="rounded bg-slate-700 px-3 py-1 hover:bg-slate-600"
            >
              Logout
            </button>
          </li>
        )}
      </ul>
    </nav>
  );
}

export default Navbar;