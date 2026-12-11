# Lumi 使用数据：同意条、设置页、反馈勾选、隐私说明页文案

对应 PR #109（104b2e0）和法务 2026-12-11 审查 1–4 条。所有文字走 `t(zh, en)`。
**「待确认」是我没有的事实，不能编，开发先照抄占位，配 key 前必须补齐。**

## 待确认（配真实 key 前要有答案）
1. 谁是数据控制者（名字 + 联系邮箱）：待确认（Lu）
2. 保存多久：待确认（PostHog 项目里的保留设置）
3. PostHog 项目已开「丢弃客户端 IP」：待确认（法务 #2）
4. DPA / 跨境条款：待确认，法务建议问律师。**隐私页不写「已签 DPA」「符合 GDPR」这类话，直到确认。**

## 一、同意条（替换 anBarHTML 里的 p 和 aria-label）
| key | 中 | EN |
|---|---|---|
| an.label | 使用数据 | Usage data |
| an.body | 帮 Lumi 变好：允许记录你走到哪一步、在哪离开、哪里出错吗？不含你的姓名，也不含故事内容和密钥。 | Help improve Lumi: may we record which step you reach, where you leave and where an error happens? No name, no story, no keys. |
| an.more | 详情 | Details |
| an.yes | 允许 | Allow |
| an.no | 不用了 | No thanks |

- 「详情」是文字链接，打开隐私说明页（新标签），放在 p 末尾，和「允许 / 不用了」同权重，不抢按钮。
- 「匿名」已全部去掉（法务 #2）。aria-label 同步改；`anSettingsHTML` 里的「匿名使用数据：」/「Anonymous usage data: 」改成下表。
- 侧栏窄（12px 字），所以正文只留一句；谁收集、给谁、多久都在详情页。

## 二、设置页一行（anSettingsHTML）
| key | 中 | EN |
|---|---|---|
| set.label | 使用数据： | Usage data: |
| set.on / set.off | 已开启。 / 已关闭。 | On. / Off. |
| set.toggle | 关闭 / 开启 | Turn off / Turn on |
| set.more | 详情 | Details |

## 三、反馈勾选（法务 #4，替换 fb-share 标签）
| 中 | EN |
|---|---|
| 同时发送我的留言和这次的故事回答（默认不发）。请别写别人的姓名或联系方式。 | Also send my note and this story’s answers (off by default). Please leave out other people’s names and contact details. |

## 四、隐私说明页（新页，中英两个版本，同一个 URL 用语言切换）
**标题**：Lumi 使用数据说明 / How Lumi uses usage data

**1. 这是什么**
中：Lumi 可以记录你怎么用它，用来发现哪一步卡住了人。只有你点了「允许」才会记录；不点，或点「不用了」，什么都不会发出去。
EN: Lumi can record how it is used, so we can see where people get stuck. Nothing is recorded unless you choose “Allow”. If you don’t, or choose “No thanks”, nothing is sent.

**2. 会记录什么**
中：你走到哪一步、在哪一步离开、哪一步出错、所选的模型服务商、界面语言，以及一个存在你浏览器里的随机编号（用来把同一个人的几次操作连起来，不是你的名字）。
EN: Which step you reach, where you leave, where an error happens, which model provider you picked, the interface language, and a random ID stored in your browser (it links your actions together; it is not your name).

**3. 不会记录什么**
中：你的 API 密钥、你写的笔记和故事内容、文件。
EN: Your API keys, your notes and story text, your files.

**4. 例外：你主动勾选的反馈**
中：在评分旁点「准」或「不准」后，你可以勾选「同时发送我的留言和这次的故事回答」。勾选后，留言（最多 280 字）和故事回答（最多 4000 字）会一起发出。别写别人的姓名或联系方式。不勾选就不发。
EN: After you rate a score “Yes” or “No”, you can tick “Also send my note and this story’s answers”. If you do, your note (up to 280 characters) and the story answers (up to 4000 characters) are sent. Please leave out other people’s names and contact details. If you don’t tick it, they are not sent.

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
- 没改代码；开发照抄后推进 #109 或后续 PR。
- 交叉审还没人担任，待 pm 指定另一家模型的 agent。
