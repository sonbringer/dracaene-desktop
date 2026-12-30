# Reviewing poses and motions

[简体中文](../art-direction.md) · English

The aim is to recreate the in-game design as closely as possible. Record visible facts, inferred causes and the art director's judgment separately. Use the [framework](framework.md) to decide whether to review a pose, a motion or the complete response to a trigger.

## Set up a comparison

1. **Watch the whole scene.** Check the preceding and following movements and the camera path. Similar motions in different scenes may have different lead-ins, speeds or weight distribution.
2. **Control the comparison.** Keep the previous anchored revision and note what should change. Fix the model, viewpoint, lighting and global scale. To compare cadence, start with the same gait and camera.
3. **Align a visible event.** Choose the same heel strike or palm contact in both clips. Include the full transitions on either side. Play them side by side at normal speed and look for the first subsequent events that drift apart. Global speed changes can hide local timing errors.
4. **Watch the result before diagnosing it.** View the full motion at desktop size, then slow down or step through frames. Compare against the game to find discrepancies and against the last anchored revision to catch regressions.

### Incomplete references

Decide which details need direct evidence and where estimates are acceptable. For a screenshot, match the camera and compare the visible silhouette, hand shapes and expression. Use full-speed previews to judge whether the sequence and holds feel natural. If the design requires precise timing, mark that point unverified and keep reviewing the rest.

## Eight aspects to review

| Aspect | What can be misleading | How to check |
| --- | --- | --- |
| Reference and silhouette | A still matches, but the hand lift comes from another scene | Trace hand shape, onset and landing to their sources. Look at outlines and gaps between head, hands, feet and props. |
| Timing and holds | Slowing everything down helps readability but makes the start sluggish | Measure event intervals. Separate preparation, travel, arrival, hold and recovery. Adjust just the phase that drifts where possible. |
| Weight and support | The pelvis lines up but the character floats, or a boot toe slides as a unit | Watch weight transfer to a foot, shield or opposite leg around contact. Check the side silhouette, then measure skinned vertices. |
| Joint paths | Key poses match but a wrist clips the chest or a knee flips in between | Inspect arcs and elbow and knee directions around peaks. Add a breakdown to guide the path while preserving bone lengths. |
| Range of movement | Larger arm swings obscure missing weight shifts | Track a fixed torso landmark and the gap between hands and clothing. Add follow-through only where supported by evidence. |
| Expression and gaze | An extra nod, tilt or expression changes the character's demeanor | Watch once with the face hidden and once with the body hidden. Time the face separately and allow intentional stillness. |
| View and scale | Perspective looks like greater movement, or sitting makes the character shrink | Start with the default camera, original textures, full body and constant global scale. Check side, rear, manual views and a small window. |
| Entry and exit | Starting at a fixed frame causes a shoulder or face to jump on return | Trigger at different breathing phases and mid-blink. Test repeated selections, early stops and exits from a hold. |

## Turn impressions into testable questions

Suppose two walks last equally long but the candidate's feet seem to slide. Mark heel lift, toe-off and opposite foot contact. Compare how far the contact point travels during support. If the events already align, examine the sole path and root displacement. Duration alone cannot distinguish timing errors from path errors.

Record which event differs, what to preserve and how to verify the next edit. Use [geometry checks](modeling.md) for depth that one view cannot resolve. Mark remaining gaps unverified. Keep technical results and art direction decisions separate on the local [review sheet](review-template.md). Follow the [workflow](motion-workflow.md) for anchoring and registration.
