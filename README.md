# ConferencePilot AI

**Corporate Event Intelligence & Autonomous Conference Planner**

ConferencePilot AI is a full-stack multi-agent conference planning and conflict-resolution platform powered by three collaborating AI agents (**Mastermind**, **Workhorse**, and **Devil's Advocate**), deterministic backend scheduling/budget validators, and SQLite persistence.

## Features

- **Three-Agent Orchestration Engine**:
  - **Mastermind**: Breaks event goals into tracks, 15-department tasks, and execution directives.
  - **Workhorse**: Schedules multi-track sessions, assigns speakers/rooms, plans workshops, and builds budgets.
  - **Devil's Advocate**: Independently audits speaker overlaps, room double-bookings, venue capacities, and budget totals, rejecting conflicts back to Workhorse in a bounded 3-cycle loop.
- **Conference Conflict Simulator & Dynamic Replanning**: Inject disruptions (keynote unavailable, room capacity drop, attendee surge, budget cut) and inspect Before/After revision diffs.
- **14 Enterprise Modules**: Overview, 9-step Create Conference Wizard, AI Agent Workspace (live SSE), Conference Schedule (Day/Week/Track/Room/Timeline views), Session Tracks, Speaker Management (CSV import/export), Room & Venue Management, Registration & Attendees (with Public Form preview), Workshop Management, Budget Planner, Task Manager, Risk & Validation Center, Reports & Exports (10 branded PDF reports + 5 CSV exports), and Settings.
- **Zero-Key Demo Mode**: Ships preloaded with **Global Technology & AI Summit 2027** (2 days, 1,000 attendees, 30 speakers, 4 tracks, 8 rooms, 6 workshops, 40 sessions, ₹15,00,000 budget).

## AI Provider Configuration

ConferencePilot AI executes all AI calls strictly on the backend:

1. **xAI Grok API (Primary)**: Set `GROK_API_KEY`, `GROK_BASE_URL=https://api.x.ai/v1`, and `GROK_MODEL=grok-3` in environment variables.
2. **Gemini API Fallback**: If `GROK_API_KEY` is not set, automatically uses `GEMINI_API_KEY` via `@google/genai`.
3. **Demo Mode**: Works immediately with zero API keys configured.

## Development & Testing

```bash
npm install
npm run dev      # Starts Express + Vite on port 3000
npm test         # Runs Vitest + Supertest automated suite
npm run build    # Builds production frontend bundle
npm run lint     # Runs TypeScript typechecking
```
