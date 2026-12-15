import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Flashcards from "./Flashcards";
import Quiz from "./Quiz";
import { api } from "../api";

function Notes() {
  const [notes, setNotes] = useState([]);
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [summaries, setSummaries] = useState({});
  const [decks, setDecks] = useState({});
  const [quizzes, setQuizzes] = useState({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/api/notes?q=${encodeURIComponent(search)}`)
      .then(({ ok, data }) => {
        if (ok) setNotes(data);
        else setError("Could not load notes");
      })
      .catch(() => setError("Could not load notes"));
  }, [search]);

  const addNote = async (e) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    try {
      const { ok, data } = await api("/api/notes", {
        method: "POST",
        body: JSON.stringify({ title, content }),
      });
      if (!ok) return setError(data?.error || "Could not save note");

      setNotes([data, ...notes]);
      setTitle("");
      setContent("");
      setError("");
    } catch {
      setError("Could not reach the server");
    }
  };

  const deleteNote = async (id) => {
    try {
      const { ok } = await api(`/api/notes/${id}`, { method: "DELETE" });
      if (ok) setNotes(notes.filter((n) => n.id !== id));
    } catch {
      setError("Could not delete note");
    }
  };

  const summarise = async (note) => {
    setBusy(`sum-${note.id}`);
    setError("");

    try {
      const { ok, data } = await api("/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          mode: "summary",
          messages: [{ role: "user", text: `${note.title}\n\n${note.content}` }],
        }),
      });

      if (!ok) setError(data?.error || "Could not summarise");
      else setSummaries({ ...summaries, [note.id]: data.reply });
    } catch {
      setError("Could not reach the server");
    } finally {
      setBusy("");
    }
  };

  const makeCards = async (note) => {
    setBusy(`cards-${note.id}`);
    setError("");

    try {
      const { ok, data } = await api("/api/ai/flashcards", {
        method: "POST",
        body: JSON.stringify({ title: note.title, content: note.content }),
      });

      if (!ok) setError(data?.error || "Could not make flashcards");
      else setDecks({ ...decks, [note.id]: data.cards });
    } catch {
      setError("Could not reach the server");
    } finally {
      setBusy("");
    }
  };

  const makeQuiz = async (note) => {
    setBusy(`quiz-${note.id}`);
    setError("");

    try {
      const { ok, data } = await api("/api/ai/quiz", {
        method: "POST",
        body: JSON.stringify({ title: note.title, content: note.content }),
      });

      if (!ok) setError(data?.error || "Could not make a quiz");
      else setQuizzes({ ...quizzes, [note.id]: data.questions });
    } catch {
      setError("Could not reach the server");
    } finally {
      setBusy("");
    }
  };

  const closeQuiz = (id) => {
    const rest = { ...quizzes };
    delete rest[id];
    setQuizzes(rest);
  };

  return (
    <div>
      <form onSubmit={addNote} className="mb-4 space-y-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Note title"
          maxLength={200}
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
        />
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Write your note here..."
          maxLength={4000}
          rows={4}
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
        />
        <button
          type="submit"
          className="rounded bg-sky-600 px-4 py-2 text-sm text-white hover:bg-sky-700"
        >
          Save note
        </button>
      </form>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search notes..."
        className="mb-3 w-full rounded border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
      />

      {error && <p className="mb-2 text-sm text-red-500">{error}</p>}

      {notes.length === 0 && !error && (
        <p className="text-sm text-slate-400">No notes found.</p>
      )}

      <ul className="space-y-3">
        {notes.map((n) => (
          <li key={n.id} className="rounded bg-slate-50 p-3">
            <div className="mb-1 flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
              <h3 className="min-w-0 break-words font-semibold text-slate-700">
                {n.title}
              </h3>
              <div className="flex flex-wrap gap-x-4 gap-y-1 py-1 text-xs">
                <button
                  onClick={() => summarise(n)}
                  disabled={busy !== ""}
                  className="text-sky-600 hover:text-sky-800 disabled:opacity-50"
                >
                  {busy === `sum-${n.id}` ? "Summarising..." : "Summarise"}
                </button>
                <button
                  onClick={() => makeCards(n)}
                  disabled={busy !== ""}
                  className="text-amber-600 hover:text-amber-800 disabled:opacity-50"
                >
                  {busy === `cards-${n.id}` ? "Making cards..." : "Flashcards"}
                </button>
                <button
                  onClick={() => makeQuiz(n)}
                  disabled={busy !== ""}
                  className="text-sky-600 hover:text-sky-800 disabled:opacity-50"
                >
                  {busy === `quiz-${n.id}` ? "Making quiz..." : "Quiz"}
                </button>
                <button
                  onClick={() => deleteNote(n.id)}
                  className="text-red-500 hover:text-red-700"
                >
                  Delete
                </button>
              </div>
            </div>

            <p className="whitespace-pre-wrap break-words text-sm text-slate-600">
              {n.content}
            </p>

            {summaries[n.id] && (
              <div className="mt-2 rounded bg-sky-50 px-3 py-2 text-sm text-slate-800 [&_ul]:list-disc [&_ul]:pl-5 [&_p]:mb-1">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {summaries[n.id]}
                </ReactMarkdown>
              </div>
            )}

            {decks[n.id] && <Flashcards cards={decks[n.id]} />}

            {quizzes[n.id] && (
              <Quiz questions={quizzes[n.id]} onClose={() => closeQuiz(n.id)} />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default Notes;