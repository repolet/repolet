# Build from the repository root:
#   docker build -f examples/hello-world/Dockerfile -t octoforge-example .
# A committed pnpm-lock.yaml is required for reproducible production builds.
FROM node:26-bookworm-slim AS build

WORKDIR /repo
RUN npm install --global pnpm@12.30.1
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @octoforge/example-hello-world... build
RUN pnpm --filter @octoforge/example-hello-world deploy --prod /out

FROM node:26-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]
