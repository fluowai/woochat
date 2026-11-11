# Multi-stage build for WaCalls (Isolated WhatsApp VoIP Engine)
# Based on https://github.com/JotaDev66/WaCalls

# Stage 1: Build standalone React client (optional built-in UI on :8080)
FROM node:22-alpine AS client-builder
WORKDIR /client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ .
RUN npm run build

# Stage 2: Build pure-Go WaCalls server (no CGO needed — MLow & SQLite are pure Go)
FROM golang:1.26-alpine AS go-builder
WORKDIR /build
RUN apk add --no-cache git ca-certificates tzdata
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /build/wacalls ./cmd/server

# Stage 3: Minimal isolated production container
FROM alpine:3.20
WORKDIR /app
RUN apk add --no-cache ca-certificates tzdata wget && mkdir -p /data

COPY --from=go-builder /build/wacalls /app/wacalls
COPY --from=client-builder /client/dist /app/client/dist

ENV WACALLS_ADDR=:8080 \
    WACALLS_DB=/data/wacalls.db \
    WACALLS_STATIC=/app/client/dist \
    TZ=America/Sao_Paulo

EXPOSE 8080
EXPOSE 3478/udp
EXPOSE 3478/tcp

VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:8080/health >/dev/null || exit 1

ENTRYPOINT ["/app/wacalls"]
