mod webview_check;
#[cfg(feature = "agent-test")]
mod agent_test;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  webview_check::ensure_webview2();

  let builder = tauri::Builder::default();

  #[cfg(feature = "agent-test")]
  let builder = builder
    .manage(agent_test::AgentTestState::new())
    .invoke_handler(tauri::generate_handler![agent_test::agent_test_reply]);

  builder
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      #[cfg(feature = "agent-test")]
      agent_test::init(app.handle());
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
