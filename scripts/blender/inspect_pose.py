"""Print the evaluated world endpoints of selected pose bones in Blender."""
import json


def measure(armature, names):
    world = armature.matrix_world
    for name in names:
        bone = armature.pose.bones[name]
        head, tail = world @ bone.head, world @ bone.tail
        yield dict(bone=name, head=list(head), tail=list(tail), length=(tail - head).length)


def main():
    import bpy

    context = bpy.context
    obj = context.active_object
    selected = context.selected_pose_bones_from_active_object
    if not obj or obj.type != 'ARMATURE' or not selected:
        raise ValueError('请在姿态模式下选中当前骨架的待测骨骼')
    evaluated = obj.evaluated_get(context.evaluated_depsgraph_get())
    print(json.dumps(dict(frame=context.scene.frame_current,
                          measurements=list(measure(evaluated, [b.name for b in selected]))),
                     ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
