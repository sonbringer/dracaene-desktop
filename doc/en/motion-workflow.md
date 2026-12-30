# Designing and maintaining poses and motions

[简体中文](../motion-workflow.md) · English

The art director proposes the design, supplies references and decides what to anchor. The developer researches existing work, implements candidates, compares results and runs regression checks. Start with the [glossary and layers](framework.md). Use relevant parts of the [review sheet](review-template.md) if you need a record.

## 1. Discuss the design

Describe the visible result in one sentence, then identify the layers together. A design can involve several changes, each with its own acceptance criteria. Distinguish recreating gameplay from authoring original material. Stop after analysis if the request is conceptual.

- For a still, look for poses first. For an entry, hold, changing expression or exit, look for motions too.
- For a menu, timer or input mapping, start with [trigger configuration](../../desktop/runtime/settings.json). If only the entry point changes, keep the motion revision and test the trigger, interruption and exit.
- If context or interaction history determines the response, describe the state, choices and reset conditions the behavior would need. Check the [character draft](../character.json) for features if the design involves character traits. The draft is separate from the runtime. This version has no independent behavior module.

With limited evidence, agree on [what to review](art-direction.md#incomplete-references). A screenshot of the character resting her chin on her hands can establish hand shape and lip corners. The order of raising her hands and smiling is still an estimate. Decide after watching a full-speed preview.

## 2. Find reusable work and assess impact

Run the [catalog query](../../scripts/motion/catalog.cjs) from the repository root. No model is needed. Omit the ID to list registered items. Supply one to see source revisions, direct and indirect consumers and their default triggers.

```sh
node scripts/motion/catalog.cjs
node scripts/motion/catalog.cjs T04
```

The command prints Chinese labels. Look up the ID in the catalog for its English name and source notes. 复用 marks a dependency, 直接影响 and 间接影响 list direct and indirect consumers, and 触发配置 lists the configured routes.

Compare scene, pose, contact and timing in the [catalog](../motions.json), then check [pose parameters](../../desktop/runtime/poses.js), [motion evaluation](../../desktop/runtime/actions.js) and the [controller](../../desktop/runtime/controller.js). The tool follows recorded dependencies. Inspect callers yourself when changing shared solvers, transitions, expressions or cameras and expand regression coverage accordingly.

| Decision | When to use it | What to do |
| --- | --- | --- |
| Full Reuse | An anchored item meets the design | Keep the original ID and revision. If you need a new entry point, adjust only trigger configuration and test integration. |
| Partial Reuse | You need a body part, constraint or interval | Record the source ID, revision and scope. Review changed parts separately. The full source pose need never appear in the motion. |
| Revision | The same design needs a visual change | Keep its ID. Retain the anchored revision for comparison and make a separate candidate. |
| New Entry | Independent design, or both versions must remain usable | Choose a free ID and start at R1 on first approval. You can reference existing poses or motions. |

For example, a key pose in G02 uses all of T04. S04 uses just its grip and shield parameters. Check both when changing the wrist position in T04.

For a new expression, examine what the motion retains. Keeping the entire pose and delaying the smile within the motion is full reuse. Keeping only the body and hand shapes and replacing the expression is partial reuse. Both approaches can preserve the anchored source pose.

### Closing the discussion

In a sentence or two, summarize what changes, which revision to reuse and how to judge the result. Mention other affected motions or triggers. Carry forward agreed decisions and ask only about differences that affect the approach. A completed form or a separate sign-off on the summary is optional.

> Start with G02@R5 and delay the smile slightly. Keep the entire shield stance from T04@R1 and the existing shield recovery timing. Align both versions at the moment she settles into her stance and compare the onset of the smile at normal speed.

This summary defines the scope. The implementation still needs review and anchoring.

## 3. Build a candidate revision

Keep a way to roll back the code and a local comparison. Use Git history for committed revisions. Save a separate local working copy for uncommitted work. Change one thing at a time. Candidate numbers identify local trials only and consume no public revision numbers.

**Start with independent poses.** Follow the [posing guide](modeling.md) to recreate the whole body. Reuse unchanged anchored revisions. If the motion depends on a new or revised independent pose, review and anchor that pose first. You may review stills and playback together, recording separate decisions. Review breakdowns that only guide this motion as part of the motion.

**Then examine continuous movement.** After the stills pass review, check initiation, travel, weight transfer and the finish. Watch at normal speed before slowing down to diagnose problems. The default desktop view faces the character with a 20° downward pitch. Use side and rear views for inspection.

### Five steps in motion authoring

| Step | What to encode | How to inspect it |
| --- | --- | --- |
| Timing | Mark onset, contact, hold and recovery in seconds | Align gameplay and candidate on one event. Measure travel and hold durations separately. |
| Key Pose | `kind: "pose"` with upper and lower body, gaze, hands and props | Compare silhouette, balance and contacts from one camera. Retain the original lower body for waist-up references. |
| Breakdown | `kind: "breakdown"` for elbow and knee direction, wrist arcs and foot transitions | Check in slow motion for palms passing through the body or knees flipping. |
| Overlap | Offset keys or use `delays` to stagger starts and stops of shoulders, wrists, head and hair tips | Track momentum across joints. Avoid stopping everything together. Hands and grip points share a path while holding a prop. |
| Polish | Play back the final rig, expressions and props and record the worst frames | Check pauses, seams, soles, occlusion and clipping before art review. |

Use the [glossary](framework.md) to label `evidence` at each key event as observed (`observed`), estimated (`estimated`) or authored (`authored`). Keep original footage and timecodes local. A still establishes only the state at that instant.

### Start with a runnable example

The [focus example](../../scripts/motion/focus.json) demonstrates two channels, chest and head, with the head following 63 ms later. This teaching example is separate from the [catalog](../motions.json). JSON drafts do not automatically appear in the menu.

Run these commands from the root. Choose an unused ID for a new file. Existing files are preserved.

```sh
npm ci --ignore-scripts
npm test
node scripts/motion/clip.cjs init Demo .build/drafts/Demo.json
node scripts/motion/clip.cjs check .build/drafts/Demo.json
```

Replace the generated sample channels and key events. Each `values` array follows `channels` order. The first key starts at 0 and subsequent times must increase strictly. Positive delay means lag, negative delay means lead. Define the units for each channel. The example uses weights from 0 to 1.

```js
const Motion = require('./desktop/motion/engine')
const spec = require('./scripts/motion/focus.json')
const clip = Motion.compile(spec)
const { chest, head } = clip.at(0.18)
const report = Motion.audit(clip.endTime, t => Object.values(clip.at(t)))
console.log({ chest, head, report })
```

[Curve evaluation](../../desktop/motion/engine.js) uses piecewise cubic Hermite interpolation. Interior slopes use the harmonic mean of adjacent velocities going in the same direction and fall to zero at reversals. This lets a motion pass through breakdowns without stopping at every key. Frame stepping and scrubbing should agree. For a quicker hand lift, shorten that section first and add a breakdown that guides the elbow around the chest. Use global speed changes only for comparison.

For a one-way transition, `duration` ends at the last key. `endTime` includes the tail of any positive delay. Check the initial and target states. They can differ. For loops, set `cycle: true`, match first and last values on every channel and sample delays periodically.

### Connect the motion to the desktop

1. Find reusable poses in [pose parameters](../../desktop/runtime/poses.js) and the [rig solver](../../desktop/runtime/rig.js). Establish foot and hand constraints with the [posing guide](modeling.md).
2. [Motion tracks](../../desktop/runtime/clips.js) take the same compile input. [Motion evaluation](../../desktop/runtime/actions.js) binds channels to bones, expressions and props. Edit existing JS tracks in place. Stroll also has a [foot roll solver](../../desktop/runtime/walk.js). After retiming, check both playback time and source curve time.
3. For a preview, wire up the [controller](../../desktop/runtime/controller.js) in a local development copy and add a suitable review case. Give the [recording script](../../scripts/review/record.mjs) an event, warm-up and clip length. Preview candidates locally. Adding a pose requires no trigger changes.

### Playback and contact

The [player](../../desktop/motion/player.js) takes seconds from an external clock. The caller applies the current pose to the skeleton and props. Split a round trip into entry, hold and exit if useful. Inspect both ends of the hold separately.

```js
const createPlayer = require('./desktop/motion/player')
const player = createPlayer(6, [1, 5])
player.hold()
player.advance(5.25) // Wrap to 1.25 seconds
player.release()     // Continue from here into the exit
player.advance(4)    // Now in recovery at 5.25 seconds
```

For standing and sitting, measure the gap between the skin and its support. Update bone world matrices, then use [supportSurface](../../desktop/motion/contact.js) for world-space heights of the prop triangles. Pass vertex indices for the load-bearing area to `surface.measure(skinnedMesh, vertexIndices)`. A negative `min` places a vertex below the highest local surface. A result of `null` means no overlap. The default near-contact threshold is 0.075 model units and the clear penetration threshold is −0.05. Reassess for other models. Rebuild the height field when the prop moves or rotates. It covers upward-facing supports and cannot rule out all self-intersections or lateral clipping.

Check sole motion separately from travel. When walking in place, the supporting foot should move back relative to the body. The root may bob and shift weight sideways without accumulating forward displacement. Lock the camera so it cannot compensate for drift.

### Triggers and trials

Register each motion once and reuse it by ID. The [trigger selector](../../desktop/motion/triggers.js) combines these settings with implemented motions to build the menu. See the [catalog](../motions.json) for anchored revisions. Only one primary full-body motion plays at a time. Blinks can overlay it.

| Field | Meaning |
| --- | --- |
| `auto.pool`, `auto.intervalSeconds` | While idle, pick a random delay within the range in seconds, then select a pool entry with equal probability. |
| `headPat` | Choose from the list on a recognized head pat. A single entry always plays. |
| `manual` | Only available through the motion menu. Excluded from automatic and interactive pools. |
| `shortcut` | A top-level shortcut with a fixed label. Click to enter and hold, then click again to recover. |

Menu playback and looping reviews use the same motion with separate repeat counts. Empty arrays disable groups. User input takes priority over timers. Sustained motions stay out of random selection. For mapping changes, check the input, menu deduplication, repeat count and return to idle. See [macOS](desktop.md) and [Windows](windows.md) for interaction and settings recovery.

The standalone pet keeps the breathing clock running during motions. Hiding or pausing stops both. The [player](../../desktop/runtime/actions.js) samples idle at the same instant during transitions and blends local bone positions, rotations and facial expressions. Consecutive motions share this timeline across the first exit and the next entry.

New motions automatically use [Motion.transition](../../desktop/motion/engine.js). Entry and exit take at most 0.26 and 0.32 seconds respectively. Neither can exceed one third of the clip or intrude on the hold. Declare constraints only as needed. For example, chin support uses `keepStance` to keep feet planted, Stroll uses `cycle` to stop from the current gait, and Sit on the Shield uses `hold` to preserve standing up and recovering the shield. Blinks layer separately over the expression.

Check how a user-selected idle expression gives way to the motion's expression and returns. Temporary camera choices must respect manual angles. Keep global size constant between motions. After scaling, check that the [live silhouette](../../desktop/rig/hit-test.js) and visible props still match the clickable area.

## 4. Review and regression testing

1. Follow the [review guide](art-direction.md) to compare the reference, previous anchored revision and candidate. Fix the camera and scale. Mark event differences and details the reference cannot establish. Review poses as stills, motions in full and trigger configuration through real input and exit.
2. Run `Motion.audit` on the final output. Include bone matrices, expressions and visible props. At 60 samples per second by default, it reports endpoint differences, longest complete standstill and time of greatest adjacent change. Large turns and blinks can produce peaks. Inspect nearby frames. Sampling frequency does not measure device frame rate.
3. Trigger at different breathing phases, during a blink and with a custom expression. Try consecutive selections. Compare both ends of a one-shot motion with idle at the corresponding times. Compare the two ends directly for idle loops and seated holds.
4. Retest each dependency found in step 2. Separate changes from preserved features and technical checks from art decisions. Mark unavailable platforms and missing materials unverified. Return failed cases to the candidate stage.

## 5. Anchoring, registration and rollback

Only the art director can anchor a specific item, revision and scope by explicit approval. Partial approval applies only to the specified parts. Passing tests, permission to implement or approval of another revision cannot substitute. Review any subsequent visual changes again.

- **Registration.** The [catalog](../motions.json) keeps only the current anchored revision for each ID. Use `type: "pose"` or `type: "motion"`. Record a positive integer `revision`, `status: "approved"`, full-body scope, default pitch, inspiration and applicable timing. Exclude tutorial tracks, drafts and unapproved trials.
- **Dependencies.** In `uses`, list only direct registered dependencies, including full and partial references. Use `[]` for none. Identify the source by `id` and `revision`. Set `mode` to `full` or `partial` and describe the reused parts in `detail`. List each source once. Maintain general algorithms and entry points in code and configuration.
- **Updating references.** After re-anchoring a changed design, increment its revision under the same ID. Inspect all consumers. Where the effect is unchanged, update only the referenced revision. Review and anchor affected visuals separately. Assign a separate ID to designs that must coexist. Never bulk-bump revisions to silence validation errors.
- **Consistency and rollback.** The catalog records revisions while the player calls code by ID. Update the implementation, catalog, affected trigger configuration and tests together. Keep the original anchored revision if verification is incomplete. Restore those files and references together on rollback, query impact again and rerun regression checks. Check dependencies before removing an entry point and retain items other designs still use.

After regression checks and applicable art approval, follow [Contributing](../../CONTRIBUTING_EN.md) to submit the public changes. Keep references, recordings, exported pages, review history and preferences local per the [documentation guide](documentation.md).

## Repeatable checks

Without a model, run `npm test` and `npm run build`. The build produces only the loader, settings and notices. Geometry checks also require desktop Chrome and a [supported local model](desktop.md). At the root, set `PET_MODEL_DIR` to the directory containing both PMX files or place your copy under the ignored `assets/德蕾琪娜/` path. Recording and comparison require FFmpeg, ffprobe and libx264.

```sh
export PET_MODEL_DIR="/本机路径/德蕾琪娜"
npm run review
npm run review -- angles
npm run review -- record D01b
npm run compare -- "/本机路径/参考.mp4" 6.4 .build/review/checks/D01b-after.mp4 1.625 0.8 3
```

Replace the example paths with your model folder and reference video. In PowerShell use `$env:PET_MODEL_DIR = 'D:\素材\德蕾琪娜'`. Results go to `.build/review/checks/`. Sampling and recording reuse filenames. Copy the previous run elsewhere locally before comparing. The arguments to `compare` are left clip, left event in seconds, right clip, right event in seconds, lead-in and total duration. The example assumes the hands open like a flower at 6.4 seconds on the left and after about 1 second of warm-up plus 0.625 seconds on the right. Use actual event times. The output is a silent, normal-speed comparison capped by the shorter clip. Converting to 60 fps adds no motion information to the reference.

| Check | Readings and limits |
| --- | --- |
| `audit.json` | Bone matrices, expressions and visible props. Check scrubbing reproducibility, phase-matched endpoints, hold loops and consecutive changes. Explain intentional stillness separately. |
| `after.json` | Measures 16 joints at 430 × 410 logical points. Samples 5 motions and an early stop during Stroll at 4 breathing phases each. First-frame displacement on entry and return must each stay below 0.5 logical points. Intentional fast movement within a motion is unrestricted. |
| `faces.mjs` console | Trigger a head pat with 10 idle expressions at 9 points in the breathing cycle. Check transitions and ankle positions. Review peak expression values by eye. |
| `contact.json` | Run alone with `npm run review -- contact`. Measures sitting, gait and hiding. See [geometry checks](modeling.md). |
| `angles.png` | Front, side and rear full-body views. Optional recordings include D01b, W01, G01, G02, S04, smirk and stop. The last two test a custom expression and stopping mid-stride. |

After technical checks, test input in the [native Mac window](desktop.md) or [Windows host](windows.md). The [local launcher](../../scripts/dev.py) manages development previews. Report only cases actually run on available platforms.
