// Intentional fiction. Do not accept paths or read notes for marketing images.
const {chromium}=require("playwright");
const fs=require("fs"),path=require("path"),assert=require("node:assert/strict");
const mount=require("./host.cjs");
const notes=[
  ["1-1","Where people linger","人们愿意停留的街角",null,["2-1"]],
  ["1-1a","A place to sit","坐下来的理由","1-1"],
  ["1-1a1","Moveable chairs","能移动的椅子","1-1a"],
  ["1-1a2","The sunny side","冬日向阳的一侧","1-1a"],
  ["1-1b","Slow crossings","让人从容过街","1-1"],
  ["1-1b1","Shorter crossings","缩短过街距离","1-1b"],
  ["1-1c","A view of the street","看得见街道的座位","1-1"],
  ["1-1c1","Window seats","靠窗的座位","1-1c"],
  ["2-1","Shade shapes a walk","树荫改变步行路线",null,["3-1"]],
  ["2-1a","A canopy map","树冠地图","2-1"],
  ["2-1b","Summer detours","夏天的绕行","2-1",["4-1a"]],
  ["2-1b1","Noon in July","七月的正午","2-1b"],
  ["2-1c","Cooler bus stops","更凉爽的公交站","2-1",["6-1"]],
  ["3-1","Signs of a quiet city","城市安静下来的信号",null,["5-1"]],
  ["3-1a","Pocket parks","口袋公园","3-1"],
  ["3-1b","The water garden","水声花园","3-1",["7-1"]],
  ["3-1c","A reading bench","适合读书的长椅","3-1",["1-1a"]],
  ["4-1","Paths people make","脚步走出的路",null,["6-1"]],
  ["4-1a","A worn corner","磨损的草坪边角","4-1"],
  ["4-1a1","The daily shortcut","每天的近路","4-1a"],
  ["4-1a2","Crossing the park","穿过公园","4-1a",["3-1a"]],
  ["5-1","Life after sunset","日落后的街区",null,["8-1"]],
  ["5-1a","Soft lighting","柔和的街灯","5-1"],
  ["5-1a1","Lit doorways","有灯的门廊","5-1a"],
  ["6-1","Waiting for a bus","等车的几分钟",null,["8-1"]],
  ["6-1a","A shared shelter","共用的雨棚","6-1",["7-1"]],
  ["6-1b","Time on display","到站倒计时","6-1"],
  ["7-1","Rain as a resource","留住一场雨",null,["2-1a"]],
  ["7-1a","A permeable path","透水的小径","7-1"],
  ["7-1b","The rain garden","雨水花园","7-1b0"],
  ["7-1b0","Rooftop runoff","屋檐的水流","7-1"],
  ["8-1","Street markets","早市与夜市",null,["4-1"]],
  ["8-1a","A morning ritual","清晨的习惯","8-1"],
  ["9-1","A clock on the square","广场上的钟"],
  ["9-2","Notes from a tram","电车见闻"]
];

function fixture(zh) {
  const names=new Map(notes.map(([id,en,cn])=>[id,id+" "+(zh?cn:en)]));
  const copy=zh?"广场边上有两排椅子。一排固定在地面，另一排可以移动。到了傍晚，人们把能移动的椅子转向树下，围成半圈。\n\n同一个座位，早晨能用来独自读书，傍晚又成了朋友碰面的地方。":
    "The square has two rows of chairs. One is bolted down. By dusk, the chairs in the other row have drifted into a semicircle under the trees.\n\nA seat for reading alone in the morning becomes a place to meet friends in the evening.";
  return notes.map(([id,,,parent,links=[]])=>{
    const basename=names.get(id);
    return {basename,path:"Slip-box/"+basename+".md",extension:"md",raw:id==="1-1a"?copy:basename,
      cache:{frontmatter:{up:parent?"[["+names.get(parent)+"]]":null},links:links.map(i=>({link:names.get(i)}))}};
  });
}

(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||undefined});
  try {
    for(const lang of ["en","zh"]) for(const mobile of [false,true]) {
      const zh=lang==="zh";
      const output=path.join(__dirname,"..","screenshots",lang);
      fs.mkdirSync(output,{recursive:true});
      const page=await browser.newPage({viewport:mobile?{width:450,height:800}:{width:1200,height:800},
        deviceScaleFactor:mobile?2:1,offline:true,locale:zh?"en-US":"zh-CN"});
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      await mount(page,fixture(zh),zh?"zh-CN":"en");
      await page.evaluate(()=>window.plugin.open(null,true));
      assert.equal(await page.evaluate(()=>window.focused),"current");
      const shot=async name=>{
        await page.mouse.move(1,1);
        await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
        const body=await page.locator("#view").innerText();
        assert.doesNotMatch(body,/undefined|\[object Object\]|NaN/);
        if(!zh) assert.doesNotMatch(body,/[\u4e00-\u9fff]/u);
        if(!mobile && (name==="02-branch" || name==="05-sequence")) {
          assert(await page.locator(".sc-stage").evaluate(el=>{
            const area=el.getBoundingClientRect();
            return [...el.querySelectorAll(".sc-point")].every(point=>{
              const r=point.getBoundingClientRect();
              return r.left>=area.left && r.right<=area.right && r.top>=area.top && r.bottom<=area.bottom;
            });
          }),"A diagram node extends outside the screenshot");
        }
        const file=path.join(output,(mobile?"mobile-":"")+name+".png");
        const data=await page.screenshot({path:file});
        assert(data.length<5000000);
        assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],mobile?[900,1600]:[1200,800]);
      };
      const click=s=>page.locator(s).first().click({timeout:3000});
      assert.deepEqual(await page.evaluate(()=>[window.plugin.commands[1],window.plugin.setting.getSettingDefinitions()[0].name]),
        zh?["打开全盒图谱","卡片目录"]:["Open card map","Card folder"]);
      assert.equal(await page.locator(".sc-heading").innerText(),zh?"卡片簇":"Slip-box Clusters");
      if(!mobile) {
        await click(".sc-tabs .sc-textbtn");
        await page.waitForSelector("canvas[data-clusters='8']");
        await shot("01-overview");
        await click(".sc-tabs .sc-textbtn");
        await page.evaluate(()=>document.body.className="theme-dark");
        await shot("04-map");
      }
      await click(".sc-tabs .sc-tab:nth-child(2)");
      assert.equal(await page.locator(".sc-tile").count(),8);
      await shot("03-clusters");
      await page.evaluate(()=>document.body.className="");
      await click(".sc-tile");
      await page.evaluate(()=>window.testView.focusCard(window.testView.graph.ordered.find(n=>n.code==="1-1a")));
      if(mobile) await click(".sc-detailbar .sc-mode:last-child");
      assert.equal(await page.locator(".sc-compose-main").innerText(),zh?"创作":"Compose");
      if(!mobile) {
        await click(".sc-legend .sc-modes:last-child .sc-mode:last-child");
        await click(".sc-stage .sc-zoom button:nth-child(2)");
        await shot("05-sequence");
        await click(".sc-legend .sc-modes:last-child .sc-mode:first-child");
        await click(".sc-layout button:last-child");
        await click(".sc-stage .sc-zoom button:nth-child(2)");
      }
      await shot("02-branch");
      await click(".sc-compose-main");
      assert.equal(await page.evaluate(()=>window.boards[window.opened].nodes.length),8);
      await click(".sc-compose-more");
      await page.evaluate(()=>window.menu[1].run());
      assert.equal(await page.evaluate(()=>window.boards[window.opened].nodes.length),10);
      assert.deepEqual(await page.evaluate(()=>window.notices),[]);
      assert.deepEqual(errors,[]);
      await page.evaluate(()=>window.testView.onClose());
      await page.close();
      console.log(lang,mobile?"mobile":"desktop","passed");
    }
    const legacy=await browser.newPage({offline:true});
    await mount(legacy,fixture(true),"zh-tw",true);
    await legacy.evaluate(()=>window.plugin.open(null,true));
    assert.equal(await legacy.evaluate(()=>window.focused),"legacy");
    assert.equal(await legacy.locator(".sc-heading").innerText(),"卡片簇");
    await legacy.evaluate(()=>window.testView.onClose());
    await legacy.close();
    console.log("Legacy language and tab fallback passed");
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
