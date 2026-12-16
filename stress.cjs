// Offline test of the actual bundle with synthetic Obsidian metadata.
const fs=require("fs"),path=require("path"), assert=require("node:assert/strict");
const {chromium}=require("playwright");
const read=name=>fs.readFileSync(path.join(__dirname,name),"utf8");
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME});
 try {
 for(const [count,size] of [[5000,8],[5000,250],[100000,8],[100000,100000],[100000,1],[100000,0]]) {
   const page=await browser.newPage({offline:true,viewport:{width:1497,height:958}});
   const errors=[];
   page.on("pageerror",e=>errors.push(e.message));
   await page.setContent('<style>body{margin:0;--font-interface:"Microsoft YaHei UI",sans-serif}#view{height:100vh}</style><div id="view"></div>');
   await page.addStyleTag({content:read("styles.css")});
   const metrics=await page.evaluate(async ({code,count,size})=>{
    const frame=()=>new Promise(r=>requestAnimationFrame(r));
    const name=i=>"1-"+i+" 卡片如何构成可检索的笔记序列";
    const files=Array.from({length:count},(_,i)=>({path:"Slip-box/"+name(i)+".md",basename:name(i),extension:"md",cache:{
      frontmatter:{up:size===0?(i?"[["+name(0)+"]]":null):i%size?"[["+name(i-1)+"]]":null},links:i%5===0?[{link:name((i+41)%count)}]:[]
    }}));
    const index=new Map(files.map(f=>[f.basename,f]));
    // Deterministic shuffle for a nontrivial sort.
    for(let i=count-1;i>0;i--) { const j=(i*7919+37)%(i+1);[files[i],files[j]]=[files[j],files[i]]; }
    let meta=0, reads=0;
    const app={vault:{getFolderByPath:()=>null,getMarkdownFiles:()=>files,cachedRead:async()=>{reads++;return "笔记正文预览。";},on(){}},
      workspace:{getLeavesOfType:()=>[{view}]},
      metadataCache:{getFileCache:f=>{meta++;return f.cache;},getFirstLinkpathDest:l=>index.get(l),on(){}}};
    class Plugin {
      constructor(){this.app=app;}
      loadData(){} registerView(id,fn){this.view=fn({});} register(){} addRibbonIcon(){} addCommand(){} registerEvent(){} addSettingTab(){}
    }
    class ItemView {constructor(){this.app=app;this.contentEl=document.querySelector("#view");}}
    const mod={};
    new Function("module","require",code)(mod,()=>({Plugin,ItemView,requireApiVersion:()=>true,getLanguage:()=>"zh",setIcon(){},PluginSettingTab:class{},parseLinktext:link=>({path:link})}));
    const plugin=new mod.exports();
    await plugin.onload();
    const view=plugin.view;
    const t=performance.now();
    await view.onOpen();
    await frame();await frame();
    const cold=Math.round(performance.now()-t);
    const canvas=()=>document.querySelector(".sc-canvas");
    const visible=Number(canvas().dataset.visible), nodes=document.querySelectorAll("*").length;
    if(!visible || view.graph.nodes.size!==count || view.graph.groups.length!==(size?Math.ceil(count/size):1)) throw Error("wrong count");
    if(reads) throw Error("body read on load");
    const cachedAt=performance.now();
    await view.refresh(false);await frame();await frame();
    const warm=Math.round(performance.now()-cachedAt);
    const target=index.get(name(count-1));
    const inp=document.querySelector("input");
    inp.value=target.basename;
    const startSearch=performance.now();
    inp.dispatchEvent(new Event("input"));
    inp.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter"}));
    await frame();await frame();
    if(view.atlasPath!==target.path || canvas().dataset.located!=="true") throw Error("search failed");
    const search=Math.round(performance.now()-startSearch);
    const before=meta,editStart=performance.now();
    target.cache.links=[{link:name(0)}];
    plugin.changed.add(target); plugin.update();
    const edit=+(performance.now()-editStart).toFixed(2);
    if(meta-before!==1 || !view.graph.nodes.get(target.path).outgoing.has(view.graph.nodes.get(index.get(name(0)).path))) throw Error("not incremental");
    const map=canvas();
    const bounds=map.getBoundingClientRect();
    const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
    // Actual pan handler with a synthetic pointer; no hardware pointer to capture.
    map.setPointerCapture=()=>{};
    const samples=[];
    for(let round=0;round<2;round++) {
      if(round) {
        inp.value=""; inp.dispatchEvent(new Event("input"));
        for(let j=0;j<7;j++) map.onwheel({preventDefault(){},clientX:x,clientY:y,deltaY:-1});
      }
      map.onpointerdown({clientX:x,clientY:y,pointerId:1});
      let last=await frame(),times=[];
      for(let i=0;i<40;i++){
        map.onpointermove({clientX:x+Math.sin(i*.15)*120,clientY:y+i*2});
        const now=await frame(); if(i>3) times.push(now-last);last=now;
      }
      map.onpointerup({pointerId:1});
      times.sort((a,b)=>a-b);
      samples.push({median:+times[18].toFixed(1),p95:+times[34].toFixed(1)});
    }
    view.focusCard(view.graph.nodes.get(size?target.path:index.get(name(0)).path));
    await frame();await frame();
    if(size===250) {
      if(!Number(canvas().dataset.outside)) throw Error("missing large-cluster references");
      document.querySelector(".sc-legend .sc-cross").click();
      await frame();await frame();
      if(canvas().dataset.outside!=="0") throw Error("outside toggle");
    }
    if(count===5000 && size===8) {
      target.cache.links=Array.from({length:80},(_,i)=>({link:name(i)}));
      plugin.changed.add(target);plugin.update();
      if(document.querySelectorAll(".sc-outlink").length!==24) throw Error("missing page limit");
      document.querySelector('[aria-label="下一页簇外连接"]').click();
      if(document.querySelectorAll(".sc-outlink").length!==24) throw Error("page 2 missing");
      target.cache.links=[];
      plugin.changed.add(target);plugin.update();
      if(document.querySelectorAll(".sc-outlink").length>=24) throw Error("stale links");
    }
    if(document.querySelectorAll("*").length>2500) throw Error("unbounded detail");
    view.mode="list";view.detail();
    if(document.querySelectorAll(".sc-outline .sc-row").length>80) throw Error("unbounded list");
    view.home();
    document.querySelectorAll(".sc-tab")[1].click();
    if(document.querySelectorAll(".sc-tile").length>18) throw Error("unbounded tiles");
    document.querySelectorAll(".sc-tab")[2].click();
    if(document.querySelectorAll(".sc-row").length>60) throw Error("unbounded singles");
    await view.onClose();
    return {count,size,cold,warm,search,edit,visible,nodes,reads,frameMs:samples};
   },{count,size,code:read("main.js")});
   console.log(JSON.stringify(metrics));
   assert.deepEqual(errors,[]);
   await page.close();
 }
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
