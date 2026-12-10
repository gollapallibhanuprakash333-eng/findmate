# FindMate AI – Smart Lost & Found Platform

An intelligent, privacy-preserving Lost & Found web application built with React, Vite, Tailwind CSS, Express, SQLite (`node:sqlite`), and the Gemini API (`@google/genai`).

## Core Capabilities

- **AI Vision Recognition (`POST /api/upload`, `POST /api/ai/analyze-image`)**: Extracts item category, dominant colors, and visible characteristics from uploaded photos with an automatic deterministic fallback if the AI service is unavailable.
- **Seven-Signal Smart Matching Engine (`POST /api/matching/analyze`, `GET /api/matching/results`)**: Scores Lost ↔ Found pairs across image similarity, category alignment, NLP text similarity, colors, location zone proximity, timestamp proximity, and private traits.
- **Nine-Stage Agentic Recovery Workflow**: Tracks every case from `Report Submitted` → `AI Analysis` → `Potential Match Found` → `Ownership Verification` → `Awaiting Review` → `Match Confirmed` → `Recovery Arranged` → `Item Returned` → `Case Closed`.
- **Private Ownership Verification**: Confidential identifiers never appear in public browse results. Claimants answer non-leading verification questions privately; an authorized administrator must approve before recovery is arranged.
- **Multilingual & Dual-Theme**: Supports English and Telugu (`తెలుగు`) plus Light and Dark modes.

## Local Development

```bash
npm install
npm run dev
```

The server listens on `http://localhost:3000`.

## Environment Variables

Configure these in `.env` or your hosting provider's Secrets panel (see `.env.example`):

- `GEMINI_API_KEY`: Gemini API key for server-side vision, matching, verification evaluation, and bilingual chat.
- `APP_URL`: Public deployment URL.
- `ADMIN_PASSCODE`: Optional passcode for Administrator Console sign-in. If omitted, the first-run Admin Claim form on `/login` lets you create the initial administrator account.

## Production Build & Start

```bash
npm run build
npm start
```
