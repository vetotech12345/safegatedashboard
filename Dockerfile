# syntax=docker/dockerfile:1
# Build the static dashboard, then serve it from an unprivileged nginx on :8080 (TLS is terminated by the host nginx).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Baked into the bundle at build time, e.g. https://api.example.com/api/v1
ARG VITE_API_BASE_URL
ARG VITE_ERROR_REPORTING_DSN=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_ERROR_REPORTING_DSN=$VITE_ERROR_REPORTING_DSN \
    VITE_USE_MOCK=false
RUN test -n "$VITE_API_BASE_URL" || (echo "VITE_API_BASE_URL build arg is required" >&2; exit 1)
RUN npm run build \
    && grep -rqF "$VITE_API_BASE_URL" dist \
    || (echo "bundle does not contain VITE_API_BASE_URL=$VITE_API_BASE_URL" >&2; exit 1)
RUN if grep -rq "localhost:8080" dist; then echo "bundle still points at localhost:8080" >&2; exit 1; fi

FROM nginxinc/nginx-unprivileged:1.29-alpine
# API_ORIGIN (e.g. https://api.example.com) is substituted into the CSP when the container starts.
ENV API_ORIGIN=http://localhost:8080 \
    NGINX_ENVSUBST_FILTER=^API_ORIGIN$
COPY deploy/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:8080/healthz || exit 1
