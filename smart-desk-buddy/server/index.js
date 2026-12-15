require("dotenv").config();
const express = require("express");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const { GoogleGenAI } = require("@google/genai");
const { pool, initDb } = require("./db");
const createAuth = require("./auth");
const registerPlanner = require("./planner");
const registerQuiz = require("./quiz");

const app = express();
// CORS_ORIGIN is set to the live website address on Render
app.use(cors({ origin: process.env.CORS_ORIGIN || true }));
app.use(express.json());

// Render sits behind a proxy, so trust it to get the real visitor IP
app.set("trust proxy", 1);

// login and register: 20 tries per 15 minutes per visitor
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many attempts. Try again in 15 minutes." },
});

// AI: 40 requests per hour per logged-in user
const aiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user.id),
  message: { error: "AI limit reached. Please try again in an hour." },
});

const { router: authRouter, requireAuth } = createAuth(pool);
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);
app.use("/api/auth", authRouter);

// wraps a route so a database error becomes a clean 500 reply
const h = (fn) => (req, res) =>
  fn(req, res).catch((err) => {
    console.error("Route error:", err.message);
    res.status(500).json({ error: "Server error. Please try again." });
  });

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

// ----- tasks -----
app.get(
  "/api/tasks",
  requireAuth,
  h(async (req, res) => {
    const { rows } = await pool.query(
      "SELECT id, text, done FROM tasks WHERE user_id = $1 ORDER BY id",
      [req.user.id]
    );
    res.json(rows);
  })
);

app.post(
  "/api/tasks",
  requireAuth,
  h(async (req, res) => {
    const text = String(req.body.text || "").trim().slice(0, 200);
    if (!text) return res.status(400).json({ error: "Text is required" });

    const { rows } = await pool.query(
      "INSERT INTO tasks (text, user_id) VALUES ($1, $2) RETURNING id, text, done",
      [text, req.user.id]
    );
    res.status(201).json(rows[0]);
  })
);

app.patch(
  "/api/tasks/:id",
  requireAuth,
  h(async (req, res) => {
    const { rows } = await pool.query(
      "UPDATE tasks SET done = NOT done WHERE id = $1 AND user_id = $2 RETURNING id, text, done",
      [Number(req.params.id), req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: "Task not found" });
    res.json(rows[0]);
  })
);

app.delete(
  "/api/tasks/:id",
  requireAuth,
  h(async (req, res) => {
    await pool.query("DELETE FROM tasks WHERE id = $1 AND user_id = $2", [
      Number(req.params.id),
      req.user.id,
    ]);
    res.json({ success: true });
  })
);

// ----- notes -----
app.get(
  "/api/notes",
  requireAuth,
  h(async (req, res) => {
    const q = `%${String(req.query.q || "").trim()}%`;
    const { rows } = await pool.query(
      `SELECT id, title, content, created_at FROM notes
       WHERE user_id = $1 AND (title ILIKE $2 OR content ILIKE $2)
       ORDER BY id DESC`,
      [req.user.id, q]
    );
    res.json(rows);
  })
);

app.post(
  "/api/notes",
  requireAuth,
  h(async (req, res) => {
    const title = String(req.body.title || "").trim().slice(0, 200);
    const content = String(req.body.content || "").trim().slice(0, 4000);
    if (!title || !content) {
      return res.status(400).json({ error: "Title and content are required" });
    }

    const { rows } = await pool.query(
      "INSERT INTO notes (title, content, user_id) VALUES ($1, $2, $3) RETURNING id, title, content, created_at",
      [title, content, req.user.id]
    );
    res.status(201).json(rows[0]);
  })
);

app.delete(
  "/api/notes/:id",
  requireAuth,
  h(async (req, res) => {
    await pool.query("DELETE FROM notes WHERE id = $1 AND user_id = $2", [
      Number(req.params.id),
      req.user.id,
    ]);
    res.json({ success: true });
  })
);

// ----- habits -----
app.get(
  "/api/habits",
  requireAuth,
  h(async (req, res) => {
    const habits = await pool.query(
      "SELECT id, name FROM habits WHERE user_id = $1 ORDER BY id",
      [req.user.id]
    );
    const logs = await pool.query(
      `SELECT habit_id, date FROM habit_logs
       WHERE habit_id IN (SELECT id FROM habits WHERE user_id = $1)`,
      [req.user.id]
    );

    res.json(
      habits.rows.map((hb) => ({
        id: hb.id,
        name: hb.name,
        dates: logs.rows.filter((l) => l.habit_id === hb.id).map((l) => l.date),
      }))
    );
  })
);

app.post(
  "/api/habits",
  requireAuth,
  h(async (req, res) => {
    const name = String(req.body.name || "").trim().slice(0, 60);
    if (!name) return res.status(400).json({ error: "Habit name is required" });

    const { rows } = await pool.query(
      "INSERT INTO habits (name, user_id) VALUES ($1, $2) RETURNING id, name",
      [name, req.user.id]
    );
    res.status(201).json({ id: rows[0].id, name: rows[0].name, dates: [] });
  })
);

app.post(
  "/api/habits/:id/toggle",
  requireAuth,
  h(async (req, res) => {
    const id = Number(req.params.id);
    const date = String(req.body.date || "");

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: "Invalid date" });
    }

    const habit = await pool.query(
      "SELECT id FROM habits WHERE id = $1 AND user_id = $2",
      [id, req.user.id]
    );
    if (habit.rowCount === 0) return res.status(404).json({ error: "Habit not found" });

    const removed = await pool.query(
      "DELETE FROM habit_logs WHERE habit_id = $1 AND date = $2",
      [id, date]
    );
    if (removed.rowCount > 0) return res.json({ done: false });

    await pool.query(
      "INSERT INTO habit_logs (habit_id, date) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [id, date]
    );
    res.json({ done: true });
  })
);

app.delete(
  "/api/habits/:id",
  requireAuth,
  h(async (req, res) => {
    // its logs are removed automatically (ON DELETE CASCADE)
    const result = await pool.query(
      "DELETE FROM habits WHERE id = $1 AND user_id = $2",
      [Number(req.params.id), req.user.id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: "Habit not found" });
    res.json({ success: true });
  })
);

// ----- AI chat (login required, rate limited) -----
app.post("/api/ai/chat", requireAuth, aiLimiter, async (req, res) => {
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

// ----- AI flashcards (login required, rate limited) -----
app.post("/api/ai/flashcards", requireAuth, aiLimiter, async (req, res) => {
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

// ----- AI study planner -----
registerPlanner(app, { pool, requireAuth, aiLimiter, askAI, ai, h, isBusy });

// ----- AI quiz from a note -----
registerQuiz(app, { requireAuth, aiLimiter, askAI, ai, isBusy });

// ---------- Start ----------
const PORT = process.env.PORT || 5000;

initDb()
  .then(() => {
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  })
  .catch((err) => {
    console.error("Could not start. Database problem:", err.message);
    process.exit(1);
  });