# 工作区分组

[English](README.md) · [Русский](README.ru.md) · [简体中文](README.zh.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![DSH >= 0.2.2-rc.1](https://img.shields.io/badge/DSH-%3E%3D0.2.2--rc.1-blue.svg)](package.json)

DeepSeek Harness 网页界面左侧边栏里的具名可折叠工作区分组。插件接管侧边栏的工作区区域：工作区被放进具名分组，未分组的一律留在「Без группы」下，分组构成由 Host 保存，因此重启、换浏览器、换端口后都还在。它不添加页面、面板、工具或命令；没有统计、费用或看板，也从不删除会话或工作区文件夹——会话只能归档，从列表移除工作区后其会话仍留在磁盘上。由于它接管了该区域，内置浏览器的搜索、固定和拖拽排序在该插件启用期间不会复现；移除插件后恢复内置浏览器。本版本的侧边栏标签是俄文，文中按原样引用。

## 新增内容

| 行 | 效果 |
| --- | --- |
| `workspace-groups`（插件行） | Host 部分挂载 `GET`、`HEAD`、`PUT` 和 `POST /api/workspace-groups`；浏览器部分以 `priority: -10` 把分组浏览器注册到 `sidebar.workspaces`，因此它替代内置浏览器渲染。 |
| 侧边栏头部 | 「Группы」标题与三个按钮：「Новая группа」（文件夹）、「Добавить рабочее пространство」（加号）和归档视图菜单（「Показ архива」）。 |
| 分组行 | 折叠箭头、文件夹图标、名称、成员数，以及带「Переименовать」和「Удалить группу…」的 `…` 菜单。 |
| 工作区行 | 展开或收起其会话、按钮「Новый чат」，以及带「Переименовать」「Переместить в группу…」「Убрать из списка…」的 `…` 菜单（「Действия」）。 |
| 会话行 | 状态点、标题（草稿为「Новый чат」）、相对时间，以及悬停按钮「В архив」或「Вернуть из архива」。 |
| 「Без группы」 | 存放所有未归入分组的工作区的分区。 |
| 「Архив N」 | 列表底部的行，切换到已归档会话；托盘菜单可选「Скрывать архивные」「Показывать архивные」或「Только архивные」。 |

它不注册模型工具，也不注册斜杠命令；唯一的程序接口是上面的 Host 路由。

## 安装

需要 DSH 0.2.2-rc.1 或更新版本。

**在 DSH 中。** 打开 **Plugins → Add plugin**，安装标识写 `github:maxisoft-git/dsh-workspace-groups`。插件管理器会为整个 profile 安装；新会话即可使用。

**从 checkout 安装。** 先 `git clone https://github.com/maxisoft-git/dsh-workspace-groups.git`，再用 **Plugins → Add plugin** 安装该绝对目录。

包内已附带构建好的浏览器部分（`lib/client.js`），安装不需要构建步骤。刷新页面或开始新会话即可看到分组侧边栏。

## 使用

1. 新建分组：点击侧边栏头部的文件夹按钮「Новая группа」。出现名称为「Новая группа」的内联输入框；按 Enter 或点击别处保存，Escape 取消。空名称会变成「Группа」。
2. 把工作区放入分组：打开工作区行的 `…` 菜单（「Действия」）→「Переместить в группу…」→ 选择分组或「Без группы」。目标分组会展开，移动后的工作区保持可见。
3. 点击分组行或箭头即可折叠或展开。折叠状态随分组一起保存。
4. 重命名：分组 `…` →「Переименовать」；工作区 `…` →「Переименовать」（重命名工作区本身）。
5. 删除分组：分组 `…` →「Удалить группу…」，再确认「Удалить группу」。其中的工作区转移到「Без группы」。
6. 添加工作区：加号按钮「Добавить рабочее пространство」打开内置选择器；选中的或新建的工作区会被打开。
7. 归档会话：悬停该行并点击「В архив」。恢复时用「Вернуть из архива」。若还有任务在运行，确认框会说明是哪些工作，并提供「Остановить и в архив」。头部托盘菜单决定列表显示什么；「Архив N」行切换归档视图。
8. 从列表移除工作区：工作区 `…` →「Убрать из списка…」→ 确认「Убрать из списка」。文件夹和会话历史仍留在磁盘上。

Host 以一个 JSON 文档保存分组：

```json
{
  "version": 1,
  "groups": [
    {
      "id": "group-mwkbsb83-kpjz",
      "title": "Рабочие проекты",
      "workspaceIds": ["49972bb5-6b3b-494a-a879-0b2978d560f3"],
      "collapsed": false
    }
  ]
}
```

## 配置

该 bundle 只插入一行，不读取任何配置键。

| 键 | 默认值 | 含义 | 存放位置 |
| --- | --- | --- | --- |
| `workspace-groups` 行 | 没有 `config` | 该行挂载 Host 路由与浏览器部分，没有可配置项。 | 包内的 `cordis.patch.yml` |

## 数据与网络

- **自身没有网络流量。** 插件不访问任何外部主机，没有遥测和后台请求。唯一的请求是浏览器部分从网页页面发往同一 DSH 服务器的 `/api/workspace-groups`（同源请求）。
- **路由仅限本机且同源。** 路由维护自己的信任边界：套接字对端必须是 loopback；`Host` 头必须是以 loopback 名称命名的本服务器端口；跨站请求上下文会被拒绝；写入（`PUT` 或 `POST`）要求 `Origin` 与 `Host` 完全一致。写入必须是 `application/json`；请求体上限 256 KiB，且必须在 10 秒内到达；超大请求体会断开连接；其他方法返回 `405`。
- **磁盘上保存什么。** `$DSH_HOME/workspace-groups.json`（默认 `~/.dsh/workspace-groups.json`）：上面的文档——分组 id、标题、有序的工作区 id 和折叠标志。写入先落到唯一的临时文件（模式 `0600`，独占创建）再重命名，因此中断的保存会保留原文件；浏览器会把写入排队，使同一时刻只有一个 `PUT` 在执行。
- **损坏文件会保留。** 文件无法解析时，会先复制为 `workspace-groups.json.corrupt-<timestamp>`，然后才用空列表响应读取，因此损坏的数据不会被悄悄覆盖。
- **浏览器端。** 归档视图的选择保存在该浏览器的 `localStorage` 中，键为 `dsh.workspaceGroups.archivedFilter`（`hide`、`show` 或 `only`）。客户端不保存其他内容。
- **如何关闭。** 移除该 bundle 会去掉行、路由和分组侧边栏；状态文件仍留在磁盘上，直到再次安装插件才会被读取。

## 安全

详情见 [SECURITY.md](SECURITY.md) 和 [SECURITY-AUDIT.md](SECURITY-AUDIT.md)；漏洞请通过 [GitHub Security Advisories](https://github.com/maxisoft-git/dsh-workspace-groups/security/advisories/new) 报告。

- 状态文件包含工作区 id 和标题，这些可能命名私有项目。它是 `$DSH_HOME` 下的普通文件，权限属于你的用户账号；不加密，也从不外传。
- HTTP 路由维护自己的边界——loopback 对端、`Host` 固定为 loopback 名称和本端口（DNS 重绑定页面无法满足）、无跨站请求上下文、写入时 `Origin` 同源，以及 JSON 内容类型（同时挡住跨站表单路径）。路由不携带凭据，也不设置 cookie。
- 插件不运行外部代码、不启动进程，除自身状态文件外不读取任何文件。

## 环境要求

- DSH 0.2.2-rc.1 或更新版本，以及网页界面：浏览器部分声明 `dsh.client.platform: web`，在浏览器之外不做任何事。
- Host 部分需要 `webServer` 服务；浏览器部分注入 `slots`、`workspaces`、`sessions` 和 `uiWorkspace`，缺少它们无法工作。
- 没有运行时依赖；构建浏览器部分需要 Node.js 22.19.0 或更新版本和 `esbuild` 包。

## 开发

```sh
node scripts/build.mjs          # esbuild: src/client/index.jsx → lib/client.js
node scripts/verify-bundle.mjs  # bundle 自检
```

包发布的正是构建后的文件，因此修改浏览器部分后需要重新构建。`scripts/verify-bundle.mjs` 是 bundle 自检（清单、patch、语言文件、图标、被引用的文件）。结构：`src/index.js` 是 Host 部分，`src/client/index.jsx` 是浏览器部分，`lib/client.js` 是其构建产物，`cordis.patch.yml` 是 bundle 的 patch，`locale/` 存放 `meta.title` 和 `meta.description`，`docs/` 存放更详细的设计说明。

## 许可证

MIT © 2026 maxisoft-git
