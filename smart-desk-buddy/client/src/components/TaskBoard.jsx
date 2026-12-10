import { useEffect, useState } from "react";

const API = "http://localhost:5000/api/tasks";

function TaskBoard() {
  const [tasks, setTasks] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  // load tasks when the page opens
  useEffect(() => {
    fetch(API)
      .then((res) => res.json())
      .then((data) => setTasks(data))
      .catch(() => setError("Could not load tasks"));
  }, []);

  const addTask = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;

    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const newTask = await res.json();
      setTasks([...tasks, newTask]);
      setText("");
      setError("");
    } catch {
      setError("Could not add task");
    }
  };

  const toggleTask = async (id) => {
    try {
      const res = await fetch(`${API}/${id}`, { method: "PATCH" });
      const updated = await res.json();
      setTasks(tasks.map((t) => (t.id === id ? updated : t)));
    } catch {
      setError("Could not update task");
    }
  };

  const deleteTask = async (id) => {
    try {
      await fetch(`${API}/${id}`, { method: "DELETE" });
      setTasks(tasks.filter((t) => t.id !== id));
    } catch {
      setError("Could not delete task");
    }
  };

  return (
    <div>
      <form onSubmit={addTask} className="mb-3 flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a task..."
          className="flex-1 rounded border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
        />
        <button
          type="submit"
          className="rounded bg-sky-600 px-4 py-2 text-sm text-white hover:bg-sky-700"
        >
          Add
        </button>
      </form>

      {error && <p className="mb-2 text-sm text-red-500">{error}</p>}

      {tasks.length === 0 && !error && (
        <p className="text-sm text-slate-400">No tasks yet.</p>
      )}

      <ul className="space-y-2">
        {tasks.map((t) => (
          <li
            key={t.id}
            className="flex items-center justify-between rounded bg-slate-50 px-3 py-2"
          >
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={t.done}
                onChange={() => toggleTask(t.id)}
              />
              <span className={t.done ? "text-slate-400 line-through" : ""}>
                {t.text}
              </span>
            </label>
            <button
              onClick={() => deleteTask(t.id)}
              className="text-xs text-red-500 hover:text-red-700"
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default TaskBoard;