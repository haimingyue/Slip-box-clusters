"use strict";
const {Plugin, ItemView, Menu, Notice, PluginSettingTab, Setting, setIcon, parseLinktext, normalizePath, getLanguage, moment} = require("obsidian");
const {localize} = require("./language");
// getLanguage was introduced in Obsidian 1.8.7. Use the host locale on older versions.
const ui = localize(typeof getLanguage==="function" ? getLanguage() : moment?.locale?.() || "en");
const {makeBoard,saveBoard,writingFolder} = require("./creation");
const {numberSequence, branchRows, graphSteps, updateLinks, inScope, byName, atlasLayout, outsideLinks} = require("./graph");
const SVG_LIMIT = 160;
const VIEW = "slipbox-clusters-view";
const DEFAULT = "Slip-box";
const cleanFolder = value => normalizePath(value.trim().replace(/\\/g, "/")).replace(/^\/+|\/+$/g, "");
const svgNS = "http://www.w3.org/2000/svg";

function el(parent, tag, cls, text) {
  const child = parent.ownerDocument.createElement(tag);
  if (cls) child.className = "sc-" + cls;
  if (text != null) child.textContent = text;
  parent.append(child);
  return child;
}
function svg(parent, tag, attrs = {}) {
  const child = parent.ownerDocument.createElementNS(svgNS, tag);
  for (const key in attrs) child.setAttribute(key, attrs[key]);
  parent.append(child);
  return child;
}
function btn(parent, cls, label, click, icon, iconOnly = false) {
  const b = el(parent, "button", cls);
  b.type = "button";
  b.setAttribute("aria-label", label);
  if (icon) setIcon(el(b, "span", "icon"), icon);
  if (!iconOnly) el(b, "span", "", label);
  else b.title = label;
  b.onclick = click;
  return b;
}
function pressed(b, active) {
  b.setAttribute("aria-pressed", String(active));
  return b;
}
function shade(parent, group) { parent.dataset.shade = group.color; }
function resolver(cache) {
  return (link, source) => {
    const path = parseLinktext(link).path;
    return path ? cache.getFirstLinkpathDest(path,source)?.path : null;
  };
}
function excerpt(text) {
  return text.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "")
    .slice(0, 6000).split(/\n(?:%%|## Drawing|# Excalidraw Data)/)[0]
    .replace(/!\[\[.*?\]\]|!\[.*?\]\(.*?\)/g, "")
    .replace(/\[\[([^\]]+)\]\]/g, (_, s) => s.split("|").pop())
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^[#>\s-]+/gm, "").replace(/[*_~\x60]/g, "").trim().slice(0, 360);
}

// Cards sharing a straight run have a common center, even for wrapped titles.
function titleLayout(group, tracks, heights, cardWidth, pitch) {
  const sizes=Array(tracks.count).fill(0);
  for(const n of group.walk) {
    const i=tracks.rows.get(n);
    sizes[i]=Math.max(sizes[i],heights.get(n));
  }
  let total=0;
  const centers=sizes.map(size=>{
    const y=total+size/2;
    total+=size+16;
    return y;
  });
  const width=Math.max(680,group.depth*pitch+cardWidth+40);
  const height=Math.max(350,total+32);
  return {width,height,
    x:n=>width/2+(n.depth-group.depth/2)*pitch,
    y:n=>centers[tracks.rows.get(n)]+(height-total+16)/2};
}

// Place each external card in a free slot next to the branch that cites it.
// Repeated references in the same column share a target. Keeping the tree
// coordinates fixed prevents external references from changing its order.
function attachOutside(group, links, layout, heights, titles) {
  const half=n=>titles?heights.get(n)/2:25;
  const pitch=layout.pitch, gap=titles?14:8;
  const columns=new Map(),positions=new Map();
  const slots=i=>{
    if(!columns.has(i)) columns.set(i,[]);
    return columns.get(i);
  };
  for(const n of group.walk) {
    const y=layout.y(n);
    slots(n.depth).push([y-half(n),y+half(n)]);
  }
  for(const target of links) {
    const preferred=target.sources.reduce((sum,a)=>sum+layout.y(a),0)/target.sources.length;
    const h=half(target), other=2*target.sources[0].depth-target.depth;
    const candidates=[target.depth];
    // A crowded column can send a dashed link to the far end of the graph.
    // Also try the opposite side, remaining one column from every source.
    if(other>=0 && other<=group.depth) candidates.push(other);
    let best;
    for(const col of candidates) {
      const list=slots(col);
      let start=-Infinity;
      list.sort((a,b)=>a[0]-b[0]);
      for(const [lo,hi] of [...list,[Infinity,Infinity]]) {
        if(lo-start>=2*(h+gap)) {
          const y=Math.max(start+h+gap,Math.min(preferred,lo-h-gap));
          const score=Math.abs(y-preferred)+(col===target.depth?0:h);
          if(!best || score<best.score) best={col,y,score};
        }
        start=hi;
      }
    }
    slots(best.col).push([best.y-h,best.y+h]);
    positions.set(target,{x:layout.x(group.root)+best.col*pitch,y:best.y});
  }
  const X=n=>positions.get(n)?.x ?? layout.x(n);
  const Y=n=>positions.get(n)?.y ?? layout.y(n);
  const all=group.walk.concat(links);
  const pad=titles?116:66;
  const left=Math.min(...all.map(X))-pad,right=Math.max(...all.map(X))+pad;
  const top=Math.min(...all.map(n=>Y(n)-half(n)))-24;
  const bottom=Math.max(...all.map(n=>Y(n)+half(n)))+24;
  return {width:right-left,height:bottom-top,x:n=>X(n)-left,y:n=>Y(n)-top};
}

function diagram(parent, group, onPick, titles = false, external = []) {
  const mini = !onPick;
  const tracks=branchRows(group);
  const cardWidth = 184;
  const pitch=titles ? cardWidth+52 : group.copies?96:112;
  let width = mini ? 260 : Math.max(510, group.depth * pitch + 136);
  let height = mini ? 116 : Math.max(320, (tracks.count - 1) * 56 + 94);
  const dx = mini ? Math.min(72, 216 / Math.max(1, group.depth)) : pitch;
  const dy = mini ? Math.min(34, 94 / Math.max(1, tracks.count - 1)) : 56;
  // Outside links can resize the viewBox after the tree's slots are reserved.
  // Anchor the tree to its original center so those slots stay valid.
  const originX = width / 2, originY = height / 2;
  let x = n => originX + (n.depth - group.depth / 2) * dx;
  let y = n => originY + (tracks.rows.get(n) - (tracks.count - 1) / 2) * dy - (mini ? 0 : 8);
  const canvas = svg(parent, "svg", {viewBox: [0, 0, width, height].join(" "), class: "sc-map"});
  if (mini) canvas.setAttribute("aria-hidden", "true");
  else canvas.setAttribute("aria-label", ui.tree);
  const layer = svg(canvas, "g");
  const lines = svg(layer, "g");
  const edges = [];
  function edge(a, b, extra, outside=false) {
    const offset = titles ? cardWidth / 2 : 0;
    const start = x(a) + (x(a) > x(b) ? -offset : offset);
    const end = x(b) + (x(a) >= x(b) ? offset : -offset);
    const mid = (start + end) / 2;
    const bend = outside || x(b) > x(a) ? 0 : (mini ? 13 : 38);
    let d = "M" + start + " " + y(a) + " C" + (mid + bend) + " " + (y(a) - bend) +
      " " + (mid + bend) + " " + (y(b) - bend) + " " + end + " " + y(b);
    if(!extra && !outside) {
      const from=y(a),to=y(b),dir=Math.sign(to-from);
      const r=Math.min(mini?7:16,(end-start)/3,Math.abs(to-from)/2);
      d=from===to ? `M${start} ${from} H${end}` :
        `M${start} ${from} H${mid-r} Q${mid} ${from} ${mid} ${from+dir*r}`+
        ` V${to-dir*r} Q${mid} ${to} ${mid+r} ${to} H${end}`;
    }
    const path = svg(lines, "path", {d, class: "sc-edge" + (outside ? " sc-outlink" : extra ? " sc-extra" : b.upOnly ? " sc-up-only" : "")});
    if (!mini) edges.push({a, b, path, outside});
  }
  const marks = new Map();
  const cards = new Map();
  const tooltip = !mini && el(parent, "div", "tooltip");
  const radius = mini ? Math.max(1.3, Math.min(4.3, dy * 0.34, dx * 0.35)) : 7;
  const neighbors=new Map();
  for(const {a:source,b} of external) {
    const a=group.copies?.get(source) ?? source;
    const depth=a.depth===0 && group.depth>0 ? -1 : a.depth+1;
    const key=depth+"/"+b.path;
    if(!neighbors.has(key)) neighbors.set(key,{target:b,depth,sources:[]});
    neighbors.get(key).sources.push(a);
  }
  const outside=[...neighbors.values()];
  group.walk.concat(outside).forEach(n => {
    const cardNode=n.target||n.source||n;
    const root = !n.target && (!n.parents.size || n === group.root);
    const dot = svg(layer, "g", {transform: n.target ? "translate(0,0)" : "translate(" + x(n) + "," + y(n) + ")",
      class: "sc-point" + (root ? " sc-root" : n.target ? " sc-outside" : "")});
    if (titles) {
      const box = svg(dot, "foreignObject", {x:-cardWidth/2, width:cardWidth, height:120});
      const card = el(box, "div", "nodecard");
      if(n.target) el(card,"span","nodecode",(cardNode.code||ui.outsideCard)+"  ↗");
      else if (n.code && n.title !== n.code) el(card, "span", "nodecode", n.code);
      el(card, "span", "nodetitle", cardNode.title);
      cards.set(n, card);
    } else {
      if (root || !mini) svg(dot, "circle", {r: radius * 2.35, class: "sc-halo"});
      svg(dot, "circle", {r: root ? radius * 1.35 : radius, class: "sc-bead"});
      if (mini) return;
      svg(dot, "rect", {x:-46, y:-18, width:92, height:50, fill:"transparent"});
      svg(dot, "text", {y:27, "text-anchor":"middle"}).textContent = cardNode.code || cardNode.title.slice(0, 6);
    }
    marks.set(n, dot);
    const label=n.target ? ui.outside+" · "+cardNode.name : n.name;
    dot.onpointerenter = dot.onfocus = () => { tooltip.textContent = label; };
    dot.onpointerleave = dot.onblur = () => { tooltip.textContent = ""; };
    dot.setAttribute("role", "button");
    dot.setAttribute("tabindex", "0");
    dot.setAttribute("aria-label", label);
    dot.onclick = () => onPick(cardNode);
    dot.onkeydown = e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(cardNode); }
    };
  });
  const heights = new Map();
  if (titles) {
    for (const [n, card] of cards) heights.set(n, card.offsetHeight || 102);
    ({width, height, x, y} = titleLayout(group, tracks, heights, cardWidth, pitch));
  }
  if(outside.length) {
    ({width,height,x,y}=attachOutside(group,outside,{x,y,pitch},heights,titles));
    for(const n of outside) for(const a of n.sources) edge(a,n,false,true);
  }
  if (titles || outside.length) {
    for (const [n, card] of cards) {
      const h = heights.get(n);
      card.parentElement.setAttribute("height", h);
      card.parentElement.setAttribute("y", -h/2);
    }
    for(const [n,mark] of marks) mark.setAttribute("transform", "translate(" + x(n) + "," + y(n) + ")");
    canvas.setAttribute("viewBox", [0, 0, width, height].join(" "));
  }
  for (const n of group.nodes) for (const child of n.tree) edge(n, child, false);
  for (const [a, b] of group.extra) edge(a, b, true);
  if (mini) return;
  const viewport = panZoom(parent, canvas, width, height, titles);
  const highlight = current => {
    const selected=group.copies?.get(current) ?? current;
    const lineage = new Set([selected]);
    for (const n of lineage) for (const parent of n.parents) lineage.add(parent);
    for (const [n, mark] of marks) {
      mark.setAttribute("aria-pressed", String(n === selected));
      mark.classList.toggle("sc-ancestor", lineage.has(n) && n !== selected);
    }
    for (const {a,b,path,outside} of edges) {
      if(outside) {
        path.classList.toggle("sc-active-link",a===selected);
        continue;
      }
      path.classList.toggle("sc-hot", lineage.has(b));
      path.classList.toggle("sc-next", a === selected);
      if(lineage.has(b)) lines.append(path);
    }
    viewport.reveal(marks.get(selected), x(selected), y(selected));
  };
  highlight.destroy=viewport.destroy;
  return highlight;
}

function panZoom(parent, canvas, width, height, titles = false, camera = null) {
  const detail=!camera;
  camera=camera||{};
  let zoom = 1, cx = width / 2, cy = height / 2, drag;
  let fit=0,observer;
  function paint() {
    const w = width / zoom, h = height / zoom;
    canvas.setAttribute("viewBox", [cx - w / 2, cy - h / 2, w, h].join(" "));
    Object.assign(camera,{zoom,cx,cy,width,height});
  }
  function scale(factor, px = cx, py = cy) {
    const before = zoom;
    zoom = Math.max(detail?Math.min(.5,.5/fit):.5, Math.min(Math.max(5, width / 200, height / 160), zoom * factor));
    cx = px + (cx - px) * before / zoom;
    cy = py + (cy - py) * before / zoom;
    paint();
  }
  canvas.onwheel = e => {
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const p = canvas.createSVGPoint();
    p.x = e.clientX; p.y = e.clientY;
    const at = p.matrixTransform(canvas.getScreenCTM().inverse());
    scale(e.deltaY < 0 ? 1.15 : 1 / 1.15, at.x, at.y);
  };
  canvas.onpointerdown = e => {
    if (e.button || e.target.closest(".sc-point")) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {x:e.clientX, y:e.clientY, cx, cy, unit:canvas.getScreenCTM().a};
    canvas.classList.add("sc-drag");
  };
  canvas.onpointermove = e => {
    if (!drag) return;
    cx = drag.cx - (e.clientX - drag.x) / drag.unit;
    cy = drag.cy - (e.clientY - drag.y) / drag.unit;
    paint();
  };
  canvas.onlostpointercapture = canvas.onpointerup = canvas.onpointercancel = () => {
    drag = null; canvas.classList.remove("sc-drag");
  };
  const controls = el(parent, "div", "zoom");
  btn(controls, "tool", ui.zoomOut, () => scale(1/1.3), "minus", true);
  function fitAll() { zoom = detail?Math.min(1,(titles?1:1.15)/fit):1; cx = width/2; cy = height/2; paint(); }
  btn(controls, "tool", ui.fit, fitAll, "maximize", true);
  btn(controls, "tool", ui.zoomIn, () => scale(1.3), "plus", true);
  if(detail) {
    // SVG scales small trees to fill the pane. Limit the initial on-screen
    // scale and keep manual zoom stable across pane resizes.
    function resize() {
      const next=Math.min(canvas.clientWidth/width,canvas.clientHeight/height);
      if(!next || next===fit) return;
      const minimum=canvas.clientWidth>=900 ? (titles ? .64 : .75) : (titles ? .81 : .85);
      const unit=fit ? fit*zoom : Math.max(minimum,Math.min(titles?1:1.15,next));
      fit=next;zoom=unit/fit;
      paint();
    }
    resize();
    observer=new canvas.ownerDocument.defaultView.ResizeObserver(resize);
    observer.observe(canvas);
  } else if (camera.width === width && camera.height === height) {
    ({cx,cy,zoom} = camera);
    paint();
  }
  function reveal(mark, x, y) {
    const r = mark.getBoundingClientRect(), bounds = canvas.getBoundingClientRect();
    if (r.left < bounds.left || r.right > bounds.right || r.top < bounds.top || r.bottom > bounds.bottom) {
      const unit = canvas.getScreenCTM().a;
      const clamp = (v, span, extent) => Math.max(Math.min(span/2, extent/2), Math.min(v, extent - span/2));
      cx = clamp(x, bounds.width / unit, width);
      cy = clamp(y, bounds.height / unit, height);
      paint();
    }
  }
  return {fitAll,reveal,controls,destroy:()=>observer?.disconnect()};
}

function compactTitle(title) {
  // Keep both ends of long titles so repeated prefixes don't hide the topic.
  const letters = Array.from(title);
  const units = ch => ch.charCodeAt(0)<128 ? .6 : 1;
  if (letters.reduce((sum,ch)=>sum+units(ch),0)<=16) return title;
  let left="", right="", start=0, end=0;
  for (const ch of letters) {
    if ((start+=units(ch))>7) break;
    left+=ch;
  }
  for (const ch of letters.reverse()) {
    if ((end+=units(ch))>7) break;
    right=ch+right;
  }
  // If the cut falls inside parentheses, avoid orphaned brackets.
  left=left.replace(/[（(][^）)]*$/,"") || left;
  right=right.replace(/^[^（(]*[）)]/,"") || right;
  return left.trimEnd()+"…"+right.trimStart();
}

// The atlas has one SVG, one camera and one point per file, including singles.
function drawAtlas(view, body) {
  const graph = view.graph;
  const toolbar = el(body,"div","atlasbar");
  const stage = el(body,"div","stage");
  const footer = el(body,"div","atlasfoot");
  const aspect = stage.clientWidth / Math.max(1,stage.clientHeight-34) || 1.9;
  if (graph.layout?.aspect!==aspect) graph.layout={aspect,...atlasLayout(graph,aspect)};
  const {width,height,points,links,refs} = graph.layout;
  const canvas = svg(stage,"svg",{class:"sc-map sc-atlasmap",viewBox:[0,0,width,height].join(" "),
    "aria-label":ui.mapCount(points.size)});
  const viewport = panZoom(stage,canvas,width,height,false,view.camera);
  const tooltip = el(stage,"div","tooltip");
  const cross = svg(canvas,"g",{class:"sc-crosslinks"});
  const trees = svg(canvas,"g");
  const paths = [];
  function connect(a,b,reference) {
    let path;
    if (reference) {
      const mx=(a.x+b.x)/2, my=(a.y+b.y)/2;
      const bend=Math.min(.14,60/Math.hypot(a.x-b.x,a.y-b.y));
      const d="M"+a.x+" "+a.y+" Q"+(mx+(a.y-b.y)*bend)+" "+(my+(b.x-a.x)*bend)+" "+b.x+" "+b.y;
      path=svg(cross,"path",{d,class:"sc-ref"});
    } else {
      path=svg(trees,"line",{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:"sc-branch"});
      shade(path,a.n.group);
    }
    paths.push({a:a.n,b:b.n,path,reference});
  }
  for (const [a,b] of refs) connect(a,b,true);
  for (const [a,b] of links) connect(a,b,false);
  const marks = new Map();
  const status = el(toolbar,"span","summary");
  el(toolbar,"span","key",ui.upLine);
  const toggle = btn(toolbar,"cross",ui.cross+" "+refs.length,()=>{
    view.showRefs=!view.showRefs;
    drawState();
  });
  toggle.title = ui.crossTitle;
  const labels = el(toolbar,"div","modes");
  const labelButtons = [];
  for (const [id,name] of [["title",ui.titles],["code",ui.ids],["none",ui.dots]]) {
    const b = btn(labels,"mode",name,()=>{view.atlasLabels=id; drawState();});
    labelButtons.push([id,b]);
  }
  toolbar.append(viewport.controls);
  let current = graph.nodes.get(view.atlasPath);
  let matches = null;
  function select(n) {
    current = n;
    view.atlasPath = n?.path;
    if (n) {
      const p=points.get(n);
      viewport.reveal(marks.get(n),p.x,p.y);
    }
    drawState();
  }
  function drawState() {
    pressed(toggle,view.showRefs);
    cross.classList.toggle("sc-hidden",!view.showRefs);
    canvas.dataset.labels = view.atlasLabels;
    for (const [id,b] of labelButtons) pressed(b,id===view.atlasLabels);
    const neighbors = new Set();
    for (const {a,b,path,reference} of paths) {
      const direct = current && (a===current || b===current);
      const active = current ? direct || (!reference && a.group===current.group) :
        !matches || matches.has(a) || matches.has(b);
      if (direct && (!reference || view.showRefs)) neighbors.add(a===current ? b : a);
      path.classList.toggle("sc-faint",!active);
      path.classList.toggle("sc-direct",!!direct);
    }
    for (const [n,mark] of marks) {
      const selected = n===current;
      const visible = current ? n.group===current.group || neighbors.has(n) : !matches || matches.has(n);
      mark.setAttribute("aria-pressed",String(selected));
      mark.classList.toggle("sc-faint",!visible);
      mark.classList.toggle("sc-found",!!(matches?.has(n) || neighbors.has(n)));
    }
    status.textContent = matches ? ui.matches(matches.size) :
      ui.summary(graph.clusters.length,graph.singles.length);
    footer.replaceChildren();
    if (current) {
      const n=current;
      shade(footer,n.group);
      if (n.code) el(footer,"span","code",n.code);
      el(footer,"span","chosen",n.title).title=n.name;
      const enter = btn(footer,"action",n.group.nodes.length>1 ? ui.enter : ui.details,()=>view.focusCard(n),"arrow-up-right");
      enter.title=ui.enterTitle;
      btn(footer,"tool",ui.clear,()=>select(null),"x",true);
    } else {
      delete footer.dataset.shade;
      el(footer,"span","caption",matches ? (matches.size ? ui.findNext : ui.noResults) :
        ui.graphHelp);
    }
  }
  function search(query, keep = false) {
    matches=query ? new Set(graph.ordered.filter(n=>n.name.toLocaleLowerCase().includes(query))) : null;
    if (!keep) {
      viewport.fitAll();
      select(null);
    } else drawState();
  }
  function next() {
    if (!matches?.size) return;
    const found=[...matches];
    select(found[(found.indexOf(current)+1)%found.length]);
  }
  for (const [n,p] of points) {
    const single=n.group.nodes.length===1;
    const root=!single && n===n.group.root;
    const mark=svg(canvas,"g",{class:"sc-point"+(root?" sc-root":"")+(single?" sc-single":""),
      transform:"translate("+p.x+","+p.y+")",role:"button",tabindex:0,"aria-label":n.name});
    marks.set(n,mark);
    shade(mark,n.group);
    svg(mark,"circle",{r:root?18:14,class:"sc-halo"});
    svg(mark,"circle",{r:root?10:single?6:Math.min(8,5+n.children.size),class:"sc-bead"});
    svg(mark,"circle",{r:14,fill:"transparent"});
    const box=svg(mark,"foreignObject",{x:-54,y:12,width:108,height:35,class:"sc-atlaslabel"});
    el(box,"div","shorttitle",compactTitle(n.title));
    el(box,"div","shortcode",n.code || n.title);
    mark.onpointerenter=mark.onfocus=()=>{tooltip.textContent=n.name;};
    mark.onpointerleave=mark.onblur=()=>{tooltip.textContent="";};
    mark.onclick=()=>select(n===current ? null : n);
    mark.ondblclick=()=>{view.atlasPath=n.path;view.focusCard(n);};
    mark.onkeydown=e=>{
      if (e.key==="Enter" || e.key===" ") {
        e.preventDefault();
        if (e.key==="Enter" && n===current) view.focusCard(n);
        else select(n);
      }
    };
  }
  let down;
  canvas.addEventListener("pointerdown",e=>{down=[e.clientX,e.clientY];});
  canvas.onclick=e=>{
    if (down && !e.target.closest(".sc-point") && Math.hypot(e.clientX-down[0],e.clientY-down[1])<4) select(null);
  };
  canvas.onkeydown=e=>{if(e.key==="Escape") select(null);};
  search(view.query.trim().toLocaleLowerCase(),true);
  return {search,next};
}

const {paginate,layerMap}=require("./layers")({el,btn,pressed,shade,excerpt,atlasLayout,outsideLinks,ui});

class ClusterView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.tab = "atlas";
    this.atlasLabels = "title";
    this.showRefs = true;
    this.camera = {};
    this.query = "";
    this.mode = "map";
    this.showTitles = true;
    this.byNumber = true;
    this.showOutside = true;
    this.outsidePage = 0;
    this.trail = [];
    this.offset = 0;
  }
  getViewType() { return VIEW; }
  getDisplayText() { return ui.name; }
  getIcon() { return "git-fork"; }
  async onOpen() {
    this.host = el(this.contentEl, "div", "app");
    this.contentEl.classList.add("sc-container");
    await this.refresh(false);
  }
  async onClose() {
    this.disposeMap();
    this.contentEl.replaceChildren();
    this.contentEl.classList.remove("sc-container");
    this.host = null;
    this.graph = this.scroll = this.highlight = this.panel = null;
  }
  disposeMap() {
    this.highlight?.destroy?.();
    this.canvasMap?.destroy();
    this.canvasMap=null;
  }
  async refresh(force=true) {
    if (!this.host) return;
    if (this.scroll) this.offset = this.scroll.scrollTop;
    if (!this.graph) el(this.host,"p","empty",ui.indexing);
    const next=await this.plugin.index(force);
    if (!this.host || !next || next!==this.plugin.cache) return;
    this.graph = next;
    this.selected = this.graph.nodes.get(this.selected?.file.path);
    if (this.selected) this.detail();
    else this.home();
  }
  openPath(path) {
    const n = this.graph.nodes.get(path);
    if (!n) return new Notice(ui.notInFolder);
    this.trail = [];
    this.focusCard(n);
  }
  home() {
    this.disposeMap();
    this.highlight=this.panel=null;
    this.trail = [];
    this.selected = null;
    this.host.replaceChildren();
    const wrap = el(this.host, "div", "home");
    const bar = el(wrap, "div", "bar");
    const headings = el(bar, "div", "headings");
    el(headings, "h2", "heading", ui.name);
    const g = this.graph;
    el(headings, "div", "caption", (this.plugin.folder || ui.vault) + "  /  " + ui.cards(g.nodes.size));
    const search = el(bar, "div", "search");
    setIcon(el(search, "span", "icon"), "search");
    const input = el(search, "input");
    input.type = "search";
    input.placeholder = ui.search;
    input.setAttribute("aria-label", input.placeholder);
    input.value = this.query;
    let atlas;
    input.oninput = () => {
      this.query = input.value;
      this.offset = 0;
      if (atlas) atlas.search(this.query.trim().toLocaleLowerCase());
      else update();
    };
    input.onkeydown = e => { if (e.key === "Enter") atlas?.next(); };
    btn(bar, "tool", ui.refresh, () => this.refresh(), "refresh-cw", true);
    const tabs = el(wrap, "div", "tabs");
    this.scroll = el(wrap, "div", "scroll");
    const update = () => {
      this.disposeMap();
      tabs.replaceChildren();
      const q = this.query.toLocaleLowerCase().trim();
      const rows = q && this.tab!=="atlas" ? g.ordered.filter(n => n.lower.includes(q)) : [];
      const issues = g.issues || (g.issues=g.ordered.filter(n => n.missing.length || n.group.cycle));
      if (q && this.tab !== "atlas") {
        el(tabs, "span", "caption", ui.found(rows.length));
        btn(tabs, "textbtn", ui.clearSearch, () => { input.value = this.query = ""; update(); });
      } else {
        if (!issues.length && this.tab === "issues") this.tab = "clusters";
        const tab = (id, name, count) => {
          const b = btn(tabs, "tab", name, () => {
            this.tab = id; this.offset = 0;
            input.value = this.query = "";
            this.atlasPath = null;
            this.camera = {};
            this.layerCamera = {};
            update();
          });
          el(b, "small", "", count);
          pressed(b, this.tab === id);
        };
        tab("atlas", ui.atlas, g.nodes.size);
        tab("clusters", ui.clusters, g.clusters.length);
        tab("singles", ui.singles, g.singles.length);
        if (issues.length) tab("issues", ui.issues, issues.length);
        if(this.tab==="atlas" && g.nodes.size && g.nodes.size<=SVG_LIMIT) {
          pressed(btn(tabs,"textbtn",ui.layers,()=>{
            this.layers=!this.layers;
            this.layerCamera={};
            update();
          }),!!this.layers);
        }
        if (this.tab === "clusters" && g.clusters.length > 1) {
          btn(tabs, "textbtn", this.byCode ? ui.byID : ui.bySize, () => {
            this.byCode = !this.byCode; this.offset = 0; update();
          }, "arrow-down-up");
        }
      }
      const body = this.scroll;
      body.replaceChildren();
      atlas = null;
      body.classList.toggle("sc-atlas",this.tab === "atlas" && !!g.nodes.size);
      wrap.classList.toggle("sc-wide",this.tab === "atlas");
      const empty = msg => el(body, "p", "empty", msg);
      if (!g.nodes.size) {
        empty(ui.noCards);
      } else if (this.tab === "atlas") {
        if (this.layers || g.nodes.size>SVG_LIMIT) {
          atlas=this.canvasMap=layerMap(this,body);
        } else atlas = drawAtlas(this,body);
      } else if (q || this.tab !== "clusters") {
        const list = q ? rows : this.tab === "issues" ? issues : g.singles;
        if (!list.length) empty(q ? ui.tryAgain : ui.allConnected);
        paginate(body,list,60,n=>{
          const row = this.row(body, n);
          const info = this.tab === "issues" && !q ? (n.missing.length ? ui.checkUp : ui.cycleIssue) :
            n.group.nodes.length > 1 ? (n.group.root.code || ui.clusters) + " · " + ui.shortCards(n.group.nodes.length) : ui.standalone;
          el(row, "small", "meta", info);
        });
      } else if (!g.clusters.length) {
        empty(ui.noClusters);
        btn(body, "action", ui.showSingles, () => { this.tab = "singles"; update(); });
      } else {
        const grid = el(body, "div", "grid");
        const groups = this.byCode ? [...g.clusters].sort((a,b) => byName(a.root,b.root)) : g.clusters;
        paginate(grid,groups,18,group=>{
          const tile = el(grid, "button", "tile");
          tile.title = group.root.name;
          shade(tile, group);
          tile.onclick = () => this.focusCard(group.root);
          const top = el(tile, "div", "tilehead");
          el(top, "span", "code", group.root.code || ui.cluster);
          el(top, "span", "count", ui.shortCards(group.nodes.length));
          const map = el(tile, "div", "mini");
          if (group.nodes.length<=SVG_LIMIT) diagram(map, (this.byNumber && numberSequence(group)) || group);
          else el(map,"span","bigsize",ui.shortCards(group.nodes.length)+" · "+ui.layerHint);
          el(tile, "div", "title", group.root.title);
          el(tile, "div", "caption", ui.branches(group.branches) +
            (group.cycle ? " · "+ui.cycle : group.roots.length > 1 ? " · "+ui.roots : ""));
        });
      }
      body.scrollTop = this.offset;
    };
    update();
  }
  row(parent, n, prefix = "") {
    const b = el(parent, "button", "row");
    shade(b, n.group);
    b.title = n.path;
    if (prefix) el(b, "span", "meta", prefix);
    if (n.code) el(b, "span", "code", n.code);
    el(b, "span", "rowtitle", n.title);
    b.onclick = () => this.focusCard(n);
    return b;
  }
  focusCard(n, back = false) {
    const previous = this.selected;
    if (this.scroll) this.offset = this.scroll.scrollTop;
    this.scroll = null;
    this.selected = n;
    if (previous?.group === n.group) {
      this.highlight(n);
      this.inspect(n);
    } else {
      if (previous && !back) this.trail.push(previous.path);
      this.outsidePage=0;
      this.detail();
    }
  }
  creationControls(bar,group) {
    const actions=el(bar,"div","compose");
    const create=async includeOutside=>{
      if(this.creating || this.selected?.group!==group) return;
      this.creating=true;
      const buttons=actions.querySelectorAll("button");
      for(const b of buttons) b.disabled=true;
      actions.setAttribute("aria-busy","true");
      try {
        const board=await makeBoard(group,includeOutside?outsideLinks(group.walk):null,bar.ownerDocument.defaultView);
        const file=await saveBoard(this.app.vault,group,board,ui);
        const open=async()=>{
          try {
            await this.app.workspace.getLeaf("tab").openFile(file);
          } catch(error) {
            console.error("Slip-box Clusters: open canvas",error);
            new Notice(ui.boardSaved(file.path),9000);
          }
        };
        if(board.nodes.length>1000) {
          // Native Canvas does not use the atlas's level-of-detail renderer.
          const message=actions.ownerDocument.createDocumentFragment();
          message.append(ui.largeBoard(file.path,board.nodes.length));
          const button=btn(message,"open-board",ui.openBoard,()=>{notice.hide();open();});
          button.type="button";
          const notice=new Notice(message,20000);
        } else await open();
      } catch(error) {
        console.error("Slip-box Clusters: create canvas",error);
        new Notice(ui.failed+(error.message||ui.writeAccess),8000);
      } finally {
        this.creating=false;
        for(const b of buttons) b.disabled=false;
        actions.removeAttribute("aria-busy");
      }
    };
    const main=btn(actions,"compose-main",ui.compose,()=>create(false),"pen-line");
    main.title=ui.composeHint(group.nodes.length,writingFolder(this.app.vault,ui));
    if(!group.bridges?.size) return;
    const more=btn(actions,"compose-more",ui.options,()=>{
      const menu=new Menu();
      menu.addItem(item=>item.setTitle(ui.only).setIcon("pen-line").onClick(()=>create(false)));
      menu.addItem(item=>item.setTitle(ui.include).setIcon("git-fork").onClick(()=>create(true)));
      const rect=more.getBoundingClientRect();
      menu.showAtPosition({x:rect.right,y:rect.bottom+4});
    },"chevron-down",true);
    more.setAttribute("aria-haspopup","menu");
  }
  detail() {
    this.disposeMap();
    const group = this.selected.group;
    this.host.replaceChildren();
    const wrap = el(this.host, "div", "detail");
    shade(wrap, group);
    const bar = el(wrap, "div", "detailbar");
    btn(bar, "back", this.tab==="atlas" ? ui.atlas : ui.backAll, () => this.home(), "arrow-left");
    if (this.trail.length) btn(bar, "tool", ui.back, () => {
      const n = this.graph.nodes.get(this.trail.pop());
      if (n) this.focusCard(n, true);
      else this.home();
    }, "undo-2", true);
    el(bar, "span", "barname", group.root.name).title = group.root.name;
    const modes = el(bar, "div", "modes");
    for (const [id, name, icon] of [["map",ui.graph,"git-fork"],["list",ui.list,"list"]]) {
      const b = btn(modes, "mode", name, () => { this.mode = id; this.detail(); }, icon);
      pressed(b, this.mode === id);
    }
    this.creationControls(bar,group);
    const columns = el(wrap, "div", "columns");
    const main = el(columns, "div", "main");
    const legend = el(main, "div", "legend");
    const sequence=this.mode==="map" && group.nodes.length<=SVG_LIMIT ? numberSequence(group) : null;
    const diagramGroup=(this.byNumber && sequence) || group;
    el(legend, "strong", "", ui.cards(group.nodes.length));
    el(legend, "span", "", ui.branches(diagramGroup.branches));
    if (group.cycle) el(legend, "span", "warn", ui.cycle);
    const links=[];
    if(this.mode==="map" && group.bridges?.size) {
      const large=group.nodes.length>SVG_LIMIT;
      const count=large?null:[...group.bridges.values()].reduce((sum,c)=>sum+c,0);
      const toggle=pressed(btn(legend,"cross",ui.externalLinks+(large?"":" "+count),()=>{
        this.showOutside=!this.showOutside;
        this.detail();
      }),this.showOutside);
      toggle.title=ui.outsideHelp;
      if(this.showOutside && !large) {
        const limit=24, pages=Math.ceil(count/limit);
        this.outsidePage=Math.min(pages-1,this.outsidePage);
        if(pages>1) {
          btn(legend,"tool",ui.prevLinks,()=>{this.outsidePage--;this.detail();},"arrow-left",true).disabled=!this.outsidePage;
          el(legend,"span","caption",(this.outsidePage+1)+" / "+pages);
          btn(legend,"tool",ui.nextLinks,()=>{this.outsidePage++;this.detail();},"arrow-right",true).disabled=this.outsidePage===pages-1;
        }
        let skip=this.outsidePage*limit;
        for(const link of outsideLinks(group.walk)) {
          if(skip-- > 0) continue;
          links.push(link);
          if(links.length>=limit) break;
        }
      }
    }
    if (this.mode === "map" && group.nodes.length>SVG_LIMIT) {
      this.canvasMap=layerMap(this,main,group);
      if(this.showOutside && group.bridges?.size) el(main,"div","hint",ui.bigHelp);
      this.highlight=n=>this.canvasMap.locate(n);
    } else if (this.mode === "map") {
      if(sequence) {
        const layout=el(legend,"div","modes");
        layout.classList.add("sc-layout");
        for(const [byNumber,name] of [[true,ui.byNumber],[false,ui.byUp]]) {
          pressed(btn(layout,"mode",name,()=>{
            if(this.byNumber===byNumber) return;
            this.byNumber=byNumber;
            this.detail();
          }),this.byNumber===byNumber);
        }
      }
      const labels = el(legend, "div", "modes");
      for (const [titles, name] of [[true,ui.titles],[false,ui.ids]]) {
        pressed(btn(labels, "mode", name, () => {
          if (this.showTitles === titles) return;
          this.showTitles = titles;
          this.detail();
        }), this.showTitles === titles);
      }
      const stage = el(main, "div", "stage");
      el(main, "div", "hint", diagramGroup.copies ? ui.numberHelp(diagramGroup.nodes.some(n=>n.upOnly),links.length) : links.length ? ui.treeHelp :
        group.nodes.length === 1 ? ui.singleHelp : ui.plainHelp);
      this.highlight = diagram(stage, diagramGroup, n => this.focusCard(n), this.showTitles,links);
    } else {
      const list = el(main, "div", "outline");
      this.highlight = n => {
        list.replaceChildren();
        paginate(list,group.walk,80,card=>{
          const b=this.row(list,card,card.depth?"↳":"");
          b.style.setProperty("--sc-indent",Math.min(10,card.depth)*14+10+"px");
          pressed(b,card===n);
        },Math.floor(n.slot/80));
        list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:"nearest"});
      };
    }
    this.panel = el(columns, "aside", "panel");
    this.highlight(this.selected);
    this.inspect(this.selected);
  }
  inspect(n) {
    const p = this.panel;
    p.replaceChildren();
    p.scrollTop = 0;
    const actions = el(p, "div", "actions");
    el(actions, "span", "code", n.code || ui.card);
    btn(actions, "action", ui.openNote, async () => {
      try { await this.app.workspace.getLeaf("tab").openFile(n.file); }
      catch { new Notice(ui.openError); }
    }, "arrow-up-right");
    el(p, "h3", "notetitle", n.title);
    const preview = el(p, "div", "preview");
    this.app.vault.cachedRead(n.file).then(raw => {
      if (preview.isConnected) preview.textContent = excerpt(raw) || ui.emptyNote;
    }).catch(() => { preview.textContent = ui.noPreview; });
    for (const link of n.missing) el(p, "p", "warn", ui.broken+" · "+link);
    const related = (title, cards) => {
      if (!cards.length) return;
      const section = el(p, "div", "section");
      el(section, "div", "label", title + "  ·  " + cards.length);
      const content=el(section,"div");
      paginate(content,cards.length>500 ? cards : cards.sort(byName),30,card=>{
        const b = this.row(content, card);
        if (card.group !== n.group) el(b, "small", "meta", ui.across);
      });
    };
    related(ui.parent, [...n.parents]);
    related(ui.children, [...n.children]);
    const other = node => !n.parents.has(node) && !n.children.has(node);
    related(ui.outgoing, [...n.outgoing].filter(other));
    related(ui.incoming, [...n.incoming].filter(other));
  }
}

class Options extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  getSettingDefinitions() {
    return [{name:ui.folder,desc:ui.folderDesc,render:setting=>this.renderFolder(setting)}];
  }
  display() {
    if(typeof super.getSettingDefinitions==="function") return super.display();
    this.containerEl.replaceChildren();
    this.renderFolder(new Setting(this.containerEl).setName(ui.folder).setDesc(ui.folderDesc));
  }
  renderFolder(setting) {
    const {plugin}=this;
    let folder = plugin.folder;
    setting
      .addText(field => field.setValue(folder || "/").onChange(value => { folder = value; }))
      .addButton(button => button.setButtonText(ui.apply).onClick(async () => {
        const next = cleanFolder(folder || DEFAULT);
        if (next && !this.app.vault.getFolderByPath(next)) return new Notice(ui.missingFolder);
        plugin.folder = next;
        await plugin.saveData({folder:next});
        plugin.invalidate();
        this.display();
        new Notice(ui.savedFolder);
      }));
  }
}

module.exports = class SlipboxClusters extends Plugin {
  async onload() {
    this.folder = (await this.loadData())?.folder ?? DEFAULT;
    this.registerView(VIEW, leaf => new ClusterView(leaf, this));
    this.addRibbonIcon("git-fork", ui.openClusters, () => this.open());
    this.addCommand({id:"open", name:ui.openClusters, callback:() => this.open()});
    this.addCommand({id:"atlas", name:ui.openMap, callback:() => this.open(null,true)});
    this.addCommand({id:"locate", name:ui.locate, checkCallback:checking => {
      const file = this.app.workspace.getActiveFile();
      if (!file || file.extension !== "md" || !inScope(file.path, this.folder)) return false;
      if (!checking) this.open(file.path);
      return true;
    }});
    this.addSettingTab(new Options(this.app, this));
    this.generation=0;
    this.changed=new Set();
    const schedule = () => {
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.update(), 280);
    };
    const {metadataCache, vault} = this.app;
    this.registerEvent(metadataCache.on("changed", file => {
      if (file.extension==="md" && inScope(file.path,this.folder)) {
        this.changed.add(file);
        schedule();
      }
    }));
    let first=true;
    this.registerEvent(metadataCache.on("resolved",()=>{
      if(first) {
        first=false;
        if(this.incomplete) this.invalidate();
      }
    }));
    for (const event of ["rename","delete","create"]) this.registerEvent(vault.on(event,(file,oldPath)=>{
      if(event==="create" && !file.extension && (file.path===ui.writing || file.path===ui.otherFolder)) return;
      if(file.extension && file.extension!=="md") return;
      if(!file.extension || inScope(file.path,this.folder) || (oldPath && inScope(oldPath,this.folder))) {
        this.structural=true;
        schedule();
      }
    }));
    this.register(()=>{window.clearTimeout(this.timer); this.generation++; this.cache=null;});
  }
  invalidate() {
    this.structural=true;
    this.update();
  }
  index(force=false) {
    if(!force && this.cache && !this.structural) return Promise.resolve(this.cache);
    if(!force && this.building && !this.structural) return this.building;
    this.structural=false;
    this.changed.clear();
    const id=++this.generation;
    this.cache=null;
    const cache=this.app.metadataCache;
    this.incomplete=false;
    const task=graphSteps(this.app.vault.getMarkdownFiles(),this.folder,file=>{
      const meta=cache.getFileCache(file);
      if(!meta) this.incomplete=true;
      return meta;
    },resolver(cache));
    this.building=(async()=>{
      while(id===this.generation) {
        const until=performance.now()+8;
        do {
          const part=task.next();
          if(part.done) return this.cache=part.value;
        } while(performance.now()<until);
        await new Promise(res=>window.setTimeout(res,0));
      }
    })().finally(()=>{if(id===this.generation) this.building=null;});
    return this.building;
  }
  update() {
    const views=this.app.workspace.getLeavesOfType(VIEW).map(l=>l.view).filter(v=>v instanceof ClusterView);
    if(this.building && !this.structural) {
      this.building.then(()=>{if(this.changed.size) this.update();});
      return;
    }
    const graph=this.cache;
    const cache=this.app.metadataCache;
    const touched=new Set();
    const affected=new Set();
    let linksChanged=false,issuesChanged=false;
    if(this.changed.size>512) this.structural=true;
    if(graph && !this.structural) {
      const resolve=resolver(cache);
      for(const file of this.changed) {
        const n=graph.nodes.get(file.path);
        const meta=cache.getFileCache(file);
        const before=n ? [...n.outgoing] : [];
        const missing=n?.missing.length;
        if(!n || !meta || !updateLinks(n,graph.nodes,meta,resolve)) {
          this.structural=true;
          break;
        }
        touched.add(n);
        if(before.length!==n.outgoing.size || before.some(to=>!n.outgoing.has(to))) {
          linksChanged=true;
          for(const to of before) if(to.group!==n.group && !n.outgoing.has(to)) {
            affected.add(n.group);affected.add(to.group);
          }
          const old=new Set(before);
          for(const to of n.outgoing) if(to.group!==n.group && !old.has(to)) {
            affected.add(n.group);affected.add(to.group);
          }
        }
        if(missing!==n.missing.length) issuesChanged=true;
      }
      if(issuesChanged) graph.issues=null;
      if(linksChanged) graph.layout=null;
    }
    this.changed.clear();
    if(this.structural || !graph) {
      if(!views.length) {
        this.generation++;
        this.cache=this.building=null;
        return;
      }
      for(const view of views) view.refresh(false);
      return;
    }
    for (const view of views) {
      if(view.graph!==graph) continue;
      if(view.canvasMap) view.canvasMap.changed(touched);
      if(view.selected) {
        if(affected.has(view.selected.group) && view.mode==="map") view.detail();
        else if(touched.has(view.selected) || linksChanged) view.inspect(view.selected);
      } else if(issuesChanged || (view.tab==="atlas" && !view.canvasMap && linksChanged)) view.home();
    }
  }
  async open(path, atlas = false) {
    const ws = this.app.workspace;
    let leaf = ws.getLeavesOfType(VIEW)[0];
    if (!leaf) {
      leaf = ws.getLeaf("tab");
      await leaf.setViewState({type:VIEW, active:true});
    }
    if (typeof ws.revealLeaf === "function") await ws.revealLeaf(leaf);
    else ws.setActiveLeaf(leaf, {focus:true});
    if (leaf.view instanceof ClusterView) {
      if (!leaf.view.graph) await leaf.view.refresh(false);
      if (!leaf.view.graph) return;
      if (atlas) {
        Object.assign(leaf.view,{tab:"atlas",query:"",camera:{},layerCamera:{},atlasPath:null,scroll:null});
        leaf.view.home();
      } else if (path) leaf.view.openPath(path);
      else if (leaf.view.selected) leaf.view.home();
    }
  }
};
