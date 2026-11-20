//! Giả lập bo iNIX nối thẳng máy chủ (PROTOCOL.md), để thử app khi chưa có bo thật.
//!
//!   Một bo:      SIM_MQTT=127.0.0.1:1883 SIM_ID=ix… SIM_SECRET=… cargo run --bin simdev
//!   Từ seed:     SIM_MQTT=127.0.0.1:1883 SIM_SEED=.dev/seed.json cargo run --bin simdev
//!                (chạy mọi bo có "sim": true, mỗi bo một kết nối riêng như bo thật)
//!
//! Mỗi 10 giây gửi số đo; nhận lệnh thì trả ack và cập nhật trạng thái (máy lạnh, âm lượng);
//! `ir_learn` thì 2 giây sau gửi một mã hồng ngoại giả.

use std::time::Duration;

use rumqttc::{AsyncClient, Event, MqttOptions, Packet, QoS};
use serde_json::{Value, json};

fn env(k: &str) -> String {
    std::env::var(k).unwrap_or_else(|_| panic!("thiếu {k}"))
}

async fn board(host: String, port: u16, id: String, secret: String, model: String) {
    let mut o = MqttOptions::new(&id, host, port);
    o.set_credentials(&id, secret).set_keep_alive(Duration::from_secs(30));
    let (client, mut ev) = AsyncClient::new(o, 64);
    client.subscribe("v1/#", QoS::AtLeastOnce).await.unwrap();

    let (sender, me) = (client.clone(), id.clone());
    tokio::spawn(async move {
        let mut co2 = 550.0 + rand::random::<f64>() * 200.0;
        loop {
            co2 = (co2 + rand::random::<f64>() * 40.0 - 20.0).clamp(400.0, 2000.0);
            let t = 28.0 + rand::random::<f64>() * 2.0;
            let state = json!({"v": {"co2": co2.round(), "nhiet_do": (t * 10.0).round() / 10.0, "do_am": 72,
                                     "pm25": 10 + rand::random::<u8>() % 15, "voc": 110, "lux": 320, "khoi": false}});
            let _ = sender.publish(format!("v1/d/{me}/state"), QoS::AtLeastOnce, false, state.to_string()).await;
            tokio::time::sleep(Duration::from_secs(10)).await;
        }
    });

    loop {
        match ev.poll().await {
            Ok(Event::Incoming(Packet::ConnAck(_))) => {
                eprintln!("[{id}] đã nối máy chủ");
                let meta = json!({"model": model, "fw": "sim-0.2", "hw": "C"});
                let _ = client.publish(format!("v1/d/{id}/meta"), QoS::AtLeastOnce, false, meta.to_string()).await;
            }
            Ok(Event::Incoming(Packet::Publish(p))) => {
                let msg: Value = serde_json::from_slice(&p.payload).unwrap_or(Value::Null);
                if p.topic.ends_with("/key") {
                    eprintln!("[{id}] nhận khoá Bluetooth phiên bản {}", msg["ver"]); // không in khoá
                    continue;
                }
                if !p.topic.ends_with("/cmd") {
                    continue;
                }
                eprintln!("[{id}] lệnh {} {}", msg["do"], msg["args"]);
                let ack = json!({"id": msg["id"], "ok": true});
                let _ = client.publish(format!("v1/d/{id}/ack"), QoS::AtLeastOnce, false, ack.to_string()).await;
                let change = match msg["do"].as_str() {
                    Some("ac") => Some(json!({"may_lanh": msg["args"]["code"]})),
                    Some("volume") => Some(json!({"am_luong": msg["args"]["level"]})),
                    _ => None,
                };
                if let Some(v) = change {
                    let _ = client.publish(format!("v1/d/{id}/state"), QoS::AtLeastOnce, false, json!({"v": v}).to_string()).await;
                }
                if msg["do"] == "ir_learn" {
                    let (c, me) = (client.clone(), id.clone());
                    tokio::spawn(async move {
                        tokio::time::sleep(Duration::from_secs(2)).await;
                        let ev = json!({"type": "ir_learned", "pronto": "0000 006D 0022 0002 0157 00AC 0015 0016 0015 0041 0015 0016"});
                        let _ = c.publish(format!("v1/d/{me}/event"), QoS::AtLeastOnce, false, ev.to_string()).await;
                    });
                }
            }
            Ok(_) => {}
            Err(e) => {
                eprintln!("[{id}] mất kết nối: {e}; thử lại sau 5 giây");
                tokio::time::sleep(Duration::from_secs(5)).await;
            }
        }
    }
}

#[tokio::main]
async fn main() {
    let (host, port) = env("SIM_MQTT").rsplit_once(':').map(|(h, p)| (h.to_string(), p.parse().unwrap())).expect("SIM_MQTT=host:port");
    let boards: Vec<(String, String, String)> = match std::env::var("SIM_SEED") {
        Ok(path) => {
            let seed: Value = serde_json::from_str(&std::fs::read_to_string(&path).expect("đọc SIM_SEED")).expect("JSON");
            seed["devices"]
                .as_array()
                .unwrap()
                .iter()
                .filter(|d| d["sim"] == true)
                .map(|d| (d["id"].as_str().unwrap().into(), d["secret"].as_str().unwrap().into(), d["model"].as_str().unwrap().into()))
                .collect()
        }
        Err(_) => vec![(env("SIM_ID"), env("SIM_SECRET"), "sensor".into())],
    };
    eprintln!("giả lập {} bo", boards.len());
    let tasks: Vec<_> = boards.into_iter().map(|(id, secret, model)| tokio::spawn(board(host.clone(), port, id, secret, model))).collect();
    for t in tasks {
        let _ = t.await;
    }
}
