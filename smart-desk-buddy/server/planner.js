// AI study planner: routes, input checks and reply checks

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const LEVELS = ["easy", "medium", "hard"];

const toUtc = (key) => new Date(`${key}T00:00:00Z`);
const toKey = (d) => d.toISOString().slice(0, 10);

function addDays(key, n) {
  const d = toUtc(key);
  d.setUTCDate(d.getUTCDate() + n);
  return toKey(d);
}

// true only for real calendar dates like 2026-12-14
function isRealDate(key) {
  return DATE_RE.test(key) && toKey(toUtc(key)) === key;
}

const PLANNER_PROMPT =
  "You are a study planner for a student. Using the JSON the student gives you, " +
  "create a day-by-day study plan. Rules: " +
  "Cover every date from startDate to endDate, in order. " +
  "Never schedule a subject after its examDate. " +
  "Make the day before each exam a revision day for that subject, if that day is inside the plan. " +
  "Give more time to hard subjects and to subjects with earlier exams. " +
  "Use the topics text when it is given, otherwise split the subject into sensible topics. " +
  "The total minutes of one day must not exceed hoursPerDay times 60. " +
  "For long plans, make an occasional day lighter so the student can rest. " +
  "Return only a JSON array. Each element has the form " +
  '{"date":"YYYY-MM-DD","items":[{"subject":"name","task":"short task under 15 words","minutes":45}]}. ' +
  "Use plain text only, with no Markdown, no LaTeX and no $ symbols.";

module.exports = function registerPlanner(
  app,
  { pool, requireAuth, aiLimiter, askAI, ai, h, isBusy }
) {
  // the saved plan of the logged-in user, and which tasks are ticked
  app.get(
    "/api/planner",
    requireAuth,
    h(async (req, res) => {
      const { rows } = await pool.query(
        "SELECT plan FROM study_plans WHERE user_id = $1",
        [req.user.id]
      );
      if (!rows[0]) return res.json({ plan: null, done: [] });

      const ticks = await pool.query(
        "SELECT date, item_index FROM plan_done WHERE user_id = $1",
        [req.user.id]
      );
      res.json({
        plan: rows[0].plan,
        done: ticks.rows.map((r) => `${r.date}:${r.item_index}`),
      });
    })
  );

  // tick or untick one task of the plan
  app.post(
    "/api/planner/toggle",
    requireAuth,
    h(async (req, res) => {
      const date = String(req.body.date || "");
      const index = Number(req.body.index);

      if (!isRealDate(date) || !Number.isInteger(index) || index < 0 || index > 7) {
        return res.status(400).json({ error: "Invalid task." });
      }

      // the task must really exist in this user's plan
      const { rows } = await pool.query(
        "SELECT plan FROM study_plans WHERE user_id = $1",
        [req.user.id]
      );
      const day = rows[0]?.plan?.days?.find((d) => d.date === date);
      if (!day || !day.items[index]) {
        return res.status(404).json({ error: "Task not found in your plan." });
      }

      const removed = await pool.query(
        "DELETE FROM plan_done WHERE user_id = $1 AND date = $2 AND item_index = $3",
        [req.user.id, date, index]
      );
      if (removed.rowCount > 0) return res.json({ done: false });

      await pool.query(
        `INSERT INTO plan_done (user_id, date, item_index) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [req.user.id, date, index]
      );
      res.json({ done: true });
    })
  );

  app.delete(
    "/api/planner",
    requireAuth,
    h(async (req, res) => {
      await pool.query("DELETE FROM plan_done WHERE user_id = $1", [req.user.id]);
      await pool.query("DELETE FROM study_plans WHERE user_id = $1", [req.user.id]);
      res.json({ success: true });
    })
  );

  // make a new plan with the AI
  app.post("/api/ai/planner", requireAuth, aiLimiter, async (req, res) => {
    if (!ai) {
      return res.status(500).json({ error: "AI key is not set on the server." });
    }

    // ----- check what the user sent -----
    const today = String(req.body.today || "");
    if (!isRealDate(today)) {
      return res.status(400).json({ error: "Invalid date." });
    }

    const hoursPerDay = Math.min(
      12,
      Math.max(1, parseInt(req.body.hoursPerDay, 10) || 3)
    );

    const rawSubjects = Array.isArray(req.body.subjects)
      ? req.body.subjects.slice(0, 6)
      : [];
    const subjects = [];

    for (const s of rawSubjects) {
      const name = String(s?.name || "").trim().slice(0, 60);
      if (!name) continue;

      const examDate = String(s?.examDate || "");
      if (!isRealDate(examDate) || examDate < today || examDate > addDays(today, 60)) {
        return res.status(400).json({
          error: `The exam date for "${name}" must be within the next 60 days.`,
        });
      }

      subjects.push({
        name,
        examDate,
        topics: String(s?.topics || "").trim().slice(0, 200),
        difficulty: LEVELS.includes(s?.difficulty) ? s.difficulty : "medium",
      });
    }

    if (subjects.length === 0) {
      return res.status(400).json({ error: "Add at least one subject." });
    }

    // the plan runs until the last exam, but never more than 30 days
    const lastExam = subjects.reduce(
      (max, s) => (s.examDate > max ? s.examDate : max),
      today
    );
    const cap = addDays(today, 29);
    const endDate = lastExam < cap ? lastExam : cap;

    try {
      const input = { startDate: today, endDate, hoursPerDay, subjects };
      const response = await askAI(
        [{ role: "user", parts: [{ text: JSON.stringify(input) }] }],
        PLANNER_PROMPT,
        true
      );

      const raw = (response.text || "").replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error("Reply was not a list");

      // ----- check what the AI sent back -----
      const byName = new Map(subjects.map((s) => [s.name.toLowerCase(), s]));
      const days = [];

      for (const day of parsed) {
        const date = String(day?.date || "");
        if (!isRealDate(date) || date < today || date > endDate) continue;

        const items = (Array.isArray(day.items) ? day.items : [])
          .slice(0, 8)
          .map((it) => ({
            subject: String(it?.subject || "").trim().slice(0, 60),
            task: String(it?.task || "").trim().slice(0, 120),
            minutes: Math.min(240, Math.max(5, Math.round(Number(it?.minutes)) || 30)),
          }))
          .filter((it) => it.subject && it.task)
          // drop anything planned after that subject's exam
          .filter((it) => {
            const s = byName.get(it.subject.toLowerCase());
            return !s || date <= s.examDate;
          });

        if (items.length > 0) days.push({ date, items });
      }

      days.sort((a, b) => a.date.localeCompare(b.date));
      if (days.length === 0) throw new Error("No valid days in reply");

      const plan = { startDate: today, endDate, hoursPerDay, subjects, days };

      await pool.query(
        `INSERT INTO study_plans (user_id, plan) VALUES ($1, $2::jsonb)
         ON CONFLICT (user_id) DO UPDATE SET plan = EXCLUDED.plan, created_at = now()`,
        [req.user.id, JSON.stringify(plan)]
      );
      // a new plan starts with nothing ticked
      await pool.query("DELETE FROM plan_done WHERE user_id = $1", [req.user.id]);

      res.json({ plan, done: [] });
    } catch (err) {
      console.error("Planner error:", err.message);
      if (isBusy(err)) {
        return res
          .status(503)
          .json({ error: "The AI is busy right now. Please try again in a minute." });
      }
      res.status(502).json({ error: "Could not make a plan. Please try again." });
    }
  });
};