/* 小说封面风格转换器 - 纯前端实现 */
(function(){
  const $ = (sel)=>document.querySelector(sel);
  const canvas = $('#canvas');
  const ctx = canvas.getContext('2d');
  const off = document.createElement('canvas');
  const offCtx = off.getContext('2d');

  const els = {
    file: $('#fileInput'),
    preset: $('#preset'),
    title: $('#title'),
    subtitle: $('#subtitle'),
    author: $('#author'),
    titlePosition: $('#titlePosition'),
    textAlign: $('#textAlign'),
    primary: $('#primaryColor'),
    secondary: $('#secondaryColor'),
    textColor: $('#textColor'),
    randomize: $('#randomize'),
    reset: $('#reset'),
    size: $('#canvasSize'),
    grid: $('#toggleGrid'),
    dlPng: $('#downloadPng'),
    dlJpg: $('#downloadJpg')
  };

  let state = {
    img: null,
    showGrid: false,
    seed: Math.random()*1e9|0
  };

  // 预设定义
  const PRESETS = {
    fantasy: {
      name: '奇幻',
      palette: ['#2a4c7f','#7fc7ff','#e3f2ff'],
      text: '#f5fbff',
      filter: 'contrast(1.08) saturate(1.15) hue-rotate(10deg)',
      vignette: 0.25, grain: 0.08, duotone: false, frame: true, serifTitle: true
    },
    romance: {
      name: '言情',
      palette: ['#ff6f91','#ffd1dc','#fff3f6'],
      text: '#3a0e1a',
      filter: 'brightness(1.05) saturate(1.2)',
      vignette: 0.15, grain: 0.04, duotone: false, frame: false, serifTitle: false
    },
    scifi: {
      name: '科幻',
      palette: ['#00d1ff','#0040ff','#0b0c10'],
      text: '#e6f7ff',
      filter: 'contrast(1.2) saturate(1.1) hue-rotate(190deg)',
      vignette: 0.35, grain: 0.06, duotone: true, frame: false, serifTitle: false
    },
    mystery: {
      name: '悬疑',
      palette: ['#0d1b2a','#415a77','#e0e1dd'],
      text: '#e0e1dd',
      filter: 'contrast(1.15) saturate(0.9) brightness(0.98)',
      vignette: 0.4, grain: 0.09, duotone: false, frame: true, serifTitle: true
    },
    historical: {
      name: '古风',
      palette: ['#5b8c5a','#f2d7b6','#e9e3d5'],
      text: '#2b2b2b',
      filter: 'sepia(0.12) contrast(1.05) saturate(1.05)',
      vignette: 0.2, grain: 0.05, duotone: false, frame: true, serifTitle: true
    },
    minimal: {
      name: '极简',
      palette: ['#111111','#f2f2f2','#cccccc'],
      text: '#111111',
      filter: 'contrast(1.0) saturate(0.9) brightness(1.0)',
      vignette: 0.1, grain: 0.02, duotone: false, frame: false, serifTitle: false
    },
    wuxia: {
      name: '武侠',
      palette: ['#1f2833','#c5c6c7','#66fcf1'],
      text: '#f9fbff',
      filter: 'grayscale(0.2) contrast(1.1) saturate(1.05)',
      vignette: 0.3, grain: 0.07, duotone: false, frame: true, serifTitle: true
    }
  };

  function setCanvasSizeFromSelect(){
    const val = els.size.value; // e.g. 1200x1800
    const [w,h] = val.split('x').map(Number);
    canvas.width = w; canvas.height = h;
    off.width = w; off.height = h;
  }

  // 工具函数
  const clamp = (v,min,max)=>Math.max(min,Math.min(max,v));
  function hexToRgb(hex){
    const x = hex.replace('#','');
    const int = parseInt(x.length===3 ? x.split('').map(c=>c+c).join('') : x, 16);
    return { r:(int>>16)&255, g:(int>>8)&255, b:int&255 };
  }
  function rgbToHex({r,g,b}){
    const to2 = n=>n.toString(16).padStart(2,'0');
    return `#${to2(r)}${to2(g)}${to2(b)}`;
  }
  function lerp(a,b,t){return a + (b-a)*t}
  function lerpColor(c1,c2,t){
    const A = hexToRgb(c1), B = hexToRgb(c2);
    return rgbToHex({
      r: clamp(Math.round(lerp(A.r,B.r,t)),0,255),
      g: clamp(Math.round(lerp(A.g,B.g,t)),0,255),
      b: clamp(Math.round(lerp(A.b,B.b,t)),0,255)
    });
  }
  function luminance(hex){
    const {r,g,b} = hexToRgb(hex);
    const [R,G,B] = [r,g,b].map(v=>{
      v/=255; return v<=0.03928? v/12.92 : Math.pow((v+0.055)/1.055,2.4);
    });
    return 0.2126*R + 0.7152*G + 0.0722*B;
  }
  function autoTextColor(bg){
    return luminance(bg) > 0.5 ? '#111111' : '#ffffff';
  }
  function seededRandom(seed){
    // xorshift32
    let x = seed|0; x ^= x<<13; x ^= x>>>17; x ^= x<<5; return (x>>>0)/4294967296;
  }

  function drawGrid(){
    const w = canvas.width, h = canvas.height;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    const cols = 6, rows = 9;
    for(let i=1;i<cols;i++){
      const x = (w/cols)*i; ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,h); ctx.stroke();
    }
    for(let j=1;j<rows;j++){
      const y = (h/rows)*j; ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y); ctx.stroke();
    }
    ctx.restore();
  }

  function drawVignette(intensity){
    if(intensity<=0) return;
    const w = canvas.width, h = canvas.height;
    const g = ctx.createRadialGradient(w/2,h/2,Math.min(w,h)*0.1, w/2,h/2, Math.max(w,h)*0.7);
    g.addColorStop(0,'rgba(0,0,0,0)');
    g.addColorStop(1,`rgba(0,0,0,${clamp(intensity,0,0.95)})`);
    ctx.fillStyle = g; ctx.fillRect(0,0,w,h);
  }

  function drawGrain(amount, seed){
    if(amount<=0) return;
    const w = canvas.width, h = canvas.height;
    const n = off; const nctx = offCtx;
    n.width = w; n.height = h;
    const img = nctx.createImageData(w,h);
    let r = seed|0;
    for(let i=0;i<img.data.length;i+=4){
      // 简单噪声
      r = (1664525*r + 1013904223)>>>0; const v = r & 255;
      const g = (v/255 - 0.5) * amount * 255 * 2;
      img.data[i] = img.data[i+1] = img.data[i+2] = 128 + g;
      img.data[i+3] = 30; // 低不透明度
    }
    nctx.putImageData(img,0,0);
    ctx.drawImage(n,0,0);
  }

  function drawFrame(color){
    const w = canvas.width, h = canvas.height;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = Math.max(4, Math.floor(Math.min(w,h)*0.01));
    const pad = ctx.lineWidth/2 + Math.min(w,h)*0.02;
    ctx.strokeRect(pad,pad,w-pad*2,h-pad*2);
    ctx.restore();
  }

  function drawDuotone(img, c1, c2){
    const w = canvas.width, h = canvas.height;
    off.width = w; off.height = h;
    // 先将图像适配画布
    const {dx,dy,dw,dh} = fitCover(img.width,img.height,w,h);
    offCtx.clearRect(0,0,w,h);
    offCtx.drawImage(img,dx,dy,dw,dh);
    const data = offCtx.getImageData(0,0,w,h);
    for(let i=0;i<data.data.length;i+=4){
      const r=data.data[i], g=data.data[i+1], b=data.data[i+2];
      const lum = (0.2126*r + 0.7152*g + 0.0722*b)/255; // 0..1
      const hex = hexToRgb(lerpColor(c1,c2,lum));
      data.data[i] = hex.r; data.data[i+1]=hex.g; data.data[i+2]=hex.b; // A 保持
    }
    offCtx.putImageData(data,0,0);
    ctx.drawImage(off,0,0);
  }

  function fitCover(sw,sh,dw,dh){
    const sr = sw/sh, dr = dw/dh;
    let w,h,dx,dy;
    if(sr>dr){ // source wider
      h = dh; w = h*sr; dx = (dw-w)/2; dy = 0;
    }else{
      w = dw; h = w/sr; dx = 0; dy = (dh-h)/2;
    }
    return {dx,dy,dw:w,dh:h};
  }

  function pickPalette(preset){
    const p = PRESETS[preset] || PRESETS.fantasy;
    let [a,b,c] = p.palette;
    // 如果用户自定义颜色，覆盖
    if(els.primary.value) a = els.primary.value;
    if(els.secondary.value) b = els.secondary.value;
    const text = els.textColor.value || p.text || autoTextColor(b);
    return {a,b,c,text};
  }

  function render(){
    const presetKey = els.preset.value;
    const preset = PRESETS[presetKey];
    const {a,b,c,text} = pickPalette(presetKey);
    const w = canvas.width, h = canvas.height;
    // 背景渐变
    const bg = ctx.createLinearGradient(0,0,w,h);
    bg.addColorStop(0,a); bg.addColorStop(1,b);
    ctx.fillStyle = bg; ctx.fillRect(0,0,w,h);

    // 主图
    if(state.img){
      ctx.save();
      ctx.filter = preset.filter || 'none';
      if(preset.duotone){
        drawDuotone(state.img, a, b);
      }else{
        const fit = fitCover(state.img.width, state.img.height, w, h);
        ctx.drawImage(state.img, fit.dx, fit.dy, fit.dw, fit.dh);
      }
      ctx.restore();
    }

    // 叠加轻微色彩罩
    ctx.fillStyle = c + (c.length===7? '88': '');
    ctx.globalAlpha = 0.12; ctx.fillRect(0,0,w,h); ctx.globalAlpha=1;

    // 暗角 & 颗粒 & 边框
    drawVignette(preset.vignette);
    drawGrain(preset.grain*100, state.seed);
    if(preset.frame) drawFrame(lerpColor(a,b,0.3));

    // 排版
    drawTypography({textColor: text, serifTitle: preset.serifTitle});

    if(state.showGrid) drawGrid();
  }

  function drawTypography({textColor, serifTitle}){
    const w = canvas.width, h = canvas.height;
    const title = els.title.value.trim();
    const subtitle = els.subtitle.value.trim();
    const author = els.author.value.trim();
    const align = els.textAlign.value;
    const pos = els.titlePosition.value; // top/center/bottom

    // 基础字号（自适应）
    const base = Math.min(w,h);
    const titleSize = clamp(Math.round(base*0.12), 42, 160);
    const subSize   = clamp(Math.round(titleSize*0.45), 18, 72);
    const authorSize= clamp(Math.round(titleSize*0.35), 16, 60);

    ctx.save();
    ctx.fillStyle = textColor;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';

    const titleFont = serifTitle ? `700 ${titleSize}px Georgia,Times,serif` : `800 ${titleSize}px -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif`;
    const subtitleFont = `400 ${subSize}px -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif`;
    const authorFont = `600 ${authorSize}px -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif`;

    // 计算位置
    const padX = Math.round(w*0.08);
    const areaTop = pos==='top'? Math.round(h*0.18) : pos==='center'? Math.round(h*0.5) : Math.round(h*0.78);
    const x = align==='left'? padX : align==='right'? w-padX : w/2;

    // 阴影提升可读性
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = Math.round(titleSize*0.12);
    ctx.shadowOffsetY = Math.round(titleSize*0.04);

    // 多行标题自动断行
    const maxWidth = w - padX*2;
    const lines = wrapText(title, titleFont, maxWidth, 1.05);
    let y = areaTop - (lines.length-1)*titleSize*1.05/2;
    ctx.font = titleFont;
    for(const line of lines){ ctx.fillText(line, x, y); y += titleSize*1.05; }

    ctx.shadowBlur = Math.round(subSize*0.12);
    if(subtitle){
      ctx.font = subtitleFont; y += Math.round(subSize*0.6); ctx.fillText(subtitle, x, y);
    }
    if(author){
      ctx.font = authorFont; y += Math.round(authorSize*1.6); ctx.fillText(author, x, y);
    }

    ctx.restore();
  }

  function wrapText(text, font, maxWidth, lineHeight=1.2){
    if(!text) return [];
    ctx.save(); ctx.font = font;
    const words = [...text]; // 逐字更适合中日韩
    const lines = [];
    let line = '';
    for(const ch of words){
      const test = line + ch;
      const w = ctx.measureText(test).width;
      if(w > maxWidth && line){
        lines.push(line);
        line = ch;
      }else{
        line = test;
      }
    }
    if(line) lines.push(line);
    ctx.restore();
    return lines.slice(0,4); // 限 4 行防止溢出
  }

  // 事件绑定
  els.file.addEventListener('change', async (e)=>{
    const f = e.target.files?.[0]; if(!f) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = ()=>{ state.img = img; URL.revokeObjectURL(url); render(); };
    img.onerror = ()=>{ URL.revokeObjectURL(url); alert('无法加载该图片'); };
    img.src = url;
  });

  ['preset','title','subtitle','author','titlePosition','textAlign'].forEach(id=>{
    els[id].addEventListener('input', render);
  });

  ['primary','secondary','textColor'].forEach(id=>{
    els[id].addEventListener('input', render);
  });

  els.randomize.addEventListener('click', ()=>{
    // 基于当前预设做轻微扰动
    state.seed = (Math.random()*1e9)|0;
    const p = PRESETS[els.preset.value];
    const rand = () => Math.random()*0.25+0.05; // 0.05-0.3
    // 简单颜色插值随机
    els.primary.value = lerpColor(p.palette[0], p.palette[1], rand());
    els.secondary.value = lerpColor(p.palette[1], p.palette[2]||p.palette[0], rand());
    els.textColor.value = '';
    render();
  });

  els.reset.addEventListener('click', ()=>{
    state.seed = (Math.random()*1e9)|0;
    els.primary.value = ''; els.secondary.value=''; els.textColor.value='';
    render();
  });

  els.size.addEventListener('change', ()=>{ setCanvasSizeFromSelect(); render(); });
  els.grid.addEventListener('click', ()=>{ state.showGrid = !state.showGrid; render(); });

  els.dlPng.addEventListener('click', ()=>download('png'));
  els.dlJpg.addEventListener('click', ()=>download('jpg'));

  function download(type){
    const name = sanitizeFilename(`${els.title.value || 'cover'}_${els.preset.value}.${type}`);
    const link = document.createElement('a');
    if(type==='png') link.href = canvas.toDataURL('image/png');
    else link.href = canvas.toDataURL('image/jpeg', 0.92);
    link.download = name; link.click();
  }

  function sanitizeFilename(s){
    return s.replace(/\s+/g,'_').replace(/[^\w\-\.\u4e00-\u9fa5]/g,'');
  }

  // 初始化
  function init(){
    setCanvasSizeFromSelect();
    // 设定默认颜色值方便用户感知
    const p = PRESETS[els.preset.value];
    els.primary.value = p.palette[0];
    els.secondary.value = p.palette[1];
    els.textColor.value = p.text || autoTextColor(p.palette[1]);
    render();
  }

  init();
})();

