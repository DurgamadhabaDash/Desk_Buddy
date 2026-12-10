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

// NEW: notes table
db.exec(`
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

const toTask = (row) => ({ id: row.id, text: row.text, done: row.done === 1 });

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

// ---------- AI retry helpers ----------
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isBusy = (err) => /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED/.test(err.message);

// added to every mode so answers show cleanly on the page
const STYLE =
  " Use Markdown for bullets and bold only. Do not use LaTeX or $ symbols; " +
  "write formulas in plain text, like V = I x R and VCC.";

// tries the main model 3 times, then an optional backup model
async function askAI(contents, mode) {
  const models = [MODEL, process.env.GEMINI_FALLBACK_MODEL].filter(Boolean);
  let lastErr;

  for (const model of models) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        return await ai.models.generateContent({
          model,
          contents,
          config: { systemInstruction: (MODES[mode] || MODES.exam) + STYLE },
        });
      } catch (err) {
        lastErr = err;
        if (!isBusy(err)) throw err; // wrong key etc: don't retry
        await wait(attempt * 1500); // wait 1.5s, 3s, 4.5s
      }
    }
  }
  throw lastErr;
}

// ---------- Routes ----------
app.get("/api/hello", (req, res) => {
  res.json({ message: "Backend is working" });
});

// ----- tasks -----
app.get("/api/tasks", (req, res) => {
  const rows = db.prepare("SELECT * FROM tasks ORDER BY id").all();
  res.json(rows.map(toTask));
});

app.post("/api/tasks", (req, res) => {
  const text = (req.body.text || "").trim();
  if (!text) return res.status(400).json({ error: "Text is required" });

  const info = db.prepare("INSERT INTO tasks (text) VALUES (?)").run(text);
  const row = db
    .prepare("SELECT * FROM tasks WHERE id = ?")
    .get(info.lastInsertRowid);
  res.status(201).json(toTask(row));
});

app.patch("/api/tasks/:id", (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
  if (!row) return res.status(404).json({ error: "Task not found" });

  db.prepare("UPDATE tasks SET done = ? WHERE id = ?").run(row.done ? 0 : 1, id);
  const updated = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
  res.json(toTask(updated));
});

app.delete("/api/tasks/:id", (req, res) => {
  db.prepare("DELETE FROM tasks WHERE id = ?").run(Number(req.params.id));
  res.json({ success: true });
});

// ----- NEW: notes -----
// list notes, optionally filtered by ?q=search
app.get("/api/notes", (req, res) => {
  const q = `%${String(req.query.q || "").trim()}%`;
  const rows = db
    .prepare(
      "SELECT * FROM notes WHERE title LIKE ? OR content LIKE ? ORDER BY id DESC"
    )
    .all(q, q);
  res.json(rows);
});

app.post("/api/notes", (req, res) => {
  const title = String(req.body.title || "").trim().slice(0, 200);
  const content = String(req.body.content || "").trim().slice(0, 4000);
  if (!title || !content) {
    return res.status(400).json({ error: "Title and content are required" });
  }

  const info = db
    .prepare("INSERT INTO notes (title, content) VALUES (?, ?)")
    .run(title, content);
  const row = db
    .prepare("SELECT * FROM notes WHERE id = ?")
    .get(info.lastInsertRowid);
  res.status(201).json(row);
});

app.delete("/api/notes/:id", (req, res) => {
  db.prepare("DELETE FROM notes WHERE id = ?").run(Number(req.params.id));
  res.json({ success: true });
});

// ----- AI chat -----
app.post("/api/ai/chat", async (req, res) => {
  if (!ai) {
    return res.status(500).json({ error: "AI key is not set on the server." });
  }

  const { messages = [], mode = "exam" } = req.body;

  // keep only the last 10 valid messages and limit their size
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
    const response = await askAI(contents, mode);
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

app.listen(5000, () => console.log("Server running on port 5000"));