use tauri::{Manager, PhysicalPosition, PhysicalSize};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                if let Ok(Some(monitor)) = window.current_monitor() {
                    let work = monitor.work_area();
                    let scale = monitor.scale_factor();
                    let min_w = (1100.0 * scale).round() as u32;
                    let min_h = (700.0 * scale).round() as u32;

                    let target_w = ((work.size.width as f64 * 0.85).round() as u32)
                        .max(min_w)
                        .min(work.size.width);
                    let target_h = ((work.size.height as f64 * 0.85).round() as u32)
                        .max(min_h)
                        .min(work.size.height);

                    let pos_x =
                        work.position.x + ((work.size.width.saturating_sub(target_w)) / 2) as i32;
                    let pos_y =
                        work.position.y + ((work.size.height.saturating_sub(target_h)) / 2) as i32;

                    let _ = window.set_size(PhysicalSize::new(target_w, target_h));
                    let _ = window.set_position(PhysicalPosition::new(pos_x, pos_y));
                } else {
                    let _ = window.center();
                }
                let _ = window.show();
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running CogniAtlas");
}
