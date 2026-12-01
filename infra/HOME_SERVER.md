# Running the agent on the home server

A test deployment: the agent plus the sample field-service database from [`testdb/`](../testdb/README.md). It is built and run by Portainer from this repository and served at `https://business-qa.tuckerjohnson.me` through the existing Cloudflare tunnel and Traefik.

```text
browser ──► Cloudflare (Access) ──► tunnel ──► Traefik (proxy-net) ──► app :8787 ──► testdb :5432
                                                                         │          (internal network only)
                                                                         └──► OpenAI / Anthropic APIs
```

- **App:** [`Dockerfile`](../Dockerfile). Node 22 runs the TypeScript directly, with `TOOLS_PATH=testdb/tools.json`.
- **Database:** [`testdb/Dockerfile`](../testdb/Dockerfile). Postgres 17, seeded on first start.
  - The app logs in as the read-only `qa_reader`, which can see only the `reporting` views.
  - It isn't on `proxy-net` and publishes no port.
- **Stack:** [`portainer-stack.yml`](portainer-stack.yml). Traefik labels on the `web` entrypoint, like the other home-server apps.

## 1. Choose the secrets

| Variable | What it is |
|---|---|
| `API_TOKEN` | Bearer token for `/ask`, `/ask/stream` and `/ws`. The web UI asks for it in Settings (the gear icon). `openssl rand -hex 32` |
| `TESTDB_ADMIN_PASSWORD` | Postgres superuser password (only used inside the stack) |
| `QA_READER_PASSWORD` | Password of the read-only login the agent uses. **Letters and digits only**, since it goes into a connection URL. `openssl rand -hex 24` |
| `OPENAI_API_KEY` | Always required: routing and tool selection use the Decisions API |
| `ANTHROPIC_API_KEY` | Only when `PLANNER_PROVIDER` or `ANSWER_PROVIDER` is `anthropic` |

Optional:

- `PLANNER_PROVIDER`, `PLANNER_MODEL`, `PLANNER_EFFORT`
- `ANSWER_PROVIDER`, `ANSWER_MODEL`, `ANSWER_EFFORT`
- `OPENAI_MODEL`, `OPENAI_DECISION_MODEL`
- `ANTHROPIC_FALLBACKS`
- `TIMEZONE`, `SHOW_SQL`
- `APP_HOST` (default `business-qa.tuckerjohnson.me`)

These are explained in the main [README](../README.md#configuration).

Keep the values in a password manager or a gitignored `.env`; they only ever go into Portainer.

## 2. Create the stack in Portainer

1. **Stacks → Add stack → Repository.**
2. Repository URL: `https://github.com/tl-innovations/business-qa-agent`. Reference: `refs/heads/main`.
3. Turn on **Authentication** and use a GitHub fine-grained token with read-only **Contents** access to this repository. The repo is private to the `tl-innovations` org.
4. Compose path: `infra/portainer-stack.yml`.
5. Add the variables from step 1 under **Environment variables**.
6. **Deploy the stack.** Portainer clones the repo and builds both images on the server. The first start seeds the database, which takes a few seconds.

To ship a change, push to `main`, then open the stack and choose **Pull and redeploy**. Re-pull and rebuild if Portainer asks.

## 3. Put it behind Cloudflare Access

The wildcard DNS record and the tunnel already route any `*.tuckerjohnson.me` name to Traefik, so the hostname needs no DNS or tunnel change.

What it does need is **Cloudflare Access**, because Access is set up per hostname:

1. Zero Trust → Access → Applications → **Add an application** → Self-hosted.
2. Domain: `business-qa.tuckerjohnson.me`.
3. Add the same GitHub-login policy the other private apps use.

Without Access, anyone who finds the hostname gets the web UI. They would still need `API_TOKEN` to ask anything, but Access keeps the page and `/health` private too.

Check it from outside: `curl -sI https://business-qa.tuckerjohnson.me/health` should answer with a redirect to the Access login, not `200`.

## 4. Check that it works

On the server:

```bash
docker ps --filter name=business-qa          # both containers, testdb (healthy)
docker logs <app container>                  # "[llm] routing openai gpt-6-luna · planner … · answers …"
                                             # "[db] 12 tool(s) over 1 source(s): …"
docker exec <app container> node scripts/check-tools.ts --run     # every tool's example runs read-only
```

Then open `https://business-qa.tuckerjohnson.me`, sign in through Access, open Settings (the gear icon), paste `API_TOKEN`, and ask. Or pick one of the suggested questions:

> Which sales rep has the most open pipeline right now?

## 5. Run the golden questions

The eval asks each question in [`evals/golden.json`](../evals/golden.json) and checks four things:

- the route;
- the tools called;
- the key arguments;
- that a whole answer came back.

Run it inside the app container. That skips Access, and `API_TOKEN` is already in the environment there:

```bash
docker exec <app container> node scripts/eval.ts --label "baseline openai"
docker cp <app container>:/app/evals/runs ./business-qa-eval-runs   # the run logs
```

The log keeps the answer *template* (merge fields), the calls, their arguments and row counts, and the timings. It never keeps rows or the merged answer. Compare runs after switching a step to Claude, for example with `ANSWER_PROVIDER=anthropic` and `--label "answers on claude"`.

## Reseeding the test data

The seed's dates are relative to the day it ran: about two years of history and three months of scheduled work. Reseed every month or two so that "this month" and "next week" questions keep good data:

1. Stop the stack.
2. Delete the `<stack name>_testdb-data` volume (Portainer → Volumes).
3. Start the stack again.

`QA_READER_PASSWORD` is only applied when the database is first created. Changing it later also needs a reseed.
