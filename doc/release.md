# 发布前检查

当前版本列在[更新记录](../CHANGELOG.md)。源码、平台试用包与正式签名的分发包分别验收。CI 仅构建和测试，不上传产物，不创建 Release。

## 1. 确认候选

- 核对 `git branch --show-current`、`git remote get-url origin`、`git var GIT_AUTHOR_IDENT` 和当前认证账号。提交者显示名与 GitHub 账号可以不同。常规改动从开发分支通过 PR 合入受保护的 `main`，详见[贡献指南](../CONTRIBUTING.md)。
- 对照 `package.json`、npm 锁、Windows 项目和应用清单中的版本。检查变更记录、第三方声明和 [MIT 许可](../LICENSE)。不要把签名私钥、证书、开发者账号、访问令牌或设备身份写入代码。
- 执行 `git status --short`、`git diff --cached --check` 和 `npm run check:source`。检查器读取 Git 索引中的实际内容。未暂存修改不在结果内。按[文档规范](documentation.md)排查已跟踪文档中的个人记录，确认偏好模板和审片单仍为空白。检查历史中曾经出现的素材和凭据，必要时从干净来源重建候选。新文件放行规则见[贡献指南](../CONTRIBUTING.md)。

## 2. 用无素材副本复验

在空目录中检出同一个候选，确认没有模型、工作记录或本机依赖。可用下面的命令检查已暂存的版本。`git checkout-index` 创建的副本不含 Git 元数据，索引检查应在来源仓库执行。

```sh
git write-tree
work=$(mktemp -d)
git checkout-index --all --prefix="$work/"
(cd "$work" && npm ci --ignore-scripts && npm test && npm run build)
```

仅允许 `stage.html`、`settings.json` 和 `ThirdParty.txt` 进入共享运行目录。比较两端这三项的 SHA-256。确认运行页从用户所选目录按文件名加载资源，且没有模型数据与预览媒体。文档、技能和测试工具留在源码中。审片还要检查[模型和动作](motion-workflow.md)，本机生成物不参与分发。

## 3. 分平台验收

| 平台 | 检查与交付 |
| --- | --- |
| [macOS](desktop.md) | 在 Apple Silicon 上 `npm run package`，核对 DMG 与 SHA-256、应用文件清单和签名类型。自备模型后 `npm run test:mac`。公证、Developer ID 和跨机首启需单独验证 |
| [Windows](windows.md) | 用 `dotnet restore desktop/windows/WanzhouPet.csproj --locked-mode -r win-x64` 核对锁，再运行构建、自测、HostCheck、smoke 与角色输入用例。用 `npm run package:windows` 打便携 ZIP，执行 `scripts/windows/package-check.ps1` 并在新环境检查首次导入、取消与重选、托盘、穿透恢复、缩放、重启、单实例与退出。核对真实产物哈希、签名和 WebView2 附带声明 |

macOS 的 `codesign --sign -` 仅用于本地临时签名。Windows 现阶段没有分发签名流程。正式分发前单独配置平台身份和签名环境，明确标注实际签名、公证与跨机测试状态。校验和只能帮助比对文件内容。

## 4. 接收另一平台的改动

记录来件基线、变更清单和包哈希，先在隔离目录审查。把宿主文件与共享改动分开，迁入 `scripts/windows/` 时复核相对路径、PowerShell 编码和构建输出。共享播放器有更新时重新比较两端资源。旧版测试记录只能证明旧版。若真实安装包、实机检验或美术确认缺失，在候选中逐条标为待办。

## 5. 主分支与合并

空仓库只需初始化一次。仓库所有者明确同意首次公开后，由本人创建 `main`，确认它是默认分支，并核对[文件审阅人](../.github/CODEOWNERS)与 [CI 工作流](../.github/workflows/ci.yml)。首次创建时没有可供 PR 指向的基线，创建权限仅授予所有者。分支创建后，所有更新都走 PR。

1. 检查主分支保护规则是否只匹配 `refs/heads/main`。禁止直接更新、强推和删除。所有 PR 都必须通过 CI，包括所有者自己的 PR。
2. 核对开发分支已跟上最新的 `main`，且 GitHub Actions 的 `test`、`native (macos-15)`、`native (windows-latest)` 均通过。更改任务名或运行平台前同步核对必需检查，避免合并一直等待旧名称。
3. 确认目标分支的 `.github/CODEOWNERS` 覆盖全部路径。按[审阅与合并](../CONTRIBUTING.md#审阅与合并)核对 PR 作者、合并者和最新审批。GitHub 按合并者授予审阅豁免，项目约定只有所有者本人合并自己发起的 PR 时才可使用。其他贡献者的 PR 必须有 @sonbringer 的有效批准。豁免仅适用于审批环节，PR 流程、CI 和适用的美术验收仍须完成。
4. 统一使用 Squash and merge。确认合并后的 `main` 构建通过，核对准备发布的提交和产物。GitHub 自动清理符合条件的开发分支。

## 6. 发布决定

在本地保存本次源码树标识、平台、构建和验证结果、签名状态与未完成项。合并 PR 与对外发布分别决定。维护者明确同意后再创建 Release 或分发产物。
