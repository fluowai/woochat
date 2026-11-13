package config

import (
	"os"
	"strings"
)

type Config struct {
	Port               string
	DatabaseURL        string
	APIKey             string
	WebhookURL         string
	MinioEndpoint      string
	MinioBucket        string
	MinioAccessKey     string
	MinioSecretKey     string
	MinioPublicBaseURL string
	MinioUseSSL        bool
	MinioRegion        string
	AutoStartSession   bool
}

func getEnv(key, defaultVal string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return defaultVal
}

func requireEnv(key string) string {
	return strings.TrimSpace(os.Getenv(key))
}

func LoadConfig() *Config {
	endpoint := requireEnv("MINIO_ENDPOINT")
	// Clean endpoint of http:// or https:// for minio-go client
	cleanEndpoint := strings.TrimPrefix(endpoint, "https://")
	cleanEndpoint = strings.TrimPrefix(cleanEndpoint, "http://")
	cleanEndpoint = strings.TrimRight(cleanEndpoint, "/")

	useSSL := true
	if strings.HasPrefix(endpoint, "http://") || os.Getenv("MINIO_USE_SSL") == "false" {
		useSSL = false
	}

	publicBase := requireEnv("MINIO_PUBLIC_BASE_URL")
	publicBase = strings.TrimRight(publicBase, "/")

	dbURL := requireEnv("DATABASE_URL")
	// If DATABASE_URL points to pgbouncer transaction pooler on port 6543, use session pooler port 5432 for schema DDL and prepared statements
	if strings.Contains(dbURL, ":6543") {
		dbURL = strings.Replace(dbURL, ":6543", ":5432", 1)
	}

	return &Config{
		Port:               getEnv("PORT", "3001"),
		DatabaseURL:        dbURL,
		APIKey:             requireEnv("APIKey"),
		WebhookURL:         requireEnv("WEBHOOK_URL"),
		MinioEndpoint:      cleanEndpoint,
		MinioBucket:        getEnv("MINIO_BUCKET", "woochat"),
		MinioAccessKey:     requireEnv("MINIO_ACCESS_KEY"),
		MinioSecretKey:     requireEnv("MINIO_SECRET_KEY"),
		MinioPublicBaseURL: publicBase,
		MinioUseSSL:        useSSL,
		MinioRegion:        getEnv("MINIO_REGION", "us-east-1"),
		AutoStartSession:   true,
	}
}
