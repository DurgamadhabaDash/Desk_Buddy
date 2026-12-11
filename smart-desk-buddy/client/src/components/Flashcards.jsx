import { useState } from "react";

function Flashcards({ cards }) {
  const [index, setIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);

  const card = cards[index];
  if (!card) return null;

  const go = (n) => {
    setIndex(n);
    setShowAnswer(false);
  };

  return (
    <div className="mt-2 rounded bg-amber-50 p-3">
      <p className="mb-1 text-xs text-slate-500">
        Card {index + 1} of {cards.length}
      </p>

      <button
        onClick={() => setShowAnswer(!showAnswer)}
        className="mb-1 w-full rounded bg-white px-3 py-4 text-left text-sm text-slate-800 shadow-sm"
      >
        {showAnswer ? card.a : card.q}
      </button>

      <p className="mb-2 text-xs text-slate-400">
        {showAnswer ? "Answer" : "Question"} (click the card to flip)
      </p>

      <div className="flex gap-2">
        <button
          onClick={() => go(index - 1)}
          disabled={index === 0}
          className="rounded bg-slate-200 px-3 py-1 text-xs text-slate-700 disabled:opacity-40"
        >
          Previous
        </button>
        <button
          onClick={() => go(index + 1)}
          disabled={index === cards.length - 1}
          className="rounded bg-slate-200 px-3 py-1 text-xs text-slate-700 disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}

export default Flashcards;