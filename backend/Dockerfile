FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json tsconfig.json ./
RUN npm ci
COPY src ./src
COPY schema.sql seed.sql ./
RUN npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3001
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/schema.sql ./schema.sql
COPY --from=builder /app/seed.sql ./seed.sql
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "require('http').get('http://localhost:' + (process.env.PORT || 3001) + '/api/health/socket', res => {if (res.statusCode !== 200) process.exit(1); res.resume();}).on('error', () => process.exit(1))"
CMD ["node", "dist/index.js"]
