import SwiftUI

struct PetView: View {
    @ObservedObject var model: PetModel

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1.0 / 30.0)) { context in
            let t = context.date.timeIntervalSinceReferenceDate
            VStack(spacing: 6) {
                Spacer(minLength: 0)
                if let text = model.bubble {
                    BubbleView(text: text)
                        .transition(.opacity)
                }
                PetSprite(mood: model.mood, fatness: model.fatness, t: t)
            }
            .frame(width: PetLayout.windowSize.width, height: PetLayout.windowSize.height, alignment: .bottom)
        }
    }
}

struct BubbleView: View {
    let text: String

    var body: some View {
        Text(text)
            .font(.system(size: 12, weight: .medium, design: .rounded))
            .foregroundColor(Color(red: 0.45, green: 0.25, blue: 0.30))
            .lineLimit(2)
            .multilineTextAlignment(.center)
            .padding(.horizontal, 10)
            .padding(.vertical, 6)
            .background(RoundedRectangle(cornerRadius: 10).fill(Color.white.opacity(0.95)))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.pink.opacity(0.45), lineWidth: 1))
            .frame(maxWidth: 220)
    }
}

/// 每个形态的小动作：呼吸、嚼、摇、飘
struct PetSprite: View {
    let mood: Mood
    let fatness: CGFloat
    let t: Double

    private struct Motion {
        var sx: CGFloat = 1
        var sy: CGFloat = 1
        var rotation: Double = 0
        var dy: CGFloat = 0
    }

    private var motion: Motion {
        var m = Motion()
        switch mood {
        case .normal:
            let b = 0.015 * sin(t * 2)
            m.sx = fatness * (1 - b * 0.5)
            m.sy = 1 + b
        case .sleeping:
            let b = 0.03 * sin(t * 1.2)
            m.sx = 1 + b
            m.sy = 1 + b * 0.4
        case .eating:
            let chew = abs(sin(t * 9))
            m.dy = -3 * chew
            m.sy = 1 - 0.02 * chew
        case .full:
            m.rotation = 2 * sin(t * 1.4)
            m.sy = 1 + 0.012 * sin(t * 2)
        case .ascending:
            m.dy = -30 - 12 * sin(t * 1.3)
            m.rotation = 3 * sin(t * 0.9)
        case .balloon:
            m.rotation = 5 * sin(t * 0.8)
            m.dy = -6 * sin(t * 1.1)
        }
        return m
    }

    var body: some View {
        let m = motion
        return ZStack {
            if mood == .ascending { wings }
            Image(nsImage: Sprites.image(mood.spriteName))
                .resizable()
                .interpolation(.high)
                .aspectRatio(contentMode: .fit)
                .frame(height: mood.displayHeight)
                .scaleEffect(x: m.sx, y: m.sy, anchor: .bottom)
                .overlay(alignment: .top) {
                    if mood == .ascending { halo }
                }
                .overlay(alignment: .topTrailing) {
                    if mood == .sleeping { zzz }
                }
                .overlay(alignment: .top) {
                    if mood == .ascending { sparkles }
                }
        }
        .rotationEffect(.degrees(m.rotation), anchor: .bottom)
        .offset(y: m.dy)
    }

    // 升天：光环
    private var halo: some View {
        Ellipse()
            .stroke(Color(red: 1.0, green: 0.85, blue: 0.35), lineWidth: 4)
            .shadow(color: Color.yellow.opacity(0.8), radius: 6)
            .frame(width: 66, height: 16)
            .offset(y: -16 + 2 * sin(t * 3))
    }

    // 升天：一对扑腾的小翅膀
    private var wings: some View {
        let flap = 18 + 14 * sin(t * 8)
        return HStack(spacing: 96) {
            wing.rotationEffect(.degrees(-flap), anchor: .trailing)
            wing.rotationEffect(.degrees(flap), anchor: .leading)
        }
        .offset(y: -mood.displayHeight * 0.18)
    }

    private var wing: some View {
        Ellipse()
            .fill(Color.white.opacity(0.95))
            .overlay(Ellipse().stroke(Color.pink.opacity(0.35), lineWidth: 1.5))
            .frame(width: 46, height: 28)
    }

    private var sparkles: some View {
        ZStack {
            ForEach(0..<3, id: \.self) { i in
                let phase = (t * 0.4 + Double(i) / 3).truncatingRemainder(dividingBy: 1)
                Text("✨")
                    .font(.system(size: 12))
                    .opacity(1 - phase)
                    .offset(x: CGFloat(i - 1) * 55, y: -20 - CGFloat(phase) * 40)
            }
        }
    }

    // 睡觉：飘出来的 z
    private var zzz: some View {
        ZStack {
            ForEach(0..<3, id: \.self) { i in
                let phase = (t * 0.35 + Double(i) / 3).truncatingRemainder(dividingBy: 1)
                Text("z")
                    .font(.system(size: 12 + CGFloat(phase) * 10, weight: .bold, design: .rounded))
                    .foregroundColor(Color(red: 0.55, green: 0.55, blue: 0.75))
                    .opacity(1 - phase)
                    .offset(x: CGFloat(phase) * 22, y: -CGFloat(phase) * 40)
            }
        }
        .offset(x: 6, y: 6)
    }
}
