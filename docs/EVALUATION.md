# Evaluation method

The Evaluation Lab executes four hand-authored intent examples against the active pack and one domain-rule check. It reports the observed pass rate, median, and p95 latency for the cases completed in that run. First-use model download and initialization time are included in the first intent case. These five cases are a smoke check, not representative field accuracy.

There is no bundled labeled audio set, so word error rate (WER) is intentionally not reported. Manual retrieval quality is not described as an accuracy figure; it can be inspected from the quoted source passages and local trace timing.

Unit tests cover deterministic extraction, pack validation, chunking, ranking, and cosine similarity. Browser microphone behavior, large model downloads, GPU execution, offline cache retention, and speech playback still need device-level checks on supported browsers.
