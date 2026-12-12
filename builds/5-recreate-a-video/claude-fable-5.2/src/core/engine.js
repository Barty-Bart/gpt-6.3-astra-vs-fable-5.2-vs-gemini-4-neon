// Film engine: loads scene modules from the timeline, renders each active scene into its own HDR layer
// (with optional temporal-supersampled motion blur), runs a shared post chain (bloom / tonemap / grade /
// vignette / grain), then blends neighbouring scenes with a transition shader and encodes to sRGB.
//
// Everything is a pure function of the frame number -> deterministic offline rendering.
import * as THREE from 'three';
import { SCENES, FPS, W, H, DURATION } from '../timeline.js';
import { GLSL, clamp } from './util.js';

const FS_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class Engine {
  constructor({ canvas, overlayRoot, only = null }) {
    this.canvas = canvas;
    this.overlayRoot = overlayRoot;
    this.only = only; // render a single scene in isolation (dev)
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W, H, false);
    this.renderer.autoClear = true;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; // only applies when drawing to the canvas
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.scenes = new Map(); // id -> {def, mod, ctx, rt...}
    this._fsGeo = new THREE.PlaneGeometry(2, 2);
    this._fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._fsMesh = new THREE.Mesh(this._fsGeo, null);
    this._fsMesh.frustumCulled = false;
    this._fsScene = new THREE.Scene();
    this._fsScene.add(this._fsMesh);
    this._texLoader = new THREE.TextureLoader();
    this._buildPost();
  }

  makeRT(w = W, h = H, { samples = 0, depth = false, type = THREE.HalfFloatType, filter = THREE.LinearFilter, mip = false } = {}) {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type, format: THREE.RGBAFormat, minFilter: mip ? THREE.LinearMipmapLinearFilter : filter, magFilter: filter,
      depthBuffer: depth, stencilBuffer: false, samples, generateMipmaps: mip,
    });
    rt.texture.colorSpace = THREE.NoColorSpace;
    return rt;
  }

  /** Draw a full-screen pass with `material` into `target` (null = canvas). */
  pass(material, target = null, clear = true) {
    const r = this.renderer;
    this._fsMesh.material = material;
    const prevAuto = r.autoClear;
    r.autoClear = clear;
    r.setRenderTarget(target);
    r.render(this._fsScene, this._fsCam);
    r.autoClear = prevAuto;
  }

  /** Convenience: build a full-screen ShaderMaterial. Fragment gets `varying vec2 vUv`. */
  fsMaterial(fragmentShader, uniforms = {}, extra = {}) {
    return new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
  }

  loadTexture(url, { srgb = true, repeat = false, mip = true, flipY = true } = {}) {
    return new Promise((resolve, reject) => {
      this._texLoader.load(url, (tex) => {
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.generateMipmaps = mip;
        tex.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
        tex.anisotropy = 8;
        tex.flipY = flipY;
        tex.needsUpdate = true;
        resolve(tex);
      }, undefined, (e) => reject(new Error('texture load failed: ' + url)));
    });
  }

  /** Load one frame of a pre-rendered image sequence (e.g. a Blender layer) as a texture. Caller disposes. */
  async loadFrameTexture(url, { srgb = true } = {}) {
    const res = await fetch(url);
    if (!res.ok) return null;
    const bmp = await createImageBitmap(await res.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const tex = new THREE.Texture(bmp);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.flipY = false;
    tex.needsUpdate = true;
    tex.userData.bitmap = bmp;
    return tex;
  }

  async init() {
    const defs = this.only ? SCENES.filter((s) => this.only.includes(s.id)) : SCENES;
    for (const def of defs) {
      let mod;
      try {
        mod = (await import(`../scenes/${def.file}`)).default;
      } catch (e) {
        console.warn(`[engine] scene "${def.id}" not available (${e.message}); using placeholder`);
        mod = placeholderScene(def);
      }
      const overlay = document.createElement('div');
      overlay.className = 'scene-overlay';
      overlay.dataset.scene = def.id;
      overlay.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden;display:none;pointer-events:none;`;
      this.overlayRoot.appendChild(overlay);
      const ctx = {
        THREE, engine: this, renderer: this.renderer, W, H, FPS, DURATION, def, overlay,
        start: def.start, end: def.end,
        makeRT: this.makeRT.bind(this), pass: this.pass.bind(this), fsMaterial: this.fsMaterial.bind(this),
        loadTexture: this.loadTexture.bind(this), loadFrameTexture: this.loadFrameTexture.bind(this),
      };
      const entry = {
        def, mod, ctx, overlay,
        sceneRT: this.makeRT(W, H, { samples: mod.msaa ?? 4, depth: true }),
        accumRT: null,
        outRT: this.makeRT(W, H),
      };
      await mod.init?.(ctx);
      this.scenes.set(def.id, entry);
    }
    if (document.fonts?.ready) await document.fonts.ready;
  }

  /** which scenes are active at time t, with blend weights */
  active(t) {
    const list = [...this.scenes.values()];
    if (this.only) {
      // dev: show whichever of the selected scenes is nominally active (or nearest), no transitions unless both loaded
      if (list.length === 1) return { a: list[0], b: null, w: 0, type: 'cut' };
    }
    let idx = list.findIndex((s) => t >= s.def.start && t < s.def.end);
    if (idx < 0) idx = t < list[0].def.start ? 0 : list.length - 1;
    const cur = list[idx];
    const xin = cur.def.xin, prev = list[idx - 1];
    if (prev && xin && xin.dur > 0 && t < cur.def.start + xin.dur / 2) {
      return { a: prev, b: cur, w: clamp((t - (cur.def.start - xin.dur / 2)) / xin.dur), type: xin.type || 'fade', x: xin };
    }
    const next = list[idx + 1], xout = next?.def.xin;
    if (next && xout && xout.dur > 0 && t >= next.def.start - xout.dur / 2) {
      return { a: cur, b: next, w: clamp((t - (next.def.start - xout.dur / 2)) / xout.dur), type: xout.type || 'fade', x: xout };
    }
    return { a: cur, b: null, w: 0, type: 'cut' };
  }

  async renderFrame(frame) {
    const t = frame / FPS;
    const { a, b, w, type, x } = this.active(t);
    for (const s of this.scenes.values()) if (s !== a && s !== b) s.overlay.style.display = 'none';
    await this._renderScene(a, t, frame);
    if (b) await this._renderScene(b, t, frame);
    // overlay opacities follow the transition weight
    const wEase = w * w * (3 - 2 * w);
    a.overlay.style.display = 'block';
    a.overlay.style.opacity = b ? String(type === 'cut' ? 1 : 1 - wEase) : '1';
    if (b) { b.overlay.style.display = 'block'; b.overlay.style.opacity = String(wEase); }
    // final composite
    const u = this.finalMat.uniforms;
    u.tA.value = a.outRT.texture;
    u.tB.value = b ? b.outRT.texture : a.outRT.texture;
    u.uMix.value = b ? w : 0;
    u.uType.value = { cut: 0, fade: 1, zoomfade: 2, wipeup: 3, dipwhite: 4, dipblack: 5, blurfade: 6, wipedown: 7 }[type] ?? 1;
    u.uTime.value = t;
    u.uSeed.value = frame;
    u.uParam.value = x?.param ?? 1;
    this.pass(this.finalMat, null);
    this.renderer.getContext().flush();
  }

  async _renderScene(s, t, frame) {
    const { mod, ctx } = s;
    const r = this.renderer;
    await mod.update?.(ctx, t, frame);
    const mb = mod.mblur?.(t) || null;
    const n = mb ? Math.max(1, mb.samples | 0) : 1;
    let src = s.sceneRT;
    if (n > 1) {
      if (!s.accumRT) s.accumRT = this.makeRT(W, H, { type: THREE.FloatType });
      const shutter = mb.shutter ?? 0.5;
      r.setRenderTarget(s.accumRT); r.setClearColor(0x000000, 0); r.clear();
      for (let i = 0; i < n; i++) {
        const ts = t + ((i + 0.5) / n - 0.5) * shutter / FPS;
        r.setRenderTarget(s.sceneRT); r.setClearColor(0x000000, 1); r.clear();
        mod.render(ctx, ts, s.sceneRT, i);
        this.accMat.uniforms.tSrc.value = s.sceneRT.texture;
        this.accMat.uniforms.uW.value = 1 / n;
        this.pass(this.accMat, s.accumRT, false);
      }
      src = s.accumRT;
    } else {
      r.setRenderTarget(s.sceneRT); r.setClearColor(0x000000, 1); r.clear();
      mod.render(ctx, t, s.sceneRT, 0);
    }
    r.setRenderTarget(null);
    this._post(src, s.outRT, mod.post?.(t) ?? {}, t, frame);
  }

  _buildPost() {
    this.accMat = this.fsMaterial(/* glsl */ `uniform sampler2D tSrc; uniform float uW; varying vec2 vUv;
      void main(){ gl_FragColor = texture2D(tSrc, vUv) * uW; }`, { tSrc: { value: null }, uW: { value: 1 } },
      { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });

    // --- bloom chain ---
    this.bloomMips = [];
    let bw = W / 2, bh = H / 2;
    for (let i = 0; i < 6; i++) { this.bloomMips.push({ down: this.makeRT(bw, bh), up: this.makeRT(bw, bh) }); bw = Math.max(2, Math.round(bw / 2)); bh = Math.max(2, Math.round(bh / 2)); }
    this.preMat = this.fsMaterial(/* glsl */ `uniform sampler2D tSrc; uniform float uThr; uniform float uKnee; uniform vec2 uTexel; varying vec2 vUv;
      vec3 pre(vec2 uv){ vec3 c = min(texture2D(tSrc, uv).rgb, vec3(64.0)); float br = max(c.r, max(c.g, c.b));
        float soft = clamp(br - uThr + uKnee, 0.0, 2.0*uKnee); soft = soft*soft/(4.0*uKnee+1e-4);
        float k = max(soft, br - uThr) / max(br, 1e-4); return c * k; }
      void main(){ vec3 c = pre(vUv+uTexel*vec2(-1,-1)) + pre(vUv+uTexel*vec2(1,-1)) + pre(vUv+uTexel*vec2(-1,1)) + pre(vUv+uTexel*vec2(1,1));
        gl_FragColor = vec4(c*0.25, 1.0); }`, { tSrc: { value: null }, uThr: { value: 1 }, uKnee: { value: 0.5 }, uTexel: { value: new THREE.Vector2() } });
    this.downMat = this.fsMaterial(/* glsl */ `uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tSrc, vUv).rgb*4.0;
        c += texture2D(tSrc, vUv+uTexel*vec2(-1,-1)).rgb + texture2D(tSrc, vUv+uTexel*vec2(1,-1)).rgb + texture2D(tSrc, vUv+uTexel*vec2(-1,1)).rgb + texture2D(tSrc, vUv+uTexel*vec2(1,1)).rgb;
        gl_FragColor = vec4(c/8.0, 1.0); }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.upMat = this.fsMaterial(/* glsl */ `uniform sampler2D tSrc; uniform sampler2D tBase; uniform vec2 uTexel; uniform float uRadius; varying vec2 vUv;
      void main(){ vec2 d = uTexel; vec3 c = texture2D(tSrc, vUv).rgb*4.0;
        c += (texture2D(tSrc, vUv+vec2(d.x,0)).rgb + texture2D(tSrc, vUv-vec2(d.x,0)).rgb + texture2D(tSrc, vUv+vec2(0,d.y)).rgb + texture2D(tSrc, vUv-vec2(0,d.y)).rgb)*2.0;
        c += texture2D(tSrc, vUv+d).rgb + texture2D(tSrc, vUv-d).rgb + texture2D(tSrc, vUv+vec2(d.x,-d.y)).rgb + texture2D(tSrc, vUv+vec2(-d.x,d.y)).rgb;
        c /= 16.0; gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, c, uRadius), 1.0); }`,
      { tSrc: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 0.6 } });

    // --- grade: bloom add, CA, exposure, tonemap, contrast/saturation/tint, vignette, grain (output: display-linear) ---
    this.gradeMat = this.fsMaterial(/* glsl */ `
      uniform sampler2D tSrc; uniform sampler2D tBloom; uniform float uBloom; uniform vec3 uBloomTint; uniform float uExposure; uniform int uTonemap;
      uniform float uVignette; uniform float uVigSoft; uniform float uGrain; uniform float uCA; uniform float uSat; uniform float uContrast; uniform vec3 uTint; uniform vec3 uLift;
      uniform float uSeed; uniform vec2 uRes; uniform float uFade; uniform vec3 uFadeColor; uniform float uGamma;
      varying vec2 vUv;
      ${GLSL.hash}
      vec3 aces(vec3 x){ const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0); }
      vec3 RRTAndODTFit(vec3 v){ vec3 a = v*(v+0.0245786)-0.000090537; vec3 b = v*(0.983729*v+0.4329510)+0.238081; return a/b; }
      vec3 acesFitted(vec3 c){
        const mat3 inM = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777);
        const mat3 outM = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
        c = inM*c; c = RRTAndODTFit(c); c = outM*c; return clamp(c,0.0,1.0); }
      vec3 agx(vec3 c){
        const mat3 inM = mat3(0.842479062253094,0.0423282422610123,0.0423756549057051, 0.0784335999999992,0.878468636469772,0.0784336, 0.0792237451477643,0.0791661274605434,0.879142973793104);
        const mat3 outM = mat3(1.19687900512017,-0.0528968517574562,-0.0529716355144438, -0.0980208811401368,1.15190312990417,-0.0980434501171241, -0.0990297440797205,-0.0989611768448433,1.15107367264116);
        c = inM*max(c,0.0); c = clamp((log2(max(c,1e-10))+12.47393)/16.5, 0.0, 1.0);
        vec3 x2=c*c, x4=x2*x2; c = 15.5*x4*x2 - 40.14*x4*c + 31.96*x4 - 6.868*x2*c + 0.4298*x2 + 0.1191*c - 0.00232;
        c = outM*c; return pow(max(c,0.0), vec3(2.2)); }
      void main(){
        vec2 uv = vUv; vec2 cc = uv-0.5;
        vec3 col;
        if(uCA > 0.0){ vec2 off = cc*uCA/uRes*2.0*dot(cc,cc)*4.0;
          col = vec3(texture2D(tSrc, uv+off).r, texture2D(tSrc, uv).g, texture2D(tSrc, uv-off).b); }
        else col = texture2D(tSrc, uv).rgb;
        col = max(col, 0.0);
        if(uBloom > 0.0) col += texture2D(tBloom, uv).rgb * uBloom * uBloomTint;
        col *= uExposure;
        if(uTonemap==1) col = acesFitted(col); else if(uTonemap==2) col = agx(col); else if(uTonemap==3) col = col/(1.0+col); else if(uTonemap==4) col = aces(col);
        col = clamp(col, 0.0, 1.0);
        // grade in gamma space for intuitive contrast
        vec3 g = pow(col, vec3(1.0/2.2));
        g = (g-0.5)*uContrast+0.5;
        float l = dot(g, vec3(0.2126,0.7152,0.0722));
        g = mix(vec3(l), g, uSat);
        g = g*uTint + uLift*(1.0-g);
        g = pow(max(g,0.0), vec3(uGamma));
        float r2 = dot(cc*vec2(uRes.x/uRes.y,1.0), cc*vec2(uRes.x/uRes.y,1.0));
        g *= mix(1.0, smoothstep(uVigSoft, 0.0, r2), uVignette);
        if(uGrain > 0.0){ float n = hash12(gl_FragCoord.xy + uSeed*17.13) + hash12(gl_FragCoord.xy*1.37 + uSeed*7.7) - 1.0; g += n*uGrain*(0.35+0.65*(1.0-l)); }
        g = mix(g, uFadeColor, uFade);
        col = pow(clamp(g,0.0,1.0), vec3(2.2));
        gl_FragColor = vec4(col, 1.0);
      }`, {
      tSrc: { value: null }, tBloom: { value: null }, uBloom: { value: 0 }, uBloomTint: { value: new THREE.Vector3(1, 1, 1) }, uExposure: { value: 1 }, uTonemap: { value: 0 },
      uVignette: { value: 0 }, uVigSoft: { value: 0.9 }, uGrain: { value: 0 }, uCA: { value: 0 }, uSat: { value: 1 }, uContrast: { value: 1 },
      uTint: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3(0, 0, 0) }, uSeed: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) },
      uFade: { value: 0 }, uFadeColor: { value: new THREE.Vector3(0, 0, 0) }, uGamma: { value: 1 },
    });

    // --- final: transition blend + sRGB encode + dither ---
    this.finalMat = this.fsMaterial(/* glsl */ `
      uniform sampler2D tA; uniform sampler2D tB; uniform float uMix; uniform int uType; uniform float uTime; uniform float uSeed; uniform float uParam;
      varying vec2 vUv;
      ${GLSL.hash}
      ${GLSL.noise}
      ${GLSL.color}
      vec3 zoomBlur(sampler2D tex, vec2 uv, float amt, float scale){
        vec2 c = uv-0.5; vec3 acc = vec3(0.0); float jit = hash12(gl_FragCoord.xy+uSeed);
        for(int i=0;i<12;i++){ float k = (float(i)+jit)/12.0; acc += texture2D(tex, 0.5 + c*scale*(1.0-amt*k)).rgb; }
        return acc/12.0; }
      vec3 boxBlur(sampler2D tex, vec2 uv, float px){
        vec3 acc = vec3(0.0); float jit = hash12(gl_FragCoord.xy+uSeed)*6.2831;
        for(int i=0;i<12;i++){ float a = jit + float(i)*2.399963; float r = sqrt((float(i)+0.5)/12.0)*px; acc += texture2D(tex, uv + vec2(cos(a),sin(a))*r/vec2(1920.0,1080.0)).rgb; }
        return acc/12.0; }
      void main(){
        float w = uMix; float s = w*w*(3.0-2.0*w);
        vec3 col;
        if(uType==0 || w<=0.0) col = texture2D(tA, vUv).rgb;
        else if(uType==1) col = mix(texture2D(tA, vUv).rgb, texture2D(tB, vUv).rgb, s);
        else if(uType==2){ // push-in zoom blur crossfade
          vec3 a = zoomBlur(tA, vUv, 0.35*s*uParam, 1.0-0.3*s*uParam);
          vec3 b = zoomBlur(tB, vUv, 0.35*(1.0-s)*uParam, 1.0+0.35*(1.0-s)*uParam);
          col = mix(a, b, smoothstep(0.25,0.75,w)); }
        else if(uType==3 || uType==7){ // soft noisy wipe travelling up (3) or down (7)
          float y = uType==3 ? vUv.y : 1.0-vUv.y;
          float n = fbm(vec2(vUv.x*5.0, uTime*1.5))*0.35 + vnoise(vec2(vUv.x*40.0, 3.0))*0.06;
          float edge = mix(-0.45, 1.25, w);
          float m = smoothstep(edge+0.12, edge-0.12, y + n - 0.2);
          col = mix(texture2D(tA, vUv).rgb, texture2D(tB, vUv).rgb, m); }
        else if(uType==4){ vec3 a = texture2D(tA, vUv).rgb, b = texture2D(tB, vUv).rgb;
          col = w<0.5 ? mix(a, vec3(1.0), smoothstep(0.0,0.5,w)) : mix(vec3(1.0), b, smoothstep(0.5,1.0,w)); }
        else if(uType==5){ vec3 a = texture2D(tA, vUv).rgb, b = texture2D(tB, vUv).rgb;
          col = w<0.5 ? mix(a, vec3(0.0), smoothstep(0.0,0.5,w)) : mix(vec3(0.0), b, smoothstep(0.5,1.0,w)); }
        else { // 6: defocus crossfade
          float k = sin(w*3.14159);
          col = mix(boxBlur(tA, vUv, 40.0*k*uParam), boxBlur(tB, vUv, 40.0*k*uParam), s); }
        col = lin2srgb(clamp(col,0.0,1.0));
        col += (hash12(gl_FragCoord.xy + 0.37) - 0.5)/255.0; // static dither against banding
        gl_FragColor = vec4(col, 1.0);
      }`, { tA: { value: null }, tB: { value: null }, uMix: { value: 0 }, uType: { value: 0 }, uTime: { value: 0 }, uSeed: { value: 0 }, uParam: { value: 1 } });
  }

  _post(src, dst, p, t, frame) {
    let bloomTex = null;
    const bloom = p.bloom;
    if (bloom && bloom.strength > 0) {
      const m = this.bloomMips;
      const pu = this.preMat.uniforms;
      pu.tSrc.value = src.texture; pu.uThr.value = bloom.threshold ?? 1.0; pu.uKnee.value = bloom.knee ?? 0.5; pu.uTexel.value.set(0.5 / W, 0.5 / H);
      this.pass(this.preMat, m[0].down);
      const levels = Math.min(m.length, bloom.levels ?? 6);
      for (let i = 1; i < levels; i++) {
        this.downMat.uniforms.tSrc.value = m[i - 1].down.texture;
        this.downMat.uniforms.uTexel.value.set(1 / m[i - 1].down.width, 1 / m[i - 1].down.height);
        this.pass(this.downMat, m[i].down);
      }
      let prev = m[levels - 1].down;
      for (let i = levels - 2; i >= 0; i--) {
        const uu = this.upMat.uniforms;
        uu.tSrc.value = prev.texture; uu.tBase.value = m[i].down.texture; uu.uTexel.value.set(1 / prev.width, 1 / prev.height); uu.uRadius.value = bloom.radius ?? 0.65;
        this.pass(this.upMat, m[i].up);
        prev = m[i].up;
      }
      bloomTex = prev.texture;
    }
    const u = this.gradeMat.uniforms;
    u.tSrc.value = src.texture; u.tBloom.value = bloomTex; u.uBloom.value = bloomTex ? bloom.strength : 0;
    const bt = bloom?.tint ?? [1, 1, 1]; u.uBloomTint.value.set(bt[0], bt[1], bt[2]);
    u.uExposure.value = p.exposure ?? 1;
    u.uTonemap.value = { none: 0, aces: 1, agx: 2, reinhard: 3, acesfast: 4 }[p.tonemap ?? 'none'] ?? 0;
    u.uVignette.value = p.vignette ?? 0; u.uVigSoft.value = p.vignetteSoft ?? 0.9;
    u.uGrain.value = p.grain ?? 0; u.uCA.value = p.ca ?? 0; u.uSat.value = p.saturation ?? 1; u.uContrast.value = p.contrast ?? 1; u.uGamma.value = p.gamma ?? 1;
    const tint = p.tint ?? [1, 1, 1]; u.uTint.value.set(tint[0], tint[1], tint[2]);
    const lift = p.lift ?? [0, 0, 0]; u.uLift.value.set(lift[0], lift[1], lift[2]);
    u.uFade.value = p.fade ?? 0; const fc = p.fadeColor ?? [0, 0, 0]; u.uFadeColor.value.set(fc[0], fc[1], fc[2]);
    u.uSeed.value = frame % 997;
    this.pass(this.gradeMat, dst);
  }
}

function placeholderScene(def) {
  let mat;
  return {
    msaa: 0,
    init(ctx) {
      mat = ctx.fsMaterial(`varying vec2 vUv; uniform float uT; uniform vec3 uC; void main(){ float g = step(0.5, fract(vUv.x*16.0+uT))*0.02; gl_FragColor = vec4(uC*0.05+g, 1.0); }`,
        { uT: { value: 0 }, uC: { value: new THREE.Vector3(Math.random(), Math.random(), Math.random()) } });
      ctx.overlay.innerHTML = `<div style="position:absolute;left:40px;top:40px;font:28px Menlo;color:#888">[placeholder] ${def.id}</div>`;
    },
    render(ctx, t, target) { mat.uniforms.uT.value = t; ctx.pass(mat, target); },
  };
}
