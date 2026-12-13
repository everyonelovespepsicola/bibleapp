#[cfg(target_os = "windows")]
mod imp {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::os::windows::process::CommandExt;
    use std::path::PathBuf;
    use std::process::Command;
    use std::sync::atomic::{AtomicBool, AtomicU8, Ordering};

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    const WEBVIEW2_REG_KEYS: [&str; 3] = [
        r"HKLM\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
        r"HKLM\SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
        r"HKCU\SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
    ];

    // Win32 constants
    const WS_OVERLAPPED: u32 = 0x0000_0000;
    const WS_CAPTION: u32 = 0x00C0_0000;
    const WS_SYSMENU: u32 = 0x0008_0000;
    const WS_VISIBLE: u32 = 0x1000_0000;
    const SW_SHOW: i32 = 5;

    const WM_CREATE: u32 = 0x0001;
    const WM_DESTROY: u32 = 0x0002;
    const WM_PAINT: u32 = 0x000F;
    const WM_CLOSE: u32 = 0x0010;
    const WM_TIMER: u32 = 0x0113;
    const WM_MOUSEMOVE: u32 = 0x0200;
    const WM_LBUTTONUP: u32 = 0x0202;
    const WM_APP_STATUS: u32 = 0x8001;
    const WM_APP_DONE: u32 = 0x8002;

    const SM_CXSCREEN: i32 = 0;
    const SM_CYSCREEN: i32 = 1;
    const TRANSPARENT: i32 = 1;
    const DT_LEFT: u32 = 0x0000_0000;
    const DT_CENTER: u32 = 0x0000_0001;
    const DT_VCENTER: u32 = 0x0000_0004;
    const DT_SINGLELINE: u32 = 0x0000_0020;
    const DT_WORDBREAK: u32 = 0x0000_0010;
    const PS_SOLID: i32 = 0;
    const DWMWA_USE_IMMERSIVE_DARK_MODE: u32 = 20;

    const WIN_W: i32 = 460;
    const WIN_H: i32 = 250;

    // Button rects: Cancel on left, Install on right
    const BTN_CANCEL: RECT = RECT { left: 210, top: 162, right: 312, bottom: 198 };
    const BTN_INSTALL: RECT = RECT { left: 324, top: 162, right: 432, bottom: 198 };
    const PROGRESS_RECT: RECT = RECT { left: 28, top: 168, right: 432, bottom: 184 };

    // Theme colors (ScriptureFlow Slate-950 + Amber-500)
    const fn rgb(r: u8, g: u8, b: u8) -> u32 {
        (r as u32) | ((g as u32) << 8) | ((b as u32) << 16)
    }

    const COL_BG: u32 = rgb(2, 6, 23);         // #020617
    const COL_CARD: u32 = rgb(15, 23, 42);     // #0f172a
    const COL_BORDER: u32 = rgb(30, 41, 59);   // #1e293b
    const COL_TEXT: u32 = rgb(241, 245, 249);  // #f1f5f9
    const COL_MUTED: u32 = rgb(148, 163, 184); // #94a3b8
    const COL_AMBER: u32 = rgb(245, 158, 11);  // #f59e0b
    const COL_AMBER_HOVER: u32 = rgb(251, 191, 36); // #fbbf24
    const COL_BTN_SEC: u32 = rgb(30, 41, 59);  // #1e293b
    const COL_BTN_SEC_HOVER: u32 = rgb(51, 65, 85); // #334155

    // State: 0 = prompt, 1 = downloading, 2 = installing, 3 = done, 4 = failed
    static STAGE: AtomicU8 = AtomicU8::new(0);
    static PROGRESS: AtomicU8 = AtomicU8::new(0);
    static INSTALL_OK: AtomicBool = AtomicBool::new(false);
    static USER_CANCELLED: AtomicBool = AtomicBool::new(false);
    static HOVER_INSTALL: AtomicBool = AtomicBool::new(false);
    static HOVER_CANCEL: AtomicBool = AtomicBool::new(false);

    #[repr(C)]
    #[derive(Copy, Clone)]
    struct RECT {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[repr(C)]
    struct POINT {
        x: i32,
        y: i32,
    }

    #[repr(C)]
    struct MSG {
        hwnd: isize,
        message: u32,
        wparam: usize,
        lparam: isize,
        time: u32,
        pt: POINT,
    }

    #[repr(C)]
    struct PAINTSTRUCT {
        hdc: isize,
        f_erase: i32,
        rc_paint: RECT,
        f_restore: i32,
        f_inc_update: i32,
        rgb_reserved: [u8; 32],
    }

    #[repr(C)]
    struct WNDCLASSEXW {
        cb_size: u32,
        style: u32,
        lpfn_wnd_proc: unsafe extern "system" fn(isize, u32, usize, isize) -> isize,
        cb_cls_extra: i32,
        cb_wnd_extra: i32,
        h_instance: isize,
        h_icon: isize,
        h_cursor: isize,
        hbr_background: isize,
        lpsz_menu_name: *const u16,
        lpsz_class_name: *const u16,
        h_icon_sm: isize,
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetModuleHandleW(lp_module_name: *const u16) -> isize;
    }

    #[link(name = "user32")]
    unsafe extern "system" {
        fn RegisterClassExW(lpwcx: *const WNDCLASSEXW) -> u16;
        fn CreateWindowExW(
            dw_ex_style: u32,
            lp_class_name: *const u16,
            lp_window_name: *const u16,
            dw_style: u32,
            x: i32,
            y: i32,
            n_width: i32,
            n_height: i32,
            h_wnd_parent: isize,
            h_menu: isize,
            h_instance: isize,
            lp_param: isize,
        ) -> isize;
        fn ShowWindow(hwnd: isize, n_cmd_show: i32) -> i32;
        fn UpdateWindow(hwnd: isize) -> i32;
        fn GetMessageW(lp_msg: *mut MSG, hwnd: isize, w_msg_filter_min: u32, w_msg_filter_max: u32) -> i32;
        fn TranslateMessage(lp_msg: *const MSG) -> i32;
        fn DispatchMessageW(lp_msg: *const MSG) -> isize;
        fn PostQuitMessage(n_exit_code: i32);
        fn DefWindowProcW(hwnd: isize, msg: u32, wparam: usize, lparam: isize) -> isize;
        fn BeginPaint(hwnd: isize, lp_paint: *mut PAINTSTRUCT) -> isize;
        fn EndPaint(hwnd: isize, lp_paint: *const PAINTSTRUCT) -> i32;
        fn InvalidateRect(hwnd: isize, lp_rect: *const RECT, b_erase: i32) -> i32;
        fn PostMessageW(hwnd: isize, msg: u32, wparam: usize, lparam: isize) -> i32;
        fn SetTimer(hwnd: isize, n_id_event: usize, u_elapse: u32, lp_timer_func: isize) -> usize;
        fn KillTimer(hwnd: isize, u_id_event: usize) -> i32;
        fn DestroyWindow(hwnd: isize) -> i32;
        fn GetSystemMetrics(n_index: i32) -> i32;
        fn FillRect(hdc: isize, lprc: *const RECT, hbr: isize) -> i32;
        fn DrawTextW(hdc: isize, lpch_text: *const u16, cch_text: i32, lprc: *mut RECT, format: u32) -> i32;
        fn LoadCursorW(h_instance: isize, lp_cursor_name: usize) -> isize;
        fn LoadIconW(h_instance: isize, lp_icon_name: usize) -> isize;
    }

    #[link(name = "gdi32")]
    unsafe extern "system" {
        fn CreateSolidBrush(color: u32) -> isize;
        fn CreatePen(i_style: i32, c_width: i32, color: u32) -> isize;
        fn SelectObject(hdc: isize, h: isize) -> isize;
        fn DeleteObject(ho: isize) -> i32;
        fn RoundRect(hdc: isize, left: i32, top: i32, right: i32, bottom: i32, width: i32, height: i32) -> i32;
        fn SetTextColor(hdc: isize, color: u32) -> u32;
        fn SetBkMode(hdc: isize, mode: i32) -> i32;
        fn CreateFontW(
            c_height: i32, c_width: i32, c_escapement: i32, c_orientation: i32,
            c_weight: i32, b_italic: u32, b_underline: u32, b_strike_out: u32,
            i_char_set: u32, i_out_precision: u32, i_clip_precision: u32,
            i_quality: u32, i_pitch_and_family: u32, psz_face_name: *const u16,
        ) -> isize;
    }

    #[link(name = "dwmapi")]
    unsafe extern "system" {
        fn DwmSetWindowAttribute(hwnd: isize, dw_attribute: u32, pv_attribute: *const i32, cb_attribute: u32) -> i32;
    }

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
    }

    fn pt_in_rect(r: &RECT, x: i32, y: i32) -> bool {
        x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    }

    fn run_hidden(program: &str, args: &[&str]) -> bool {
        Command::new(program)
            .args(args)
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .map(|s| s.success())
            .unwrap_or(false)
    }

    fn is_webview2_installed() -> bool {
        WEBVIEW2_REG_KEYS.iter().any(|key| {
            Command::new("reg")
                .args(["query", key, "/v", "pv"])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
                .map(|out| {
                    out.status.success()
                        && String::from_utf8_lossy(&out.stdout).contains("REG_SZ")
                })
                .unwrap_or(false)
        })
    }

    fn start_install_thread(hwnd: isize) {
        std::thread::spawn(move || {
            STAGE.store(1, Ordering::SeqCst);
            PROGRESS.store(15, Ordering::SeqCst);
            unsafe { PostMessageW(hwnd, WM_APP_STATUS, 0, 0) };

            let installer_path: PathBuf = std::env::temp_dir().join("MicrosoftEdgeWebView2Setup.exe");
            let mut ok = false;

            if let Some(path_str) = installer_path.to_str() {
                let downloaded = run_hidden(
                    "curl.exe",
                    &["-fsSL", "-o", path_str, "https://go.microsoft.com/fwlink/p/?LinkId=2124703"],
                );
                if downloaded {
                    STAGE.store(2, Ordering::SeqCst);
                    PROGRESS.store(55, Ordering::SeqCst);
                    unsafe { PostMessageW(hwnd, WM_APP_STATUS, 0, 0) };

                    let installed = run_hidden(path_str, &["/silent", "/install"]);
                    let _ = std::fs::remove_file(&installer_path);
                    ok = installed && is_webview2_installed();
                }
            }

            if !ok {
                STAGE.store(2, Ordering::SeqCst);
                PROGRESS.store(70, Ordering::SeqCst);
                unsafe { PostMessageW(hwnd, WM_APP_STATUS, 0, 0) };

                ok = run_hidden(
                    "winget",
                    &[
                        "install", "--id", "Microsoft.EdgeWebView2Runtime", "-e",
                        "--silent", "--accept-package-agreements", "--accept-source-agreements",
                    ],
                ) && is_webview2_installed();
            }

            if !ok {
                PROGRESS.store(85, Ordering::SeqCst);
                unsafe { PostMessageW(hwnd, WM_APP_STATUS, 0, 0) };
                ok = run_hidden("choco", &["install", "webview2-runtime", "-y"])
                    && is_webview2_installed();
            }

            INSTALL_OK.store(ok, Ordering::SeqCst);
            STAGE.store(if ok { 3 } else { 4 }, Ordering::SeqCst);
            PROGRESS.store(if ok { 100 } else { 0 }, Ordering::SeqCst);
            unsafe { PostMessageW(hwnd, WM_APP_DONE, 0, 0) };
        });
    }

    unsafe fn draw_rounded_rect(hdc: isize, r: &RECT, fill: u32, border: u32, radius: i32) {
        let brush = CreateSolidBrush(fill);
        let pen = CreatePen(PS_SOLID, 1, border);
        let old_b = SelectObject(hdc, brush);
        let old_p = SelectObject(hdc, pen);
        RoundRect(hdc, r.left, r.top, r.right, r.bottom, radius, radius);
        SelectObject(hdc, old_b);
        SelectObject(hdc, old_p);
        DeleteObject(brush);
        DeleteObject(pen);
    }

    unsafe fn draw_text(hdc: isize, text: &str, mut r: RECT, color: u32, font: isize, flags: u32) {
        let old_f = SelectObject(hdc, font);
        SetTextColor(hdc, color);
        let w = to_wide(text);
        DrawTextW(hdc, w.as_ptr(), -1, &mut r, flags);
        SelectObject(hdc, old_f);
    }

    unsafe extern "system" fn wnd_proc(hwnd: isize, msg: u32, wparam: usize, lparam: isize) -> isize {
        match msg {
            WM_CREATE => {
                let dark: i32 = 1;
                DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, &dark, 4);
                0
            }
            WM_MOUSEMOVE => {
                if STAGE.load(Ordering::SeqCst) == 0 {
                    let x = (lparam & 0xFFFF) as i16 as i32;
                    let y = ((lparam >> 16) & 0xFFFF) as i16 as i32;
                    let hi = pt_in_rect(&BTN_INSTALL, x, y);
                    let hc = pt_in_rect(&BTN_CANCEL, x, y);
                    if hi != HOVER_INSTALL.swap(hi, Ordering::SeqCst)
                        || hc != HOVER_CANCEL.swap(hc, Ordering::SeqCst)
                    {
                        InvalidateRect(hwnd, std::ptr::null(), 0);
                    }
                }
                0
            }
            WM_LBUTTONUP => {
                if STAGE.load(Ordering::SeqCst) == 0 {
                    let x = (lparam & 0xFFFF) as i16 as i32;
                    let y = ((lparam >> 16) & 0xFFFF) as i16 as i32;
                    if pt_in_rect(&BTN_INSTALL, x, y) {
                        SetTimer(hwnd, 1, 120, 0);
                        start_install_thread(hwnd);
                    } else if pt_in_rect(&BTN_CANCEL, x, y) {
                        USER_CANCELLED.store(true, Ordering::SeqCst);
                        DestroyWindow(hwnd);
                    }
                }
                0
            }
            WM_TIMER => {
                let st = STAGE.load(Ordering::SeqCst);
                if st == 1 || st == 2 {
                    let p = PROGRESS.load(Ordering::SeqCst);
                    let cap = if st == 1 { 48 } else { 92 };
                    if p < cap {
                        PROGRESS.store(p + 1, Ordering::SeqCst);
                        InvalidateRect(hwnd, &PROGRESS_RECT, 0);
                    }
                }
                0
            }
            WM_APP_STATUS => {
                InvalidateRect(hwnd, std::ptr::null(), 0);
                0
            }
            WM_APP_DONE => {
                KillTimer(hwnd, 1);
                InvalidateRect(hwnd, std::ptr::null(), 0);
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(700));
                    unsafe { PostMessageW(hwnd, WM_CLOSE, 0, 0) };
                });
                0
            }
            WM_PAINT => {
                let mut ps: PAINTSTRUCT = std::mem::zeroed();
                let hdc = BeginPaint(hwnd, &mut ps);
                SetBkMode(hdc, TRANSPARENT);

                let bg_brush = CreateSolidBrush(COL_BG);
                let full = RECT { left: 0, top: 0, right: WIN_W, bottom: WIN_H };
                FillRect(hdc, &full, bg_brush);
                DeleteObject(bg_brush);

                let card = RECT { left: 12, top: 12, right: WIN_W - 28, bottom: WIN_H - 48 };
                draw_rounded_rect(hdc, &card, COL_CARD, COL_BORDER, 12);

                let font_name = to_wide("Segoe UI");
                let f_title = CreateFontW(-20, 0, 0, 0, 700, 0, 0, 0, 1, 0, 0, 5, 0, font_name.as_ptr());
                let f_body = CreateFontW(-14, 0, 0, 0, 400, 0, 0, 0, 1, 0, 0, 5, 0, font_name.as_ptr());
                let f_btn = CreateFontW(-13, 0, 0, 0, 600, 0, 0, 0, 1, 0, 0, 5, 0, font_name.as_ptr());

                let stage = STAGE.load(Ordering::SeqCst);
                let (title, body) = match stage {
                    0 => (
                        "Almost Ready to Dive In!",
                        "We just need to grab Microsoft's WebView2 component so ScriptureFlow can render beautifully on your machine. It only takes a moment!",
                    ),
                    1 => (
                        "Getting Things Ready...",
                        "Downloading Microsoft WebView2 Runtime...",
                    ),
                    2 => (
                        "Almost There...",
                        "Installing Microsoft WebView2 Runtime on your machine...",
                    ),
                    3 => (
                        "All Set!",
                        "WebView2 is installed. Launching ScriptureFlow...",
                    ),
                    _ => (
                        "Setup Could Not Finish",
                        "Automatic installation failed. Please install Microsoft Edge WebView2 Runtime manually and relaunch.",
                    ),
                };

                draw_text(
                    hdc,
                    title,
                    RECT { left: 28, top: 26, right: WIN_W - 44, bottom: 56 },
                    COL_TEXT,
                    f_title,
                    DT_LEFT | DT_SINGLELINE,
                );
                draw_text(
                    hdc,
                    body,
                    RECT { left: 28, top: 64, right: WIN_W - 44, bottom: 140 },
                    COL_MUTED,
                    f_body,
                    DT_LEFT | DT_WORDBREAK,
                );

                if stage == 0 {
                    let c_fill = if HOVER_CANCEL.load(Ordering::SeqCst) { COL_BTN_SEC_HOVER } else { COL_BTN_SEC };
                    draw_rounded_rect(hdc, &BTN_CANCEL, c_fill, COL_BORDER, 8);
                    draw_text(hdc, "Not Now", BTN_CANCEL, COL_TEXT, f_btn, DT_CENTER | DT_VCENTER | DT_SINGLELINE);

                    let i_fill = if HOVER_INSTALL.load(Ordering::SeqCst) { COL_AMBER_HOVER } else { COL_AMBER };
                    draw_rounded_rect(hdc, &BTN_INSTALL, i_fill, i_fill, 8);
                    draw_text(hdc, "Install Now", BTN_INSTALL, COL_BG, f_btn, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
                } else {
                    draw_rounded_rect(hdc, &PROGRESS_RECT, COL_BG, COL_BORDER, 8);
                    let pct = PROGRESS.load(Ordering::SeqCst) as i32;
                    let max_w = PROGRESS_RECT.right - PROGRESS_RECT.left;
                    let fill_w = (max_w * pct) / 100;
                    if fill_w > 4 {
                        let fill_r = RECT {
                            left: PROGRESS_RECT.left,
                            top: PROGRESS_RECT.top,
                            right: PROGRESS_RECT.left + fill_w,
                            bottom: PROGRESS_RECT.bottom,
                        };
                        draw_rounded_rect(hdc, &fill_r, COL_AMBER, COL_AMBER, 8);
                    }
                }

                DeleteObject(f_title);
                DeleteObject(f_body);
                DeleteObject(f_btn);
                EndPaint(hwnd, &ps);
                0
            }
            WM_CLOSE => {
                if STAGE.load(Ordering::SeqCst) == 0 {
                    USER_CANCELLED.store(true, Ordering::SeqCst);
                }
                DestroyWindow(hwnd);
                0
            }
            WM_DESTROY => {
                PostQuitMessage(0);
                0
            }
            _ => DefWindowProcW(hwnd, msg, wparam, lparam),
        }
    }

    pub fn ensure_webview2() {
        if is_webview2_installed() {
            return;
        }

        unsafe {
            let h_instance = GetModuleHandleW(std::ptr::null());
            let mut h_icon = LoadIconW(h_instance, 32512);
            if h_icon == 0 {
                h_icon = LoadIconW(h_instance, 1);
            }

            let class_name = to_wide("ScriptureFlowSetupWin");
            let title = to_wide("ScriptureFlow Setup");
            let wc = WNDCLASSEXW {
                cb_size: std::mem::size_of::<WNDCLASSEXW>() as u32,
                style: 0,
                lpfn_wnd_proc: wnd_proc,
                cb_cls_extra: 0,
                cb_wnd_extra: 0,
                h_instance,
                h_icon,
                h_cursor: LoadCursorW(0, 32512), // IDC_ARROW
                hbr_background: 0,
                lpsz_menu_name: std::ptr::null(),
                lpsz_class_name: class_name.as_ptr(),
                h_icon_sm: h_icon,
            };
            RegisterClassExW(&wc);

            let x = (GetSystemMetrics(SM_CXSCREEN) - WIN_W) / 2;
            let y = (GetSystemMetrics(SM_CYSCREEN) - WIN_H) / 2;
            let hwnd = CreateWindowExW(
                0,
                class_name.as_ptr(),
                title.as_ptr(),
                WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU | WS_VISIBLE,
                x,
                y,
                WIN_W,
                WIN_H,
                0,
                0,
                0,
                0,
            );
            ShowWindow(hwnd, SW_SHOW);
            UpdateWindow(hwnd);

            let mut msg: MSG = std::mem::zeroed();
            while GetMessageW(&mut msg, 0, 0, 0) > 0 {
                TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
        }

        if USER_CANCELLED.load(Ordering::SeqCst) || !INSTALL_OK.load(Ordering::SeqCst) {
            std::process::exit(if USER_CANCELLED.load(Ordering::SeqCst) { 0 } else { 1 });
        }
    }
}

pub fn ensure_webview2() {
    #[cfg(target_os = "windows")]
    imp::ensure_webview2();
}
