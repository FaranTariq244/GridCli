// GridCLI — lightweight desktop manager for many CLI terminals.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::Engine;
use notify::Watcher;
use parking_lot::Mutex;
use portable_pty::{native_pty_system, ChildKiller, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, State};

struct PtySession {
    writer: Box<dyn Write + Send>,
    master: Box<dyn MasterPty + Send>,
    killer: Box<dyn ChildKiller + Send + Sync>,
}

#[derive(Default)]
struct AppState {
    ptys: Mutex<HashMap<String, PtySession>>,
    /// JSON we last wrote ourselves, so the file watcher can skip self-writes.
    last_saved: Mutex<String>,
    watcher: Mutex<Option<notify::RecommendedWatcher>>,
}

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

/* ---------------------------------------------------------------- */
/* PTY commands                                                      */
/* ---------------------------------------------------------------- */

fn shell_command(shell: &str) -> Result<CommandBuilder, String> {
    #[cfg(windows)]
    {
        let cmd = match shell {
            "pwsh" => {
                let mut c = CommandBuilder::new("pwsh.exe");
                c.arg("-NoLogo");
                c
            }
            "cmd" => CommandBuilder::new("cmd.exe"),
            "bash" => {
                let mut c = CommandBuilder::new("wsl.exe");
                c.args(["-e", "bash"]);
                c
            }
            "zsh" => {
                let mut c = CommandBuilder::new("wsl.exe");
                c.args(["-e", "zsh"]);
                c
            }
            other => return Err(format!("unknown shell: {other}")),
        };
        Ok(cmd)
    }
    #[cfg(not(windows))]
    {
        // Dev fallback on non-Windows hosts: cmd has no equivalent, use bash.
        let cmd = match shell {
            "pwsh" => CommandBuilder::new("pwsh"),
            "cmd" | "bash" => CommandBuilder::new("bash"),
            "zsh" => CommandBuilder::new("zsh"),
            other => return Err(format!("unknown shell: {other}")),
        };
        Ok(cmd)
    }
}

fn resolve_cwd(cwd: &str) -> PathBuf {
    let home = dirs::home_dir().unwrap_or_else(std::env::temp_dir);
    if cwd.is_empty() || cwd == "~" {
        return home;
    }
    let expanded = if let Some(rest) = cwd.strip_prefix("~/") {
        home.join(rest)
    } else {
        PathBuf::from(cwd)
    };
    if expanded.is_dir() {
        expanded
    } else {
        home
    }
}

#[tauri::command]
fn pty_spawn(
    app: AppHandle,
    state: State<'_, Arc<AppState>>,
    id: String,
    shell: String,
    cwd: String,
    cols: u16,
    rows: u16,
    env: String,
) -> Result<(), String> {
    // Replace any session already running under this id.
    if let Some(mut old) = state.ptys.lock().remove(&id) {
        let _ = old.killer.kill();
    }

    let pty = native_pty_system()
        .openpty(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 })
        .map_err(err)?;

    let mut cmd = shell_command(&shell)?;
    cmd.cwd(resolve_cwd(&cwd));
    if !env.is_empty() && env != "inherit" {
        cmd.env("GRIDCLI_ENV", &env);
    }

    let mut child = pty.slave.spawn_command(cmd).map_err(err)?;
    drop(pty.slave);

    let killer = child.clone_killer();
    let mut reader = pty.master.try_clone_reader().map_err(err)?;
    let writer = pty.master.take_writer().map_err(err)?;

    state.ptys.lock().insert(
        id.clone(),
        PtySession { writer, master: pty.master, killer },
    );

    let app2 = app.clone();
    let state2 = Arc::clone(&state);
    std::thread::spawn(move || {
        let mut buf = [0u8; 8192];
        loop {
            match reader.read(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(n) => {
                    let data = base64::engine::general_purpose::STANDARD.encode(&buf[..n]);
                    let _ = app2.emit("pty-output", serde_json::json!({ "id": id, "data": data }));
                }
            }
        }
        let code = child.wait().map(|s| s.exit_code() as i32).unwrap_or(-1);
        state2.ptys.lock().remove(&id);
        let _ = app2.emit("pty-exit", serde_json::json!({ "id": id, "code": code }));
    });

    Ok(())
}

#[tauri::command]
fn pty_write(state: State<'_, Arc<AppState>>, id: String, data: String) -> Result<(), String> {
    let mut ptys = state.ptys.lock();
    let session = ptys.get_mut(&id).ok_or("no such session")?;
    session.writer.write_all(data.as_bytes()).map_err(err)?;
    session.writer.flush().map_err(err)
}

#[tauri::command]
fn pty_resize(state: State<'_, Arc<AppState>>, id: String, cols: u16, rows: u16) -> Result<(), String> {
    let ptys = state.ptys.lock();
    let session = ptys.get(&id).ok_or("no such session")?;
    session
        .master
        .resize(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 })
        .map_err(err)
}

#[tauri::command]
fn pty_kill(state: State<'_, Arc<AppState>>, id: String) -> Result<(), String> {
    if let Some(mut session) = state.ptys.lock().remove(&id) {
        let _ = session.killer.kill();
    }
    Ok(())
}

/* ---------------------------------------------------------------- */
/* Config persistence — a plain JSON file that agents can edit too   */
/* ---------------------------------------------------------------- */

fn config_path(app: &AppHandle) -> PathBuf {
    app.path()
        .app_config_dir()
        .unwrap_or_else(|_| std::env::temp_dir())
        .join("gridcli.json")
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct LoadedState {
    config: Option<String>,
    home: String,
    config_path: String,
}

#[tauri::command]
fn load_state(app: AppHandle, state: State<'_, Arc<AppState>>) -> LoadedState {
    let path = config_path(&app);
    let config = std::fs::read_to_string(&path).ok();
    if let Some(c) = &config {
        *state.last_saved.lock() = c.clone();
    }
    LoadedState {
        config,
        home: dirs::home_dir()
            .map(|p| p.display().to_string())
            .unwrap_or_else(|| "~".into()),
        config_path: path.display().to_string(),
    }
}

#[tauri::command]
fn save_state(app: AppHandle, state: State<'_, Arc<AppState>>, json: String) -> Result<(), String> {
    let path = config_path(&app);
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(err)?;
    }
    *state.last_saved.lock() = json.clone();
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, &json).map_err(err)?;
    std::fs::rename(&tmp, &path).map_err(err)
}

/// Watch gridcli.json so external edits (e.g. by a coding agent) hot-reload the UI.
fn setup_config_watcher(app: AppHandle, state: Arc<AppState>) {
    let path = config_path(&app);
    let dir = match path.parent() {
        Some(d) => d.to_path_buf(),
        None => return,
    };
    let _ = std::fs::create_dir_all(&dir);

    let state2 = Arc::clone(&state);
    let watcher = notify::recommended_watcher(move |res: Result<notify::Event, notify::Error>| {
        if res.is_err() {
            return;
        }
        let Ok(content) = std::fs::read_to_string(&path) else { return };
        {
            let mut last = state2.last_saved.lock();
            if *last == content {
                return; // our own write echoing back
            }
            *last = content.clone();
        }
        let _ = app.emit("config-external", content);
    });

    if let Ok(mut w) = watcher {
        if w.watch(&dir, notify::RecursiveMode::NonRecursive).is_ok() {
            *state.watcher.lock() = Some(w);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pty_roundtrip() {
        let pty = native_pty_system()
            .openpty(PtySize { rows: 24, cols: 80, pixel_width: 0, pixel_height: 0 })
            .unwrap();
        let mut cmd = shell_command("bash").unwrap();
        cmd.cwd(resolve_cwd("~"));
        let mut child = pty.slave.spawn_command(cmd).unwrap();
        drop(pty.slave);
        let mut reader = pty.master.try_clone_reader().unwrap();
        let mut writer = pty.master.take_writer().unwrap();
        writer.write_all(b"echo grid_$((40+2))\rexit\r").unwrap();
        writer.flush().unwrap();
        let mut out = String::new();
        let mut buf = [0u8; 4096];
        loop {
            match reader.read(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(n) => out.push_str(&String::from_utf8_lossy(&buf[..n])),
            }
        }
        let status = child.wait().unwrap();
        assert!(out.contains("grid_42"), "pty output was: {out}");
        assert!(status.success());
    }

    #[test]
    fn cwd_falls_back_to_home_when_missing() {
        let home = dirs::home_dir().unwrap();
        assert_eq!(resolve_cwd(""), home);
        assert_eq!(resolve_cwd("~"), home);
        assert_eq!(resolve_cwd("/definitely/not/a/real/dir"), home);
    }
}

fn main() {
    let state = Arc::new(AppState::default());
    let state_for_setup = Arc::clone(&state);

    tauri::Builder::default()
        .manage(state)
        .setup(move |app| {
            setup_config_watcher(app.handle().clone(), state_for_setup);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            pty_spawn, pty_write, pty_resize, pty_kill, load_state, save_state
        ])
        .run(tauri::generate_context!())
        .expect("error while running GridCLI");
}
