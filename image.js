/* PromptForge Studio — still-image prompt workshop.
   One line in -> structured image prompts in six model dialects
   (generic / Midjourney / FLUX / SDXL / GPT Image / Seedream), built
   with the same discipline as the video engine: named lights before
   imperfections, real camera language, material facts, realism rules
   read at runtime from PF_ENGINE (looks, cameras, realism.anti_fake).
   Optional preview generation uses the free Pollinations image API
   from the visitor's browser; nothing is sent to PromptForge (there
   is no PromptForge server). */
(function () {
  "use strict";
  var E = window.PF_ENGINE || {};
  function $(id) { return document.getElementById(id); }
  function lang() { return (document.documentElement.lang || "en").indexOf("zh") === 0 ? "zh" : "en"; }

  var STR = {
    en: {
      modeVideo: "Video prompts", modeImage: "Image prompts",
      imgStep: "Image prompt workshop — one line to a shootable still",
      imgStepSub: "The same forge discipline as the video engine, aimed at a single frame: named lights before imperfections, a real lens, material detail, then rendered in the dialect of the image model you actually use. Copy it straight into your generator.",
      imgIdeaLabel: "Your idea — one line is enough",
      imgIdeaPh: "e.g. a girl in a cream cardigan by the sea at golden hour",
      imgStyleLabel: "Style preset",
      imgLookLabel: "Look — colour grade (from the engine shelf)",
      imgLightLabel: "Lighting",
      imgLensLabel: "Lens",
      imgAspectLabel: "Aspect ratio",
      imgBuild: "Forge image prompts",
      imgRebuild: "Re-forge",
      imgOutLabel: "Prompt — editable, copy-ready",
      imgNegLabel: "Negative prompt",
      imgCopy: "Copy prompt", imgCopyNeg: "Copy negative", imgDl: "Download .txt",
      imgToVideo: "Use as video first frame",
      imgCopied: "Copied ✓", imgEdited: "edited by hand — checklist re-scored",
      imgCheckTitle: "Image checklist",
      imgCheckSub: "Lightweight, deterministic — the still-frame cousin of the 18-point video checklist.",
      imgPreviewTitle: "Preview render (optional)",
      imgPreviewSub: "Render the generic-dialect prompt once to see if it lands. Images come from the free Pollinations service, generated in your browser — the free tier allows about 1 image per 45 seconds per IP and may queue; generated images are yours to use under Pollinations' terms.",
      imgGen: "Render a preview", imgGenAgain: "Another seed", imgCancel: "Cancel",
      imgDlImg: "Download image", imgCopyPrompt: "Copy prompt",
      imgKeySummary: "Have a Pollinations API key? (optional)",
      imgKeyNote: "Paste your own key to lift the free rate limit. It is stored only in this browser (localStorage) and sent only to Pollinations when you render. PromptForge has no server and never sees it.",
      imgKeySave: "Save key", imgKeyClear: "Remove", imgKeySaved: "Key saved on this device ✓", imgKeyNone: "No key — free tier (1 image / 45s per IP).",
      imgGetKey: "Get a free key at enter.pollinations.ai →",
      imgGallery: "Preview gallery (this browser only)",
      imgGalleryEmpty: "No previews yet — renders stay in this browser, nothing is uploaded.",
      imgClose: "Close",
      imgTranslating: "Translating your line to English…",
      imgTranslateFail: "Translation service unreachable — kept your original words; English usually lands better.",
      imgNeedIdea: "Write one line first — even five words will do.",
      imgRendering: "Rendering… free service, usually 5–30s, busy hours can take a minute or two.",
      imgStillWorking: "Still rendering… the queue is slow right now, hang on.",
      imgDone: "Done in {s}s",
      imgCancelled: "Cancelled. The free slot may still be used — wait for the countdown if the next try is refused.",
      imgRate: "Free limit reached (1 image / 45s per IP). Retry in {s}s, or add your own key below.",
      imgBusy: "The free service is saturated right now. Auto-retrying in {s}s (attempt {n}/3)…",
      imgRetry: "Retry now",
      imgErrNet: "Could not reach the image service. Check your connection and retry.",
      imgErrTimeout: "The render timed out (150s). The service is overloaded — retry in a bit.",
      imgErrModel: "The model refused this one. Try rewording the subject, or another seed.",
      imgCooldown: "Free slot in {s}s",
      imgSeedRandom: "Random seed", imgSeedLabel: "Seed",
      imgModelLabel: "Preview model",
      imgFirstRefTitle: "First-frame reference",
      imgFirstRefNote: "This still prompt is now your video direction. Download the preview image (if rendered) and use it as the first frame in your video generator, or let the polisher rebuild the opening beat from this description.",
      imgFirstRefRemove: "Remove reference",
      chkSubject: "Subject is explicit", chkSubjectHint: "one concrete subject, not just a mood",
      chkComp: "Composition is stated", chkCompHint: "framing, thirds, depth layers",
      chkLight: "Lights are named", chkLightHint: "position + quality, before imperfections",
      chkLens: "Lens language present", chkLensHint: "focal length + aperture feel",
      chkTexture: "Material detail present", chkTextureHint: "skin, fabric, surface facts",
      chkStyle: "Style words present", chkStyleHint: "one coherent grade, not three",
      chkNeg: "Exclusions covered", chkNegHint: "watermark, text, hands, duplicates",
      chkConflict: "No conflicting words", chkConflictHint: "day vs night, close-up vs wide",
      chkAspect: "Aspect ratio set", chkAspectHint: "matches where it will be posted",
      chkLength: "Length fits the dialect", chkLengthHint: "checked per model tab",
      tipGeneric: "Universal comma prompt — works in most generators; paste the negative line into the negative field if there is one.",
      tipMj: "Midjourney: short descriptive phrases + parameters. --style raw keeps it photographic; --s is stylize strength; --no carries exclusions. Version flags follow Midjourney's current docs (v7 / niji 6 for anime) — check their site if a flag is rejected.",
      tipFlux: "FLUX: full natural-language sentences land best; it has no real negative field, so exclusions are phrased positively. Set size/aspect in the generator UI.",
      tipSdxl: "SDXL: tag-style prompt with quality tags first; paste the negative block into the Negative field. Set resolution in the UI (e.g. 832×1216 for 9:16-ish).",
      tipGpt: "GPT Image / DALL·E: instruction-style prose. It reads constraints like “no text” well; aspect is chosen in the app, the prompt states orientation too.",
      tipSeedream: "即梦 / Seedream: Chinese-friendly — subject, composition, light, lens and quality words in one line. Chinese or English both work; paste the negative line if your UI has a negative field.",
      lookNone: "No look (style grade only)",
      stylePortrait: "Photoreal portrait", styleCinema: "Cinematic still", styleAnime: "Anime",
      styleProduct: "Product hero", styleLandscape: "Landscape", styleFood: "Food", styleStreet: "Street documentary",
      lightAuto: "Auto (from style)", lensAuto: "Auto (from style)",
      exSea: "Cream cardigan by the sea", exRamen: "Rainy neon ramen stall", exSummit: "Sunrise over a sea of clouds", exPerfume: "Perfume bottle hero shot",
      seedLabel: "seed", modelLabel: "model", sizeLabel: "size", timeLabel: "rendered in"
    },
    zh: {
      modeVideo: "视频提示词", modeImage: "图片提示词",
      imgStep: "图片提示词工坊 — 一句话锻出一张能拍的静帧",
      imgStepSub: "和视频引擎同一套打法，只是对准一帧：先命名光线再谈缺陷、真镜头语言、材质事实，然后按你实际用的图片模型方言输出。复制就能贴进生成器。",
      imgIdeaLabel: "你的想法 — 一句话就够",
      imgIdeaPh: "例如：黄昏海边，穿奶油色开衫的女孩回头看镜头",
      imgStyleLabel: "风格预设",
      imgLookLabel: "Look — 全片色调（来自引擎货架）",
      imgLightLabel: "布光",
      imgLensLabel: "镜头",
      imgAspectLabel: "画幅",
      imgBuild: "锻造图片提示词",
      imgRebuild: "重新锻造",
      imgOutLabel: "提示词 — 可编辑，复制即用",
      imgNegLabel: "负面提示词",
      imgCopy: "复制提示词", imgCopyNeg: "复制负面词", imgDl: "下载 .txt",
      imgToVideo: "用作视频首帧",
      imgCopied: "已复制 ✓", imgEdited: "已手动修改 — 清单已重评",
      imgCheckTitle: "图片检查清单",
      imgCheckSub: "轻量、确定性检查 — 视频 18 项清单的静帧版。",
      imgPreviewTitle: "预览生成（可选）",
      imgPreviewSub: "用通用版提示词真出一张看效果。图片由 Pollinations 免费服务在你的浏览器里生成 — 免费档约每 IP 45 秒 1 张、高峰会排队；生成图归你使用，请遵守 Pollinations 条款。",
      imgGen: "生成预览图", imgGenAgain: "换种子再来一张", imgCancel: "取消",
      imgDlImg: "下载图片", imgCopyPrompt: "复制提示词",
      imgKeySummary: "有 Pollinations API key？（可选）",
      imgKeyNote: "填自己的 key 可提升免费限流。key 只存在这个浏览器里（localStorage），只在生成时发给 Pollinations。PromptForge 没有服务器，永远看不到它。",
      imgKeySave: "保存 key", imgKeyClear: "移除", imgKeySaved: "key 已存在本机 ✓", imgKeyNone: "未填 key — 免费档（每 IP 45 秒 1 张）。",
      imgGetKey: "在 enter.pollinations.ai 免费获取 key →",
      imgGallery: "预览画廊（仅存本浏览器）",
      imgGalleryEmpty: "还没有预览图 — 生成图只存本浏览器，不上传任何地方。",
      imgClose: "关闭",
      imgTranslating: "正在把你的话译成英文…",
      imgTranslateFail: "翻译服务没接通 — 已保留原文；英文描述通常更稳。",
      imgNeedIdea: "先写一句话 — 五个字也行。",
      imgRendering: "生成中…免费服务通常 5–30 秒，高峰可能一两分钟。",
      imgStillWorking: "还在生成…现在排队慢，稍等。",
      imgDone: "完成，用时 {s} 秒",
      imgCancelled: "已取消。免费名额可能已被占用 — 若下次被拒，等倒计时结束再试。",
      imgRate: "免费限流到了（每 IP 45 秒 1 张）。{s} 秒后可重试，或在下方填自己的 key。",
      imgBusy: "免费服务现在过载。{s} 秒后自动重试（第 {n}/3 次）…",
      imgRetry: "立即重试",
      imgErrNet: "连不上图片服务。检查网络后重试。",
      imgErrTimeout: "生成超时（150 秒）。服务过载 — 过一会儿再试。",
      imgErrModel: "模型拒了这一张。换个说法描述主体，或换个种子。",
      imgCooldown: "免费名额 {s} 秒后可用",
      imgSeedRandom: "随机种子", imgSeedLabel: "种子",
      imgModelLabel: "预览模型",
      imgFirstRefTitle: "首帧参考",
      imgFirstRefNote: "这条图片提示词已成为你的视频方向。把预览图（若已生成）下载下来，在视频生成器里用作首帧；或让润色器按这段描述重建开场节拍。",
      imgFirstRefRemove: "移除参考",
      chkSubject: "主体明确", chkSubjectHint: "一个具体主体，不只是氛围词",
      chkComp: "构图已写明", chkCompHint: "取景、三分、景深层次",
      chkLight: "光线已命名", chkLightHint: "位置+质感，先于缺陷",
      chkLens: "镜头语言齐全", chkLensHint: "焦距+光圈感",
      chkTexture: "材质细节齐全", chkTextureHint: "皮肤、布料、表面事实",
      chkStyle: "风格词齐全", chkStyleHint: "一种统一色调，不叠三种",
      chkNeg: "排除项齐全", chkNegHint: "水印、文字、手部、重复人物",
      chkConflict: "无矛盾词", chkConflictHint: "白天对夜晚、特写对全景",
      chkAspect: "画幅已定", chkAspectHint: "与发布位置匹配",
      chkLength: "长度适配该方言", chkLengthHint: "按当前模型页签检查",
      tipGeneric: "通用逗号式提示词 — 多数生成器通用；有负面词输入框的，把负面行贴进去。",
      tipMj: "Midjourney：短描述短语+参数尾巴。--style raw 更写实；--s 是风格化强度；--no 承载排除项。版本参数按 Midjourney 现行文档（v7 / 动漫用 niji 6）— 若某参数被拒，以官网为准。",
      tipFlux: "FLUX：自然语言长句效果最好；它没有真正的负面词栏，排除项已改成正向表述。尺寸/画幅在生成器界面里选。",
      tipSdxl: "SDXL：标签式提示词，质量词打头；负面块贴进 Negative 栏。分辨率在界面选（如 9:16 方向用 832×1216）。",
      tipGpt: "GPT Image / DALL·E：指令式自然语言。它能读懂「不要文字」这类约束；画幅在应用里选，提示词里也写明了方向。",
      tipSeedream: "即梦 / Seedream：中文友好 — 主体、构图、光影、镜头、画质词一句话说清。中英文都可；界面有负面词栏就贴负面行。",
      lookNone: "不用 look（只用风格色调）",
      stylePortrait: "写实人像", styleCinema: "电影感", styleAnime: "动漫",
      styleProduct: "产品图", styleLandscape: "风景", styleFood: "美食", styleStreet: "街头纪实",
      lightAuto: "自动（按风格）", lensAuto: "自动（按风格）",
      exSea: "海边奶油开衫女孩", exRamen: "雨夜霓虹拉面摊", exSummit: "云海日出山顶", exPerfume: "香水瓶产品大片",
      seedLabel: "种子", modelLabel: "模型", sizeLabel: "尺寸", timeLabel: "用时"
    }
  };
  function t(k) { var d = STR[lang()] || STR.en; return d[k] || STR.en[k] || k; }

  /* ---- presets ------------------------------------------------------ */
  var LIGHTS = [
    { id: "auto", en: "", zh: "" },
    { id: "golden", name: { en: "Golden-hour backlight", zh: "黄金时刻逆光" },
      en: "low golden-hour sun behind the subject, warm rim light tracing the subject's edges, long soft shadows, glowing sky gradient",
      zh: "低角度黄金时刻阳光在主体身后，暖色轮廓光勾出主体边缘，长而柔和的影子，天空渐变发光" },
    { id: "window", name: { en: "Soft window light", zh: "柔光窗光" },
      en: "large soft window light from camera-left, gentle falloff across the face, bright catchlights, calm shadow side with visible detail",
      zh: "左侧大面积柔和窗光，面部光线缓缓过渡，眼中有明亮眼神光，暗部保留细节" },
    { id: "softbox", name: { en: "Studio softbox", zh: "影棚柔光箱" },
      en: "large overhead softbox key light, controlled reflections, soft contact shadow grounding the subject, clean seamless backdrop",
      zh: "头顶大面积柔光箱主光，反射受控，柔和接触阴影让主体落地，背景干净无缝" },
    { id: "neon", name: { en: "Neon night", zh: "霓虹夜景" },
      en: "mixed neon practicals — magenta and cyan signs washing the scene, wet reflections doubling the light, deep blue night shadows",
      zh: "霓虹实景光混合照明，品红与青色灯牌漫过画面，湿润地面反射翻倍光感，深蓝夜色阴影" },
    { id: "overcast", name: { en: "Overcast diffuse", zh: "阴天漫射" },
      en: "overcast sky as one giant softbox, even diffuse light, no harsh shadows, muted true-to-life colours",
      zh: "阴天天空如一面巨大柔光箱，光线均匀漫射，无硬阴影，色彩低饱和真实" },
    { id: "hard", name: { en: "Hard midday sun", zh: "硬光正午" },
      en: "hard midday sun from high camera-right, crisp-edged shadows, saturated colour, high-contrast graphic shapes",
      zh: "正午硬光从右上方打下，影子边缘锐利，色彩饱和，高对比图形感" },
    { id: "candle", name: { en: "Candlelight warmth", zh: "烛光暖光" },
      en: "candlelight and warm tungsten practicals, flickering warm pools of light, deep amber shadows, intimate glow on skin",
      zh: "烛光与暖钨丝实景光，摇曳的暖色光池，深琥珀色阴影，皮肤带亲密暖光" }
  ];
  function lensOptions() {
    var out = [{ id: "auto", name: { en: t("lensAuto"), zh: t("lensAuto") }, en: "", zh: "" }];
    var bands = (E.cameras && E.cameras.focal_table && E.cameras.focal_table.bands) || [];
    var zhFeel = { 24: "广角 — 空间打开，边缘拉伸，手持能量感", 35: "纪实标准 — 自然透视，呼吸感", 50: "中性人像 — 主体分离，背景安静", 85: "长焦压缩 — 平面层叠，背景奶油化开", 135: "强压缩长焦 — 背景融成色块" };
    bands.forEach(function (b) {
      out.push({ id: "f" + b.focal_mm,
        name: { en: b.focal_mm + "mm — " + String(b.feel || "").split("—")[0].trim(), zh: b.focal_mm + "mm — " + (zhFeel[b.focal_mm] || b.feel || "").split("—")[0].trim() },
        en: b.focal_mm + "mm lens, " + (b.feel || ""),
        zh: b.focal_mm + "mm 镜头，" + (zhFeel[b.focal_mm] || b.feel || "") });
    });
    if (E.cameras && E.cameras.anamorphic) out.push({ id: "ana", name: { en: "Anamorphic cinema", zh: "宽银幕变形镜头" },
      en: E.cameras.anamorphic, zh: "宽银幕变形镜头，50mm，柔和横向光晕，电影宽画幅感" });
    if (E.cameras && E.cameras.alexa) out.push({ id: "alexa", name: { en: "ARRI Alexa 65", zh: "ARRI Alexa 65" },
      en: E.cameras.alexa, zh: "ARRI Alexa 65 电影机 + Cooke S7 镜头，40mm，f/2.8" });
    return out;
  }
  var STYLES = [
    { id: "portrait", photo: true, light: "window", lens: "f85",
      comp: { en: "head-and-shoulders portrait, subject on the left third, gaze into the lens, shallow depth of field with creamy background melt",
              zh: "头肩特写人像，主体在左三分线，目光看向镜头，浅景深，背景奶油化开" },
      texture: { en: "natural skin texture with visible pores, fine flyaway hairs catching light, fabric weave detail, clean refined makeup, stable true skin tone",
                 zh: "真实皮肤纹理可见毛孔，碎发透光，布料织纹细节，妆面干净精致，肤色稳定真实" },
      styleWords: { en: "photorealistic portrait photography, editorial beauty lighting", zh: "写实人像摄影，杂志级美妆布光" },
      mood: { en: "quiet confidence, one honest expression", zh: "安静自信，一个真实的表情" } },
    { id: "cinema", photo: true, light: "golden", lens: "ana",
      comp: { en: "cinematic wide composition with layered foreground, midground and background, strong leading lines, subject placed for story tension",
              zh: "电影感宽幅构图，前中后景分层，强引导线，主体位置带叙事张力" },
      texture: { en: "rich film grain, halation blooming on highlights, deep shadows that still hold detail, worn real-world surfaces",
                 zh: "丰富胶片颗粒，高光带光晕扩散，深阴影仍有细节，真实使用痕迹的表面" },
      styleWords: { en: "cinematic film still, anamorphic widescreen, professional colour grade", zh: "电影静帧，宽银幕变形画幅，专业电影调色" },
      mood: { en: "a held breath before something happens", zh: "事件发生前屏住呼吸的一刻" } },
    { id: "anime", photo: false, light: "golden", lens: "f50",
      comp: { en: "dynamic anime composition, expressive pose with a clean readable silhouette, dramatic sky taking the upper half",
              zh: "动感动漫构图，姿态富有表现力，轮廓干净易读，天空占据画面上半" },
      texture: { en: "cel shading with two clean shadow steps, crisp lineart, detailed anime eyes with bright twin highlights, hair in sculpted glossy strands",
                 zh: "赛璐璐上色两段阴影，线条干净，动漫眼睛细节丰富带双高光，头发成束有光泽" },
      styleWords: { en: "high-quality anime key visual, studio-grade cel animation look", zh: "高质量动漫主视觉，剧场版级赛璐璐画风" },
      mood: { en: "bright, hopeful, wind in the air", zh: "明亮有希望，空气里有风" } },
    { id: "product", photo: true, light: "softbox", lens: "f85",
      comp: { en: "centered hero product shot, generous negative space around the product, slight low angle for stature, one supporting prop only",
              zh: "居中产品主视觉，产品周围留足负空间，略低机位显气场，只配一件辅助道具" },
      texture: { en: "tack-sharp label and material detail, brushed metal against matte surfaces, a single realistic reflection streak",
                 zh: "标签与材质细节锐利，拉丝金属与哑光表面对比，一道真实的反射高光" },
      styleWords: { en: "commercial product photography, advertising grade", zh: "商业产品摄影，广告级成片" },
      mood: { en: "premium, calm, expensive silence", zh: "高级、安静、昂贵的沉默感" } },
    { id: "landscape", photo: true, light: "golden", lens: "f24",
      comp: { en: "sweeping vista with a foreground anchor, layered ridges fading into atmosphere, horizon on the upper third",
              zh: "开阔远景带前景锚点，山脊层层退入大气，地平线在上三分线" },
      texture: { en: "fine rock, water and foliage detail, atmospheric perspective softening the far layers, real weather in the sky",
                 zh: "岩石、水面与植被细节细腻，大气透视柔化远景，天空有真实天气感" },
      styleWords: { en: "landscape photography, National-Geographic clarity", zh: "风光摄影，国家地理级清晰度" },
      mood: { en: "vast and still, human scale humbled", zh: "辽阔静谧，人在自然面前显得渺小" } },
    { id: "food", photo: true, light: "window", lens: "f50",
      comp: { en: "45-degree tabletop composition, dish on the lower third, hands or steam telling the story, shallow depth falling off behind",
              zh: "45 度桌面构图，菜品在下三分线，用手或蒸汽讲故事，背景浅景深化开" },
      texture: { en: "glossy sauce highlights, visible steam curls, crumb and char detail, matte ceramic against linen texture",
                 zh: "酱汁光泽高光，可见蒸汽卷曲，焦香与碎屑细节，哑光陶瓷配亚麻纹理" },
      styleWords: { en: "editorial food photography, appetising and honest", zh: "杂志级美食摄影，诱人且真实" },
      mood: { en: "fresh from the pan, eat now", zh: "刚出锅，趁热吃" } },
    { id: "street", photo: true, light: "hard", lens: "f35",
      comp: { en: "candid street frame, decisive moment mid-action, layered passers-by at different depths, geometry of the street leading in",
              zh: "街头抓拍，动作进行中的决定性瞬间，不同景深的行人分层，街道几何线条引向主体" },
      texture: { en: "weathered walls and worn pavement, wet reflections where the light lands, real unposed faces, slight documentary grain",
                 zh: "斑驳墙面与磨损路面，光落处有湿润反射，真实未摆拍的面孔，轻微纪实颗粒" },
      styleWords: { en: "street documentary photography, honest and unposed", zh: "街头纪实摄影，真实不摆拍" },
      mood: { en: "the city caught mid-breath", zh: "城市呼吸到一半被抓住" } }
  ];
  var LOOK_ZH = {
    "cinema-warm": "柔和钨丝暖意，胶片颗粒友好的中性色，优雅衬线标题感 — 浪漫治愈",
    "clean-light": "明亮纸白卡面，墨色文字，一抹冷静蓝 — 讲解教程的清爽感",
    "collage": "剪纸与照片碎片拼贴成一帧，手账拼贴的能量感",
    "ember-dark": "近黑舞台，暖金点缀，锻造之夜的品牌色",
    "grid-bauhaus": "严格网格上的原色几何形，包豪斯秩序感",
    "hud-cyber": "深色画面上的 HUD 界面铬边，数据如瞄准系统",
    "isometric-2-5d": "扁平色块搭的等距房间与机器，可漫步的系统模型",
    "isometric-section": "剖面等距图解，四档扁平色，45/30 锁定机位",
    "line-boil": "逐帧重绘的手绘线条在呼吸，笔记本边缘的能量",
    "mono-minimal": "纯黑白，一种字重，细线分隔 — 黑色电影与纪录片的克制",
    "neon-grid": "深色网格地面，青品红边缘辉光，游戏与赛博朋克",
    "paper-ink": "暖纸纹理，墨黑笔触，朱砂印章点缀 — 历史与武侠的档案静气",
    "sunset-pop": "珊瑚到琥珀渐变，圆润粗体，弹跳入场 — 喜剧与生活方式",
    "variety-caption": "竖屏综艺字幕，描边大字与反应贴纸，静音刷流也读得懂"
  };
  var ASPECTS = [
    { id: "9:16", w: 720, h: 1280 }, { id: "4:5", w: 1024, h: 1280 },
    { id: "1:1", w: 1024, h: 1024 }, { id: "3:2", w: 1280, h: 848 },
    { id: "16:9", w: 1280, h: 720 }
  ];
  var DIALECTS = [
    { id: "generic", name: { en: "Generic", zh: "通用" }, tip: "tipGeneric", neg: true },
    { id: "mj", name: { en: "Midjourney", zh: "Midjourney" }, tip: "tipMj", neg: false },
    { id: "flux", name: { en: "FLUX", zh: "FLUX" }, tip: "tipFlux", neg: false },
    { id: "sdxl", name: { en: "SDXL", zh: "SDXL" }, tip: "tipSdxl", neg: true },
    { id: "gpt", name: { en: "GPT Image", zh: "GPT Image" }, tip: "tipGpt", neg: false },
    { id: "seedream", name: { en: "Seedream 即梦", zh: "即梦 Seedream" }, tip: "tipSeedream", neg: true }
  ];
  var NEG_EN = "watermark, text, logo, deformed hands, extra fingers, missing fingers, duplicated people, plastic skin, beauty-filter smoothing, blurry, low quality, distorted face";
  var NEG_SDXL = "lowres, bad anatomy, bad hands, text, error, missing fingers, extra digit, fewer digits, cropped, worst quality, low quality, jpeg artifacts, signature, watermark, username, blurry, deformed, ugly, duplicated people";
  var NEG_ZH = "水印、文字、logo、多余手指、畸形手部、重复人物、塑料感皮肤、过度磨皮、模糊、低画质、面部扭曲";

  var state = {
    mode: "video", styleId: "portrait", lookId: "", lightId: "auto", lensId: "auto",
    aspectId: "9:16", dialect: "generic", model: "sana",
    seedRandom: true, seed: 42, busy: false, built: null, outputs: {},
    lastRender: null, cooldownUntil: 0
  };
  var gallery = [];
  var translateCache = {};

  function style() { return STYLES.find(function (s) { return s.id === state.styleId; }) || STYLES[0]; }
  function look() { return ((E.shelf && E.shelf.looks) || []).find(function (l) { return l.id === state.lookId; }) || null; }
  function light() {
    var id = state.lightId === "auto" ? style().light : state.lightId;
    return LIGHTS.find(function (l) { return l.id === id; }) || LIGHTS[1];
  }
  function lens() {
    var opts = lensOptions();
    var id = state.lensId === "auto" ? style().lens : state.lensId;
    return opts.find(function (l) { return l.id === id; }) || opts[1] || opts[0];
  }
  function aspect() { return ASPECTS.find(function (a) { return a.id === state.aspectId; }) || ASPECTS[0]; }
  function realismClause() {
    var raw = (E.realism && E.realism.anti_fake) || "";
    if (!raw) return "nothing catalogue-perfect: a lived-in set with one worn detail, colour transitions feathered with no hard edge, small natural asymmetry";
    var s = raw.replace(/^Realism discipline:\s*/i, "");
    var cut = s.slice(0, 230); var dot = cut.lastIndexOf(";");
    return (dot > 80 ? cut.slice(0, dot) : cut).trim();
  }
  function lookClause(lng) {
    var l = look(); if (!l) return "";
    if (lng === "zh") return "色彩氛围参考「" + l.name + "」：" + (LOOK_ZH[l.id] || l.description || "");
    var desc = String(l.description || "").split("—")[0].trim();
    return "colour grade in the spirit of " + l.name + ": " + desc.charAt(0).toLowerCase() + desc.slice(1);
  }
  function hasCJK(s) { return /[぀-ヿ㐀-鿿가-힯]/.test(s || ""); }

  /* ---- prompt assembly ---------------------------------------------- */
  function buildParts(subjectEn, subjectZh) {
    var st = style(), li = light(), le = lens();
    var p = {
      subjectEn: subjectEn, subjectZh: subjectZh,
      compEn: st.comp.en, compZh: st.comp.zh,
      lightEn: li.en, lightZh: li.zh,
      lensEn: le.en, lensZh: le.zh,
      texEn: st.texture.en, texZh: st.texture.zh,
      styleEn: st.styleWords.en, styleZh: st.styleWords.zh,
      moodEn: st.mood.en, moodZh: st.mood.zh,
      lookEn: lookClause("en"), lookZh: lookClause("zh"),
      realEn: st.photo ? realismClause() : "",
      aspect: aspect(), style: st
    };
    return p;
  }
  function joinParts(arr) { return arr.filter(Boolean).join(", "); }
  function renderDialect(id, p) {
    var neg = "";
    if (id === "generic") {
      neg = NEG_EN;
      return { text: joinParts([p.subjectEn, p.compEn, p.lightEn, p.lensEn, p.texEn, p.styleEn, p.lookEn, p.realEn, p.moodEn,
        "ultra-detailed, sharp focus on the subject, professional colour grading"]), neg: neg };
    }
    if (id === "mj") {
      /* Midjourney lands best on short phrases: first segments only. */
      var core = joinParts([p.subjectEn, firstSegs(p.compEn, 2), firstSegs(p.lightEn, 2), firstSegs(p.lensEn, 1), firstSegs(p.texEn, 1), p.styleEn, p.moodEn]);
      var params = " --ar " + p.aspect.id;
      if (p.style.id === "anime") params += " --niji 6 --s 400";
      else params += " --style raw --s 250 --v 7";
      params += " --no watermark, text, logo, deformed hands, extra fingers, duplicated people";
      return { text: core + params, neg: "" };
    }
    if (id === "flux") {
      var s = "A photorealistic image of " + p.subjectEn + ". " +
        cap(p.compEn) + ". The scene is lit by " + p.lightEn + ". " +
        "Shot on a " + p.lensEn + ", with " + p.texEn + ". " +
        cap(p.styleEn) + (p.lookEn ? ", " + p.lookEn : "") + ". " +
        "The mood is " + p.moodEn + ". " +
        (p.realEn ? cap(p.realEn) + ". " : "") +
        "The frame is clean and free of any text, watermark or logo, hands are anatomically correct, and the image is " +
        orientWord(p.aspect) + " in orientation.";
      if (p.style.id === "anime") s = s.replace("A photorealistic image of", "A high-quality anime illustration of");
      return { text: s, neg: "" };
    }
    if (id === "sdxl") {
      neg = NEG_SDXL;
      var tags = joinParts(["masterpiece, best quality, ultra-detailed, sharp focus", p.subjectEn, p.compEn, p.lightEn, p.lensEn, p.texEn, p.styleEn, p.lookEn, p.moodEn]);
      return { text: tags, neg: neg };
    }
    if (id === "gpt") {
      var g = "Create an image: " + p.subjectEn + ".\n" +
        "Composition: " + p.compEn + ".\n" +
        "Lighting: " + p.lightEn + ".\n" +
        "Camera: " + p.lensEn + ".\n" +
        "Details: " + p.texEn + (p.realEn ? "; " + p.realEn : "") + ".\n" +
        "Style: " + p.styleEn + (p.lookEn ? "; " + p.lookEn : "") + ". Mood: " + p.moodEn + ".\n" +
        "Aspect ratio " + p.aspect.id + " (" + orientWord(p.aspect) + "). Do not include any text, watermark or logo in the image; hands must be anatomically correct with five fingers.";
      return { text: g, neg: "" };
    }
    if (id === "seedream") {
      neg = NEG_ZH;
      var z = [p.subjectZh, p.compZh, p.lightZh, p.lensZh, p.texZh, p.styleZh, p.lookZh, p.moodZh,
        "高清细节，画面干净，主体清晰"].filter(Boolean).join("，");
      return { text: z, neg: neg };
    }
    return { text: "", neg: "" };
  }
  function cap(s) { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); }
  function firstSegs(s, n) { return String(s || "").split(",").slice(0, n).join(",").trim(); }
  function orientWord(a) { return a.w > a.h ? "landscape" : (a.w < a.h ? "portrait" : "square"); }

  /* ---- checklist ----------------------------------------------------- */
  function wordCount(s) { return String(s || "").trim().split(/\s+/).filter(Boolean).length; }
  function runChecks() {
    var out = $("imgOut") ? $("imgOut").value : "";
    var neg = $("imgNeg") ? $("imgNeg").value : "";
    var idea = ($("imgIdea").value || "").trim();
    var p = state.built;
    var conflicts = [
      ["night", "sunny"], ["midnight", "midday"], ["夜晚", "晴天"], ["深夜", "正午"],
      ["close-up", "wide shot"], ["特写", "全景"], ["indoor", "outdoor"], ["室内", "室外"]
    ];
    var hay = (idea + " " + out).toLowerCase();
    var hasConflict = conflicts.some(function (pr) { return hay.indexOf(pr[0]) >= 0 && hay.indexOf(pr[1]) >= 0; });
    var d = state.dialect;
    var wc = wordCount(d === "mj" ? out.split(" --ar")[0] : out);
    var lenOk = true;
    if (d === "mj") lenOk = wc >= 12 && wc <= 70;
    else if (d === "sdxl") lenOk = wc >= 15 && wc <= 130;
    else if (d === "flux" || d === "gpt") lenOk = wc >= 30;
    else if (d === "seedream") lenOk = out.replace(/\s/g, "").length >= 30;
    else lenOk = wc >= 20 && wc <= 200;
    var negOk = neg.trim().length > 0 || /no (text|watermark)|free of any text|Do not include/i.test(out);
    var items = [
      { k: "chkSubject", ok: idea.length >= 4 && !!p },
      { k: "chkComp", ok: !!p && out.length > 0 },
      { k: "chkLight", ok: !!p && !!light().en },
      { k: "chkLens", ok: !!p && !!lens().en },
      { k: "chkTexture", ok: !!p && !!style().texture.en },
      { k: "chkStyle", ok: !!p && !!style().styleWords.en },
      { k: "chkNeg", ok: negOk },
      { k: "chkConflict", ok: !hasConflict },
      { k: "chkAspect", ok: !!aspect() },
      { k: "chkLength", ok: lenOk }
    ];
    var score = items.filter(function (i) { return i.ok; }).length;
    $("imgCheckScore").textContent = score + " / " + items.length;
    $("imgChecks").innerHTML = items.map(function (i) {
      return '<li class="' + (i.ok ? "ok" : "bad") + '"><span class="mark">' + (i.ok ? "✓" : "✗") + "</span><span><b>" +
        t(i.k) + '</b> <span class="hint">' + t(i.k + "Hint") + "</span></span></li>";
    }).join("");
    return score;
  }

  /* ---- translation (best-effort chain of free endpoints) ------------ */
  function fetchText(url, opts, ms) {
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, ms || 12000);
    opts = opts || {}; opts.signal = ctl.signal;
    return fetch(url, opts).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error("http " + r.status);
      return r.text();
    }).catch(function (e) { clearTimeout(timer); throw e; });
  }
  function cleanTranslation(tx) {
    tx = String(tx || "").trim().replace(/^["'“”]+|["'“”]+$/g, "");
    if (!tx || hasCJK(tx) || /WARNING|limit reached|quota/i.test(tx)) return "";
    return tx;
  }
  function translateSubject(text) {
    if (!hasCJK(text)) return Promise.resolve(text);
    if (translateCache[text]) return Promise.resolve(translateCache[text]);
    var q = "Translate this image description to English, output only the translation: " + String(text).replace(/\s+/g, " ");
    var key = apiKey();
    var chain = [];
    if (key) chain.push(function () {
      return fetchText("https://gen.pollinations.ai/text/" + encodeURIComponent(q),
        { headers: { "Authorization": "Bearer " + key } }).then(cleanTranslation);
    });
    chain.push(function () {
      return fetchText("https://text.pollinations.ai/" + encodeURIComponent(q)).then(cleanTranslation);
    });
    chain.push(function () {
      return fetchText("https://api.mymemory.translated.net/get?q=" + encodeURIComponent(text) + "&langpair=zh-CN%7Cen")
        .then(function (tx) {
          var j = JSON.parse(tx);
          return cleanTranslation(j && j.responseData && j.responseData.translatedText);
        });
    });
    var run = function (i) {
      if (i >= chain.length) { setStatus(t("imgTranslateFail"), "err"); return text; }
      return chain[i]().then(function (tx) {
        if (tx) { translateCache[text] = tx; return tx; }
        return run(i + 1);
      }).catch(function () { return run(i + 1); });
    };
    return run(0);
  }

  /* ---- build flow ----------------------------------------------------- */
  function setStatus(msg, kind) {
    var el = $("imgStatus"); if (!el) return;
    el.innerHTML = msg ? '<span class="' + (kind || "") + '">' + msg + "</span>" : "";
  }
  function build() {
    var idea = ($("imgIdea").value || "").trim();
    if (idea.length < 2) { setStatus(t("imgNeedIdea"), "err"); $("imgIdea").focus(); return Promise.resolve(); }
    setStatus(hasCJK(idea) ? t("imgTranslating") : "");
    return translateSubject(idea).then(function (en) {
      var zh = hasCJK(idea) ? idea : en;
      state.built = buildParts(en, zh);
      state.outputs = {};
      DIALECTS.forEach(function (d) { state.outputs[d.id] = renderDialect(d.id, state.built); });
      showDialect(state.dialect);
      $("imgOutWrap").classList.remove("hidden");
      $("imgCheckCard").classList.remove("hidden");
      $("imgPreviewCard").classList.remove("hidden");
      runChecks();
      if (!hasCJK(idea) || en !== idea) setStatus("");
      updateGenButton();
    });
  }
  function showDialect(id) {
    state.dialect = id;
    document.querySelectorAll("#imgDialects .imgchip").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-d") === id);
    });
    var d = DIALECTS.find(function (x) { return x.id === id; });
    $("imgDialectTip").textContent = t(d.tip);
    var o = state.outputs[id] || { text: "", neg: "" };
    $("imgOut").value = o.text;
    $("imgNegWrap").classList.toggle("hidden", !d.neg);
    $("imgNeg").value = o.neg || "";
    $("imgEditedNote").textContent = "";
    if (state.built) runChecks();
  }

  /* ---- preview render (Pollinations) ---------------------------------- */
  function apiKey() { try { return localStorage.getItem("pf-pollinations-key") || ""; } catch (e) { return ""; } }
  function lastReqAt() { try { return +localStorage.getItem("pf-img-last") || 0; } catch (e) { return 0; } }
  function markReq() { try { localStorage.setItem("pf-img-last", String(Date.now())); } catch (e) {} }
  function cooldownLeft() {
    if (apiKey()) return 0;
    var until = Math.max(state.cooldownUntil, lastReqAt() + 45000);
    return Math.max(0, Math.ceil((until - Date.now()) / 1000));
  }
  function updateGenButton() {
    var b = $("imgGen"); if (!b) return;
    var left = cooldownLeft();
    if (state.busy) { b.disabled = true; return; }
    if (left > 0) { b.disabled = true; b.textContent = t("imgCooldown").replace("{s}", left); }
    else { b.disabled = false; b.textContent = state.lastRender ? t("imgGenAgain") : t("imgGen"); }
  }
  setInterval(function () { if (state.mode === "image") updateGenButton(); }, 1000);

  function previewPrompt() {
    var p = state.built;
    if (!p) return (state.outputs.generic || {}).text || "";
    /* Sana-class models land better on a tighter prompt: same assembled
       parts as the generic dialect, minus the long realism clause. */
    return joinParts([p.subjectEn, p.compEn, p.lightEn, p.lensEn, p.texEn, p.styleEn, p.lookEn, p.moodEn,
      "ultra-detailed, sharp focus, professional colour grading"]);
  }
  function renderPreview(newSeed) {
    if (state.busy) return;
    if (!state.built) { build().then(function () { if (state.built) renderPreview(newSeed); }); return; }
    var prompt = previewPrompt();
    if (!prompt) return;
    if (newSeed || state.seedRandom) state.seed = Math.floor(Math.random() * 1000000);
    else state.seed = Math.max(0, parseInt($("imgSeed").value, 10) || 0);
    var a = aspect();
    var url = "https://image.pollinations.ai/prompt/" + encodeURIComponent(prompt) +
      "?width=" + a.w + "&height=" + a.h + "&seed=" + state.seed + "&model=" + encodeURIComponent(state.model) +
      "&nologo=true&referrer=promptforge-studio";
    var key = apiKey(); if (key) url += "&token=" + encodeURIComponent(key);
    state.busy = true; updateGenButton();
    $("imgCancel").classList.remove("hidden");
    $("imgProg").classList.remove("hidden");
    $("imgRetry").classList.add("hidden");
    var started = Date.now();
    var ctl = new AbortController();
    state.abort = ctl;
    var attempt = 0;
    function waitMs(ms) {
      return new Promise(function (res) {
        var iv = setInterval(function () { if (ctl.signal.aborted) { clearInterval(iv); res(false); } }, 250);
        setTimeout(function () { clearInterval(iv); res(!ctl.signal.aborted); }, ms);
      });
    }
    function tryOnce() {
      attempt++;
      markReq();
      var timeout = setTimeout(function () { ctl.abort("timeout"); }, 150000);
      var tick = setInterval(function () {
        var s = Math.round((Date.now() - started) / 1000);
        setStatus(t(s > 45 ? "imgStillWorking" : "imgRendering") + " (" + s + "s)");
      }, 1000);
      setStatus(t("imgRendering"));
      return fetch(url, { signal: ctl.signal }).then(function (r) {
        clearTimeout(timeout); clearInterval(tick);
        var ct = r.headers.get("content-type") || "";
        if (r.status === 402 || r.status === 503 || ct.indexOf("json") >= 0) {
          return r.text().then(function (tx) {
            var wait = r.status === 503 ? 12 : 45;
            var m = /Retry after (\d+)s/i.exec(tx || "");
            if (m) wait = parseInt(m[1], 10);
            throw { rate: wait, busy: r.status === 503 };
          });
        }
        if (!r.ok) throw { http: r.status };
        return r.blob();
      }).then(function (blob) {
        var secs = Math.round((Date.now() - started) / 1000);
        var objUrl = URL.createObjectURL(blob);
        var img = new Image();
        img.onload = function () {
          state.lastRender = { url: objUrl, blob: blob, prompt: (state.outputs.generic || {}).text || prompt, idea: ($("imgIdea").value || "").trim(),
            seed: state.seed, model: state.model, aspect: a.id, w: img.naturalWidth, h: img.naturalHeight, secs: secs };
          $("imgOutImg").src = objUrl;
          $("imgMeta").innerHTML = "<b>" + t("modelLabel") + "</b> " + state.model + " · <b>" + t("seedLabel") + "</b> " + state.seed +
            " · <b>" + t("sizeLabel") + "</b> " + img.naturalWidth + "×" + img.naturalHeight + " · <b>" + t("timeLabel") + "</b> " + secs + "s";
          $("imgResult").classList.remove("hidden");
          setStatus(t("imgDone").replace("{s}", secs), "ok");
          saveToGallery(state.lastRender, img);
          finishRender();
        };
        img.onerror = function () { setStatus(t("imgErrModel"), "err"); finishRender(); };
        img.src = objUrl;
      }).catch(function (e) {
        clearTimeout(timeout); clearInterval(tick);
        if (e && e.rate) {
          state.cooldownUntil = Date.now() + e.rate * 1000;
          if (attempt < 3 && !ctl.signal.aborted) {
            var wait = Math.min(60, Math.max(8, e.rate));
            var left = wait;
            setStatus(t(e.busy ? "imgBusy" : "imgRate").replace("{s}", left).replace("{n}", attempt), "err");
            var cd = setInterval(function () {
              left--;
              if (left <= 0 || ctl.signal.aborted) { clearInterval(cd); return; }
              setStatus(t(e.busy ? "imgBusy" : "imgRate").replace("{s}", left).replace("{n}", attempt), "err");
            }, 1000);
            return waitMs(wait * 1000).then(function (go) {
              clearInterval(cd);
              if (go) return tryOnce();
              setStatus(t("imgCancelled"), "err"); finishRender();
            });
          }
          setStatus(t(e.busy ? "imgBusy" : "imgRate").replace("{s}", e.rate).replace("{n}", attempt), "err");
          var rb = $("imgRetry"); rb.classList.remove("hidden"); rb.textContent = t("imgRetry");
          finishRender();
        } else if (ctl.signal.aborted && ctl.signal.reason === "timeout") { setStatus(t("imgErrTimeout"), "err"); finishRender(); }
        else if (ctl.signal.aborted) { setStatus(t("imgCancelled"), "err"); finishRender(); }
        else if (e && e.http) { setStatus(t("imgErrModel") + " (HTTP " + e.http + ")", "err"); finishRender(); }
        else { setStatus(t("imgErrNet"), "err"); finishRender(); }
      });
    }
    tryOnce();
  }
  function finishRender() {
    state.busy = false;
    $("imgCancel").classList.add("hidden");
    $("imgProg").classList.add("hidden");
    updateGenButton();
  }

  /* ---- gallery -------------------------------------------------------- */
  function saveToGallery(item, imgEl) {
    try {
      var max = 1024, scale = Math.min(1, max / Math.max(imgEl.naturalWidth, imgEl.naturalHeight));
      var c = document.createElement("canvas");
      c.width = Math.round(imgEl.naturalWidth * scale); c.height = Math.round(imgEl.naturalHeight * scale);
      c.getContext("2d").drawImage(imgEl, 0, 0, c.width, c.height);
      item.dataUrl = c.toDataURL("image/jpeg", 0.85);
    } catch (e) { item.dataUrl = ""; }
    gallery.unshift(item);
    if (gallery.length > 8) gallery = gallery.slice(0, 8);
    try {
      localStorage.setItem("pf-img-gallery", JSON.stringify(gallery.map(function (g) {
        return { dataUrl: g.dataUrl, prompt: g.prompt, idea: g.idea, seed: g.seed, model: g.model, aspect: g.aspect };
      })));
    } catch (e) { /* quota: session gallery still works */ }
    renderGallery();
  }
  function loadGallery() {
    try {
      var raw = JSON.parse(localStorage.getItem("pf-img-gallery") || "[]");
      gallery = raw.filter(function (g) { return g && g.dataUrl; }).map(function (g) {
        g.url = g.dataUrl; return g;
      });
    } catch (e) { gallery = []; }
    renderGallery();
  }
  function renderGallery() {
    var g = $("imgGallery"); if (!g) return;
    $("imgGalleryEmpty").classList.toggle("hidden", gallery.length > 0);
    g.innerHTML = "";
    gallery.forEach(function (item, i) {
      var b = document.createElement("button"); b.type = "button";
      b.innerHTML = '<img alt="" src="' + item.url + '"><span class="cap">' + escapeHtml(item.idea || item.prompt || "") + "</span>";
      b.onclick = function () { openLightbox(i); };
      g.appendChild(b);
    });
  }
  function escapeHtml(s) { return String(s || "").replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function openLightbox(i) {
    var item = gallery[i]; if (!item) return;
    state.lightItem = item;
    $("imgLightImg").src = item.url;
    $("imgLight").classList.remove("hidden");
  }

  /* ---- first-frame handoff -------------------------------------------- */
  function toVideo(item) {
    var idea = item ? (item.idea || "") : ($("imgIdea").value || "").trim();
    var prompt = item ? (item.prompt || "") : ((state.outputs.generic || {}).text || "");
    var thumb = item ? item.url : (state.lastRender ? state.lastRender.url : "");
    var ideaEl = $("idea");
    if (ideaEl && idea) ideaEl.value = idea;
    var old = $("firstRef"); if (old) old.remove();
    var ref = document.createElement("div");
    ref.className = "firstref"; ref.id = "firstRef";
    ref.innerHTML = (thumb ? '<img alt="" src="' + thumb + '">' : "") +
      '<div class="frtxt"><b>' + t("imgFirstRefTitle") + "</b>" + t("imgFirstRefNote") +
      (prompt ? '<br><span style="opacity:.75">' + escapeHtml(prompt.slice(0, 220)) + (prompt.length > 220 ? "…" : "") + "</span>" : "") + "</div>" +
      (thumb ? '<a class="btn" download="promptforge-first-frame.jpg" href="' + thumb + '">' + t("imgDlImg") + "</a>" : "") +
      '<button class="btn" type="button" id="firstRefRemove">' + t("imgFirstRefRemove") + "</button>";
    ideaEl.parentNode.insertBefore(ref, ideaEl);
    $("firstRefRemove").onclick = function () { ref.remove(); };
    setMode("video");
    var ts = $("toolstart"); if (ts) ts.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(function () { ideaEl.focus(); }, 450);
  }

  /* ---- mode switching --------------------------------------------------- */
  function setMode(m) {
    state.mode = m;
    $("modeVideo").classList.toggle("on", m === "video");
    $("modeImage").classList.toggle("on", m === "image");
    $("modeVideo").setAttribute("aria-selected", m === "video");
    $("modeImage").setAttribute("aria-selected", m === "image");
    $("videoTool").classList.toggle("hidden", m !== "video");
    $("imageTool").classList.toggle("hidden", m !== "image");
    try { localStorage.setItem("pf-mode", m); } catch (e) {}
    if (m === "image") updateGenButton();
  }

  /* ---- UI construction --------------------------------------------------- */
  function chip(parent, label, on, onclick, cls, attrs) {
    var b = document.createElement("button");
    b.type = "button"; b.className = cls || "imgchip"; if (on) b.classList.add("on");
    b.innerHTML = label;
    if (attrs) Object.keys(attrs).forEach(function (k) { b.setAttribute(k, attrs[k]); });
    b.onclick = onclick; parent.appendChild(b); return b;
  }
  function buildControls() {
    var L = lang();
    var ex = $("imgExamples"); ex.innerHTML = "";
    [["exSea", "portrait", "9:16", { en: "a young woman in a cream cardigan by the sea, turning back to the camera at golden hour", zh: "黄昏海边，穿奶油色开衫的女孩回头看镜头" }],
     ["exRamen", "street", "9:16", { en: "a tiny ramen stall in a rainy neon alley at night, steam rising into pink light", zh: "雨夜霓虹小巷里的拉面摊，蒸汽升进粉色灯光" }],
     ["exSummit", "landscape", "16:9", { en: "sunrise over a sea of clouds from a mountain summit, first light on the peaks", zh: "山顶云海日出，第一缕光落在峰顶" }],
     ["exPerfume", "product", "4:5", { en: "a glass perfume bottle on wet black stone with one white flower", zh: "黑色湿石上的玻璃香水瓶，旁边一朵白花" }]]
    .forEach(function (e) {
      chip(ex, t(e[0]), false, function () {
        $("imgIdea").value = e[3][L] || e[3].en;
        state.styleId = e[1]; state.aspectId = e[2];
        buildControls(); build();
      });
    });
    var st = $("imgStyles"); st.innerHTML = "";
    STYLES.forEach(function (s) {
      chip(st, t("style" + s.id.charAt(0).toUpperCase() + s.id.slice(1)), state.styleId === s.id, function () { state.styleId = s.id; buildControls(); if (state.built) build(); });
    });
    var lk = $("imgLooks"); lk.innerHTML = "";
    chip(lk, t("lookNone"), state.lookId === "", function () { state.lookId = ""; buildControls(); if (state.built) build(); }, "lookchip");
    ((E.shelf && E.shelf.looks) || []).forEach(function (l) {
      var pal = l.palette || {};
      var sw = '<span class="sw"><i style="background:' + (pal.bg || "#333") + '"></i><i style="background:' + (pal.accent || "#888") + '"></i><i style="background:' + (pal.fg || "#ddd") + '"></i></span>';
      chip(lk, sw + escapeHtml(l.name), state.lookId === l.id, function () { state.lookId = l.id; buildControls(); if (state.built) build(); }, "lookchip");
    });
    var li = $("imgLights"); li.innerHTML = "";
    LIGHTS.forEach(function (l) {
      chip(li, l.id === "auto" ? t("lightAuto") : (l.name[L] || l.name.en), state.lightId === l.id, function () { state.lightId = l.id; buildControls(); if (state.built) build(); });
    });
    var le = $("imgLenses"); le.innerHTML = "";
    lensOptions().forEach(function (l) {
      chip(le, l.id === "auto" ? t("lensAuto") : (l.name[L] || l.name.en), state.lensId === l.id, function () { state.lensId = l.id; buildControls(); if (state.built) build(); });
    });
    var as = $("imgAspects"); as.innerHTML = "";
    ASPECTS.forEach(function (a) {
      var wpx = Math.max(8, Math.round(16 * a.w / Math.max(a.w, a.h))), hpx = Math.max(8, Math.round(16 * a.h / Math.max(a.w, a.h)));
      chip(as, '<span class="ratio" style="width:' + wpx + "px;height:" + hpx + 'px"></span>' + a.id, state.aspectId === a.id, function () { state.aspectId = a.id; buildControls(); if (state.built) build(); });
    });
    var dl = $("imgDialects"); dl.innerHTML = "";
    DIALECTS.forEach(function (d) {
      chip(dl, d.name[L] || d.name.en, state.dialect === d.id, function () { showDialect(d.id); }, "imgchip", { "data-d": d.id });
    });
  }
  function applyI18n() {
    document.querySelectorAll("[data-img]").forEach(function (el) { el.textContent = t(el.getAttribute("data-img")); });
    document.querySelectorAll("[data-img-ph]").forEach(function (el) { el.setAttribute("placeholder", t(el.getAttribute("data-img-ph"))); });
    buildControls();
    if (state.built) { showDialect(state.dialect); }
    updateKeyStatus(); updateGenButton();
  }
  function updateKeyStatus() {
    var has = !!apiKey();
    $("imgKeyStatus").textContent = has ? t("imgKeySaved") : t("imgKeyNone");
    $("imgKeyClear").classList.toggle("hidden", !has);
  }
  function copyText(txt, noteEl) {
    function done() { if (noteEl) { noteEl.textContent = t("imgCopied"); setTimeout(function () { noteEl.textContent = ""; }, 2200); } }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, function () { fallback(); });
    else fallback();
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta);
      ta.select(); try { document.execCommand("copy"); } catch (e) {} ta.remove(); done();
    }
  }
  function loadModels() {
    fetch("https://image.pollinations.ai/models").then(function (r) { return r.json(); }).then(function (arr) {
      if (!Array.isArray(arr) || !arr.length) return;
      var sel = $("imgModel"); sel.innerHTML = "";
      arr.forEach(function (m) {
        var name = typeof m === "string" ? m : (m.name || m.id || "");
        if (!name) return;
        var o = document.createElement("option"); o.value = name; o.textContent = name; sel.appendChild(o);
      });
      if (sel.options.length) { state.model = sel.value; }
    }).catch(function () { /* keep sana fallback already in the select */ });
  }

  function init() {
    if (!$("imageTool")) return;
    $("modeVideo").onclick = function () { setMode("video"); };
    $("modeImage").onclick = function () { setMode("image"); };
    var cta = document.querySelector(".cta-primary");
    if (cta) cta.addEventListener("click", function () { setMode("video"); });
    $("imgBuild").onclick = build;
    $("imgIdea").addEventListener("keydown", function (e) { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") build(); });
    $("imgOut").addEventListener("input", function () {
      state.outputs[state.dialect] = { text: $("imgOut").value, neg: $("imgNeg").value };
      $("imgEditedNote").textContent = t("imgEdited");
      if (state.built) runChecks();
    });
    $("imgNeg").addEventListener("input", function () {
      if (state.outputs[state.dialect]) state.outputs[state.dialect].neg = $("imgNeg").value;
      if (state.built) runChecks();
    });
    $("imgCopy").onclick = function () { copyText($("imgOut").value, $("imgCopiedNote")); };
    $("imgCopyNeg").onclick = function () { copyText($("imgNeg").value, $("imgCopiedNote")); };
    $("imgDl").onclick = function () {
      var d = DIALECTS.find(function (x) { return x.id === state.dialect; });
      var txt = $("imgOut").value + ($("imgNeg").value ? "\n\nNegative: " + $("imgNeg").value : "");
      var blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
      var a = document.createElement("a"); a.href = URL.createObjectURL(blob);
      a.download = "promptforge-image-" + d.id + ".txt"; a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    };
    $("imgToVideo").onclick = function () { toVideo(null); };
    $("imgGen").onclick = function () { renderPreview(false); };
    $("imgRetry").onclick = function () { renderPreview(false); };
    $("imgCancel").onclick = function () { if (state.abort) state.abort.abort(); };
    $("imgDlImg").onclick = function () {
      if (!state.lastRender) return;
      var a = document.createElement("a"); a.href = state.lastRender.url;
      a.download = "promptforge-" + state.lastRender.seed + ".jpg"; a.click();
    };
    $("imgCopyPrompt2").onclick = function () { if (state.lastRender) copyText(state.lastRender.prompt, $("imgCopiedNote")); };
    $("imgToVideo2").onclick = function () { toVideo(state.lastRender); };
    $("imgSeedRandom").onchange = function () {
      state.seedRandom = $("imgSeedRandom").checked;
      $("imgSeed").disabled = state.seedRandom;
    };
    $("imgModel").onchange = function () { state.model = $("imgModel").value; };
    $("imgKeySave").onclick = function () {
      var v = ($("imgKey").value || "").trim();
      if (!v) return;
      try { localStorage.setItem("pf-pollinations-key", v); } catch (e) {}
      $("imgKey").value = ""; updateKeyStatus(); updateGenButton();
    };
    $("imgKeyClear").onclick = function () {
      try { localStorage.removeItem("pf-pollinations-key"); } catch (e) {}
      updateKeyStatus(); updateGenButton();
    };
    $("imgLightClose").onclick = function () { $("imgLight").classList.add("hidden"); };
    $("imgLight").addEventListener("click", function (e) { if (e.target === $("imgLight")) $("imgLight").classList.add("hidden"); });
    $("imgLightDl").onclick = function () {
      if (!state.lightItem) return;
      var a = document.createElement("a"); a.href = state.lightItem.url;
      a.download = "promptforge-" + (state.lightItem.seed || "preview") + ".jpg"; a.click();
    };
    $("imgLightVideo").onclick = function () { $("imgLight").classList.add("hidden"); toVideo(state.lightItem); };
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") $("imgLight").classList.add("hidden"); });

    applyI18n();
    loadGallery();
    loadModels();
    var saved = "video";
    try { saved = localStorage.getItem("pf-mode") || "video"; } catch (e) {}
    setMode(saved === "image" ? "image" : "video");
    new MutationObserver(function () { applyI18n(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
