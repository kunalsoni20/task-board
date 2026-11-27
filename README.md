# Task Board

A small Jira / Trello style task manager for teams. Users create projects, invite team members by email, and track tasks on a three-column board (To Do, In Progress, Done) with drag and drop, filters and comments.

Built as a full-stack portfolio project with **React**, **Node.js / Express** and **PostgreSQL** (raw SQL, no ORM).

## Features

- **Accounts**: register and log in. Passwords are hashed with bcrypt, sessions use a JWT.
- **Projects**: create a project and you become its owner. The owner can add members by email, remove members, rename the project and delete it.
- **Private by default**: you only see projects you own or are a member of. Every project, task and comment endpoint checks membership on the server.
- **Tasks**: title, description, status, priority, assignee (must be a project member), due date, creator and timestamps. Any member can create, edit, move and delete tasks.
- **Board**: three columns with counts. Cards show the title, priority badge, assignee initials, due date and comment count. Overdue dates are highlighted in red.
- **Two ways to move a card**: native HTML5 drag and drop, and a status dropdown on each card (so it also works on phones).
- **Filters**: by assignee, by priority and a text search over title and description.
- **Task details**: edit every field in a popup and discuss the task in a comments thread. A comment can be deleted by its author or by the project owner.
- **Projects page**: task counts and a progress bar (done / total) per project.
- **Assistant**: an "Ask assistant" button on every board. Ask "which tasks are overdue?", "what should I work on?" or "who has the most open tasks?". Works with no API key; can be upgraded to an AI model. It only knows the project you are looking at.
- **Login attempt limit**: repeated failed logins are blocked for 15 minutes.
- **Responsive**: columns stack on small screens. Clear loading, empty and error states.
- **Demo data**: the database fills itself with sample users, projects, tasks and comments on first start.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, React Router, Vite, plain CSS (one stylesheet, no UI framework) |
| Backend | Node.js, Express 5 (ES modules) |
| Database | PostgreSQL with raw SQL. Locally it runs embedded through PGlite, so nothing needs to be installed |
| Auth | JSON Web Tokens (jsonwebtoken) and bcryptjs |
| Tests | Node's built-in test runner (`node:test`) |

## Folder structure

```
task-board/
├── README.md
├── .gitignore
├── server/
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   │   ├── index.js            start the server (loads .env, prepares the database)
│   │   ├── app.js              Express app: routes and the central error handler
│   │   ├── db.js               database connection, query() and transaction() helpers
│   │   ├── schema.sql          tables, foreign keys and indexes
│   │   ├── seed.js             demo data, added when the database is empty
│   │   ├── utils.js            validation helpers and httpError()
│   │   ├── middleware/
│   │   │   ├── auth.js         JWT: signToken() and requireAuth
│   │   │   └── access.js       membership and owner checks
│   │   └── routes/
│   │       ├── auth.js         register, login, me
│   │       ├── projects.js     projects and members
│   │       ├── tasks.js        tasks and filters
│   │       └── comments.js     comments
│   └── test/
│       └── api.test.js         API tests
└── client/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vite.config.js          dev server on port 5175 with a proxy for /api
    ├── vercel.json             single-page app rewrite for Vercel
    ├── public/_redirects       single-page app rewrite for Netlify
    └── src/
        ├── main.jsx            entry point
        ├── App.jsx             routes and the login guard
        ├── api.js              fetch helper (adds the token, handles errors)
        ├── AuthContext.jsx     who is logged in, login / register / logout
        ├── utils.js            initials, date formatting, overdue check
        ├── styles.css          all styles
        ├── components/
        │   ├── Navbar.jsx
        │   ├── Modal.jsx
        │   ├── TaskCard.jsx
        │   ├── TaskModal.jsx       create / edit a task, comments thread
        │   └── MembersPanel.jsx    members and project settings
        └── pages/
            ├── LoginPage.jsx
            ├── ProjectsPage.jsx
            └── BoardPage.jsx
```

## Database schema

Five tables. The full SQL is in `server/src/schema.sql`.

| Table | Important columns | Notes |
| --- | --- | --- |
| `users` | id, name, email (unique), password_hash | |
| `projects` | id, name, description, owner_id | `owner_id` points to `users` |
| `project_members` | project_id, user_id | Join table. Primary key is the pair (project_id, user_id). The owner is stored here too |
| `tasks` | id, project_id, title, description, status, priority, assignee_id, due_date, created_by, created_at, updated_at | CHECK constraints allow only valid status and priority values |
| `comments` | id, task_id, user_id, body, created_at | |

Relations and delete rules:

- A user owns many projects. A project has many members and a user can be in many projects (many to many through `project_members`).
- A project has many tasks. A task has many comments.
- Delete a project: its members, tasks and comments are deleted with it (`ON DELETE CASCADE`).
- Delete a task: its comments are deleted with it (`ON DELETE CASCADE`).
- Delete a user: tasks stay, but `assignee_id` and `created_by` become empty (`ON DELETE SET NULL`).
- Indexes exist on the lookup columns: `projects.owner_id`, `project_members.user_id`, `tasks (project_id, status)`, `tasks.assignee_id`, `comments.task_id`, `comments.user_id`.

## How to run locally

You need Node.js 20 or newer. PostgreSQL does **not** need to be installed: without a `DATABASE_URL` the server uses an embedded PostgreSQL (PGlite) and keeps its files in `server/data/`.

Terminal 1, the API (http://localhost:5002):

```bash
cd server
npm install
npm run dev
```

Terminal 2, the React app (http://localhost:5175):

```bash
cd client
npm install
npm run dev
```

Open http://localhost:5175 and log in with a demo account.

Other commands:

```bash
cd server && npm test        # run the API tests (uses an in-memory database)
cd client && npm run build   # production build into client/dist
```

To start again with fresh demo data, stop the server and delete the `server/data` folder.

## Demo logins

All demo accounts use the password **`Demo@123`** (defined in `server/src/seed.js`). The login page has buttons that fill these in.

| Name | Email | Role in the demo data |
| --- | --- | --- |
| Priya Sharma | priya@board.test | Owner of "Website Redesign", member of "Mobile App Launch" |
| Rahul Verma | rahul@board.test | Owner of "Mobile App Launch", member of "Website Redesign" |
| Neha Patel | neha@board.test | Member of "Website Redesign" only |

Log in as Neha to see that she cannot see or open "Mobile App Launch".

## API endpoints

All routes start with `/api`. Every route except register, login and health needs the header `Authorization: Bearer <token>`. Errors always look like `{ "error": "message" }`.

| Method | Path | Who | What it does |
| --- | --- | --- | --- |
| GET | `/health` | anyone | Server check |
| POST | `/auth/register` | anyone | Create an account, returns `{ token, user }` |
| POST | `/auth/login` | anyone | Log in, returns `{ token, user }` |
| GET | `/auth/me` | logged in | The current user |
| GET | `/projects` | logged in | Your projects with task, done and member counts |
| POST | `/projects` | logged in | Create a project (you become the owner) |
| GET | `/projects/:projectId` | member | Project details with the member list |
| PATCH | `/projects/:projectId` | owner | Change name or description |
| DELETE | `/projects/:projectId` | owner | Delete the project |
| POST | `/projects/:projectId/members` | owner | Add a member, body `{ email }` |
| DELETE | `/projects/:projectId/members/:userId` | owner | Remove a member (their tasks become unassigned) |
| GET | `/projects/:projectId/tasks` | member | List tasks. Filters: `assignee` (user id or `none`), `priority`, `status`, `search` |
| POST | `/projects/:projectId/tasks` | member | Create a task |
| GET | `/tasks/:taskId` | member | One task |
| PATCH | `/tasks/:taskId` | member | Change any fields. Moving a card sends only `{ status }` |
| DELETE | `/tasks/:taskId` | member | Delete a task |
| GET | `/tasks/:taskId/comments` | member | List comments |
| POST | `/tasks/:taskId/comments` | member | Add a comment, body `{ body }` |
| DELETE | `/comments/:commentId` | author or owner | Delete a comment |
| GET | `/ai/status` | logged in | Which assistant mode is active (`builtin` or `ai`) |
| POST | `/projects/:projectId/ai/ask` | member | Ask the assistant about this project, body `{ question }` |

Status codes: `400` invalid input, `401` not logged in, `403` logged in but not allowed, `404` not found, `409` already exists (duplicate email, already a member).

## Environment variables

Server (`server/.env`, copy from `server/.env.example`):

| Name | Default | Meaning |
| --- | --- | --- |
| `PORT` | `5002` | Port of the API |
| `JWT_SECRET` | a development-only value | Secret used to sign login tokens. Required in production |
| `DATABASE_URL` | empty | PostgreSQL connection string. Empty means embedded PostgreSQL in `server/data/` |
| `CLIENT_URL` | empty | Address of the frontend that may call the API (CORS). Empty allows any origin |
| `PGLITE_DIR` | `server/data/pgdata` | Where the embedded database is stored. The tests use `memory://` |
| `ANTHROPIC_API_KEY` | empty | Optional. Lets an AI model answer free-form questions. The assistant works without it |
| `LOGIN_ATTEMPT_LIMIT` | `20` | Failed login attempts allowed per address in 15 minutes |

Client (`client/.env`, copy from `client/.env.example`):

| Name | Default | Meaning |
| --- | --- | --- |
| `VITE_API_URL` | empty | Address of the API when it is hosted separately, for example `https://my-api.onrender.com`. Empty in development because Vite proxies `/api` to port 5002 |

## How it works (interview notes)

### Login flow

1. The user sends email and password to `POST /api/auth/login`.
2. The server finds the user and compares the password with the stored hash using `bcrypt.compare`. The real password is never stored.
3. If it matches, the server signs a JWT that contains the user id and expires after 8 hours, and returns it.
4. The React app saves the token in `localStorage` (`AuthContext.jsx`). The helper in `api.js` adds it to every request as `Authorization: Bearer <token>`.
5. On the server the `requireAuth` middleware verifies the token and puts the user on `req.user`. No token or a bad token gives `401`.
6. When the page is reloaded, the app calls `GET /api/auth/me` to turn the saved token back into a user. If the token has expired, the app removes it and shows the login page.

### Membership checks (authorisation)

- Authentication answers "who are you?". Authorisation answers "are you allowed to do this?". They are separate steps.
- The `project_members` table says who belongs to which project. The owner has a row there too.
- `loadProject` (in `middleware/access.js`) runs before every route with `:projectId`. It returns `404` if the project does not exist and `403` if the user has no row in `project_members`.
- `loadTask` does the same for routes with `:taskId`: it first finds the task, then checks membership of the project that task belongs to. This is why a user cannot open a task from another team just by guessing its id.
- `requireOwner` runs after `loadProject` on owner-only routes (members, rename, delete) and compares `project.owner_id` with `req.user.id`.
- The list of projects uses a `JOIN` on `project_members`, so other people's projects are never selected at all.
- The assignee of a task must be a member of the same project. The server checks this on create and update.
- The UI hides buttons the user may not use, but that is only for convenience. The real protection is always on the server.

### How drag and drop updates the status

1. Each card has the `draggable` attribute. In `onDragStart` it stores its task id with `event.dataTransfer.setData('text/plain', id)` (`TaskCard.jsx`).
2. Each column handles `onDragOver` and calls `event.preventDefault()`. That is how the browser knows a drop is allowed there.
3. In `onDrop` the column reads the id back with `getData` and calls `moveTask(taskId, columnStatus)` (`BoardPage.jsx`).
4. `moveTask` first updates React state so the card moves instantly (an optimistic update), then sends `PATCH /api/tasks/:id` with `{ "status": "in_progress" }`.
5. The server validates the status, updates the row and sets `updated_at`. If the request fails, the app shows the error and reloads the tasks so the card returns to its real column.
6. The dropdown on the card calls the same `moveTask` function, so there is only one code path for moving a task.

### The assistant (works without any key)

The browser sends the question to our backend, which reads a snapshot of the data from the database. Then one of two things happens:

- **No API key (the default):** the built-in assistant in `server/src/assistant/builtin.js` answers. It is ordinary code: it looks for keywords in the question and builds the answer from the snapshot. It costs nothing, sends nothing outside the server and needs no key. It only understands the kinds of question it was written for, and says so when it does not understand.
- **`ANTHROPIC_API_KEY` set on the server:** the snapshot and the question go to the Claude API, which understands free-form questions. If that call fails, the built-in assistant answers instead, so the feature always works.

Users never need a key. A key, if used, is set once by the owner in the server `.env` file and never reaches the browser. In both modes the assistant only reads data, and each answer is labelled "Built-in assistant" or "AI model". The assistant route uses the same membership check as every other project route, so a non-member gets `403`, and the snapshot holds only that one project.

### Login attempt limit

After 20 failed login or register attempts from one address in 15 minutes, further attempts get a `429` response. This slows down password guessing. Successful logins are not counted. The limit can be changed with `LOGIN_ATTEMPT_LIMIT`.

### Other points worth knowing

- **SQL injection**: every query uses placeholders (`$1`, `$2`) and never puts user input directly into the SQL text.
- **Transactions**: creating a project inserts into `projects` and `project_members`. Both run in one transaction, so there is never a project without its owner as a member.
- **Partial update**: `PATCH /tasks/:id` merges the fields that were sent with the saved task, validates the result, then saves it.
- **Central error handler**: routes just `throw httpError(400, 'message')`. One handler in `app.js` turns every error into a JSON response. Express 5 forwards errors from `async` handlers automatically.
- **Filters**: the board sends its filters as a query string. The server adds one `AND` condition and one placeholder per filter.
- **Search debounce**: the board waits 300 ms after the last key press before searching, to avoid a request on every letter.

## Deploy with one click (Render Blueprint)

`render.yaml` in this repository describes the whole deployment: the API and the website. On [render.com](https://render.com), choose **New, Blueprint**, pick this repository and click **Apply**. Render builds both services from GitHub and generates `JWT_SECRET` itself. The website will be at `https://kunalsoni-taskboard.onrender.com`.

No database account is needed: without `DATABASE_URL` the API uses its embedded PostgreSQL and fills it with demo data. A free Render service has no permanent disk, so the data returns to the demo data whenever the service restarts. For permanent data, create a PostgreSQL database (for example on Neon) and set `DATABASE_URL` on the API service. The service names in `render.yaml` must be free on Render; if one is taken, change the name and the two addresses that use it.

## Deployment notes (manual steps)

The three parts can be hosted separately on free tiers.

1. **Database (Neon or Render PostgreSQL)**: create a PostgreSQL database and copy its connection string. Nothing has to be created by hand: the server runs `schema.sql` and adds the demo data on its first start.
2. **API (Render web service)**:
   - Root directory: `server`
   - Build command: `npm install`
   - Start command: `npm start`
   - Environment variables: `DATABASE_URL` (the connection string, with `?sslmode=require` if the provider asks for it), `JWT_SECRET` (a long random string), `NODE_ENV=production`, and `CLIENT_URL` (the address of the deployed frontend). Render sets `PORT` itself.
3. **Frontend (Vercel or Netlify)**:
   - Root / base directory: `client`
   - Build command: `npm run build`
   - Output / publish directory: `dist`
   - Environment variable: `VITE_API_URL` set to the address of the API, without `/api` at the end.
   - `client/vercel.json` and `client/public/_redirects` send every path to `index.html`, so reloading a page such as `/projects/1` works.

Remember that the demo accounts and their password are public in this README. Remove or change the seed before using the app for real data.

## Screenshots

Add your own screenshots here after running the app, for example:

| Page | File |
| --- | --- |
| Login page with demo buttons | `screenshots/login.png` |
| Projects page | `screenshots/projects.png` |
| Board with three columns | `screenshots/board.png` |
| Task details with comments | `screenshots/task.png` |
| Board on a phone | `screenshots/mobile.png` |

```md
![Board](screenshots/board.png)
```
