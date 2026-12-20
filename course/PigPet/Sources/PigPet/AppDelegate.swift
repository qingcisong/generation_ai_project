import AppKit
import SwiftUI

final class AppDelegate: NSObject, NSApplicationDelegate {
    let store = LogStore()
    let model = PetModel()
    private var panel: NSPanel!
    private var tracker: ActivityTracker!
    private var watcher: ScreenshotWatcher!
    private var reportWindow: NSWindow?

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMainMenu()
        model.score = store.today.score
        setupPanel()

        tracker = ActivityTracker(store: store, model: model)
        tracker.paused = Settings.recordingEnabled != true   // 还没同意之前一点都不记
        tracker.start()

        watcher = ScreenshotWatcher(folder: ScreenshotWatcher.screenshotFolder()) { [weak self] url in
            self?.handleScreenshot(url)
        }
        watcher.enabled = Settings.recordingEnabled == true
        watcher.start()

        // 第一次打开：先问对方同不同意记录，再开始
        var firstTime = false
        if Settings.recordingEnabled == nil {
            Settings.recordingEnabled = askForConsent()
            firstTime = true
        }
        applyRecording(Settings.recordingEnabled ?? false, announce: false)

        if Settings.recordingEnabled == true {
            if firstTime && !ActivityTracker.isTrusted {
                guideToAccessibility()   // 刚点了“开始记录”：直接带对方去开辅助功能
            } else {
                model.say("嗨～截个图喂我吧（单击我看今天的报告）", seconds: 8)
            }
        } else {
            model.say("嗨～我现在只陪着你，不记录也不改名（右键可以打开）", seconds: 8)
        }
    }

    /// 第一次打开时的说明和选择
    private func askForConsent() -> Bool {
        NSApp.activate(ignoringOtherApps: true)
        let alert = NSAlert()
        alert.messageText = "🐷 你好，我是小猪桌宠"
        alert.informativeText = """
        开始记录后，小猪会：
        • 每隔几秒看一眼你在用哪个 App、哪个窗口（不记录你按了什么键）
        • 发现新截图时，按截图内容帮它改名

        所有记录都只存在这台电脑上，不会上传。
        随时可以在右键菜单里关掉。
        """
        alert.addButton(withTitle: "开始记录")
        alert.addButton(withTitle: "只看看小猪")
        return alert.runModal() == .alertFirstButtonReturn
    }

    /// 把 PigPet 加进辅助功能列表，并直接打开那一页设置，对方只要拨一下开关
    @objc private func guideToAccessibility() {
        ActivityTracker.requestAccessibilityIfNeeded()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
            ActivityTracker.openAccessibilitySettings()
        }
        model.say("在设置里把 PigPet 的开关打开，我就能看到窗口标题啦（不开也能截图改名）", seconds: 15)
    }

    private func applyRecording(_ on: Bool, announce: Bool) {
        Settings.recordingEnabled = on
        tracker.paused = !on
        watcher.enabled = on
        if announce {
            model.say(on ? "开始记录啦，截个图喂我吧" : "好，我先不记录、不改名了")
        }
    }

    func applicationWillTerminate(_ notification: Notification) {
        store.save()
    }

    // MARK: - 小猪窗口

    private func setupPanel() {
        let container = PetContainerView(rootView: PetView(model: model))
        container.onClick = { [weak self] in self?.showReport() }
        container.onMoved = { origin in Settings.petOrigin = origin }
        container.menuProvider = { [weak self] in self?.buildContextMenu() ?? NSMenu() }
        container.hitRectProvider = { [weak self] in
            PetLayout.hitRect(for: self?.model.mood ?? .normal)
        }

        panel = makePetPanel(contentView: container)
        panel.setFrameOrigin(initialOrigin())
        panel.orderFrontRegardless()
    }

    /// 上次放在哪就放回哪；第一次放在屏幕右下角
    private func initialOrigin() -> NSPoint {
        let size = PetLayout.windowSize
        if let saved = Settings.petOrigin,
           NSScreen.screens.contains(where: { $0.visibleFrame.insetBy(dx: -40, dy: -40).contains(saved) }) {
            return saved
        }
        let frame = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        return NSPoint(x: frame.maxX - size.width - 30, y: frame.minY + 10)
    }

    // MARK: - 截图 → 吃掉 → 改名

    private func handleScreenshot(_ url: URL) {
        model.startChewing()
        let mode = Settings.namingMode
        let key = Settings.apiKey
        let claudeModel = Settings.claudeModel
        let context = ActivityTracker.currentContext()

        Task { @MainActor [weak self] in
            let result = await Namer.suggestName(for: url, mode: mode, apiKey: key, model: claudeModel,
                                                 appName: context.app, windowTitle: context.title)
            self?.rename(url, to: result.name, method: result.method)
        }
    }

    private func rename(_ url: URL, to name: String, method: String) {
        let fm = FileManager.default
        guard fm.fileExists(atPath: url.path) else {
            model.finishEating(label: nil)   // 截图已经被你挪走或删掉了
            return
        }

        let attrs = try? fm.attributesOfItem(atPath: url.path)
        let taken = (attrs?[.creationDate] as? Date) ?? Date()
        let f = DateFormatter()
        f.dateFormat = "MM-dd HHmm"
        let stamp = f.string(from: taken)
        let ext = url.pathExtension
        let dir = url.deletingLastPathComponent()

        var target = dir.appendingPathComponent("\(name) \(stamp).\(ext)")
        var n = 2
        while fm.fileExists(atPath: target.path) {
            target = dir.appendingPathComponent("\(name) \(stamp) \(n).\(ext)")
            n += 1
        }

        watcher.markKnown(target.lastPathComponent)
        do {
            try fm.moveItem(at: url, to: target)
        } catch {
            model.finishEating(label: nil)
            model.say("改名失败了…")
            return
        }

        store.addShot(ShotRecord(time: Date(),
                                 originalName: url.lastPathComponent,
                                 newName: target.lastPathComponent,
                                 path: target.path,
                                 method: method))
        model.score = store.today.score
        model.finishEating(label: name)
    }

    // MARK: - 今日报告

    @objc func showReport() {
        if reportWindow == nil {
            let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 500, height: 640),
                             styleMask: [.titled, .closable, .miniaturizable, .resizable],
                             backing: .buffered,
                             defer: false)
            w.title = "🐷 小猪的今日报告"
            w.isReleasedWhenClosed = false
            w.contentView = NSHostingView(rootView: ReportView(store: store, model: model))
            w.center()
            reportWindow = w
        }
        NSApp.activate(ignoringOtherApps: true)
        reportWindow?.makeKeyAndOrderFront(nil)
    }

    // MARK: - 右键菜单

    private func item(_ title: String, _ action: Selector) -> NSMenuItem {
        let i = NSMenuItem(title: title, action: action, keyEquivalent: "")
        i.target = self
        return i
    }

    private func buildContextMenu() -> NSMenu {
        let menu = NSMenu()
        menu.addItem(item("今日报告", #selector(showReport)))
        menu.addItem(.separator())

        let naming = NSMenuItem(title: "截图命名方式", action: nil, keyEquivalent: "")
        let namingMenu = NSMenu()
        let auto = item("自动（推荐：有 Ollama 用 Ollama）", #selector(useAuto))
        auto.state = Settings.namingMode == .auto ? .on : .off
        let local = item("本地规则（免费、最快）", #selector(useLocal))
        local.state = Settings.namingMode == .local ? .on : .off
        let ollama = item("本地 AI · Ollama（免费、看得懂图）", #selector(useOllama))
        ollama.state = Settings.namingMode == .ollama ? .on : .off
        let claude = item("Claude API（更准）", #selector(useClaude))
        claude.state = Settings.namingMode == .claude ? .on : .off
        namingMenu.addItem(auto)
        namingMenu.addItem(local)
        namingMenu.addItem(ollama)
        namingMenu.addItem(claude)
        namingMenu.addItem(.separator())
        namingMenu.addItem(item("设置 Claude API Key…", #selector(askForAPIKey)))
        naming.submenu = namingMenu
        menu.addItem(naming)

        menu.addItem(item("打开截图文件夹", #selector(openScreenshotFolder)))
        let recording = item("记录活动和截图改名", #selector(togglePause))
        recording.state = tracker.paused ? .off : .on
        menu.addItem(recording)
        if !tracker.paused && !ActivityTracker.isTrusted {
            menu.addItem(item("打开辅助功能设置…", #selector(guideToAccessibility)))
        }

        let test = NSMenuItem(title: "测试", action: nil, keyEquivalent: "")
        let testMenu = NSMenu()
        testMenu.addItem(item("喂一口（饱食值 +60）", #selector(feed)))
        testMenu.addItem(.separator())
        for mood in Mood.allCases {
            let i = item("看看：\(mood.label)", #selector(forceMood(_:)))
            i.representedObject = mood.rawValue
            i.state = model.forcedMood == mood ? .on : .off
            testMenu.addItem(i)
        }
        testMenu.addItem(item("恢复自动", #selector(clearForcedMood)))
        testMenu.addItem(.separator())
        testMenu.addItem(item("清空今天的记录", #selector(resetToday)))
        test.submenu = testMenu
        menu.addItem(test)

        menu.addItem(.separator())
        menu.addItem(item("退出", #selector(quit)))
        return menu
    }

    @objc private func useAuto() { Settings.namingMode = .auto }

    @objc private func useLocal() { Settings.namingMode = .local }

    @objc private func useOllama() {
        Settings.namingMode = .ollama
        model.say("用 Ollama 起名啦，第一张会慢一点")
    }

    @objc private func useClaude() {
        if (Settings.apiKey ?? "").isEmpty { askForAPIKey() }
        if !(Settings.apiKey ?? "").isEmpty { Settings.namingMode = .claude }
    }

    @objc private func askForAPIKey() {
        NSApp.activate(ignoringOtherApps: true)
        let alert = NSAlert()
        alert.messageText = "设置 Claude API Key"
        alert.informativeText = "在 console.anthropic.com 创建 Key。它只保存在这台电脑上。"
        let field = NSSecureTextField(frame: NSRect(x: 0, y: 0, width: 300, height: 24))
        field.stringValue = Settings.apiKey ?? ""
        field.placeholderString = "sk-ant-..."
        alert.accessoryView = field
        alert.addButton(withTitle: "保存")
        alert.addButton(withTitle: "取消")
        alert.window.initialFirstResponder = field
        if alert.runModal() == .alertFirstButtonReturn {
            let key = field.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
            Settings.apiKey = key.isEmpty ? nil : key
        }
    }

    @objc private func openScreenshotFolder() {
        NSWorkspace.shared.open(watcher.folder)
    }

    @objc private func togglePause() {
        let turningOn = tracker.paused
        applyRecording(turningOn, announce: true)
        if turningOn && !ActivityTracker.isTrusted { guideToAccessibility() }
    }

    @objc private func feed() {
        store.addBonus(60)
        model.score = store.today.score
        model.say("好吃！")
    }

    @objc private func forceMood(_ sender: NSMenuItem) {
        guard let raw = sender.representedObject as? String, let mood = Mood(rawValue: raw) else { return }
        model.forcedMood = mood
    }

    @objc private func clearForcedMood() { model.forcedMood = nil }

    @objc private func resetToday() {
        store.resetToday()
        model.score = 0
        model.say("新的一天，我又饿了")
    }

    @objc private func quit() { NSApp.terminate(nil) }

    // MARK: - 主菜单（让 API Key 输入框能用 ⌘V 粘贴）

    private func buildMainMenu() {
        let main = NSMenu()

        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "退出 PigPet", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        main.addItem(appItem)

        let editItem = NSMenuItem()
        let editMenu = NSMenu(title: "编辑")
        editMenu.addItem(withTitle: "剪切", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "拷贝", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "粘贴", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "全选", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = editMenu
        main.addItem(editItem)

        NSApp.mainMenu = main
    }
}
