# Venue Dialer CRM Agent

An automated outbound call system for event venue booking. Click a venue in the web dashboard → Twilio calls your cell → you talk to the venue → call is recorded, transcribed, and key data is extracted to Google Sheets.

## Architecture

```
┌─────────────┐     ┌──────────────┐     ┌──────────────────┐     ┌────────────────────┐     ┌──────────────┐
│  Web UI     │────▶│  Twilio      │────▶│  Transcription   │────▶│  LLM Extraction    │────▶│  Google      │
│  (Dashboard)│     │  (Voice)     │     │  (Any Provider)  │     │  (Any LLM)         │     │  Sheets      │
└─────────────┘     └──────────────┘     └──────────────────┘     └────────────────────┘     └──────────────┘
```

**Model-agnostic design:** Swap transcription (Deepgram, AssemblyAI, Whisper, etc.) or LLM (Claude, GPT-4o, Llama, etc.) by changing the service implementation — the rest of the pipeline stays the same.

## Features

- **One-click dialing** from Follow-ups table in Google Sheets
- **Auto-enrichment** — venue name, city, state, client pulled from Follow-ups tab by phone number
- **Transcription** — works with any provider (OpenAI Whisper, Deepgram, AssemblyAI, Google Speech, etc.)
- **Structured extraction** — works with any LLM (OpenAI GPT-4o, Anthropic Claude, Llama, etc.)
- **Google Sheets CRM** — Tracker tab for call logs, Follow-ups tab for venue pipeline
- **Responsive dashboard** — works on desktop and mobile

## Prerequisites

| Service | Purpose | Setup |
|---------|---------|-------|
| **Twilio** | Voice calls, recording | Account SID, Auth Token, Voice-capable phone number (~$1/mo) |
| **Transcription API** | Speech-to-text | Any provider: OpenAI Whisper, Deepgram, AssemblyAI, Google Speech, Azure Speech, etc. |
| **LLM API** | Structured extraction | Any provider: OpenAI GPT-4o, Anthropic Claude, Google Gemini, Llama, etc. |
| **Google Cloud** | Sheets API | Service account with Sheets API enabled, credentials.json |
| **ngrok** | Local tunneling | Free account for HTTPS webhook URL during dev |

## Quick Start

### 1. Clone & Install
```bash
git clone https://github.com/maillarduck/venue-dialer-crm-agent.git
cd venue-dialer-crm-agent
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env
# Edit .env with your credentials:
# DASHBOARD_USERNAME, DASHBOARD_PASSWORD (required - protects the dashboard & API)
# TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER
# TRANSCRIPTION_API_KEY (e.g., OpenAI, Deepgram, AssemblyAI)
# LLM_API_KEY (e.g., OpenAI, Anthropic, Google)
# GOOGLE_CREDENTIALS_PATH=./credentials.json
# GOOGLE_SPREADSHEET_ID=your_sheet_id
# GOOGLE_SHEET_NAME=Tracker
# MY_CELL_NUMBER=+1XXXXXXXXXX
```

**Security notes:**
- The dashboard and `/dial`/`/api/followups` routes require HTTP Basic Auth (`DASHBOARD_USERNAME`/`DASHBOARD_PASSWORD`) since this app is designed for a single user. The server refuses to start serving those routes if either is unset.
- `/webhook/voice` and `/webhook/recording` are verified against Twilio's `X-Twilio-Signature` header instead, since Twilio's servers call them directly (no browser session). This means **`BASE_URL` must exactly match the public URL Twilio is configured to call** (protocol, host, and path) — a free ngrok tunnel changes on every restart, so update `BASE_URL` and the Twilio webhook config together each time.

### 3. Google Sheets Setup
1. Create a Google Sheet with two tabs:
   - **Tracker** — will be auto-populated with call logs
   - **Follow-ups** — your venue pipeline with columns: `Venue`, `City / State`, `Phone Number`, `Client`, `Notes`
2. Enable Google Sheets API in Google Cloud Console
3. Create Service Account → Download `credentials.json` → place in project root
4. Share the Sheet with the service account email (Editor access)

### 4. Twilio Setup
1. Buy a Voice-capable phone number
2. Configure webhook: `https://YOUR_NGROK_URL.ngrok-free.app/webhook/voice` (POST)

### 5. Run Locally
```bash
# Terminal 1: Start server
npm run dev

# Terminal 2: Start ngrok tunnel
ngrok http 3000
# Copy the HTTPS URL → update BASE_URL in .env → update Twilio webhook

# Open dashboard
open http://localhost:3000/dialer.html
```

### 6. Test
1. Click **Follow-ups** tab → click **Call** on any venue
2. Twilio calls your cell (from `.env` MY_CELL_NUMBER)
3. Answer → talk to venue → hang up
3. Check **Tracker** tab in Google Sheets for extracted data

## Project Structure

```
src/
├── index.js                 # Express server, Twilio webhooks, API routes
├── config.js                # Environment configuration
└── services/
    ├── transcription.js     # Transcription service (swap for any provider)
    ├── extraction.js        # LLM extraction service (swap for any LLM)
    └── sheets.js            # Google Sheets read/write + Follow-ups lookup

public/
└── dialer.html              # Responsive dashboard UI
```

### Swapping Providers

**Transcription** — Edit `src/services/transcription.js`:
- OpenAI Whisper (current): uses `gpt-4o-mini-transcribe`
- Deepgram: use `@deepgram/sdk` with Nova-2
- AssemblyAI: use their REST API
- Google Speech: use `@google-cloud/speech`
- Local Whisper: use `whisper.cpp` or `faster-whisper`

**LLM Extraction** — Edit `src/services/extraction.js`:
- OpenAI GPT-4o (current): uses `gpt-4o`
- Anthropic Claude: use `@anthropic-ai/sdk`
- Google Gemini: use `@google/generative-ai`
- Local Llama: use Ollama, llama.cpp, or vLLM

## Google Sheets Schema

### Tracker Tab (auto-generated)
| Column | Description |
|--------|-------------|
| created_at | ISO timestamp |
| call_sid | Twilio Call SID |
| call_duration_seconds | Recording length |
| call_recording_url | Twilio recording URL |
| client_name | From Follow-ups |
| venue_name | From Follow-ups |
| venue_phone | Dialed number |
| event_date | Extracted (YYYY-MM-DD) |
| event_time | Extracted (e.g., "6:00 PM") |
| venue_city | From Follow-ups |
| venue_state | From Follow-ups |
| venue_country | Extracted |
| quoted_price | Extracted (USD) |
| max_attendees | Extracted |
| deposit_required | Extracted |
| special_requirements | Extracted |
| follow_up_date | Extracted (YYYY-MM-DD) |
| blockers | Action items from call |
| notes | Free text from call |

### Follow-ups Tab (your pipeline)
| Column | Description |
|--------|-------------|
| Venue | Venue name |
| City / State | "New Orleans, LA" |
| Phone Number | "+1 (555) 123-4567" |
| Client | Client organization |
| Notes | Internal notes |

## Cost Estimate (per call)

Costs vary by provider. Example with OpenAI:

| Service | Cost |
|---------|------|
| Twilio Voice (US) | ~$0.013/min |
| Twilio Recording | $0.0025/min |
| OpenAI Transcription (gpt-4o-mini-transcribe) | ~$0.003/min |
| OpenAI Extraction (GPT-4o) | ~$0.01-0.03/call |
| **Total (OpenAI example)** | **~$0.03-0.05/min** |

**Other provider examples:**
- Deepgram Nova-2: ~$0.0043/min
- AssemblyAI: ~$0.0065/min
- Anthropic Claude 3.5 Sonnet: ~$0.015/call
- Local models (Whisper.cpp, Ollama): $0 marginal cost (hardware only)

## Deployment

Deploy to Fly.io, Railway, Render, or any Node.js host. Set all `.env` variables as secrets. Update Twilio webhook to production URL.

## License

MIT License — see [LICENSE](LICENSE) for details.