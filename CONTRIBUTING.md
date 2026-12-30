# 参与贡献

简体中文 · [English](CONTRIBUTING_EN.md)

欢迎在 Issues 中指出美术术语、动作观察或代码实现上的问题，也欢迎直接提交 Pull Request（PR）。请说明具体场景、当前表现、预期效果和复现方法。项目自有部分采用 [MIT 许可](LICENSE)，请只提交自己有权公开的内容。

## 从开发分支发起 PR

`main` 是受保护的主分支。所有人都从最新的 `main` 创建开发分支，包括维护者和使用 Agent 开发的贡献者。有写入权限的协作者可以在本仓库创建分支，其他贡献者请先 Fork，再从自己的分支向本仓库的 `main` 提交 PR。

每个 PR 尽量只解决一个问题。例如，修改步态和修复 Windows 托盘可以分两个 PR，方便分别审片和测试。可复用工具放在 `scripts/`，方法说明放在 `doc/`，Agent 技能放在 `skills/`。

## 设计与文档改动

先按[理论与框架](doc/framework.md)判断设计涉及的层次，再按[开发流程](doc/motion-workflow.md)检索复用版本、检查影响范围。用本机[审片单](doc/review-template.md)分开记录实机观察、推定和独立创作。美术监督明确认可具体姿势或动作的版本与范围后才锚定，并更新[收录目录](doc/motions.json)。已锚定的效果再次变化时需重新审片。

可以用草稿 PR 讨论方案。说明依赖、受影响的入口和验证范围，个人偏好与审片记录留在本机。按[文档规范](doc/documentation.md)维护术语、示例和交叉链接。开发者可直接依照文档工作，Agent 技能是可选入口。

可以先用英文提出修改。中文为语义基准，请与维护者或 Agent 在同一 PR 中核对两个版本。运行 `npm run docs:status`，按[同步流程](doc/documentation.md#同步一项改动)逐项核对后再申请审阅。

## 本地检查

新增文件默认被忽略。确认可以公开后，在 `.gitignore` 逐级放行目录和精确文件名。暂存需要提交的文件后，在仓库根目录执行以下检查。

```sh
git diff --cached --check
npm run check:source
npm ci --ignore-scripts
npm test
npm run build
```

按[发布检查](doc/release.md)复验受影响的平台，在 PR 中写明已测和未测的内容。模型、贴图、游戏录屏、音频、导出网页、凭据、设备标识、本机绝对路径和私有交接记录都留在本地。请用可公开的合成例子说明问题，安全报告走[安全反馈](SECURITY.md)。

## 审阅与合并

- **所有 PR** 需对齐最新的 `main`，通过 GitHub 上的 Linux 测试和 Windows 构建与自测。涉及角色动作的改动还需通过美术验收。禁止直接推送、强推或删除 `main`。
- **影响 macOS 的改动** 由仓库所有者在合并前统一本机验收，包括 Mac 宿主、构建脚本和会影响 Mac 的共享代码。请在 PR 中说明影响和复测步骤。贡献者无需自备 Mac。所有者按[本地验收步骤](doc/release.md#macos-合并前验收)核对最新提交并记录结论。
- **其他贡献者的 PR** 需由仓库所有者 [@sonbringer](https://github.com/sonbringer) 审批。提交新的可审阅改动后，原批准失效，请重新申请审阅。
- **所有者自己的 PR** 可由本人核对后使用审阅豁免合并。豁免仅适用于审批环节，仍须走 PR、通过 CI 并完成适用的 macOS 本地验收和美术验收。
- **合并方式** 统一用 Squash and merge。每个 PR 在主分支上保留一个提交，请用标题简要说明改动。合并后 GitHub 自动清理符合条件的开发分支。
