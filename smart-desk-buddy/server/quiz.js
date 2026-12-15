// AI quiz from a note: route, input checks and reply checks

const QUIZ_PROMPT =
  "Create exactly 5 multiple choice questions from the student's note. " +
  "Return only a JSON array. Each element has the form " +
  '{"q":"question","options":["A","B","C","D"],"answer":0,"why":"one short sentence"}. ' +
  "Each question has exactly 4 different options and exactly one correct option. " +
  "answer is the index (0 to 3) of the correct option. " +
  "Questions under 25 words, options under 12 words, why under 25 words. " +
  "Use only facts from the note. " +
  "Use plain text only, with no Markdown, no LaTeX and no $ symbols.";

// random order, so the right answer is not always in the same place
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

module.exports = function registerQuiz(
  app,
  { requireAuth, aiLimiter, askAI, ai, isBusy }
) {
  app.post("/api/ai/quiz", requireAuth, aiLimiter, async (req, res) => {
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
        QUIZ_PROMPT,
        true
      );

      const raw = (response.text || "").replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error("Reply was not a list");

      // check every question before it reaches the browser
      const questions = [];
      for (const item of parsed.slice(0, 10)) {
        const q = String(item?.q || "").trim().slice(0, 200);
        const options = Array.isArray(item?.options)
          ? item.options.map((o) => String(o ?? "").trim().slice(0, 120))
          : [];
        const answer = Number(item?.answer);
        const why = String(item?.why || "").trim().slice(0, 200);

        const valid =
          q &&
          options.length === 4 &&
          options.every(Boolean) &&
          new Set(options).size === 4 &&
          Number.isInteger(answer) &&
          answer >= 0 &&
          answer <= 3;
        if (!valid) continue;

        const mixed = shuffle(
          options.map((text, i) => ({ text, correct: i === answer }))
        );
        questions.push({
          q,
          options: mixed.map((o) => o.text),
          answer: mixed.findIndex((o) => o.correct),
          why,
        });
      }

      if (questions.length < 3) throw new Error("Too few valid questions");
      res.json({ questions: questions.slice(0, 5) });
    } catch (err) {
      console.error("Quiz error:", err.message);
      if (isBusy(err)) {
        return res
          .status(503)
          .json({ error: "The AI is busy right now. Please try again in a minute." });
      }
      res.status(502).json({
        error: "Could not make a quiz. Try a longer note, or try again.",
      });
    }
  });
};