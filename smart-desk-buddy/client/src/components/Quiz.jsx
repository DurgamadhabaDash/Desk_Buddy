import { useState } from "react";

function Quiz({ questions, onClose }) {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const q = questions[index];
  const answered = picked !== null;

  const choose = (i) => {
    if (answered) return;
    setPicked(i);
    if (i === q.answer) setScore((s) => s + 1);
  };

  const next = () => {
    if (index + 1 >= questions.length) {
      setFinished(true);
      return;
    }
    setIndex(index + 1);
    setPicked(null);
  };

  const restart = () => {
    setIndex(0);
    setPicked(null);
    setScore(0);
    setFinished(false);
  };

  if (finished) {
    const total = questions.length;
    const ratio = score / total;
    const message =
      ratio === 1
        ? "Perfect score!"
        : ratio >= 0.6
        ? "Good work. A quick revision will make it perfect."
        : "Read the note again and try once more.";

    return (
      <div className="mt-2 rounded bg-sky-50 p-3 text-center">
        <p className="text-lg font-semibold text-slate-800">
          You got {score} of {total}
        </p>
        <p className="mb-3 text-sm text-slate-600">{message}</p>
        <div className="flex justify-center gap-4 text-sm">
          <button
            onClick={restart}
            className="text-sky-600 hover:text-sky-800"
          >
            Try again
          </button>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-700">
            Close quiz
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2 rounded bg-sky-50 p-3">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
        <span>
          Question {index + 1} of {questions.length}
        </span>
        <button onClick={onClose} className="hover:text-slate-700">
          Close
        </button>
      </div>

      <p className="mb-3 text-sm font-medium text-slate-800">{q.q}</p>

      <div className="space-y-2">
        {q.options.map((option, i) => {
          let style = "border-slate-300 bg-white hover:border-sky-500";
          if (answered && i === q.answer) {
            style = "border-green-500 bg-green-500/20";
          } else if (answered && i === picked) {
            style = "border-red-500 bg-red-500/20";
          } else if (answered) {
            style = "border-slate-300 bg-white opacity-60";
          }

          return (
            <button
              key={i}
              onClick={() => choose(i)}
              disabled={answered}
              className={`w-full rounded border px-3 py-2 text-left text-sm text-slate-800 ${style}`}
            >
              {option}
            </button>
          );
        })}
      </div>

      {answered && (
        <div className="mt-3">
          <p className="mb-2 text-sm text-slate-600">
            {picked === q.answer ? "Correct. " : "Not quite. "}
            {q.why}
          </p>
          <button
            onClick={next}
            className="rounded bg-sky-600 px-4 py-1.5 text-sm text-white hover:bg-sky-700"
          >
            {index + 1 >= questions.length ? "See score" : "Next question"}
          </button>
        </div>
      )}
    </div>
  );
}

export default Quiz;