mod ai;
mod db;
mod mobile_update;
mod secrets;
mod secure_screen;

use serde_json::{Map, Value};
use std::fs;
use tauri::{Manager, State};

#[tauri::command]
fn db_execute(db: State<'_, db::Db>, sql: String, params: Vec<Value>) -> Result<usize, String> {
    db.execute(&sql, &params)
}

#[tauri::command]
fn db_select(db: State<'_, db::Db>, sql: String, params: Vec<Value>) -> Result<Vec<Map<String, Value>>, String> {
    db.select(&sql, &params)
}

#[tauri::command]
fn db_batch(db: State<'_, db::Db>, statements: Vec<db::Stmt>) -> Result<(), String> {
    db.batch(&statements)?;
    db.maybe_daily_backup();
    Ok(())
}

#[tauri::command]
fn db_info(db: State<'_, db::Db>) -> db::DbInfo {
    db.info()
}

#[tauri::command]
fn db_backup_now(db: State<'_, db::Db>) -> Result<String, String> {
    let dir = db.path.parent().map(|p| p.join("backups")).ok_or("no data dir")?;
    let target = dir.join(format!("study-quest-{}-manual.sqlite", chrono::Local::now().format("%Y-%m-%d-%H%M%S")));
    db.backup_to(&target).map(|p| p.to_string_lossy().into_owned())
}

/// Writes an exported file (JSON backup) to the user's Downloads folder; returns its path.
#[tauri::command]
fn save_export(app: tauri::AppHandle, file_name: String, contents: String) -> Result<String, String> {
    let safe: String = file_name.chars().filter(|c| c.is_ascii_alphanumeric() || "-_.".contains(*c)).collect();
    if safe.is_empty() || !(safe.ends_with(".json") || safe.ends_with(".csv")) || safe.starts_with('.') {
        return Err("nome de arquivo inválido".into());
    }
    let dir = app.path().download_dir().or_else(|_| app.path().document_dir()).map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(export_err)?;
    let target = dir.join(&safe);
    fs::write(&target, contents).map_err(export_err)?;
    Ok(target.to_string_lossy().into_owned())
}

/// No Mac, gravar em Downloads pede permissão ao sistema; se ela foi negada, diz onde liberar.
fn export_err(e: std::io::Error) -> String {
    if e.kind() == std::io::ErrorKind::PermissionDenied {
        if cfg!(target_os = "macos") {
            return "Sem permissão para salvar na pasta Downloads. Libere em Ajustes do Sistema → Privacidade e Segurança → Arquivos e Pastas → Study Quest.".into();
        }
        return "Sem permissão para salvar na pasta Downloads.".into();
    }
    e.to_string()
}

#[tauri::command]
fn ai_secret_set(provider_id: String, kind: String, api_key: String, base_url: Option<String>) -> Result<(), ai::AiErr> {
    ai::secret_set(&provider_id, &kind, &api_key, base_url)
}

#[tauri::command]
fn ai_secret_status(provider_id: String) -> Result<ai::SecretStatus, ai::AiErr> {
    ai::secret_status(&provider_id)
}

#[tauri::command]
fn ai_secret_delete(provider_id: String) -> Result<(), ai::AiErr> {
    ai::secret_delete(&provider_id)
}

#[tauri::command]
async fn ai_chat(target: ai::Target, request: ai::Request) -> Result<ai::Response, ai::AiErr> {
    ai::chat(target, request).await
}

#[tauri::command]
async fn ai_list_models(query: ai::ModelQuery) -> Result<Vec<String>, ai::AiErr> {
    ai::list_models(query).await
}

/// Android: newer APK published? (see mobile_update.rs)
#[tauri::command]
async fn mobile_update_check(app: tauri::AppHandle) -> Result<Option<mobile_update::Manifest>, String> {
    let current = app.package_info().version.to_string();
    mobile_update::check(&current).await
}

/// Android: no print/gravação de tela durante atividade do professor (see secure_screen.rs).
#[tauri::command]
fn set_secure_screen(window: tauri::WebviewWindow, on: bool) -> Result<(), String> {
    secure_screen::set(&window, on)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().plugin(tauri_plugin_opener::init()).plugin(tauri_plugin_notification::init());
    // Atualização automática só no desktop (no Android o APK é instalado à mão).
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build()).plugin(tauri_plugin_process::init());
    // Escolher um contato para achar um amigo (só no Android).
    #[cfg(target_os = "android")]
    let builder = builder.plugin(tauri_plugin_contatos::init());
    builder
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            secrets::init(dir.clone());
            let db = db::Db::open(&dir).map_err(|e| format!("Não foi possível abrir o banco de dados em {}: {e}", dir.display()))?;
            app.manage(db);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            db_execute,
            db_select,
            db_batch,
            db_info,
            db_backup_now,
            save_export,
            mobile_update_check,
            ai_secret_set,
            ai_secret_status,
            ai_secret_delete,
            ai_chat,
            ai_list_models,
            set_secure_screen
        ])
        .run(tauri::generate_context!())
        .expect("error while running Study Quest");
}
