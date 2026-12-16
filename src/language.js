"use strict";

// Only interface text is localized. Paths and user-authored content are data.
const messages = {
  prev: ["Previous page", "上一页"],
  next: ["Next page", "下一页"],
  cross: ["Cross-links", "跨簇引用"],
  crossHint: ["Show cross-links in view. Zoom in to see the cards.", "显示视野内的跨簇引用，放大可查看具体卡片"],
  canvasLabel: ["Zoomable map. Pan with arrow keys, zoom with + or −, and press Home to reset. Search or use the list to find cards.", "分层图谱。方向键平移，加减键缩放，Home 返回总览。可使用搜索或列表定位卡片。"],
  enter: ["Open cluster", "进入簇"],
  details: ["Card details", "卡片详情"],
  clear: ["Clear selection", "取消选中"],
  findNext: ["Press Enter to visit each match", "按 Enter 依次定位匹配的卡片"],
  noResults: ["No matching cards", "没有找到匹配的卡片"],
  mapHelp: ["Numbers show card counts · Click a cluster or scroll to zoom · Solid lines show up links · Dashes show cross-links", "大节点数字为卡片数 · 点击簇或滚轮放大 · 细实线为 up · 虚线为跨簇引用"],
  emptyNote: ["No body text", "暂无正文"],
  noPreview: ["Preview unavailable", "预览不可用"],
  segment: ["Branch", "序列片段"],
  outsideCard: ["External card", "簇外卡片"],
  overview: ["Overview", "分层总览"],
  preview: ["Preview", "正文预览"],
  card: ["Card", "卡片"],
  weight: ["Dashed lines connect clusters. Thicker lines represent more linked card pairs.", "虚线表示跨簇正文引用，合并后线越粗表示引用卡片对越多"],
  zoomIn: ["Zoom in", "放大"],
  zoomOut: ["Zoom out", "缩小"],
  fit: ["Fit to view", "适应窗口"],
  tree: ["Card sequence from left to right", "从左向右展开的卡片序列"],
  outside: ["External", "簇外"],
  upLine: ["Up links", "实线 up"],
  crossTitle: ["Toggle links between clusters. Each pair of cards shares one dashed line.", "显示或隐藏跨簇正文链接，同一对卡片只画一条虚线"],
  titles: ["Titles", "标题"],
  ids: ["IDs", "编号"],
  dots: ["Dots", "仅节点"],
  enterTitle: ["View this card in its branch", "查看卡片及所在序列"],
  graphHelp: ["Click to see links · Double-click to open a cluster · Drag to pan · Scroll to zoom", "点击卡片查看关联 · 双击进入所在簇 · 拖动画布，滚轮缩放"],
  name: ["Slip-box Clusters", "卡片簇"],
  indexing: ["Indexing cards…", "正在建立卡片索引…"],
  notInFolder: ["This note is outside the card folder.", "这张笔记不在当前卡片目录中"],
  vault: ["Entire vault", "全库"],
  search: ["Search by ID or title", "搜索编号或标题"],
  refresh: ["Refresh", "刷新"],
  clearSearch: ["Clear search", "清除搜索"],
  atlas: ["Map", "全盒图谱"],
  clusters: ["Clusters", "笔记簇"],
  singles: ["Standalone cards", "独立卡片"],
  issues: ["Needs review", "待检查"],
  layers: ["Cluster zoom", "分层缩放"],
  byID: ["By ID", "按编号"],
  bySize: ["By size", "按卡片数"],
  noCards: ["No cards found. Check the card folder in Settings → Slip-box Clusters.", "没有找到卡片。请在设置 → Slip-box Clusters 中确认卡片目录。"],
  tryAgain: ["No matching cards. Try a shorter search.", "没有匹配的卡片，试试更短的关键词。"],
  allConnected: ["All cards belong to clusters.", "所有卡片都已连接到笔记簇。"],
  checkUp: ["Check up link", "检查 up"],
  cycleIssue: ["Cycle in cluster", "簇内有环"],
  standalone: ["Standalone", "独立"],
  noClusters: ["No clusters yet. Set the up property of one card to [[Previous card]] to start a branch.", "还没有形成笔记簇。给一张卡片的 up 属性填入 [[上一张卡片]]，就能看到第一条序列。"],
  showSingles: ["View standalone cards", "查看独立卡片"],
  cluster: ["Cluster", "簇"],
  layerHint: ["Zoom to explore", "分层查看"],
  cycle: ["Cycle detected", "存在循环"],
  roots: ["Multiple roots", "多个起点"],
  openBoard: ["Open canvas", "打开白板"],
  failed: ["Could not create the canvas. ", "无法创建白板。"],
  writeAccess: ["Check your permissions for the writing folder.", "请检查创作文件夹的写入权限。"],
  compose: ["Compose", "创作"],
  options: ["Canvas options", "创作选项"],
  only: ["Use this cluster only", "仅用本簇卡片创作"],
  include: ["Include linked cards from outside", "创作并带入簇外卡片"],
  backAll: ["All cards", "全部卡片"],
  back: ["Back to previous cluster", "返回上一个簇"],
  graph: ["Graph", "图谱"],
  list: ["List", "列表"],
  externalLinks: ["External links", "簇外连接"],
  outsideHelp: ["Show or hide outgoing links and backlinks to other clusters", "显示或隐藏簇外的正文引用和反向引用"],
  prevLinks: ["Previous external links", "上一页簇外连接"],
  nextLinks: ["Next external links", "下一页簇外连接"],
  bigHelp: ["Purple dashes show external links in view · See card details for the full list", "紫色虚线为可见卡片的簇外引用 · 完整引用见卡片详情"],
  byNumber: ["ID sequence", "按编号"],
  byUp: ["Up links", "按 up"],
  treeHelp: ["The longest path runs straight · Solid lines show up links · Follow purple dashes to external cards", "最长序列水平展开 · 实线为 up · 紫色虚线为簇外引用 · 点击簇外卡片跳转"],
  singleHelp: ["This card has no up links to other cards.", "这张卡片尚未通过 up 连接其他卡片"],
  plainHelp: ["The longest path runs straight · Dark lines lead back to the root · Drag to pan · Scroll to zoom", "最长序列水平展开 · 深色线追溯至起点 · 拖动画布，滚轮缩放"],
  openNote: ["Open note", "打开笔记"],
  openError: ["Could not open this note. Refresh the map and try again.", "无法打开该笔记，请刷新卡片簇。"],
  broken: ["Unresolved up link (missing, outside the folder or self-referencing)", "up 未连接（缺失、范围外或自指）"],
  across: ["External", "跨簇"],
  parent: ["Parent cards · up", "上一张 · up"],
  children: ["Child cards", "后续卡片"],
  outgoing: ["Outgoing links", "正文引用"],
  incoming: ["Backlinks", "被这些卡片引用"],
  folder: ["Card folder", "卡片目录"],
  folderDesc: ["Path from the vault root, including subfolders. Enter / to use the entire vault.", "相对于库根目录的路径，含子目录。输入 / 表示全库。"],
  apply: ["Apply", "应用"],
  missingFolder: ["Folder not found. Check the path.", "目录不存在，请确认路径。"],
  savedFolder: ["Card folder updated.", "已更新卡片目录"],
  openClusters: ["Browse card clusters", "打开卡片簇"],
  openMap: ["Open card map", "打开全盒图谱"],
  locate: ["Find current note in its cluster", "在簇中定位当前卡片"],
  writing: ["Writing", "创作"],
  missingNote: ["A card has moved or been deleted. Refresh the map and try again.", "卡片已移动或删除，请刷新卡片簇后重试"],
  blocked: ["A file named Writing already exists at the vault root. Choose another name for that file.", "库根目录已有名为「创作」的文件，无法创建同名文件夹"],
  clickZoom: ["Click to zoom", "点击放大"],
};

function localize(locale) {
  const zh = /^zh(?:[-_]|$)/i.test(locale);
  const ui = Object.fromEntries(Object.entries(messages).map(([key,pair])=>[key,pair[zh?1:0]]));
  const count=(n,noun)=>n+" "+noun+(n===1?"":"s");
  ui.cards=n=>zh?n+" 张卡片":count(n,"card");
  ui.shortCards=n=>zh?n+" 张":ui.cards(n);
  ui.branches=n=>zh?n+" 个分叉点":count(n,"branch point");
  ui.matches=n=>zh?"匹配 "+n+" 张":n===1?"1 match":n+" matches";
  ui.found=n=>zh?"找到 "+ui.cards(n):ui.matches(n);
  ui.summary=(c,s)=>zh?c+" 个簇 · "+s+" 张独立卡片":count(c,"cluster")+" · "+count(s,"standalone card");
  ui.mapCount=n=>zh?"全盒图谱，共 "+ui.cards(n):"Card map, "+ui.cards(n);
  ui.boardSaved=path=>zh?"白板已保存到 "+path+"，请检查是否启用了核心插件「白板」。":
    "Canvas saved to "+path+". Check that the Canvas core plugin is enabled.";
  ui.largeBoard=(path,n)=>zh?"已保存 "+path+"（"+ui.cards(n)+"）。打开大型白板可能会卡顿。 ":
    "Saved "+path+" ("+ui.cards(n)+"). Opening a large canvas may be slow. ";
  ui.composeHint=(n,folder)=>zh?"用本簇 "+ui.cards(n)+"新建白板，保存在「"+folder+"」文件夹":
    "Create a canvas with "+ui.cards(n)+" in the "+folder+" folder";
  ui.numberHelp=(mixed,external)=>[
    zh?"实线按编号排列，追加一层编号形成分支":"Solid lines follow ID order. Each new suffix starts a branch.",
    mixed && (zh?"灰色点线为 up":"Gray dots show up links"),
    external && (zh?"紫色虚线为簇外引用":"Purple dashes show external links")
  ].filter(Boolean).join(" · ");
  ui.otherFolder=zh?"Writing":"创作";
  return ui;
}

module.exports={localize};
