use std::{fs, path::PathBuf};
use tauri::Manager;

fn copy_missing(from: &PathBuf, to: &PathBuf) -> Result<(), String> {
    if !from.is_dir() {
        return Ok(());
    }
    fs::create_dir_all(to).map_err(|e| e.to_string())?;
    for entry in fs::read_dir(from).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let target = to.join(entry.file_name());
        if entry.path().is_file() && !target.exists() {
            fs::copy(entry.path(), target).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[tauri::command]
fn backup(app: tauri::AppHandle, dir: String, name: String) -> Result<(), String> {
    let base = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let target = PathBuf::from(dir);
    fs::create_dir_all(&target).map_err(|e| e.to_string())?;
    fs::copy(base.join("factures.sqlite"), target.join(name)).map_err(|e| e.to_string())?;
    copy_missing(&base.join("fichiers"), &target.join("fichiers"))
}

#[tauri::command]
fn restore_files(app: tauri::AppHandle, dir: String) -> Result<(), String> {
    let base = app.path().app_data_dir().map_err(|e| e.to_string())?;
    copy_missing(&PathBuf::from(dir).join("fichiers"), &base.join("fichiers"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![backup, restore_files])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
