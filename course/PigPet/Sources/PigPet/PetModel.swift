import Foundation
import CoreGraphics

/// 小猪的“大脑”：根据饱食值、你有没有在用电脑、有没有在吃截图，决定现在是什么形态
final class PetModel: ObservableObject {
    @Published var score: Double = 0 { didSet { refresh() } }
    @Published private(set) var mood: Mood = .normal
    @Published private(set) var bubble: String?
    /// 测试用：强制显示某个形态（右键菜单 → 测试）
    @Published var forcedMood: Mood? { didSet { refresh() } }

    private var eatingUntil: Date?
    private var bubbleUntil: Date?
    private var timer: Timer?

    init() {
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            self?.refresh()
        }
    }

    /// 本色形态下，越接近“吃饱了”越胖（横向最多胖 22%）
    var fatness: CGFloat {
        1 + 0.22 * CGFloat(min(score / Thresholds.full, 1))
    }

    func say(_ text: String, seconds: Double = 5) {
        bubble = text
        bubbleUntil = Date().addingTimeInterval(seconds)
    }

    /// 发现新截图：开始嚼（最多嚼 30 秒，等名字想好）
    func startChewing() {
        eatingUntil = Date().addingTimeInterval(30)
        say("嚼嚼嚼…", seconds: 30)
        refresh()
    }

    func finishEating(label: String?) {
        eatingUntil = Date().addingTimeInterval(3)
        if let label {
            say("吃掉了：\(label)", seconds: 6)
        } else {
            bubble = nil
        }
        refresh()
    }

    func refresh() {
        let now = Date()
        if let until = bubbleUntil, until < now {
            bubble = nil
            bubbleUntil = nil
        }

        let next: Mood
        if let forced = forcedMood {
            next = forced
        } else if let until = eatingUntil, until > now {
            next = .eating
        } else if ActivityTracker.idleSeconds() > Thresholds.sleepAfterIdle {
            next = .sleeping
        } else if score >= Thresholds.balloon {
            next = .balloon
        } else if score >= Thresholds.ascend {
            next = .ascending
        } else if score >= Thresholds.full {
            next = .full
        } else {
            next = .normal
        }

        guard next != mood else { return }
        let previous = mood
        mood = next

        // 第一次长到新的一档时说句话
        guard forcedMood == nil, previous != .sleeping, previous != .eating else { return }
        switch next {
        case .full: say("吃饱啦～")
        case .ascending: say("吃太多了…我要飘起来了")
        case .balloon: say("我变成气球了！快拉住我")
        default: break
        }
    }
}
