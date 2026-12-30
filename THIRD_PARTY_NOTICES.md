# 第三方组件与素材

简体中文 · [English](THIRD_PARTY_NOTICES_EN.md)

自有代码、脚本、文档和技能采用 [MIT](LICENSE)，可对照 [MIT 许可原文](https://opensource.org/license/mit)。依赖与角色相关权利各自独立。

| 组件 | 用途 | 来源与许可 |
| --- | --- | --- |
| three 0.160.1 | WebGL 渲染，随本地运行页构建 | [Three.js](https://github.com/mrdoob/three.js) · [MIT 声明](licenses/three.txt) |
| MMDParser | 来自锁定版本 three 的 examples/jsm/libs/mmdparser.module.js，用于读取 PMX | [上游许可](https://github.com/takahirox/mmd-parser/blob/master/LICENSE) · [随附声明](licenses/mmd-parser.txt) |
| playwright-core 1.56.1 | 开发者在本地控制浏览器，未打入运行页 | [Playwright](https://github.com/microsoft/playwright) · Apache-2.0，见安装依赖中的 LICENSE |
| Microsoft.Web.WebView2 1.0.4443.33 | Windows 宿主与 WebView2 桥接 | [NuGet 包及适用条款](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4443.33) · 版本见 [NuGet 锁文件](desktop/windows/packages.lock.json) |

共享构建会把项目许可、Three.js 与 MMDParser 声明写入 `ThirdParty.txt`。发布 Windows 二进制前须按最终包实际包含的 SDK 文件、加载器和运行库核对附带声明。浏览器、FFmpeg、Blender、系统 WebKit 和本机工具链由用户另行准备。

《绝区零》、小挽昼及角色模型和贴图归相应权利人所有。模型版权归 miHoYo，模型编辑为杏子酱Kyouko。请遵守原素材包的使用约定。仓库只提供程序与制作方法。开发参照、模型、贴图、游戏画面和音频不随仓库或桌宠包分发。
