import Foundation

/// 一段连续在做的事：哪个 App、哪个窗口
struct Segment: Codable, Identifiable {
    var id = UUID()
    var start: Date
    var end: Date
    var app: String
    var title: String
}

/// 一张被改名的截图
struct ShotRecord: Codable, Identifiable {
    var id = UUID()
    var time: Date
    var originalName: String
    var newName: String
    var path: String
    var method: String
}

struct DayLog: Codable {
    var day: String
    var segments: [Segment] = []
    var shots: [ShotRecord] = []
    var activeSeconds: Double = 0
    var score: Double = 0
    var switches: Int = 0

    static func key(for date: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from: date)
    }
}

/// 每天一个 JSON 文件，存在 ~/Library/Application Support/PigPet/logs/
final class LogStore: ObservableObject {
    @Published private(set) var today: DayLog
    let folder: URL
    private var dirty = false
    private var timer: Timer?

    init() {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("PigPet/logs", isDirectory: true)
        try? FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
        folder = base
        let key = DayLog.key(for: Date())
        today = LogStore.load(key, in: base) ?? DayLog(day: key)
        timer = Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { [weak self] _ in
            self?.saveIfDirty()
        }
    }

    private static func load(_ key: String, in folder: URL) -> DayLog? {
        let url = folder.appendingPathComponent("\(key).json")
        guard let data = try? Data(contentsOf: url) else { return nil }
        let dec = JSONDecoder()
        dec.dateDecodingStrategy = .iso8601
        return try? dec.decode(DayLog.self, from: data)
    }

    /// 过了半夜 12 点：存好昨天，开始新的一天（小猪会变回瘦瘦的）
    func rolloverIfNeeded() {
        let key = DayLog.key(for: Date())
        if key != today.day {
            save()
            today = DayLog(day: key)
        }
    }

    func recordActivity(app: String, title: String, interval: Double) {
        let now = Date()
        today.activeSeconds += interval
        today.score += Thresholds.perActiveMinute * interval / 60

        if let last = today.segments.last,
           last.app == app, last.title == title,
           now.timeIntervalSince(last.end) < interval * 3 {
            today.segments[today.segments.count - 1].end = now
        } else {
            if !today.segments.isEmpty {
                today.switches += 1
                today.score += Thresholds.perSwitch
            }
            today.segments.append(Segment(start: now.addingTimeInterval(-interval), end: now, app: app, title: title))
        }
        dirty = true
    }

    func addShot(_ shot: ShotRecord) {
        today.shots.append(shot)
        today.score += Thresholds.perScreenshot
        save()
    }

    func addBonus(_ points: Double) {
        today.score += points
        save()
    }

    func resetToday() {
        today = DayLog(day: DayLog.key(for: Date()))
        save()
    }

    func saveIfDirty() {
        if dirty { save() }
    }

    func save() {
        let enc = JSONEncoder()
        enc.dateEncodingStrategy = .iso8601
        enc.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let data = try? enc.encode(today) else { return }
        try? data.write(to: folder.appendingPathComponent("\(today.day).json"), options: .atomic)
        dirty = false
    }
}
