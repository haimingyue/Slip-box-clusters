# Slip-box Clusters · 1.9.1

| Field | Value |
| --- | --- |
| Plugin ID | `slipbox-clusters` |
| Author | 逃离平庸 |
| License | MIT |
| Payment | Free |
| Suggested icon | `git-fork` |
| Minimum Obsidian version | 1.6.0 |

## English

### Short description

Explore note clusters built from the up property, follow links between clusters, and turn a cluster into a canvas for writing.

### Full description

Start with two notes. Put a link to the first in the second note’s `up` property. Open **Browse card clusters** to see the sequence. As you add notes, zoom out to see the whole collection or select a branch to read its cards in order.

Choose ID sequence to read same-level IDs from left to right, or Up links to trace parent relationships. Purple dashes show references and backlinks across clusters. Search by title or ID, preview a note, or follow a link into another branch.

When you are ready to write, choose **Compose**. A new canvas opens with the branch laid out for you. You can bring in related cards, move them around and draft alongside them. Moving cards leaves the original sequence intact. Editing a file card edits the original note.

Works offline without an account. Uses the `Slip-box` folder by default. Choose another folder in settings. The interface follows the Obsidian language and supports English and Simplified Chinese.

## 中文

### 简介

把通过 up 属性连接的笔记画成卡片簇，沿虚线查看跨簇引用，一键把整条思路线索放到白板上写作。

### 详细介绍

在第二张卡片的 `up` 属性里链接第一张卡片，打开「卡片簇」，就能看到一条序列。卡片逐渐积累后，缩小图谱可以看全盒，放大一个簇就能顺着分支读到每张卡片。

选择「按编号」可从左到右阅读同级卡片，切换到「按 up」可追溯上下游。紫色虚线标出簇外引用和反向引用。输入标题或编号即可定位卡片、阅读节选，或跳到相关分支。

准备写作时，点「创作」就能把整个簇铺到新白板上。你也可以带入直接相关的簇外卡片，自由重排并添加草稿。移动卡片会保留原有序列，直接编辑文件卡片则会修改原笔记。

插件免费、离线运行，无需账户。默认读取 `Slip-box` 文件夹，可在设置中更改。界面跟随 Obsidian 的语言设置，支持简体中文与英文。

## Screenshot order / 截图顺序

Choose one set from [English](../screenshots/en/) or [简体中文](../screenshots/zh/). The screenshots use fictional notes and a simulated host. Mobile images show a narrow viewport.

| Image | English caption | 中文图注 |
| --- | --- | --- |
| `02-branch.png` | Read a branch and follow its external links. | 阅读分支，沿虚线查看簇外连接。 |
| `05-sequence.png` | Read a sequence by ID and follow its branches. | 按编号浏览主线和分支。 |
| `01-overview.png` | Zoom from the whole collection into a cluster. | 从全盒总览放大进入卡片簇。 |
| `03-clusters.png` | Compare the size and shape of branches. | 对比各簇的大小和分支结构。 |
| `04-map.png` | See individual cards and cross-links in dark mode. | 在深色图谱中查看卡片与跨簇引用。 |
| `mobile-02-branch.png` | Read a note alongside its branch outline. | 在分支列表下阅读卡片节选。 |
| `mobile-03-clusters.png` | Browse clusters in a narrow window. | 在窄屏中浏览笔记簇。 |

## Release notes / 版本说明

**1.9.1** checks the Obsidian API version before using newer language, settings and tab APIs. Older releases retain the fallback behavior. The map now uses a scoped padding rule.

ID sequence diagrams are available in both title and ID views. Follow peers horizontally, branch at a new suffix, or switch to the original up links. Note properties and existing canvases stay unchanged.

**1.9.1** 在读取界面语言、显示设置和打开标签页前检查 Obsidian API 版本，保留旧版兼容逻辑，并调整图谱容器样式。同级编号横向排列，追加编号形成分支。随时可以切回「按 up」查看原有关系。保留原笔记属性和已有白板。
