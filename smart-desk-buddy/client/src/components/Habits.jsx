import { useEffect, useState } from "react";

const API = "http://localhost:5000/api/habits";

// local date as 2026-12-12 (avoids timezone mistakes)
const dateKey = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

// the last 7 days, oldest first, today last
function lastSevenDays() {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push({
      key: dateKey(d),
      label: d.toLocaleDateString("en-IN", { weekday: "short" }),
    });
  }
  return days;
}

// consecutive days completed, counting back from today
// (if today isn't ticked yet, the streak is counted from yesterday)
function streakOf(dates) {
  const set = new Set(dates);
  const d = new Date();
  if (!set.has(dateKey(d))) d.setDate(d.getDate() - 1);

  let count = 0;
  while (set.has(dateKey(d))) {
    count++;
    d.setDate(d.getDate() - 1);
  }
  return count;
}

function Habits() {
  const [habits, setHabits] = useState([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  const days = lastSevenDays();

  useEffect(() => {
    fetch(API)
      .then((res) => res.json())
      .then((data) => setHabits(data))
      .catch(() => setError("Could not load habits"));
  }, []);

  const addHabit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) return setError(data.error || "Could not add habit");

      setHabits([...habits, data]);
      setName("");
      setError("");
    } catch {
      setError("Could not reach the server");
    }
  };

  const toggle = async (habit, dayKey) => {
    try {
      const res = await fetch(`${API}/${habit.id}/toggle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: dayKey }),
      });
      const data = await res.json();
      if (!res.ok) return setError(data.error || "Could not update habit");

      setHabits(
        habits.map((h) =>
          h.id === habit.id
            ? {
                ...h,
                dates: data.done
                  ? [...h.dates, dayKey]
                  : h.dates.filter((x) => x !== dayKey),
              }
            : h
        )
      );
    } catch {
      setError("Could not reach the server");
    }
  };

  const deleteHabit = async (id) => {
    try {
      await fetch(`${API}/${id}`, { method: "DELETE" });
      setHabits(habits.filter((h) => h.id !== id));
    } catch {
      setError("Could not delete habit");
    }
  };

  // for the chart: how many habits were completed on each day
  const chart = days.map((day) => {
    const done = habits.filter((h) => h.dates.includes(day.key)).length;
    const percent = habits.length ? (done / habits.length) * 100 : 0;
    return { ...day, done, percent };
  });

  return (
    <div>
      <form onSubmit={addHabit} className="mb-4 flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New habit, e.g. Revise notes for 1 hour"
          maxLength={60}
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

      {habits.length === 0 && !error && (
        <p className="text-sm text-slate-400">No habits yet. Add your first one.</p>
      )}

      {habits.length > 0 && (
        <>
          {/* tick grid: one row per habit, one column per day */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead>
                <tr className="text-xs text-slate-500">
                  <th className="pb-2 text-left font-medium">Habit</th>
                  {days.map((d) => (
                    <th key={d.key} className="pb-2 font-medium">
                      {d.label}
                    </th>
                  ))}
                  <th className="pb-2 font-medium">Streak</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {habits.map((h) => (
                  <tr key={h.id} className="border-t border-slate-100">
                    <td className="py-2 pr-2 text-slate-700">{h.name}</td>
                    {days.map((d) => (
                      <td key={d.key} className="py-2 text-center">
                        <input
                          type="checkbox"
                          checked={h.dates.includes(d.key)}
                          onChange={() => toggle(h, d.key)}
                          className="h-4 w-4 cursor-pointer"
                        />
                      </td>
                    ))}
                    <td className="py-2 text-center text-slate-600">
                      {streakOf(h.dates)}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        onClick={() => deleteHabit(h.id)}
                        className="text-xs text-red-500 hover:text-red-700"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* weekly chart: share of habits completed each day */}
          <h3 className="mb-2 mt-5 text-sm font-semibold text-slate-600">
            This week
          </h3>
          <div className="flex h-28 items-end gap-2">
            {chart.map((c) => (
              <div key={c.key} className="flex h-full flex-1 flex-col justify-end">
                <div
                  className="rounded-t bg-sky-500"
                  style={{ height: `${Math.max(c.percent, 3)}%` }}
                  title={`${c.done} of ${habits.length} habits`}
                />
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-2 text-center text-xs text-slate-500">
            {chart.map((c) => (
              <div key={c.key} className="flex-1">
                <p>{c.label}</p>
                <p className="text-slate-400">
                  {c.done}/{habits.length}
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default Habits;