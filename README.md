# dsh-developer-tools

DeepSeek Harness 侧栏开发者工具箱：JSON / 时间戳 / UUID / Base64 / Hash / AES 等，支持 **Pin 到 Tab**，并提供 Agent 工具。

仓库目录仍为 `dsh-dev-tools`；npm 包名为 `dsh-developer-tools`（避免与已有包 `dsh-devtools` 冲突）。

## 安装

需要 Node.js ≥ 20、DSH ≥ 0.2.0。

本地开发（link）：

```sh
dsh plugin --profile desktop add link:F:/Private/projects/dsh-dev-tools
```

或 npm / Git 发布后：

```sh
dsh plugin --profile desktop add dsh-developer-tools
```

安装后重启对应 profile（Desktop 重启应用，web 重启 `dsh web`）。

## 功能

### 侧栏 UI

- 顶栏显示已 Pin 的工具 Tab，右侧「管理」可增删、排序
- 默认 Pin：JSON、时间戳、UUID、Base64、Hash
- 偏好保存在浏览器 `localStorage`

内置工具：JSON、时间戳、UUID、Base64、URL、Hash、AES-GCM、Hex、JWT 解码、命名风格、进制转换、Query String、文本 Diff、翻译。

翻译走宿主当前默认模型（账号登录一般是 `deepseek-account`），不另备翻译密钥，会消耗 token。侧栏与 `devtools_translate` 共用 `POST /dev-tools/translate`。单次最多 12000 字。

JSON 格式化结果是可折叠树，可搜索键和值，节点上可以复制路径（`$.user.name`、`$.items[0]`）。大文档默认折叠。左右两栏可以拖拽调整宽度。

纯本地工具（JSON 格式化、Hash、AES、Diff 等）只有一份实现：`src/core/kernel.ts`。侧栏构建时嵌入它，Agent 的 `devtools_run` 调用同一份。JSON↔YAML 依赖 `yaml` 包，只在宿主执行。AES 口令只参与当场计算，不写入配置。

### Agent 工具

| 工具 | 说明 |
|------|------|
| `devtools_list` | 列出本地工具、动作，以及每个动作的必填参数 |
| `devtools_run` | 执行 `tool` + `action`（如 `json`/`format`）。缺必填参数会报错 |
| `devtools_translate` | 用宿主模型翻译（`input` + `target`，可选 `source`） |

示例：

```text
devtools_run({ tool: "uuid", action: "v4", count: 3 })
devtools_run({ tool: "hash", action: "sha256", input: "hello" })
devtools_run({ tool: "timestamp", action: "now" })
devtools_run({ tool: "diff", action: "compare", input: "a\\nb", inputB: "a\\nc" })
devtools_translate({ input: "hello", target: "中文" })
```

AES 使用 PBKDF2 + AES-256-GCM，口令仅用于当场加解密，不会上传。

## 开发

```sh
npm install
npm run build
npm run dev   # watch host bundle
```

- 宿主逻辑：`src/` → `lib/`（tsdown）
- 浏览器 UI：手写 `client.js`（`window.__ModuleLoader__`）
- 本地算法唯一源：`src/core/kernel.ts`（含 `src/core/diff.ts`）。`npm run build` 嵌入侧栏
- `npm run check` 对照 Node crypto 核对哈希、编解码，以及旧 AES 密文还能解

## License

MIT
