FROM node:20-alpine AS base
WORKDIR /app

FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM base AS builder
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
COPY command ./command
RUN npx tsc

FROM base AS runtime
RUN apk add --no-cache su-exec

COPY --from=prod-deps /app/node_modules ./node_modules
COPY package.json ./
COPY --from=builder /app/dist ./dist
COPY public ./public

# Create required directories and set permissions
RUN mkdir -p download/movies download/shows bot-session logs && \
    touch /app/logs.md /app/error.md /app/memory.md /app/movie.md /app/logs/telegram_audit.log && \
    chmod -R 775 download bot-session logs && \
    chown -R 1000:1000 download bot-session logs /app/logs.md /app/error.md /app/memory.md /app/movie.md && \
    chmod 666 /app/logs.md /app/error.md /app/memory.md /app/movie.md /app/logs/telegram_audit.log

EXPOSE 3000

ENTRYPOINT ["sh", "-c", "mkdir -p /app/download/movies /app/download/shows /app/bot-session /app/logs && find /app/download /app/bot-session /app/logs \\( ! -user 1000 -o ! -group 1000 \\) -exec chown 1000:1000 {} + && chmod u+rwX,g+rwX /app/download /app/download/movies /app/download/shows && chmod -R u+rwX,g+rwX /app/bot-session /app/logs && exec su-exec 1000:1000 \"$@\"", "--"]
CMD ["node", "dist/src/index.js"]
