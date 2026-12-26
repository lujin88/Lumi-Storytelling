# 质量标杆（bar）

`design-system/` 管"能用什么"，这一页管"要做到什么程度"。由 UX 调研员从参考里拆出来，Lu 合并后生效。视觉校正按这一页判定通过或不通过。

Lumi 是把项目笔记变成面试／汇报故事的桌面网页工具（`brief.md`）。参考按模块找：第 1 步的选项行、各步的一问一答布局（左边的 Lumi 和气泡里的进度 + 一个问题）、第 1→2 步的贴文本和起草、第 2 步的故事评分、第 3 步页面和讲稿、第 4 步追问准备、第 5 步下载文件、设置页。参考全部来自 Mobbin Web 库，2026-10-25 查看（第二批同日 23:50 补）；每个模块 1–3 个，只挑和 Lumi 同一种工作（分步设置、AI 起草、评分、出幻灯片、配置密钥、导出）的屏。

## 参考
每条一行：哪个产品｜哪一屏或哪个流程｜Mobbin 链接｜为什么选它。必须具体到某一屏，不能只写产品名。

| 产品 | 哪一屏 / 流程 | 链接 | 为什么选它 |
|---|---|---|---|
| **第 1 步 · 选项行** | | | |
| SavvyCal（Web） | 入职问卷「How do you plan on using SavvyCal?」 | https://mobbin.com/screens/1133dcca-f7eb-41c4-a6c8-20de26e6355a | 两个单选项「On my own / With my team」各按自己的文字定宽（量得约 165 和 190px，1920 宽截图，估算），同高，左边和标题、下方的「Next step」按钮对齐；两项加起来只占视口宽约 19%，右边全部留空 |
| Typeform（Web） | 入职第 2 步「what's the main thing you'll be using Typeform for?」 | https://mobbin.com/screens/8865f79a-f76b-4a46-9fcd-14daf2a13502 | 三个单选项竖排，全部同宽（取最长的「Personal」+ 内边距，约 240px，占视口约 12.5%，估算），同高，左边和问题文字对齐；选项字号和问题正文一样，不加粗 |
| Grammarly（Web） | 入职第 1 步「Most of my writing is for: Work / School / Other projects」 | https://mobbin.com/screens/128fedbd-02c5-40e5-a480-8aa5f7026ad1 | 三张同宽卡横排（各约 250px，间距约 40px，合计占视口约 43%，估算），标签只有一种字号字重；整排不拉满页面 |
| **第 1 步 · 首屏布局（内容列 + 插图）** | | | |
| Tailscale（Web） | 「Welcome to Tailscale!」入职首屏 | https://mobbin.com/screens/8f021ea2-24ca-4f57-adea-d2999f99777b | 左表单卡、右插图块并排：两块同一上边、同一下边（插图高度 = 表单卡高度），宽度约 1:1，中间留白约为视口宽的 1.6%（估算）；插图是独立一块，不压任何文字或控件 |
| Homerun（Web） | 「Before we get started…」入职问卷首屏 | https://mobbin.com/screens/e097ff5f-509b-415d-ab20-6b7e0669a2ea | 左文右图：吉祥物单独占右半的浅底，高度约和左侧标题块相当（估算）；同 Lumi 第 1 步的布局 |
| **第 1→2 步 · 贴文本和起草** | | | |
| Chronicle（Web） | Creating with AI (paste text)：第 2 屏「Paste content」、第 3 屏「Storyline」、第 4 屏生成中的标题页 | https://mobbin.com/flows/bca3dce5-4889-4366-9ce5-b938ba440579 | 和 Lumi 第 1→2→3 步同一条路：贴笔记 → 编号大纲 → 生成演示。生成中只在右下角一行「Creating chapters (4/5 done) · Stop」，页面不盖层 |
| Remote（Web） | 职位描述「Revise with AI」结果面板 | https://mobbin.com/screens/44344cb5-9817-4d0e-b696-e8ba936b2f82 | AI 改写先放在右侧面板，底部「Try again / Use this」，用户点 Use this 才进正文：草稿和正文分得清 |
| **第 2 步 · 故事评分** | | | |
| Semrush（Web） | Content Optimizer 侧栏（Content score 86%） | https://mobbin.com/screens/47b3a583-3685-4dfd-8fb7-604128bde422 | 评分卡的完整写法：环形分数 + 一句话判断「Ready to rank」+ 行业对比 + 「Improvements (by importance)」按重要性排的修复项，每项一行可点 |
| Grammarly（Web） | 文档编辑器 + Review suggestions（92 Overall score） | https://mobbin.com/screens/82d0d01f-8aa2-4fe4-a658-1498c92fb1ae | 分数在文档顶部一个小 pill 里，展开才看到 5 个维度各一条进度条；建议卡上是「Accept / Dismiss」两个动作，接受前不改正文 |
| GoFundMe（Web） | 「Tell donors your story」（4 of 6） | https://mobbin.com/screens/d09dcb10-d11b-4cd1-aeb2-228ab6081186 | 分步向导里写自己的故事：输入框下面一块「Strengthen your story」给判断（Great work!）和 4 个可改的方面 |
| **第 3 步 · 页面和讲稿** | | | |
| Gamma（Web） | Generating a Gamma (generate)：「Create with AI」入口、Outline 编号大纲、主题缩略图 | https://mobbin.com/flows/057f03fc-927f-4b48-bd1b-91413b8dc962 | 大纲是编号卡片 + 每张 3–4 条要点，底栏写「5 cards total」和一个 Generate；入口页吉祥物（猫）从「Recommended」卡后探头，气泡「Not sure? Start here!」指向推荐项 |
| Manus（Web） | Editing slides：左侧缩略图列 + 模板选择弹窗 | https://mobbin.com/flows/6710c791-12f9-43c7-9ddd-5cea25cd674e | 幻灯片缩略图是整页等比缩小、同宽、编号在下方、当前页描边；模板弹窗每个模板一张缩略图加名字 |
| Magnific（Web） | Generating an AI presentation：风格网格 + 底部编号胶片条 | https://mobbin.com/flows/4e0505bc-539c-4f8d-876e-f01a14fde7f2 | 胶片条每张缩略图左下角一个编号块，当前页蓝框；风格是两列缩略图，选中的描边 |
| **第 4 步 · 追问准备** | | | |
| Workable（Web） | Starting a video interview (preview)：第 3 屏答题页 | https://mobbin.com/flows/1b962f65-d4a4-447d-9fa5-6fcb548fbdea | 左栏按小节分组的编号问题列表（当前题高亮），中间问题卡写「Answer time / Number of takes」这类元信息，右侧作答区 |
| Wellfound（Web） | Answering a Q&A（个人资料问答） | https://mobbin.com/flows/0f5e0bbb-c5c9-4472-bd3a-89cd7fefd06b | 一题一卡：问题 + 输入框（0/250 计数）+ Save / Skip；答完的题收成一行，右侧「Edit · Remove」文字链接 |
| **第 5 步 · 下载文件** | | | |
| Midday（Web） | Downloading files（Vault 列表多选下载） | https://mobbin.com/flows/cfedd50d-0a5b-4d6c-b6a1-b6b979b0e74f | 每行文件名 + 标签 + 大小；勾选后底部浮一条「4 selected · Deselect all · Download ↓」，点击后按钮原位变 loading |
| Basecamp（Web） | Exporting data：「What would you like to export?」+「Here's your Basecamp export」 | https://mobbin.com/flows/1c92b658-10da-4e2b-a3f2-93174be87d2d | 导出清单上方「Select all / Select none」，一个主按钮；导出完是单独一屏只有一个 Download 按钮和生成时间 |
| **设置页 · API 密钥** | | | |
| Braintrust（Web） | Adding an AI provider：AI providers 表 + 「Configure Anthropic API key」弹窗 | https://mobbin.com/flows/bbe9399b-4c4e-4f21-a397-b614e71f627c | 和 Lumi 设置页同一张表：每行服务商 logo + 名字、Status（灰字「Not configured」／「✓ Configured」）、Last updated、编辑笔；弹窗里密钥遮住、「Test key」次要按钮在前、Save 主按钮在后；成功只一条右下 toast |
| Adaline（Web） | Adding a provider：Providers 列表 + 「Add OpenAI」弹窗 | https://mobbin.com/flows/0e7b63ea-086c-472a-bbbb-277bcaeb4bee | 同一种表的另一种写法：列表每行一个 ⊕，弹窗只有 Name、API key、可选 Base URL；已配置的在该服务商下缩进一行显示名字和日期 |
| **吉祥物（贯穿各页）** | | | |
| Duolingo（Web） | 课后「Come back tomorrow for streak day 3!」 | https://mobbin.com/screens/0b6352b1-dfe8-4cf4-9001-a282ae01b66f | 吉祥物和它解释的东西放一起：Duo 在提示句下方、周历卡上方，约占左半屏高度的 1/4（估算），不盖任何内容 |

**Mobbin 不够的地方和替代来源**
- **动效**：Mobbin 只有静态截图，看不到 Lumi 的 wave／cheer／jump 怎么动、多长、是否循环。动效按 harness-core 的 docs/motion.md 和项目层 `design-system/` 判，角色动画的做法参考 Duolingo 自己写的两篇：https://blog.duolingo.com/world-character-visemes 、https://blog.duolingo.com/building-character/ （状态机驱动、答对才播反应、空闲时眨眼点头）。这一页不写动效数值。
- **中文排版和双语**：Mobbin Web 库里这类产品都是英文界面，中文行高、字号、每行字数没有可量的参考，相关数值暂按 `design-system/tokens.json`，标「待确认」。
- **文案**：参考里的按钮和提示文字只用来看「放在哪、几个字」，用词归项目层文案规则和 UX Copywriter。
- **参考截图不进仓库**（`checks.md`「质量标杆」）。第二批 4 张的本地副本在 Buzz 帖子附件里，链接是正式出处。

## 机制（7 条）
每条都要能看一眼判断对错，并写明从哪张参考里量出来的。不写形容词（"高级""干净""有层次感"都不算）。

| # | 机制 | 怎么检查 | 出自哪张参考 |
|---|---|---|---|
| 1 | **选项按钮一套字、同高、固定 96px 同宽、左对齐、不拉满。** 同一页上所有单选项（第 1 步「用在哪」「准备讲多久」、第 3 步风格 chip）用同一个字号字重（`design-system/components/ChoiceCard`：14px/500），选中不加粗；桌面端（≥ 720px）第 1 步两排按钮每个固定 96px 宽、40px 高、间距 8px，不随列宽拉伸、不按内容变宽（设计师 `4f834c6` 定案：固定宽度让中英文切换、改选都不会带动 Lumi 横移）；两排左边和上方标签、下方内容的左边是同一条线；一排总宽 ≤ 960px 内容列的 1/2。720px 以下按 ChoiceCard 规范例外：「用在哪」一列铺满，「准备讲多久」四等分 | 1512 和 1905 浅色第 1 步：对两排每个 `.choice` 读 `getComputedStyle` 的 font-size / font-weight，全部 14px / 500，选中后不变；量每个 `.choice` 的 `getBoundingClientRect()`：width = 96、height = 40；量两排 `.choice-row` 的宽：「用在哪」= 304（3 × 96 + 2 × 8），「准备讲多久」= 408（4 × 96 + 3 × 8），各 ≤ 480（960 ÷ 2）；量两排 `.choice-row` 的左边 x 与 `.setup-label` 的左边 x 相等；切到英文、改选任意一项，再量一次，96 / 304 / 408 不变。任一不等即不通过 | SavvyCal（两项同高、与标题和 Next 同一左边线，合计占视口约 19%）；Typeform（三项共用一个宽度，约占视口 12.5%，选项字号字重和正文一致、不加粗）；Grammarly 入职（三张同宽卡合计约占视口 43%，标签一种字号字重）。参考支持的是「同排同宽、一种字、不拉满、左对齐」；96px 这个数不是从参考量出来的，是 `4f834c6` 按 Lumi 自己的标签长度和 960px 内容列定的。比例均为 1920 宽截图上的估算 |
| 2 | **一屏一问；Lumi 在左边，进度写在她的对话气泡里；一屏只有一个吉祥物。** 方案 F（Lu，2026-12-26，取代 2026-12-24 的「大 Lumi 居中」）：第 1–5 步、逐题和「看全部」两种视图都一样：Lumi 站在内容列左上，右边是她的对话气泡，气泡里是进度文字（如「故事问题 2/6」）和进度条。用户选了或答了，回应就在同一个气泡里替换进度文字，几秒后换回，进度条一直在，下面的内容不动。一次仍只问一个问题：问题卡在这一行下面，再下面是这一问的回答。「看全部」视图里，页面标题也放进气泡。390 同样显示 Lumi | 1512、1905 和 390，浅色和深色，第 1–5 步各截一张，第 1–4 步的「看全部」再各截一张：可见的 Lumi 只有一只（`#content .guide-lumi` 里）；`.guide-lumi` 外框在 721px 及以上是 128×128px，720px 及以下是 96×96px，各步、两种视图相同，看得见的人物高度与它相差 ≤ 3px；`.guide-bubble` 左边在 Lumi 外框右边之外 ≥ 12px，里面有 `.guide-label` 和 `.lesson-bar`；逐题视图中问题卡（`.lesson-bubble h1`，只有一个）在这一行下方 ≥ 12px，Lumi 位置各步相差 ≤ 1px；320–1512px 中英文下，任何一条回应出现时下方内容移动 ≤ 0.5px；在底部输入框发送回答，气泡里也出现回应。深色模式下第 2、4 步的 Lumi 头发和身体没有透底的黑斑。任一不等即不通过 | Duolingo（吉祥物在左，说的话在旁边的气泡里，不盖内容）；Gamma（猫从 Recommended 卡后探头，一处）。左文右图（Tailscale、Homerun）和居中的大 Lumi 都是更早的布局，不再作为通过标准 |
| 3 | **AI 在做时是一行字，做完的带「初稿」标记，用户改过才消失。** 调用进行中：一行状态（做什么 + 进度或件数）+ 文字链接「取消」，固定在 composer 上方，页面不变灰、不加遮罩、不弹窗。Lumi 起草的答案（第 2 步六问、第 4 步「你的回答」）带「初稿」chip；用户编辑过的行没有；chip 用 `design-system/` 的状态 chip，不是填色块 | 发起一次起草或审稿，截图：正文 opacity 为 1、无 overlay 元素；状态只占一行，高 ≤ `control-h`（40px）；有「取消」。起草完成后逐行看：Lumi 写的每一行都有「初稿」chip；改任意一行后 chip 消失 | Chronicle 第 4 屏（标题页可读，右下「Creating chapters (4/5 done) · Stop」）；Remote（AI 改写留在侧栏，「Use this」才进正文）；Grammarly（建议卡「Accept / Dismiss」，接受前不动正文） |
| 4 | **评分卡 = 数字 + 一句话判断 + 按重要性排的修复项。** 分数旁边必须有一句用词判断；展开后每个维度一行，缺口最大的排最上，每行有一个能跳到对应问题的「修」链接 | 打开第 2 步评分卡：收起态能看到分数和一句判断；展开态数每行：都有维度名 + 状态 + 一个文字链接；点链接后对应问题行变成当前行。顺序：缺材料 > 待确认 > 已答 | Semrush（86% + 「Ready to rank」+「Improvements (by importance)」）；Grammarly（92 + 五个维度各一条）；GoFundMe（「Strengthen your story · Great work!」+ 4 个方面） |
| 5 | **幻灯片缩略图是整页等比缩小，同宽、带编号、当前页描边。** 每张缩略图四条边都在，页内文字不被裁；所有缩略图同一宽度；编号紧贴缩略图；当前页有 1–2px `action-line` 描边，其他没有 | 第 3 步和第 5 步预览：截图放大看每张缩略图的右边和下边是否被裁；量所有缩略图宽度是否相等；数描边的缩略图只有 1 张。参考里缩略图宽约为视口宽的 12–13%（Manus ≈ 90/768，Magnific ≈ 100/768，估算），Lumi 的 224px/1440 ≈ 15%，在同一量级 | Manus（左侧缩略图列，编号在下，第 3 张蓝框）；Magnific（底部胶片条，编号块在左下角，第 1 张蓝框） |
| 6 | **设置表每行四件事：状态词、灰／正常、遮住的密钥、先连再存。** 每个服务商一行：状态用圆点 + 词（未连接／已连接），未连接整行次要色，已连接显示 ✓ 和什么时候连的；密钥输入框默认遮住、有显示切换；「连接」是次要按钮，密钥为空时禁用；成功只有一条一行的提示，错误留在那一行里 | 打开设置页：数每行有没有圆点 + 状态词；输入密钥前「连接」是否禁用；输入时是否遮住；连接成功后是否出现 ✓ + 时间；故意输错密钥，错误是否在该行内而不是页面顶部 | Braintrust（Status「Not configured」灰字／「✓ Configured」+ Last updated「just now」；弹窗「Test key」在「Save」前；toast「Secret saved successfully」）；Adaline（已配置项缩进一行显示名字和日期） |
| 7 | **下载清单：默认全选，每行有类型，按钮只有一个，旁边写清会得到什么。** 每行文件名 + 扩展名；全部默认勾选；只有一个主按钮；按钮内或紧邻处写当前选了几个、1 个时下载它本身、多个时打包成 ZIP | 第 5 步：数勾选框默认全勾；数填色按钮 = 1；取消勾到只剩 1 个和 0 个，看按钮文字或旁边说明是否跟着变，0 个时按钮禁用 | Midday（底部「4 selected · Deselect all · Download ↓」，取消全选后条消失）；Basecamp（「Select all / Select none」+ 一个主按钮；导出完单独一屏只一个 Download） |

## 适用范围
- 这一页管哪些屏或模块：第 1 步收集素材（选项行、一问一答）、第 2 步找到故事（含评分卡）、第 3 步页面和讲稿、第 4 步追问准备、第 5 步下载文件、设置页；以及 Lumi 在这些页上的位置、数量和大小（机制 2）。宽度按 `AGENTS.md` 的检查宽度；机制 1 的数值在 1512 和 1905 量；机制 2 在 1512、1905 和 390 量，浅色和深色都查。
- 不管哪些：导出文件本身（HTML 演示、讲稿 `.md`）的版式；Lumi 动画的时长、曲线、循环（归 harness-core 的 docs/motion.md 和项目层 `design-system/`）；帮助页和 GitHub Pages 发布指引。390 仍查不溢出，并且查左边的 Lumi 和她的进度气泡是否可见。
