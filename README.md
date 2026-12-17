# Atlas · AI Document Assistant

**Ask questions about your documents and see which passages shaped the answer.**

Atlas is a retrieval-augmented generation (RAG) app with a streaming chat interface and a **Search Lab** that shows how keyword search, semantic search, fusion, and reranking order the same passages.

[Quick start](#quick-start) · [Architecture](#architecture) · [Developer guide](docs/developer-guide.md)
<img width="1600" height="966" alt="image" src="https://github.com/user-attachments/assets/c1b5c799-e043-44ec-a0fd-32993a904940" />

![Atlas Search Lab showing ranked passages and their scores](docs/search-lab.png)

[Mobile preview](docs/search-lab-mobile.png)

## Try it in two minutes

1. Upload a text file containing **“Atlas support tickets use the prefix ATLAS-104.”**
2. Open **Search Lab**, search for `ATLAS-104`, and switch between **BM25**, **FAISS**, **RRF**, and **Final**. Each result shows the passage, its ranks, and available scores.
3. With Groq configured, select **Use in chat** and send the question. Expand a source under the streamed answer to inspect its excerpt and ranking details.

Search Lab works without a Groq key. The first search may take longer while the models download.

## Quick start

Install Python 3.14, [uv](https://docs.astral.sh/uv/), and Node.js 20 or newer with npm. Run these commands from the cloned repository.

```bash
uv sync --project backend
cd web
npm ci
npm run dev:full
```

Open [Atlas](http://localhost:5173). The FastAPI [interactive API docs](http://localhost:8000/docs) run on port 8000.

To enable chat, add `groq_api_key=your_key` to `backend/.env` and restart. See the [developer guide](docs/developer-guide.md#run-with-docker) for Docker and production setup. The API is intended for local or trusted-network use and currently has no user authentication.

## Architecture

```mermaid
flowchart TD
    Upload["Upload documents"] --> Chunks["Extract and chunk text"]
    Chunks --> Index["FAISS index and chunk metadata"]
    UI["React chat or Search Lab"] --> API["FastAPI"]
    API --> Plan["LangGraph query planning"]
    Plan --> BM["BM25 keyword search"]
    Plan --> FAISS["FAISS semantic search"]
    Index --> BM
    Index --> FAISS
    BM --> RRF["Reciprocal rank fusion"]
    FAISS --> RRF
    RRF --> Rank["Optional cross-encoder reranking"]
    LoRA["Optional LoRA-trained reranker"] -.-> Rank
    Rank --> Passages["Ranked passages"]
    Passages --> Lab["Search Lab results"]
    Passages --> Groq["Groq generation"]
    Groq --> Chat["Streamed answer and sources"]
```

- **Ingestion** splits uploaded PDF, TXT, Markdown, and CSV content into passages. Atlas stores embeddings in FAISS alongside chunk metadata and keeps chat history in SQLite.
- **Retrieval** combines exact terms from BM25 with semantic matches from FAISS. Reciprocal rank fusion adds `1 / (60 + rank)` for each list in which a passage appears. The optional cross-encoder then scores the query and candidate passage together.
- **Generation** uses the selected passages as context. LangGraph can rewrite a follow-up with recent chat history, while Groq streams the answer and Atlas returns the source excerpts alongside it.

## Evaluate and inspect

| Tool | What to look for |
| --- | --- |
| [LangSmith](docs/developer-guide.md#verify-langsmith-tracing) | Inspect search and chat runs, including individual retrieval stages. Use **Verify trace** in Atlas to confirm a run arrived. |
| [RAGAS](docs/developer-guide.md#ragas-evaluation) | Run evaluation separately against reference answers and open the exported score report in Search Lab. |
| [Hugging Face and LoRA](docs/developer-guide.md#offline-tests-and-model-training) | Train and load a custom reranker. The sample training data exercises the workflow. Use held-out questions to measure quality. |
| [GitHub Actions](.github/workflows/atlas.yml) | Run Pytest and build and import-check the Docker image. |

The React and TypeScript interface lives in [`web/`](web/), the FastAPI and retrieval code in [`backend/`](backend/), and the training and evaluation scripts in [`experiments/`](experiments/).
