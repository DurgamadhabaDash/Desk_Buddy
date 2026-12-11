require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const Database = require("better-sqlite3");
const { GoogleGenAI } = require("@google/genai");

const app = express();
app.use(cors());
app.use(express.json());

// ---------- Database ----------
const db = new Database(path.join(__dirname, "desk-buddy.db"));

db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS habits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS habit_logs (
    habit_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    PRIMARY KEY (habit_id, date)
  )
`);

// NEW: add a user_id column to the older tables if it is missing
function addColumnIfMissing(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
addColumnIfMissing("tasks", "user_id", "INTEGER");
addColumnIfMissing("notes", "user_id", "INTEGER");
addColumnIfMissing("habits", "user_id", "INTEGER");

const toTask = (row) => ({ id: row.id, text: row.text, done: row.done === 1 });

// ---------- Login ----------
const createAuth = require("./auth");
const { router: authRouter, requireAuth } = createAuth(db);
app.use("/api/auth", authRouter);

// ---------- AI setup ----------
const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;
const MODEL = process.env.GEMINI_MODEL || "gemini-3.7-flash";

const MODES = {
  exam:
    "You are a study helper for an engineering student. Answer in short exam style: " +
    "a one-line definition, then 3 to 5 bullet points, and a small table only if it helps. " +
    "Keep it concise, like a 2 to 3 mark answer. Use plain, natural language.",
  simple:
    "You are a study helper for an engineering student. Explain the concept in plain, " +
    "simple language with one practical real-life example. Keep it short.",
  summary:
    "Summarise the text the student gives you into short bullet points covering only the key ideas.",
};

const STYLE =
  " Use Markdown for bullets and bold only. Do not use LaTeX or $ symbols; " +
  "write formulas in plain text, like V = I x R and VCC.";

const FLASHCARD_PROMPT =
  "Create exactly 5 revision flashcards from the student's note. " +
  "Return only a JSON array of objects with the keys q and a. " +
  "Each q is a short question. Each a is a clear answer under 25 words. " +
  "Use plain text only, with no LaTeX, no $ symbols and no Markdown.";

// ---------- AI retry helpers ----------
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isBusy = (err) => /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED/.test(err.message);

async function askAI(contents, system, json = false) {
  const models = [MODEL, process.env.GEMINI_FALLBACK_MODEL].filter(Boolean);
  let lastErr;

  for (const model of models) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        return await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: system,
            ...(json ? { responseMimeType: "application/json" } : {}),
          },
        });
      } catch (err) {
        lastErr = err;
        if (!isBusy(err)) throw err;
        await wait(attempt * 1500);
      }
    }
  }
  throw lastErr;
}

// ---------- Routes ----------
app.get("/api/hello", (req, res) => {
  res.json({ message: "Backend is working" });
});

// ----- tasks (each user sees only their own) -----
app.get("/api/tasks", requireAuth, (req, res) => {
  const rows = db
    .prepare("SELECT * FROM tasks WHERE user_id = ? ORDER BY id")
    .all(req.user.id);
  res.json(rows.map(toTask));
});

app.post("/api/tasks", requireAuth, (req, res) => {
  const text = String(req.body.text || "").trim().slice(0, 200);
  if (!text) return res.status(400).json({ error: "Text is required" });

  const info = db
    .prepare("INSERT INTO tasks (text, user_id) VALUES (?, ?)")
    .run(text, req.user.id);
  const row = db
    .prepare("SELECT * FROM tasks WHERE id = ?")
    .get(info.lastInsertRowid);
  res.status(201).json(toTask(row));
});

app.patch("/api/tasks/:id", requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = db
    .prepare("SELECT * FROM tasks WHERE id = ? AND user_id = ?")
    .get(id, req.user.id);
  if (!row) return res.status(404).json({ error: "Task not found" });

  db.prepare("UPDATE tasks SET done = ? WHERE id = ?").run(row.done ? 0 : 1, id);
  const updated = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
  res.json(toTask(updated));
});

app.delete("/api/tasks/:id", requireAuth, (req, res) => {
  db.prepare("DELETE FROM tasks WHERE id = ? AND user_id = ?").run(
    Number(req.params.id),
    req.user.id
  );
  res.json({ success: true });
});

// ----- notes -----
app.get("/api/notes", requireAuth, (req, res) => {
  const q = `%${String(req.query.q || "").trim()}%`;
  const rows = db
    .prepare(
      "SELECT * FROM notes WHERE user_id = ? AND (title LIKE ? OR content LIKE ?) ORDER BY id DESC"
    )
    .all(req.user.id, q, q);
  res.json(rows);
});

app.post("/api/notes", requireAuth, (req, res) => {
  const title = String(req.body.title || "").trim().slice(0, 200);
  const content = String(req.body.content || "").trim().slice(0, 4000);
  if (!title || !content) {
    return res.status(400).json({ error: "Title and content are required" });
  }

  const info = db
    .prepare("INSERT INTO notes (title, content, user_id) VALUES (?, ?, ?)")
    .run(title, content, req.user.id);
  const row = db
    .prepare("SELECT * FROM notes WHERE id = ?")
    .get(info.lastInsertRowid);
  res.status(201).json(row);
});

app.delete("/api/notes/:id", requireAuth, (req, res) => {
  db.prepare("DELETE FROM notes WHERE id = ? AND user_id = ?").run(
    Number(req.params.id),
    req.user.id
  );
  res.json({ success: true });
});

// ----- habits -----
app.get("/api/habits", requireAuth, (req, res) => {
  const habits = db
    .prepare("SELECT * FROM habits WHERE user_id = ? ORDER BY id")
    .all(req.user.id);
  const logs = db
    .prepare(
      "SELECT habit_id, date FROM habit_logs WHERE habit_id IN (SELECT id FROM habits WHERE user_id = ?)"
    )
    .all(req.user.id);

  res.json(
    habits.map((h) => ({
      id: h.id,
      name: h.name,
      dates: logs.filter((l) => l.habit_id === h.id).map((l) => l.date),
    }))
  );
});

app.post("/api/habits", requireAuth, (req, res) => {
  const name = String(req.body.name || "").trim().slice(0, 60);
  if (!name) return res.status(400).json({ error: "Habit name is required" });

  const info = db
    .prepare("INSERT INTO habits (name, user_id) VALUES (?, ?)")
    .run(name, req.user.id);
  res.status(201).json({ id: Number(info.lastInsertRowid), name, dates: [] });
});

app.post("/api/habits/:id/toggle", requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const date = String(req.body.date || "");

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: "Invalid date" });
  }
  const habit = db
    .prepare("SELECT id FROM habits WHERE id = ? AND user_id = ?")
    .get(id, req.user.id);
  if (!habit) return res.status(404).json({ error: "Habit not found" });

  const existing = db
    .prepare("SELECT 1 FROM habit_logs WHERE habit_id = ? AND date = ?")
    .get(id, date);

  if (existing) {
    db.prepare("DELETE FROM habit_logs WHERE habit_id = ? AND date = ?").run(
      id,
      date
    );
    return res.json({ done: false });
  }

  db.prepare("INSERT INTO habit_logs (habit_id, date) VALUES (?, ?)").run(
    id,
    date
  );
  res.json({ done: true });
});

app.delete("/api/habits/:id", requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const habit = db
    .prepare("SELECT id FROM habits WHERE id = ? AND user_id = ?")
    .get(id, req.user.id);
  if (!habit) return res.status(404).json({ error: "Habit not found" });

  const remove = db.transaction(() => {
    db.prepare("DELETE FROM habit_logs WHERE habit_id = ?").run(id);
    db.prepare("DELETE FROM habits WHERE id = ?").run(id);
  });
  remove();
  res.json({ success: true });
});

// ----- AI chat (login required) -----
app.post("/api/ai/chat", requireAuth, async (req, res) => {
  if (!ai) {
    return res.status(500).json({ error: "AI key is not set on the server." });
  }

  const { messages = [], mode = "exam" } = req.body;

  const contents = messages
    .filter((m) => m && typeof m.text === "string" && m.text.trim())
    .slice(-10)
    .map((m) => ({
      role: m.role === "model" ? "model" : "user",
      parts: [{ text: m.text.slice(0, 4000) }],
    }));

  if (contents.length === 0 || contents[contents.length - 1].role !== "user") {
    return res.status(400).json({ error: "Send a question first." });
  }

  try {
    const response = await askAI(contents, (MODES[mode] || MODES.exam) + STYLE);
    res.json({ reply: response.text });
  } catch (err) {
    console.error("AI error:", err.message);
    if (isBusy(err)) {
      return res
        .status(503)
        .json({ error: "The AI is busy right now. Please try again in a minute." });
    }
    res
      .status(502)
      .json({ error: "AI request failed. Check the key, model name, or limit." });
  }
});

// ----- AI flashcards (login required) -----
app.post("/api/ai/flashcards", requireAuth, async (req, res) => {
  if (!ai) {
    return res.status(500).json({ error: "AI key is not set on the server." });
  }

  const title = String(req.body.title || "").slice(0, 200);
  const content = String(req.body.content || "").slice(0, 4000);
  if (!content.trim()) {
    return res.status(400).json({ error: "The note is empty." });
  }

  try {
    const response = await askAI(
      [{ role: "user", parts: [{ text: `${title}\n\n${content}` }] }],
      FLASHCARD_PROMPT,
      true
    );

    const raw = (response.text || "").replace(/```json|```/g, "").trim();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("Reply was not a list");

    const cards = parsed
      .filter((c) => c && c.q && c.a)
      .slice(0, 10)
      .map((c) => ({ q: String(c.q), a: String(c.a) }));

    if (cards.length === 0) throw new Error("No cards in reply");
    res.json({ cards });
  } catch (err) {
    console.error("Flashcard error:", err.message);
    if (isBusy(err)) {
      return res
        .status(503)
        .json({ error: "The AI is busy right now. Please try again in a minute." });
    }
    res
      .status(502)
      .json({ error: "Could not make flashcards. Please try again." });
  }
});

app.listen(5000, () => console.log("Server running on port 5000"));