"use strict";
/* Forge 角色参考站 — 纯静态前端，数据契约见 data/*.json */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const BATCH = 60;

const state = {
tab: "poses",
sfw: localStorage.getItem("poseStudio.sfw")!== "off",
data: { poses: [], costumes: [], portraits: [], meta: null},
pose: { q: "", system: "", category: "", mode: "group", layer: "white", shown: 0, list: []},
costume: { q: "", source: "", category: "", tag: "", shown: 0, list: []},
portrait: { q: "", zone: "", hairLen: "", flag: "all", shown: 0, list: []},
compose: { portrait: null, costume: null, pose: null, poseLayer: "white", extras: []},
lb: { items: [], idx: 0, kind: ""},
};

const STYLES = {
photo: { zh: "写实人像写真，真实摄影光线，皮肤细腻纹理与自然光泽，85mm 镜头浅景深", en: "photorealistic portrait photography, real photographic lighting, fine skin texture with natural sheen, 85mm lens, shallow depth of field"},
magazine: { zh: "日韩杂志大片风，干净明亮的影棚光，清透妆面，时尚编辑构图", en: "Japanese-Korean fashion magazine editorial style, clean bright studio lighting, fresh translucent makeup, editorial composition"},
film: { zh: "复古胶片风，胶片颗粒与柔和高光滚降，暖色调，怀旧氛围", en: "vintage film photography, film grain, soft highlight rolloff, warm nostalgic tones"},
anime: { zh: "二次元插画风，赛璐璐上色，清晰线条，两段阴影，明亮色彩", en: "anime illustration style, cel shading, clean line art, two-tone shadows, vivid colors"},
render3d: { zh: "3D 渲染风，次表面散射皮肤，物理正确的材质与光影，高精度模型", en: "3D render style, subsurface scattering skin, physically based materials and lighting, high-detail model"},
sheet: { zh: "角色设定集，正面全身站姿，干净背景，服装细节清晰可读", en: "character design sheet, full-body front view, clean background, clearly readable outfit details"},
cinematic:{ zh: "电影剧照风，叙事性布光，冷暖对比，宽银幕构图，氛围感强", en: "cinematic film still, narrative lighting, warm-cool contrast, widescreen composition, strong atmosphere"},
watercolor:{ zh: "水彩手绘风，纸纹质感，柔和晕染，留白构图", en: "watercolor illustration, paper texture, soft color bleeds, airy negative-space composition"},
};

/* CDN 回退：jsDelivr 拦截集合动态变化，图片加载失败时切 raw 直连重试一次 */
const CDN_A = "https://cdn.jsdelivr.net/gh/anhao/ai-pose-gallery-zh@main/";
const CDN_B = "https://raw.githubusercontent.com/anhao/ai-pose-gallery-zh/main/";
function cdnFallback(url) { return typeof url === "string" && url.startsWith(CDN_A) ? CDN_B + url.slice(CDN_A.length) : null; }
document.addEventListener("error", e => {
const t = e.target;
if (t && t.tagName === "IMG" && !t.dataset.cdnRetry) {
const fb = cdnFallback(t.src);
if (fb) { t.dataset.cdnRetry = "1"; t.src = fb; }
}
}, true);

/* ---------- 工具 ---------- */
function toast(msg) {
const t = $("#toast");
t.textContent = msg; t.hidden = false;
clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true;}, 2200);
}
function debounce(fn, ms) { let h; return (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms);};}
function esc(s) { return String(s == null? "": s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));}
function uniq(arr) { return Array.from(new Set(arr.filter(v => v!= null && v!== "")));}
function matchQ(item, q) {
if (!q) return true;
const hay = (item.search || "") + " " + Object.values(item).filter(v => typeof v === "string").join(" ");
return q.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay.toLowerCase().includes(w));
}
async function copyText(text, okMsg) {
try { await navigator.clipboard.writeText(text); toast(okMsg || "已复制到剪贴板");}
catch (e) {
const ta = document.createElement("textarea");
ta.value = text; document.body.appendChild(ta); ta.select();
document.execCommand("copy"); ta.remove(); toast(okMsg || "已复制到剪贴板");
}
}
function download(url, name) {
const a = document.createElement("a");
a.href = url; a.download = name || ""; a.target = "_blank"; a.rel = "noopener";
document.body.appendChild(a); a.click(); a.remove();
}

/* ---------- 数据加载 ---------- */
async function loadJSON(path, fallback) {
try { const r = await fetch(path); if (!r.ok) throw new Error(r.status); return await r.json();}
catch (e) { console.warn("数据加载失败", path, e); return fallback;}
}
/* 字段归一化：真实数据用中文键名 + 字符串布尔，统一映射为契约字段 */
function toBool(v) { return v === true || v === "True" || v === "true" || v === 1; }
function toTags(v) {
if (Array.isArray(v)) return v;
if (typeof v !== "string") return [];
const t = v.trim();
if (t.startsWith("[")) { try { return JSON.parse(t.replace(/'/g, '"')); } catch (e) { /* fallthrough */ } }
return t.split(/[、,/，\s]+/).filter(Boolean);
}
function expandUrl(v) { return typeof v === "string" && v && !v.startsWith("http") ? CDN_A + v : v; }
function normalize(raw) {
const poses = (raw.poses || []).map(p => {
const o = {
id: p.id, system: p.system ?? p["体系"], poseNo: p.poseNo ?? p["姿势编号"],
category: p.category ?? p["分类"], name: p.name ?? p["姿势名称"], angle: p.angle ?? p["角度"],
thumb: expandUrl(p.thumb), full: expandUrl(p.full),
depthThumb: expandUrl(p.depthThumb ?? p.depth_thumb), depthFull: expandUrl(p.depthFull ?? p.depth_full),
sfw: toBool(p.sfw),
};
o.search = p.search || [o.id, o.system, o.category, o.name, o.angle].join(" ");
return o;
});
const costumes = (raw.costumes || []).map(c => {
const o = {
id: c.id, source: c.source ?? c["来源"], category: c.category ?? c["分类"],
name: c.name ?? c["名称"], tags: toTags(c.tags ?? c["标签"]),
enKeywords: c.enKeywords ?? c.en_keywords, thumb: expandUrl(c.thumb), full: expandUrl(c.full),
sfw: toBool(c.sfw),
};
o.search = c.search || [o.id, o.source, o.category, o.name, o.tags.join(" "), o.enKeywords].join(" ");
return o;
});
const portraits = (raw.portraits || []).map(p => {
const o = {
id: p.id, zone: p.zone ?? p["分区"], hairLen: p.hairLen ?? p["发长"],
hairStyle: p.hairStyle ?? p["发型"], title: p.title ?? p["标题"],
featured: toBool(p.featured ?? p["精选"]), hot: toBool(p.hot ?? p["热门"]),
thumb: expandUrl(p.thumb), full: expandUrl(p.full),
};
o.search = p.search || [o.id, o.zone, o.hairLen, o.hairStyle, o.title].join(" ");
return o;
});
return { poses, costumes, portraits, meta: raw.meta };
}
async function loadData() {
/* 渐进加载：先姿势库+元数据渲染首屏，服装/人像后台续载，避免手机上长时间空白 */
const [poses, meta] = await Promise.all([
loadJSON("data/poses.json", []), loadJSON("data/meta.json", null),
]);
state.data = normalize({ poses, costumes: [], portraits: [], meta });
const attr = meta && (meta.attribution || meta["署名"]);
if (typeof attr === "string") $("#attribution").textContent = attr;
}
async function loadRest() {
const [costumes, portraits] = await Promise.all([
loadJSON("data/costumes.json", []), loadJSON("data/portraits.json", []),
]);
const n = normalize({ poses: [], costumes, portraits, meta: null });
state.data.costumes = n.costumes; state.data.portraits = n.portraits;
}

/* ---------- 筛选芯片 ---------- */
function renderChips(el, values, current, onPick, counts) {
el.innerHTML = "";
const mk = (val, label) => {
const b = document.createElement("button");
b.className = "chip" + (current === val? " on": "");
b.innerHTML = esc(label) + (counts && counts[val]!= null? `<span class="n">${counts[val]}</span>`: "");
b.addEventListener("click", () => onPick(val));
el.appendChild(b);
};
mk("", "全部");
values.forEach(v => mk(v, v));
}
function countBy(items, key) {
const c = {}; items.forEach(i => { const v = i[key]; if (v!= null && v!== "") c[v] = (c[v] || 0) + 1;}); return c;
}
function sfwFilter(items) { return state.sfw? items.filter(i => i.sfw!== false): items;}

/* ---------- 姿势库 ---------- */
function poseGroups() {
const map = new Map();
sfwFilter(state.data.poses).forEach(p => {
const key = (p.system || "") + "|" + (p.poseNo == null? p.id: p.poseNo);
if (!map.has(key)) map.set(key, []);
map.get(key).push(p);
});
map.forEach(g => g.sort((a, b) => String(a.angle || "").localeCompare(String(b.angle || ""), "zh")));
return map;
}
function filteredPoses() {
const s = state.pose;
let items = sfwFilter(state.data.poses);
if (s.system) items = items.filter(p => p.system === s.system);
if (s.category) items = items.filter(p => p.category === s.category);
if (s.q) items = items.filter(p => matchQ(p, s.q));
if (s.mode === "group") {
const map = new Map();
items.forEach(p => {
const key = (p.system || "") + "|" + (p.poseNo == null? p.id: p.poseNo);
if (!map.has(key)) map.set(key, []);
map.get(key).push(p);
});
map.forEach(g => g.sort((a, b) => String(a.angle || "").localeCompare(String(b.angle || ""), "zh")));
return Array.from(map.values()).map(g => ({ group: g, head: g[0]}));
}
return items.map(p => ({ group: [p], head: p}));
}
function poseImg(p, layer) { return layer === "depth"? (p.depthThumb || p.thumb): p.thumb;}
function poseCard(entry) {
const g = entry.group, head = entry.head;
const card = document.createElement("article"); card.className = "card";
let cur = 0;
card.innerHTML = `
<div class="card-img"><img loading="lazy" alt="${esc(head.name || "")}">
<span class="tag">${esc(head.system || "")} #${esc(head.poseNo == null? "": head.poseNo)}</span></div>
<div class="card-body">
<div class="card-title">${esc(head.name || "未命名姿势")}</div>
<div class="card-meta">${esc(head.category || "")} · <span class="angle-label"></span></div>
${g.length > 1? `<div class="angles">${g.map((p, i) => `<button class="anglebtn${i === 0? " on": ""}" data-i="${i}">${esc(p.angle || ("视角" + (i + 1)))}</button>`).join("")}</div>`: ""}
<div class="card-actions"><button class="btn add">加入合成台</button></div>
</div>`;
const img = $("img", card), alabel = $(".angle-label", card);
const paint = () => {
img.src = poseImg(g[cur], state.pose.layer);
alabel.textContent = g[cur].angle || "";
$$(".anglebtn", card).forEach((b, i) => b.classList.toggle("on", i === cur));
};
$$(".anglebtn", card).forEach(b => b.addEventListener("click", () => { cur = +b.dataset.i; paint();}));
$(".card-img", card).addEventListener("click", () => openLightbox("pose", state.pose.list.flatMap(e => e.group), g[cur]));
$(".btn.add", card).addEventListener("click", ev => { addToCompose("pose", g[cur]); markAdded(ev.currentTarget);});
card._paint = paint; paint();
return card;
}
function renderPoses(reset) {
const s = state.pose;
if (reset) { s.list = filteredPoses(); s.shown = 0; $("#poseGrid").innerHTML = "";}
const grid = $("#poseGrid");
const slice = s.list.slice(s.shown, s.shown + BATCH);
slice.forEach(e => grid.appendChild(poseCard(e)));
s.shown += slice.length;
const totalImgs = s.list.reduce((n, e) => n + e.group.length, 0);
$("#poseCount").textContent = s.mode === "group"
? `共 ${s.list.length} 个姿势编号 · ${totalImgs} 张图，已显示 ${Math.min(s.shown, s.list.length)} 组`
: `共 ${s.list.length} 张，已显示 ${s.shown} 张`;
$("#poseEmpty").hidden = s.list.length > 0;
}
function refreshPoseFilters() {
const items = sfwFilter(state.data.poses);
renderChips($("#poseSystems"), uniq(items.map(p => p.system)), state.pose.system,
v => { state.pose.system = v; refreshPoseFilters(); renderPoses(true); syncHash();}, countBy(items, "system"));
const scoped = state.pose.system? items.filter(p => p.system === state.pose.system): items;
renderChips($("#poseCategories"), uniq(scoped.map(p => p.category)), state.pose.category,
v => { state.pose.category = v; refreshPoseFilters(); renderPoses(true); syncHash();}, countBy(scoped, "category"));
}

/* ---------- 服装库 ---------- */
function filteredCostumes() {
const s = state.costume;
let items = sfwFilter(state.data.costumes);
if (s.source) items = items.filter(c => c.source === s.source);
if (s.category) items = items.filter(c => c.category === s.category);
if (s.tag) items = items.filter(c => (c.tags || []).includes(s.tag));
if (s.q) items = items.filter(c => matchQ(c, s.q) || (c.enKeywords || "").toLowerCase().includes(s.q.toLowerCase()));
return items;
}
function costumeCard(c) {
const card = document.createElement("article"); card.className = "card";
card.innerHTML = `
<div class="card-img"><img loading="lazy" src="${esc(c.thumb)}" alt="${esc(c.name || "")}">
<span class="tag">${esc(c.source || "")}</span></div>
<div class="card-body">
<div class="card-title">${esc(c.name || "未命名服装")}</div>
<div class="card-meta">${esc(c.category || "")}${(c.tags || []).length? " · " + esc(c.tags.slice(0, 4).join(" / ")): ""}</div>
${c.enKeywords? `<div class="enkw"><code>${esc(c.enKeywords)}</code><button class="mini">复制</button></div>`: ""}
<div class="card-actions"><button class="btn add">加入合成台</button></div>
</div>`;
$(".card-img", card).addEventListener("click", () => openLightbox("costume", state.costume.list, c));
const cp = $(".enkw.mini", card);
if (cp) cp.addEventListener("click", () => copyText(c.enKeywords, "英文关键词已复制"));
$(".btn.add", card).addEventListener("click", ev => { addToCompose("costume", c); markAdded(ev.currentTarget);});
return card;
}
function renderCostumes(reset) {
const s = state.costume;
if (reset) { s.list = filteredCostumes(); s.shown = 0; $("#costumeGrid").innerHTML = "";}
const slice = s.list.slice(s.shown, s.shown + BATCH);
slice.forEach(c => $("#costumeGrid").appendChild(costumeCard(c)));
s.shown += slice.length;
$("#costumeCount").textContent = `共 ${s.list.length} 件，已显示 ${s.shown} 件`;
$("#costumeEmpty").hidden = s.list.length > 0;
}
function refreshCostumeFilters() {
const items = sfwFilter(state.data.costumes);
renderChips($("#costumeSources"), uniq(items.map(c => c.source)), state.costume.source,
v => { state.costume.source = v; refreshCostumeFilters(); renderCostumes(true); syncHash();}, countBy(items, "source"));
const scoped = state.costume.source? items.filter(c => c.source === state.costume.source): items;
renderChips($("#costumeCategories"), uniq(scoped.map(c => c.category)), state.costume.category,
v => { state.costume.category = v; refreshCostumeFilters(); renderCostumes(true); syncHash();}, countBy(scoped, "category"));
const tagCounts = {}; items.forEach(c => (c.tags || []).forEach(t => { tagCounts[t] = (tagCounts[t] || 0) + 1;}));
const topTags = Object.keys(tagCounts).sort((a, b) => tagCounts[b] - tagCounts[a]).slice(0, 24);
renderChips($("#costumeTags"), topTags, state.costume.tag,
v => { state.costume.tag = v; refreshCostumeFilters(); renderCostumes(true); syncHash();}, tagCounts);
}

/* ---------- 人像库 ---------- */
function filteredPortraits() {
const s = state.portrait;
let items = state.data.portraits.slice();
if (s.zone) items = items.filter(p => p.zone === s.zone);
if (s.hairLen) items = items.filter(p => p.hairLen === s.hairLen);
if (s.flag === "featured") items = items.filter(p => p.featured);
if (s.flag === "hot") items = items.filter(p => p.hot);
if (s.q) items = items.filter(p => matchQ(p, s.q));
return items;
}
function portraitCard(p) {
const card = document.createElement("article"); card.className = "card";
card.innerHTML = `
<div class="card-img"><img loading="lazy" src="${esc(p.thumb)}" alt="${esc(p.title || "")}">
${p.featured? `<span class="tag">精选</span>`: p.hot? `<span class="tag hot">热门</span>`: ""}</div>
<div class="card-body">
<div class="card-title">${esc(p.title || "未命名人像")}</div>
<div class="card-meta">${esc(p.zone || "")} · ${esc(p.hairLen || "")} · ${esc(p.hairStyle || "")}</div>
<div class="card-actions"><button class="btn add">加入合成台</button></div>
</div>`;
$(".card-img", card).addEventListener("click", () => openLightbox("portrait", state.portrait.list, p));
$(".btn.add", card).addEventListener("click", ev => { addToCompose("portrait", p); markAdded(ev.currentTarget);});
return card;
}
function renderPortraits(reset) {
const s = state.portrait;
if (reset) { s.list = filteredPortraits(); s.shown = 0; $("#portraitGrid").innerHTML = "";}
const slice = s.list.slice(s.shown, s.shown + BATCH);
slice.forEach(p => $("#portraitGrid").appendChild(portraitCard(p)));
s.shown += slice.length;
$("#portraitCount").textContent = `共 ${s.list.length} 张，已显示 ${s.shown} 张`;
$("#portraitEmpty").hidden = s.list.length > 0;
}
function refreshPortraitFilters() {
const items = state.data.portraits;
renderChips($("#portraitZones"), uniq(items.map(p => p.zone)), state.portrait.zone,
v => { state.portrait.zone = v; refreshPortraitFilters(); renderPortraits(true); syncHash();}, countBy(items, "zone"));
renderChips($("#portraitHairLens"), uniq(items.map(p => p.hairLen)), state.portrait.hairLen,
v => { state.portrait.hairLen = v; refreshPortraitFilters(); renderPortraits(true); syncHash();}, countBy(items, "hairLen"));
}

/* ---------- 灯箱 ---------- */
function lbDescribe(kind, item) {
if (kind === "pose") return {
title: `${item.name || "姿势"}（${item.system || ""} #${item.poseNo == null? "": item.poseNo}）`,
meta: `${item.category || ""} · ${item.angle || ""}`,
img: state.pose.layer === "depth"? (item.depthFull || item.full): item.full,
actions: [
{ label: "下载原图", fn: () => download(item.full, `pose-${item.id}.jpg`)},
{ label: "下载深度图", fn: () => download(item.depthFull || item.full, `pose-${item.id}-depth.jpg`)},
{ label: "加入合成台", primary: true, fn: () => addToCompose("pose", item)},
],
};
if (kind === "costume") return {
title: item.name || "服装",
meta: `${item.source || ""} · ${item.category || ""}${(item.tags || []).length? " · " + item.tags.join(" / "): ""}${item.enKeywords? " · " + item.enKeywords: ""}`,
img: item.full,
actions: [
{ label: "下载原图", fn: () => download(item.full, `costume-${item.id}.jpg`)},
...(item.enKeywords? [{ label: "复制英文关键词", fn: () => copyText(item.enKeywords, "英文关键词已复制")}]: []),
{ label: "加入合成台", primary: true, fn: () => addToCompose("costume", item)},
],
};
return {
title: item.title || "人像",
meta: `${item.zone || ""} · ${item.hairLen || ""} · ${item.hairStyle || ""}${item.featured? " · 精选": ""}${item.hot? " · 热门": ""}`,
img: item.full,
actions: [
{ label: "下载原图", fn: () => download(item.full, `portrait-${item.id}.jpg`)},
{ label: "加入合成台", primary: true, fn: () => addToCompose("portrait", item)},
],
};
}
function openLightbox(kind, items, current) {
state.lb = { kind, items, idx: Math.max(0, items.indexOf(current))};
$("#lightbox").hidden = false;
document.body.style.overflow = "hidden";
paintLightbox();
}
function paintLightbox() {
const { kind, items, idx} = state.lb;
const item = items[idx]; if (!item) return;
const d = lbDescribe(kind, item);
const img = $("#lbImg"); img.src = d.img; img.alt = d.title;
$("#lbTitle").textContent = d.title;
$("#lbMeta").textContent = d.meta + `（${idx + 1} / ${items.length}）`;
const box = $("#lbActions"); box.innerHTML = "";
d.actions.forEach(a => {
const b = document.createElement("button");
b.className = "btn" + (a.primary? " primary": " ghost");
b.textContent = a.label;
b.addEventListener("click", a.fn);
box.appendChild(b);
});
}
function closeLightbox() { $("#lightbox").hidden = true; document.body.style.overflow = "";}
function lbStep(d) {
const n = state.lb.items.length; if (!n) return;
state.lb.idx = (state.lb.idx + d + n) % n; paintLightbox();
}

/* ---------- 合成台 ---------- */
function markAdded(btn) {
const old = btn.textContent;
btn.textContent = "已加入 ✓"; btn.classList.add("added");
setTimeout(() => { btn.textContent = old; btn.classList.remove("added");}, 1600);
}
function composeCount() {
const c = state.compose;
return [c.portrait, c.costume, c.pose].filter(Boolean).length + c.extras.length;
}
function addToCompose(kind, item) {
state.compose[kind] = item;
paintCompose();
toast("已加入合成台：" + (item.name || item.title || kind));
}
function slotImg(kind) {
const c = state.compose;
if (kind === "portrait" && c.portrait) return c.portrait.full;
if (kind === "costume" && c.costume) return c.costume.full;
if (kind === "pose" && c.pose) return c.poseLayer === "depth"? (c.pose.depthFull || c.pose.full): c.pose.full;
return null;
}
function paintCompose() {
const c = state.compose;
const set = (el, nameEl, kind, name) => {
const url = slotImg(kind);
el.innerHTML = url? `<img src="${esc(url)}" alt="">`: `<span class="slot-hint">${el.dataset.hint || ""}</span>`;
if (!url &&!el.dataset.hint) el.dataset.hint = el.textContent;
nameEl.textContent = name || "";
};
set($("#slotPortrait"), $("#slotPortraitName"), "portrait", c.portrait? `${c.portrait.title || ""} · ${c.portrait.hairStyle || ""}`: "");
set($("#slotCostume"), $("#slotCostumeName"), "costume", c.costume? `${c.costume.name || ""} · ${c.costume.category || ""}`: "");
set($("#slotPose"), $("#slotPoseName"), "pose", c.pose? `${c.pose.name || ""} · ${c.pose.angle || ""}（${c.pose.system || ""} #${c.pose.poseNo == null? "": c.pose.poseNo}）`: "");
const badge = $("#composeBadge");
badge.hidden = composeCount() === 0; badge.textContent = composeCount();
buildPrompts();
drawCollage();
}
/* ---------- 提示词忠实导出：词表翻译 + 结构保留 ----------
   源数据只有名称/标签、没有原文提示词；导出必须把名称拆开逐项翻译、
   保留分类与编号，英文版不许留中文给生成器猜。 */
const GLOSS = [
["中长狼尾","medium wolf-tail"],["狼尾","wolf-tail"],["中长发","medium-long hair"],["中发","medium-length hair"],
["长发","long hair"],["短发","short hair"],["波波头","bob cut"],["两用刘海","two-way bangs"],["八字刘海","curtain bangs"],
["空气刘海","wispy air bangs"],["齐刘海","blunt bangs"],["斜刘海","side-swept bangs"],["刘海","bangs"],
["单卷","single-curl"],["卷发","curly hair"],["直发","straight hair"],["层次","layered"],["碎发","textured ends"],
["挑染","highlighted"],["一刀切","blunt one-length cut"],["蘑菇头","mushroom cut"],["黑发","black hair"],
["侧卧","lying on her side"],["趴卧","lying prone"],["仰卧","lying on her back"],["上腿高抬","upper leg raised high"],
["高抬","raised high"],["抬腿","leg raised"],["握踝","holding her ankle"],["双手自下托起","both hands cupped underneath, lifting from below"],
["托起","lifting from below"],["双手","both hands"],["单手","one hand"],["站姿","standing"],["坐姿","sitting"],
["跪立","kneeling"],["蹲姿","squatting"],["前倾","leaning forward"],["后仰","leaning back"],["扭身","torso twisted"],
["侧坐","side-sitting"],["回头","looking back over her shoulder"],["托腮","chin resting on hand"],["抱膝","hugging her knees"],
["交叉腿","legs crossed"],["翘腿","legs crossed at the knee"],["伸懒腰","stretching"],["侧面","side profile"],
["正面","front view"],["斜侧","three-quarter view"],["俯视","high angle"],["仰视","low angle"],
["绿色","green"],["薄荷绿","mint green"],["象牙白","ivory"],["米色","beige"],["黑色","black"],["白色","white"],
["红色","red"],["粉色","pink"],["蓝色","blue"],["黄色","yellow"],["棕色","brown"],["灰色","grey"],["紫色","purple"],
["针织开衫","knit cardigan"],["开衫","cardigan"],["蕾丝吊带衫","lace camisole"],["吊带衫","camisole"],["吊带","camisole"],
["百褶中长半身裙","pleated midi skirt"],["百褶裙","pleated skirt"],["半身裙","skirt"],["连衣裙","dress"],
["短裤","shorts"],["长裤","trousers"],["牛仔裤","jeans"],["连裤袜","tights"],["长筒丝袜","thigh-high stockings"],
["丝袜","stockings"],["短袜","ankle socks"],["配饰","accessories"],["包","bag"],["鞋","shoes"],["靴","boots"],
["针织衫","knit top"],["毛衣","sweater"],["衬衫","shirt"],["外套","coat"],["大衣","overcoat"],["上衣","top"],
["春季穿搭","spring outfit"],["夏季穿搭","summer outfit"],["秋季穿搭","autumn outfit"],["冬季穿搭","winter outfit"],
];
function glossEn(zh) {
  if (!zh) return "";
  let s = String(zh); const out = [];
  while (s.length) {
    const hit = GLOSS.find(([k]) => s.startsWith(k));
    if (hit) { out.push(hit[1]); s = s.slice(hit[0].length); }
    else if ("・·、，,（）() ".includes(s[0])) { s = s.slice(1); }
    else { let j = 1;
      while (j < s.length && !GLOSS.some(([k]) => s.startsWith(k, j)) && !"・·、，,（）() ".includes(s[j])) j++;
      out.push(s.slice(0, j)); s = s.slice(j); }
  }
  return out.join(" ").replace(/\s+/g, " ").trim();
}
function costumeItems(c) { return (c.name || "").split("・").map(x => x.trim()).filter(Boolean); }
function costumeEn(c) {
  const items = costumeItems(c);
  const en = items.map(glossEn).filter(Boolean);
  const zh = items.join(" ");
  if (!/衫|衣|外套|大衣|毛衣|衬衫|连衣裙|吊带/.test(zh)) en.push("a plain fitted top in a matching tone (top not specified in the reference)");
  if (!/裙|裤/.test(zh)) en.push("plain matching bottoms (bottom not specified in the reference)");
  return en.join(", ");
}
function portraitZh(p) {
  const len = p.hairLen || "", style = p.hairStyle || "";
  if (!style) return len;
  if (!len || style.includes(len)) return style;
  return len + "・" + style;
}
function portraitEn(p) { return glossEn(portraitZh(p)); }
function poseFraming(p) {
  const upper = /上半身|贴脸/.test(p.system || "") || /贴脸/.test(p.category || "");
  return upper
    ? { zh: "中近景（腰部以上入画，与姿势参考的取景一致）", en: "medium close shot, waist-up framing matching the pose reference", negZh: "无全身远景", negEn: "no distant full-body framing" }
    : { zh: "中景全身，头顶到脚尖完整入画、整套服装都在画面内", en: "medium full-body shot, head to toe fully in frame with the entire outfit visible", negZh: "无近景特写、无腰部以上裁切、无腿脚出画", negEn: "no close-up, no waist-up crop, no legs or feet out of frame" };
}
function refLine() {
  const c = state.compose, parts = [];
  if (c.pose) parts.push(`姿势 ${c.pose.system || ""} #${c.pose.poseNo ?? ""}「${c.pose.name || ""}」${c.pose.angle || ""}`);
  if (c.costume) parts.push(`服装 ${c.costume.id || ""}「${c.costume.name || ""}」`);
  if (c.portrait) parts.push(`人像 ${c.portrait.id || ""}「${c.portrait.title || ""}」`);
  return parts.length ? `参考编号：${parts.join("；")}。生成时请把合成台拼图/参考图一并附上，姿势与服装细节以参考图为准，文字只作辅助。` : "";
}
function buildPrompts() {
const c = state.compose, st = STYLES[$("#stylePreset").value] || STYLES.photo;
const pZh = [], pEn = [];
if (c.portrait) {
pZh.push(`人物参考：${portraitZh(c.portrait)}，面部特征与发型照参考图`);
pEn.push(`character reference: ${portraitEn(c.portrait)}, face and hairstyle following the reference image`);
}
if (c.costume) {
pZh.push(`服装逐件：${costumeItems(c.costume).join("、")}（${c.costume.category || ""}），版型与细节照服装参考图`);
pEn.push(`outfit, item by item: ${costumeEn(c.costume)}, cut and details following the costume reference`);
}
if (c.pose) {
pZh.push(`姿势：${c.pose.name || ""}（${c.pose.category || ""}，${c.pose.angle || ""}视角），身体姿态与重心照姿势参考图（${c.pose.system || ""} #${c.pose.poseNo == null? "": c.pose.poseNo}）`);
pEn.push(`pose: ${glossEn(c.pose.name)} (${glossEn(c.pose.angle)}), body posture and weight distribution following the pose reference (${c.pose.system || ""} #${c.pose.poseNo == null? "": c.pose.poseNo})`);
}
if (!pZh.length) { pZh.push("（先从三库加入人像、服装、姿势，这里会自动组装提示词）"); pEn.push("(Add a portrait, costume and pose from the libraries; the prompt assembles here.)");}
const fr = c.pose ? poseFraming(c.pose) : { zh: "全身构图", en: "full-body composition" };
$("#promptZh").value = pZh.join("；") + "。画风：" + st.zh + "。" + fr.zh + "，人物居中，背景干净，高清细节。";
$("#promptEn").value = pEn.join("; ") + ". Style: " + st.en + ". " + fr.en + ", subject centered, clean background, high detail.";
}
function buildStoryboard() {
const c = state.compose, st = STYLES[$("#stylePreset").value] || STYLES.photo;
const fr = c.pose ? poseFraming(c.pose) : { zh: "中景全身", en: "medium full-body shot", negZh: "", negEn: "" };
const poseZh = c.pose? `${c.pose.name || ""}（${c.pose.category || ""}，${c.pose.angle || ""}视角）`: "（未选姿势）";
const poseEn = c.pose? `${glossEn(c.pose.name)} (${glossEn(c.pose.angle)})`: "(no pose selected)";
const costZh = c.costume? `${costumeItems(c.costume).join("、")}（${c.costume.category || ""}）`: "（未选服装）";
const costEn = c.costume? costumeEn(c.costume): "(no costume selected)";
const portZh = c.portrait? portraitZh(c.portrait): "（未选人像）";
const portEn = c.portrait? portraitEn(c.portrait): "(no portrait selected)";
return [
"PromptForge 分镜提示词（中文）",
`镜头：${fr.zh}，固定机位轻微呼吸感浮动。人物：${portZh}，妆面干净完整、肤色全程稳定。服装逐件：${costZh}，衣料褶皱随动作自然变化。动作：以${poseZh}为起始姿态并保持该姿态，动作带重量与惯性，转头按眼球→眼皮→头→肩颈→发丝滞后的生理顺序，空气静止、头发只随头部运动。光线：主光方向明确，皮肤细腻纹理与自然光泽明暗。画风：${st.zh}。时长约 10 秒，一镜到底，结尾留白定格。负面约束：${fr.negZh ? fr.negZh + "、" : ""}无多余手指、无面部漂移、无肤色变色、无可读文字、无水印。`,
"",
"[PromptForge Storyboard Prompt · English]",
`Shot: ${fr.en}, locked camera with subtle breath-like float. Character: ${portEn}, clean polished makeup, skin tone stable throughout. Outfit, item by item: ${costEn}; fabric folds reacting naturally to movement. Action: starts in and holds the ${poseEn} pose, motion carries weight and inertia; head turns follow the physiological order eyes → eyelids → head → shoulders → hair lag; still air, hair moves only with head motion. Lighting: clear key-light direction, fine skin texture with natural sheen falloff. Style: ${st.en}. About 10 seconds, one continuous take, quiet held ending. Negative: ${fr.negEn ? fr.negEn + ", " : ""}no extra fingers, no face drift, no skin-tone shift, no readable text, no watermark.`,
"",
refLine(),
].filter(Boolean).join("\n");
}


/* 附加参考图 */
function addExtra(src, label) {
state.compose.extras.push({ src, label: label || "附加参考"});
paintExtras(); paintCompose();
}
function paintExtras() {
const box = $("#extraList"); box.innerHTML = "";
state.compose.extras.forEach((e, i) => {
const d = document.createElement("div"); d.className = "extra-item";
d.innerHTML = `<img src="${esc(e.src)}" alt="${esc(e.label)}"><button aria-label="移除">✕</button>`;
$("button", d).addEventListener("click", () => { state.compose.extras.splice(i, 1); paintExtras(); paintCompose();});
box.appendChild(d);
});
}

/* 拼图 */
function loadImg(src) {
return new Promise((res, rej) => {
const im = new Image(); im.crossOrigin = "anonymous";
im.onload = () => res(im);
im.onerror = () => { const fb = cdnFallback(src); if (fb) { const im2 = new Image(); im2.crossOrigin = "anonymous"; im2.onload = () => res(im2); im2.onerror = rej; im2.src = fb; } else rej(new Error("img load failed")); };
im.src = src;
});
}
function drawCover(ctx, im, x, y, w, h) {
const s = Math.max(w / im.naturalWidth, h / im.naturalHeight);
const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); ctx.restore();
}
async function drawCollage() {
const cv = $("#collageCanvas"), ctx = cv.getContext("2d");
const W = 1800, H = 1200;
ctx.fillStyle = "#191b21"; ctx.fillRect(0, 0, W, H);
ctx.fillStyle = "#e08a3c"; ctx.fillRect(0, 0, W, 10);
ctx.fillStyle = "#f2ede6"; ctx.font = "700 44px sans-serif";
ctx.fillText("Forge 角色参考拼图", 48, 84);
ctx.fillStyle = "#a8a29a"; ctx.font = "26px sans-serif";
const st = $("#stylePreset").selectedOptions[0];
ctx.fillText("画风预设：" + (st? st.textContent: ""), 48, 128);
const cols = [
{ kind: "portrait", label: "人像参考"},
{ kind: "costume", label: "服装参考"},
{ kind: "pose", label: "姿势参考" + (state.compose.poseLayer === "depth"? "（深度图）": "（素体白模）")},
];
const cw = 552, ch = 700, cy = 168, gap = 24, x0 = 48;
for (let i = 0; i < cols.length; i++) {
const x = x0 + i * (cw + gap);
ctx.fillStyle = "#22242c"; ctx.fillRect(x, cy, cw, ch);
ctx.strokeStyle = "rgba(255,255,255,.14)"; ctx.strokeRect(x, cy, cw, ch);
const url = slotImg(cols[i].kind);
if (url) {
try { drawCover(ctx, await loadImg(url), x, cy, cw, ch);}
catch (e) { ctx.fillStyle = "#a8a29a"; ctx.font = "24px sans-serif"; ctx.fillText("图片加载失败", x + 24, cy + 60);}
} else {
ctx.fillStyle = "#6e6a63"; ctx.font = "26px sans-serif";
ctx.fillText("未选择", x + cw / 2 - 40, cy + ch / 2);
}
ctx.fillStyle = "rgba(16,17,21,.85)"; ctx.fillRect(x, cy + ch - 54, cw, 54);
ctx.fillStyle = "#e08a3c"; ctx.font = "700 26px sans-serif";
ctx.fillText(cols[i].label, x + 20, cy + ch - 18);
}
const ey = cy + ch + 24;
const extras = state.compose.extras.slice(0, 6);
if (extras.length) {
ctx.fillStyle = "#a8a29a"; ctx.font = "24px sans-serif"; ctx.fillText("附加参考", 48, ey + 28);
for (let i = 0; i < extras.length; i++) {
const x = 48 + i * 170;
try { drawCover(ctx, await loadImg(extras[i].src), x, ey + 44, 150, 150);} catch (e) { /* 跳过坏图 */}
}
}
ctx.fillStyle = "#8a857c"; ctx.font = "21px sans-serif";
const zh = $("#promptZh").value.replace(/\s+/g, " ").slice(0, 120);
ctx.fillText(zh, 48, H - 56);
ctx.fillText("图片版权归原作者 ギア（@giaaibusi）与 CharaDB たきAI · 中文整理 Anhao · 个人学习参考，非商用", 48, H - 22);
return cv;
}
async function exportCollage() {
toast("正在生成拼图…");
const cv = await drawCollage();
try {
cv.toBlob(b => {
const a = document.createElement("a");
a.href = URL.createObjectURL(b); a.download = "forge-reference-collage.png";
document.body.appendChild(a); a.click(); a.remove();
setTimeout(() => URL.revokeObjectURL(a.href), 4000);
toast("拼图已导出 PNG");
}, "image/png");
} catch (e) { toast("导出失败：图片跨域受限，可改用页面截图");}
}

/* ---------- 页签与 Hash ---------- */
function switchTab(tab) {
state.tab = tab;
$$(".tab").forEach(t => t.classList.toggle("on", t.dataset.tab === tab));
$$(".view").forEach(v => v.classList.toggle("on", v.id === "view-" + tab));
if (tab === "compose") drawCollage();
syncHash();
}
function syncHash() {
const p = new URLSearchParams();
p.set("tab", state.tab);
if (state.tab === "poses") {
if (state.pose.system) p.set("sys", state.pose.system);
if (state.pose.category) p.set("cat", state.pose.category);
if (state.pose.q) p.set("q", state.pose.q);
}
if (state.tab === "costumes") {
if (state.costume.source) p.set("src", state.costume.source);
if (state.costume.category) p.set("cat", state.costume.category);
if (state.costume.tag) p.set("tag", state.costume.tag);
if (state.costume.q) p.set("q", state.costume.q);
}
if (state.tab === "portraits") {
if (state.portrait.zone) p.set("zone", state.portrait.zone);
if (state.portrait.hairLen) p.set("hair", state.portrait.hairLen);
if (state.portrait.flag!== "all") p.set("flag", state.portrait.flag);
if (state.portrait.q) p.set("q", state.portrait.q);
}
history.replaceState(null, "", "#" + p.toString());
}
function readHash() {
const p = new URLSearchParams(location.hash.replace(/^#/, ""));
const tab = p.get("tab");
if (["poses", "costumes", "portraits", "compose"].includes(tab)) state.tab = tab;
state.pose.system = p.get("sys") || ""; state.pose.category = p.get("cat") || "";
state.pose.q = p.get("q") && state.tab === "poses"? p.get("q"): "";
state.costume.source = p.get("src") || ""; state.costume.category = p.get("cat") || "";
state.costume.tag = p.get("tag") || "";
state.costume.q = p.get("q") && state.tab === "costumes"? p.get("q"): "";
state.portrait.zone = p.get("zone") || ""; state.portrait.hairLen = p.get("hair") || "";
state.portrait.flag = p.get("flag") || "all";
state.portrait.q = p.get("q") && state.tab === "portraits"? p.get("q"): "";
}

/* ---------- 事件绑定 ---------- */
function bindEvents() {
$$(".tab").forEach(t => t.addEventListener("click", () => switchTab(t.dataset.tab)));

const sfw = $("#sfwToggle");
sfw.checked = state.sfw;
sfw.addEventListener("change", () => {
if (!sfw.checked &&!confirm("关闭安全模式将显示全部条目（包含非安全内容）。确定关闭？")) { sfw.checked = true; return;}
state.sfw = sfw.checked;
localStorage.setItem("poseStudio.sfw", state.sfw? "on": "off");
refreshPoseFilters(); renderPoses(true);
refreshCostumeFilters(); renderCostumes(true);
toast(state.sfw? "安全模式已开启": "安全模式已关闭，显示全部条目");
});

$("#poseSearch").addEventListener("input", debounce(e => { state.pose.q = e.target.value.trim(); renderPoses(true); syncHash();}, 250));
$("#poseModeGroup").addEventListener("click", () => setPoseMode("group"));
$("#poseModeFlat").addEventListener("click", () => setPoseMode("flat"));
$("#poseLayerWhite").addEventListener("click", () => setPoseLayer("white"));
$("#poseLayerDepth").addEventListener("click", () => setPoseLayer("depth"));

$("#costumeSearch").addEventListener("input", debounce(e => { state.costume.q = e.target.value.trim(); renderCostumes(true); syncHash();}, 250));
$("#portraitSearch").addEventListener("input", debounce(e => { state.portrait.q = e.target.value.trim(); renderPortraits(true); syncHash();}, 250));
const setFlag = f => {
state.portrait.flag = f;
$("#portraitFlagAll").classList.toggle("on", f === "all");
$("#portraitFlagFeatured").classList.toggle("on", f === "featured");
$("#portraitFlagHot").classList.toggle("on", f === "hot");
renderPortraits(true); syncHash();
};
$("#portraitFlagAll").addEventListener("click", () => setFlag("all"));
$("#portraitFlagFeatured").addEventListener("click", () => setFlag("featured"));
$("#portraitFlagHot").addEventListener("click", () => setFlag("hot"));

/* 懒加载哨兵 */
const watch = (id, fn) => new IntersectionObserver(es => { if (es[0].isIntersecting) fn();}, { rootMargin: "600px"}).observe($(id));
watch("#poseSentinel", () => { if (state.pose.shown < state.pose.list.length) renderPoses(false);});
watch("#costumeSentinel", () => { if (state.costume.shown < state.costume.list.length) renderCostumes(false);});
watch("#portraitSentinel", () => { if (state.portrait.shown < state.portrait.list.length) renderPortraits(false);});

/* 灯箱 */
$("#lbClose").addEventListener("click", closeLightbox);
$("#lbPrev").addEventListener("click", () => lbStep(-1));
$("#lbNext").addEventListener("click", () => lbStep(1));
$("#lightbox").addEventListener("click", e => { if (e.target.id === "lightbox") closeLightbox();});
document.addEventListener("keydown", e => {
if ($("#lightbox").hidden) return;
if (e.key === "Escape") closeLightbox();
if (e.key === "ArrowLeft") lbStep(-1);
if (e.key === "ArrowRight") lbStep(1);
});
let touchX = null;
$("#lightbox").addEventListener("touchstart", e => { touchX = e.touches[0].clientX;}, { passive: true});
$("#lightbox").addEventListener("touchend", e => {
if (touchX == null) return;
const dx = e.changedTouches[0].clientX - touchX;
if (Math.abs(dx) > 48) lbStep(dx < 0? 1: -1);
touchX = null;
}, { passive: true});

/* 合成台 */
$$("[data-clear]").forEach(b => b.addEventListener("click", () => { state.compose[b.dataset.clear] = null; paintCompose();}));
$("#slotPoseWhite").addEventListener("click", () => setSlotPoseLayer("white"));
$("#slotPoseDepth").addEventListener("click", () => setSlotPoseLayer("depth"));
$("#stylePreset").addEventListener("change", () => { buildPrompts(); drawCollage();});
$$("[data-copy]").forEach(b => b.addEventListener("click", () => copyText($("#" + b.dataset.copy).value)));
$("#exportCollageBtn").addEventListener("click", exportCollage);
$("#exportStoryboardBtn").addEventListener("click", async () => {
const text = buildStoryboard();
$("#storyboardText").value = text;
$("#storyboardBox").hidden = false;
await copyText(text, "PromptForge 分镜提示词已复制");
});
$("#randomBtn").addEventListener("click", () => {
const pick = arr => arr.length? arr[Math.floor(Math.random() * arr.length)]: null;
state.compose.portrait = pick(state.data.portraits);
state.compose.costume = pick(sfwFilter(state.data.costumes));
state.compose.pose = pick(sfwFilter(state.data.poses));
paintCompose(); toast("随机捏人完成");
});
$("#clearComposeBtn").addEventListener("click", () => {
state.compose.portrait = state.compose.costume = state.compose.pose = null;
state.compose.extras = []; paintExtras(); paintCompose();
});

/* 附加参考图：URL / 文件 / 粘贴 / 拖拽 */
$("#extraUrlBtn").addEventListener("click", () => {
const v = $("#extraUrl").value.trim();
if (!v) { toast("先粘贴图片 URL"); return;}
addExtra(v, "URL 参考"); $("#extraUrl").value = "";
});
$("#extraFile").addEventListener("change", e => {
Array.from(e.target.files).forEach(f => addExtra(URL.createObjectURL(f), f.name));
e.target.value = "";
});
document.addEventListener("paste", e => {
if (state.tab!== "compose") return;
const items = Array.from((e.clipboardData || {}).items || []).filter(i => i.type.startsWith("image/"));
items.forEach(i => addExtra(URL.createObjectURL(i.getAsFile()), "粘贴参考"));
if (items.length) toast("已添加粘贴的图片");
});
const panel = $(".extra-panel");
panel.addEventListener("dragover", e => { e.preventDefault(); panel.classList.add("dragover");});
panel.addEventListener("dragleave", () => panel.classList.remove("dragover"));
panel.addEventListener("drop", e => {
e.preventDefault(); panel.classList.remove("dragover");
Array.from(e.dataTransfer.files).filter(f => f.type.startsWith("image/"))
.forEach(f => addExtra(URL.createObjectURL(f), f.name));
});
}
function setPoseMode(m) {
state.pose.mode = m;
$("#poseModeGroup").classList.toggle("on", m === "group");
$("#poseModeFlat").classList.toggle("on", m === "flat");
renderPoses(true);
}
function setPoseLayer(l) {
state.pose.layer = l;
$("#poseLayerWhite").classList.toggle("on", l === "white");
$("#poseLayerDepth").classList.toggle("on", l === "depth");
$$("#poseGrid .card").forEach(c => c._paint && c._paint());
}
function setSlotPoseLayer(l) {
state.compose.poseLayer = l;
$("#slotPoseWhite").classList.toggle("on", l === "white");
$("#slotPoseDepth").classList.toggle("on", l === "depth");
paintCompose();
}

/* ---------- 启动 ---------- */
(async function init() {
readHash();
bindEvents();
await loadData();
$("#poseSearch").value = state.pose.q;
refreshPoseFilters(); renderPoses(true);
paintCompose();
switchTab(state.tab);
if (!state.data.poses.length) {
$("#poseGrid").innerHTML = '<div class="loadfail">姿势数据没加载出来，网络可能不稳。<button onclick="location.reload()">点这里重试</button></div>';
toast("数据加载失败，请检查网络后重试");
}
loadRest().then(() => {
$("#costumeSearch").value = state.costume.q;
$("#portraitSearch").value = state.portrait.q;
refreshCostumeFilters(); renderCostumes(true);
refreshPortraitFilters(); renderPortraits(true);
paintCompose();
});
})();
