"use strict";

module.exports=function layerTools({el,btn,pressed,shade,excerpt,atlasLayout,outsideLinks,ui}) {
// Included by build.cjs. Only visible regions become paint operations.
function paginate(parent,items,size,render,start=0) {
  const total=Math.ceil(items.length/size);
  function show(page) {
    parent.replaceChildren();
    parent.scrollTop=0;
    if(total>1) {
      const nav=el(parent,"div","pages");
      btn(nav,"tool",ui.prev,()=>show(page-1),"arrow-left",true).disabled=!page;
      el(nav,"span","caption",(page+1)+" / "+total);
      btn(nav,"tool",ui.next,()=>show(page+1),"arrow-right",true).disabled=page>=total-1;
    }
    for(let i=page*size;i<Math.min(items.length,(page+1)*size);i++) render(items[i]);
  }
  show(start);
}

// Each group occupies one continuous interval in a depth-first sequence.
// Splits are cached and evaluated lazily, including inside a huge single tree.
function region(g,lo,hi,x,y,w,h,group=null) {
  const start=group?g.offsets[group.index]+lo:g.offsets[lo];
  const end=group?g.offsets[group.index]+hi:g.offsets[hi];
  return {lo,hi,x,y,w,h,start,end,count:end-start,group};
}
function divide(g,r) {
  if(r.parts) return r.parts;
  if(r.count<=1) return [];
  let {x,y,w,h,lo,hi,group}=r;
  if(!group && hi===lo+1) {
    group=g.groups[lo];
    lo=0; hi=group.walk.length;
  }
  let mid=(lo+hi)>>>1;
  if(!group) {
    let a=lo+1,b=hi-1;
    const aim=r.start+r.count/2;
    while(a<b) {
      const m=(a+b)>>>1;
      if(g.offsets[m]<aim) a=m+1;
      else b=m;
    }
    mid=a>lo+1 && aim-g.offsets[a-1]<g.offsets[a]-aim ? a-1 : a;
    if(lo<g.clusters.length && hi>g.clusters.length && hi-lo<12 && g.singles.length<20) mid=g.clusters.length;
  }
  const fraction=group?(mid-lo)/(hi-lo):(g.offsets[mid]-r.start)/r.count;
  // Bound aspect distortion on either side of a very large group.
  const f=Math.min(.86,Math.max(.14,fraction));
  if(w>h*1.45) {
    return r.parts=[region(g,lo,mid,x,y,w*f,h,group),region(g,mid,hi,x+w*f,y,w*(1-f),h,group)];
  }
  return r.parts=[region(g,lo,mid,x,y,w,h*f,group),region(g,mid,hi,x,y+h*f,w,h*(1-f),group)];
}

// A compact force layout for the overview. An allotted area moves with its
// cluster, so the children can unfold without moving the other clusters.
function arrangeGroups(g) {
  if(g.network) return g.network;
  const groups=g.groups;
  const maximum=groups[0].nodes.length;
  const boxes=groups.map((group,i)=>{
    const angle=i*2.399963, distance=.42*Math.sqrt(i/groups.length);
    const size=group.nodes.length===1 ? .59 : .85+.57*Math.sqrt(group.nodes.length/maximum);
    return {x:1.85*(.5+distance*Math.cos(angle)),y:.5+distance*Math.sin(angle),size,group};
  });
  const unit=Math.sqrt(1.85/boxes.reduce((a,b)=>a+b.size*b.size,0))*.91;
  for(let k=0;k<145;k++) {
    for(const p of boxes) {
      const pull=.014*(1-k/145);
      p.x+=(.925-p.x)*pull;
      p.y+=(.5-p.y)*pull;
      for(const [other,weight] of p.group.bridges||[]) {
        if(other.index<=p.group.index) continue;
        const q=boxes[other.index],f=pull*Math.min(2,Math.sqrt(weight));
        const dx=(p.x-q.x)*f,dy=(p.y-q.y)*f;
        p.x-=dx;p.y-=dy;q.x+=dx;q.y+=dy;
      }
      const margin=Math.min(.49,p.size*unit*.48);
      p.x=Math.min(1.85-margin,Math.max(margin,p.x));
      p.y=Math.min(1-margin,Math.max(margin,p.y));
    }
    for(let i=0;i<boxes.length;i++) for(let j=0;j<i;j++) {
      const a=boxes[i],b=boxes[j],dx=a.x-b.x,dy=a.y-b.y;
      const dist=Math.hypot(dx,dy)||.001;
      const gap=unit*(a.size+b.size)/2;
      if(dist>=gap) continue;
      const push=.5*(gap/dist-1);
      a.x+=dx*push;a.y+=dy*push;b.x-=dx*push;b.y-=dy*push;
    }
  }
  return g.network=boxes.map(({group,x,y,size})=>{
    const w=Math.min(.96,unit*size*.94);
    const left=Math.max(.01,Math.min(1.84-w,x-w/2));
    const top=Math.max(.01,Math.min(.99-w,y-w/2));
    return region(g,group.index,group.index+1,left,top,w,w);
  });
}

// Use the same link-driven positions as the original map for small trees.
// Larger trees keep the cached, lazily subdivided spatial index.
function cardRegions(g,r,group) {
  if(r.cards) return r.cards;
  const {points}=atlasLayout({nodes:{size:group.walk.length},ordered:group.walk,groups:[group]},1.4);
  const coords=[...points.values()];
  const xs=coords.map(p=>p.x),ys=coords.map(p=>p.y);
  const minX=Math.min(...xs),minY=Math.min(...ys);
  const dx=Math.max(...xs)-minX+140,dy=Math.max(...ys)-minY+94;
  const w=r.w*132/dx,h=r.h*86/dy;
  r.cards=group.walk.map((n,i)=>{
    const p=points.get(n);
    const x=r.x+r.w*(p.x-minX+70)/dx,y=r.y+r.h*(p.y-minY+47)/dy;
    return region(g,i,i+1,x-w/2,y-h/2,w,h,group);
  });
  return r.cards;
}

function layerMap(view,body,scope=null) {
  const g=view.graph;
  const owner=scope || g;
  if(!owner.region) owner.region=region(g,0,scope?scope.walk.length:g.groups.length,0,0,1.85,1,scope);
  const root=owner.region;
  const overview=!scope && g.groups.length<=96 ? arrangeGroups(g) : null;
  const tiles=new Map();
  const index=n=>g.offsets[n.group.index]+n.slot;
  const toolbar=el(body,"div","atlasbar");
  const status=el(toolbar,"span","summary");
  const refs=scope ? null : btn(toolbar,"cross",ui.cross,()=>{
    view.showRefs=!view.showRefs;
    pressed(refs,view.showRefs); request();
  });
  if(refs) {
    pressed(refs,view.showRefs);
    refs.title=ui.crossHint;
  }
  const label=el(toolbar,"span","caption");
  const controls=el(toolbar,"div","zoom");
  const stage=el(body,"div","stage");
  const canvas=el(stage,"canvas","canvas");
  canvas.tabIndex=0;
  canvas.setAttribute("aria-label",ui.canvasLabel);
  const ctx=canvas.getContext("2d");
  const tip=el(stage,"div","tooltip");
  const foot=scope ? null : el(body,"div","atlasfoot");
  const win=canvas.ownerDocument.defaultView;
  const camera=scope ? {} : (view.layerCamera || (view.layerCamera={}));
  let zoom=camera.z || 1, cx=camera.x ?? .925, cy=camera.y ?? .5;
  let width=0,height=0,unit=1,pending=0,dead=false,drag=null,hits=[];
  let current=scope ? view.selected : g.nodes.get(view.atlasPath);
  let query="",found=[],cursor=-1,matchPrefix=null;
  const excerpts=new Map(),loading=new Set();
  let needed=new Set(),timer;
  const hues=["#137e75","#7354bf","#b75a2c","#336fb3","#b34471","#607d2b"];
  const night=["#69d4bc","#bca3ff","#ffad78","#81baff","#f190b4","#bed979"];
  function request() {
    if(!dead && !pending) pending=win.requestAnimationFrame(draw);
  }
  function dimensions() {
    width=stage.clientWidth; height=stage.clientHeight;
    if(!width || !height) return;
    const dpr=Math.min(2,win.devicePixelRatio||1);
    canvas.width=Math.ceil(width*dpr);
    canvas.height=Math.ceil(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    unit=Math.min((width-12)/1.85,height-12);
    unit=Math.max(1,unit);
    request();
  }
  function reset() { zoom=1; cx=.925; cy=.5; request(); }
  function scale(factor,x=width/2,y=height/2) {
    const old=zoom;
    zoom=Math.min(100000,Math.max(1,zoom*factor));
    if(zoom===1) return reset();
    cx+=(x-width/2)/unit*(1/old-1/zoom);
    cy+=(y-height/2)/unit*(1/old-1/zoom);
    request();
  }
  function center(r,leaf=false) {
    cx=r.x+r.w/2; cy=r.y+r.h/2;
    const target=leaf ? Math.max(265/r.w,185/r.h) : Math.min(.9*width/r.w,.9*height/r.h);
    zoom=Math.min(100000,Math.max(1,target/unit,leaf?1:zoom*1.65));
    request();
  }
  function locate(n) {
    current=n;
    let r=overview ? overview[n.group.index] : root;
    const id=index(n);
    while(r.count>1) {
      if(!r.group && r.hi-r.lo===1 && r.count<=64) {
        r=cardRegions(g,r,n.group)[n.slot];break;
      }
      const parts=divide(g,r);
      r=id<parts[0].end?parts[0]:parts[1];
    }
    center(r,true);
    if(!scope && n.group.nodes.length>1) zoom=Math.max(2.05,zoom);
    footer();
  }
  function footer() {
    if(!foot) return;
    view.atlasPath=current?.path;
    foot.replaceChildren();
    if(current) {
      const n=current;
      shade(foot,n.group);
      if(n.code) el(foot,"span","code",n.code);
      el(foot,"span","chosen",n.title).title=n.name;
      btn(foot,"action",n.group.nodes.length>1?ui.enter:ui.details,()=>view.focusCard(n),"arrow-up-right");
      btn(foot,"tool",ui.clear,()=>{current=null;footer();request();},"x",true);
    } else el(foot,"span","caption",query ? (found.length?ui.findNext:ui.noResults) :
      ui.mapHelp);
  }
  function search(q,keep=false) {
    query=q;
    found=[]; cursor=-1; matchPrefix=null;
    if(q) {
      matchPrefix=new Uint32Array(g.nodes.size+1);
      for(const n of g.ordered) if(n.lower.includes(q)) {
        found.push(n); matchPrefix[index(n)+1]=1;
      }
      for(let i=1;i<matchPrefix.length;i++) matchPrefix[i]+=matchPrefix[i-1];
    }
    if(!keep) {current=null;reset();}
    footer(); request();
  }
  function next() {
    if(!found.length) return;
    cursor=(cursor+1)%found.length;
    locate(found[cursor]);
  }
  function fetchVisible() {
    if(dead) return;
    for(const n of needed) {
      if(loading.size>=3) break;
      if(loading.has(n) || excerpts.has(n)) continue;
      loading.add(n);
      view.app.vault.cachedRead(n.file).then(text=>{
        if(!dead) excerpts.set(n,excerpt(text).slice(0,180)||ui.emptyNote);
      }).catch(()=>excerpts.set(n,ui.noPreview)).finally(()=>{
        loading.delete(n);
        if(excerpts.size>80) excerpts.delete(excerpts.keys().next().value);
        if(!dead && needed.has(n)) request();
      });
    }
  }
  function draw() {
    pending=0;
    if(dead || !width || !height) return;
    const s=unit*zoom;
    const padX=Math.min(.925,(width-12)/(2*s)),padY=Math.min(.5,(height-12)/(2*s));
    cx=Math.max(padX,Math.min(1.85-padX,cx));cy=Math.max(padY,Math.min(1-padY,cy));
    Object.assign(camera,{x:cx,y:cy,z:zoom});
    const ox=width/2-cx*s,oy=height/2-cy*s;
    const style=win.getComputedStyle(stage);
    const dark=canvas.ownerDocument.body.classList.contains("theme-dark");
    const palette=dark?night:hues;
    const fg=style.getPropertyValue("--text-normal").trim()|| (dark?"#eee":"#252831");
    const muted=style.getPropertyValue("--text-muted").trim()||"#747882";
    const bg=style.getPropertyValue("--background-primary").trim()|| (dark?"#222":"#fff");
    const family=style.fontFamily;
    ctx.clearRect(0,0,width,height);
    hits=[]; needed=new Set();
    const visible=new Map(), summaries=new Map(), proxies=[];
    const labels=[];
    let bridges=0,branches=0,budget=1600,clusters=0,details=0,segments=0;
    const chosen=current ? index(current) : -1;
    function match(r) {return matchPrefix ? matchPrefix[r.end]-matchPrefix[r.start] : 0;}
    // Rasterize dense, distant parts only once. Each cluster keeps its own
    // position and dot. Zooming in replaces these cached dots with live nodes.
    function distant(r,x,y,w,h) {
      let tile=tiles.get(r);
      if(!tile || tile.dark!==dark) {
        const img=canvas.ownerDocument.createElement("canvas");
        const scale=400/Math.max(r.w,r.h);
        img.width=Math.max(1,Math.round(scale*r.w));
        img.height=Math.max(1,Math.round(scale*r.h));
        const c=img.getContext("2d");
        function stamp(cell) {
          if(cell.hi-cell.lo>1) {
            for(const part of divide(g,cell)) stamp(part);
            return;
          }
          const grp=g.groups[cell.lo];
          const px=(cell.x+cell.w/2-r.x)*scale,py=(cell.y+cell.h/2-r.y)*scale;
          const radius=Math.max(1,Math.min(grp.nodes.length===1?5:12,Math.min(cell.w,cell.h)*scale*.19));
          c.fillStyle=grp.nodes.length===1?muted:palette[grp.color];
          c.beginPath();c.arc(px,py,radius,0,Math.PI*2);c.fill();
        }
        stamp(r);
        if(tiles.size>=48) tiles.delete(tiles.keys().next().value);
        tile={img,dark};tiles.set(r,tile);
      }
      ctx.globalAlpha=query && !match(r) ? .14 : .92;
      ctx.drawImage(tile.img,x,y,w,h);
      ctx.globalAlpha=1;
      hits.push({r,x,y,w,h,dense:true});
    }
    function collect(r,origin=null,spread=1) {
      const w=r.w*s,h=r.h*s,x=ox+r.x*s,y=oy+r.y*s;
      if(x>width+85 || y>height+70 || x+w< -85 || y+h< -70) return;
      const group=r.group || (r.hi===r.lo+1?g.groups[r.lo]:null);
      if(!group) {
        if(r.hi-r.lo>=32 && w*h<175000 && w*h/(r.hi-r.lo)<1350) {
          distant(r,x,y,w,h);return;
        }
        for(const part of divide(g,r)) collect(part);
        return;
      }
      const summary=!r.group && r.count>1;
      const n=r.count===1 ? group.walk[r.group?r.lo:0] : null;
      const active=chosen>=r.start && chosen<r.end;
      const px=x+w/2,py=y+h/2;
      if(summary) {
        const threshold=Math.min(2,Math.max(1.35,Math.sqrt(r.count)*.46/
          Math.max(.05,Math.sqrt(r.w*r.h)*3.1)));
        const open=zoom>=threshold &&
          (w*h>Math.min(440000,28000+r.count*4600) || (active && zoom>1.5));
        if(open) {
          if(r.count<=64) {
            const expansion=Math.max(.32,Math.min(1,(zoom-1.1)/.76,Math.sqrt(w*h/(r.count*9000))));
            for(const part of cardRegions(g,r,group)) collect(part,{px,py},expansion);
            return;
          }
          for(const part of divide(g,r)) collect(part);
          return;
        }
      } else if(!n && (w*h>10500 || (r.count<8 && w*h>2600))) {
        for(const part of divide(g,r)) collect(part);
        return;
      }
      const ax=origin?origin.px+(px-origin.px)*spread:px;
      const ay=origin?origin.py+(py-origin.py)*spread:py;
      if(ax< -190 || ay< -130 || ax>width+190 || ay>height+130) return;
      const single=group.nodes.length===1;
      const color=single?muted:palette[group.color];
      const radius=n ? Math.min(single?6:n===group.root?11:7,Math.max(2,Math.min(w,h)*.19)) :
        Math.min(18+Math.sqrt(Math.min(100,r.count))*5.2,Math.min(w,h)*.205);
      const b={r,n,group,summary,color,single,px:ax,py:ay,w:w*spread,h:h*spread,
        radius,active,matched:match(r),spread};
      hits.push(b);
      if(n) visible.set(n,b);
      else if(summary) {summaries.set(group,b);clusters++;}
      else {proxies.push(b);segments++;}
    }
    if(overview) for(const r of overview) collect(r);
    else collect(root);
    // Dashes and text are expensive on high-density canvases. Restore full
    // detail on release without rebuilding the layout or changing the camera.
    const moving=drag?.dist>4 && hits.length>200;
    if(moving) budget=72;
    const painted=new Set();
    function line(a,b,cross,weight=1) {
      if(!b || a===b || !budget) return;
      const key=Math.min(a.r.start,b.r.start)+"/"+Math.max(a.r.start,b.r.start);
      if(painted.has(key)) return;
      painted.add(key);
      budget--;
      if(cross) bridges++;else branches++;
      const hot=a.active||b.active;
      ctx.globalAlpha=hot ? .95 : query ? .11 : cross ? .54 : .63;
      ctx.strokeStyle=cross?(dark?"#a8a3d9":"#837bb5"):a.color;
      ctx.lineWidth=(hot?2.4:1.45)+Math.min(3,Math.log2(weight)*.9);
      ctx.setLineDash(cross?[6,5]:[]);
      ctx.beginPath();ctx.moveTo(a.px,a.py);
      const mx=(a.px+b.px)*.5,my=(a.py+b.py)*.5;
      const bend=cross ? .105 : .028;
      ctx.quadraticCurveTo(mx+(a.py-b.py)*bend,my+(b.px-a.px)*bend,b.px,b.py);
      ctx.stroke();
    }
    if(view.showRefs && !scope) for(const [group,a] of summaries) {
      let cap=100;
      for(const [other,weight] of group.bridges||[]) {
        if(--cap<0 || !budget) break;
        line(a,summaries.get(other),true,weight);
      }
    }
    function proxy(n) {
      const id=index(n);
      return proxies.find(b=>id>=b.r.start && id<b.r.end);
    }
    for(const [n,b] of visible) {
      let cap=64;
      for(const parent of n.parents) {
        if(--cap<0) break;
        line(b,visible.get(parent)||proxy(parent),false);
      }
      if(scope || !view.showRefs) continue;
      for(const refs of [n.outgoing,n.incoming]) for(const q of refs) {
        if(--cap<0) break;
        if(q.group!==n.group) line(b,visible.get(q)||summaries.get(q.group)||proxy(q),true);
      }
    }
    for(const b of proxies) {
      const n=b.group.walk[b.r.lo];
      for(const parent of n.parents) line(b,visible.get(parent)||proxy(parent),false);
    }
    ctx.globalAlpha=1;ctx.setLineDash([]);
    function circle(x,y,r,fill,stroke,size=1) {
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
      if(fill) {ctx.fillStyle=fill;ctx.fill();}
      if(stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=size;ctx.stroke();}
    }
    function fit(str,max,rows) {
      const out=[];
      let text=Array.from(str.slice(0,200));
      while(text.length && out.length<rows) {
        let lo=1,hi=text.length;
        while(lo<hi) {
          const m=(lo+hi+1)>>>1;
          if(ctx.measureText(text.slice(0,m).join("")).width<=max) lo=m;else hi=m-1;
        }
        // Prefer a word boundary when wrapping spaced text. Unspaced titles
        // and individual words longer than the available width still fit.
        if(lo<text.length && out.length<rows-1 && !/\s/u.test(text[lo])) {
          const boundary=text.lastIndexOf(" ",lo-1);
          if(boundary>0) lo=boundary;
        }
        const line=text.splice(0,lo);
        while(text.length && /\s/u.test(text[0])) text.shift();
        if(out.length===rows-1 && text.length) {
          while(line.length && ctx.measureText(line.join("")+"…").width>max) line.pop();
          line.push("…");
        }
        out.push(line.join("").trim());
      }
      return out;
    }
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    for(const b of hits) {
      if(b.dense) continue;
      const {r,n,group,px,py,radius,color,active,matched,single,w,h}=b;
      const alpha=query && !active && !matched ? .2 : 1;
      if((moving || (!n && radius<11)) && !active && !matched) {
        ctx.globalAlpha=alpha;
        circle(px,py,radius,single?bg:color,single?color:null);
        continue;
      }
      ctx.globalAlpha=1;
      circle(px,py,radius+1,bg);
      const large=!n;
      const rootCard=n && n===group.root && !single;
      if(large || rootCard || active || matched) {
        ctx.globalAlpha=alpha*(active||matched ? .23 : .12);
        circle(px,py,radius+(large?8:6),color);
      }
      ctx.globalAlpha=alpha;
      if(active || matched) circle(px,py,radius+5,null,color,2);
      circle(px,py,radius,single?bg:color,single?color:bg,single?2:1.6);
      if(large && radius>=12) {
        ctx.fillStyle=dark?"#151621":"#fff";
        ctx.font="600 "+Math.round(Math.min(23,radius*.68))+"px "+family;
        ctx.fillText(String(r.count),px,py+1,radius*1.62);
      }
      if((w>(n && !single?46:82) && h>(n && !single?36:62)) || active || matched) labels.push(b);
    }
    // Keep text upright and readable regardless of the current world scale.
    const occupied=hits.filter(b=>!b.dense).map(b=>[b.px-b.radius-3,b.py-b.radius-3,b.px+b.radius+3,b.py+b.radius+3]);
    labels.sort((a,b)=>Number(b.active)-Number(a.active)||b.matched-a.matched||b.radius-a.radius);
    for(const b of labels.slice(0,400)) {
      const {n,r,summary,group,px,py,radius,color,active,matched,w,h}=b;
      const first=n||group.walk[r.group?r.lo:0];
      const caption=summary ? (first.code||ui.clusters) : !n ? ui.segment : first.code;
      const expanded=n && w>250 && h>175;
      const size=summary?14:expanded?15:13;
      const max=Math.min(expanded?255:summary?192:146,Math.max(66,w*1.04));
      const title=n||summary ? first.title : (first.code||first.title)+" – "+(group.walk[r.hi-1].code||"…");
      const font=(summary||active?"600 ":"")+size+"px "+family;
      ctx.font=font;
      const lines=fit(title,max,expanded?3:summary||w>102?2:1);
      const titleH=lines.length*(size+4);
      const showCode=caption && (summary || w>135 || active);
      const extra=expanded && needed.size<32;
      const slot=titleH+(showCode?18:0)+(extra?57:0)+6;
      const tw=Math.min(max,Math.max(60,...lines.map(t=>ctx.measureText(t).width),extra?max:0))+8;
      const tx=Math.min(width-tw/2-2,Math.max(tw/2+2,px));
      let top;
      for(const y of [py+radius+8,py-radius-8-slot]) {
        if(y<0 || y+slot>height) continue;
        if(!occupied.some(t=>tx+tw/2>t[0] && tx-tw/2<t[2] && y<t[3] && y+slot>t[1])) {top=y;break;}
      }
      if(top==null) continue;
      b.rect=[tx-tw/2,top,tx+tw/2,top+slot];
      occupied.push(b.rect);
      ctx.globalAlpha=.92;ctx.fillStyle=bg;
      ctx.fillRect(tx-tw/2,top,tw,slot);
      ctx.globalAlpha=query && !active && !matched ? .23 : 1;
      let y=top+3;
      if(showCode) {
        ctx.font="600 12px "+family;ctx.fillStyle=color;
        ctx.fillText(caption,tx,y+7,tw-5);y+=18;
      }
      ctx.font=font;ctx.fillStyle=active?color:fg;
      for(const str of lines) {ctx.fillText(str,tx,y+size/2+1,tw-5);y+=size+4;}
      if(extra) {
        details++;needed.add(n);
        ctx.font="12px "+family;ctx.fillStyle=muted;
        for(const str of fit(excerpts.get(n)||"…",tw-6,3)) {ctx.fillText(str,tx,y+10,tw-5);y+=17;}
      }
    }
    // In large cluster details, put one-hop references into free screen space
    // after internal labels have been placed. Never expand a remote subtree.
    let outsideCount=0;
    if(scope && view.showOutside && scope.bridges?.size && !moving) {
      const placed=new Map(),color=dark?"#c3a8ff":"#7954b8";
      const sources=[...visible.keys()].filter(n=>{
        const b=visible.get(n);
        return b.px>0 && b.py>0 && b.px<width && b.py<height;
      });
      sources.sort((a,b)=>Number(b===current)-Number(a===current));
      let attempts=0;
      for(const {a,b} of outsideLinks(sources)) {
        if(++attempts>60 || outsideCount>=16) break;
        const source=visible.get(a);
        let target=placed.get(b);
        if(!target) {
          if(placed.size>=10) continue;
          const w=Math.min(154,width*.41),h=44;
          if(w<90) break;
          for(const dy of [0,-64,64,-132,132,-198,198]) {
            for(const side of [1,-1]) {
              const px=source.px+side*(w/2+Math.min(96,width*.14)),py=source.py+dy;
              const l=px-w/2,t=py-h/2;
              if(l<4 || t<4 || l+w>width-4 || t+h>height-4) continue;
              if(occupied.some(r=>l+w+6>r[0] && l-6<r[2] && t+h+6>r[1] && t-6<r[3])) continue;
              target={px,py,n:b,radius:0,rect:[l,t,l+w,t+h]};
              occupied.push(target.rect);
              hits.push(target);
              placed.set(b,target);
              ctx.globalAlpha=1;
              ctx.fillStyle=bg;ctx.fillRect(l,t,w,h);
              ctx.strokeStyle=color;ctx.lineWidth=1;ctx.setLineDash([4,3]);ctx.strokeRect(l,t,w,h);
              ctx.fillStyle=color;ctx.font="600 12px "+family;
              ctx.fillText((b.code||ui.outsideCard)+" ↗",px,py-9,w-10);
              ctx.fillStyle=fg;ctx.font="13px "+family;
              ctx.fillText(fit(b.title,w-10,1)[0]||"",px,py+9,w-10);
              break;
            }
            if(target) break;
          }
        }
        if(!target) continue;
        ctx.save();ctx.globalCompositeOperation="destination-over";
        ctx.strokeStyle=color;ctx.lineWidth=a===current?2:1.5;ctx.setLineDash([6,5]);
        ctx.beginPath();ctx.moveTo(source.px,source.py);ctx.lineTo(target.px,target.py);ctx.stroke();
        ctx.restore();
        outsideCount++;
      }
      ctx.setLineDash([]);
    }
    ctx.globalAlpha=1;
    canvas.dataset.outside=String(outsideCount);
    canvas.dataset.located=String(visible.has(current));
    canvas.dataset.clusters=String(clusters);
    canvas.dataset.cards=String(visible.size);
    canvas.dataset.bridges=String(bridges);
    canvas.dataset.branches=String(branches);
    canvas.dataset.segments=String(segments);
    win.clearTimeout(timer);
    if(needed.size) timer=win.setTimeout(fetchVisible,110);
    status.textContent=query?ui.matches(found.length):scope?ui.cards(scope.nodes.length):
      ui.summary(g.clusters.length,g.singles.length);
    label.textContent=(!scope && zoom===1?ui.overview:details?ui.preview:visible.size?ui.card:segments?ui.segment:ui.overview)+" · "+Math.round(zoom*100)+"%";
    if(refs) refs.title=ui.weight;
    canvas.dataset.visible=String(hits.length);
  }

  function point(e) {
    const bounds=canvas.getBoundingClientRect();
    return {x:e.clientX-bounds.left,y:e.clientY-bounds.top};
  }
  function hit(x,y) {
    let best,dist=Infinity;
    for(const b of hits) {
      if(b.dense) {
        if(x>=b.x && x<b.x+b.w && y>=b.y && y<b.y+b.h) best=b;
        continue;
      }
      if(b.rect && x>=b.rect[0] && y>=b.rect[1] && x<b.rect[2] && y<b.rect[3]) return b;
      const d=Math.hypot(x-b.px,y-b.py)-b.radius;
      if(d<10 && d<dist) {best=b;dist=d;}
    }
    return best;
  }
  function choose(b) {
    if(!b) {current=null; footer();request();return;}
    if(!b.n) {
      center(b.r);
      if(b.summary) zoom=Math.max(zoom,2.05,Math.sqrt(Math.min(445000,30000+b.r.count*5000)/(b.r.w*b.r.h))/unit);
      return;
    }
    if(scope) {view.focusCard(b.n);return;}
    current=b.n;
    if(b.w<90 || b.h<48) locate(b.n);
    footer();request();
  }
  canvas.onwheel=e=>{
    if(e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    const p=point(e);
    tip.textContent="";
    scale(e.deltaY<0?1.28:1/1.28,p.x,p.y);
  };
  canvas.onpointerdown=e=>{
    if(e.button) return;
    const p=point(e);
    drag={...p,cx,cy,dist:0,id:e.pointerId};
    canvas.setPointerCapture(e.pointerId);
    tip.textContent="";
  };
  canvas.onpointermove=e=>{
    const p=point(e);
    if(!drag) {
      const b=hit(p.x,p.y);
      tip.textContent=b?.n?.name || (b?.summary?b.group.root.name+" · "+ui.shortCards(b.r.count):b?ui.shortCards(b.r.count)+" · "+ui.clickZoom:"");
      canvas.dataset.cursor=b?.n?"pointer":b?"zoom-in":"grab";
      return;
    }
    const dx=p.x-drag.x,dy=p.y-drag.y;
    drag.dist=Math.max(drag.dist,Math.hypot(dx,dy));
    if(drag.dist>4) {
      cx=drag.cx-dx/(unit*zoom);cy=drag.cy-dy/(unit*zoom);
      canvas.dataset.cursor="grabbing";
      request();
    }
  };
  canvas.onpointerleave=()=>{tip.textContent="";};
  canvas.onpointerup=e=>{
    if(drag?.id!==e.pointerId) return;
    const start=drag;drag=null;canvas.dataset.cursor="grab";
    if(start.dist<=4) choose(hit(start.x,start.y));
    else request();
  };
  canvas.onpointercancel=canvas.onlostpointercapture=()=>{if(drag){drag=null;canvas.dataset.cursor="grab";request();}};
  canvas.ondblclick=e=>{
    const p=point(e),b=hit(p.x,p.y);
    if(b?.n && !scope && current===b.n) view.focusCard(b.n);
  };
  canvas.onkeydown=e=>{
    if(e.key==="+" || e.key==="=") scale(1.5);
    else if(e.key==="-") scale(1/1.5);
    else if(e.key==="Home") reset();
    else if(e.key==="Escape") choose(null);
    else if(e.key==="Enter") choose(hit(width/2,height/2));
    else if(e.key.startsWith("Arrow")) {
      cx+=(Number(e.key==="ArrowRight")-Number(e.key==="ArrowLeft"))*80/(unit*zoom);
      cy+=(Number(e.key==="ArrowDown")-Number(e.key==="ArrowUp"))*80/(unit*zoom);
      request();
    } else return;
    e.preventDefault();
  };
  btn(controls,"tool",ui.zoomOut,()=>scale(1/1.55),"minus",true);
  btn(controls,"tool",ui.fit,reset,"maximize",true);
  btn(controls,"tool",ui.zoomIn,()=>scale(1.55),"plus",true);
  const observer=new win.ResizeObserver(dimensions);
  observer.observe(stage);
  const theme=new win.MutationObserver(request);
  theme.observe(canvas.ownerDocument.body,{attributes:true,attributeFilter:["class"]});
  dimensions();
  search(scope?"":view.query.trim().toLowerCase(),true);
  return {search,next,locate,changed(set){
    for(const n of set) excerpts.delete(n);
    request();
  },destroy(){
    dead=true;
    win.clearTimeout(timer);
    observer.disconnect();theme.disconnect();
    if(pending) win.cancelAnimationFrame(pending);
  }};
}
return {paginate,layerMap};
};
