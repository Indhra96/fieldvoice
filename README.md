# FieldVoice

FieldVoice is a static, browser-only service copilot for field technicians. Work orders, imported manuals, configuration packs, and traces are stored in IndexedDB on the current device. The app has no sign-in, server, API key, or analytics.

## Run locally

- Node.js 22 or newer
- `npm install`
- `npm run dev`

Use HTTPS (or localhost) to access the microphone. Text entry and manual search also work without microphone access.

## Main workflows

- **Work orders:** dictate or type a finding, review rule-extracted fields and exact source spans, edit the draft, then explicitly save. Update status and correction counts. Export JSON, CSV, or print to PDF.
- **Local copilot:** route a request with MiniLM embeddings against examples in the active configuration pack. The user confirms the suggested route; low similarity asks for clarification. It does not generate free-form answers.
- **Manual library:** import text, Markdown, or text-based PDFs. Search uses local BM25 and MiniLM passage embeddings where the model is available. Results are quoted passages from the imported source. Scanned PDFs need OCR and are not searchable.
- **Voice:** record using push-to-talk or hands-free silence stop. Silero VAD and Whisper run in a worker; a text field remains available if microphone or model access fails. Whisper downloads on first use and can be very large.
- **Speech output:** try the local Kokoro model first, with browser speech synthesis as fallback.
- **Settings:** switch among HVAC, manufacturing, and data center packs; edit, import, and export validated JSON; export local data or delete it after confirmation.
- **Evaluation:** run the bundled intent and domain-rule cases. Latency and pass rate are computed from the current run. This small hand-authored set is not a general accuracy claim; speech WER is not measured without a labeled audio set.

## Models and offline behavior

Model weights are not stored in this repository. Transformers.js uses WebGPU when the model and device support it and falls back to single-thread WASM. Model files are lazy-loaded and cached by the browser. The application shell is installable and cached by the service worker. First use of a model requires a connection; the browser may evict model cache data, so offline model availability depends on storage retention. The current implementation reports download events during voice capture and does not promise model cache persistence across browser eviction.

Models include Whisper base/tiny, Silero VAD, MiniLM L6 v2, BERT NER, and Kokoro 82M. Model licenses and source repositories should be reviewed before commercial redistribution. No model weights are committed here.

## Development checks

- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`

GitHub Actions runs these checks and deploys the Vite output to GitHub Pages when `main` changes. The app is built with the `/fieldvoice/` base path.

## Current implementation limits

- NER is available in the inference worker but is not yet used to populate work-order fields; work-order extraction uses explicit domain rules and keeps every extracted field editable.
- Intent evaluation is a small fixed set and the confidence display is a cosine similarity, not a probability.
- VAD identifies speech presence; Whisper currently transcribes the full recording rather than cutting it into VAD-only regions.
- There is no OCR for scanned PDFs, cloud sync, team sharing, or remote AI service.
