# 04 · Related Work（相关方案、论文评述与参考资料）

> Example

---

## 1. 现有的相关产品与交互案例（Existing Solutions & Precedents）

1. **TextFX（Google Lab Sessions × Lupe Fiasco，2023）**
   - **链接**：https://textfx.withgoogle.com/
   - **它做了什么**：把大语言模型拆成 10 个功能极其单一、如同效果器踏板般的创意文字小工具（如“寻找两个无关事物的共同点”），彻底抛弃了自由聊天框。
   - **与本项目的关系与差异**：让我们直观看到**“把通用 LLM 封装成单一职责的微观认知算子”**有多大的交互魅力——我们的 `Tension Chip`（专门找两张卡片间隐含假设的算子）正是借鉴了这种克制的设计哲学。

---

## 2. 已阅读的核心学术论文及关联评语（Reviewed Papers & Relevance Notes）

以下是我们在构思与迭代过程中精读的 5 篇人机交互（ACM CHI / UIST）论文，每篇均附带它与 MarginMap 的直接关联：

### [1] Sensecape: Enabling Multilevel Exploration and Sensemaking with Large Language Models
- **作者与出处**：Sangho Suh, Bryan Min, Srishti Palani, Haijun Xia · *ACM UIST 2023*
- **原文链接**：https://doi.org/10.1145/3586183.3606756
- **与本项目的关系评语**：这篇论文指出了线性聊天界面在复杂信息理解（Sensemaking）中会导致上下文迷失，并提出用“画布空间 + 多层级语义缩放（Semantic Zoom）”来组织 LLM 内容。我们直接借鉴了它的**语义缩放思路**：MarginMap 上的卡片平时只显示 20 字核心主张以保持画布清爽，点击展开时才呈现原文证据锚点与批注细节。=

---

## 3. 其他参考技术文档与测试语料（Other Documents & Resources）

除学术论文与竞品外，我们在原型开发阶段还整理并参考了以下工程文档与测试素材：

- **React Flow 官方文档（Custom Nodes & Custom Edges）**
  - https://reactflow.dev/learn
  - 用于实现右侧画布的自由拖拽卡片节点，以及在两条卡片连线正中央挂载可点击展开的自定义 `TensionChipEdge` 组件。
