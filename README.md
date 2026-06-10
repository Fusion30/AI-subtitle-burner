# Project Structure

This codebase is organized around a small Express app with thin routes/controllers and most workflow logic living in services.

## Top-Level Folders

```text
.
+-- Assets/                  Static source assets used during video rendering
+-- config/                  App configuration and external client setup
+-- controllers/             Express request handlers
+-- outputs/                 Generated transcription, subtitle, and video files
+-- routes/                  Express route definitions
+-- services/                Main application workflow and business logic
+-- uploads/                 Temporary uploaded or recorded audio files
+-- utils/                   Small reusable formatting helpers
+-- views/                   EJS pages
+-- server.js                Express app bootstrap
+-- package.json             Dependencies and npm scripts
```

## Services

The service layer is the main part of the app. Controllers call services, and services do the actual work.

### `services/transcriptionService.js`

Handles the OpenAI transcription request.

Responsibilities:

- Checks whether the OpenAI API key is configured.
- Builds the request object for the audio transcription API.
- Adds timestamp options when the selected model/format supports them.
- Sends the uploaded audio file stream to OpenAI.
- Returns the raw transcription response.

It does not parse the response, create subtitles, or render video.

### `services/transcriptionCacheService.js`

Stores and reuses raw transcription responses.

Responsibilities:

- Reads the uploaded audio file.
- Creates a SHA-256 hash from the audio contents.
- Uses that hash as the filename for the cached transcription JSON.
- Reads from `outputs/transcriptions/` when the same audio was already processed.
- Writes a new transcription JSON when OpenAI is called for the first time.

This keeps development cheaper because the same audio does not need to hit OpenAI repeatedly.

### `services/transcriptionParserService.js`

Converts the raw transcription response into cleaner subtitle cues.

Output shape:

```js
[
  {
    start: 0,
    end: 3.2,
    text: 'Example sentence',
    words: [
      { start: 0, end: 0.5, text: 'Example' },
    ],
  },
]
```

Responsibilities:

- Reads `segments` from the transcription response.
- Attaches matching word-level timestamps to each segment when available.
- Trims text.
- Produces a stable cue format for subtitle generation.

### `services/subtitleService.js`

Turns parsed cues into subtitle files.

Responsibilities:

- Generates SRT text through `generateSrt()`.
- Generates ASS subtitle text through `generateAss()`.
- Builds karaoke-style word reveal events from segment text and word timings.
- Escapes subtitle text so it is safe for ASS formatting.
- Saves subtitle files to `outputs/subtitles/`.

Current video rendering mainly uses `.ass` because ASS gives more styling control than SRT.

### `services/videoService.js`

Renders the final MP4 using FFmpeg through `fluent-ffmpeg`.

Responsibilities:

- Uses the static background image from `Assets/`.
- Loops the background image for the duration of the audio.
- Scales and pads the frame to vertical reel size.
- Burns the generated subtitle file into the video.
- Combines video and audio into an MP4.
- Saves rendered videos to `outputs/videos/`.

### `services/reelLibraryService.js`

Reads and manages the local "Your Reels" library.

Responsibilities:

- Scans `outputs/videos/` for generated `.mp4` files.
- Converts local video paths into browser-safe `/outputs/...` URLs.
- Returns video metadata such as filename, created time, and file size.
- Deletes a selected reel and safely matched related files.

### `services/indexViewService.js`

Central helper for rendering the main EJS page.

Responsibilities:

- Renders `views/index.ejs`.
- Loads local reels from `reelLibraryService`.
- Passes consistent `result` and `error` values.
- Lets controllers avoid repeating the same render object.

## Config Files

### `config/multerConfig.js`

Configures file upload handling.

- Saves incoming audio files into `uploads/`.
- Keeps the original extension.
- Sanitizes the base filename.
- Adds a unique suffix to avoid filename collisions.

### `config/openaiConfig.js`

Configures the OpenAI client and audio model settings.

- Loads environment variables.
- Exports the OpenAI client.
- Exports the configured audio model and response format.

## Controllers And Routes

### `routes/indexRouter.js`

Defines the app routes:

```text
GET  /                              Render creator page and Your Reels
POST /upload-audio                  Receive audio and start video generation
POST /your-reels/:fileName/delete   Delete one generated reel and matched files
```

### `controllers/audioController.js`

Coordinates the audio-to-video workflow.

It receives the uploaded file from Multer, then calls the service layer in order.

### `controllers/indexController.js`

Renders the creator page through `indexViewService`.

### `controllers/reelLibraryController.js`

Coordinates local reel deletion.

It receives the selected MP4 filename from the route and asks `reelLibraryService` to delete the reel files.

## Data Flow

```text
Browser recording/upload
  |
POST /upload-audio
  |
multerConfig saves audio into uploads/
  |
audioController receives req.file
  |
transcriptionCacheService checks outputs/transcriptions/
  |
If cache exists:
  reuse cached transcription JSON
If cache does not exist:
  transcriptionService sends audio stream to OpenAI
  transcriptionCacheService saves raw JSON response
  |
transcriptionParserService parses raw response into cues
  |
subtitleService converts cues into ASS subtitle text
  |
subtitleService saves .ass file into outputs/subtitles/
  |
videoService renders MP4 using:
  - static image from Assets/
  - uploaded audio from uploads/
  - subtitles from outputs/subtitles/
  |
videoService saves MP4 into outputs/videos/
  |
audioController converts the local video path into /outputs/... URL
  |
indexViewService scans outputs/videos/ for Your Reels
  |
index.ejs shows:
  - latest video preview and export actions
  - Your Reels gallery
```

### Delete Flow

```text
User clicks Delete on a reel
  |
POST /your-reels/:fileName/delete
  |
reelLibraryController calls reelLibraryService.deleteReel()
  |
reelLibraryService validates the MP4 filename
  |
reelLibraryService deletes safely matched files:
  - outputs/videos/<baseName>.mp4
  - outputs/subtitles/<baseName>.ass
  - outputs/subtitles/<baseName>.srt
  - uploads/<baseName>.*
  - outputs/transcriptions/<audioHash>.json when matched audio is found
  |
Browser redirects back to /
```

## Generated Runtime Data

```text
uploads/                 Uploaded or recorded source audio
outputs/transcriptions/  Cached raw OpenAI transcription JSON
outputs/subtitles/       Generated .srt or .ass subtitle files
outputs/videos/          Rendered .mp4 files
```

These folders are runtime data. They are written by the app while processing user actions.
