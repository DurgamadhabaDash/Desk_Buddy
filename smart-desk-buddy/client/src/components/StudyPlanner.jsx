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

const labelOf = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
};

const formatMinutes = (total) => {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
};

const emptySubject = () => ({
  name: "",
  examDate: "",
  difficulty: "medium",
  topics: "",
});

function StudyPlanner() {
  const [plan, setPlan] = useState(null);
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
        if (ok) setPlan(data.plan);
        else setError("Could not load your plan");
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
        setShowForm(true);
      }
    } catch {
      setError("Could not delete the plan");
    }
  };

  if (!loaded) {
    return <p className="text-sm text-slate-400">Loading...</p>;
  }

  const planEnded = plan && plan.days.every((d) => d.date < today);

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
            <p className="mb-1 text-sm text-slate-600">
              {labelOf(plan.startDate)} to {labelOf(plan.endDate)}, up to{" "}
              {plan.hoursPerDay} h per day
            </p>
            <p className="mb-3 text-xs text-slate-500">
              Exams:{" "}
              {plan.subjects
                .map((s) => `${s.name} (${labelOf(s.examDate)})`)
                .join(", ")}
            </p>

            {planEnded && (
              <p className="mb-3 text-sm text-amber-600">
                This plan has ended. Make a new one.
              </p>
            )}

            <div className="mb-3 max-h-96 space-y-2 overflow-y-auto">
              {plan.days.map((day) => {
                const isToday = day.date === today;
                const isPast = day.date < today;
                const total = day.items.reduce((sum, it) => sum + it.minutes, 0);

                return (
                  <div
                    key={day.date}
                    className={`rounded px-3 py-2 ${
                      isToday ? "bg-sky-100" : "bg-slate-50"
                    } ${isPast ? "opacity-60" : ""}`}
                  >
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">
                        {labelOf(day.date)}
                        {isToday && " (today)"}
                      </span>
                      <span className="text-slate-500">{formatMinutes(total)}</span>
                    </div>
                    <ul className="space-y-1 text-sm text-slate-600">
                      {day.items.map((it, i) => (
                        <li key={i}>
                          <span className="font-medium text-slate-800">
                            {it.subject}
                          </span>
                          : {it.task}{" "}
                          <span className="text-slate-400">({it.minutes} min)</span>
                        </li>
                      ))}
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