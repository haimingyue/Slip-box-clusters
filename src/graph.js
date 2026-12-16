"use strict";

const compare = new Intl.Collator("zh-CN", {numeric: true, sensitivity: "base"}).compare;
const byName = (a, b) => compare(a.name, b.name) || compare(a.path, b.path);

function inScope(path, folder) {
  const segments = path.split("/");
  return (!folder || path.startsWith(folder + "/")) &&
    !segments.slice(0, -1).some(part => /^(attachments?|assets|附件)$/i.test(part)) &&
    !/\.excalidraw\.md$/i.test(path);
}

function upLinks(value) {
  const targets = [];
  for (const item of [value].flat(Infinity)) {
    if (item == null || typeof item === "object") continue;
    const text = String(item).trim();
    if (!text) continue;
    const links = [...text.matchAll(/\[\[([^\]]+)\]\]/g)];
    if (links.length) {
      for (const match of links) targets.push(match[1].split("|")[0].trim());
    } else {
      const md = text.match(/^\[.*?\]\((.+)\)$/);
      targets.push(md ? md[1].replace(/^<|>$/g, "") : text);
    }
  }
  return [...new Set(targets)];
}

// Yield between runs of the sort as well as between metadata reads. A single
// native natural-order sort can otherwise block the editor on a shuffled vault.
function* sortSteps(values, cmp) {
  const size=1024;
  if (values.length<=size) return values.sort(cmp);
  let src=values, dest=new Array(values.length);
  for(let i=0;i<values.length;i+=size) {
    const chunk=values.slice(i,i+size).sort(cmp);
    for(let j=0;j<chunk.length;j++) values[i+j]=chunk[j];
    yield;
  }
  for(let step=size;step<values.length;step*=2) {
    for(let i=0;i<values.length;i+=step*2) {
      const mid=Math.min(i+step,values.length), end=Math.min(i+2*step,values.length);
      let l=i,r=mid;
      for(let j=i;j<end;j++) {
        dest[j]=r>=end || (l<mid && cmp(src[l],src[r])<=0) ? src[l++] : src[r++];
        if (!(j%1024)) yield;
      }
    }
    [src,dest]=[dest,src];
  }
  return src;
}

// Maintain one bridge per pair of clusters. Reciprocal body links between
// the same two cards count once, even if just one of the files is edited.
function bridge(a,b,delta) {
  if(a===b) return;
  if(!a.bridges) a.bridges=new Map();
  if(!b.bridges) b.bridges=new Map();
  const total=(a.bridges.get(b)||0)+delta;
  if(total>0) {
    a.bridges.set(b,total);
    b.bridges.set(a,total);
  } else {
    a.bridges.delete(b);
    b.bridges.delete(a);
  }
}

// A change to a body link can update both directions in place. A different
// parent set can join or split components and requires a fresh topology.
function updateLinks(n, nodes, cache, resolve, initial=false) {
  const parents=new Set(), missing=[];
  for (const link of upLinks(cache.frontmatter?.up)) {
    const parent=nodes.get(resolve(link,n.path));
    if (!parent || parent===n) missing.push(link);
    else parents.add(parent);
  }
  if (!initial && (parents.size!==n.parents.size || [...parents].some(p=>!n.parents.has(p)))) return false;
  if (initial) for(const p of parents) { n.parents.add(p); p.children.add(n); }
  n.missing=missing;
  for(const to of n.outgoing) {
    if(!initial && !to.outgoing.has(n)) bridge(n.group,to.group,-1);
    to.incoming.delete(n);
  }
  n.outgoing.clear();
  for(const {link} of cache.links || []) {
    const to=nodes.get(resolve(link,n.path));
    if (!to || to===n || n.outgoing.has(to)) continue;
    if(!initial && !to.outgoing.has(n)) bridge(n.group,to.group,1);
    n.outgoing.add(to);
    to.incoming.add(n);
  }
  return true;
}

function* graphSteps(files, folder, metadata, resolve) {
  const nodes = new Map();
  let tick=0;
  for (const file of files) {
    if (!(++tick%256)) yield;
    if (!inScope(file.path, folder)) continue;
    const name = file.basename;
    const prefix = name.match(/^(\d+(?:[-.]\d+)+(?:[a-zA-Z][a-zA-Z0-9]*)?|\d+[a-zA-Z]*\d*)(?=\s|[\u3400-\u9fff]|$)/);
    const code = prefix?.[1] || "";
    nodes.set(file.path, {
      file, name, code, title: name.slice(code.length).trim() || name, path: file.path, lower:name.toLowerCase(),
      parents: new Set(), children: new Set(), outgoing: new Set(), incoming: new Set(),
      missing: [], tree: [], depth: 0
    });
  }
  const ordered = yield* sortSteps([...nodes.values()],byName);
  for (const n of ordered) {
    if (!(++tick%128)) yield;
    updateLinks(n,nodes,metadata(n.file)||{},resolve,true);
  }
  const groups = [];
  for (const start of ordered) {
    if (!(++tick%256)) yield;
    if (start.group) continue;
    // Weak components keep every up relation, even when two sequences join.
    const group = {nodes: [start], roots: [], extra: [], height: 0, depth: 0, cycle: false};
    start.group = group;
    for (const n of group.nodes) {
      if (!(++tick%512)) yield;
      for (const other of [...n.parents, ...n.children]) {
        if (other.group) continue;
        other.group = group;
        group.nodes.push(other);
      }
    }
    group.nodes=yield* sortSteps(group.nodes,byName);
    const pending = new Map(), queue=[];
    for (const n of group.nodes) {
      if (!(++tick%512)) yield;
      pending.set(n,n.parents.size);
      if (!n.parents.size) queue.push(n);
    }
    for (const n of queue) {
      if (!(++tick%512)) yield;
      for (const child of n.children) {
        pending.set(child, pending.get(child) - 1);
        if (!pending.get(child)) queue.push(child);
      }
    }
    group.cycle = queue.length < group.nodes.length;
    // Lay out a spanning forest. Extra parents and loops are drawn separately.
    const seeded = new Set();
    for (const root of [...group.nodes.filter(n => !n.parents.size), ...group.nodes]) {
      if (seeded.has(root)) continue;
      group.roots.push(root);
      seeded.add(root);
      const branch = [root];
      for (const n of branch) {
        if (!(++tick%512)) yield;
        for (const child of n.children) {
          if (seeded.has(child)) {
            group.extra.push([n, child]);
            continue;
          }
          seeded.add(child);
          n.tree.push(child);
          child.depth = n.depth + 1;
          group.depth = Math.max(group.depth, child.depth);
          branch.push(child);
        }
      }
    }
    group.walk = [];
    const stack = group.roots.slice().reverse();
    while (stack.length) {
      if (!(++tick%512)) yield;
      const n = stack.pop();
      n.slot=group.walk.length;
      group.walk.push(n);
      if (!n.tree.length) n.row = group.height++;
      for (let i = n.tree.length - 1; i >= 0; i--) stack.push(n.tree[i]);
    }
    for (let i = group.walk.length - 1; i >= 0; i--) {
      if (!(++tick%512)) yield;
      const n = group.walk[i];
      if (n.tree.length) n.row = (n.tree[0].row + n.tree[n.tree.length - 1].row) / 2;
    }
    group.root = group.roots[0];
    group.branches = group.nodes.filter(n => n.children.size > 1).length;
    groups.push(group);
  }
  const sorted=yield* sortSteps(groups,(a,b)=>b.nodes.length-a.nodes.length || byName(a.root,b.root));
  const offsets = new Uint32Array(sorted.length+1);
  sorted.forEach((g,i)=>{ g.color=i%6; g.index=i; offsets[i+1]=offsets[i]+g.nodes.length; });
  for(const n of ordered) {
    if (!(++tick%512)) yield;
    for(const other of n.outgoing) {
      if(!other.outgoing.has(n) || n.path<other.path) bridge(n.group,other.group,1);
    }
  }
  return {nodes, ordered, groups:sorted, offsets, clusters: sorted.filter(g => g.nodes.length > 1),
    singles: ordered.filter(n => n.group.nodes.length === 1)};
}

function makeGraph(...args) {
  const it=graphSteps(...args);
  let part=it.next();
  while(!part.done) part=it.next();
  return part.value;
}

// Build a display-only forest. Never replace indexed parents, list order or
// the edges used for Canvas. A chain follows peers, not the longest subtree.
function numberSequence(group) {
  if(group.nodes.length<2) return null;
  const copies=new Map(), codes=new Map(), families=new Map();
  for(const source of group.nodes) {
    const node={source,name:source.name,code:source.code,title:source.title,
      tree:[],parents:new Set(),depth:0,continuation:null};
    copies.set(source,node);
    const key=node.code.toLowerCase();
    if(key) codes.set(key,codes.has(key)?null:node);
  }
  // Each suffix is one level, so a1 and a10 are peers, not ancestors.
  // Ambiguous IDs are kept out of the inferred sequence.
  for(const [key,node] of codes) {
    if(!node) continue;
    const match=key.match(/^(.*\d)[a-z]+$|^(.*[a-z])\d+$/);
    if(!match) continue;
    const prefix=match[1] || match[2];
    if(!families.has(prefix)) families.set(prefix,[]);
    families.get(prefix).push(node);
  }
  let inferred=0;
  function connect(parent,child,straight,up=false) {
    child.parents.add(parent);
    parent.tree.push(child);
    if(straight) parent.continuation=child;
    if(up) child.upOnly=true;
    else inferred++;
  }
  const root=copies.get(group.root);
  for(const [prefix,peers] of families) {
    const base=codes.get(prefix);
    if(base) connect(base,peers[0],(base===root && !base.continuation) || !/[a-z]/.test(prefix));
    for(let i=1;i<peers.length;i++) connect(peers[i-1],peers[i],true);
  }
  if(!inferred) return null;
  // Keep out-of-family cards (or cards without IDs) near their actual parent.
  // A true up edge can point backwards relative to ID order, so skip cycles.
  for(const source of group.walk) {
    const node=copies.get(source);
    if(node.parents.size || node===root) continue;
    for(const p of source.parents) {
      const parent=copies.get(p);
      let ancestor=parent;
      while(ancestor && ancestor!==node) ancestor=ancestor.parents.values().next().value;
      if(ancestor) continue;
      connect(parent,node,false,true);
      break;
    }
  }
  const nodes=[...copies.values()];
  const roots=nodes.filter(n=>!n.parents.size);
  const first=roots.indexOf(root);
  if(first>0) roots.unshift(...roots.splice(first,1));
  const walk=roots.slice();
  let depth=0;
  for(const node of walk) for(const child of node.tree) {
    child.depth=node.depth+1;
    depth=Math.max(depth,child.depth);
    walk.push(child);
  }
  return {nodes,walk,roots,root:roots[0],depth,extra:[],copies,
    branches:nodes.filter(n=>n.tree.length>1).length};
}

// Small cluster diagrams only. Keep the chosen continuation straight, then
// pack each sibling against the existing outline, one column at a time.
// This leaves list order, atlas coordinates and saved canvas rows untouched.
function branchRows(group) {
  const profiles=new Map(), shifts=new Map(), signs=new Map(), rows=new Map();
  function stack(children,reserve=false,byNumber=false) {
    const outline=reserve?[{lo:0,hi:0}]:[];
    let above=0,below=0;
    for(const child of children) {
      const original=profiles.get(child);
      let best;
      // Mirror secondary branches if that moves their root nearer the
      // junction, keeping the smaller forks facing away from the main line.
      for(const sign of outline.length ? [1,-1] : [1]) {
        const shape=sign===1?original:original.map(col=>({lo:-col.hi,hi:-col.lo}));
        let up=0,down=0;
        for(let i=0;i<Math.min(shape.length,outline.length);i++) {
          up=Math.min(up,outline[i].lo-shape[i].hi-1);
          down=Math.max(down,outline[i].hi-shape[i].lo+1);
        }
        const min=Math.min(...shape.map(col=>col.lo)), max=Math.max(...shape.map(col=>col.hi));
        for(const shift of byNumber ? [child.upOnly?down:up] : [up,down]) {
          const extent=shift<0 ? Math.max(-above,-shift-min) : Math.max(below,shift+max);
          if(!best || extent<best.extent || (extent===best.extent && Math.abs(shift)<Math.abs(best.shift))) {
            best={shape,shift,extent,sign};
          }
        }
      }
      const {shape,shift,sign}=best;
      signs.set(child,sign);
      shifts.set(child,shift);
      for(let i=0;i<shape.length;i++) {
        const lo=shape[i].lo+shift, hi=shape[i].hi+shift;
        if(!outline[i]) outline.push({lo,hi});
        else {
          outline[i].lo=Math.min(outline[i].lo,lo);
          outline[i].hi=Math.max(outline[i].hi,hi);
        }
        above=Math.min(above,lo);
        below=Math.max(below,hi);
      }
    }
    return outline;
  }
  for(let i=group.walk.length-1;i>=0;i--) {
    const n=group.walk[i];
    let main=n.continuation;
    if(main===undefined) {
      main=n.tree[0];
      for(const c of n.tree) if(profiles.get(c).length>profiles.get(main).length) main=c;
    }
    const children=main?[main,...n.tree.filter(c=>c!==main)]:n.tree;
    profiles.set(n,[{lo:0,hi:0},...stack(children,!main && children.length>0,!!group.copies)]);
  }
  const outline=stack(group.roots);
  const top=Math.min(...outline.map(col=>col.lo));
  const count=Math.max(...outline.map(col=>col.hi))-top+1;
  for(const root of group.roots) rows.set(root,shifts.get(root)-top);
  for(const n of group.walk) for(const child of n.tree) {
    rows.set(child,rows.get(n)+signs.get(n)*shifts.get(child));
    signs.set(child,signs.get(n)*signs.get(child));
  }
  return {rows,count};
}

// Arrange the forest on one plane. Coordinates start in label-sized units.
// Balanced cuts give each group a stable home proportional to its size.
function atlasLayout(graph, aspect = 1.9) {
  const count = graph.nodes.size;
  const links = [], refs = [], points = new Map();
  const groups = graph.groups;
  const ratio = Math.max(.45, Math.min(2.8, aspect)) * 78 / 124;
  const W = Math.sqrt(Math.max(1, count) * 1.42 * ratio);
  const H = W / ratio;
  function split(start, end, total, x, y, w, h) {
    if (end - start === 1) {
      const group = groups[start];
      group.walk.forEach((n,i) => {
        const a = i * 2.4;
        const radius = Math.sqrt(i / total) * .4;
        points.set(n,{n, ax:x+w/2, ay:y+h/2,
          x:x+w*(.5+Math.cos(a)*radius), y:y+h*(.5+Math.sin(a)*radius)});
      });
      return;
    }
    let k = start+1, left = groups[start].nodes.length;
    while (k < end-1 && 2*left + groups[k].nodes.length < total) {
      left += groups[k++].nodes.length;
    }
    const f = left/total;
    if (w >= h) {
      split(start,k,left,x,y,w*f,h);
      split(k,end,total-left,x+w*f,y,w*(1-f),h);
    } else {
      split(start,k,left,x,y,w,h*f);
      split(k,end,total-left,x,y+h*f,w,h*(1-f));
    }
  }
  if (count) split(0,groups.length,count,0,0,W,H);
  for (const n of graph.ordered) {
    const to = points.get(n);
    for (const p of n.parents) links.push([points.get(p),to]);
    for (const other of n.outgoing) {
      if (points.has(other) && other.group !== n.group && (!other.outgoing.has(n) || n.path < other.path)) {
        refs.push([to,points.get(other)]);
      }
    }
  }
  const all = [...points.values()];
  const columns = Math.max(1,Math.round(Math.sqrt(count*ratio)));
  // Large vaults use linear-time placement in depth-first order.
  function grid() {
    all.forEach((p,i) => {
      const row = Math.floor(i/columns), col = i%columns;
      p.x = (row%2 ? columns-1-col : col) * 1.12;
      p.y = row * 1.22;
    });
  }
  if (count > 400) grid();
  else {
    for (let pass=0; pass<220; pass++) {
      const cool = Math.max(0,1-pass/165);
      if (cool) {
        for (const p of all) {
          const pull = (p.n === p.n.group.root ? .09 : .032)*cool;
          p.x += (p.ax-p.x)*pull;
          p.y += (p.ay-p.y)*pull;
          p.x = Math.max(.4,Math.min(W-.4,p.x));
          p.y = Math.max(.4,Math.min(H-.4,p.y));
        }
        for (const [a,b] of links) {
          const dx=b.x-a.x, dy=b.y-a.y;
          const pull = .17*cool*Math.max(0,1-1.04/Math.hypot(dx,dy));
          a.x+=dx*pull; b.x-=dx*pull; a.y+=dy*pull; b.y-=dy*pull;
        }
      }
      let moved = false;
      for (let i=0;i<count;i++) for (let j=0;j<i;j++) {
        const a=all[i], b=all[j];
        let dx=a.x-b.x, dy=a.y-b.y;
        if (Math.abs(dx)>1.55 || Math.abs(dy)>1.55) continue;
        if (!dx && !dy) dx = .001;
        const d=Math.sqrt(dx*dx+dy*dy);
        const gap=1.19 + (a.n.group===b.n.group ? .04 : .45)*cool;
        if (d>=gap) continue;
        const push=(gap-d)/d*.51;
        a.x+=dx*push; b.x-=dx*push; a.y+=dy*push; b.y-=dy*push;
        moved = true;
      }
      if (!cool && !moved) break;
    }
    // Shorten long branches by exchanging seats inside a group. The set of
    // occupied positions stays fixed, so card labels retain their clearance.
    const adjacent = new Map(all.map(p=>[p,[]]));
    for (const [a,b] of links) {
      adjacent.get(a).push(b);
      adjacent.get(b).push(a);
    }
    function cost(point,site,skip) {
      let value=0;
      for (const q of adjacent.get(point)) {
        if (q!==skip) value+=(site.x-q.x)**2+(site.y-q.y)**2;
      }
      return value;
    }
    for (const group of groups) {
      const members=group.nodes.map(n=>points.get(n));
      for (let pass=0; pass<6; pass++) {
        let changed=false;
        for (let i=0;i<members.length;i++) for (let j=0;j<i;j++) {
          const a=members[i],b=members[j];
          if (cost(a,b,b)+cost(b,a,a)+.01 >= cost(a,a,b)+cost(b,b,a)) continue;
          [a.x,b.x]=[b.x,a.x];
          [a.y,b.y]=[b.y,a.y];
          changed=true;
        }
        if (!changed) break;
      }
    }
  }
  let xmax=-Infinity,ymax=-Infinity,xmin=Infinity,ymin=Infinity;
  for (const p of all) {
    p.x*=124; p.y*=78;
    xmin=Math.min(xmin,p.x); xmax=Math.max(xmax,p.x);
    ymin=Math.min(ymin,p.y); ymax=Math.max(ymax,p.y);
  }
  const width=Math.max(660,xmax-xmin+150), height=Math.max(360,ymax-ymin+116);
  for (const p of all) {
    p.x+=(width-xmax-xmin)/2;
    p.y+=(height-ymax-ymin)/2-10;
  }
  return {width,height,points,links,refs};
}

// Only follow direct references out of the current component. Keep large
// fan-outs lazy and combine reciprocal citations into one undirected edge.
function* outsideLinks(nodes) {
  for(const a of nodes) {
    for(const b of a.outgoing) if(b.group!==a.group) yield {a,b};
    for(const b of a.incoming) if(b.group!==a.group && !a.outgoing.has(b)) yield {a,b};
  }
}

module.exports = {numberSequence, branchRows, makeGraph, graphSteps, updateLinks, inScope, upLinks, byName, atlasLayout, outsideLinks};
