//! Android: blocks screenshots and screen recording (FLAG_SECURE) while the student does an activity
//! from the teacher (class exam, lesson of a class track). The web page turns it on and off.
//! On desktop and iOS there is no equivalent, so the command does nothing there.

#[cfg(target_os = "android")]
const FLAG_SECURE: i32 = 0x0000_2000;

/// Sets or clears FLAG_SECURE on the activity's window. Runs on the Android UI thread.
#[cfg(target_os = "android")]
pub fn set(window: &tauri::WebviewWindow, on: bool) -> Result<(), String> {
    use tauri::wry::prelude::jni::objects::JValue;
    window
        .with_webview(move |webview| {
            webview.jni_handle().exec(move |env, activity, _webview| {
                let win = env.call_method(activity, "getWindow", "()Landroid/view/Window;", &[]).and_then(|v| v.l());
                if let Ok(win) = win {
                    let method = if on { "addFlags" } else { "clearFlags" };
                    let _ = env.call_method(&win, method, "(I)V", &[JValue::Int(FLAG_SECURE)]);
                }
                // Never leave a Java exception pending on the UI thread.
                if env.exception_check().unwrap_or(false) {
                    let _ = env.exception_clear();
                }
            });
        })
        .map_err(|e| e.to_string())
}

#[cfg(not(target_os = "android"))]
pub fn set(_window: &tauri::WebviewWindow, _on: bool) -> Result<(), String> {
    Ok(())
}
