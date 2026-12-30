# Concepts and framework

[简体中文](../framework.md) · English

Use this page to identify the layers a design touches. Follow the [design and maintenance workflow](motion-workflow.md) to find revisions to reuse. The [documentation guide](documentation.md) explains how to add and cite terms.

## Project glossary

The Chinese glossary defines the terms used throughout the project. This translation follows it row for row. Use these Chinese and English names in docs and skills. Preserve the case of code identifiers.

| 中文 | English | Meaning in this project |
| --- | --- | --- |
| 设计 | Design | The effect we want to recreate or implement. One design may span several layers. |
| 姿势 | Pose | A reusable, static full-body state, the smallest independent unit of design. It includes the body, gaze, expression and spatial relationship to relevant props. |
| 动作 | Motion | Changes in pose, expression and props over time. A motion may play once, loop or hold before exiting. |
| 触发配置 | Trigger Configuration | A mapping from input, timers or menus to existing motions or expressions. It can include a random selection. |
| 行为 | Behavior | A strategy for choosing, combining or changing responses based on context and state. For example, a character could respond differently after repeated interactions. |
| 特征 | Feature | A consistent character trait across situations. Several traits can influence one behavior. |
| 角色 | Character | The whole that ties features to behaviors. Revise its description only when our understanding of the characterization or the reasons behind a choice changes. |
| 动画 | Animation | Techniques for creating and displaying movement, including procedural animation. The time-based unit we register and reuse is a motion. |

### Production and review

| 中文 | English | Meaning in this project |
| --- | --- | --- |
| 节奏 | Timing | The order, duration and spacing of events. |
| 关键姿势 | Key Pose | A pose that conveys a defining moment on the motion timeline, such as a foot landing or a hand supporting the chin. |
| 中间姿势 | Breakdown | A pose between key poses that guides the path, direction and sequence of movement. |
| 错开动作 | Overlap | Different parts of the body start, follow through or come to rest at different times. |
| 精修 | Polish | Refining contact, expression, silhouette and transitions once timing and paths work. |
| 实机观察 | Observed | A state or sequence directly visible in the reference. |
| 推定 | Estimated | A spatial relationship or transition inferred from visible evidence, with some uncertainty. |
| 独立创作 | Authored | A deliberate creative choice or teaching example with no claim to direct in-game evidence. |

### Revisions and reuse

| 中文 | English | Meaning in this project |
| --- | --- | --- |
| 候选版本 | Candidate Revision | The implementation under review. It has yet to be anchored. |
| 审片 | Review | Comparing the candidate with the reference and earlier revisions, identifying visible differences and limits of the evidence. |
| 锚定 | Anchoring | The art director explicitly approves a specific item, revision and scope as a baseline for reuse. |
| 锚定版本 | Anchored Revision | An explicitly approved implementation identified by both ID and revision number. |
| 收录 | Registration | Recording an anchored pose or motion and its dependencies in the public catalog. |
| 复用 | Reuse | Using existing work and specifying its source revision and scope. |
| 直接复用 | Full Reuse | Preserving the entire item. The timing of its invocation may change independently. |
| 部分复用 | Partial Reuse | Using only specific body parts, constraints or time intervals. |
| 修订 | Revision | Changing how the same design looks under its existing ID while keeping the old and new revisions distinct. |
| 新增 | New Entry | Assigning a new ID to a design that needs to exist independently. |

Poses and motions have a many-to-many relationship. A key pose can reference an anchored pose or belong to one motion alone. Breakdowns and per-frame samples need no separate registration. An expression can be part of a static pose or have its own timing within a motion.

## Break down a design

| Design request | Layer | Questions to check |
| --- | --- | --- |
| Rest the chin on both hands | Pose | Do the hand shapes, silhouette and weight support read clearly in a still? |
| Raise the right hand first, then the left | Motion | Can we reuse key poses? How far apart do the hands arrive? |
| Play the existing Flower Hands motion on a head pat | Trigger Configuration | Can we use the motion as is? Which input calls it? |
| React differently to the first pat and repeated pats | Behavior | What history matters? How do we choose a response and when should state reset? |
| Convey warmth and tact across situations | Character, Feature | Which situations support that interpretation? Which behavior choices would change? |

Trigger configuration handles menu entries and random selection from fixed lists. The player handles interruptions and returns to idle. The [defaults](../../desktop/runtime/settings.json) map head pats to D01b and allow blinking while idle. The [character draft](../character.json) records features and a proposed behavior. The runtime does not consume it. A new motion needs no new behavior, and a feature can exist without a corresponding behavior.

## Code-driven real-time 3D animation

The model supplies the appearance, skeleton, skin weights and available expressions. Code determines which joints move first, where hands and feet land and how long to hold each pose. The player evaluates a full-body pose, expression and prop placement at the current time. Three.js draws each frame through WebGL.

To rest the chin on the hands, compute the chin position from the head pose, then set a target for each wrist. Inverse kinematics (IK) solves the upper arm and forearm angles so the hands track the chin. Rotating the camera shows the same pose from another direction.

This technique is called procedural animation. Screenshots and recordings serve as references for comparison. The pet drives the local model directly. [Blender is useful for checking poses](modeling.md) and optional for authoring and playback.

## From a standing pose to Natural Idle

In a still, examine foot support, center of gravity and hand clearance around the skirt. During playback, compare the relative rise and fall of the shoulders, gold chest ornament and head. Account for camera movement before estimating breathing period and amplitude. The stance constrains positions, breathing varies them over time, and blinking can trigger separately.

T02 (Natural Idle) is a looping full-body motion in the [catalog](../motions.json). Its underlying stance has no separate entry. Before building anything new, check exactly which items and revisions have been anchored.
