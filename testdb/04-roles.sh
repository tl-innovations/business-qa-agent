#!/usr/bin/env bash
# Field-service test database: the agent's login.
#
# qa_reader can read the views in the reporting schema and nothing else: no access to core, no
# temp tables, no public schema. Views run with their owner's rights, so that's all it needs.
# Its password comes from QA_READER_PASSWORD; initialization stops here if that is empty.
set -Eeuo pipefail

if [ -z "${QA_READER_PASSWORD:-}" ]; then
  echo "04-roles.sh: QA_READER_PASSWORD is empty. Set it to the password for the read-only qa_reader login." >&2
  exit 1
fi

# The same local-socket connection the image's own init steps use. The password is read inside
# psql with \getenv, so it never appears on a command line.
PGHOST= PGHOSTADDR= psql -v ON_ERROR_STOP=1 --no-psqlrc --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'EOSQL'
\getenv reader_password QA_READER_PASSWORD

CREATE ROLE qa_reader LOGIN PASSWORD :'reader_password'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION CONNECTION LIMIT 20;
COMMENT ON ROLE qa_reader IS 'business-qa-agent: SELECT on the reporting views only.';

-- Nothing for PUBLIC: connecting is granted to qa_reader by name, and core was never granted.
DO $$
BEGIN
  EXECUTE format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO qa_reader', current_database());
END
$$;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON SCHEMA core FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA core FROM PUBLIC;

GRANT USAGE ON SCHEMA reporting TO qa_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA reporting TO qa_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA reporting GRANT SELECT ON TABLES TO qa_reader;

ALTER ROLE qa_reader SET default_transaction_read_only = on;
ALTER ROLE qa_reader SET statement_timeout = '15s';
ALTER ROLE qa_reader SET search_path = reporting;
EOSQL

echo "04-roles.sh: created qa_reader (SELECT on the reporting views only)."
