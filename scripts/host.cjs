// A local, in-memory host for rendering the shipped bundle. No vault or network access.
const fs=require("fs"), path=require("path"), lucide=require("lucide");
const root=path.join(__dirname,"..");
const icons = {};
for (const name of ["x","search","refresh-cw","arrow-down-up","arrow-left","git-fork","list","maximize","minus","plus","arrow-up-right","undo-2","pen-line","chevron-down"]) {
  icons[name] = lucide[name.replace(/(^|-)(\w)/g, (_,a,b)=>b.toUpperCase())];
}

module.exports = async function mount(page,files,locale="zh",legacy=false) {
 await page.setContent('<html lang="'+locale+'"><style>body{margin:0;--font-interface:"Segoe UI","Microsoft YaHei UI",sans-serif;--font-monospace:Consolas,monospace}.theme-dark{--background-primary:#202020;--background-secondary:#292929;--text-normal:#e3e3e3;--text-accent:#b49cff;--text-muted:#adadad;--background-modifier-border:#3b3b3b}#view{height:100vh}button{white-space:nowrap}</style><div id="view"></div></html>');
 await page.addStyleTag({path:path.join(root,"styles.css")});
 await page.evaluate(async ({files,icons,locale,legacy,code})=>{
   const boards=window.boards={}, folders=new Set(), notices=window.notices=[];
   class Notice { constructor(msg){notices.push(msg);} }
   class Menu {
     constructor(){this.items=[];}
     addItem(cb) {const item={setIcon(){return this;},setTitle(s){this.title=s;return this;},onClick(fn){this.run=fn;return this;}};cb(item);this.items.push(item);}
     showAtPosition(){window.menu=this.items;}
   }
   const app = {vault:{getMarkdownFiles:()=>files,cachedRead:async f=>f.raw,on:()=>{},
     adapter:{exists:async path=>!!boards[path]},
     getAbstractFileByPath:p=>folders.has(p)||boards[p]||files.find(f=>f.path===p),
     getFolderByPath:p=>folders.has(p),
     createFolder:async p=>folders.add(p),
     create:async (path,raw)=>{
       if(boards[path]||!path.startsWith(locale.startsWith("zh")?"创作/":"Writing/")||!path.endsWith(".canvas")) throw Error("bad board path");
       boards[path]=JSON.parse(raw);return {path};
     }},
    workspace:{getLeavesOfType:()=>[{view:window.testView}],
      revealLeaf:legacy?undefined:async()=>{window.focused="current";},
      setActiveLeaf:()=>{window.focused="legacy";},
      getLeaf:mode=>({openFile:async f=>{if(mode!=="tab") throw Error("not a tab");window.opened=f.path;}})},
    metadataCache:{getFileCache:f=>f.cache, getFirstLinkpathDest:l=>files.find(f=>f.basename===l),on:()=>{}}};
   class Plugin {
     constructor(){this.app=app;this.commands=[];}
     loadData(){} registerView(id,fn){this.view=fn({});} register(){} addRibbonIcon(){} addCommand(cmd){this.commands.push(cmd.name);} registerEvent(){} addSettingTab(s){this.setting=s;}
   }
   class ItemView {constructor(){this.app=app;this.contentEl=document.querySelector("#view");}}
   function setIcon(el,name) {
     const ns="http://www.w3.org/2000/svg";
     const icon=document.createElementNS(ns,"svg"); el.append(icon);
     for(const [k,v] of Object.entries({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":2,"stroke-linecap":"round","stroke-linejoin":"round"})) icon.setAttribute(k,v);
     for(const [tag,attrs] of icons[name]){const child=document.createElementNS(ns,tag);icon.append(child);for(const k in attrs) child.setAttribute(k,attrs[k]);}
   }
   const mod = {};
   new Function("module","require",code)(mod,()=>({Plugin,ItemView,setIcon,Menu,Notice,requireApiVersion:version=>legacy?false:["1.7.2","1.8.7","1.13.0"].includes(version),getLanguage:legacy?undefined:()=>locale,moment:{locale:()=>legacy?locale:"fr"},PluginSettingTab:class{},parseLinktext:link=>({path:link.split("#")[0]})}));
   const plugin=new mod.exports();
   await plugin.onload();window.plugin=plugin;window.testView=plugin.view; await plugin.view.onOpen();
 },{files,icons,locale,legacy,code:fs.readFileSync(path.join(root,"main.js"),"utf8")});

};
