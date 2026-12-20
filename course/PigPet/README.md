# 🐷 PigPet：小猪桌宠（原型）

作者：Qingci Song（宋青瓷）｜Generation AI 项目 · 黄老师

一只待在桌面角落的小猪：

- **吃截图**：你一截图，它就嚼一嚼，然后按内容给截图改名
  （`Screenshot 2026-12-05 at 20.58.12.png` → `小猪桌宠三视图 12-05 2058.png`）
- **记录你的一天**：每 5 秒看一眼你在用哪个 App、哪个窗口
- **越忙越胖**：本色 → 吃饱了 → 升天 → 变成气球；3 分钟不碰电脑它就睡觉
- **单击小猪**：打开今日报告（时间轴、App 用时、今天改名的截图）
- **拖动小猪**：换个位置（不会跟着鼠标跑）
- **右键小猪**：菜单（命名方式、API Key、暂停记录、测试各形态、退出）

## 运行

需要 macOS 14 以上，并装好 Xcode 或命令行工具（`xcode-select --install`）。

```bash
cd PigPet
swift run
```

在 VS Code 里打开 `PigPet` 文件夹，在终端里运行上面的命令就行。想用 Xcode：直接打开 `Package.swift`，点 ▶︎。

## 打包成 App 发给别人

```bash
bash build_app.sh
```

会生成 `dist/PigPet-小猪桌宠.zip`，里面有可以双击打开的 `PigPet.app` 和给同学的使用说明。

## 第一次运行会弹出的权限

权限会给到**你用来运行它的程序**（VS Code、终端或 Xcode），不是 PigPet 本身：

| 权限 | 用途 | 不给会怎样 |
|---|---|---|
| 访问“桌面”文件夹 | 找到新截图并改名 | 不能改名 |
| 辅助功能 | 读取窗口标题（比如 “AP Lang essay – Google Docs”） | 只能记录 App 名字 |

辅助功能在：系统设置 → 隐私与安全性 → 辅助功能，打开 VS Code（或终端）的开关，然后重新 `swift run`。

## 截图命名方式（右键 → 截图命名方式）

- **自动（默认）**：装了 Ollama 并下载了模型就用它，没有就用本地规则。不用做任何设置

- **本地（默认）**：用 Apple Vision 读出截图里的文字。如果你的 Mac 是 macOS 26 + Apple 芯片并开启了 Apple Intelligence，会再交给 Apple 本地模型整理成一个名字；否则挑字最大的那一行（通常是标题）。没有字的图会用系统的图像识别给个大概。
- **Claude API**：截图缩小到 1024px 后发给 Claude，名字最准。需要在 console.anthropic.com 申请 API Key，然后右键 → 设置 Claude API Key。调用失败时会自动改用本地方式。

## 想调节奏？改 `Sources/PigPet/Config.swift`

| 设置 | 默认 |
|---|---|
| 每活跃 1 分钟 | +1 饱食值 |
| 每张截图 | +3 |
| 每换一件事 | +0.3 |
| 吃饱了 / 升天 / 气球 | 120 / 300 / 480（约 2 / 5 / 8 小时） |
| 多久不动就睡觉 | 180 秒 |

右键 → 测试 → “喂一口”或“看看：XX”，可以马上看到每个形态，不用真的忙 8 小时。

## 数据存在哪

`~/Library/Application Support/PigPet/logs/2026-12-05.json`：每天一个文件，只存在你的电脑上。半夜 12 点开始新的一天，小猪会变回瘦瘦的样子。

## 文件结构

```
Sources/PigPet/
├── main.swift              入口
├── AppDelegate.swift       把所有部分连起来、右键菜单、截图改名
├── Config.swift            形态、阈值、设置（调参数改这里）
├── PetModel.swift          状态机：现在应该是哪个形态
├── PetView.swift           小猪的画面和动作（呼吸、嚼、摇、飘、光环翅膀）
├── PetWindow.swift         透明置顶窗口，区分单击 / 拖动 / 右键
├── ScreenshotWatcher.swift 盯截图文件夹
├── Namer.swift             本地 OCR / Apple 本地模型 / Claude API 起名
├── ActivityTracker.swift   记录在用哪个 App、哪个窗口
├── LogStore.swift          每天的记录存成 JSON
├── ReportView.swift        今日报告窗口
└── Resources/              小猪图片（透明背景 PNG）
```

## 还没做的

- “升天”形态暂时用“吃饱了”的图，加上程序画的光环和翅膀。以后可以换成一张专门的图：放进 `Resources/`，再改 `Config.swift` 里的 `spriteName`
- API Key 现在存在 UserDefaults，正式版应该改存到钥匙串（Keychain）
- 打包成真正的 `.app` 并设置“登录时自动启动”
