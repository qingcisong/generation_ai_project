import SwiftUI
import AppKit

/// 点击小猪弹出的“今日报告”
struct ReportView: View {
    @ObservedObject var store: LogStore
    @ObservedObject var model: PetModel

    private var log: DayLog { store.today }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                header
                stats
                if !appUsage.isEmpty { usageSection }
                shotsSection
                Text("小猪桌宠 · Qingci Song（宋青瓷）· Generation AI 项目 · 黄老师")
                    .font(.caption2)
                    .foregroundStyle(.tertiary)
                    .frame(maxWidth: .infinity)
                    .padding(.top, 8)
            }
            .padding(22)
        }
        .frame(minWidth: 460, minHeight: 560)
    }

    // MARK: 顶部

    private var header: some View {
        HStack(spacing: 14) {
            Image(nsImage: Sprites.image(model.mood.spriteName))
                .resizable()
                .aspectRatio(contentMode: .fit)
                .frame(width: 76, height: 76)
            VStack(alignment: .leading, spacing: 4) {
                Text("今天的小猪 · \(model.mood.label)")
                    .font(.title2.bold())
                Text(summary)
                    .foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private var summary: String {
        let moodLine: String
        switch model.mood {
        case .sleeping: moodLine = "我先睡一会儿 zzz"
        case .eating: moodLine = "我正在吃东西！"
        case .normal: moodLine = log.score < 30 ? "今天才刚开始，我还饿着呢。" : "吃了一点，还能再吃。"
        case .full: moodLine = "我吃饱啦～"
        case .ascending: moodLine = "吃太多了…我飘起来了。"
        case .balloon: moodLine = "我已经变成气球了，快拉住我！"
        }
        return "今天你在电脑前忙了 \(duration(log.activeSeconds))，喂了我 \(log.shots.count) 张截图。\(moodLine)"
    }

    private var stats: some View {
        HStack(spacing: 10) {
            StatCard(title: "活跃时间", value: duration(log.activeSeconds))
            StatCard(title: "截图", value: "\(log.shots.count) 张")
            StatCard(title: "饱食值", value: "\(Int(log.score))")
            StatCard(title: "换了几件事", value: "\(log.switches)")
        }
    }

    // MARK: 用得最多的 App

    private struct AppUsage: Identifiable {
        let app: String
        let seconds: Double
        var id: String { app }
    }

    private var appUsage: [AppUsage] {
        var totals: [String: Double] = [:]
        for s in log.segments {
            totals[s.app, default: 0] += s.end.timeIntervalSince(s.start)
        }
        return totals.sorted { $0.value > $1.value }.prefix(6).map { AppUsage(app: $0.key, seconds: $0.value) }
    }

    private var usageSection: some View {
        let maxValue = appUsage.first?.seconds ?? 1
        return VStack(alignment: .leading, spacing: 8) {
            SectionTitle(text: "用得最多的 App")
            ForEach(appUsage) { item in
                HStack(spacing: 10) {
                    Text(item.app)
                        .lineLimit(1)
                        .frame(width: 130, alignment: .leading)
                    GeometryReader { geo in
                        RoundedRectangle(cornerRadius: 4)
                            .fill(Color.pink.opacity(0.55))
                            .frame(width: max(4, geo.size.width * CGFloat(item.seconds / maxValue)))
                    }
                    .frame(height: 12)
                    Text(duration(item.seconds))
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(.secondary)
                        .frame(width: 80, alignment: .trailing)
                }
            }
        }
    }

    // MARK: 截图

    private var shotsSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionTitle(text: "今天吃掉的截图")
            if log.shots.isEmpty {
                Text("还没有截图。按 ⌘⇧4 截一张，我来帮你起名字。")
                    .foregroundStyle(.secondary)
            }
            ForEach(Array(log.shots.reversed())) { shot in
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(shot.newName).lineLimit(1)
                        Text("\(clock(shot.time)) · 原名 \(shot.originalName) · \(shot.method)")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                    Spacer()
                    Button("在访达中显示") {
                        NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: shot.path)])
                    }
                    .controlSize(.small)
                }
            }
        }
    }

    // MARK: 小工具

    private func duration(_ seconds: Double) -> String {
        let mins = Int(seconds / 60)
        if mins < 60 { return "\(mins) 分钟" }
        return "\(mins / 60) 小时 \(mins % 60) 分"
    }

    private func clock(_ date: Date) -> String {
        let f = DateFormatter()
        f.dateFormat = "HH:mm"
        return f.string(from: date)
    }
}

private struct StatCard: View {
    let title: String
    let value: String

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.caption).foregroundStyle(.secondary)
            Text(value).font(.headline)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(10)
        .background(RoundedRectangle(cornerRadius: 10).fill(Color.pink.opacity(0.10)))
    }
}

private struct SectionTitle: View {
    let text: String
    var body: some View {
        Text(text).font(.headline)
    }
}
