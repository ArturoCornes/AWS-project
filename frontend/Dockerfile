FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG VITE_API_BASE_URL
ARG VITE_GMAPS_KEY
ARG VITE_SOCKET_URL
ARG VITE_FRONTEND_BASE_URL
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_GMAPS_KEY=$VITE_GMAPS_KEY \
    VITE_SOCKET_URL=$VITE_SOCKET_URL \
    VITE_FRONTEND_BASE_URL=$VITE_FRONTEND_BASE_URL
RUN npm run build

FROM nginx:1.27-alpine
ENV NODE_ENV=production
RUN apk add --no-cache curl
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD curl --fail http://localhost/health || exit 1
