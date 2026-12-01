# The agent, for the home server (built there by Portainer; see infra/HOME_SERVER.md).
# Node runs the TypeScript directly (type stripping), so there is no build step.
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund --no-package-lock && npm cache clean --force

COPY src ./src
COPY public ./public
COPY scripts ./scripts
COPY evals/golden.json ./evals/golden.json
COPY tools.example.json ./
COPY testdb/tools.json ./testdb/tools.json

# The eval script writes its run logs here (docker cp them out).
RUN mkdir -p evals/runs && chown node:node evals/runs

USER node
ENV HOST=0.0.0.0 PORT=8787
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8787/health > /dev/null || exit 1

CMD ["node", "src/main.ts"]
