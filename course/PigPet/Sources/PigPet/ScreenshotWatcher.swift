import Foundation

/// 每 2 秒看一眼截图文件夹，发现新截图（而且已经写完）就交给小猪
final class ScreenshotWatcher {
    let folder: URL
    private var known = Set<String>()
    private var pendingSizes: [String: Int] = [:]
    private var timer: Timer?
    var enabled = true           // 关掉时完全不看截图文件夹
    private var primed = false   // 第一次成功读到文件夹之前，什么都不改
    private let onNew: (URL) -> Void

    static let prefixes = ["Screenshot", "Screen Shot", "截屏", "屏幕快照", "屏幕截图", "螢幕截圖", "スクリーンショット"]
    static let extensions: Set<String> = ["png", "jpg", "jpeg", "heic", "tiff"]

    init(folder: URL, onNew: @escaping (URL) -> Void) {
        self.folder = folder
        self.onNew = onNew
    }

    /// 系统截图存在哪：优先读“截屏”App 里的设置，否则默认桌面
    static func screenshotFolder() -> URL {
        if let loc = UserDefaults(suiteName: "com.apple.screencapture")?.string(forKey: "location") {
            let path = (loc as NSString).expandingTildeInPath
            var isDir: ObjCBool = false
            if FileManager.default.fileExists(atPath: path, isDirectory: &isDir), isDir.boolValue {
                return URL(fileURLWithPath: path, isDirectory: true)
            }
        }
        return FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Desktop", isDirectory: true)
    }

    func start() {
        if enabled { prime() }
        timer = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in
            self?.scan()
        }
    }

    /// 改名后的新文件名记下来，免得被当成新截图再吃一次
    func markKnown(_ name: String) {
        known.insert(name)
    }

    static func isScreenshotName(_ name: String) -> Bool {
        let ext = (name as NSString).pathExtension.lowercased()
        return extensions.contains(ext) && prefixes.contains { name.hasPrefix($0) }
    }

    private func listNames() -> [String]? {
        try? FileManager.default.contentsOfDirectory(atPath: folder.path)
    }

    /// 启动前已经在的截图不动（如果还没拿到文件夹权限，就等拿到后再记）
    private func prime() {
        guard let names = listNames() else { return }
        known = Set(names)
        primed = true
    }

    private func scan() {
        // 关着的时候完全不碰截图文件夹（也就不会弹“访问桌面”的权限）；
        // 重新打开时先记下已有的文件，所以关着期间的截图不会被回头改名
        guard enabled else { primed = false; return }
        guard primed else { prime(); return }
        for name in listNames() ?? [] where !known.contains(name) {
            if name.hasPrefix(".") { continue }   // 系统正在写的临时文件
            guard Self.isScreenshotName(name) else {
                known.insert(name)
                continue
            }
            let url = folder.appendingPathComponent(name)
            let attrs = try? FileManager.default.attributesOfItem(atPath: url.path)
            let size = (attrs?[.size] as? NSNumber)?.intValue ?? -1

            // 连续两次大小一样，说明写完了
            if size > 0, pendingSizes[name] == size {
                pendingSizes.removeValue(forKey: name)
                known.insert(name)
                onNew(url)
            } else {
                pendingSizes[name] = size
            }
        }
    }
}
