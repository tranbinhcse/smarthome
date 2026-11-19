//! Giả lập một bo chủ (PROTOCOL.md) để thử máy chủ khi chưa có bo thật.
//!
//!   SIM_MQTT=127.0.0.1:8883 SIM_ID=ix… SIM_SECRET=… SIM_NODES=ixA,ixB cargo run --bin simhub
//!
//! Mỗi 10 giây gửi số đo cho chính nó và các bo con; nhận lệnh thì in ra và trả ack.

use std::time::Duration;

use rumqttc::{AsyncClient, Event, MqttOptions, Packet, QoS};
use serde_json::{Value, json};

fn env(k: &str) -> String {
    std::env::var(k).unwrap_or_else(|_| panic!("thiếu {k}"))
}

#[tokio::main]
async fn main() {
    let (host, port) = env("SIM_MQTT").rsplit_once(':').map(|(h, p)| (h.to_string(), p.parse().unwrap())).expect("SIM_MQTT=host:port");
    let id = env("SIM_ID");
    let nodes: Vec<String> = std::env::var("SIM_NODES").unwrap_or_default().split(',').filter(|s| !s.is_empty()).map(String::from).collect();

    let mut o = MqttOptions::new(&id, host, port);
    o.set_credentials(&id, env("SIM_SECRET")).set_keep_alive(Duration::from_secs(30));
    let (client, mut ev) = AsyncClient::new(o, 64);
    client.subscribe("v1/#", QoS::AtLeastOnce).await.unwrap();

    let boards: Vec<String> = std::iter::once(id.clone()).chain(nodes).collect();
    let sender = client.clone();
    let send_boards = boards.clone();
    tokio::spawn(async move {
        let mut co2 = 600.0_f64;
        loop {
            for (i, b) in send_boards.iter().enumerate() {
                co2 = (co2 + rand::random::<f64>() * 40.0 - 20.0).clamp(400.0, 2000.0);
                let state = json!({"v": {"co2": co2.round() + i as f64 * 50.0, "nhiet_do": 29.5, "do_am": 70, "pm25": 12, "khoi": false}});
                let _ = sender.publish(format!("v1/d/{b}/state"), QoS::AtLeastOnce, false, state.to_string()).await;
            }
            tokio::time::sleep(Duration::from_secs(10)).await;
        }
    });

    loop {
        match ev.poll().await {
            Ok(Event::Incoming(Packet::ConnAck(_))) => {
                eprintln!("đã nối máy chủ");
                for b in &boards {
                    let meta = json!({"model": "sensor", "fw": "sim-0.1"});
                    let _ = client.publish(format!("v1/d/{b}/meta"), QoS::AtLeastOnce, false, meta.to_string()).await;
                }
            }
            Ok(Event::Incoming(Packet::Publish(p))) => {
                let msg: Value = serde_json::from_slice(&p.payload).unwrap_or(Value::Null);
                eprintln!("nhận {} {msg}", p.topic);
                if let Some(target) = p.topic.strip_prefix("v1/d/").and_then(|t| t.strip_suffix("/cmd")) {
                    let ack = json!({"id": msg["id"], "ok": true});
                    let _ = client.publish(format!("v1/d/{target}/ack"), QoS::AtLeastOnce, false, ack.to_string()).await;
                }
            }
            Ok(_) => {}
            Err(e) => {
                eprintln!("mất kết nối: {e}; thử lại sau 5 giây");
                tokio::time::sleep(Duration::from_secs(5)).await;
            }
        }
    }
}
