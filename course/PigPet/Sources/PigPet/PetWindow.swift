import AppKit
import SwiftUI

/// 透明、无边框、永远在最上层的小窗口。不跟随鼠标，但可以拖到别处
func makePetPanel(contentView view: NSView) -> NSPanel {
    let panel = NSPanel(contentRect: NSRect(origin: .zero, size: PetLayout.windowSize),
                        styleMask: [.borderless, .nonactivatingPanel],
                        backing: .buffered,
                        defer: false)
    panel.isOpaque = false
    panel.backgroundColor = .clear
    panel.hasShadow = false
    panel.level = .floating
    panel.hidesOnDeactivate = false
    panel.isMovable = false   // 我们自己处理拖动，这样能分清“点一下”和“拖动”
    panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary]
    panel.contentView = view
    return panel
}

/// 包住 SwiftUI 小猪，负责鼠标：单击 → 报告，拖动 → 挪位置，右键 → 菜单
final class PetContainerView: NSView {
    var onClick: (() -> Void)?
    var onMoved: ((NSPoint) -> Void)?
    var menuProvider: (() -> NSMenu)?
    var hitRectProvider: (() -> CGRect)?

    private var mouseDownScreen = NSPoint.zero
    private var windowOriginAtDown = NSPoint.zero
    private var dragged = false

    init<Content: View>(rootView: Content) {
        super.init(frame: NSRect(origin: .zero, size: PetLayout.windowSize))
        wantsLayer = true
        layer?.backgroundColor = NSColor.clear.cgColor
        let hosting = NSHostingView(rootView: rootView)
        hosting.frame = bounds
        hosting.autoresizingMask = [.width, .height]
        hosting.wantsLayer = true
        hosting.layer?.backgroundColor = NSColor.clear.cgColor
        addSubview(hosting)
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    /// 只有点在小猪身上才算；SwiftUI 那层不直接收鼠标
    override func hitTest(_ point: NSPoint) -> NSView? {
        let local = convert(point, from: superview)
        guard bounds.contains(local) else { return nil }
        if let rect = hitRectProvider?(), !rect.contains(local) { return nil }
        return self
    }

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    override func mouseDown(with event: NSEvent) {
        mouseDownScreen = NSEvent.mouseLocation
        windowOriginAtDown = window?.frame.origin ?? .zero
        dragged = false
    }

    override func mouseDragged(with event: NSEvent) {
        let now = NSEvent.mouseLocation
        let dx = now.x - mouseDownScreen.x
        let dy = now.y - mouseDownScreen.y
        if !dragged, hypot(dx, dy) < 3 { return }
        dragged = true
        window?.setFrameOrigin(NSPoint(x: windowOriginAtDown.x + dx, y: windowOriginAtDown.y + dy))
    }

    override func mouseUp(with event: NSEvent) {
        if dragged {
            if let origin = window?.frame.origin { onMoved?(origin) }
        } else {
            onClick?()
        }
    }

    override func rightMouseDown(with event: NSEvent) {
        guard let menu = menuProvider?() else { return }
        NSMenu.popUpContextMenu(menu, with: event, for: self)
    }
}
