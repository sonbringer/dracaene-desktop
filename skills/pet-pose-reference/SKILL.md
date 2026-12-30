---
name: pet-pose-reference
description: 从录屏或截图提取桌宠全身姿势、机位、受力与事件时刻。用于拆解指定参照、分析遮挡和半身画面，或在 Blender 中辅助核对。 | Extract full-body poses, camera, support and timing from gameplay references.
---

# 拆解参照

简体中文 · [English](SKILL_EN.md)

从仓库根目录读[理论与框架](../../doc/framework.md)和[开发流程](../../doc/motion-workflow.md)。沿用设计结论，缺失时先按流程前两节查[收录目录](../../doc/motions.json)、核对复用范围。只讨论原理时给出观察结论即可。

1. 先看完整画面与前后文。列出可能的片段和会改变理解的差异，涉及不同设计时与美术监督核对取舍。按[审片方法](../../doc/art-direction.md)选择对齐的事件。
2. 依照[姿势制作](../../doc/modeling.md)确定画面左右、全身轮廓、受力和接触关系。只有半身时保留下半身约束。单张图片无法证实运动方向和时长，遮挡与深度分开标注。
3. 按本机[审片单](../../doc/review-template.md)交付完整姿势、可见事件与推定范围。注明哪些姿势需要单独锚定，哪些只用于当前动作。保留参照素材和精确时间码在本机。
