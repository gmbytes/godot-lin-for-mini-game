# godot-lin-for-mini-game

`0.2.0-preview` 使用 Lin 0.19.0 编译。它接收 Godot 4.8 的单线程 Web 引擎、游戏资源包和 Lin WASM，输出可导入微信开发者工具的目录。导出器离线工作。主工程会核对导出器版本与产物摘要，升级后请重新导出。运行时适配代码通过 Lin 的 `@Embed` 内嵌。导出时会校验 `lin.wasm` 的 WebAssembly v1 文件头，在原始 `godot.js` 中确认每个适配位置唯一、互不重叠，再按源文件顺序组装加载器。

## 与 godot-lin 一起使用

在 [godot-lin](https://github.com/gmbytes/godot-lin) 工作区执行以下命令。

```console
just setup
just plugin
just export tower -p wechat
just test tower -p wechat --skip-build
just preview tower -p wechat --skip-build
```

## 独立构建

需要 just 和 Lin 0.19.0。把编译器放进 PATH，或用环境变量 `LIN` 指定可执行文件的绝对路径。

```console
just build
just test
just export input output touristappid landscape
just export "input directory" "bin/微信 竖屏" touristappid portrait
```

独立构建的工具写入 Git 忽略的 `bin/`，Windows 下为 `bin/mini.exe`。`just export` 把路径、AppID 和方向作为环境变量传入编译后的 Lin 工具，路径中有空格时请加引号。输入和输出使用不同目录。输出必须为空。可选方向为 `landscape` 或 `portrait`。本地预览可用 `touristappid`，真实 AppID 由开发者提供。不要将本地配置提交到仓库。

| 输入文件 | 内容 |
| --- | --- |
| `godot.js` | Godot 4.8 单线程模板的引擎包装器。导出时精确匹配关键片段，版本不符会中止。 |
| `godot.wasm.br` | 与上述 JS 匹配的 Brotli 压缩引擎 |
| `godot.zip` | Godot Web 预设通过 `--export-pack` 生成的 ZIP 资源包 |
| `lin.wasm` | 游戏的 Lin 模块 |
| `lin_host.js` | 提供 `createLinHost` 的宿主适配器 |

## 加载与验证范围

`game.js` 先启动 Lin，再加载 `engine` 分包。运行时用 `WXWebAssembly` 加载本地模块，把微信触控事件交给 Godot 使用的同一画布。导出时会嵌入 Lin WASM 的 SHA-256，并记录引擎 JS 摘要。

适配器为原生画布和只读画布提供本地父节点，供 Godot 初始化输入法。主工程中的 Node 测试检查这两种画布，Chrome 测试从导出的 `game.js` 启动两个 WASM，等待首帧后回放游戏触控用例。微信开发者工具及手机仍需独立验证。标准 Web 模板用于本地验证，发布时请检查目标环境的 WASM 特性、压缩格式和分包大小。工具不会上传游戏。

在微信环境中，插件跳过浏览器标签页图标和自定义鼠标图标，避免这些操作依赖 `Blob` 与对象 URL。宿主没有 Web Crypto 时，适配器从微信的 [getRandomValues](https://developers.weixin.qq.com/minigame/dev/api/base/crypto/UserCryptoManager.getRandomValues.html) 接口异步预取随机字节，供 Godot 的同步调用使用。接口不可用、返回长度错误或随机字节耗尽时会报告错误。

## 许可

[Apache License 2.0](LICENSE)。画布事件解析和 Lin 启动适配来自 godot-lin 的同许可代码。仓库不包含 Godot 引擎、游戏资源或第三方插件。
