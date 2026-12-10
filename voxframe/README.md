# VoxFrame Studio

Original local-first movie translation prototype. Three independent browser workers, timed captions, SRT export, and device text-to-speech. No media uploaded to our server. Model weights are downloaded from Hugging Face via Transformers.js.

## Run
`python -m http.server 8000 --directory voxframe` from repository root. Open http://localhost:8000. Use authorized files or HTTPS direct media links with CORS. Select the actual source language. Browser audio decoding depends on codecs; browser limit 250 MB per file. Three jobs may exceed available RAM. Playback captions arrive incrementally after decoding, not guaranteed real time. Device speech is shared across all players, and does not preserve actor voices or mix background sound. Not all listed languages are supported by every model or voice.

## Desktop path
For large movies, use the included Python CLI with FFmpeg and faster-whisper. This exports translated SRT using M2M100. No DRM bypass, no subscription bypass, no extraction from protected streaming platforms. Netflix, Prime Video, Sun NXT and ZEE5 are outbound shortcuts only.

Install FFmpeg and Python 3.11; `pip install -r voxframe/requirements.txt`; `python voxframe/translate.py input.mp4 --source te --target en --output translated.srt`. Model downloads require internet initially. CPU inference may take longer than the movie.

## Status
Experimental MVP, not production validated. Browser and model integration require end-to-end testing. Original app source is offered under MIT; third-party model and dependency licenses apply separately.