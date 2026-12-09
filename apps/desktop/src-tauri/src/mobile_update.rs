//! Android: there is no self-updater (only the Play Store installs silently). The app reads
//! android.json from the public releases repository and, when a newer version exists, offers
//! to download the APK; Android's installer then asks for one tap on "Update", keeping all data
//! (the APK is always signed with the same key).

use serde::{Deserialize, Serialize};
use std::time::Duration;

pub const MANIFEST_URL: &str = "https://github.com/miguel-sccp/study-quest-releases/releases/latest/download/android.json";
const RELEASES_PREFIX: &str = "https://github.com/miguel-sccp/study-quest-releases/releases/download/";

#[derive(Deserialize, Serialize, Clone, Debug, PartialEq)]
pub struct Manifest {
    pub version: String,
    pub url: String,
    #[serde(default)]
    pub notes: String,
}

/// "0.1.42" -> [0, 1, 42]; anything unparsable counts as 0.
fn parts(v: &str) -> Vec<u64> {
    v.trim().trim_start_matches('v').split('.').map(|p| p.parse().unwrap_or(0)).collect()
}

pub fn is_newer(candidate: &str, current: &str) -> bool {
    let (a, b) = (parts(candidate), parts(current));
    for i in 0..a.len().max(b.len()) {
        let (x, y) = (a.get(i).copied().unwrap_or(0), b.get(i).copied().unwrap_or(0));
        if x != y {
            return x > y;
        }
    }
    false
}

/// Only APKs published in the releases repository are offered.
pub fn validate(m: Manifest) -> Result<Manifest, String> {
    if !m.url.starts_with(RELEASES_PREFIX) || !m.url.ends_with(".apk") || m.url.contains("..") || m.url.len() > 300 {
        return Err("endereço de atualização inesperado".into());
    }
    if m.version.is_empty() || m.version.len() > 30 || !m.version.chars().all(|c| c.is_ascii_digit() || c == '.') {
        return Err("versão inválida".into());
    }
    Ok(Manifest { notes: m.notes.chars().take(500).collect(), ..m })
}

pub async fn check(current: &str) -> Result<Option<Manifest>, String> {
    let client = reqwest::Client::builder().timeout(Duration::from_secs(20)).build().map_err(|e| e.to_string())?;
    let res = client.get(MANIFEST_URL).send().await.map_err(|e| format!("sem conexão ({e})"))?;
    if res.status().as_u16() == 404 {
        return Ok(None); // nenhuma versão Android publicada ainda
    }
    if !res.status().is_success() {
        return Err(format!("servidor respondeu {}", res.status()));
    }
    let m: Manifest = res.json().await.map_err(|e| format!("resposta inválida ({e})"))?;
    let m = validate(m)?;
    Ok(if is_newer(&m.version, current) { Some(m) } else { None })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_versions() {
        assert!(is_newer("0.1.43", "0.1.42"));
        assert!(is_newer("0.2.0", "0.1.99"));
        assert!(is_newer("1.0", "0.9.9"));
        assert!(!is_newer("0.1.42", "0.1.42"));
        assert!(!is_newer("0.1.9", "0.1.10"));
    }

    #[test]
    fn only_accepts_apks_from_the_releases_repo() {
        let ok = Manifest { version: "0.1.5".into(), url: format!("{RELEASES_PREFIX}v0.1.5/StudyQuest-0.1.5.apk"), notes: String::new() };
        assert!(validate(ok.clone()).is_ok());
        assert!(validate(Manifest { url: "https://evil.example/x.apk".into(), ..ok.clone() }).is_err());
        assert!(validate(Manifest { url: format!("{RELEASES_PREFIX}v1/x.exe"), ..ok.clone() }).is_err());
        assert!(validate(Manifest { version: "1.0; rm".into(), ..ok }).is_err());
    }
}
