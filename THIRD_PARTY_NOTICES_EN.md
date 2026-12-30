# Third-party components and assets

[简体中文](THIRD_PARTY_NOTICES.md) · English

The project's own code, scripts, documentation and skills use the [MIT License](LICENSE). See the [MIT license text](https://opensource.org/license/mit). Dependencies and character assets have their own terms.

| Component | Use | Source and terms |
| --- | --- | --- |
| three 0.160.1 | WebGL rendering, bundled into the local runtime page | [Three.js](https://github.com/mrdoob/three.js) · [MIT notice](licenses/three.txt) |
| MMDParser | Reads PMX files via examples/jsm/libs/mmdparser.module.js in the pinned three package | [Upstream license](https://github.com/takahirox/mmd-parser/blob/master/LICENSE) · [Included notice](licenses/mmd-parser.txt) |
| playwright-core 1.56.1 | Local browser automation for development, excluded from the runtime page | [Playwright](https://github.com/microsoft/playwright) · Apache-2.0, see LICENSE in the installed dependency |
| Microsoft.Web.WebView2 1.0.4443.33 | Bridge between the Windows host and WebView2 | [NuGet package and terms](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4443.33) · [NuGet lock file](desktop/windows/packages.lock.json) |

The shared build writes the project license and the Three.js and MMDParser notices to `ThirdParty.txt`. Before distributing Windows binaries, check the notices against the SDK files, loaders and runtimes present in the final package. Users supply the browser, FFmpeg, Blender, system WebKit and local toolchain as needed.

Zenless Zone Zero, 小挽昼, the models and textures belong to their respective rights holders. Model copyright belongs to miHoYo. Model editing by 杏子酱Kyouko. Follow the terms in the original asset package. The repository provides the program and production methods. Development references, models, textures, game footage and audio are excluded from both the repository and pet packages.
