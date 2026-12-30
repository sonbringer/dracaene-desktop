# 仓库协作

- 遵守[贡献指南](CONTRIBUTING.md)。仓库初始化后，从最新的 `main` 创建开发分支，所有变更通过 PR 合入。禁止直接推送、强推或删除 `main`。
- 所有 PR 都要通过 CI。其他贡献者的 PR 需要 @sonbringer 审批，动作改动还需美术验收。所有者自己的 PR 才可按约定使用审阅豁免。统一使用 Squash and merge。任何 Agent 都不能代替维护者自行批准、绕过审阅或发布。
- 区分讨论、开发和锚定。只问原理时不改工程。术语以[理论与框架](doc/framework.md)为准。文档、技能和本地记录按[文档规范](doc/documentation.md)维护。
- 收到设计先按[开发流程](doc/motion-workflow.md)和 [pet-design](skills/pet-design/SKILL.md) 核对层次、复用版本、受影响对象和保留项。直接进入制作或审片时沿用已有结论，缺失时先补齐。可选的 `.local/preferences.md` 和 `.local/reviews/` 仅供本机协作，不复制到公开文件。未经美术监督明确认可不锚定。
- 按任务读取[参照拆解](skills/pet-pose-reference/SKILL.md)、[制作](skills/pet-motion-author/SKILL.md)、[审片](skills/pet-motion-review/SKILL.md)或[发布检查](skills/pet-release-check/SKILL.md)。从本仓库根目录解析路径。
- 使用全身姿势、原贴图和默认 20° 俯角。实机观察、推定过渡、独立创作要分开说明。保持桌宠单窗口与自然待机入口。
- 测试和构建入口统一放在 scripts。常规改动跑 `npm test` 与 `npm run build`，平台检查见 [doc/release.md](doc/release.md)。报告实际跑过的用例。影响 macOS 时提供复测步骤，由仓库所有者在合并前统一本机验收。Agent 的测试记录供所有者复核。
- 只收录公开代码、文档、技能、原有项目图标及必要的许可和配置。模型、实机画面、录音、生成页面、研究笔记、签名凭据和设备信息留在本机。未经授权不发布。
