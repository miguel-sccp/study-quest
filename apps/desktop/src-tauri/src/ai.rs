//! AI provider calls. API keys live in the operating system's credential store
//! (Windows Credential Manager / macOS Keychain / Secret Service on Linux) together with
//! the endpoint they were entered for, and never cross into the web view: the frontend
//! only says which provider to use.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::Duration;

use crate::secrets::{self, SecretErr};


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

fn entry(provider_id: &str) -> Result<String, AiErr> {
    if provider_id.is_empty() || provider_id.len() > 80 || !provider_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-') {
        return Err(err("bad_request", "Identificador de provedor inválido."));
    }
    Ok(format!("ai:{provider_id}"))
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
    secrets::set(&entry(provider_id)?, &data).map_err(|e| match e {
        SecretErr::Other(e) => err("not_available", format!("Não foi possível guardar a chave no cofre do sistema: {e}")),
        SecretErr::NoEntry => err("not_available", "Não foi possível guardar a chave."),
    })
}

fn load(provider_id: &str) -> Result<StoredSecret, AiErr> {
    match secrets::get(&entry(provider_id)?) {
        Ok(s) => serde_json::from_str(&s).map_err(|_| err("no_key", "Chave armazenada em formato inesperado; cadastre-a novamente.")),
        Err(SecretErr::NoEntry) => Err(err("no_key", "Nenhuma chave cadastrada para este provedor.")),
        Err(SecretErr::Other(e)) => Err(err("not_available", format!("Cofre de senhas do sistema indisponível: {e}"))),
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
    match secrets::delete(&entry(provider_id)?) {
        Ok(()) | Err(SecretErr::NoEntry) => Ok(()),
        Err(SecretErr::Other(e)) => Err(err("not_available", e)),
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

/// Ollama's default context (4k tokens on most PCs) silently cuts long prompts and answers, which
/// breaks lesson generation; ask for a window that fits this request (prompt + answer).
fn ollama_ctx(req: &Request) -> u32 {
    let chars: usize = req.system.as_deref().map_or(0, str::len) + req.messages.iter().map(|m| m.content.len()).sum::<usize>();
    let need = (chars / 3) as u32 + req.max_tokens + 512;
    need.div_ceil(2048).saturating_mul(2048).clamp(4096, 32768)
}

/// Ollama's own API lives at the server root; the saved address may end in the OpenAI-style `/v1`.
fn ollama_host(base: &str) -> String {
    base.trim_end_matches('/').trim_end_matches("/v1").to_string()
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
        "ollama" => {
            let mut msgs: Vec<Value> = Vec::new();
            if let Some(s) = &req.system {
                msgs.push(json!({ "role": "system", "content": s }));
            }
            msgs.extend(req.messages.iter().map(|m| json!({ "role": m.role, "content": m.content })));
            let mut b = json!({
                "model": model,
                "messages": msgs,
                "stream": false,
                // Keep the model in memory between lessons: loading it again takes a while on most PCs.
                "keep_alive": "30m",
                "options": { "temperature": temperature, "num_predict": req.max_tokens, "num_ctx": ollama_ctx(req) },
            });
            if req.json {
                b["format"] = json!("json");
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
            // gpt-oss reasons before answering; on Groq "low" keeps that short so the answer fits the token limit.
            if kind == "groq" && model.contains("gpt-oss") {
                b["reasoning_effort"] = json!("low");
            }
            b
        }
    }
}

const TRUNCATED: &str = "A resposta da IA foi cortada no meio (limite de tokens ou de contexto do modelo). Tente de novo ou use um modelo maior.";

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
        "ollama" => {
            if v["done_reason"].as_str() == Some("length") {
                return Err(err("invalid_response", TRUNCATED));
            }
            (v.pointer("/message/content").and_then(Value::as_str).unwrap_or_default().to_string(), n("/prompt_eval_count"), n("/eval_count"))
        }
        _ => {
            if v.pointer("/choices/0/finish_reason").and_then(Value::as_str) == Some("length") {
                return Err(err("invalid_response", TRUNCATED));
            }
            (
            v.pointer("/choices/0/message/content").and_then(Value::as_str).unwrap_or_default().to_string(),
            n("/usage/prompt_tokens"),
            n("/usage/completion_tokens"),
            )
        }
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

/// Full cause chain of a transport error ("error sending request" alone says nothing).
fn error_chain(e: &dyn std::error::Error) -> String {
    let mut s = e.to_string();
    let mut cur = e.source();
    while let Some(c) = cur {
        s.push_str(": ");
        s.push_str(&c.to_string());
        cur = c.source();
    }
    s
}

fn http_client(local: bool) -> Result<reqwest::Client, AiErr> {
    reqwest::Client::builder()
        // Models running on the student's CPU can take many minutes for a whole lesson.
        .timeout(Duration::from_secs(if local { 1800 } else { 150 }))
        .connect_timeout(Duration::from_secs(15))
        .user_agent("StudyQuest/0.1")
        .build()
        .map_err(|e| err("network", e.to_string()))
}

async fn send(rb: reqwest::RequestBuilder, key: &str, local: bool) -> Result<Value, AiErr> {
    let resp = rb.send().await.map_err(|e| {
        if e.is_timeout() {
            err("timeout", "O provedor demorou demais para responder.")
        } else {
            let hint = if local && e.is_connect() { " Verifique se o Ollama/LM Studio está aberto e se o endereço está certo." } else { "" };
            err("network", format!("Falha de conexão: {}{hint}", redact(&error_chain(&e.without_url()), key)))
        }
    })?;
    let status = resp.status().as_u16();
    let text = resp.text().await.map_err(|e| err("network", format!("Falha de conexão: {}", redact(&error_chain(&e.without_url()), key))))?;
    if !(200..300).contains(&status) {
        let v = serde_json::from_str::<Value>(&text).ok();
        let detail = v
            .as_ref()
            .and_then(|v| v.pointer("/error/message").and_then(Value::as_str).or_else(|| v["error"].as_str()).map(str::to_string))
            .unwrap_or_else(|| text.clone());
        let lower = detail.to_ascii_lowercase();
        let model_gone = status == 404 || (lower.contains("model") && (lower.contains("not found") || lower.contains("does not exist") || lower.contains("decommissioned")));
        let tip = if model_gone { " O modelo escolhido não existe (ou foi desativado) neste provedor: edite o provedor e escolha um modelo da lista." } else { "" };
        return Err(err(classify(status), format!("HTTP {status}: {}{tip}", redact(&detail, key))));
    }
    serde_json::from_str(&text).map_err(|_| err("invalid_response", "Resposta do provedor não é JSON."))
}

async fn chat_with(secret: &StoredSecret, target: &Target, req: &Request) -> Result<Response, AiErr> {
    let key = secret.api_key.clone();
    let client = http_client(is_local(&target.kind))?;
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
        "ollama" => {
            let base = secret.base_url.clone().unwrap_or_else(|| default_base_url(&target.kind).into());
            let rb = client.post(format!("{}/api/chat", ollama_host(&validate_base_url(&base)?)));
            if key.is_empty() { rb } else { rb.bearer_auth(&key) }
        }
        "openai" | "lmstudio" => {
            let base = secret.base_url.clone().unwrap_or_else(|| default_base_url(&target.kind).into());
            let rb = client.post(format!("{}/chat/completions", validate_base_url(&base)?));
            if key.is_empty() { rb } else { rb.bearer_auth(&key) }
        }
        _ => return Err(err("bad_request", "Tipo de provedor desconhecido.")),
    };
    let v = send(rb.json(&body), &key, is_local(&target.kind)).await?;
    parse_reply(&target.kind, &target.model, &v)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelQuery {
    #[serde(default)]
    provider_id: Option<String>,
    kind: String,
    #[serde(default)]
    base_url: Option<String>,
    /// Key just typed in the form (not saved yet); otherwise the stored key is used.
    #[serde(default)]
    api_key: Option<String>,
}

/// Models that cannot write lessons (speech, moderation, embeddings, images).
fn is_chat_model(id: &str) -> bool {
    let l = id.to_ascii_lowercase();
    !["whisper", "guard", "tts", "orpheus", "embed", "moderation", "dall-e", "image", "audio", "transcribe", "realtime", "playai", "veo", "imagen", "aqa"].iter().any(|w| l.contains(w))
}

/// Lists the models the provider offers right now, so the student never has to guess a name.
pub async fn list_models(q: ModelQuery) -> Result<Vec<String>, AiErr> {
    let kind = q.kind.as_str();
    let local = is_local(kind);
    let typed = q.api_key.as_deref().map(str::trim).filter(|k| !k.is_empty()).map(str::to_string);
    let wanted_base = q.base_url.as_deref().map(str::trim).filter(|u| !u.is_empty()).map(str::to_string);
    let stored = match q.provider_id.as_deref() {
        Some(id) if typed.is_none() => match load(id) {
            Ok(s) => Some(s),
            Err(e) if e.code == "no_key" || local => None,
            Err(e) => return Err(e),
        },
        _ => None,
    };
    let (key, base) = match (typed, stored) {
        (Some(k), _) => (k, wanted_base.clone()),
        // A stored key is only sent to the address it was saved for.
        (None, Some(s)) if wanted_base.is_none() || wanted_base == s.base_url || !local => (s.api_key, s.base_url.or(wanted_base.clone())),
        _ if local => (String::new(), wanted_base.clone()),
        _ => return Err(err("no_key", "Informe a chave de API para ver os modelos disponíveis.")),
    };
    let base = || validate_base_url(base.as_deref().unwrap_or(default_base_url(kind)));
    let client = http_client(false)?;
    let auth = |rb: reqwest::RequestBuilder| if key.is_empty() { rb } else { rb.bearer_auth(&key) };
    let (v, list_ptr, field) = match kind {
        "groq" => (send(auth(client.get(format!("{GROQ_URL}/models"))), &key, false).await?, "/data", "id"),
        "openai" | "lmstudio" => (send(auth(client.get(format!("{}/models", base()?))), &key, local).await?, "/data", "id"),
        "ollama" => (send(auth(client.get(format!("{}/api/tags", ollama_host(&base()?)))), &key, true).await?, "/models", "name"),
        "anthropic" => (
            send(client.get("https://api.anthropic.com/v1/models?limit=100").header("x-api-key", &key).header("anthropic-version", "2023-06-01"), &key, false).await?,
            "/data",
            "id",
        ),
        "gemini" => (send(client.get("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000").header("x-goog-api-key", &key), &key, false).await?, "/models", "name"),
        _ => return Err(err("bad_request", "Tipo de provedor desconhecido.")),
    };
    let mut out: Vec<String> = Vec::new();
    for m in v.pointer(list_ptr).and_then(Value::as_array).into_iter().flatten() {
        if kind == "gemini" {
            let gen = m["supportedGenerationMethods"].as_array().is_some_and(|a| a.iter().any(|x| x.as_str() == Some("generateContent")));
            if !gen {
                continue;
            }
        }
        let Some(id) = m[field].as_str() else { continue };
        let id = id.trim_start_matches("models/");
        if is_chat_model(id) && validate_model(id).is_ok() && !out.iter().any(|x| x == id) {
            out.push(id.to_string());
        }
        if out.len() >= 300 {
            break;
        }
    }
    Ok(out)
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
        let b = build_body("ollama", "m", &Request { json: true, ..sample_req() });
        assert_eq!((b["format"].as_str(), b["stream"].as_bool()), (Some("json"), Some(false)));
        assert_eq!(b["options"]["num_ctx"], 4096);
        let long = Request { messages: vec![Message { role: "user".into(), content: "x".repeat(14_000) }], max_tokens: 6000, ..sample_req() };
        assert_eq!(ollama_ctx(&long), 12288);
        assert_eq!(ollama_host("http://localhost:11434/v1/"), "http://localhost:11434");
        assert!(secret_set("p", "groq", "curta", None).is_err());
        assert!(secret_set("p", "ollama", "", Some("http://example.com".into())).is_err());
    }

    #[test]
    fn ollama_uses_native_api_with_large_context() {
        let (url, h) = mock_server(200, r#"{"model":"qwen2.5:7b","message":{"role":"assistant","content":"{}"},"done_reason":"stop","prompt_eval_count":9,"eval_count":2}"#);
        let target = Target { provider_id: "test-ollama-nokey".into(), kind: "ollama".into(), model: "qwen2.5:7b".into(), base_url: Some(url) };
        let req = Request { json: true, max_tokens: 6000, ..sample_req() };
        let r = tauri::async_runtime::block_on(chat(target, req)).unwrap();
        assert_eq!((r.text.as_str(), r.tokens_in, r.tokens_out), ("{}", 9, 2));
        let raw = h.join().unwrap();
        assert!(raw.starts_with("POST /api/chat "), "{raw}");
        assert!(raw.contains(r#""num_ctx":8192"#) && raw.contains(r#""format":"json""#), "{raw}");
    }

    #[test]
    fn truncated_answers_are_reported() {
        let e = parse_reply("ollama", "m", &json!({"message":{"content":"{\"sections\":["},"done_reason":"length"})).unwrap_err();
        assert!(e.message.contains("cortada"));
        let e = parse_reply("groq", "m", &json!({"choices":[{"message":{"content":"{"},"finish_reason":"length"}]})).unwrap_err();
        assert_eq!(e.code, "invalid_response");
    }

    #[test]
    fn missing_model_error_says_what_to_do() {
        let (url, h) = mock_server(404, r#"{"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it."}}"#);
        let secret = StoredSecret { api_key: "gsk_test_1234567890".into(), base_url: Some(url) };
        let target = Target { provider_id: "p1".into(), kind: "openai".into(), model: "llama-3.3-70b-versatile".into(), base_url: None };
        let e = tauri::async_runtime::block_on(chat_with(&secret, &target, &sample_req())).unwrap_err();
        h.join().unwrap();
        assert!(e.message.contains("escolha um modelo da lista"), "{}", e.message);
    }

    #[test]
    fn lists_local_models() {
        let (url, h) = mock_server(200, r#"{"models":[{"name":"qwen2.5:7b"},{"name":"nomic-embed-text:latest"},{"name":"llama3.1:8b"}]}"#);
        let q = ModelQuery { provider_id: Some("test-ollama-list".into()), kind: "ollama".into(), base_url: Some(url), api_key: None };
        let list = tauri::async_runtime::block_on(list_models(q)).unwrap();
        assert_eq!(list, vec!["qwen2.5:7b", "llama3.1:8b"]);
        assert!(h.join().unwrap().starts_with("GET /api/tags "));
        let (url, h) = mock_server(200, r#"{"data":[{"id":"openai/gpt-oss-120b"},{"id":"whisper-large-v3"}]}"#);
        let q = ModelQuery { provider_id: None, kind: "lmstudio".into(), base_url: Some(url), api_key: None };
        assert_eq!(tauri::async_runtime::block_on(list_models(q)).unwrap(), vec!["openai/gpt-oss-120b"]);
        assert!(h.join().unwrap().starts_with("GET /v1/models "));
    }

    #[test]
    fn groq_gpt_oss_uses_low_reasoning() {
        assert_eq!(build_body("groq", "openai/gpt-oss-120b", &sample_req())["reasoning_effort"], "low");
        assert!(build_body("groq", "llama-3.1-8b-instant", &sample_req()).get("reasoning_effort").is_none());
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
