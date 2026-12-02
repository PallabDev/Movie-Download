FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache su-exec

# Copy package files
COPY package.json package-lock.json ./

# Install all dependencies (including dev for build)
RUN npm ci

# Copy source code
COPY . .

# Build TypeScript
RUN npx tsc

# Remove dev dependencies after build
RUN npm prune --production

# Create required directories and set permissions
RUN mkdir -p download/movies download/shows bot-session logs && \
    touch /app/logs.md /app/error.md /app/memory.md /app/movie.md /app/logs/telegram_audit.log && \
    chmod -R 775 download bot-session logs && \
    chown -R 1000:1000 download bot-session logs /app/logs.md /app/error.md /app/memory.md /app/movie.md && \
    chmod 666 /app/logs.md /app/error.md /app/memory.md /app/movie.md /app/logs/telegram_audit.log && \
    true

EXPOSE 3000

ENTRYPOINT ["sh", "-c", "mkdir -p /app/download/movies /app/download/shows /app/bot-session /app/logs && find /app/download /app/bot-session /app/logs \\( ! -user 1000 -o ! -group 1000 \\) -exec chown 1000:1000 {} + && chmod -R u+rwX,g+rwX /app/download /app/bot-session /app/logs && exec su-exec 1000:1000 \"$@\"", "--"]
CMD ["node", "dist/src/index.js"]
