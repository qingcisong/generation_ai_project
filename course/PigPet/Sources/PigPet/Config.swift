import AppKit

/// 小猪的所有形态
enum Mood: String, CaseIterable {
    case normal      // 本色
    case sleeping    // 睡觉
    case eating      // 正在吃东西
    case full        // 吃饱了
    case ascending   // 因为太胖在升天
    case balloon     // 变成气球，被绳子拉住

    var label: String {
        switch self {
        case .normal: return "本色"
        case .sleeping: return "睡觉"
        case .eating: return "正在吃东西"
        case .full: return "吃饱了"
        case .ascending: return "升天"
        case .balloon: return "气球"
        }
    }

    /// 用哪张图片（升天暂时用“吃饱了”的图 + 程序画的光环和翅膀）
    var spriteName: String {
        switch self {
        case .normal: return "base"
        case .sleeping: return "sleep"
        case .eating: return "eat"
        case .full, .ascending: return "full"
        case .balloon: return "balloon"
        }
    }

    /// 显示高度（pt）。宽度按图片比例自动算
    var displayHeight: CGFloat {
        switch self {
        case .normal: return 165
        case .sleeping: return 140
        case .eating: return 142
        case .full, .ascending: return 146
        case .balloon: return 290
        }
    }
}

/// 饱食值的规则 —— 想调节奏改这里
enum Thresholds {
    static let full: Double = 120        // 约 2 小时活跃 → 吃饱了
    static let ascend: Double = 300      // 约 5 小时 → 升天
    static let balloon: Double = 480     // 约 8 小时 → 气球
    static let perActiveMinute: Double = 1
    static let perScreenshot: Double = 3
    static let perSwitch: Double = 0.3   // 每换一件事
    static let sleepAfterIdle: Double = 180     // 3 分钟没碰电脑 → 睡觉
    static let activeIfIdleBelow: Double = 60   // 1 分钟内动过键鼠才算“在做事”
}

enum PetLayout {
    static let windowSize = CGSize(width: 240, height: 340)

    /// 能点到小猪的区域（窗口坐标，原点在左下角）
    static func hitRect(for mood: Mood) -> CGRect {
        let w = windowSize.width, h = windowSize.height
        switch mood {
        case .balloon: return CGRect(x: 15, y: 0, width: w - 30, height: h)
        case .ascending: return CGRect(x: 25, y: 0, width: w - 50, height: 240)
        default: return CGRect(x: 30, y: 0, width: w - 60, height: 195)
        }
    }
}

enum NamingMode: String {
    case auto     // 默认：装了 Ollama 就用它，没装就用本地规则。同学打开就能用，不用设置
    case local, ollama, claude
}

enum Settings {
    private static let d = UserDefaults.standard

    static var namingMode: NamingMode {
        get { NamingMode(rawValue: d.string(forKey: "namingMode") ?? "") ?? .auto }
        set { d.set(newValue.rawValue, forKey: "namingMode") }
    }

    /// 原型阶段先存在 UserDefaults（只在本机）。正式版应改用钥匙串 Keychain
    static var apiKey: String? {
        get { d.string(forKey: "claudeAPIKey") }
        set { d.set(newValue, forKey: "claudeAPIKey") }
    }

    static var claudeModel: String {
        d.string(forKey: "claudeModel") ?? "claude-haiku-5-5"
    }

    /// Ollama 里用哪个能看图的模型（qwen2.5vl 中文好；也可以换成 gemma3:4b 等）
    static var ollamaModel: String {
        d.string(forKey: "ollamaModel") ?? "qwen2.5vl:3b"
    }

    /// 是否记录活动、给截图改名。nil = 第一次打开，还没问过
    static var recordingEnabled: Bool? {
        get { d.object(forKey: "recordingEnabled") as? Bool }
        set { d.set(newValue, forKey: "recordingEnabled") }
    }

    static var petOrigin: NSPoint? {
        get { d.string(forKey: "petOrigin").map { NSPointFromString($0) } }
        set { d.set(newValue.map { NSStringFromPoint($0) }, forKey: "petOrigin") }
    }
}

enum Sprites {
    private static var cache: [String: NSImage] = [:]

    static func image(_ name: String) -> NSImage {
        if let img = cache[name] { return img }
        // 打包成 .app 时图片在 Contents/Resources；用 swift run 时在 Bundle.module
        guard let url = Bundle.main.url(forResource: name, withExtension: "png")
                ?? Bundle.module.url(forResource: name, withExtension: "png"),
              let img = NSImage(contentsOf: url) else { return NSImage() }
        cache[name] = img
        return img
    }
}
