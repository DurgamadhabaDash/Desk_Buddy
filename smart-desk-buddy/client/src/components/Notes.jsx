import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Flashcards from "./Flashcards";

const NOTES_API = "http://localhost:5000/api/notes";
const AI_API = "http://localhost:5000/api/ai/chat";
const CARDS_API = "http://localhost:5000/api/ai/flashcards";

function Notes() {
  const [notes, setNotes] = useState([]);
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [summaries, setSummaries] = useState({}); // { noteId: "summary text" }
  const [decks, setDecks] = useState({}); // { noteId: [{ q, a }, ...] }
  const [busy, setBusy] = useState(""); // e.g. "sum-3" or "cards-3"
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${NOTES_API}?q=${encodeURIComponent(search)}`)
      .then((res) => res.json())
      .then((data) => setNotes(data))
      .catch(() => setError("Could not load notes"));
  }, [search]);

  const addNote = async (e) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    try {
      const res = await fetch(NOTES_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content }),
      });
      const data = await res.json();
      if (!res.ok) return setError(data.error || "Could not save note");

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
      await fetch(`${NOTES_API}/${id}`, { method: "DELETE" });
      setNotes(notes.filter((n) => n.id !== id));
    } catch {
      setError("Could not delete note");
    }
  };

  const summarise = async (note) => {
    setBusy(`sum-${note.id}`);
    setError("");

    try {
      const res = await fetch(AI_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "summary",
          messages: [{ role: "user", text: `${note.title}\n\n${note.content}` }],
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Could not summarise");
      } else {
        setSummaries({ ...summaries, [note.id]: data.reply });
      }
    } catch {
      setError("Could not reach the server");
    } finally {
      setBusy("");
    }
  };

  // NEW: ask the AI for flashcards from this note
  const makeCards = async (note) => {
    setBusy(`cards-${note.id}`);
    setError("");

    try {
      const res = await fetch(CARDS_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: note.title, content: note.content }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Could not make flashcards");
      } else {
        setDecks({ ...decks, [note.id]: data.cards });
      }
    } catch {
      setError("Could not reach the server");
    } finally {
      setBusy("");
    }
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
            <div className="mb-1 flex items-start justify-between gap-2">
              <h3 className="font-semibold text-slate-700">{n.title}</h3>
              <div className="flex shrink-0 gap-3 text-xs">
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
                  onClick={() => deleteNote(n.id)}
                  className="text-red-500 hover:text-red-700"
                >
                  Delete
                </button>
              </div>
            </div>

            <p className="whitespace-pre-wrap text-sm text-slate-600">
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
          </li>
        ))}
      </ul>
    </div>
  );
}

export default Notes;