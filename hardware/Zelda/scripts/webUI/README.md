# Zelda 板卡管理网页

从仓库根目录启动静态服务器，然后在浏览器打开 [板卡管理网页](http://127.0.0.1:8000/scripts/webUI/)。

```powershell
python -m http.server 8000 --bind 127.0.0.1 --directory hardware/Zelda
```

部署时需要一并提供 `scripts/webUI/` 和 `bitstreams/bitstreams.json`，保留它们在 `hardware/Zelda` 下的相对位置。

## PL 参数

在「ARM 系统状态」的「固件配置」中选择参考时钟，并填写两个 100 GbE 网口的 IPv4 地址及前缀长度。在通道发送表中，可独立设置每个通道的使能状态和发送网口。点击「应用配置」提交本页设置。参数操作目前只更新页面内的演示状态，ARM 侧读写接口待接入。

## 比特流清单

编辑 [bitstreams.json](../../bitstreams/bitstreams.json) 中的 `bitstreams`。每条记录的 `file` 是唯一的文件名，`parameters` 按字段键记录参数。清单包含 1、2、4 GS/s 三种演示条目。时钟源和通道使能通过 PL 参数设置。录入实际文件后，将 `demo` 设为 `false`。

在 `fields` 中定义字段的 `key`、`label` 和 `type`。字段顺序决定列表列的顺序。设置 `filter: true` 会同时生成一个筛选控件。未提供的参数显示为 `—`。

| 类型 | 参数值及配置 |
| --- | --- |
| `number` | 数字，可在字段定义中填写 `unit` |
| `enum` | 字符串，使用字段定义中的 `options` 将取值映射成显示标签 |
| `channels` | 已使能通道的编号数组，从 1 开始。字段定义中的 `count` 指定通道总数。筛选显示包含所有已勾选通道的文件 |
| `boolean` | `true` 或 `false` |
| `text` | 字符串 |

例如，往 `fields` 添加 `{ "key": "decimation", "label": "抽取倍率", "type": "number", "filter": true }`，然后在各文件的 `parameters` 中填写 `"decimation": 2` 等取值，页面会自动添加对应的筛选条件和列表列。

## 比特流手动选择

在第三个标签页中从本机选择 `.bit` 或 `.xsa` 文件。网页只在当前页面持有选中的文件，刷新后需要重新选择。上电自动烧录设置记录文件名和来源，不保存文件内容。

ARM 系统状态为演示数据。上电自动烧录选项仅记录在当前浏览器，两个烧录按钮均为待接入的占位控件。
