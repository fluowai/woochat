package main

import (
	"fmt"
	"log/slog"
	"net"
	"os"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"

	"wacalls/internal/voip/media"

	"github.com/pion/webrtc/v4"
)

// pcmChannelLabel is the data channel the browser opens to carry raw 16 kHz mono
// Int16 LE PCM in both directions. The browser side must create it with this label.
const pcmChannelLabel = "pcm"

type bridgeRuntime struct {
	mu      sync.RWMutex
	api     *webrtc.API
	config  webrtc.Configuration
	iceURLs []string
}

var defaultBridgeRuntime = &bridgeRuntime{}

func (r *bridgeRuntime) get() (*webrtc.API, webrtc.Configuration) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.api, r.config
}

func (r *bridgeRuntime) set(api *webrtc.API, cfg webrtc.Configuration, iceURLs []string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.api = api
	r.config = cfg
	r.iceURLs = iceURLs
}

func (r *bridgeRuntime) publicICEServers() []map[string]any {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]map[string]any, 0, len(r.iceURLs))
	for _, u := range r.iceURLs {
		out = append(out, map[string]any{"urls": u})
	}
	return out
}

// initBridgeRuntimeFromEnv configures single-port ICE muxing, optional NAT 1:1
// public IP rewriting, and STUN servers for running inside an isolated Docker container.
func initBridgeRuntimeFromEnv(log *slog.Logger) (func(), error) {
	var closers []func()
	cleanup := func() {
		for i := len(closers) - 1; i >= 0; i-- {
			closers[i]()
		}
	}

	icePortStr := strings.TrimSpace(os.Getenv("WACALLS_ICE_PORT"))
	publicIPsRaw := strings.TrimSpace(os.Getenv("WACALLS_PUBLIC_IP"))
	stunRaw := strings.TrimSpace(os.Getenv("WACALLS_STUN_URLS"))

	var stunURLs []string
	if stunRaw != "" {
		for _, s := range strings.Split(stunRaw, ",") {
			if trimmed := strings.TrimSpace(s); trimmed != "" {
				stunURLs = append(stunURLs, trimmed)
			}
		}
	}

	var publicIPs []string
	if publicIPsRaw != "" {
		for _, ip := range strings.Split(publicIPsRaw, ",") {
			if trimmed := strings.TrimSpace(ip); trimmed != "" {
				publicIPs = append(publicIPs, trimmed)
			}
		}
	}

	if icePortStr == "" && len(publicIPs) == 0 && len(stunURLs) == 0 {
		defaultBridgeRuntime.set(nil, webrtc.Configuration{}, nil)
		return cleanup, nil
	}

	se := webrtc.SettingEngine{}
	if icePortStr != "" {
		port, err := strconv.Atoi(icePortStr)
		if err != nil || port <= 0 || port > 65535 {
			return cleanup, fmt.Errorf("invalid WACALLS_ICE_PORT %q", icePortStr)
		}

		udpConn, err := net.ListenUDP("udp4", &net.UDPAddr{Port: port})
		if err != nil {
			return cleanup, fmt.Errorf("listen udp4 :%d: %w", port, err)
		}
		udpMux := webrtc.NewICEUDPMux(nil, udpConn)
		se.SetICEUDPMux(udpMux)
		closers = append(closers, func() { _ = udpMux.Close() })

		tcpListener, err := net.ListenTCP("tcp4", &net.TCPAddr{Port: port})
		if err != nil {
			log.Warn("ICE TCP mux disabled (listen failed)", "port", port, "err", err)
		} else {
			tcpMux := webrtc.NewICETCPMux(nil, tcpListener, 8)
			se.SetICETCPMux(tcpMux)
			se.SetNetworkTypes([]webrtc.NetworkType{webrtc.NetworkTypeUDP4, webrtc.NetworkTypeTCP4})
			closers = append(closers, func() { _ = tcpMux.Close() })
		}
		log.Info("WebRTC ICE mux listening", "port", port)
	}

	if len(publicIPs) > 0 {
		se.SetNAT1To1IPs(publicIPs, webrtc.ICECandidateTypeHost)
		log.Info("WebRTC NAT 1:1 public IPs configured", "ips", publicIPs)
	}

	cfg := webrtc.Configuration{}
	if len(stunURLs) > 0 {
		cfg.ICEServers = []webrtc.ICEServer{{URLs: stunURLs}}
		log.Info("WebRTC STUN servers configured", "urls", stunURLs)
	}

	api := webrtc.NewAPI(webrtc.WithSettingEngine(se))
	defaultBridgeRuntime.set(api, cfg, stunURLs)
	return cleanup, nil
}

// Bridge is the browser-leg adapter: it carries raw PCM between the browser and
// the CallManager over a WebRTC data channel. The call core only ever sees
// []float32 PCM, so it stays unaware of the transport (no Opus here anymore).
type Bridge struct {
	pc  *webrtc.PeerConnection
	dc  atomic.Pointer[webrtc.DataChannel]
	log *slog.Logger

	// OnBrowserPCM is invoked with decoded 16 kHz mono PCM captured from the browser mic.
	OnBrowserPCM func(pcm []float32)
	// OnTerminalICE fires when the peer connection fails or closes.
	OnTerminalICE func()
}

func NewBridge(offerSDP string, log *slog.Logger) (*Bridge, string, error) {
	api, cfg := defaultBridgeRuntime.get()
	var (
		pc  *webrtc.PeerConnection
		err error
	)
	if api != nil {
		pc, err = api.NewPeerConnection(cfg)
	} else {
		pc, err = webrtc.NewPeerConnection(cfg)
	}
	if err != nil {
		return nil, "", err
	}
	br := &Bridge{pc: pc, log: log}

	pc.OnDataChannel(func(dc *webrtc.DataChannel) {
		if dc.Label() != pcmChannelLabel {
			return
		}
		br.dc.Store(dc)
		dc.OnMessage(func(msg webrtc.DataChannelMessage) {
			if cb := br.OnBrowserPCM; cb != nil && len(msg.Data) > 0 {
				cb(media.PCMInt16LEToFloat32(msg.Data))
			}
		})
	})

	pc.OnICEConnectionStateChange(func(s webrtc.ICEConnectionState) {
		log.Debug("browser ice state", "state", s.String())
		if s == webrtc.ICEConnectionStateFailed || s == webrtc.ICEConnectionStateClosed {
			if br.OnTerminalICE != nil {
				br.OnTerminalICE()
			}
		}
	})

	if err := pc.SetRemoteDescription(webrtc.SessionDescription{Type: webrtc.SDPTypeOffer, SDP: offerSDP}); err != nil {
		pc.Close()
		return nil, "", err
	}
	answer, err := pc.CreateAnswer(nil)
	if err != nil {
		pc.Close()
		return nil, "", err
	}
	gatherComplete := webrtc.GatheringCompletePromise(pc)
	if err := pc.SetLocalDescription(answer); err != nil {
		pc.Close()
		return nil, "", err
	}
	<-gatherComplete

	return br, pc.LocalDescription().SDP, nil
}

// WritePCM sends 16 kHz mono float32 PCM to the browser as Int16 LE over the data
// channel. It is a no-op until the channel is open.
func (b *Bridge) WritePCM(pcm []float32) error {
	dc := b.dc.Load()
	if dc == nil || len(pcm) == 0 {
		return nil
	}
	return dc.Send(media.PCMFloat32ToInt16LE(pcm))
}

func (b *Bridge) Close() {
	if b.pc != nil {
		_ = b.pc.Close()
	}
}
