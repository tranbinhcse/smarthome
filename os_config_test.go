package main

import "testing"

// Cấu hình nhà trong ảnh iNIX Smart OS: trống, mọi thứ của từng nhà do wizard và Cài đặt sinh ra trên /var.
func TestLoadConfigMinimalOS(t *testing.T) {
	t.Setenv("HUBD_GEN_DIR", "")
	t.Setenv("HUBD_DB", "")
	cfg, _, err := LoadConfig("os/files/etc/inix/config.yaml")
	if err != nil {
		t.Fatal(err)
	}
	if n := len(cfg.Zones) + len(cfg.Entities) + len(cfg.Devices) + len(cfg.Scenes) + len(cfg.Rules); n != 0 {
		t.Fatalf("ảnh OS không được mang cấu hình nhà nào, có %d mục", n)
	}
	if cfg.MQTT.Broker != "tcp://127.0.0.1:1883" || cfg.HTTP.Listen != ":8080" || cfg.DB != "/var/lib/inix/hubd/hubd.db" {
		t.Fatalf("broker=%q listen=%q db=%q", cfg.MQTT.Broker, cfg.HTTP.Listen, cfg.DB)
	}
}
