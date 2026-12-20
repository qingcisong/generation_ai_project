import AppKit
import ApplicationServices

/// 每 5 秒看一眼：你在用哪个 App、哪个窗口。只记“有没有在动”，不记录按了什么键。
final class ActivityTracker {
    static let interval: TimeInterval = 5

    private let store: LogStore
    private let model: PetModel
    private var timer: Timer?
    var paused = false

    init(store: LogStore, model: PetModel) {
        self.store = store
        self.model = model
    }

    func start() {
        timer = Timer.scheduledTimer(withTimeInterval: Self.interval, repeats: true) { [weak self] _ in
            self?.tick()
        }
        tick()
    }

    /// 距离上一次键盘 / 鼠标 / 触控板操作过了几秒（不需要任何权限）
    static func idleSeconds() -> Double {
        CGEventSource.secondsSinceLastEventType(.combinedSessionState,
                                                eventType: CGEventType(rawValue: ~0)!)
    }

    /// 读窗口标题需要“辅助功能”权限；第一次会弹出系统设置
    static func requestAccessibilityIfNeeded() {
        let key = kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String
        _ = AXIsProcessTrustedWithOptions([key: true] as CFDictionary)
    }

    static var isTrusted: Bool { AXIsProcessTrusted() }

    /// 直接打开 系统设置 → 隐私与安全性 → 辅助功能 那一页
    static func openAccessibilitySettings() {
        if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility") {
            NSWorkspace.shared.open(url)
        }
    }

    private func tick() {
        store.rolloverIfNeeded()
        defer { model.score = store.today.score }

        guard !paused, Self.idleSeconds() < Thresholds.activeIfIdleBelow else { return }
        guard let app = NSWorkspace.shared.frontmostApplication,
              app.processIdentifier != getpid(),
              app.bundleIdentifier != "com.apple.loginwindow" else { return }

        let name = app.localizedName ?? app.bundleIdentifier ?? "未知 App"
        let title = Self.windowTitle(pid: app.processIdentifier)
        store.recordActivity(app: name, title: title, interval: Self.interval)
    }

    /// 现在最前面的 App 和窗口标题（截图时用来帮忙起名）
    static func currentContext() -> (app: String, title: String) {
        guard let app = NSWorkspace.shared.frontmostApplication, app.processIdentifier != getpid() else {
            return ("", "")
        }
        return (app.localizedName ?? "", windowTitle(pid: app.processIdentifier))
    }

    static func windowTitle(pid: pid_t) -> String {
        guard AXIsProcessTrusted() else { return "" }
        let appElement = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(appElement, 0.5)

        var window: CFTypeRef?
        guard AXUIElementCopyAttributeValue(appElement, kAXFocusedWindowAttribute as CFString, &window) == .success,
              let win = window, CFGetTypeID(win) == AXUIElementGetTypeID() else { return "" }

        var title: CFTypeRef?
        guard AXUIElementCopyAttributeValue(win as! AXUIElement, kAXTitleAttribute as CFString, &title) == .success else {
            return ""
        }
        return (title as? String) ?? ""
    }
}
