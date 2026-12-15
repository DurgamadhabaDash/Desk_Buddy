import { useEffect, useRef, useState } from "react";
import { pushNotification } from "../notify";

const MAX_FOCUS = 180;
const MAX_BREAK = 60;
const PRESETS = [15, 25, 45, 60];

// turns typed text into a whole number between 1 and max
function clamp(value, max, fallback) {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(n, max);
}

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("timerSettings"));
    return {
      focus: clamp(saved?.focus, MAX_FOCUS, 25),
      brk: clamp(saved?.brk, MAX_BREAK, 5),
    };
  } catch {
    return { focus: 25, brk: 5 };
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem("timerSettings", JSON.stringify(settings));
  } catch {
    // storage can be unavailable, the timer still works
  }
}

function loadAlertsOn() {
  try {
    return localStorage.getItem("timerAlerts") !== "off";
  } catch {
    return true;
  }
}

// ---------- alerts: sound, notification, vibration ----------
let audioCtx = null;

function getAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  return audioCtx;
}

// browsers only allow sound after a click, so we call this from button clicks
function unlockAudio() {
  const ctx = getAudio();
  if (ctx && ctx.state === "suspended") ctx.resume();
}

// three short beeps
function beep() {
  const ctx = getAudio();
  if (!ctx) return;

  const now = ctx.currentTime;
  [0, 0.35, 0.7].forEach((offset) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;

    gain.gain.setValueAtTime(0.0001, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.3, now + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.3);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.32);
  });
}

function askNotificationPermission() {
  try {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
  } catch {
    // some browsers do not allow this, the sound alert still works
  }
}

// shows a notification only when this tab is hidden
function notify(title, body) {
  try {
    if (!document.hidden) return;
    if (!("Notification" in window) || Notification.permission !== "granted") {
      return;
    }
    new Notification(title, { body });
  } catch {
    // ignore, the sound alert still works
  }
}

function vibrate() {
  try {
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  } catch {
    // not supported
  }
}

function FocusTimer() {
  const [settings, setSettings] = useState(loadSettings); // minutes
  const [focusInput, setFocusInput] = useState(String(settings.focus));
  const [breakInput, setBreakInput] = useState(String(settings.brk));

  const [mode, setMode] = useState("focus"); // "focus" or "break"
  const [secondsLeft, setSecondsLeft] = useState(settings.focus * 60);
  const [running, setRunning] = useState(false);
  const [sessions, setSessions] = useState(0);
  const [alertsOn, setAlertsOn] = useState(loadAlertsOn);

  // the moment the running timer ends, in clock time
  const endAtRef = useRef(0);

  useEffect(() => {
    if (!running) return;

    const id = setInterval(() => {
      const left = Math.ceil((endAtRef.current - Date.now()) / 1000);

      if (left > 0) {
        setSecondsLeft(left);
        return;
      }

      // time is up
      clearInterval(id);

      const title = mode === "focus" ? "Focus session complete" : "Break is over";
      const body =
        mode === "focus"
          ? `${settings.focus} minute session done. Time for a ${settings.brk} minute break.`
          : "Ready for the next focus session?";

      // always keep a record in the bell
      pushNotification(title, body, "timer");

      if (alertsOn) {
        beep();
        vibrate();
        notify(title, body);
      }

      if (mode === "focus") {
        setSessions((n) => n + 1);
        setMode("break");
        setSecondsLeft(settings.brk * 60);
      } else {
        setMode("focus");
        setSecondsLeft(settings.focus * 60);
      }
      setRunning(false);
    }, 250);

    return () => clearInterval(id);
  }, [running, mode, settings, alertsOn]);

  const toggleRunning = () => {
    if (running) {
      // pause: remember how much time is left
      const left = Math.max(1, Math.ceil((endAtRef.current - Date.now()) / 1000));
      setSecondsLeft(left);
      setRunning(false);
      return;
    }

    if (alertsOn) {
      unlockAudio();
      askNotificationPermission();
    }
    endAtRef.current = Date.now() + secondsLeft * 1000;
    setRunning(true);
  };

  const toggleAlerts = () => {
    const next = !alertsOn;
    setAlertsOn(next);
    try {
      localStorage.setItem("timerAlerts", next ? "on" : "off");
    } catch {
      // ignore
    }
    if (next) {
      unlockAudio();
      askNotificationPermission();
    }
  };

  const testAlert = () => {
    unlockAudio();
    beep();
    askNotificationPermission();
    pushNotification(
      "Test alert",
      "This is how focus timer alerts appear here.",
      "timer"
    );
  };

  // change the focus length (only reset the clock if it is still at the start)
  const updateFocus = (value) => {
    setFocusInput(value);
    const n = parseInt(value, 10);
    if (!Number.isFinite(n) || n < 1 || n > MAX_FOCUS) return;

    const atStart = mode === "focus" && secondsLeft === settings.focus * 60;
    const next = { ...settings, focus: n };
    setSettings(next);
    saveSettings(next);
    if (!running && atStart) setSecondsLeft(n * 60);
  };

  const updateBreak = (value) => {
    setBreakInput(value);
    const n = parseInt(value, 10);
    if (!Number.isFinite(n) || n < 1 || n > MAX_BREAK) return;

    const atStart = mode === "break" && secondsLeft === settings.brk * 60;
    const next = { ...settings, brk: n };
    setSettings(next);
    saveSettings(next);
    if (!running && atStart) setSecondsLeft(n * 60);
  };

  const reset = () => {
    setRunning(false);
    setMode("focus");
    setSecondsLeft(settings.focus * 60);
  };

  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const seconds = String(secondsLeft % 60).padStart(2, "0");

  // show the countdown in the browser tab title while the timer runs
  useEffect(() => {
    if (!running) return;
    const original = document.title;
    document.title = `${minutes}:${seconds} ${mode === "focus" ? "Focus" : "Break"}`;
    return () => {
      document.title = original;
    };
  }, [running, minutes, seconds, mode]);

  return (
    <div className="text-center">
      <p className="mb-1 text-sm uppercase tracking-wide text-slate-400">
        {mode === "focus" ? "Focus time" : "Break time"}
      </p>
      <p className="mb-4 text-5xl font-bold text-slate-800">
        {minutes}:{seconds}
      </p>

      <div className="mb-4 flex justify-center gap-2">
        <button
          onClick={toggleRunning}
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

      {/* timer settings */}
      <div className="mb-3 flex flex-wrap items-center justify-center gap-4">
        <label className="text-xs text-slate-500">
          Focus (min)
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max={MAX_FOCUS}
            value={focusInput}
            disabled={running}
            onChange={(e) => updateFocus(e.target.value)}
            onBlur={() => setFocusInput(String(settings.focus))}
            className="ml-2 w-16 rounded border border-slate-300 px-2 py-1 text-center text-sm outline-none focus:border-sky-500 disabled:opacity-50"
          />
        </label>
        <label className="text-xs text-slate-500">
          Break (min)
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max={MAX_BREAK}
            value={breakInput}
            disabled={running}
            onChange={(e) => updateBreak(e.target.value)}
            onBlur={() => setBreakInput(String(settings.brk))}
            className="ml-2 w-16 rounded border border-slate-300 px-2 py-1 text-center text-sm outline-none focus:border-sky-500 disabled:opacity-50"
          />
        </label>
      </div>

      {/* quick focus presets */}
      <div className="mb-3 flex justify-center gap-2">
        {PRESETS.map((p) => (
          <button
            key={p}
            onClick={() => updateFocus(String(p))}
            disabled={running}
            className={
              settings.focus === p
                ? "rounded bg-sky-600 px-3 py-1 text-xs text-white disabled:opacity-50"
                : "rounded bg-slate-200 px-3 py-1 text-xs text-slate-700 hover:bg-slate-300 disabled:opacity-50"
            }
          >
            {p}m
          </button>
        ))}
      </div>

      {/* alerts */}
      <div className="mb-3 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-500">
        <label className="flex cursor-pointer items-center gap-2">
          <input type="checkbox" checked={alertsOn} onChange={toggleAlerts} />
          Alert when time is up
        </label>
        <button
          onClick={testAlert}
          className="text-sky-600 hover:text-sky-800"
        >
          Test sound
        </button>
      </div>

      <p className="text-sm text-slate-500">Sessions done: {sessions}</p>
    </div>
  );
}

export default FocusTimer;