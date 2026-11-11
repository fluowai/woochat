package whatsapp

import (
	"context"
	"encoding/base64"
	"fmt"
	"log"
	"sync"
	"time"

	"github.com/skip2/go-qrcode"
	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/store/sqlstore"
	waLog "go.mau.fi/whatsmeow/util/log"

	"whatsmeow/config"
	"whatsmeow/db"
	"whatsmeow/storage"
)

type WhatsAppManager struct {
	Client    *whatsmeow.Client
	Container *sqlstore.Container
	Cfg       *config.Config
	Storage   *storage.MinioService
	DB        *db.DBService

	startMu     sync.Mutex
	mu          sync.RWMutex
	qrCancel    context.CancelFunc
	qrActive    bool
	currentQR   string
	qrDataURL   string
	status      string // "connected", "scan_qr", "disconnected", "connecting"
	activePhone string
}

func NewWhatsAppManager(cfg *config.Config, minioService *storage.MinioService, dbService *db.DBService) (*WhatsAppManager, error) {
	dbLogger := waLog.Stdout("Database", "WARN", true)

	container, err := sqlstore.New(context.Background(), "postgres", cfg.DatabaseURL, dbLogger)
	if err != nil {
		return nil, fmt.Errorf("failed to initialize sqlstore: %w", err)
	}

	mgr := &WhatsAppManager{
		Container: container,
		Cfg:       cfg,
		Storage:   minioService,
		DB:        dbService,
		status:    "disconnected",
	}

	return mgr, nil
}

// StartSession initializes the device and client connection
func (m *WhatsAppManager) StartSession(ctx context.Context) error {
	m.startMu.Lock()
	defer m.startMu.Unlock()

	m.mu.RLock()
	existingClient := m.Client
	qrActive := m.qrActive
	hasQR := m.qrDataURL != ""
	prevCancel := m.qrCancel
	m.mu.RUnlock()

	if existingClient != nil {
		// Already paired and connected
		if existingClient.Store.ID != nil && existingClient.IsConnected() {
			return nil
		}
		// Already actively waiting for QR scan with a live QR channel
		if existingClient.Store.ID == nil && qrActive && hasQR && existingClient.IsConnected() {
			return nil
		}
		// Otherwise tear down stale/expired client before starting a fresh session
		if prevCancel != nil {
			prevCancel()
		}
		existingClient.Disconnect()
		m.mu.Lock()
		m.Client = nil
		m.qrCancel = nil
		m.qrActive = false
		m.currentQR = ""
		m.qrDataURL = ""
		m.mu.Unlock()
	}

	// Get or create device
	deviceStore, err := m.Container.GetFirstDevice(ctx)
	if err != nil {
		return fmt.Errorf("failed to get first device: %w", err)
	}

	if deviceStore == nil {
		deviceStore = m.Container.NewDevice()
		log.Println("[Whatsmeow] New device registered in sqlstore")
	}

	clientLog := waLog.Stdout("Whatsmeow", "INFO", true)
	client := whatsmeow.NewClient(deviceStore, clientLog)
	client.AddEventHandler(m.EventHandler)

	m.mu.Lock()
	m.Client = client
	m.mu.Unlock()

	if client.Store.ID == nil {
		// Device is not paired yet. Use a long-lived background context for QR pairing
		// so the HTTP request completing does NOT cancel GetQRChannel.
		qrCtx, qrCancel := context.WithCancel(context.Background())

		m.mu.Lock()
		m.status = "scan_qr"
		m.qrCancel = qrCancel
		m.qrActive = true
		m.mu.Unlock()

		qrChan, err := client.GetQRChannel(qrCtx)
		if err != nil {
			qrCancel()
			m.mu.Lock()
			m.qrActive = false
			m.qrCancel = nil
			m.status = "disconnected"
			m.mu.Unlock()
			return fmt.Errorf("failed to get QR channel: %w", err)
		}

		err = client.Connect()
		if err != nil {
			qrCancel()
			m.mu.Lock()
			m.qrActive = false
			m.qrCancel = nil
			m.status = "disconnected"
			m.mu.Unlock()
			return fmt.Errorf("failed to connect: %w", err)
		}

		firstQRReady := make(chan struct{})
		go m.handleQRStream(qrChan, qrCancel, firstQRReady)

		// Wait briefly for the first QR code to arrive so the initial response already includes it
		select {
		case <-firstQRReady:
		case <-ctx.Done():
		case <-time.After(3 * time.Second):
		}
	} else {
		// Already paired device
		phone := client.Store.ID.User
		m.mu.Lock()
		m.activePhone = FormatE164(phone)
		m.status = "connecting"
		m.mu.Unlock()

		err = client.Connect()
		if err != nil {
			log.Printf("[Whatsmeow] Connect error: %v", err)
			m.mu.Lock()
			m.status = "disconnected"
			m.mu.Unlock()
			return err
		}

		m.mu.Lock()
		m.status = "connected"
		m.mu.Unlock()

		log.Printf("[Whatsmeow] Reconnected session with phone: %s", m.activePhone)

		// Sync with database whatsapp_channels
		go func(activePhone string) {
			acctId, _ := m.DB.ResolveAccountId(context.Background())
			_ = m.DB.UpsertConnectedChannel(context.Background(), acctId, activePhone, fmt.Sprintf("WhatsApp (%s)", activePhone))
		}(m.activePhone)
	}

	return nil
}

func (m *WhatsAppManager) handleQRStream(qrChan <-chan whatsmeow.QRChannelItem, qrCancel context.CancelFunc, firstQRReady chan struct{}) {
	defer qrCancel()
	signaled := false
	signalReady := func() {
		if !signaled {
			signaled = true
			close(firstQRReady)
		}
	}

	for item := range qrChan {
		switch item.Event {
		case "code":
			log.Println("[Whatsmeow] New QR Code received from WhatsApp")
			pngBytes, err := qrcode.Encode(item.Code, qrcode.Medium, 256)
			var dataURL string
			if err == nil {
				dataURL = "data:image/png;base64," + base64.StdEncoding.EncodeToString(pngBytes)
			}

			m.mu.Lock()
			m.currentQR = item.Code
			m.qrDataURL = dataURL
			m.status = "scan_qr"
			m.qrActive = true
			m.mu.Unlock()
			signalReady()

		case "success":
			log.Println("[Whatsmeow] Successfully paired QR code!")
			m.mu.Lock()
			m.currentQR = ""
			m.qrDataURL = ""
			m.qrActive = false
			m.qrCancel = nil
			m.status = "connected"
			if m.Client != nil && m.Client.Store.ID != nil {
				m.activePhone = FormatE164(m.Client.Store.ID.User)
			}
			activePhone := m.activePhone
			m.mu.Unlock()
			signalReady()

			// Sync with DB
			if activePhone != "" {
				go func(p string) {
					acctId, _ := m.DB.ResolveAccountId(context.Background())
					_ = m.DB.UpsertConnectedChannel(context.Background(), acctId, p, fmt.Sprintf("WhatsApp (%s)", p))
				}(activePhone)
			}

		case "timeout":
			log.Println("[Whatsmeow] QR code scan timed out")
			m.mu.Lock()
			m.qrActive = false
			m.qrCancel = nil
			m.currentQR = ""
			m.qrDataURL = ""
			if m.status != "connected" {
				m.status = "disconnected"
			}
			client := m.Client
			m.mu.Unlock()
			if client != nil && client.Store.ID == nil {
				client.Disconnect()
			}
			signalReady()

		default:
			log.Printf("[Whatsmeow] QR event: %s (err=%v)", item.Event, item.Error)
			if item.Event == "error" || item.Error != nil {
				m.mu.Lock()
				m.qrActive = false
				m.qrCancel = nil
				m.currentQR = ""
				m.qrDataURL = ""
				if m.status != "connected" {
					m.status = "disconnected"
				}
				m.mu.Unlock()
				signalReady()
			}
		}
	}

	m.mu.Lock()
	m.qrActive = false
	if m.status != "connected" && m.currentQR == "" {
		m.status = "disconnected"
	}
	m.mu.Unlock()
	signalReady()
}

// GetStatus returns the current connection status, active phone, and QR code data URL
func (m *WhatsAppManager) GetStatus() (status, phone, qrDataURL, rawQR string) {
	m.mu.RLock()
	defer m.mu.RUnlock()

	status = m.status
	phone = m.activePhone

	// Only report "connected" when the device is actually paired (Store.ID != nil) and connected.
	// During QR pairing, client.IsConnected() is true on the Noise socket even before login!
	if m.Client != nil && m.Client.Store.ID != nil && m.Client.IsConnected() {
		status = "connected"
		if phone == "" {
			phone = FormatE164(m.Client.Store.ID.User)
		}
	} else if status == "connected" {
		status = "disconnected"
	}

	return status, phone, m.qrDataURL, m.currentQR
}

// Logout unpairs the session and clears credentials
func (m *WhatsAppManager) Logout(ctx context.Context) error {
	m.startMu.Lock()
	defer m.startMu.Unlock()

	m.mu.Lock()
	defer m.mu.Unlock()

	if m.qrCancel != nil {
		m.qrCancel()
		m.qrCancel = nil
	}
	m.qrActive = false

	if m.Client != nil {
		if m.Client.IsConnected() && m.Client.Store.ID != nil {
			_ = m.Client.Logout(ctx)
		}
		m.Client.Disconnect()
		m.Client = nil
	}

	m.status = "disconnected"
	m.activePhone = ""
	m.currentQR = ""
	m.qrDataURL = ""

	return nil
}
