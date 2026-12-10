import { useEffect, useState } from "react";
import Navbar from "./components/Navbar";
import TaskBoard from "./components/TaskBoard";
import FocusTimer from "./components/FocusTimer";
import AIAssistant from "./components/AIAssistant";
import Notes from "./components/Notes";

function Card({ title, children }) {
  return (
    <div className="rounded-xl bg-white p-5 shadow">
      <h2 className="mb-3 text-lg font-semibold text-slate-700">{title}</h2>
      {children}
    </div>
  );
}

function App() {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="min-h-screen bg-slate-100">
      <Navbar />
      <main className="mx-auto grid max-w-5xl gap-5 p-6 md:grid-cols-2">
        <Card title="Time">
          <p className="text-4xl font-bold text-slate-800">
            {time.toLocaleTimeString()}
          </p>
          <p className="text-slate-500">{time.toDateString()}</p>
        </Card>
        <Card title="Today's Tasks">
          <TaskBoard />
        </Card>
        <Card title="Focus Timer">
          <FocusTimer />
        </Card>
        <Card title="AI Study Assistant">
          <AIAssistant />
        </Card>
        <div className="md:col-span-2">
          <Card title="Notes">
            <Notes />
          </Card>
        </div>
      </main>
    </div>
  );
}

export default App;