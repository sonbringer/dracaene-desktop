# Building a full-body pose from a single image

[简体中文](../modeling.md) · English

Use the [framework](framework.md) and [workflow](motion-workflow.md) to choose a full-body pose to reuse or revise. Check the camera, skeleton and expressions on a PMX model you have permission to use. Three.js loads the local model at runtime. Blender is optional for an independent check.

## 1. Match the view

Pause movement and distinguish screen left from the character's left. In a front view, screen left is the character's right. Keep the original textures, transparent background and relative brightness of hair accessories, eye area and skirt hem. Outlines, soft lighting and foot shadows can obscure contact issues. Use one global scale. Align the soles, crown, chin and gold chest ornament before inspecting details. Fit the reference camera separately if needed. The desktop default remains a front view pitched down 20°.

For a still stance, check sole contact first, then compare the relative rotations of the pelvis, shoulder line and head. Examine the gaps between arms and torso, wrist heights and palm directions. Two hands projected close together in a frontal image may be separated in depth. Check the side view and mark estimates.

For an upper-body reference, preserve the selected pose's lower body and foot placement. Prefer an existing anchored revision. Apply shoulders, elbows, wrists, palms, gaze and expression to the full body. Mark side depth, hidden fingers and the back as estimated. Preserve the original center of gravity unless the evidence indicates a shift.

## 2. Solve the rig and expressions

- [Load the model](../../desktop/runtime/model.js) locally to get the bind pose, hierarchy, skin weights and expressions. Indices, fingerprints and channels are version-specific. Before adapting another model, check parentage, left and right, default bone axes, fingers and expression names.
- The [standing pose](../../desktop/rig/standing.js) preserves bone lengths. Y points up, Z forward and X toward the character's left. Convert angles to radians as each function requires. Transform a world-space target direction by the inverse parent world rotation before solving the local rotation. Compute each frame from a consistent baseline to avoid accumulating transforms.
- For the [two-bone solver](../../desktop/runtime/rig.js), choose a wrist or ankle target and an elbow or knee bend direction. Check reach against bone lengths. Watch for flips near full extension. Move the shoulder or hip and correct the bend plane before adjusting forearm twist and helper bones. Finger and thumb directions jointly determine palm orientation.
- For chin support, establish the cheek-to-palm gap before posing knuckles. A hand gripping the shield follows the grip path until release. Check front, side, back and a reduced silhouette. Add follow-through to hair, cuffs and skirt only where the reference supports it.
- The [expression mapping](../../desktop/rig/expressions.js) uses existing model channels. Start neutral, then add brows, eyes and mouth corners separately. Inspect eyelids, lip corners and cheeks from the side. Preserve the user's idle selection while a motion drives the face and restore it on return. Blinks supply only the remaining eyelid closure.

## 3. Optional Blender check

Import an authorized copy locally and keep an unposed reference. Record the importer, unit scale, axes and armature world transform. Check the left shoe, right shoe and crown to confirm orientation. Account for Blender's Z-up convention when comparing with the runtime.

In Pose Mode, match focal length and framing to inspect shoulder blades, hips, elbows, knees and soles. Match the front silhouette, then rotate to check depth. Open the [bone inspection script](../../scripts/blender/inspect_pose.py) in Blender's Text Editor and run it to read **selected pose bones** at the current frame. The system console shows world coordinates and lengths. The script leaves the scene untouched and writes no files. Translate only verifiable directions, distances and timing into control parameters. Keep imported meshes, binding tables, project files and exports out of the repository. The desktop render is the final reference.

## 4. Check support in the desktop render

[Contact checks](../../scripts/review/contact.mjs) use deformed vertices. For sitting, project the horizontal shield triangles onto XZ. Subtract the highest shield surface at each point from the skinned vertex height. Record coverage, minimum gap, near contacts and clear penetrations. Gaps are undefined outside coverage. For this model, an absolute gap below 0.075 model units counts as near contact. A signed gap below −0.05 indicates clear penetration. Reassess both thresholds for any other model.

Sample the seated hold at five times in seconds. Inspect hips, legs, shoes and hem separately. Check the drop, tilt and rise from the side because a height field can miss lateral intersections. For Stroll, sample a complete stride away from transitions. Compare start and end root positions and the lowest point of each boot. For hiding, compare the front view with and without the character behind the shield at three window aspect ratios. Review unsampled times, angles and materials by eye.

See the [review guide](art-direction.md) for visual comparisons and the [workflow](motion-workflow.md) for commands.
