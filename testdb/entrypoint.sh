#!/bin/sh
# Refuse to initialize without the qa_reader password. This runs before initdb writes anything, so
# a missing variable never leaves a half-initialized volume behind (the image skips its init scripts
# once a data directory exists). Then hand off to the image's own entrypoint.
set -eu

if [ ! -s "${PGDATA}/PG_VERSION" ] && [ -z "${QA_READER_PASSWORD:-}" ]; then
  echo "testdb: QA_READER_PASSWORD is empty. Set it to the password for the read-only qa_reader login." >&2
  exit 1
fi

exec docker-entrypoint.sh "$@"
