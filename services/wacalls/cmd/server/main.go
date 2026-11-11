package main

import (
	"crypto/subtle"
	"flag"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"context"
	"errors"
	"strconv"
	"strings"
	"syscall"
	"time"
)

func envOrDefault(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func envIntOrDefault(key string, fallback int) int {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return fallback
}

func envBoolOrDefault(key string, fallback bool) bool {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return strings.EqualFold(v, "true") || v == "1" || strings.EqualFold(v, "yes")
	}
	return fallback
}

func defaultAddr() string {
	if a := strings.TrimSpace(os.Getenv("WACALLS_ADDR")); a != "" {
		return a
	}
	if p := strings.TrimSpace(os.Getenv("PORT")); p != "" {
		if strings.HasPrefix(p, ":") {
			return p
		}
		return ":" + p
	}
	return ":8080"
}

func configuredAPIKey() string {
	if k := strings.TrimSpace(os.Getenv("WACALLS_API_KEY")); k != "" {
		return k
	}
	return strings.TrimSpace(os.Getenv("API_KEY"))
}

func constantTimeEqual(a, b string) bool {
	return len(a) == len(b) && subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1
}

func main() {
	addr := flag.String("addr", defaultAddr(), "HTTP listen address")
	dbPath := flag.String("db", envOrDefault("WACALLS_DB", "wacalls.db"), "SQLite session database path")
	staticDir := flag.String("static", envOrDefault("WACALLS_STATIC", "client/dist"), "static client directory (optional)")
	debug := flag.Bool("debug", envBoolOrDefault("WACALLS_DEBUG", false), "verbose logging")
	maxCalls := flag.Int("max-calls-per-session", envIntOrDefault("WACALLS_MAX_CALLS_PER_SESSION", 8), "max concurrent calls per session (0 = unlimited)")
	flag.Parse()

	level := slog.LevelInfo
	if *debug {
		level = slog.LevelDebug
	}
	log := slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: level}))
	slog.SetDefault(log)

	cleanupBridge, err := initBridgeRuntimeFromEnv(log)
	if err != nil {
		log.Error("webrtc bridge runtime init failed", "err", err)
		os.Exit(1)
	}
	defer cleanupBridge()

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	srv, err := newServer(ctx, *dbPath, *staticDir, *maxCalls, log)
	if err != nil {
		log.Error("startup failed", "err", err)
		os.Exit(1)
	}
	defer srv.sessions.disconnectAll()

	if err := srv.sessions.Restore(ctx); err != nil {
		log.Error("session restore failed", "err", err)
		os.Exit(1)
	}

	httpSrv := &http.Server{Addr: *addr, Handler: srv.routes()}
	go func() {
		log.Info("HTTP server listening", "addr", *addr)
		if err := httpSrv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Error("http server error", "err", err)
		}
	}()

	<-ctx.Done()
	log.Info("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = httpSrv.Shutdown(shutdownCtx)
}
