# Lumi 使用数据：同意条、设置页、反馈勾选、隐私说明页文案

对应行 6 使用数据（原 PR #109 已关闭，由 #112 实现同意条/设置页/反馈框、#115 实现隐私说明页与「详情」跳转、#117 修正第 4 节英文按钮名 `Fair`/`Off`）和法务 2026-12-11 / 12-14 审查意见。所有文字走 `t(zh, en)`。
**「待确认」是我没有的事实，不能编；代码里已照抄占位且未配 key 时保持关闭，配真实 key 前必须补齐。**

## 待确认（配真实 key 前要有答案）
1. 谁是数据控制者（名字 + 联系邮箱）：待确认（Lu）
2. 保存多久：待确认（PostHog 项目里的保留设置）
3. PostHog 项目已开「丢弃客户端 IP」：待确认（法务 #2）
4. DPA / 跨境条款：待确认，法务建议问律师。**隐私页不写「已签 DPA」「符合 GDPR」这类话，直到确认。**
5. 隐私页补充法务要求条款（PR #110 2026-12-14 评论）：法律依据（同意）、可撤回、查阅/删除权利怎么行使、可向主管机关投诉（瑞士 FDPIC / 欧盟各国机关）。待补写并再过法务。

## 一、同意条（替换 anBarHTML；Mobbin 对照 #32068：一两句＋两个同样大的按钮，清单放详情）
Lu #31410「很 context heavy」：条上只留三样法务要的——记录哪些使用数据（举例，完整清单见「详情」）、不自动记什么、收件方；其余全在「详情」。
| key | 中 | EN |
|---|---|---|
| an.title | 帮 Lumi 变好？ | Help improve Lumi? |
| an.body | 允许 Lumi 将使用数据（如操作步骤、错误和评分反馈）发给 PostHog（欧盟）吗？不会自动记你写的内容、密钥和姓名。 | May Lumi send usage data such as steps, errors and score feedback to PostHog (EU)? Your writing, keys and name are not recorded automatically. |
| an.yes / an.no | 允许 / 不用了 | Allow / No thanks |
| an.more | 详情 | Details |

- 「允许／不用了」同样式同高；「详情」文字链接，已指向隐私说明页（#115）。现有 `index.html`（#112/#115）沿用旧的「只记」说法，配真实 PostHog key 前需同步按本稿更新同意条与隐私页第 2 节。
- 删掉：「随时可在设置里停止」（设置页里有，条上不重复）；「发送才发说明、勾选才附回答」挪到反馈框当场说（见三）。
- 「匿名」不写（法务 #2）。

## 二、设置页一行（anSettingsHTML）
| key | 中 | EN |
|---|---|---|
| set.label | 使用数据： | Usage data: |
| set.on / set.off | 已开启。 / 已关闭。 | On. / Off. |
| set.toggle | 关闭 / 开启 | Turn off / Turn on |
| set.more | 详情 | Details |

## 三、反馈框（点「准／不准」后展开；在评分卡外，见 #112 visualqa #32009）
| 位置 | 中 | EN |
|---|---|---|
| 输入框 | 一句话说明（选填） | One line of detail (optional) |
| 输入框下小字 | 点「发送」才会发出这句话，最多 280 字。 | Sent only when you press Send. Up to 280 characters. |
| 勾选 | 同时附上我填的回答（最多 4000 字；PostHog 欧盟接收） | Also attach the answers I filled in (up to 4000 characters; received by PostHog, EU) |
| 勾选下小字 | 不勾就不发。请别写别人的姓名或联系方式。 | Not sent unless ticked. Please leave out other people’s names and contact details. |

- 收件方：勾选行也写 PostHog 欧盟（legal #32079：这是唯一发自由文本的地方）。
- 笔记上限 280（原稿 500 已改，对齐 #112）。

## 四、隐私说明页（新页，中英两个版本，同一个 URL 用语言切换）
**标题**：Lumi 使用数据说明 / How Lumi uses usage data

**1. 这是什么**
中：Lumi 可以记录你怎么用它，用来发现哪一步卡住了人。只有你点了「允许」才会记录；不点，或点「不用了」，什么都不会发出去。
EN: Lumi can record how it is used, so we can see where people get stuck. Nothing is recorded unless you choose “Allow”. If you don’t, or choose “No thanks”, nothing is sent.

**2. 会记录什么**
中：你走到哪一步、最远走到哪一步、是否完成流程、在哪一步离开、哪一步出错及错误类型、你对评分点的「准／不准」和评分大概多少、所选的模型服务商、界面语言、是否使用窄屏（≤720px），以及一个存在你浏览器里的随机编号（用来把同一个人的几次操作连起来，不是你的名字）。
EN: Which step you reach, the furthest step reached, whether you finished the flow, where you leave, where an error happens and the error type, your Fair/Off vote on a score and the rough score band, which model provider you picked, the interface language, whether the screen is narrow (≤720px), and a random ID stored in your browser (it links your actions together; it is not your name).

**3. 不会记录什么**
中：不会自动记：你的 API 密钥、姓名、你写的笔记和故事内容、文件（下面第 4 条是你主动发送的例外）。
EN: Not recorded automatically: your API keys, your name, your notes and story text, your files (section 4 is the exception, when you choose to send).

**4. 例外：你主动勾选的反馈**
中：点「准」或「不准」的那一刻，这个选择和评分大概多少就会发出。之后你可以写一句说明，点「发送」才发出（最多 280 字）；再勾选「同时附上我填的回答」，才会附上你自己填的回答（最多 4000 字），不会附上你的原始笔记。别写别人的姓名或联系方式。不勾选就不会附上回答。
EN: The moment you choose “Fair” or “Off” on a score, that choice and the rough score band are sent. You can then write one line and press “Send” (up to 280 characters), which is the only time it is sent. If you also tick “Also attach the answers I filled in”, the answers you filled in are attached (up to 4000 characters); your raw notes are not. Please leave out other people’s names and contact details. If you don’t tick it, the answers are not sent.

**5. 谁收集、存在哪、存多久**
中：收集者：待确认。数据发给 PostHog，存在欧盟的服务器（eu.i.posthog.com）。保存时间：待确认。
EN: Collected by: to be confirmed. Data goes to PostHog, on servers in the EU (eu.i.posthog.com). Kept for: to be confirmed.

**6. 随时撤回**
中：在「设置」里点「关闭」，Lumi 立刻停止记录，并删掉浏览器里的随机编号。已经发出的数据怎么删：待确认（联系邮箱：待确认）。
EN: In Settings, choose “Turn off”. Lumi stops recording at once and deletes the random ID from your browser. How to delete data already sent: to be confirmed (contact email: to be confirmed).

## 给母语审校（Lu 找人）
- 中文：「走到哪一步」「卡住」口语是否自然
- EN：`No thanks` 与现有按钮一致；「random ID」对非技术用户是否清楚
- 隐私页第 5、6 节在待确认补齐后要再过一遍法务

## 没做
- 没跑 `scripts/copycheck/`（Lumi 仓库里没有，harness-core 版未对本仓库配置）；字数和占位符我手工对过，未改任何 `{}` 占位符。
- 没改代码；早期文案已分别合入 #112（同意条/设置页/反馈框）、#115（隐私说明页与详情链接）和 #117（第 4 节英文 `Fair`/`Off`）。配真实 PostHog key 前，需将本稿更新后的同意条与隐私页第 2 节（窄屏标记、完成状态、错误类型）连同「待确认」项一并同步到 `index.html`。
- 交叉审还没人担任，待 pm 指定另一家模型的 agent。
