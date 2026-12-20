import AppKit
import Vision
#if canImport(FoundationModels)
import FoundationModels
#endif

/// 给截图想名字。
/// - 本地：Vision OCR 读字 →（有的话）Apple 本地模型整理成名字 → 没有就挑最大号的那行字
/// - Claude：把缩小后的截图发给 Claude API，让它看懂再起名；失败了自动退回本地
enum Namer {
    struct TextLine {
        let text: String
        let height: CGFloat      // 字的大小，标题一般更大
        let confidence: Float    // OCR 有多确定（图标常被误认成字，分数低）
        var box: CGRect = .zero  // 在截图里的位置（0~1，原点在左下角）
    }

    /// appName / windowTitle：截图时最前面的 App 和窗口标题，是最靠谱的线索
    static func suggestName(for url: URL, mode: NamingMode, apiKey: String?, model: String,
                            appName: String, windowTitle: String) async -> (name: String, method: String) {
        if mode == .claude, let key = apiKey, !key.isEmpty {
            if let raw = try? await claudeName(url: url, apiKey: key, model: model) {
                let name = sanitize(raw)
                if !name.isEmpty { return (name, "Claude") }
            }
        }

        // 自动模式也会先试 Ollama：没装或没开的话几乎立刻失败，再用本地规则
        var ollamaFailed = false
        if mode == .ollama || mode == .auto {
            if let raw = try? await ollamaName(url: url, model: Settings.ollamaModel) {
                let name = sanitize(raw)
                if !name.isEmpty { return (name, "本地 AI") }
            }
            ollamaFailed = (mode == .ollama)   // 只有手动选了 Ollama 才提示“没连上”
        }

        let local = await localName(url: url, appName: appName, windowTitle: windowTitle)
        return ollamaFailed ? (local.name, local.method + "（Ollama 没连上）") : local
    }

    /// 免费、不联网的规则：窗口标题 + OCR 读字 + 位置打分
    static func localName(url: URL, appName: String, windowTitle: String) async -> (name: String, method: String) {
        let allLines = (try? await recognizeText(url: url)) ?? []
        // Vision 的把握分常常只给 0.5，门槛不能设太高（之前 0.6 把大部分字都扔了）
        let lines = allLines.filter { $0.confidence >= 0.3 && !isEditorNoise($0.text) }
        // 窗口标题是“小猪发现截图那一刻”最前面的窗口，不一定是截图里的内容。
        // 所以只保留在截图文字里真的出现过的那部分标题。
        let title = verifiedTitle(cleanTitle(windowTitle, appName: appName), against: allLines)
        // App 名也一样：标题对上了，说明截的就是这个窗口；否则 App 名要在截图里出现过才算数
        let screenText = normalized(allLines.map(\.text).joined(separator: " "))
        let appName = (!title.isEmpty || (!appName.isEmpty && screenText.contains(normalized(appName)))) ? appName : ""

        if !lines.isEmpty || !title.isEmpty {
            if let raw = await appleModelName(lines: lines.map(\.text), windowTitle: title, appName: appName) {
                let name = sanitize(raw)
                if !name.isEmpty { return (name, "本地模型") }
            }
            let name = sanitize(heuristicName(lines, title: title, appName: appName))
            if !name.isEmpty { return (name, title.isEmpty ? "本地 OCR" : "窗口标题 + OCR") }
        }

        if let label = await classify(url: url) {
            return (sanitize("图片 " + label), "本地识别")
        }
        return ("截图", "本地")
    }

    // MARK: - 本地 OCR

    static func recognizeText(url: URL) async throws -> [TextLine] {
        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<[TextLine], Error>) in
            DispatchQueue.global(qos: .userInitiated).async {
                let request = VNRecognizeTextRequest()
                request.recognitionLevel = .accurate
                request.recognitionLanguages = ["zh-Hans", "en-US"]
                request.usesLanguageCorrection = true
                do {
                    try VNImageRequestHandler(url: url, options: [:]).perform([request])
                    let observations = (request.results ?? []).sorted {
                        // 从上到下、从左到右（Vision 的坐标原点在左下角）
                        if abs($0.boundingBox.midY - $1.boundingBox.midY) > 0.01 {
                            return $0.boundingBox.midY > $1.boundingBox.midY
                        }
                        return $0.boundingBox.minX < $1.boundingBox.minX
                    }
                    let lines = observations.compactMap { obs -> TextLine? in
                        guard let top = obs.topCandidates(1).first else { return nil }
                        return TextLine(text: top.string, height: obs.boundingBox.height,
                                        confidence: top.confidence, box: obs.boundingBox)
                    }
                    cont.resume(returning: lines)
                } catch {
                    cont.resume(throwing: error)
                }
            }
        }
    }

    /// 没字的图：用系统自带的图像分类给个大概（比如 cat、document）
    static func classify(url: URL) async -> String? {
        await withCheckedContinuation { (cont: CheckedContinuation<String?, Never>) in
            DispatchQueue.global(qos: .userInitiated).async {
                let request = VNClassifyImageRequest()
                do {
                    try VNImageRequestHandler(url: url, options: [:]).perform([request])
                    let top = (request.results ?? [])
                        .sorted { $0.confidence > $1.confidence }
                        .filter { $0.confidence > 0.3 }
                        .prefix(2)
                        .map { $0.identifier.replacingOccurrences(of: "_", with: " ") }
                    cont.resume(returning: top.isEmpty ? nil : top.joined(separator: " "))
                } catch {
                    cont.resume(returning: nil)
                }
            }
        }
    }

    /// 不用模型时：窗口标题最靠谱；没有标题就用 App 名 + 字最大的那行（一般是标题）
    static func heuristicName(_ lines: [TextLine], title: String, appName: String) -> String {
        if isCodeApp(appName) {
            return codeName(lines, title: title, appName: appName)
        }
        if !title.isEmpty {
            if let big = biggestLine(lines),
               big != title,
               !title.localizedCaseInsensitiveContains(big),
               !big.localizedCaseInsensitiveContains(title) {
                return "\(title) - \(big)"
            }
            return title
        }
        guard let big = biggestLine(lines) else { return "" }
        return appName.isEmpty ? big : "\(appName) - \(big)"
    }

    private static func isCodeApp(_ appName: String) -> Bool {
        let app = appName.lowercased()
        return app.contains("code") || app.contains("xcode") || app.contains("terminal")
            || app.contains("iterm") || app.contains("jetbrains") || app.contains("android studio")
            || app.contains("sublime") || app.contains("vim")
    }

    private static func codeName(_ lines: [TextLine], title: String, appName: String) -> String {
        let language = detectLanguage(lines, appName: appName)
        let topic = codeTopic(lines, title: title)
        if !topic.isEmpty {
            return language.isEmpty ? "代码 - \(topic)" : "\(language)代码 - \(topic)"
        }
        if !title.isEmpty {
            return language.isEmpty ? "代码 - \(title)" : "\(language)代码 - \(title)"
        }
        return language.isEmpty ? "代码截图" : "\(language)代码截图"
    }

    private static func detectLanguage(_ lines: [TextLine], appName: String) -> String {
        let text = lines.map(\.text).joined(separator: "\n").lowercased()
        let app = appName.lowercased()
        if text.contains(".swift") || text.contains("struct ") || text.contains("import foundation")
            || app.contains("xcode") { return "Swift" }
        if text.contains(".py") || text.contains("def ") || text.contains("import python") { return "Python" }
        if text.contains(".kt") || text.contains("fun ") { return "Kotlin" }
        if text.contains(".ts") || text.contains("interface ") || text.contains("const ") { return "TypeScript" }
        if text.contains(".js") || text.contains("function ") || text.contains("console.log") { return "JavaScript" }
        if text.contains(".java") || text.contains("public class ") { return "Java" }
        if text.contains(".go") || text.contains("package main") || text.contains("func ") { return "Go" }
        if text.contains(".rs") || text.contains("fn ") || text.contains("cargo") { return "Rust" }
        if text.contains(".html") || text.contains("<html") { return "HTML" }
        if text.contains(".css") || text.contains("{") && text.contains("}") && text.contains(":") { return "CSS" }
        return ""
    }

    private static func codeTopic(_ lines: [TextLine], title: String) -> String {
        let ignored = Set([
            "file", "edit", "view", "window", "help", "go", "run", "debug", "terminal",
            "explorer", "search", "source control", "extensions", "output", "problems",
            "main", "main.swift", "recents", "update"
        ])
        var candidates: [TextLine] = []
        for line in lines {
            let text = line.text.trimmingCharacters(in: .whitespacesAndNewlines)
            let lower = text.lowercased()
            guard text.count >= 4, text.count <= 50,
                  letterRatio(text) > 0.45,
                  !ignored.contains(lower),
                  !isEditorNoise(text) else { continue }

            var score = Int(line.confidence * 20)
            score += Int(line.height * 40)
            if text.contains(".swift") || text.contains(".py") || text.contains(".ts")
                || text.contains(".js") || text.contains(".java") || text.contains(".kt")
                || text.contains(".go") || text.contains(".rs") { score += 30 }
            if lower.contains("struct ") || lower.contains("class ") || lower.contains("func ")
                || lower.contains("def ") || lower.contains("function ") || lower.contains("import ") { score += 20 }
            if text.contains("_") || text.range(of: "[A-Z][a-z]+[A-Z]", options: .regularExpression) != nil { score += 8 }
            candidates.append(TextLine(text: text, height: CGFloat(score), confidence: line.confidence))
        }

        if let candidate = candidates.max(by: { $0.height < $1.height })?.text {
            let cleaned = candidate
                .components(separatedBy: CharacterSet(charactersIn: "{}();"))
                .first?
                .trimmingCharacters(in: .whitespacesAndNewlines) ?? candidate
            if cleaned.count >= 4,
               !title.localizedCaseInsensitiveContains(cleaned),
               !cleaned.localizedCaseInsensitiveContains(title) {
                return sanitize(cleaned)
            }
        }

        let titleParts = title
            .components(separatedBy: " - ")
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
            .filter { !ignored.contains($0.lowercased()) }
        return titleParts.first(where: { $0.count >= 4 }) ?? ""
    }

    /// 挑最像“标题”的那一行：字大、靠上、居中、长度适中；贴边的（侧边栏、工具栏）和网址扣分
    private static func biggestLine(_ lines: [TextLine]) -> String? {
        let noise: Set<String> = ["File", "Edit", "View", "Window", "Help", "Go", "History", "Bookmarks",
                                  "文件", "编辑", "显示", "窗口", "帮助", "前往", "历史记录", "书签"]
        let candidates = lines
            .map { TextLine(text: $0.text.trimmingCharacters(in: .whitespaces), height: $0.height,
                            confidence: $0.confidence, box: $0.box) }
            .filter { $0.text.count >= 3 && $0.text.count <= 60 && !noise.contains($0.text)
                && letterRatio($0.text) > 0.5 && !looksLikeURL($0.text) }
        guard !candidates.isEmpty else { return nil }

        let heights = candidates.map(\.height).sorted()
        let median = max(heights[heights.count / 2], 0.0001)
        return candidates.max { titleScore($0, median: median) < titleScore($1, median: median) }?.text
    }

    static func titleScore(_ line: TextLine, median: CGFloat) -> Double {
        let b = line.box
        var score = Double(line.height / median) * 3          // 比一般的字大多少
        if b.midY > 0.92 { score -= 2 }                        // 最顶上：标题栏、标签页、网址栏
        else if b.midY > 0.7 { score += 3 }                    // 上部：标题常在这里
        else if b.midY > 0.4 { score += 0.5 }
        if abs(b.midX - 0.5) < 0.15 { score += 1.5 }           // 居中
        if b.minX > 0.7 || b.maxX < 0.3 { score -= 2 }         // 贴在左右两边：侧边栏、属性栏
        if (8...50).contains(line.text.count) { score += 1 }   // 长度像个标题
        return score
    }

    private static func looksLikeURL(_ s: String) -> Bool {
        let lower = s.lowercased()
        return lower.contains("://") || lower.contains("www.") || lower.contains(".com")
            || lower.contains(".ai/") || s.filter { $0 == "/" }.count >= 2
    }

    /// 标题按 " - " 拆开，只留下截图里能读到的部分；一部分都对不上就当没有标题
    static func verifiedTitle(_ title: String, against lines: [TextLine]) -> String {
        guard !title.isEmpty else { return "" }
        let screenText = normalized(lines.map(\.text).joined(separator: " "))
        guard !screenText.isEmpty else { return "" }
        let parts = title.components(separatedBy: " - ")
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { part in
                let p = normalized(part)
                return p.count >= 3 && screenText.contains(p)
            }
        return parts.joined(separator: " - ")
    }

    /// 比较时忽略大小写和空格（OCR 常常多读或少读空格）
    private static func normalized(_ s: String) -> String {
        s.lowercased().filter { !$0.isWhitespace }
    }

    /// 编辑器状态栏这类字（Ln 15 Col 1、UTF-8、Spaces 4）不适合当名字
    static func isEditorNoise(_ s: String) -> Bool {
        let markers = ["Ln ", "Col ", "UTF-8", "Spaces:", "Spaces ", "CRLF", " LF"]
        return markers.filter { s.contains($0) }.count >= 2
    }

    /// 去掉窗口标题里重复的 App 名，比如 "README.md — Google Chrome" → "README.md"
    static func cleanTitle(_ raw: String, appName: String) -> String {
        let t = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return "" }
        var parts = t.components(separatedBy: " — ").flatMap { $0.components(separatedBy: " - ") }
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
        if !appName.isEmpty {
            parts.removeAll { $0.localizedCaseInsensitiveContains(appName) || appName.localizedCaseInsensitiveContains($0) }
        }
        parts.removeAll { $0 == "Visual Studio Code" || $0 == "Code" }
        return parts.prefix(2).joined(separator: " - ")
    }

    private static func letterRatio(_ s: String) -> Double {
        guard !s.isEmpty else { return 0 }
        let letters = s.filter { $0.isLetter }.count
        return Double(letters) / Double(s.count)
    }

    // MARK: - Apple 本地模型（macOS 26 + Apple 芯片 + 开启 Apple Intelligence 才有）

    static func appleModelName(lines: [String], windowTitle: String, appName: String) async -> String? {
        #if canImport(FoundationModels)
        if #available(macOS 26.0, *) {
            guard case .available = SystemLanguageModel.default.availability else { return nil }
            let text = String(lines.joined(separator: "\n").prefix(1500))
            let session = LanguageModelSession(instructions: """
            你负责给电脑截图起文件名。根据截图中的文字和窗口上下文判断截图的主题或任务，\
            不要只抄 App 名、菜单名或窗口标题。代码截图请说明语言和大致功能；网页或文档\
            请说明页面主题。起一个简短具体的名字（中文不超过15个字，或英文不超过6个词）。\
            只输出名字本身，不要引号、标点和扩展名。
            """)
            do {
                let response = try await session.respond(to: """
                截图时正在用的 App：\(appName)
                窗口标题：\(windowTitle)
                截图中的文字：
                \(text)
                """)
                return response.content
            } catch {
                return nil
            }
        }
        #endif
        return nil
    }

    // MARK: - 本地 AI（Ollama，免费、不联网，需要先装 Ollama 并下载模型）

    static func ollamaName(url: URL, model: String) async throws -> String {
        guard let jpeg = downscaledJPEG(url: url, maxPixel: 1024) else { throw NamerError.badImage }
        let prompt = """
        这是一张电脑截图。请看懂截图实际展示的内容，给它起一个简短、具体的文件名，\
        说明主题或在做的事（比如文档标题、网页主题、代码功能）。\
        不要只写 App 名、菜单名或“截图”。中文不超过15个字；内容主要是英文时可以用英文，不超过6个词。\
        只输出文件名本身，不要引号、标点、解释和扩展名。
        """
        let body: [String: Any] = [
            "model": model,
            "prompt": prompt,
            "images": [jpeg.base64EncodedString()],
            "stream": false,
            "options": ["temperature": 0.2, "num_predict": 40]
        ]

        // 用 127.0.0.1 而不是 localhost：Ollama 只在本机运行，截图不出电脑
        var request = URLRequest(url: URL(string: "http://127.0.0.1:11434/api/generate")!)
        request.httpMethod = "POST"
        request.timeoutInterval = 90   // 第一次要把模型载入内存，会慢一些
        request.setValue("application/json", forHTTPHeaderField: "content-type")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await URLSession.shared.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard status == 200,
              let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let text = json["response"] as? String
        else { throw NamerError.badResponse(status) }
        return text
    }

    // MARK: - Claude API

    enum NamerError: Error { case badImage, badResponse(Int) }

    static func claudeName(url: URL, apiKey: String, model: String) async throws -> String {
        guard let jpeg = downscaledJPEG(url: url, maxPixel: 1024) else { throw NamerError.badImage }

        let prompt = """
        这是一张电脑截图。请理解截图实际展示的内容，并给它起一个简短、具体的文件名。\
        优先描述主题、任务或功能，不要只抄 App 名、菜单名或窗口标题。代码截图请说明语言和功能；\
        网页或文档请说明页面主题（中文不超过15个字；如果内容主要是英文，可以用英文，不超过6个词）。\
        只输出文件名本身，不要引号、标点和扩展名。
        """
        let body: [String: Any] = [
            "model": model,
            "max_tokens": 60,
            "messages": [[
                "role": "user",
                "content": [
                    ["type": "image",
                     "source": ["type": "base64", "media_type": "image/jpeg", "data": jpeg.base64EncodedString()]],
                    ["type": "text", "text": prompt]
                ]
            ]]
        ]

        var request = URLRequest(url: URL(string: "https://api.anthropic.com/v1/messages")!)
        request.httpMethod = "POST"
        request.timeoutInterval = 30
        request.setValue(apiKey, forHTTPHeaderField: "x-api-key")
        request.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version")
        request.setValue("application/json", forHTTPHeaderField: "content-type")
        request.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, response) = try await URLSession.shared.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard status == 200,
              let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let content = json["content"] as? [[String: Any]],
              let text = content.first(where: { ($0["type"] as? String) == "text" })?["text"] as? String
        else { throw NamerError.badResponse(status) }
        return text
    }

    /// 先缩小到 1024px 再上传：省钱、省流量
    static func downscaledJPEG(url: URL, maxPixel: Int) -> Data? {
        guard let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        let opts: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceThumbnailMaxPixelSize: maxPixel,
            kCGImageSourceCreateThumbnailWithTransform: true
        ]
        guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
        return NSBitmapImageRep(cgImage: cg).representation(using: .jpeg, properties: [.compressionFactor: 0.8])
    }

    // MARK: - 清理名字，保证能当文件名

    static func sanitize(_ raw: String) -> String {
        var s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        s = s.components(separatedBy: .newlines).first ?? s
        if let r = s.range(of: "^(文件名|名字|标题|File ?name)\\s*[：:]\\s*", options: [.regularExpression, .caseInsensitive]) {
            s.removeSubrange(r)
        }
        for ext in [".png", ".jpg", ".jpeg", ".heic"] where s.lowercased().hasSuffix(ext) {
            s = String(s.dropLast(ext.count))
        }
        let bad = CharacterSet(charactersIn: "/\\:*?\"<>|`'“”‘’「」『』《》。，,!！?？#;；")
        s = s.components(separatedBy: bad).joined(separator: " ")
        s = s.split(separator: " ", omittingEmptySubsequences: true).joined(separator: " ")
        // 保留文件名里的点（AppDelegate.swift），但去掉开头和结尾的点
        return String(s.prefix(40)).trimmingCharacters(in: CharacterSet.whitespaces.union(CharacterSet(charactersIn: ".")))
    }
}
