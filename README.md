# Smart Desk Buddy

A full-stack study dashboard that keeps everything a student needs on one page: tasks, a focus timer, habit tracking, notes and an AI study assistant. Every user gets their own private account.

**Live demo:** https://desk-buddy-1.onrender.com

> The backend runs on a free hosting tier and sleeps after 15 minutes without traffic. The first request after a break can take 30 to 60 seconds. After that it is fast.

<!-- Add a screenshot: put an image at docs/dashboard.png and uncomment the next line -->
<!-- ![Dashboard](docs/dashboard.png) -->

## Features

- **Accounts:** register, log in and log out. Each user sees only their own data.
- **Tasks:** add, tick off and delete tasks.
- **Focus timer:** 25 minute focus and 5 minute break cycles with a session counter.
- **Habit tracker:** tick habits for each of the last 7 days, see the current streak and the best streak, and view a weekly chart.
- **Notes:** create, search and delete notes.
- **AI study assistant:** ask doubts in three modes (exam answer, simple explanation with an example, summary).
- **Note tools:** one click to summarise a note or turn it into flashcards you can flip through.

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

## Security notes

- Passwords are hashed with bcrypt and never stored in plain text.
- Login uses signed JWT tokens that expire after 7 days.
- Every data route requires a valid token and filters by the logged-in user, so one user cannot read or change another user's records.
- Row Level Security is enabled on all database tables.
- Rate limits: 20 login or register attempts per 15 minutes per visitor, and 40 AI requests per hour per user.
- Input lengths are capped, and AI replies are validated before they are used.
- CORS is restricted to the deployed website.
- API keys, the database URL and the JWT secret live in environment variables and are never committed.

## Project structure

```
smart-desk-buddy/
  client/                React app
    src/
      api.js             fetch helper that adds the login token
      App.jsx
      components/        Login, Navbar, TaskBoard, FocusTimer, Habits,
                         Notes, Flashcards, AIAssistant
  server/                Express API
    index.js             routes, AI helpers, rate limits
    auth.js              register, login, token check
    db.js                database connection and table setup
    .env.example         names of the environment variables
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
- Calling an AI API safely from the server, with retries and structured JSON output
- Rate limiting, CORS and environment variables for a public deployment
- Deploying a full-stack app and debugging it with logs

## Ideas for the future

- AI study planner that builds a daily plan from subjects and exam dates
- Saved focus sessions with a weekly study-time chart
- Saved AI chat history
- Editing tasks and notes, and due dates for tasks
- Dark mode

## Author

Built by [DurgamadhabaDash](https://github.com/DurgamadhabaDash) as a learning project.