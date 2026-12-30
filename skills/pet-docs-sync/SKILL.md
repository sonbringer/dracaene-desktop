---
name: pet-docs-sync
description: 维护桌宠中英文文档、术语、技能和结构化说明，定位过期译文并核对同步记录。 | Review and sync Chinese and English docs in the same PR.
---

# 同步双语文档

简体中文 · [English](SKILL_EN.md)

从仓库根目录读[文档规范](../../doc/documentation.md)和[术语表](../../doc/framework.md)。仅需评估时保持只读。按[同步一项改动](../../doc/documentation.md#同步一项改动)维护，无需安装翻译服务。

1. 运行 `npm run docs:status`，对照工作区、暂存区和 PR 差异定位改动。保留已有编辑。新增、删除或改名时核对公开清单、互链和引用方。
2. 以中文语义为准。英文提案先区分措辞润色与设计变化，必要时由维护者或 Agent 同步中文。在同一 PR 内翻译受影响的段落、结构化说明和示例。沿用术语，保持命令、ID、真实文件名与状态。只改说明时不调整动作、锚定或运行时。
3. 按两种语言各走一遍相关路径，人工核对语义、数据、证据边界和链接。逐项运行 `npm run docs:sync -- README.md` 等确认命令，把示例替换为实际路径。英文可沿用时只对该项说明理由。不要批量重置摘要。
4. 运行 `npm run docs:check`、`npm test` 和 `npm run build`。按[贡献指南](../../CONTRIBUTING.md)检查暂存内容，报告文件、例外理由、验证结果和未核验项。不得替代维护者审批。
