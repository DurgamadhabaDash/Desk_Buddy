import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const API = "http://localhost:5000/api/ai/chat";

const MODES = [
  { value: "exam", label: "Exam answer" },
  { value: "simple", label: "Simple + example" },
  { value: "summary", label: "Summarise" },
];

function AIAssistant() {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [mode, setMode] = useState("exam");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim() || loading) return;

    const updated = [...messages, { role: "user", text: text.trim() }];
    setMessages(updated);
    setText("");
    setError("");
    setLoading(true);

    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: updated, mode }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Something went wrong");
      } else {
        setMessages([...updated, { role: "model", text: data.reply }]);
      }
    } catch {
      setError("Could not reach the server");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <select
        value={mode}
        onChange={(e) => setMode(e.target.value)}
        className="mb-3 rounded border border-slate-300 px-2 py-1 text-sm"
      >
        {MODES.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </select>

      <div className="mb-3 max-h-72 space-y-2 overflow-y-auto">
        {messages.length === 0 && (
          <p className="text-sm text-slate-400">
            Ask a doubt, for example: "What is a pull-up resistor?"
          </p>
        )}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div
              key={i}
              className="ml-8 rounded bg-sky-100 px-3 py-2 text-sm text-slate-800"
            >
              {m.text}
            </div>
          ) : (
            <div
              key={i}
              className="mr-8 rounded bg-slate-100 px-3 py-2 text-sm text-slate-800 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2 [&_table]:w-full [&_th]:border [&_td]:border [&_th]:px-2 [&_td]:px-2 [&_th]:text-left"
            >
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.text}</ReactMarkdown>
            </div>
          )
        )}
        {loading && <p className="text-sm text-slate-400">Thinking...</p>}
      </div>

      {error && <p className="mb-2 text-sm text-red-500">{error}</p>}

      <form onSubmit={send} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ask a study question..."
          className="flex-1 rounded border border-slate-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded bg-sky-600 px-4 py-2 text-sm text-white hover:bg-sky-700 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}

export default AIAssistant;