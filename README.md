# Quizza

Quizza is a quiz and performance dashboard with a separately authenticated content admin. The existing participant experience is served by Flask and reads questions from PostgreSQL; answer keys stay server-side until an attempt is submitted.

## Requirements

- Python 3.10+
- PostgreSQL
- VS Code Live Server is not used for this upgraded version. Run the Flask app so its API, sessions, static assets, and database are available from the same origin.
- AI question generation is optional and requires an OpenAI-compatible API key configured on the server.

## First-time setup (Windows)

1. Create a PostgreSQL database and user, then copy `.env.example` to `.env`.
2. Set `DATABASE_URL`, `SECRET_KEY`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` in `.env`. Never commit `.env`.
3. Optionally set `AI_API_KEY`, `AI_BASE_URL`, and `AI_MODEL` to enable document-based AI generation.
4. Create and activate a virtual environment, then install dependencies:

   ```powershell
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   py -m pip install -r backend\requirements.txt
   ```

5. Start Quizza from the project root:

   ```powershell
   py -m backend.app
   ```

6. Open `http://127.0.0.1:5000/` for the participant quiz and `http://127.0.0.1:5000/admin` for the admin dashboard.

On first start, Quizza creates the PostgreSQL tables, creates the configured initial admin account, and imports `questions.csv` only if the question table is empty. After that one-time bootstrap, PostgreSQL is the source of truth; changing the CSV does not overwrite the database.

## Admin dashboard

Sign in using the configured admin credentials. The dashboard supports:

- Import previews for CSV, XLSX, and JSON files, including row validation and editing before saving.
- Additive imports or replacement of one selected domain. Replacement is transactional, rejects invalid rows, and leaves other domains untouched. Duplicate question text is skipped in Add mode.
- AI question drafts from PDF, DOCX, and TXT study material. The backend extracts text and calls an OpenAI-compatible chat-completions API using server-only environment credentials. Generated questions require a supporting exact source quote and are previewed for editing and approval before saving.
- Search and filters, question creation/edit/deletion, and adding/removing empty custom domains.

### Question file columns

CSV, Excel, and JSON records use these fields:

`Domain, Section, Question Type, Question, Option A, Option B, Option C, Option D, Correct Answer, Explanation, Difficulty`

For Section A, set the type to `MCQ`, provide all four options, and use `A`–`D` (or an exact option value) for the answer. For Section B, set the type to `TRUE_FALSE`, use `True` and `False` in Option A and Option B, and provide `True` or `False` as the answer. Explanation and difficulty are optional; difficulty defaults to Intermediate.

JSON may be an array of question objects or an object with a `questions` array. Existing `questions.csv` seed rows using `domain,type,question,option_a,option_b,option_c,option_d,answer` remain supported for the initial bootstrap.

## Question generation and grading

The quiz endpoint selects five MCQs and five True/False questions for a domain and refuses to start if either section has fewer than five saved questions. It sends question text and options to the participant browser, but never sends correct answers before submission. The server grades answers and then returns the score, explanation, and answer review.

AI generation is a real server-to-server integration, not in-browser mock generation. Set the provider key only in `.env` or the hosting environment; never put it in `admin.js` or other frontend files. Extracted material is limited to 40,000 characters per generation request, and uploaded files are limited to 10 MB.

## Database

`backend/database.py` creates these tables:

- `admins` — admin usernames and password hashes.
- `domains` — quiz domain records.
- `questions` — question content, options, correct answer, explanation, difficulty, and timestamps.
- `uploaded_files` — metadata for successfully saved imports and study materials.
- `quiz_attempts` — participant, selected question IDs, submitted answers, score, and timestamps.

MCQ options are stored as JSONB in `questions`, so a separate options table is not needed. Keep PostgreSQL backups for persistence. The initial admin is inserted once; changing credentials later requires updating the admin record/password hash in the database.

## Project layout

- `index.html`, `style.css`, `script.js` — participant app and existing dashboard styling.
- `admin.html`, `admin.js` — admin login and management interface.
- `backend/app.py` — Flask API, authentication, quiz endpoints, and admin routes.
- `backend/database.py` — PostgreSQL schema and connection handling.
- `backend/file_processor.py` — CSV/XLSX/JSON validation and PDF/DOCX/TXT extraction.
- `backend/question_generator.py` — configurable AI provider integration and generated-output validation.
- `questions.csv` — one-time starter data for an empty database.
- `uploads/` — server-side staged uploads; files are excluded from Git.
