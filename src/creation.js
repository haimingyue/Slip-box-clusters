"use strict";

// Keep existing boards together after a language change.
function writingFolder(vault,ui) {
  if(!vault.getFolderByPath(ui.writing) && vault.getFolderByPath(ui.otherFolder)) return ui.otherFolder;
  return ui.writing;
}

// A file node references the original Markdown file. Positions and arrows
// belong only to this board, and are never written back to the notes.
function* boardSteps(group, references) {
  const nodes=[], edges=[], ids=new Map();
  let serial=0, tick=0;
  const id=()=>(++serial).toString(16).padStart(16,"0");
  const pitch=500, step=284;
  function place(n, column, row, outside=false) {
    const node={id:id(),type:"file",file:n.path,x:column*pitch,y:Math.round(row*step),width:400,height:224};
    if(outside) node.color="6";
    else if(n===group.root) node.color="5";
    nodes.push(node);
    ids.set(n,node);
  }
  function connect(a,b,external=false,both=false) {
    const from=ids.get(a), to=ids.get(b);
    const horizontal=from.x!==to.x;
    const forward=horizontal ? from.x<to.x : from.y<to.y;
    const sides=horizontal?["right","left"]:["bottom","top"];
    const edge={id:id(),fromNode:from.id,fromSide:sides[forward?0:1],
      toNode:to.id,toSide:sides[forward?1:0],toEnd:"arrow"};
    if(external) edge.color="6";
    if(both) edge.fromEnd="arrow";
    edges.push(edge);
  }
  for(const n of group.walk) {
    place(n,n.depth,n.row);
    if(++tick%512===0) yield;
  }
  for(const n of group.walk) {
    for(const p of n.parents) {
      connect(p,n);
      if(++tick%512===0) yield;
    }
  }
  // A separate column keeps outside material movable without grouping the
  // user's cards. A shared external note appears only once.
  if(references) {
    let row=0;
    for(const {a,b} of references) {
      if(!ids.has(b)) place(b,group.depth+1,row++,true);
      if(a.outgoing.has(b)) connect(a,b,true,b.outgoing.has(a));
      else connect(b,a,true);
      if(++tick%512===0) yield;
    }
  }
  return {nodes,edges};
}

async function makeBoard(group,references,win) {
  const steps=boardSteps(group,references);
  for(;;) {
    const until=Date.now()+8;
    do {
      const next=steps.next();
      if(next.done) return next.value;
    } while(Date.now()<until);
    if(win) await new Promise(resolve=>win.setTimeout(resolve,0));
  }
}

function boardName(name,ui) {
  const clean=Array.from(name,ch=>ch.charCodeAt(0)<32?" ":ch).join("").replace(/[\\/:*?"<>|#^[\]]/g," ").replace(/\s+/g," ").trim();
  const title=Array.from(clean).slice(0,52).join("").replace(/[. ]+$/,"");
  return (title||ui.name)+" - "+ui.writing;
}

async function saveBoard(vault, group, board, ui) {
  const folder=writingFolder(vault,ui);
  for(const node of board.nodes) {
    if(!vault.getAbstractFileByPath(node.file)) throw Error(ui.missingNote);
  }
  if(!vault.getAbstractFileByPath(folder)) {
    try { await vault.createFolder(folder); }
    catch(error) { if(!vault.getAbstractFileByPath(folder)) throw error; }
  }
  if(!vault.getFolderByPath(folder)) throw Error(ui.blocked);
  const base=folder+"/"+boardName(group.root.name,ui);
  const data=JSON.stringify(board);
  for(let i=1;;i++) {
    const path=base+(i===1?"":" ("+i+")")+".canvas";
    if(vault.getAbstractFileByPath(path) || await vault.adapter.exists(path)) continue;
    // Create only. Never modify a board that may contain manual edits.
    return vault.create(path,data);
  }
}

module.exports={makeBoard,saveBoard,boardName,writingFolder};
