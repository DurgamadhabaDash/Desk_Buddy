# Smart Desk Buddy

A full-stack study dashboard that keeps everything a student needs on one page: tasks, a custom focus timer, habit tracking, notes, an AI study assistant and an AI study planner. Every user gets their own private account, and there is a light and a dark theme.

**Live demo:** https://desk-buddy-1.onrender.com

> The backend runs on a free hosting tier and sleeps after 15 minutes without traffic. The first request after a break can take 30 to 60 seconds. After that it is fast.

![Dashboard](docs/dashboard.png)

## Features

- **Accounts:** register, log in and log out. Each user sees only their own data.
- **Tasks:** add, tick off and delete tasks.
- **Focus timer:** set your own focus (1 to 180 min) and break (1 to 60 min) lengths, or use the 15, 25, 45 and 60 minute presets. A sound, a browser notification and a vibration tell you when time is up, and the countdown shows in the browser tab title. The timer runs on the clock, so it stays accurate when the tab is in the background.
- **Habit tracker:** tick habits for each of the last 7 days, see the current streak and the best streak, and view a weekly chart.
- **Notes:** create, search and delete notes.
- **AI study assistant:** ask doubts in three modes (exam answer, simple explanation with an example, summary).
- - **Note tools:** summarise a note, turn it into flashcards you can flip through, or take a 5 question multiple choice quiz with instant feedback and a score.
- **AI study planner:** enter subjects, exam dates, difficulty, topics and daily study hours, and get a day-by-day plan. The plan is saved per user and shows today highlighted.
- **Navigation:** a sticky navbar with smooth scrolling to each section and a highlight for the section you are on.
- **Dark mode:** a sun and moon toggle that remembers your choice and follows your device setting the first time.

## Tech stack

| Part | Technology |
|---|---|
| Frontend | React, Vite, Tailwind CSS, react-markdown |
| Backend | Node.js, Express |
| Database | PostgreSQL (hosted on Supabase) |
| Authentication | JWT, bcryptjs |
| AI | Google Gemini API (`@google/genai`) |
| Hosting | Render (static site and web service) |

## How it works

```
Browser (React)  ->  Express API on Render  ->  PostgreSQL on Supabase
                              |
                              +-> Gemini API (key stays on the server)
```

The browser never talks to the AI or the database directly. Every request goes through the Express API, which checks the login token first.

## API overview

| Route | What it does |
|---|---|
| `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | Create an account, log in, check the token |
| `/api/tasks`, `/api/notes`, `/api/habits` | Create, read, update and delete the user's own records |
| `POST /api/ai/chat` | AI study assistant |
| `POST /api/ai/flashcards` | Flashcards from a note |
| `POST /api/ai/flashcards` | Flashcards from a note |
| `POST /api/ai/quiz` | Multiple choice quiz from a note |
| `GET`, `POST`, `DELETE /api/planner` and `POST /api/ai/planner` | Read, create and delete the study plan |

## Security notes

- Passwords are hashed with bcrypt and never stored in plain text.
- Login uses signed JWT tokens that expire after 7 days.
- Every data route requires a valid token and filters by the logged-in user, so one user cannot read or change another user's records.
- Row Level Security is enabled on all database tables.
- Rate limits: 20 login or register attempts per 15 minutes per visitor, and 40 AI requests per hour per user (chat, flashcards and the planner share this limit).
- Input lengths are capped. AI replies for flashcards and the planner are parsed and checked before they are used or saved (valid dates, limited length, nothing planned after an exam date).
- CORS is restricted to the deployed website.
- API keys, the database URL and the JWT secret live in environment variables and are never committed.

## Project structure

```
smart-desk-buddy/
  client/                    React app
    src/
      api.js                 fetch helper that adds the login token
      App.jsx                layout, theme and login state
      components/            Login, Navbar, TaskBoard, FocusTimer, Habits,
                             Notes, Flashcards, AIAssistant, StudyPlanner
  server/                    Express API
    index.js                 routes, AI helpers, rate limits
    auth.js                  register, login, token check
    planner.js               AI study planner routes and checks
    db.js                    database connection and table setup
    .env.example             names of the environment variables
```

## Run it locally

You need Node.js, a free [Supabase](https://supabase.com) project and a Gemini API key.

**1. Clone the repository**

```bash
git clone https://github.com/DurgamadhabaDash/Desk_Buddy.git
cd Desk_Buddy/smart-desk-buddy
```

**2. Start the backend**

```bash
cd server
npm install
```

Create a file named `.env` inside `server` (see `.env.example`):

```
DATABASE_URL=your_supabase_connection_string
JWT_SECRET=a_long_random_secret
GEMINI_API_KEY=your_gemini_key
GEMINI_MODEL=a_current_gemini_flash_model
GEMINI_FALLBACK_MODEL=
CORS_ORIGIN=
```

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Then start the server:

```bash
npm start
```

The tables are created automatically on the first start. The API runs on `http://localhost:5000`.

**3. Start the frontend**

In a second terminal:

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`.

## Deployment

- **Backend:** Render web service with root directory `smart-desk-buddy/server`, build command `npm install`, start command `npm start`. The environment variables above are set in Render, and `CORS_ORIGIN` is the website URL.
- **Frontend:** Render static site with root directory `smart-desk-buddy/client`, build command `npm install && npm run build`, publish directory `dist`, and `VITE_API_URL` set to the backend URL.
- **Database:** Supabase Postgres.

## What I learned

- Building a REST API with Express and connecting it to a React frontend
- Moving from a local SQLite file to hosted PostgreSQL
- Password hashing, JWT authentication and protecting routes per user
- Calling an AI API safely from the server, with retries, structured JSON output and validation of the reply
- Rate limiting, CORS and environment variables for a public deployment
- Building features with browser APIs: notifications, audio, local storage, scrolling and theming
- Deploying a full-stack app and debugging it with logs

## Ideas for the future

- Saved focus sessions with a weekly study-time chart
- Saved AI chat history
- Editing tasks and notes, and due dates for tasks
- Mobile layout polish
- Automated tests and a GitHub Actions check on every push

## Author

Built by [DurgamadhabaDash](https://github.com/DurgamadhabaDash) as a learning project.