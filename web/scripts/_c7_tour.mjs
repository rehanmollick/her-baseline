import { chromium } from "@playwright/test";
const [W,H,tag]=[+process.argv[2],+process.argv[3],process.argv[4]];
const OUT="/private/tmp/claude-501/s/911288039737/scratchpad/c7";
const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:W,height:H}});
const p=await ctx.newPage(); const errs=[];
p.on("pageerror",e=>errs.push(String(e))); p.on("console",m=>m.type()==="error"&&errs.push(m.text().slice(0,200)));
const txt=async(sel,n=400)=>{const l=p.locator(sel).filter({visible:true}).first(); return ((await l.textContent({timeout:500}).catch(()=>""))||"").replace(/\s+/g," ").trim().slice(0,n)};
const vis=async id=>await p.getByTestId(id).filter({visible:true}).count()>0;
async function snap(label,shot=true){
  await p.waitForTimeout(900);
  const step=await p.getByTestId("tour").first().getAttribute("data-step").catch(()=>"-");
  const u=new URL(p.url());
  console.log(`\n[${label}] step ${step} ${u.pathname+u.search}`);
  console.log("  clock:",await txt('[data-testid="clock-time"]',60));
  console.log("  tour :",await txt('[data-testid="tour-text"]',330));
  const btns=await p.getByTestId("tour").first().locator("button").allTextContents().catch(()=>[]);
  console.log("  btns :",btns.join(" | "));
  for(const id of ["status-label","care-status","result","checkin-card","home","partner","not-acknowledged","paused-note"]){ if(await vis(id)) console.log(`  ${id}:`,await txt(`[data-testid="${id}"]`,id==="result"?700:260)); }
  // is primary content hidden behind the strip?
  if(shot) await p.screenshot({path:`${OUT}/${tag}-${label}.png`});
}
async function start(){ await p.goto("http://localhost:3000/",{waitUntil:"networkidle"}); const h=p.getByTestId("tour-start-hero").filter({visible:true}); if(await h.count()) await h.first().click(); else await p.getByTestId("tour-start").filter({visible:true}).first().click(); await p.getByTestId("tour").first().waitFor(); }
async function primary(){ // press the step's primary button, wait for plays
  if(await vis("tour-play")){ await p.getByTestId("tour-play").filter({visible:true}).first().click(); const t0=Date.now();
    while(Date.now()-t0<60000){ await p.waitForTimeout(400); const l=p.getByTestId("tour-play").filter({visible:true}); if(!(await l.count())) break; if(!(await l.first().isDisabled())) break; }
    console.log("  (play took",Date.now()-t0,"ms)"); return "play"; }
  if(await vis("tour-next")){ await p.getByTestId("tour-next").filter({visible:true}).first().click(); return "next"; }
  return "end";
}
const stepNo=async()=>+(await p.getByTestId("tour").first().getAttribute("data-step"));
const click=async id=>p.getByTestId(id).filter({visible:true}).first().click({timeout:3000}).catch(e=>console.log("  !! cannot click",id,String(e).slice(0,120)));
const scenario=process.argv[5]||"full";
if(scenario==="full"){
  await start();
  for(let guard=0;guard<40;guard++){
    const s=await stepNo(); await snap(`s${String(s).padStart(2,"0")}-before`);
    const r=await primary();
    if(r==="play"){ await snap(`s${String(s).padStart(2,"0")}-afterplay`); if(await vis("tour-next")) await click("tour-next"); else if(await vis("tour-skip")){console.log("  !! after play only Skip available"); await click("tour-skip");} }
    if(r==="end"){ break; }
  }
  await click("tour-finish-together"); await snap("finish-together");
  // run it a second time straight away
  console.log("\n===== SECOND RUN =====");
  await start();
  for(let guard=0;guard<40;guard++){
    const s=await stepNo(); await snap(`r2-s${String(s).padStart(2,"0")}-before`,[4,5,6,11,12,15].includes(s));
    const r=await primary();
    if(r==="play"){ await snap(`r2-s${String(s).padStart(2,"0")}-afterplay`,true); if(await vis("tour-next")) await click("tour-next"); else await click("tour-skip"); }
    if(r==="end") break;
  }
  await click("tour-done"); await snap("r2-done");
}
if(scenario==="break"){
  const goto=async n=>{ for(let g=0;g<30&&(await stepNo())<n;g++){ await click((await vis("tour-next"))?"tour-next":"tour-skip"); await p.waitForTimeout(700);} };
  // A: Back in the middle of a play at step 4
  await start(); await goto(4); await snap("A-s4");
  await click("tour-play"); await p.waitForTimeout(2200); await click("tour-back"); await snap("A-back-midplay");
  await click("tour-next"); await snap("A-return-s4"); await p.waitForTimeout(4000); await snap("A-return-s4-later");
  if(await vis("tour-play")){ await primary(); await snap("A-replay-s4"); }
  // B: Skip mid-play? skip is beside play
  await click("tour-exit"); await start(); await goto(4);
  await click("tour-play"); await p.waitForTimeout(1500); await click("tour-skip"); await snap("B-skip-midplay-s5"); await goto(7); await snap("B-s7");
  // go back 7 -> 4
  for(let k=0;k<3;k++){ await click("tour-back"); await p.waitForTimeout(800);} await snap("B-back-to-s4");
  if(await vis("tour-play")){ await primary(); await snap("B-s4-replayed"); }
  // C: answer by hand before pressing play
  await click("tour-exit"); await start(); await goto(4); 
  const body=await p.locator("body").innerText(); 
  const cands=["checkin-start","start-checkin","checkin-card"]; for(const c of cands){ if(await vis(c)){ await click(c); console.log("  hand-clicked",c); break; } }
  await p.waitForTimeout(600);
  // answer two questions by hand: find buttons Yes/No
  for(let k=0;k<2;k++){ const y=p.getByRole("button",{name:/^Yes/}).filter({visible:true}); if(await y.count()){ await y.first().click(); await p.waitForTimeout(500);} }
  await snap("C-hand-answered-2");
  await primary(); await snap("C-after-play");
  // full run then back from 7 to 4 after a complete play
  await click("tour-exit"); await start(); await goto(4); await primary(); await goto(7); await snap("D-s7");
  for(let k=0;k<3;k++){ await click("tour-back"); await p.waitForTimeout(900);} await snap("D-back-to-s4-afterfullplay");
  await goto(6); await snap("D-s6-again");
  // E: exit mid-tour at step 12, look at ward + S-02 phone, restart
  await goto(11); await primary(); await goto(12); await primary(); await snap("E-s12-acked");
  await click("tour-exit"); await p.goto("http://localhost:3000/mother?patient=S-02",{waitUntil:"networkidle"}); await snap("E-exit-phone-S02");
  await start(); await goto(11); await snap("E-restart-s11"); await goto(12); await snap("E-restart-s12");
  // F: reload mid step 4 play
  await click("tour-exit"); await start(); await goto(4); await click("tour-play"); await p.waitForTimeout(2000); await p.reload({waitUntil:"networkidle"}); await snap("F-reload-midplay");
}
console.log(errs.length?"ERRORS\n"+[...new Set(errs)].join("\n"):"no errors"); await b.close();
