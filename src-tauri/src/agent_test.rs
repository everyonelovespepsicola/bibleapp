use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::time::Duration;

use tauri::{AppHandle, Manager};

const DEFAULT_TEST_PORT: u16 = 19877;

pub struct AgentTestState {
    pending: Mutex<HashMap<String, mpsc::Sender<String>>>,
    next_id: AtomicU64,
    webview_ready: AtomicBool,
}

impl AgentTestState {
    pub fn new() -> Self {
        Self {
            pending: Mutex::new(HashMap::new()),
            next_id: AtomicU64::new(1),
            webview_ready: AtomicBool::new(false),
        }
    }
}

#[tauri::command]
pub fn agent_test_reply(
    request_id: String,
    payload: String,
    state: tauri::State<'_, AgentTestState>,
) {
    if request_id == "__ready__" {
        state.webview_ready.store(true, Ordering::SeqCst);
        return;
    }
    if let Ok(mut map) = state.pending.lock() {
        if let Some(tx) = map.remove(&request_id) {
            let _ = tx.send(payload);
        }
    }
}

fn parse_test_port() -> Option<u16> {
    let args: Vec<String> = std::env::args().collect();
    if args.iter().any(|a| a == "--no-test-server") {
        return None;
    }
    for i in 0..args.len() {
        let arg = &args[i];
        if let Some(val) = arg.strip_prefix("--test-port=") {
            if let Ok(port) = val.parse::<u16>() {
                return Some(port);
            }
        } else if arg == "--test-port" {
            if let Some(next) = args.get(i + 1) {
                if let Ok(port) = next.parse::<u16>() {
                    return Some(port);
                }
            }
        }
    }
    Some(DEFAULT_TEST_PORT)
}

pub fn init(app: &AppHandle) {
    let Some(port) = parse_test_port() else {
        return;
    };

    let app_handle = app.clone();
    std::thread::spawn(move || {
        let addr = format!("127.0.0.1:{port}");
        let listener = match TcpListener::bind(&addr) {
            Ok(l) => {
                log::info!("[AGENT_TEST] Listening on http://{addr}");
                l
            }
            Err(e) => {
                log::error!("[AGENT_TEST] Failed to bind {addr}: {e}");
                return;
            }
        };

        let app_arc = Arc::new(app_handle);
        for stream in listener.incoming() {
            match stream {
                Ok(stream) => {
                    let app_clone = Arc::clone(&app_arc);
                    std::thread::spawn(move || {
                        handle_connection(stream, &app_clone, port);
                    });
                }
                Err(e) => {
                    log::warn!("[AGENT_TEST] Accept error: {e}");
                }
            }
        }
    });
}

fn handle_connection(mut stream: TcpStream, app: &AppHandle, port: u16) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(5)));

    let mut reader = BufReader::new(match stream.try_clone() {
        Ok(s) => s,
        Err(_) => return,
    });

    let mut request_line = String::new();
    if reader.read_line(&mut request_line).unwrap_or(0) == 0 {
        return;
    }
    let parts: Vec<&str> = request_line.trim_end().split_whitespace().collect();
    if parts.len() < 2 {
        write_json_response(&mut stream, 400, r#"{"ok":false,"error":"Malformed HTTP request"}"#);
        return;
    }
    let method = parts[0].to_uppercase();
    let raw_target = parts[1];
    let (path, query) = match raw_target.split_once('?') {
        Some((p, q)) => (p.to_string(), q.to_string()),
        None => (raw_target.to_string(), String::new()),
    };

    let mut content_length: usize = 0;
    loop {
        let mut header_line = String::new();
        if reader.read_line(&mut header_line).unwrap_or(0) == 0 {
            break;
        }
        let trimmed = header_line.trim();
        if trimmed.is_empty() {
            break;
        }
        if let Some((name, value)) = trimmed.split_once(':') {
            if name.trim().eq_ignore_ascii_case("content-length") {
                content_length = value.trim().parse::<usize>().unwrap_or(0);
            }
        }
    }

    let mut body = String::new();
    if content_length > 0 && content_length <= 2 * 1024 * 1024 {
        let mut buf = vec![0u8; content_length];
        if reader.read_exact(&mut buf).is_ok() {
            body = String::from_utf8_lossy(&buf).to_string();
        }
    }

    if method == "OPTIONS" {
        write_json_response(&mut stream, 200, "{}");
        return;
    }

    if method == "GET" && path == "/health" {
        let state = app.state::<AgentTestState>();
        let ready = state.webview_ready.load(Ordering::SeqCst);
        let version = app.package_info().version.to_string();
        let payload = serde_json::json!({
            "ok": true,
            "agentTest": true,
            "app": "ScriptureFlow",
            "version": version,
            "port": port,
            "webviewReady": ready
        });
        write_json_response(&mut stream, 200, &payload.to_string());
        return;
    }

    let Some(window) = app.get_webview_window("main") else {
        write_json_response(
            &mut stream,
            503,
            r#"{"ok":false,"error":"Main webview window not available"}"#,
        );
        return;
    };

    let state = app.state::<AgentTestState>();
    let req_num = state.next_id.fetch_add(1, Ordering::SeqCst);
    let request_id = format!("req_{req_num}");
    let (tx, rx) = mpsc::channel::<String>();

    {
        let mut map = state.pending.lock().unwrap();
        map.insert(request_id.clone(), tx);
    }

    let req_json = serde_json::json!({
        "requestId": request_id,
        "method": method,
        "path": path,
        "query": query,
        "body": body,
    });
    let js = format!(
        "if (window.__SCRIPTUREFLOW_HANDLE_AGENT_REQUEST__) {{ window.__SCRIPTUREFLOW_HANDLE_AGENT_REQUEST__({req_json}); }} else {{ window.__TAURI_INTERNALS__.invoke('agent_test_reply', {{ requestId: {:?}, payload: JSON.stringify({{ ok: false, status: 503, error: 'Agent bridge not yet initialized in React' }}) }}); }}",
        request_id
    );

    if let Err(e) = window.eval(&js) {
        let mut map = state.pending.lock().unwrap();
        map.remove(&request_id);
        let err = serde_json::json!({
            "ok": false,
            "error": format!("Failed to eval in webview: {e}")
        });
        write_json_response(&mut stream, 500, &err.to_string());
        return;
    }

    match rx.recv_timeout(Duration::from_secs(10)) {
        Ok(reply_json) => {
            let status = serde_json::from_str::<serde_json::Value>(&reply_json)
                .ok()
                .and_then(|v| v.get("status").and_then(|s| s.as_u64()))
                .map(|s| s as u16)
                .unwrap_or(200);
            write_json_response(&mut stream, status, &reply_json);
        }
        Err(_) => {
            let mut map = state.pending.lock().unwrap();
            map.remove(&request_id);
            write_json_response(
                &mut stream,
                504,
                r#"{"ok":false,"error":"Timed out waiting for webview reply"}"#,
            );
        }
    }
}

fn write_json_response(stream: &mut TcpStream, status: u16, json_body: &str) {
    let reason = match status {
        200 => "OK",
        400 => "Bad Request",
        404 => "Not Found",
        500 => "Internal Server Error",
        503 => "Service Unavailable",
        504 => "Gateway Timeout",
        _ => "OK",
    };
    let bytes = json_body.as_bytes();
    let header = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: application/json; charset=utf-8\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        bytes.len()
    );
    let _ = stream.write_all(header.as_bytes());
    let _ = stream.write_all(bytes);
    let _ = stream.flush();
}
