# Atlas — AI document assistant

Atlas is a local-first, full-stack Retrieval-Augmented Generation (RAG)
application. Ask questions in a conversational web interface and receive
streamed answers grounded in your documents, with source excerpts alongside
the response.

The application wraps the project's existing LangChain, Sentence Transformers,
FAISS, and Groq implementation. It loads the existing index and metadata under
`backend/faiss_store/` rather than rebuilding them. When you upload a supported
document, Atlas chunks and embeds its contents, then appends the new vectors and
source metadata to that same index. 

## Inspect a search

Open **Search lab** in the top bar. Upload documents or use the existing
index, enter a query and select **Run search**. Switch between BM25, FAISS,
RRF and Final to compare the same candidate pool. The lab runs a standalone
query without generating a chat reply. LangSmith can still trace it if enabled.
**Use in chat** copies the question to the composer. Chat uses five results
and can rewrite follow-ups based on history. Expand a source to inspect its ranks.

![Atlas search lab with five sample documents](docs/search-lab.png)

[Mobile preview](docs/search-lab-mobile.png)

For offline evaluation, add `--report scores.json` to the RAGAS command below.
Choose a new filename for each run. Open **RAGAS evaluation** in Search lab
to inspect the file locally. Cases follow input order. Means exclude missing
values. The report exports scores only.


## What it does

- **Ask questions about your documents.** Relevant passages are retrieved from
  BM25 and FAISS, fused, reranked and supplied to the Groq chat model as context.
- **Stream answers as they are generated.** The chat API sends server-sent
  events, and the web interface renders the response as it arrives.
- **See where answers came from.** Responses include retrieved source names,
  page numbers when available, and expandable text excerpts.
- **Keep conversation history.** Conversations and messages are stored in a
  local SQLite database and can be reopened from the sidebar.
- **Add to your knowledge base.** Upload PDF, TXT, Markdown, or CSV files
  through the interface or by dropping them onto the page. Uploaded files are
  limited to 15 MB each.
- **Read rich answers.** The interface renders Markdown, tables, and
  syntax-highlighted code in a responsive React application.

## Technology

| Layer | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, React Markdown, Highlight.js |
| API | FastAPI, Pydantic, Uvicorn, server-sent events |
| RAG | LangChain, `all-MiniLM-L6-v2` embeddings, FAISS, Groq `openai/gpt-oss-120b` |
| Persistence | Existing FAISS files and a local SQLite conversation database |

## Requirements

- Python 3.14 or newer (the backend selects Python 3.14 in
  `backend/.python-version`)
- Node.js 20 or newer and npm
- [uv](https://docs.astral.sh/uv/) for Python dependency management
- A Groq API key to generate chat responses

The embedding model is loaded from Sentence Transformers. On first startup, the
model may need to be downloaded and cached, so allow network access to the
Hugging Face Hub.

## Setup

### 1. Configure the Groq API key

Create a `.env` file in `backend/`:

```dotenv
groq_api_key=your_groq_api_key
```

Keep this key private. `.env` is ignored by Git. The API, document list, and
conversation endpoints can start without a key, but asking Atlas to generate an
answer requires it. Without a key, the chat endpoint returns HTTP 503.

### 2. Install backend dependencies

From the project root:

```bash
uv sync --project backend
```

### 3. Install frontend dependencies

```bash
cd web
npm ci
```

`npm ci` installs the exact versions recorded in `web/package-lock.json`.

## Run in development

Start the backend from the project root:

```bash
uv run --project backend uvicorn backend.api.main:app --reload
```

In another terminal, start the Vite development server:

```bash
cd web
npm run dev
```

Alternatively, run both development servers from `web/`:

```bash
npm run dev:full
```

Open the URL printed by Vite (by default
<http://localhost:5173>). The Vite development server proxies `/api` requests
to the backend at <http://127.0.0.1:8000>.

- **Application:** <http://localhost:5173>
- **API health:** <http://localhost:8000/api/health>
- **Interactive API documentation:** <http://localhost:8000/docs>
- **Alternative API documentation:** <http://localhost:8000/redoc>

The health endpoint reports whether the FAISS files are available and whether
the Groq key is configured.

## Run with Docker

Docker Compose builds the frontend and API into one container. The application
is available at <http://localhost:8000>; the API documentation is at
<http://localhost:8000/docs>.

Optionally create a `.env` file in the project root to enable AI-generated
answers:

```dotenv
GROQ_API_KEY=your_groq_api_key
```

Build and start the application:

```bash
docker compose up --build -d
```

View its logs or stop it with:

```bash
docker compose logs -f
docker compose down
```

Docker volumes preserve uploaded files, chat history, the FAISS index, and the
downloaded embedding model between container rebuilds. `docker compose down -v`
also deletes those volumes and their data.

## Production build

Build the frontend:

```bash
cd web
npm ci
npm run build
```

Then, from the project root, run the API:

```bash
uv run --project backend uvicorn backend.api.main:app --host 0.0.0.0 --port 8000
```

If `web/dist` exists, FastAPI serves the built frontend and the API from the
same origin. For local use, the API can instead be started without a frontend
build while the Vite development server is running.

To point the frontend at a separately hosted API, set `VITE_API_URL` in the
frontend build environment to the API's base URL (for example,
`https://api.example.com`). Configure the backend's `FRONTEND_ORIGINS`
environment variable with the allowed frontend origin or comma-separated
origins. The default CORS origins are `http://localhost:5173` and
`http://127.0.0.1:5173`.

## How the RAG pipeline works

1. The frontend submits a question to the conversation messages endpoint.
2. The backend embeds the question using the same Sentence Transformers model
   used by the existing vector store.
3. LangGraph plans the search, combines BM25 and FAISS using reciprocal rank fusion and reranks passages with a cross-encoder (five results by default).
4. The backend sends the retrieved context, recent conversation history, and
   question to the configured Groq model.
5. The response is streamed to the browser as text events. Retrieved sources
   are sent separately and displayed with the answer.

The existing vector store is expected at:

```text
backend/faiss_store/
├── faiss.index
└── metadata.pkl
```

Keep these files together and back them up before making manual changes. If
both files exist, the application loads them. If either is missing, the current
RAG initialization path builds a new store from PDF files under `backend/data/`;
that can take time and will write a new index. The current embedding model is
`all-MiniLM-L6-v2`, and the default chunking configuration is 1,000 characters
with 200 characters of overlap. Use the same embedding model when extending an
existing index.

## Uploads and local data

- Uploaded documents are stored under `backend/data/uploads/` using generated
  file names to avoid collisions. Their original names are retained as source
  metadata.
- Uploads are split into chunks and appended to
  `backend/faiss_store/faiss.index` and
  `backend/faiss_store/metadata.pkl`. The API does not rebuild the existing
  index for each upload.
- Chat history is stored in `backend/data/chat_history.sqlite3`.
- The existing files under `backend/data/` remain the project's document corpus.

The upload API accepts `.pdf`, `.txt`, `.md`, and `.csv` files, up to 15 MB
each. These local data files, the SQLite database, and uploads are not
automatically included in backups; back up anything you need to preserve.

## API reference

All routes are prefixed with `/api`.

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/health` | API status, Groq configuration, and FAISS availability |
| `GET` | `/conversations` | List conversations, newest activity first |
| `POST` | `/conversations` | Create a conversation |
| `GET` | `/conversations/{id}/messages` | Read a conversation's messages and sources |
| `DELETE` | `/conversations/{id}` | Delete a conversation and its messages |
| `POST` | `/conversations/{id}/messages` | Save a question and stream an AI answer |
| `GET` | `/documents` | List supported files under `backend/data/` and report indexed chunk count |
| `POST` | `/documents/upload` | Upload, chunk, embed, and append a document |

### Create a conversation

`POST /api/conversations` accepts an optional title:

```json
{ "title": "Project research" }
```

An empty JSON object creates a conversation titled `New chat`.

### Send a question

`POST /api/conversations/{id}/messages` accepts:

```json
{
  "content": "What are the main findings?",
  "top_k": 5
}
```

`content` is required and limited to 20,000 characters. `top_k` is between 1
and 10, and defaults to 5. The response uses `text/event-stream` and emits:

- `sources` — JSON array of source title, page (if available), excerpt, and
  FAISS distance
- `token` — a JSON-encoded text fragment from the model
- `done` — indicates the answer finished and was saved
- `error` — indicates an error occurred while streaming

The question is saved before generation starts. A completed assistant response
and its sources are saved to the same conversation.

### Upload a document

`POST /api/documents/upload` accepts a `multipart/form-data` file field named
`file`. The response includes the original file name, number of chunks added,
and total indexed chunk count.

FastAPI's interactive endpoint descriptions and request schemas are available
at <http://localhost:8000/docs> when the backend is running.

## Project layout

```text
.
├── backend/
│   ├── app.py            # Original RAG example script
│   ├── api/
│   │   ├── database.py   # SQLite conversation and message storage
│   │   └── main.py       # FastAPI routes, streaming, and document uploads
│   ├── data/             # Existing documents and local application data
│   ├── faiss_store/      # Existing FAISS index and metadata
│   ├── notebook/         # Reference notebooks for the original pipeline
│   ├── src/
│   │   ├── data_loader.py # Document loading
│   │   ├── embedding.py   # Chunking and embedding pipeline
│   │   ├── search.py      # RAG retrieval and Groq answer generation
│   │   └── vectorstore.py # FAISS operations
│   ├── .python-version   # Backend Python version
│   ├── .env              # Local Groq key; create this file yourself
│   ├── pyproject.toml    # Backend dependencies and configuration
│   └── uv.lock           # Locked backend dependencies
├── web/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ChatPanel.tsx
│   │   │   ├── Composer.tsx
│   │   │   ├── DocumentsDrawer.tsx
│   │   │   ├── DropOverlay.tsx
│   │   │   ├── MessageList.tsx
│   │   │   ├── Sidebar.tsx
│   │   │   ├── Topbar.tsx
│   │   │   └── WelcomeScreen.tsx
│   │   ├── hooks/
│   │   │   └── useAtlas.ts # Conversation, streaming, and upload state
│   │   ├── lib/           # API client and UI helpers
│   │   ├── App.tsx        # Page composition
│   │   ├── main.tsx       # React application entry point
│   │   ├── styles.css     # Global application styles
│   │   └── types.ts       # Shared frontend data types
│   ├── package.json      # Frontend dependencies and scripts
│   └── vite.config.ts    # Vite configuration and API proxy
└── README.md
```

## Troubleshooting

- **Chat returns “Configure groq_api_key”:** Check that `backend/.env`
  contains `groq_api_key=...`, then restart the API process.
- **The API cannot find the FAISS store:** Check that both `faiss.index` and
  `metadata.pkl` exist in `backend/faiss_store/`. The fallback build reads PDFs
  from `backend/data/`, and rebuilding replaces the index files.
- **The first start is slow or cannot load embeddings:** Sentence Transformers
  may be downloading `all-MiniLM-L6-v2`; check network access and try again.
- **The frontend cannot reach the API:** Start the backend with
  `uv run --project backend uvicorn backend.api.main:app --reload` and keep
  Uvicorn on `127.0.0.1:8000`. For a separate frontend/API deployment, set
  `VITE_API_URL` and allow the frontend origin in `FRONTEND_ORIGINS`.
- **An upload is rejected:** Check that the file is a non-empty PDF, TXT,
  Markdown, or CSV and is no larger than 15 MB.

## Security and deployment note

This project is intended as a local or trusted-network application. The API
does not implement user authentication or authorization, and uploaded files and
chat history are stored locally. Do not expose it directly to the public
internet without adding appropriate authentication, access controls, and
deployment-specific safeguards. Keep `.env` private and do not commit API keys.

## Hybrid retrieval and experiments

Chat and the CLI use the same LangGraph retrieval workflow. On follow-ups,
Groq rewrites the question using up to six prior messages (one additional
model call). The original question still drives the streamed answer.
BM25 indexes the stored text in memory on first search and refreshes after
uploads. FAISS and BM25 each nominate up to max(20, 3 × top_k) chunks.
Each rank contributes 1/(60 + rank) to its chunk. A Sentence Transformers
cross-encoder scores the leading fused candidates, skipping empty or
single-result sets. Source distance remains squared L2, so it can appear
out of order. Existing chunks without page metadata need re-ingestion to
recover page numbers.

The first reranked request downloads cross-encoder/ms-marco-MiniLM-L-6-v2.
Set ATLAS_RERANK=0 in backend/.env to run fusion alone on small hosts.
Restart after changing settings. LangGraph and LangSmith are already in
the backend uv lock through LangChain.

### Verify LangSmith tracing

For local development put the following settings in backend/.env or the
repository .env. Process variables take precedence, then backend/.env.
Keep your existing API key private. Never prefix it with VITE_.

```dotenv
LANGSMITH_TRACING=true
LANGSMITH_PROJECT=atlas
LANGSMITH_API_KEY=replace_with_your_key
```

Restart the API. Compose reads the root .env by default. To use backend/.env
instead, run `docker compose --env-file backend/.env up --build -d` with
GROQ_API_KEY set for chat. Use LANGSMITH_ENDPOINT for a regional endpoint
and LANGSMITH_WORKSPACE_ID when your key needs a workspace.

1. Open **Search lab** and check for **LangSmith configured**. This checks
   local settings only. Search a non-sensitive sample document.
2. Click **Verify trace**. Atlas reads the completed run back from LangSmith.
   If it is pending, wait a few seconds and try again. Check key permissions,
   endpoint, workspace and sampling if it stays pending. Read access is
   required even when uploads work. Use **Open in LangSmith** when available
   or find the displayed run ID in the project.
3. Inspect **Atlas search lab** → **Atlas retrieval**. Compare FAISS, BM25,
   reciprocal rank fusion and optional cross-encoder timings. The first
   search may include model loading.
4. Send a chat message and a follow-up. Verify each live response. Filter
   **Atlas chat** runs by the same thread_id to inspect planning, retrieval
   and streamed Groq generation together. A missing reranking step can
   mean fewer than two candidates or ATLAS_RERANK=0.

Verification is limited to the last 512 IDs in the current API process.
It resets on restart and may miss runs on another worker. Chat links are
session-only. Verification never creates a public share link.

Only enable tracing for data approved for LangSmith. Traces can contain
questions, chat history, document text and answers. Set LANGSMITH_HIDE_INPUTS
and LANGSMITH_HIDE_OUTPUTS to true to hide run payloads. Metadata and errors
may still contain sensitive details. Set LANGSMITH_TRACING=false and restart
to disable tracing.

### Offline tests and model training

Run from the repository root in a separate Python 3.12 environment for
the experiment dependencies. The web server keeps its Python 3.14 lock.

```bash
uv venv --python 3.12 .venv
source .venv/bin/activate
uv pip install pytest -r experiments/requirements.txt
HF_HUB_OFFLINE=1 python -m pytest -q
python -m experiments.train experiments/train.jsonl artifacts/run1 --epochs 1
```

The four synthetic pairs exercise training only. Replace them with reviewed
query/passage pairs, including difficult negatives. Keep evaluation questions
separate. LoRA tunes attention query/value projections and trains the
classification head. The output contains adapter/ and merged/. Set
ATLAS_RERANK_MODEL to the absolute path of merged/ and restart to use it.
Mount that directory in the container if using Docker. Remove the variable
to revert. No FAISS rebuild is needed.

### RAGAS evaluation

Upload a test document, then create experiments/private/cases.jsonl with
one JSON object per line. For example, for a document stating that returns
are accepted within 30 days, use the following row.

```json
{"question":"How long is the return window?","reference":"30 days."}
```

Run `python -m experiments.evaluate experiments/private/cases.jsonl` with
groq_api_key configured. This sends answers, references and passages to
Groq for judging and consumes API quota. Compare per-question faithfulness,
context precision and context recall on the same index and questions with
reranking off, default and tuned. Review disagreements manually since the
generator and judge use the same model.

### Delivery

GitHub Actions runs pytest and builds and import-checks the Docker image.
For deployment, configure the production environment secret ATLAS_DEPLOY_HOOK
with an HTTPS POST hook for a host tracking main. Manually run Atlas on main
after merge to trigger it. Check rollout status on the host. A successful
hook only confirms the request was accepted.
