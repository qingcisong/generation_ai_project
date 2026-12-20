import AppKit

// 入口：不在 Dock 显示图标，只显示桌面上的小猪
let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
