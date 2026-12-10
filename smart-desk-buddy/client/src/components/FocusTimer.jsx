import { useEffect, useState } from "react";

const FOCUS_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;

function FocusTimer() {
  const [mode, setMode] = useState("focus"); // "focus" or "break"
  const [secondsLeft, setSecondsLeft] = useState(FOCUS_SECONDS);
  const [running, setRunning] = useState(false);
  const [sessions, setSessions] = useState(0);

  useEffect(() => {
    if (!running) return;

    const id = setTimeout(() => {
      // normal tick
      if (secondsLeft > 1) {
        setSecondsLeft(secondsLeft - 1);
        return;
      }

      // time is up, switch mode
      if (mode === "focus") {
        setSessions((n) => n + 1);
        setMode("break");
        setSecondsLeft(BREAK_SECONDS);
      } else {
        setMode("focus");
        setSecondsLeft(FOCUS_SECONDS);
      }
      setRunning(false);
    }, 1000);

    return () => clearTimeout(id);
  }, [running, secondsLeft, mode]);

  const reset = () => {
    setRunning(false);
    setMode("focus");
    setSecondsLeft(FOCUS_SECONDS);
  };

  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const seconds = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="text-center">
      <p className="mb-1 text-sm uppercase tracking-wide text-slate-400">
        {mode === "focus" ? "Focus time" : "Break time"}
      </p>
      <p className="mb-4 text-5xl font-bold text-slate-800">
        {minutes}:{seconds}
      </p>

      <div className="mb-3 flex justify-center gap-2">
        <button
          onClick={() => setRunning(!running)}
          className="rounded bg-sky-600 px-4 py-2 text-sm text-white hover:bg-sky-700"
        >
          {running ? "Pause" : "Start"}
        </button>
        <button
          onClick={reset}
          className="rounded bg-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-300"
        >
          Reset
        </button>
      </div>

      <p className="text-sm text-slate-500">Sessions done: {sessions}</p>
    </div>
  );
}

export default FocusTimer;