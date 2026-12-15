import { useEffect, useState } from "react";
import { api } from "../api";

const MAX_SUBJECTS = 6;
const HOURS = [1, 2, 3, 4, 5, 6, 8, 10];

// local date as 2026-12-14
const dateKey = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const parseKey = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const labelOf = (key) =>
  parseKey(key).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

const formatMinutes = (total) => {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
};

// whole days from today until a date (negative if it has passed)
const daysUntil = (key, todayKey) =>
  Math.round((parseKey(key) - parseKey(todayKey)) / 86400000);

const countdownText = (n) => {
  if (n < 0) return "Exam over";
  if (n === 0) return "Exam today";
  return n === 1 ? "1 day left" : `${n} days left`;
};

const countdownColor = (n) => {
  if (n < 0) return "text-slate-400";
  if (n <= 3) return "text-red-500";
  if (n <= 7) return "text-amber-600";
  return "text-slate-500";
};

const emptySubject = () => ({
  name: "",
  examDate: "",
  difficulty: "medium",
  topics: "",
});

function StudyPlanner() {
  const [plan, setPlan] = useState(null);
  const [done, setDone] = useState({}); // { "2026-12-16:0": true }
  const [loaded, setLoaded] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [subjects, setSubjects] = useState([emptySubject()]);
  const [hours, setHours] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const today = dateKey(new Date());
  const formVisible = showForm || (loaded && !plan);

  useEffect(() => {
    api("/api/planner")
      .then(({ ok, data }) => {
        if (ok) {
          setPlan(data.plan);
          setDone(Object.fromEntries((data.done || []).map((k) => [k, true])));
        } else {
          setError("Could not load your plan");
        }
      })
      .catch(() => setError("Could not load your plan"))
      .finally(() => setLoaded(true));
  }, []);

  const updateSubject = (index, field, value) => {
    setSubjects(
      subjects.map((s, i) => (i === index ? { ...s, [field]: value } : s))
    );
  };

  const addSubject = () => {
    if (subjects.length < MAX_SUBJECTS) {
      setSubjects([...subjects, emptySubject()]);
    }
  };

  const removeSubject = (index) => {
    setSubjects(subjects.filter((_, i) => i !== index));
  };

  const generate = async (e) => {
    e.preventDefault();
    setError("");

    const filled = subjects.filter((s) => s.name.trim());
    if (filled.length === 0) return setError("Add at least one subject.");
    if (filled.some((s) => !s.examDate)) {
      return setError("Choose an exam date for every subject.");
    }

    setLoading(true);
    try {
      const { ok, data } = await api("/api/ai/planner", {
        method: "POST",
        body: JSON.stringify({ today, hoursPerDay: hours, subjects: filled }),
      });

      if (!ok) {
        setError(data?.error || "Could not make a plan");
      } else {
        setPlan(data.plan);
        setDone({});
        setShowForm(false);
      }
    } catch {
      setError("Could not reach the server");
    } finally {
      setLoading(false);
    }
  };

  const removePlan = async () => {
    try {
      const { ok } = await api("/api/planner", { method: "DELETE" });
      if (ok) {
        setPlan(null);
        setDone({});
        setShowForm(true);
      }
    } catch {
      setError("Could not delete the plan");
    }
  };

  // tick or untick one task
  const toggleItem = async (date, index) => {
    try {
      const { ok, data } = await api("/api/planner/toggle", {
        method: "POST",
        body: JSON.stringify({ date, index }),
      });
      if (!ok) return setError(data?.error || "Could not update the task");

      const key = `${date}:${index}`;
      setError("");
      setDone((prev) => {
        const next = { ...prev };
        if (data.done) next[key] = true;
        else delete next[key];
        return next;
      });
    } catch {
      setError("Could not reach the server");
    }
  };

  if (!loaded) {
    return <p className="text-sm text-slate-400">Loading...</p>;
  }

  const planEnded = plan && plan.days.every((d) => d.date < today);

  // overall progress
  const total = plan ? plan.days.reduce((sum, d) => sum + d.items.length, 0) : 0;
  const doneCount = plan
    ? plan.days.reduce(
        (sum, d) => sum + d.items.filter((_, i) => done[`${d.date}:${i}`]).length,
        0
      )
    : 0;
  const percent = total ? Math.round((doneCount / total) * 100) : 0;

  return (
    <div>
      {error && <p className="mb-3 text-sm text-red-500">{error}</p>}

      {formVisible ? (
        <form onSubmit={generate} className="space-y-3">
          {subjects.map((s, i) => (
            <div key={i} className="rounded border border-slate-300 p-3">
              <div className="mb-2 flex gap-2">
                <input
                  value={s.name}
                  onChange={(e) => updateSubject(i, "name", e.target.value)}
                  placeholder="Subject, e.g. Digital Electronics"
                  maxLength={60}
                  className="flex-1 rounded border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
                />
                {subjects.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeSubject(i)}
                    className="text-xs text-red-500 hover:text-red-700"
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="mb-2 flex flex-wrap items-center gap-3">
                <label className="text-xs text-slate-500">
                  Exam date
                  <input
                    type="date"
                    min={today}
                    value={s.examDate}
                    onChange={(e) => updateSubject(i, "examDate", e.target.value)}
                    className="ml-2 rounded border border-slate-300 px-2 py-1 text-sm outline-none focus:border-sky-500"
                  />
                </label>
                <label className="text-xs text-slate-500">
                  Difficulty
                  <select
                    value={s.difficulty}
                    onChange={(e) => updateSubject(i, "difficulty", e.target.value)}
                    className="ml-2 rounded border border-slate-300 px-2 py-1 text-sm"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </label>
              </div>

              <input
                value={s.topics}
                onChange={(e) => updateSubject(i, "topics", e.target.value)}
                placeholder="Topics or chapters (optional)"
                maxLength={200}
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
              />
            </div>
          ))}

          {subjects.length < MAX_SUBJECTS && (
            <button
              type="button"
              onClick={addSubject}
              className="text-sm text-sky-600 hover:text-sky-800"
            >
              + Add another subject
            </button>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm text-slate-600">
              Study hours per day
              <select
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
                className="ml-2 rounded border border-slate-300 px-2 py-1 text-sm"
              >
                {HOURS.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="text-xs text-slate-400">
            Exam dates must be within 60 days. A plan covers up to 30 days.
          </p>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={loading}
              className="rounded bg-sky-600 px-4 py-2 text-sm text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {loading ? "Making your plan..." : "Make my plan"}
            </button>
            {plan && !loading && (
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded bg-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-300"
              >
                Cancel
              </button>
            )}
          </div>

          {loading && (
            <p className="text-xs text-slate-400">
              This can take up to a minute, please wait.
            </p>
          )}
        </form>
      ) : (
        plan && (
          <div>
            <p className="mb-3 text-sm text-slate-600">
              {labelOf(plan.startDate)} to {labelOf(plan.endDate)}, up to{" "}
              {plan.hoursPerDay} h per day
            </p>

            {/* exam countdown */}
            <div className="mb-3 flex flex-wrap gap-2">
              {[...plan.subjects]
                .sort((a, b) => a.examDate.localeCompare(b.examDate))
                .map((s) => {
                  const n = daysUntil(s.examDate, today);
                  return (
                    <div
                      key={s.name}
                      className="rounded border border-slate-300 px-3 py-1.5 text-xs"
                    >
                      <p className="font-medium text-slate-800">{s.name}</p>
                      <p className={countdownColor(n)}>
                        {countdownText(n)} ({labelOf(s.examDate)})
                      </p>
                    </div>
                  );
                })}
            </div>

            {/* overall progress */}
            <div className="mb-3">
              <div className="mb-1 flex justify-between text-xs text-slate-500">
                <span>
                  {doneCount} of {total} tasks done
                </span>
                <span>{percent}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded bg-slate-200">
                <div
                  className="h-full rounded bg-green-500"
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>

            {planEnded && (
              <p className="mb-3 text-sm text-amber-600">
                This plan has ended. Make a new one.
              </p>
            )}

            <div className="mb-3 max-h-96 space-y-2 overflow-y-auto">
              {plan.days.map((day) => {
                const isToday = day.date === today;
                const isPast = day.date < today;
                const minutes = day.items.reduce((sum, it) => sum + it.minutes, 0);
                const dayDone = day.items.filter(
                  (_, i) => done[`${day.date}:${i}`]
                ).length;

                return (
                  <div
                    key={day.date}
                    className={`rounded px-3 py-2 ${
                      isToday ? "bg-sky-100" : "bg-slate-50"
                    } ${isPast && dayDone === day.items.length ? "opacity-60" : ""}`}
                  >
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">
                        {labelOf(day.date)}
                        {isToday && " (today)"}
                      </span>
                      <span className="text-slate-500">
                        {dayDone}/{day.items.length} done, {formatMinutes(minutes)}
                      </span>
                    </div>
                    <ul className="space-y-1 text-sm">
                      {day.items.map((it, i) => {
                        const isDone = !!done[`${day.date}:${i}`];
                        return (
                          <li key={i}>
                            <label className="flex cursor-pointer items-start gap-2">
                              <input
                                type="checkbox"
                                checked={isDone}
                                onChange={() => toggleItem(day.date, i)}
                                className="mt-1"
                              />
                              <span
                                className={
                                  isDone
                                    ? "text-slate-400 line-through"
                                    : "text-slate-600"
                                }
                              >
                                <span
                                  className={
                                    isDone
                                      ? "font-medium"
                                      : "font-medium text-slate-800"
                                  }
                                >
                                  {it.subject}
                                </span>
                                : {it.task}{" "}
                                <span className="text-slate-400">
                                  ({it.minutes} min)
                                </span>
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>

            <div className="flex gap-4 text-sm">
              <button
                onClick={() => setShowForm(true)}
                className="text-sky-600 hover:text-sky-800"
              >
                Make a new plan
              </button>
              <button
                onClick={removePlan}
                className="text-red-500 hover:text-red-700"
              >
                Delete plan
              </button>
            </div>
          </div>
        )
      )}
    </div>
  );
}

export default StudyPlanner;