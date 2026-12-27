//! Android only: opens the system contact list and returns the name of the one contact the person picked.
//! The app has no READ_CONTACTS permission, so it can never read the rest of the address book.

use tauri::{
    plugin::{Builder, TauriPlugin},
    Runtime,
};

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("contatos")
        .setup(|_app, _api| {
            // O comando "pick" é atendido direto pelo Kotlin (android/src/main/java/ContatosPlugin.kt).
            #[cfg(target_os = "android")]
            _api.register_android_plugin("app.studyquest.contatos", "ContatosPlugin")?;
            Ok(())
        })
        .build()
}
