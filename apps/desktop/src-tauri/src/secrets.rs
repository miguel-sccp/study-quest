//! Where AI keys are kept.
//! Desktop: the operating system's password vault (Windows Credential Manager, Keychain, Secret Service).
//! Android/iOS: a file inside the app's private data folder, which no other app can read
//! (there is no system vault reachable from Rust there).

pub enum SecretErr {
    NoEntry,
    Other(String),
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod imp {
    use super::SecretErr;
    /// Same service name as earlier versions, so keys saved before keep working.
    const SERVICE: &str = "study-quest";

    fn entry(name: &str) -> Result<keyring::Entry, SecretErr> {
        keyring::Entry::new(SERVICE, name).map_err(|e| SecretErr::Other(e.to_string()))
    }
    fn map(e: keyring::Error) -> SecretErr {
        match e {
            keyring::Error::NoEntry => SecretErr::NoEntry,
            e => SecretErr::Other(e.to_string()),
        }
    }
    pub fn set(name: &str, value: &str) -> Result<(), SecretErr> {
        entry(name)?.set_password(value).map_err(map)
    }
    pub fn get(name: &str) -> Result<String, SecretErr> {
        entry(name)?.get_password().map_err(map)
    }
    pub fn delete(name: &str) -> Result<(), SecretErr> {
        entry(name)?.delete_credential().map_err(map)
    }
    pub fn init(_dir: std::path::PathBuf) {}
}

#[cfg(any(target_os = "android", target_os = "ios"))]
mod imp {
    use super::SecretErr;
    use std::{fs, path::PathBuf, sync::OnceLock};

    static DIR: OnceLock<PathBuf> = OnceLock::new();

    pub fn init(dir: PathBuf) {
        let _ = DIR.set(dir.join("secrets"));
    }
    fn path(name: &str) -> Result<PathBuf, SecretErr> {
        let dir = DIR.get().ok_or_else(|| SecretErr::Other("pasta do app indisponível".into()))?;
        fs::create_dir_all(dir).map_err(|e| SecretErr::Other(e.to_string()))?;
        let safe: String = name.chars().map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' }).collect();
        Ok(dir.join(format!("{safe}.json")))
    }
    pub fn set(name: &str, value: &str) -> Result<(), SecretErr> {
        let p = path(name)?;
        let tmp = p.with_extension("tmp");
        fs::write(&tmp, value).map_err(|e| SecretErr::Other(e.to_string()))?;
        fs::rename(&tmp, &p).map_err(|e| SecretErr::Other(e.to_string()))
    }
    pub fn get(name: &str) -> Result<String, SecretErr> {
        match fs::read_to_string(path(name)?) {
            Ok(s) => Ok(s),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Err(SecretErr::NoEntry),
            Err(e) => Err(SecretErr::Other(e.to_string())),
        }
    }
    pub fn delete(name: &str) -> Result<(), SecretErr> {
        match fs::remove_file(path(name)?) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Err(SecretErr::NoEntry),
            Err(e) => Err(SecretErr::Other(e.to_string())),
        }
    }
}

pub use imp::{delete, get, init, set};
