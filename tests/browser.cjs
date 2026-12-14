// Test the exported copy from the installed wheel and reopen its real download.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const {execFileSync} = require("node:child_process");
const {chromium} = require("playwright-core");
const axe = require("axe-core");

async function inspect(browser, width) {
  const page = await browser.newPage({viewport: {width, height: 900}, reducedMotion: "reduce"});
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const first = await page.goto("http://127.0.0.1:4478/");
  assert.equal(first.status(), 200);
  assert.equal(await first.text(), fs.readFileSync("docs/index.html", "utf8"));
  await page.locator("#save-plan:enabled").waitFor();
  const links = await page.locator(".proof-actions a").evaluateAll(nodes =>
    nodes.map(el => [el.offsetWidth, el.offsetHeight]));
  assert.equal(links.length, 2);
  assert(links.every(([w,h]) => w >= 44 && h >= 44), JSON.stringify(links));
  await page.getByRole("link", {name: /Edit world paths/}).press("Enter");
  await page.getByRole("checkbox", {name: "Edit paths"}).press("Space");
  for (const name of ["beta","alpha"]) {
    await page.locator("#point").selectOption({label:`${name} · keyframe 1 · t=0`});
    assert.equal(await page.locator(".active-track").getAttribute("data-track"), name);
    assert.equal(await page.locator(".author-curve").last().getAttribute("data-track"), name);
  }
  const insert = page.getByRole("button", {name: "Insert keyframe at 3 s"});
  await insert.press("Enter");
  await page.locator("#point:focus").waitFor();
  assert.equal(await page.locator("#point option:checked").textContent(), "alpha · keyframe 2 · t=3");
  assert.equal(await page.locator("#point-y").inputValue(), "5/4");
  assert.equal(await page.locator("#save-plan").isEnabled(), false);
  await page.locator("#path-undo").press("Enter");
  assert.equal(await page.locator("#point option").count(), 12);
  await page.locator("#path-redo").press("Enter");
  assert.equal(await page.locator("#point option").count(), 15);
  await page.locator("#apply").press("Enter");
  await page.locator("#save-plan:enabled").waitFor();
  await page.locator("#authoring").screenshot({path:`work/screens/${width}-author.png`});
  await page.screenshot({path:`work/screens/${width}-studio.png`, fullPage:true});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  const targets = await page.locator(".handle").evaluateAll(handles =>
    handles.map(h => [h.getBoundingClientRect().width, h.getBoundingClientRect().height]));
  assert.equal(targets.length, 15);
  assert(targets.every(([w,h]) => w >= 24 && h >= 24), JSON.stringify(targets));
  await page.evaluate(axe.source);
  const violations = await page.evaluate(async () => {
    const result = await window.axe.run({runOnly: {
      type:"tag", values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"],
    }});
    return result.violations.map(v => [v.id, v.nodes.map(n => n.target)]);
  });
  assert.deepEqual(violations, []);

  if (width === 1440) {
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#save-plan").press("Enter")]);
    const path = await download.path();
    const saved = JSON.parse(fs.readFileSync(path, "utf8"));
    assert.deepEqual(saved.scene.nodes[0].keyframes[1], ["3","0","5/4"]);
    assert.equal(JSON.parse(execFileSync("python", ["-I","-m","kinetyl","verify",path])).valid, true);
    await page.reload();
    await page.locator("#save-plan:enabled").waitFor();
    assert.equal(await page.locator("#point option").count(), 12);
    await page.locator("#file").setInputFiles(path);
    await page.waitForFunction(() => document.getElementById("point").options.length === 15);
    await page.locator("#save-plan:enabled").waitFor();
    await page.locator("#aspect").selectOption("portrait");
    await page.locator("#stage.portrait").waitFor();
    await page.locator("#save-plan:enabled").waitFor();
    assert.deepEqual(JSON.parse(await page.locator("#paths").inputValue())[0].keyframes[1], ["3","0","5/4"]);
  }
  assert.deepEqual(errors, []);
  await page.close();
  console.log(`Verified ${width}px exact keyframe insertion, undo, redo, compilation and targets`);
}

(async () => {
  fs.mkdirSync("work/screens", {recursive:true});
  const browser = await chromium.launch({channel:"chrome"});
  try {
    for (const width of [320,390,768,1440]) await inspect(browser, width);
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
