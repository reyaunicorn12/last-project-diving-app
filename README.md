# 🏊 Splash Squad: The Diving Coach AI Team

A static, front-end-only web app where a springboard diving coaching crew of AI
agents helps you analyze a dive, plan practice, understand scoring, and stay
safe. No backend server, no database, no build step — just HTML, CSS, and
vanilla JavaScript, running entirely in your browser.

![screenshot placeholder](docs/screenshot.png)

## How to run locally

No install needed. Just open [index.html](index.html) directly in your browser,
or serve the folder with any static file server, e.g.:

```bash
python3 -m http.server 8080
```

then visit `http://localhost:8080`.

## API access

The app calls a shared class chat-completions proxy directly from the
browser. The endpoint and key are the same for every visitor and are baked
into [script.js](script.js) — there's no API key field in the UI, so there's
nothing for you to configure or paste in.

## Deploying to GitHub Pages

This repo is deployed straight from the `main` branch root:

1. Push your changes to `main` on GitHub.
2. In the repository, go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Under **Branch**, select `main` and folder `/ (root)`, then **Save**.
5. Wait a minute for the Pages build to finish; GitHub shows the live URL
   (typically `https://<username>.github.io/<repo>/`) at the top of the Pages
   settings page once it's ready.

No further configuration is required since the app has no build step.

## Agent architecture

- **🧑‍✈️ Head Coach (orchestrator)** — Given the diver's request, runs the
  enabled worker agents in a fixed pipeline order (skipping any the user
  toggled off), then makes a final LLM call that combines all worker outputs
  into one synthesized coaching report.
- **🤸 Technique Analyst (worker)** — Analyzes dive mechanics and suggests
  concrete technique improvements.
- **🏅 Scoring Judge (worker)** — Explains DD, execution scoring, and typical
  deductions, with a sample score breakdown.
- **📋 Training Planner (worker)** — Builds a practice plan. Its prompt
  explicitly includes the Technique Analyst's actual output text, so it plans
  drills that target the specific issues raised — this chaining is visible in
  the Live Agent Trace panel.
- **🛟 Safety & Rules Advisor (worker, bonus)** — Notes safety cues and
  FINA/USA Diving rule considerations for the discussed dive.

Each agent call, its exact prompt, and its exact response are logged in
real time in the right-hand **Live Agent Trace** panel (queued → running →
done/error), numbered in execution order, so the full chain of reasoning is
visible for grading.

