# PromptCircuit

**Visual AI-coding tutor powered by the Gemini API** — built for the *Build the Future with the Gemini API: New Year Virtual Hackathon*.

Instead of hiding AI reasoning behind a `"Thinking..."` box, PromptCircuit illuminates every coding prompt as a live, interactive vertical circuit:

`Intent -> Context -> Constraints -> Tool / File Calls -> Code Diff`

Click or disconnect any block (such as removing a guardrail or attaching a missing file snippet) to immediately see the code diff shift and real token impact — helping visual thinkers steer prompts accurately and cut wasted global tokens from blind trial-and-error loops.

## Features (Phase 1 MVP)
- **Open Prompt Sandbox + Optional File Snippets**: Write any coding prompt, attach code snippets, or test 1-click starter presets tuned for **Gemini**, **Google Stitch**, and **Google Flow**.
- **Interactive Vertical Circuit**: Animated signal traces, health indicators (`strong` / `weak` / `missing`), inline node detail editing, 1-tap suggestion fixes, and live power/disconnect switches.
- **Live Diff & Token Telemetry**: Real-time line-level code diff comparing baseline vs. modified circuits, token count accounting, and estimated blind-retry savings.
- **Mobile-First & Desktop Responsive**: Ergonomic on `390×844` portrait/landscape phones and desktop displays.

## Local Development
Requires Node.js 22+ (zero external runtime dependencies):
```bash
GEMINI_API_KEY=your_key npm start
```
Open `http://localhost:8080`. Run tests with `npm test`.
