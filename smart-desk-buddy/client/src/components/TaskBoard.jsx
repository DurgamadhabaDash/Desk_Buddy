import { useEffect, useState } from "react";
import { api } from "../api";

function TaskBoard() {
  const [tasks, setTasks] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/tasks")
      .then(({ ok, data }) => {
        if (ok) setTasks(data);
        else setError("Could not load tasks");
      })
      .catch(() => setError("Could not load tasks"));
  }, []);

  const addTask = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;

    try {
      const { ok, data } = await api("/api/tasks", {
        method: "POST",
        body: JSON.stringify({ text }),
      });
      if (!ok) return setError(data?.error || "Could not add task");

      setTasks([...tasks, data]);
      setText("");
      setError("");
    } catch {
      setError("Could not add task");
    }
  };

  const toggleTask = async (id) => {
    try {
      const { ok, data } = await api(`/api/tasks/${id}`, { method: "PATCH" });
      if (!ok) return setError(data?.error || "Could not update task");
      setTasks(tasks.map((t) => (t.id === id ? data : t)));
    } catch {
      setError("Could not update task");
    }
  };

  const deleteTask = async (id) => {
    try {
      const { ok } = await api(`/api/tasks/${id}`, { method: "DELETE" });
      if (ok) setTasks(tasks.filter((t) => t.id !== id));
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
          maxLength={200}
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