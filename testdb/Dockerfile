# Field-service test database for business-qa-agent. See README.md in this folder.
FROM postgres:17-alpine

# The database the init scripts build. Override with -e POSTGRES_DB=... if you like.
ENV POSTGRES_DB=fieldservice

COPY entrypoint.sh /usr/local/bin/testdb-entrypoint.sh
COPY 01-schema.sql 02-seed.sql 03-reporting.sql 04-roles.sh /docker-entrypoint-initdb.d/

# A Windows checkout can turn LF into CRLF; strip it so the scripts still run in Linux. 04-roles.sh
# is made executable so the image's entrypoint runs it as its own process instead of sourcing it.
RUN sed -i 's/\r$//' /usr/local/bin/testdb-entrypoint.sh /docker-entrypoint-initdb.d/* \
 && chmod 755 /usr/local/bin/testdb-entrypoint.sh /docker-entrypoint-initdb.d/04-roles.sh

# Healthy only after initialization: the temporary server used for init doesn't listen on TCP.
HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --retries=5 \
  CMD pg_isready -h 127.0.0.1 -U "${POSTGRES_USER:-postgres}" -d "${POSTGRES_DB}" || exit 1

ENTRYPOINT ["/usr/local/bin/testdb-entrypoint.sh"]
CMD ["postgres"]
