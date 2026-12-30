---
name: pet-design
description: 分析桌宠设计的层次、复用关系和修订影响。用于讨论新设计、寻找已有姿势或动作、调整触发入口或规划角色与行为变更，先确定哪些内容需要开发和锚定。 | Analyze designs, reuse and the impact of revisions before implementation.
---

# 拆解设计

简体中文 · [English](SKILL_EN.md)

从仓库根目录读[理论与框架](../../doc/framework.md)和[开发流程](../../doc/motion-workflow.md)前两节。仅讨论时交付分析，保留工程原状。对已经确认的范围直接沿用，遇到影响实现的歧义再与美术监督核对。

1. 复述设计的可见结果，按术语表分别判断涉及的层次。区分实机依据和推定。若存在本机偏好，按[文档规范](../../doc/documentation.md)仅在适用场景参考。
2. 读[收录目录](../../doc/motions.json)。运行 `node scripts/motion/catalog.cjs`，对相关 ID 查询依赖，例如 `node scripts/motion/catalog.cjs T04`。从代码核对实际使用的部位、时段、共享实现和入口。只改触发时先读[触发配置](../../desktop/runtime/settings.json)。涉及角色时核对[角色草案](../../doc/character.json)及运行时支持范围。
3. [讨论结束时](../../doc/motion-workflow.md#讨论结束时)，可简述改动、复用范围和验收方法。参照不完整时，按[审片方法](../../doc/art-direction.md#参照不完整时)区分实机观察和推定。用[审片单](../../doc/review-template.md)查漏即可，无需逐项提问或要求用户确认摘要。涉及独立姿势和动作时，分别说明锚定范围。
4. 有开发任务时按已确认范围进入参照拆解、制作或集成。已有对象直接复用时省去重复制作。只确认方案时不改收录目录，不代替美术监督锚定。
