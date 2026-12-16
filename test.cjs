const assert = require("assert").strict;
const {numberSequence, branchRows, makeGraph, inScope, upLinks, atlasLayout, updateLinks, outsideLinks} = require("./src/graph");
const path = name => "Slip-box/1 Cabinet/" + name + ".md";
const file = basename => ({basename, path:path(basename)});
assert.equal(inScope("Slip-box 2/x.md", "Slip-box"), false);
assert.equal(inScope("Slip-box/1/attachments/image.md", "Slip-box"), false);
assert.equal(inScope("Slip-box/Map.excalidraw.md", "Slip-box"), false);
assert.deepEqual(upLinks(["[[A|alias]]", "[[B#heading]]", "A", null]), ["A", "B#heading"]);
assert.deepEqual(upLinks("[note](<a b>)"), ["a b"]);
function run(data) {
  return makeGraph(Object.keys(data).map(file), "Slip-box", f => ({
    frontmatter:{up:data[f.basename][0]},
    links:(data[f.basename][1] || []).map(link => ({link}))
  }), link => path(link.split("#")[0]));
}
const data = {
  "1-1 Start": [null, ["1-10 X", "1-10 X"]], "1-2 B": ["[[1-1 Start|A]]"],
  "1-2c1分支": [["[[1-2 B#Header]]", "[[1-2 B]]"]], "1-10 X": [],
  "Broken": ["[[unknown]]"], "self": ["self"]
};
const graph = run(data);
assert.equal(graph.clusters.length, 1);
assert.equal(graph.singles.length, 3);
assert.equal(graph.clusters[0].depth, 2);
assert.equal(graph.clusters[0].walk[2].code, "1-2c1");
assert.equal(graph.clusters[0].walk[2].title, "分支");
assert.equal(graph.clusters[0].root.outgoing.size, 1);
assert.equal(graph.nodes.get(path("1-10 X")).incoming.size, 1);
assert.equal(graph.nodes.get(path("Broken")).missing.length, 1);
assert.equal(graph.nodes.get(path("self")).missing.length, 1);
const joined = run({A:[], B:[], C:[["B","A"]], D:["C"], E:["C"]}).groups[0];
assert.equal(joined.cycle, false);
assert.equal(joined.extra.length, 1);
assert.equal(joined.branches, 1);
assert.equal(new Set(joined.walk).size, 5);
const loop = run({A:["B"],B:["C"],C:["A"]}).groups[0];
assert.equal(loop.cycle, true);
assert.equal(loop.walk.length, 3);
assert.equal(loop.extra.length, 1);
assert.equal(run({}).nodes.size, 0);
// A horizontal continuation at each fork, with side branches above and below.
const sketch=run({A:[],B:["A"],C:["B"],D:["C"],E:["C"],F:["B"],G:["F"],H:["F"]}).clusters[0];
const layout=branchRows(sketch);
const row=name=>layout.rows.get(sketch.walk.find(n=>n.name===name));
assert.equal(row("A"),row("D"));
assert.equal(row("F"),row("G"));
assert(row("E")<row("C") && row("F")>row("C") && row("H")>row("F"));
function checkRows(group) {
  const before=group.walk.map(n=>n.row);
  const {rows,count}=branchRows(group);
  assert.deepEqual(group.walk.map(n=>n.row),before);
  assert.equal(rows.size,group.walk.length);
  const occupied=new Set();
  for(const n of group.walk) {
    assert(rows.get(n)>=0 && rows.get(n)<count);
    occupied.add(n.depth+"/"+rows.get(n));
    if(n.tree.length) assert.equal(n.tree.filter(c=>rows.get(c)===rows.get(n)).length,1);
  }
  assert.equal(occupied.size,group.walk.length);
  for(const root of group.roots) {
    const branch=[root];
    for(const n of branch) branch.push(...n.tree);
    assert.equal(Math.max(...branch.map(n=>n.depth)),Math.max(...branch.filter(n=>rows.get(n)===rows.get(root)).map(n=>n.depth)));
  }
}
for(const group of [sketch,joined,loop,...graph.groups]) checkRows(group);
for(const fanout of [1,2,3,7,160]) {
  const tree=Object.fromEntries(Array.from({length:160},(_,i)=>["N"+i,i?["N"+Math.floor((i-1)/fanout)]:[]]));
  checkRows(run(tree).clusters[0]);
}
// ID order has its own edges and rows, even when metadata says otherwise.
const sampleBox=run({
  "1-8":[], "1-8a":["1-8"], "1-8a1":["1-8a"], "1-8a2":["1-8"],
  "1-8a10":["1-8a1"], "1-8b":["1-8"], "1-8c":["1-8"], "1-8c1":["1-8c"],
  "1-8c2":["1-8c1"], "1-8c3":["1-8c2"], "1-8d":["1-8c"], "1-6b":["1-8c"]
}).clusters[0];
const original=sampleBox.walk.map(n=>[n.code,n.row,n.depth,...n.parents]);
const projected=numberSequence(sampleBox);
const idRows=branchRows(projected);
const at=code=>projected.nodes.find(n=>n.code===code);
const sameLine=code=>projected.walk.filter(n=>idRows.rows.get(n)===idRows.rows.get(at(code))).map(n=>n.code);
assert.deepEqual(sameLine("1-8"),["1-8","1-8a","1-8b","1-8c","1-8d"]);
assert.equal(at("1-8a1").continuation,at("1-8a2"));
assert.equal(at("1-8a2").continuation,at("1-8a10"));
assert(at("1-8a1").parents.has(at("1-8a")));
assert(at("1-8c1").parents.has(at("1-8c")));
assert(at("1-6b").upOnly && at("1-6b").parents.has(at("1-8c")));
for(const id of ["1-8a1","1-8c1"]) assert(idRows.rows.get(at(id))<idRows.rows.get(at("1-8")));
assert.deepEqual(original,sampleBox.walk.map(n=>[n.code,n.row,n.depth,...n.parents]));
assert.equal(projected.walk.length,sampleBox.nodes.length);
assert.equal(numberSequence(loop),null);
const suffixRoot=numberSequence(run({"2-1a":[], "2-1a1":["2-1a"], "2-1b":["2-1a"]}).clusters[0]);
assert.equal(suffixRoot.root.continuation.code,"2-1b");
assert.equal(numberSequence(run({"1-1":[], "1-1a One":["1-1"], "1-1a Two":["1-1"]}).clusters[0]),null);
const atlas = atlasLayout(graph);
assert.equal(atlas.points.size, 6);
assert.equal(atlas.links.length, 2);
assert.equal(atlas.refs.length, 1);
assert.equal(atlasLayout(run({A:[null,["B"]], B:[null,["A"]]})).refs.length,1);
assert.equal(atlasLayout(run({A:["B",["B"]], B:[]})).refs.length,0);
const crossed=run({A:[null,["C","C"]],B:["A",["D","A"]],C:[null,["A"]],D:["C"]});
const [left,right]=crossed.groups;
const pairs=group=>[...outsideLinks(group.walk)].map(({a,b})=>a.name+b.name);
assert.deepEqual(pairs(left),["AC","BD"]);
assert.deepEqual(pairs(right),["CA","DB"]);
assert.equal(left.bridges.get(right),2);
assert.equal(right.bridges.get(left),2);
assert.equal(left.bridges.size,1);
function relink(name,links,up) {
  assert(updateLinks(crossed.nodes.get(path(name)),crossed.nodes,
    {frontmatter:{up},links:links.map(link=>({link}))},path));
}
relink("A",[]);
assert.deepEqual(pairs(left),["AC","BD"]);
assert.equal(left.bridges.get(right),2);
relink("C",[]);
assert.equal(left.bridges.get(right),1);
relink("B",["A"],"A");
assert.deepEqual(pairs(left),[]);
assert.equal(left.bridges.size+right.bridges.size,0);
relink("D",["A","A"],"C");
assert.equal(right.bridges.get(left),1);
for (const count of [0,1,2,89,401]) {
  const sample = run(Object.fromEntries(Array.from({length:count},(_,i)=>["N"+i,i?["N"+(i-1)]:[]])));
  const map = atlasLayout(sample);
  assert.equal(map.points.size, count);
  for (const p of map.points.values()) {
    assert(p.x>=54 && p.x<=map.width-54 && p.y>=18 && p.y<=map.height-47);
  }
}
const changed=run({A:[],B:["A",["C"]],C:[]});
const [a,b,c]=changed.ordered;
assert(updateLinks(b,changed.nodes,{frontmatter:{up:"A"},links:[{link:"A"}]},path));
assert(a.incoming.has(b) && !c.incoming.has(b));
assert(!updateLinks(b,changed.nodes,{frontmatter:{up:"C"}},path));
assert(b.parents.has(a) && a.children.has(b));
const shuffled=run(Object.fromEntries(Array.from({length:4200},(_,i)=>["N"+(4199-i),[]])));
assert(shuffled.groups.every((group,i)=>group.root.name==="N"+i && group.index===i && shuffled.offsets[i]===i));
assert.equal(shuffled.offsets[4200],4200);
console.log("Graph tests passed");

const {localize}=require("./src/language");
const ui=localize("zh-CN");
assert.equal(localize("zh-TW").openNote,"打开笔记");
assert.equal(localize("en").cards(1),"1 card");
assert.equal(localize("fr").cards(2),"2 cards");
const {makeBoard,saveBoard,boardName,writingFolder}=require("./src/creation");
(async()=>{
  assert.equal(boardName("1-7: 测试/文章?",ui),"1-7 测试 文章 - 创作");
  const cluster=run({A:[null,["C"]],B:["A",["C"]],C:[null,["A"]],D:["C",["B"]]}).clusters[0];
  const simple=await makeBoard(cluster);
  assert.deepEqual(simple.nodes.map(n=>n.file),[path("A"),path("B")]);
  const all=await makeBoard(cluster,outsideLinks(cluster.walk));
  assert.equal(all.nodes.length,4);
  assert.equal(all.edges.length,4);
  assert.equal(all.edges.filter(e=>e.fromEnd==="arrow").length,1);
  assert.ok(all.edges.some(e=>e.fromNode===all.nodes[3].id && e.toNode===all.nodes[1].id));
  for(const group of [joined,loop,graph.clusters[0],cluster]) {
    const {nodes,edges}=await makeBoard(group);
    assert.equal(new Set([...nodes,...edges].map(n=>n.id)).size,nodes.length+edges.length);
    assert.equal(nodes.length,group.nodes.length);
    const ids=new Map(nodes.map(n=>[n.file,n.id]));
    for(const n of group.walk) for(const p of n.parents)
      assert(edges.some(e=>e.fromNode===ids.get(p.path)&&e.toNode===ids.get(n.path)));
    for(const [i,n] of nodes.entries()) {
      assert.equal(n.type,"file");
      assert([n.x,n.y,n.width,n.height].every(Number.isInteger));
      for(const other of nodes.slice(0,i))
        assert(Math.abs(n.x-other.x)>=n.width || Math.abs(n.y-other.y)>=n.height);
    }
  }
  const files=new Map(simple.nodes.map(n=>[n.file,{}]));
  const vault={
    getAbstractFileByPath:p=>files.get(p),getFolderByPath:p=>files.get(p)?.folder,
    createFolder:async p=>files.set(p,{folder:true}),
    adapter:{exists:async p=>p.endsWith(" (2).canvas")},
    create:async (p,s)=>{assert(!files.has(p));files.set(p,s);return {path:p};}
  };
  assert.equal(writingFolder(vault,localize("en")),"Writing");
  const first=await saveBoard(vault,cluster,simple,ui);
  assert.equal(writingFolder(vault,localize("en")),"创作");
  assert.equal(first.path,"创作/A - 创作.canvas");
  assert.deepEqual(JSON.parse(files.get(first.path)),simple);
  files.set(first.path,"manual edits");
  assert.equal((await saveBoard(vault,cluster,simple,ui)).path,"创作/A - 创作 (3).canvas");
  assert.equal(files.get(first.path),"manual edits");
  files.delete(path("A"));
  await assert.rejects(saveBoard(vault,cluster,simple,ui),/已移动/);
  console.log("Canvas tests passed");
})().catch(e=>{console.error(e);process.exitCode=1;});
