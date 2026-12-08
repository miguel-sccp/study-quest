//! Native SQLite storage. The frontend sends parameterised SQL (its own code, never
//! imported content); values travel as JSON. One connection behind a mutex keeps
//! statements serialised, like the browser driver.

use rusqlite::{params_from_iter, types::Value as SqlValue, Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Number, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

const DB_FILE: &str = "study-quest.sqlite";
const BACKUP_DIR: &str = "backups";
const KEEP_BACKUPS: usize = 10;

pub struct Db {
    conn: Mutex<Connection>,
    pub path: PathBuf,
    pub notice: Option<String>,
    /// Day of the last automatic-backup check, so a long-running session still gets one per day.
    backup_day: Mutex<String>,
}

#[derive(Deserialize)]
pub struct Stmt {
    sql: String,
    #[serde(default)]
    params: Vec<Value>,
}

#[derive(Serialize)]
pub struct DbInfo {
    path: String,
    size_bytes: u64,
    backups: Vec<String>,
    notice: Option<String>,
}

fn to_sql(v: &Value) -> SqlValue {
    match v {
        Value::Null => SqlValue::Null,
        Value::Bool(b) => SqlValue::Integer(*b as i64),
        Value::Number(n) => n.as_i64().map(SqlValue::Integer).unwrap_or_else(|| SqlValue::Real(n.as_f64().unwrap_or(0.0))),
        Value::String(s) => SqlValue::Text(s.clone()),
        // Arrays/objects are not used as parameters (JSON columns are sent as strings).
        other => SqlValue::Text(other.to_string()),
    }
}

fn from_sql(v: rusqlite::types::ValueRef) -> Value {
    use rusqlite::types::ValueRef::*;
    match v {
        Null => Value::Null,
        Integer(i) => Value::Number(i.into()),
        Real(f) => Number::from_f64(f).map(Value::Number).unwrap_or(Value::Null),
        Text(t) => Value::String(String::from_utf8_lossy(t).into_owned()),
        Blob(_) => Value::Null,
    }
}

fn configure(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;")
}

fn healthy(conn: &Connection) -> bool {
    conn.query_row("PRAGMA quick_check", [], |r| r.get::<_, String>(0)).map(|s| s == "ok").unwrap_or(false)
}

fn list_backups(dir: &Path) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = fs::read_dir(dir)
        .map(|it| it.filter_map(|e| e.ok().map(|e| e.path())).filter(|p| p.extension().is_some_and(|e| e == "sqlite")).collect())
        .unwrap_or_default();
    v.sort();
    v
}

impl Db {
    /// Opens (or creates) the database in `dir`. A corrupt file is set aside and the most
    /// recent automatic backup is restored; the UI is told through `notice`.
    pub fn open(dir: &Path) -> Result<Db, String> {
        fs::create_dir_all(dir.join(BACKUP_DIR)).map_err(|e| e.to_string())?;
        let path = dir.join(DB_FILE);
        let mut notice = None;
        let mut conn = Connection::open(&path).map_err(|e| e.to_string())?;
        if !healthy(&conn) {
            drop(conn);
            let stamp = chrono::Local::now().format("%Y%m%d-%H%M%S");
            let aside = dir.join(format!("study-quest.corrupt-{stamp}.sqlite"));
            fs::rename(&path, &aside).map_err(|e| e.to_string())?;
            for suffix in ["-wal", "-shm"] {
                let _ = fs::remove_file(dir.join(format!("{DB_FILE}{suffix}")));
            }
            match list_backups(&dir.join(BACKUP_DIR)).last() {
                Some(b) => {
                    fs::copy(b, &path).map_err(|e| e.to_string())?;
                    notice = Some(format!(
                        "O banco de dados estava danificado e foi restaurado a partir da cópia automática {}. O arquivo danificado foi guardado como {}.",
                        b.file_name().unwrap_or_default().to_string_lossy(),
                        aside.file_name().unwrap_or_default().to_string_lossy()
                    ));
                }
                None => notice = Some("O banco de dados estava danificado e não havia cópia automática; um banco novo foi criado. O arquivo danificado foi guardado na pasta de dados.".into()),
            }
            conn = Connection::open(&path).map_err(|e| e.to_string())?;
        }
        configure(&conn).map_err(|e| e.to_string())?;
        let db = Db { conn: Mutex::new(conn), path, notice, backup_day: Mutex::new(String::new()) };
        db.maybe_daily_backup();
        Ok(db)
    }

    fn backup_dir(&self) -> PathBuf {
        self.path.parent().unwrap_or(Path::new(".")).join(BACKUP_DIR)
    }

    /// Runs the daily backup at most once per calendar day (cheap to call after every write).
    pub fn maybe_daily_backup(&self) {
        let today = chrono::Local::now().format("%Y-%m-%d").to_string();
        {
            let Ok(mut day) = self.backup_day.lock() else { return };
            if *day == today {
                return;
            }
            *day = today;
        }
        match self.daily_backup() {
            Ok(_) => {}
            // A brand-new database has nothing to back up yet: retry on a later write.
            Err(e) if e == "empty database" => {
                if let Ok(mut day) = self.backup_day.lock() {
                    day.clear();
                }
            }
            Err(e) => eprintln!("automatic backup failed: {e}"),
        }
    }

    /// One consistent copy per day (VACUUM INTO), keeping the most recent ones.
    pub fn daily_backup(&self) -> Result<Option<PathBuf>, String> {
        let dir = self.backup_dir();
        let target = dir.join(format!("study-quest-{}.sqlite", chrono::Local::now().format("%Y-%m-%d")));
        if target.exists() {
            return Ok(None);
        }
        self.backup_to(&target).map(Some)
    }

    pub fn backup_to(&self, target: &Path) -> Result<PathBuf, String> {
        let conn = self.conn.lock().map_err(|_| "database lock poisoned")?;
        let has_data: i64 = conn.query_row("SELECT count(*) FROM sqlite_master", [], |r| r.get(0)).map_err(|e| e.to_string())?;
        if has_data == 0 {
            return Err("empty database".into());
        }
        let _ = fs::remove_file(target);
        conn.execute("VACUUM INTO ?1", [target.to_string_lossy().to_string()]).map_err(|e| e.to_string())?;
        drop(conn);
        // Verify the copy before trusting it.
        let check = Connection::open_with_flags(target, OpenFlags::SQLITE_OPEN_READ_ONLY).map_err(|e| e.to_string())?;
        if !healthy(&check) {
            drop(check);
            let _ = fs::remove_file(target);
            return Err("backup failed verification".into());
        }
        let all = list_backups(&self.backup_dir());
        if all.len() > KEEP_BACKUPS {
            for old in &all[..all.len() - KEEP_BACKUPS] {
                let _ = fs::remove_file(old);
            }
        }
        Ok(target.to_path_buf())
    }

    pub fn info(&self) -> DbInfo {
        DbInfo {
            path: self.path.to_string_lossy().into_owned(),
            size_bytes: fs::metadata(&self.path).map(|m| m.len()).unwrap_or(0),
            backups: list_backups(&self.backup_dir()).iter().rev().filter_map(|p| p.file_name().map(|n| n.to_string_lossy().into_owned())).collect(),
            notice: self.notice.clone(),
        }
    }

    pub fn execute(&self, sql: &str, params: &[Value]) -> Result<usize, String> {
        let conn = self.conn.lock().map_err(|_| "database lock poisoned")?;
        if params.is_empty() && sql.trim_end().trim_end_matches(';').contains(';') {
            // Multi-statement scripts (migrations) have no parameters.
            conn.execute_batch(sql).map_err(|e| e.to_string())?;
            return Ok(conn.changes() as usize);
        }
        conn.execute(sql, params_from_iter(params.iter().map(to_sql))).map_err(|e| e.to_string())
    }

    pub fn select(&self, sql: &str, params: &[Value]) -> Result<Vec<Map<String, Value>>, String> {
        let conn = self.conn.lock().map_err(|_| "database lock poisoned")?;
        let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
        let names: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();
        let mut rows = stmt.query(params_from_iter(params.iter().map(to_sql))).map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        while let Some(row) = rows.next().map_err(|e| e.to_string())? {
            let mut m = Map::with_capacity(names.len());
            for (i, n) in names.iter().enumerate() {
                m.insert(n.clone(), from_sql(row.get_ref(i).map_err(|e| e.to_string())?));
            }
            out.push(m);
        }
        Ok(out)
    }

    pub fn batch(&self, stmts: &[Stmt]) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|_| "database lock poisoned")?;
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        for s in stmts {
            tx.execute(&s.sql, params_from_iter(s.params.iter().map(to_sql))).map_err(|e| e.to_string())?;
        }
        tx.commit().map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn tmp() -> PathBuf {
        let d = std::env::temp_dir().join(format!("sq-test-{}-{}", std::process::id(), chrono::Local::now().timestamp_nanos_opt().unwrap_or(0)));
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn roundtrip_and_transactions() {
        let dir = tmp();
        let db = Db::open(&dir).unwrap();
        db.execute("CREATE TABLE t (id TEXT PRIMARY KEY, n INTEGER, x REAL, s TEXT); CREATE TABLE u (a INTEGER);", &[]).unwrap();
        db.execute("INSERT INTO t VALUES (?, ?, ?, ?)", &[json!("a"), json!(3), json!(1.5), json!(null)]).unwrap();
        let rows = db.select("SELECT * FROM t WHERE id = ?", &[json!("a")]).unwrap();
        assert_eq!(rows[0]["n"], json!(3));
        assert_eq!(rows[0]["x"], json!(1.5));
        assert_eq!(rows[0]["s"], json!(null));
        // A failing statement rolls the whole batch back.
        let bad = vec![
            Stmt { sql: "INSERT INTO t VALUES ('b', 1, 1, 's')".into(), params: vec![] },
            Stmt { sql: "INSERT INTO t VALUES ('a', 1, 1, 's')".into(), params: vec![] },
        ];
        assert!(db.batch(&bad).is_err());
        assert_eq!(db.select("SELECT count(*) AS c FROM t", &[]).unwrap()[0]["c"], json!(1));
        // Daily backup exists and a second call is a no-op.
        // Opening an empty database could not back up; the first write-triggered check does.
        assert!(db.info().backups.is_empty());
        db.maybe_daily_backup();
        assert!(db.daily_backup().unwrap().is_none());
        assert_eq!(db.info().backups.len(), 1);
        fs::remove_dir_all(dir).ok();
    }

    #[test]
    fn corrupt_file_is_restored_from_backup() {
        let dir = tmp();
        {
            let db = Db::open(&dir).unwrap();
            db.execute("CREATE TABLE t (a INTEGER)", &[]).unwrap();
            db.execute("INSERT INTO t VALUES (42)", &[]).unwrap();
            db.backup_to(&dir.join(BACKUP_DIR).join("study-quest-2000-01-01.sqlite")).unwrap();
        }
        for suffix in ["-wal", "-shm"] {
            let _ = fs::remove_file(dir.join(format!("{DB_FILE}{suffix}")));
        }
        fs::write(dir.join(DB_FILE), b"this is not a database file at all, just garbage bytes......").unwrap();
        let db = Db::open(&dir).unwrap();
        assert!(db.notice.is_some());
        assert_eq!(db.select("SELECT a FROM t", &[]).unwrap()[0]["a"], json!(42));
        fs::remove_dir_all(dir).ok();
    }
}
