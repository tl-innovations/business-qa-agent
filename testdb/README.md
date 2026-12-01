# Field-service test database

A PostgreSQL 17 database to try business-qa-agent against, plus the tools that query it ([`tools.json`](tools.json)).

## The data

A made-up home and commercial services company in the Twin Cities: HVAC, plumbing, electrical, lawn and landscape, cleaning, and gutter and window work. It isn't modeled on any real company or product. Addresses are fake, emails are on `example.com` and phone numbers are 555-01xx.

- **3 branches** (North Metro, East Metro, South Metro), **43 employees** (technicians with a trade, sales reps, managers), **350 customers** (six of them large commercial accounts), **501 locations**, **26 services** and about **8,200 orders**.
- **Orders** belong to a location and a service. Each has a status (quoted, scheduled, in progress, completed, canceled, on hold), technician, sales rep, estimated and actual value, active flag, priority, frequency, lead source, dates, durations and, sometimes, a customer rating.
- **Dates are relative to the day the database is initialized:** about two years of history and three months of scheduled work, so "this month" and "last quarter" always have data. The seed is deterministic, so initializing on the same day gives identical rows.
- **Texture:**
  - Reps differ in close rate and deal size, and technicians differ in ratings and speed.
  - Service lines are seasonal: lawn in summer, heating in winter, gutters in spring and fall.
  - One rep and one technician have left the company.
  - A few dozen jobs are overdue, and about 9% of locations are retired.

| File | What it does |
|---|---|
| `01-schema.sql` | `core` tables with checks, foreign keys and indexes |
| `02-seed.sql` | The seed: pure SQL, `setseed` + `random()`, about 2 seconds |
| `03-reporting.sql` | The views the tools query: `reporting.v_orders`, `v_locations`, `v_employees`, `v_services` |
| `04-roles.sh` | Creates `qa_reader`, which can only `SELECT` the reporting views; its password comes from `QA_READER_PASSWORD` |
| `entrypoint.sh` | Refuses to initialize without `QA_READER_PASSWORD`, before anything is written |
| `Dockerfile` | `postgres:17-alpine` with the scripts built in, so the image needs no bind mounts |

## Run it

```bash
docker build -t business-qa-testdb testdb
docker run -d --name qa-testdb -p 55432:5432 \
  -e POSTGRES_PASSWORD='<admin password>' \
  -e QA_READER_PASSWORD='<reader password>' \
  -v qa-testdb-data:/var/lib/postgresql/data \
  business-qa-testdb
```

- **Startup:** initialization takes a few seconds. `docker inspect -f '{{.State.Health.Status}}' qa-testdb` reports `healthy` when it's done.
- **Database name:** `fieldservice`. Override it with `-e POSTGRES_DB=…`.

## Connect the agent

```bash
SERVICE_DATABASE_URL=postgres://qa_reader:<reader password>@127.0.0.1:55432/fieldservice
TOOLS_PATH=testdb/tools.json
npm run tools:check -- --run   # every tool's example, against the database
```

- **Password encoding:** URL-encode the password if it has characters such as `@`, `:` or `/`.
- **What `qa_reader` can do:** read the `reporting` views, and nothing else. `core` is permission denied, sessions are read-only, and the time zone is America/Chicago.

## Reseed

The init scripts only run when the data volume is empty. To regenerate the data, for example to move the dates up to today:

```bash
docker rm -f qa-testdb
docker volume rm qa-testdb-data
```

Then run `docker run` again. If you changed the scripts, run `docker build` first.

## Tools

Each tool also lists two sample questions (`questions` in `tools.json`). The web UI shows them as suggestions and in its tool catalog.

| Tool | Example question |
|---|---|
| `open_pipeline_by_rep` | How much open pipeline does each sales rep have? |
| `orders_by_status` | How many orders are scheduled, on hold or canceled this year? |
| `completed_revenue_by_month` | What was lawn and landscape revenue each month over the last year? |
| `technician_workload` | Which technicians have the most work scheduled next week? |
| `technician_completion_stats` | Who is our highest-rated HVAC technician this quarter? |
| `sales_rep_performance` | What was each rep's close rate last quarter? |
| `service_mix` | Which services brought in the most revenue this year? |
| `top_locations_by_value` | What were our ten most valuable commercial locations in the last 12 months? |
| `location_order_history` | What have we done at the Peterson Residence? |
| `find_locations` | Do we service anything on Oriole Ave in Eagan? |
| `overdue_scheduled_orders` | Which South Metro jobs are more than a week overdue? |
| `cancellation_reasons` | Why did we lose quotes in East Metro this year? |
