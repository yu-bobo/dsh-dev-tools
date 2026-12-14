# Changelog

## 0.2.2

- 兼容 DSH 0.3：`engines.dsh` 改为 `>=0.2.0-0`（去掉 `<0.3.0-0` 上限）

## 0.2.1

- JSON 格式化树可搜索键和值，只展开命中节点及其祖先
- 大文档默认折叠，展开后可全部收回；长字符串按栏宽折行
- 输入输出和 Diff 双栏可拖拽调整宽度

## 0.2.0

- 纯本地工具收成 `src/core/kernel.ts`，构建时嵌入侧栏。Hash、AES、Base64 等与宿主共用一份实现
- `devtools_list` 按动作声明参数；缺必填字段时 `devtools_run` 直接报错
- JSON 树节点可复制路径（`$.a.b`、`$.items[0]`）
- JSON↔YAML 仍只在宿主执行
- 优化输入区按钮样式，调整默认操作顺序

## 0.1.3

- JSON 格式化输出改为可折叠树视图，key 分层着色、value 按类型着色，适配浅色/暗色
- 切换 DSH 侧栏后保留各工具输入内容

## 0.1.2

- 新增翻译：侧栏输入与 `devtools_translate` 共用宿主当前默认模型，不另备翻译密钥
- 单次最多 12000 字；保留代码块、URL 与占位符

## 0.1.1

- 新增文本 Diff：双栏输入 / 选文件、实时行级着色、折叠上下文、忽略行尾空白、复制 Unified
- Diff 算法单源：`src/core/diff.ts`，构建时嵌入侧栏，与宿主共用
- Agent：`devtools_run` 支持 `diff` / `compare`（`input` + `inputB`）

## 0.1.0

- 首版：侧栏工具箱 + Pin/Tab 管理
- 工具：JSON、时间戳、UUID、Base64、URL、Hash、AES、Hex、JWT、命名风格、进制、Query
- Agent：`devtools_list` / `devtools_run`
