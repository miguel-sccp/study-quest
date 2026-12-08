//! AI provider calls. API keys live in the operating system's credential store
//! (Windows Credential Manager / macOS Keychain / Secret Service on Linux) together with
//! the endpoint they were entered for, and never cross into the web view: the frontend
//! only says which provider to use.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::Duration;

const SERVICE: &str = "study-quest";

#[derive(Serialize, Deserialize)]
struct StoredSecret {
    api_key: String,
    base_url: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AiErr {
    pub code: &'static str,
    pub message: String,
}

fn err(code: &'static str, message: impl Into<String>) -> AiErr {
    AiErr { code, message: message.into() }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Target {
    provider_id: String,
    kind: String,
    model: String,
    /// Address of a local server (Ollama, LM Studio), used only when no key is stored for it.
    #[serde(default)]
    base_url: Option<String>,
}

const GROQ_URL: &str = "https://api.groq.com/openai/v1";

/// Model servers on the student's own computer: the key is optional.
fn is_local(kind: &str) -> bool {
    matches!(kind, "ollama" | "lmstudio")
}

fn default_base_url(kind: &str) -> &'static str {
    match kind {
        "ollama" => "http://localhost:11434/v1",
        "lmstudio" => "http://localhost:1234/v1",
        "groq" => GROQ_URL,
        _ => "https://api.openai.com/v1",
    }
}

#[derive(Deserialize)]
pub struct Message {
    role: String,
    content: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Request {
    system: Option<String>,
    messages: Vec<Message>,
    max_tokens: u32,
    temperature: Option<f32>,
    #[serde(default)]
    json: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Response {
    text: String,
    tokens_in: u64,
    tokens_out: u64,
    model: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SecretStatus {
    has_key: bool,
    base_url: Option<String>,
}

fn entry(provider_id: &str) -> Result<keyring::Entry, AiErr> {
    if provider_id.is_empty() || provider_id.len() > 80 || !provider_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-') {
        return Err(err("bad_request", "Identificador de provedor inválido."));
    }
    keyring::Entry::new(SERVICE, &format!("ai:{provider_id}")).map_err(|e| err("not_available", format!("Cofre de senhas do sistema indisponível: {e}")))
}

/// Only HTTPS endpoints, or plain HTTP on this machine (local model servers).
pub fn validate_base_url(url: &str) -> Result<String, AiErr> {
    let u = url.trim().trim_end_matches('/');
    let local = ["http://localhost", "http://127.0.0.1", "http://[::1]"].iter().any(|p| u == *p || u.starts_with(&format!("{p}:")) || u.starts_with(&format!("{p}/")));
    if !(u.starts_with("https://") || local) || u.len() > 300 || u.contains(char::is_whitespace) || u.contains('@') {
        return Err(err("bad_request", "Use um endereço https:// (ou http://localhost para servidores locais)."));
    }
    Ok(u.to_string())
}

fn validate_model(m: &str) -> Result<(), AiErr> {
    if m.is_empty() || m.len() > 120 || !m.chars().all(|c| c.is_ascii_alphanumeric() || "._:-/".contains(c)) || m.contains("..") {
        return Err(err("bad_request", "Nome de modelo inválido."));
    }
    Ok(())
}

pub fn secret_set(provider_id: &str, kind: &str, api_key: &str, base_url: Option<String>) -> Result<(), AiErr> {
    let key = api_key.trim();
    let optional = is_local(kind) && key.is_empty();
    if !optional && (key.len() < 8 || key.len() > 400 || key.contains(char::is_whitespace)) {
        return Err(err("bad_request", "Chave de API com formato inválido."));
    }
    let base_url = match kind {
        "openai" | "ollama" | "lmstudio" => Some(validate_base_url(base_url.as_deref().unwrap_or(default_base_url(kind)))?),
        // Groq's address is fixed: its key is never sent anywhere else.
        "groq" => Some(GROQ_URL.to_string()),
        "anthropic" | "gemini" => None,
        _ => return Err(err("bad_request", "Tipo de provedor desconhecido.")),
    };
    let data = serde_json::to_string(&StoredSecret { api_key: key.to_string(), base_url }).map_err(|e| err("bad_request", e.to_string()))?;
    entry(provider_id)?.set_password(&data).map_err(|e| err("not_available", format!("Não foi possível guardar a chave no cofre do sistema: {e}")))
}

fn load(provider_id: &str) -> Result<StoredSecret, AiErr> {
    match entry(provider_id)?.get_password() {
        Ok(s) => serde_json::from_str(&s).map_err(|_| err("no_key", "Chave armazenada em formato inesperado; cadastre-a novamente.")),
        Err(keyring::Error::NoEntry) => Err(err("no_key", "Nenhuma chave cadastrada para este provedor.")),
        Err(e) => Err(err("not_available", format!("Cofre de senhas do sistema indisponível: {e}"))),
    }
}

pub fn secret_status(provider_id: &str) -> Result<SecretStatus, AiErr> {
    match load(provider_id) {
        Ok(s) => Ok(SecretStatus { has_key: true, base_url: s.base_url }),
        Err(e) if e.code == "no_key" => Ok(SecretStatus { has_key: false, base_url: None }),
        Err(e) => Err(e),
    }
}

pub fn secret_delete(provider_id: &str) -> Result<(), AiErr> {
    match entry(provider_id)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(err("not_available", e.to_string())),
    }
}

/// Provider error text can echo request details; never let the key through.
fn redact(s: &str, key: &str) -> String {
    let mut out: String = s.chars().take(400).collect();
    if key.len() >= 8 {
        out = out.replace(key, "***");
    }
    out
}

fn classify(status: u16) -> &'static str {
    match status {
        401 | 403 => "auth",
        429 => "rate_limit",
        408 => "timeout",
        400 | 404 | 422 => "bad_request",
        s if s >= 500 => "server",
        _ => "bad_request",
    }
}

fn build_body(kind: &str, model: &str, req: &Request) -> Value {
    let temperature = req.temperature.unwrap_or(0.4);
    match kind {
        "anthropic" => {
            let msgs: Vec<Value> = req.messages.iter().map(|m| json!({ "role": m.role, "content": m.content })).collect();
            let mut b = json!({ "model": model, "max_tokens": req.max_tokens, "temperature": temperature, "messages": msgs });
            if let Some(s) = &req.system {
                b["system"] = json!(s);
            }
            b
        }
        "gemini" => {
            let contents: Vec<Value> = req
                .messages
                .iter()
                .map(|m| json!({ "role": if m.role == "assistant" { "model" } else { "user" }, "parts": [{ "text": m.content }] }))
                .collect();
            let mut cfg = json!({ "temperature": temperature, "maxOutputTokens": req.max_tokens });
            if req.json {
                cfg["responseMimeType"] = json!("application/json");
            }
            let mut b = json!({ "contents": contents, "generationConfig": cfg });
            if let Some(s) = &req.system {
                b["systemInstruction"] = json!({ "parts": [{ "text": s }] });
            }
            b
        }
        _ => {
            let mut msgs: Vec<Value> = Vec::new();
            if let Some(s) = &req.system {
                msgs.push(json!({ "role": "system", "content": s }));
            }
            msgs.extend(req.messages.iter().map(|m| json!({ "role": m.role, "content": m.content })));
            let mut b = json!({ "model": model, "messages": msgs, "max_tokens": req.max_tokens, "temperature": temperature });
            // LM Studio accepts only `json_schema` here and rejects `json_object`; the prompt already asks for JSON.
            if req.json && kind != "lmstudio" {
                b["response_format"] = json!({ "type": "json_object" });
            }
            b
        }
    }
}

fn parse_reply(kind: &str, model: &str, v: &Value) -> Result<Response, AiErr> {
    let n = |p: &str| v.pointer(p).and_then(Value::as_u64).unwrap_or(0);
    let (text, tin, tout) = match kind {
        "anthropic" => {
            let t: String = v["content"].as_array().map(|a| a.iter().filter_map(|b| b["text"].as_str()).collect::<Vec<_>>().join("")).unwrap_or_default();
            (t, n("/usage/input_tokens"), n("/usage/output_tokens"))
        }
        "gemini" => {
            let t: String = v
                .pointer("/candidates/0/content/parts")
                .and_then(Value::as_array)
                .map(|a| a.iter().filter_map(|p| p["text"].as_str()).collect::<Vec<_>>().join(""))
                .unwrap_or_default();
            (t, n("/usageMetadata/promptTokenCount"), n("/usageMetadata/candidatesTokenCount"))
        }
        _ => (
            v.pointer("/choices/0/message/content").and_then(Value::as_str).unwrap_or_default().to_string(),
            n("/usage/prompt_tokens"),
            n("/usage/completion_tokens"),
        ),
    };
    if text.trim().is_empty() {
        return Err(err("invalid_response", "O provedor devolveu uma resposta vazia (talvez bloqueada por filtro de conteúdo ou limite de tokens)."));
    }
    let model = v["model"].as_str().or_else(|| v["modelVersion"].as_str()).unwrap_or(model).to_string();
    Ok(Response { text, tokens_in: tin, tokens_out: tout, model })
}

pub async fn chat(target: Target, req: Request) -> Result<Response, AiErr> {
    validate_model(&target.model)?;
    if req.max_tokens == 0 || req.max_tokens > 32_000 {
        return Err(err("bad_request", "Limite de tokens inválido."));
    }
    let secret = match load(&target.provider_id) {
        Ok(s) => s,
        // A local server without a key needs nothing from the credential store (which may not exist on some Linux desktops).
        Err(_) if is_local(&target.kind) => StoredSecret { api_key: String::new(), base_url: target.base_url.clone() },
        Err(e) => return Err(e),
    };
    chat_with(&secret, &target, &req).await
}

async fn chat_with(secret: &StoredSecret, target: &Target, req: &Request) -> Result<Response, AiErr> {
    let key = secret.api_key.clone();
    let client = reqwest::Client::builder()
        // Models running on the student's CPU can take minutes for a whole lesson.
        .timeout(Duration::from_secs(if is_local(&target.kind) { 900 } else { 150 }))
        .connect_timeout(Duration::from_secs(15))
        .user_agent("StudyQuest/0.1")
        .build()
        .map_err(|e| err("network", e.to_string()))?;
    let body = build_body(&target.kind, &target.model, req);
    let rb = match target.kind.as_str() {
        "anthropic" => client.post("https://api.anthropic.com/v1/messages").header("x-api-key", &key).header("anthropic-version", "2023-06-01"),
        "gemini" => {
            let m = target.model.trim_start_matches("models/");
            if m.contains('/') {
                return Err(err("bad_request", "Nome de modelo inválido."));
            }
            client.post(format!("https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent")).header("x-goog-api-key", &key)
        }
        "groq" => client.post(format!("{GROQ_URL}/chat/completions")).bearer_auth(&key),
        "openai" | "ollama" | "lmstudio" => {
            let base = secret.base_url.clone().unwrap_or_else(|| default_base_url(&target.kind).into());
            let rb = client.post(format!("{}/chat/completions", validate_base_url(&base)?));
            if key.is_empty() { rb } else { rb.bearer_auth(&key) }
        }
        _ => return Err(err("bad_request", "Tipo de provedor desconhecido.")),
    };
    let resp = rb.json(&body).send().await.map_err(|e| {
        if e.is_timeout() {
            err("timeout", "O provedor demorou demais para responder.")
        } else {
            err("network", format!("Falha de conexão: {}", redact(&e.without_url().to_string(), &key)))
        }
    })?;
    let status = resp.status().as_u16();
    let text = resp.text().await.map_err(|e| err("network", redact(&e.to_string(), &key)))?;
    if !(200..300).contains(&status) {
        let detail = serde_json::from_str::<Value>(&text)
            .ok()
            .and_then(|v| v.pointer("/error/message").and_then(Value::as_str).map(str::to_string))
            .unwrap_or_else(|| text.clone());
        return Err(err(classify(status), format!("HTTP {status}: {}", redact(&detail, &key))));
    }
    let v: Value = serde_json::from_str(&text).map_err(|_| err("invalid_response", "Resposta do provedor não é JSON."))?;
    parse_reply(&target.kind, &target.model, &v)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base_url_rules() {
        assert!(validate_base_url("https://api.openai.com/v1/").is_ok());
        assert!(validate_base_url("http://localhost:11434/v1").is_ok());
        assert!(validate_base_url("http://127.0.0.1:8080").is_ok());
        assert!(validate_base_url("http://example.com/v1").is_err());
        assert!(validate_base_url("http://localhost.evil.com").is_err());
        assert!(validate_base_url("https://user:pw@host").is_err());
        assert!(validate_base_url("ftp://x").is_err());
    }

    #[test]
    fn model_names() {
        assert!(validate_model("gpt-4o-mini").is_ok());
        assert!(validate_model("models/gemini-2.0-flash").is_ok());
        assert!(validate_model("../../x").is_err());
        assert!(validate_model("a b").is_err());
    }

    /// Minimal HTTP server answering one request with `status` and `body`; returns its URL and
    /// a handle yielding the raw request it received.
    fn mock_server(status: u16, body: &'static str) -> (String, std::thread::JoinHandle<String>) {
        use std::io::{Read, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://127.0.0.1:{}/v1", listener.local_addr().unwrap().port());
        let h = std::thread::spawn(move || {
            let (mut s, _) = listener.accept().unwrap();
            let mut buf = vec![0u8; 65536];
            let mut req = String::new();
            loop {
                let n = s.read(&mut buf).unwrap();
                req.push_str(&String::from_utf8_lossy(&buf[..n]));
                if let Some(i) = req.find("\r\n\r\n") {
                    let len = req[..i].lines().find_map(|l| l.to_ascii_lowercase().strip_prefix("content-length: ").map(|v| v.trim().parse::<usize>().unwrap())).unwrap_or(0);
                    if req.len() >= i + 4 + len {
                        break;
                    }
                }
                if n == 0 {
                    break;
                }
            }
            let resp = format!("HTTP/1.1 {status} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len());
            s.write_all(resp.as_bytes()).unwrap();
            req
        });
        (url, h)
    }

    fn sample_req() -> Request {
        Request { system: Some("sys".into()), messages: vec![Message { role: "user".into(), content: "oi".into() }], max_tokens: 50, temperature: Some(0.0), json: false }
    }

    #[test]
    fn openai_compatible_call_over_http() {
        let (url, h) = mock_server(200, r#"{"model":"local-m","choices":[{"message":{"content":"ok"}}],"usage":{"prompt_tokens":7,"completion_tokens":1}}"#);
        let secret = StoredSecret { api_key: "sk-test-1234567890".into(), base_url: Some(url) };
        let target = Target { provider_id: "p1".into(), kind: "openai".into(), model: "local-m".into(), base_url: None };
        let r = tauri::async_runtime::block_on(chat_with(&secret, &target, &sample_req())).unwrap();
        assert_eq!((r.text.as_str(), r.tokens_in, r.model.as_str()), ("ok", 7, "local-m"));
        let raw = h.join().unwrap();
        assert!(raw.starts_with("POST /v1/chat/completions"));
        assert!(raw.to_ascii_lowercase().contains("authorization: bearer sk-test-1234567890"));
        assert!(raw.contains(r#""role":"system""#));
    }

    #[test]
    fn provider_errors_are_classified_and_key_is_redacted() {
        let (url, h) = mock_server(401, r#"{"error":{"message":"Incorrect API key provided: sk-test-1234567890"}}"#);
        let secret = StoredSecret { api_key: "sk-test-1234567890".into(), base_url: Some(url) };
        let target = Target { provider_id: "p1".into(), kind: "openai".into(), model: "m".into(), base_url: None };
        let e = tauri::async_runtime::block_on(chat_with(&secret, &target, &sample_req())).unwrap_err();
        h.join().unwrap();
        assert_eq!(e.code, "auth");
        assert!(!e.message.contains("sk-test-1234567890"), "{}", e.message);
        let (url, h) = mock_server(429, r#"{"error":{"message":"slow down"}}"#);
        let secret = StoredSecret { api_key: "sk-test-1234567890".into(), base_url: Some(url) };
        assert_eq!(tauri::async_runtime::block_on(chat_with(&secret, &target, &sample_req())).unwrap_err().code, "rate_limit");
        h.join().unwrap();
    }

    #[test]
    fn local_server_without_key_sends_no_authorization() {
        let (url, h) = mock_server(200, r#"{"choices":[{"message":{"content":"{}"}}],"usage":{"prompt_tokens":1,"completion_tokens":1}}"#);
        // No key stored for this provider: the address comes from the app's settings.
        let target = Target { provider_id: "test-local-nokey".into(), kind: "lmstudio".into(), model: "qwen2.5-7b-instruct".into(), base_url: Some(url) };
        let mut req = sample_req();
        req.json = true;
        let r = tauri::async_runtime::block_on(chat(target, req)).unwrap();
        assert_eq!(r.text, "{}");
        let raw = h.join().unwrap();
        assert!(raw.starts_with("POST /v1/chat/completions"));
        assert!(!raw.to_ascii_lowercase().contains("authorization:"), "{raw}");
        assert!(!raw.contains("response_format"), "LM Studio rejects json_object: {raw}");
        // A cloud provider never falls back to an address from the app's settings.
        let t = Target { provider_id: "test-groq-nokey".into(), kind: "groq".into(), model: "m".into(), base_url: Some("http://127.0.0.1:9/v1".into()) };
        assert!(tauri::async_runtime::block_on(chat(t, sample_req())).is_err());
    }

    #[test]
    fn new_kinds_defaults() {
        assert_eq!(default_base_url("ollama"), "http://localhost:11434/v1");
        assert_eq!(default_base_url("lmstudio"), "http://localhost:1234/v1");
        assert!(is_local("ollama") && is_local("lmstudio") && !is_local("groq"));
        assert_eq!(build_body("ollama", "m", &Request { json: true, ..sample_req() })["response_format"]["type"], "json_object");
        assert!(secret_set("p", "groq", "curta", None).is_err());
        assert!(secret_set("p", "ollama", "", Some("http://example.com".into())).is_err());
    }

    #[test]
    fn redaction() {
        assert_eq!(redact("bad key sk-1234567890abc", "sk-1234567890abc"), "bad key ***");
    }

    #[test]
    fn bodies_and_replies() {
        let req = Request { system: Some("S".into()), messages: vec![Message { role: "user".into(), content: "oi".into() }], max_tokens: 10, temperature: None, json: true };
        let o = build_body("openai", "m", &req);
        assert_eq!(o["messages"][0]["role"], "system");
        assert_eq!(o["response_format"]["type"], "json_object");
        let a = build_body("anthropic", "m", &req);
        assert_eq!(a["system"], "S");
        assert_eq!(a["messages"][0]["content"], "oi");
        let g = build_body("gemini", "m", &req);
        assert_eq!(g["systemInstruction"]["parts"][0]["text"], "S");
        assert_eq!(g["generationConfig"]["responseMimeType"], "application/json");

        let r = parse_reply("openai", "m", &json!({"model":"gpt","choices":[{"message":{"content":"ok"}}],"usage":{"prompt_tokens":3,"completion_tokens":1}})).unwrap();
        assert_eq!((r.text.as_str(), r.tokens_in, r.tokens_out), ("ok", 3, 1));
        let r = parse_reply("anthropic", "m", &json!({"content":[{"type":"text","text":"o"},{"type":"text","text":"k"}],"usage":{"input_tokens":5,"output_tokens":2}})).unwrap();
        assert_eq!((r.text.as_str(), r.tokens_in), ("ok", 5));
        let r = parse_reply("gemini", "m", &json!({"candidates":[{"content":{"parts":[{"text":"ok"}]}}],"usageMetadata":{"promptTokenCount":4,"candidatesTokenCount":1}})).unwrap();
        assert_eq!((r.text.as_str(), r.tokens_out), ("ok", 1));
        assert_eq!(parse_reply("gemini", "m", &json!({"candidates":[]})).unwrap_err().code, "invalid_response");
    }
}
