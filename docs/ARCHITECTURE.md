# Architecture and privacy boundaries

```mermaid
flowchart LR
  UI[React feature screens] --> Domain[Zod schemas and domain rules]
  UI --> Data[Dexie IndexedDB]
  UI --> Client[Typed model worker client]
  Client --> Worker[Inference Web Worker]
  Worker --> Models[Transformers.js / ONNX / Kokoro]
  Models --> Cache[Browser model cache]
  UI --> SW[PWA service worker]
  SW --> Static[GitHub Pages static assets]
```

The Pages host serves only static application files. Work-order content, imported manuals, vectors, packs, and traces are written to the browser's IndexedDB. Audio is processed in a worker and is not uploaded. Remote requests are limited to lazy model downloads. The application does not require cross-origin isolation; WASM is configured for one thread, while WebGPU is attempted when available and model-compatible.

## Data flow

1. User input is parsed with domain-specific rules and/or a local model.
2. The suggested fields remain editable. The work order is stored only after the user confirms it.
3. Manual search returns quoted passages from locally imported files. It does not synthesize instructions.
4. Trace entries record local action names, duration, and result summaries. They are stored locally and can be exported or deleted.

## Failure handling

Text entry is the fallback for microphone use. WASM is the model fallback for WebGPU. Keyword retrieval remains available when embeddings fail. Browser speech synthesis is the fallback for the optional Kokoro readback. Scanned PDFs are reported as unsupported because there is no OCR pipeline.

## Deployment

GitHub Actions runs lint, type checking, unit tests, and the production build before uploading the static artifact to GitHub Pages. The Vite base and PWA scope are `/fieldvoice/`. No model weights are part of the site artifact.
