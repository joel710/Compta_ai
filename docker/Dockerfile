# syntax=docker/dockerfile:1.6
# ─────────────────────────────────────────────────────────────────────────────
# Numera — Multi-stage Dockerfile
# Stage 1: install production dependencies
# Stage 2: minimal runtime image
# ─────────────────────────────────────────────────────────────────────────────

FROM node:20-alpine AS deps
WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production --ignore-scripts \
    && npm cache clean --force

# ─────────────────────────────────────────────────────────────────────────────

FROM node:20-alpine AS runtime
WORKDIR /app

# Non-root user
RUN addgroup -g 1001 -S nodejs \
    && adduser  -S numera -u 1001 -G nodejs

# Copy dependencies from deps stage
COPY --from=deps --chown=numera:nodejs /app/node_modules ./node_modules

# Copy application source
COPY --chown=numera:nodejs . .

USER numera

EXPOSE 3002

HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD wget -qO- http://localhost:3002/v1/health || exit 1

CMD ["node", "server.js"]
