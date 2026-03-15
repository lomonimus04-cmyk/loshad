Local UI for the official Kling API.

## What It Does

- Uses the official Kling JWT flow with `KLING_ACCESS_KEY` and `KLING_SECRET_KEY`
- Supports text-to-video and image-to-video
- Supports starting frame and ending frame
- Supports Kling model picker, duration, `std` / `pro`, native audio toggle, multi-shot and local batch fan-out
- Polls task status and renders returned videos directly in the UI

## Setup

1. Create `.env.local` from `.env.example`.
2. Fill in:

```env
KLING_ACCESS_KEY=your_access_key
KLING_SECRET_KEY=your_secret_key
KLING_API_BASE_URL=https://api-singapore.klingai.com
```

3. Install dependencies if needed:

```bash
npm install
```

4. Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Notes

- The app keeps your `Secret Key` on the server side through Next API routes.
- Local batch is implemented by creating multiple official Kling tasks, because the official API does not expose a single `batch_size` parameter.
- Public V3 pricing is surfaced in the UI where Kling publishes it clearly. Image-to-video with audio is not estimated because the public pricing matrix does not list it separately.

## Build

```bash
npm run build
```
