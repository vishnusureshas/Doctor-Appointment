# Builds the SPA and serves it from the same edge Nginx that load-balances the
# API. One origin = first-party refresh cookies, no CORS, one TLS certificate.
FROM node:20-slim AS frontend-build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
ARG VITE_API_URL=/api/v1
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# Pinned: the upstream `server ... resolve` directive requires Nginx >= 1.27.3.
FROM nginx:1.27.5-alpine
COPY backend/nginx/conf.d/ /etc/nginx/conf.d/
COPY --from=frontend-build /app/dist /usr/share/nginx/html
RUN chown -R nginx:nginx /usr/share/nginx/html
EXPOSE 80 443
