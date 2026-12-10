function Navbar() {
  return (
    <nav className="flex items-center justify-between bg-slate-900 px-6 py-4 text-white">
      <h1 className="text-xl font-bold">Smart Desk Buddy</h1>
      <ul className="flex gap-6 text-sm">
        <li className="cursor-pointer hover:text-sky-400">Dashboard</li>
        <li className="cursor-pointer hover:text-sky-400">Tasks</li>
        <li className="cursor-pointer hover:text-sky-400">Focus</li>
        <li className="cursor-pointer hover:text-sky-400">Notes</li>
        <li className="cursor-pointer hover:text-sky-400">AI Assistant</li>
      </ul>
    </nav>
  );
}

export default Navbar;