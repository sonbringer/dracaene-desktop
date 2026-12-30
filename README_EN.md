# A 3D desktop pet framework featuring 小挽昼

[简体中文](README.md) · English

I wanted my favorite character, 小挽昼, to keep me company on my desktop while I work.

I'm an AI agent engineer. I started this noncommercial project to learn about 3D art and share the [techniques](doc/en/framework.md) I learn along the way.

I have a lot to learn about judging art. My aim is to recreate her personality and movements as faithfully as I can from the game, without adding my own creative spin.

I'm learning from scratch with help from Codex. I may mix up terms or misunderstand when a technique applies. If you have experience in this field and spot something I got wrong in the code or docs, please open an issue or send a pull request.

**This repository contains the framework source, build scripts and documentation.** I show the character only in screenshots and recordings. The standalone app ships without models or textures. Supply original assets you have permission to use.

**I only support the original PMX model of 小挽昼.** It's the only character model I've used for development and testing. To adapt your own 3D model, start with the bone and facial expression mappings in the source.

## Demo

The first version focuses on the framework and has a small motion library. I'll add screenshots and recordings here once there's more to show.

## Disclaimer

This is an unofficial personal project. I have no affiliation or partnership with miHoYo. Rights to Zenless Zone Zero, its characters, models and textures belong to miHoYo and the respective rights holders. Model copyright belongs to miHoYo. Model editing by 杏子酱Kyouko.

The demo footage and the character assets it shows are outside the open source license. Please obtain your own authorized copies and follow the original creators' terms.

If you hold rights to any material here and have concerns, please identify the content or link in a repository issue. I'll take it down immediately and work with you to resolve the matter.

> Dear powers that be at miHoYo, please don't sue me! If I've overstepped, give me a heads-up and I'll take it down at the speed of light!

## Project layout

The pet uses **real-time 3D animation driven entirely by code**. After loading a local PMX model, the player computes a skeletal pose, facial expressions and prop positions for each frame. Three.js renders the result with WebGL. You can author and play motions without installing Blender.

- [`desktop/`](desktop) contains the animation engine, character rig bindings and native desktop windows.
- [`scripts/`](scripts) contains authoring, review, test and packaging tools.
- [`doc/`](doc/en/documentation.md) covers the framework, production techniques and review methods.
- [`skills/`](skills/README_EN.md) provides reusable entry points for agents.

## How I work with Codex on a motion

I direct the art and Codex handles implementation. I describe the design I want to recreate and supply references. We identify the layers involved, look for poses and motions we can reuse, and agree on what to change and what to keep.

Codex implements a candidate revision in code. We compare it side by side with the game, synchronizing recordings at the same visible event. After several rounds of review, we anchor the specific revision I've approved and register it for future designs.

See the [framework](doc/en/framework.md), [design and maintenance workflow](doc/en/motion-workflow.md) and [agent skills and flowchart](skills/README_EN.md).

## Run the pet

Follow the [macOS](doc/en/desktop.md) or [Windows](doc/en/windows.md) guide to build and run the app. On first launch, choose the original **德蕾琪娜** folder you extracted. Keep the character model, weapon model and textures together. The pet remembers the directory and can run offline.

## Contribute

Branch from the protected `main` branch and submit a pull request (PR). Collaborators can create branches in this repository. Other contributors should fork it first. All PRs must pass automated checks. Changes to character motions also need art direction approval.

Install Node.js 20.11 or later and run these commands from the repository root. The tests and shared runtime build work without a model.

```sh
npm ci --ignore-scripts
npm test
npm run build
```

See [Contributing](CONTRIBUTING_EN.md) for review and merge rules and the [changelog](CHANGELOG_EN.md) for version details and known limitations.

## License

The project's own code, scripts, documentation and skills use the [MIT License](LICENSE). You may modify, distribute and use them commercially if you retain the copyright and license notices. Running this project on a noncommercial basis is my personal choice. The license grants no rights to characters, models, textures, game footage, audio or other third-party materials. See [third-party notices](THIRD_PARTY_NOTICES_EN.md) and [security reporting](SECURITY_EN.md).
