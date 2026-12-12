// Procedural architectural & urban CanvasTextures for zero-dependency stylized 3D city
(function () {
  window.CityTextures = {};

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function configureTex(canvas, repeatX, repeatY, isSRGB) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (repeatX || repeatY) tex.repeat.set(repeatX || 1, repeatY || 1);
    if (isSRGB !== false) tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  function createGlassFacade(baseHex, frameHex, warmGlowHex, cols, rows) {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = frameHex;
    ctx.fillRect(0, 0, 256, 256);

    const padX = 8;
    const padY = 10;
    const cellW = 256 / cols;
    const cellH = 256 / rows;

    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const x = col * cellW + padX * 0.5;
        const y = r * cellH + padY * 0.5;
        const w = cellW - padX;
        const h = cellH - padY;

        // Sky/sunset reflection gradient inside each window pane
        const grad = ctx.createLinearGradient(x, y, x + w * 0.6, y + h);
        const lit = ((r * 7 + col * 13) % 5 === 0);
        if (lit) {
          grad.addColorStop(0, warmGlowHex);
          grad.addColorStop(0.55, baseHex);
          grad.addColorStop(1, '#1b2b3d');
        } else {
          grad.addColorStop(0, '#9bd0f5');
          grad.addColorStop(0.35, baseHex);
          grad.addColorStop(1, '#162433');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, w, h);

        // Diagonal specular highlight streak
        ctx.fillStyle = 'rgba(255, 240, 215, 0.16)';
        ctx.beginPath();
        ctx.moveTo(x, y + h * 0.25);
        ctx.lineTo(x + w * 0.55, y);
        ctx.lineTo(x + w * 0.85, y);
        ctx.lineTo(x, y + h * 0.55);
        ctx.closePath();
        ctx.fill();

        // Subtle interior blinds line
        if ((r + col) % 3 === 0) {
          ctx.fillStyle = 'rgba(20, 30, 42, 0.25)';
          ctx.fillRect(x, y, w, h * 0.35);
        }
      }
    }

    // Horizontal spandrel band at floor seam
    ctx.fillStyle = 'rgba(15, 22, 32, 0.45)';
    ctx.fillRect(0, 0, 256, 8);
    ctx.fillRect(0, 248, 256, 8);

    return configureTex(c, 1, 1);
  }

  function createConcreteTexture(baseHex, speckleDark, speckleLight, hasSeams) {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle aggregate grain
    let seed = 1337;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }

    for (let i = 0; i < 1600; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const s = 1 + rand() * 2.5;
      ctx.fillStyle = rand() > 0.5 ? speckleLight : speckleDark;
      ctx.fillRect(x, y, s, s);
    }

    if (hasSeams) {
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 254, 254);
      ctx.beginPath();
      ctx.moveTo(0, 128);
      ctx.lineTo(256, 128);
      ctx.moveTo(128, 0);
      ctx.lineTo(128, 256);
      ctx.stroke();

      // Formwork tie holes
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      [32, 96, 160, 224].forEach((px) => {
        [32, 96, 160, 224].forEach((py) => {
          ctx.beginPath();
          ctx.arc(px, py, 2.2, 0, Math.PI * 2);
          ctx.fill();
        });
      });
    }

    return configureTex(c, 1, 1);
  }

  function createArtDecoTexture() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c89b74';
    ctx.fillRect(0, 0, 256, 256);

    // Vertical fluted sandstone ribs
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = '#d9b18c';
      ctx.fillRect(x, 0, 10, 256);
      ctx.fillStyle = '#9f7450';
      ctx.fillRect(x + 10, 0, 4, 256);
    }

    // Recessed warm bronze windows
    for (let col = 0; col < 4; col++) {
      const x = col * 64 + 16;
      const y = 26;
      const w = 36;
      const h = 196;
      ctx.fillStyle = '#3d2d23';
      ctx.fillRect(x - 3, y - 3, w + 6, h + 6);

      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, '#f5c784');
      grad.addColorStop(0.45, '#59748a');
      grad.addColorStop(1, '#263340');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Deco gold mullions
      ctx.fillStyle = '#d8a65a';
      ctx.fillRect(x + w * 0.5 - 1.5, y, 3, h);
      ctx.fillRect(x, y + h * 0.35, w, 3);
      ctx.fillRect(x, y + h * 0.7, w, 3);
    }

    // Horizontal decorative cornice band
    ctx.fillStyle = '#e5c5a1';
    ctx.fillRect(0, 0, 256, 14);
    ctx.fillStyle = '#8b6240';
    ctx.fillRect(0, 14, 256, 5);
    ctx.fillRect(0, 240, 256, 16);

    return configureTex(c, 1, 1);
  }

  function createStorefrontTexture() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2d343e';
    ctx.fillRect(0, 0, 256, 256);

    // Warm glowing shop window
    const grad = ctx.createLinearGradient(0, 44, 0, 232);
    grad.addColorStop(0, '#ffe3a8');
    grad.addColorStop(0.55, '#c9884a');
    grad.addColorStop(1, '#3b4a59');
    ctx.fillStyle = grad;
    ctx.fillRect(14, 52, 228, 180);

    // Mullions
    ctx.fillStyle = '#20262e';
    ctx.fillRect(88, 52, 8, 180);
    ctx.fillRect(160, 52, 8, 180);
    ctx.fillRect(14, 102, 228, 6);

    // Diagonal window sheen
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(20, 220);
    ctx.lineTo(130, 54);
    ctx.lineTo(165, 54);
    ctx.lineTo(55, 220);
    ctx.closePath();
    ctx.fill();

    // Sign fascia bar
    ctx.fillStyle = '#1b2028';
    ctx.fillRect(0, 0, 256, 48);
    ctx.fillStyle = '#ff6b4a';
    ctx.fillRect(16, 14, 224, 20);
    ctx.fillStyle = '#fff5e4';
    ctx.fillRect(28, 20, 70, 8);
    ctx.fillRect(110, 20, 45, 8);
    ctx.fillRect(168, 20, 58, 8);

    return configureTex(c, 1, 1);
  }

  function createRoadTexture() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2c3038';
    ctx.fillRect(0, 0, 256, 256);

    // Asphalt noise
    let seed = 4242;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    for (let i = 0; i < 2400; i++) {
      const v = 36 + Math.floor(rand() * 28);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }

    // Road edges (white lines)
    ctx.fillStyle = '#d9dfe6';
    ctx.fillRect(10, 0, 6, 256);
    ctx.fillRect(240, 0, 6, 256);

    // Double yellow center line
    ctx.fillStyle = '#f2b830';
    ctx.fillRect(122, 0, 4, 256);
    ctx.fillRect(130, 0, 4, 256);

    // Dashed lane dividers
    ctx.fillStyle = 'rgba(235, 240, 245, 0.75)';
    for (let y = 12; y < 256; y += 64) {
      ctx.fillRect(66, y, 4, 30);
      ctx.fillRect(186, y, 4, 30);
    }

    return configureTex(c, 1, 1);
  }

  function createSidewalkTexture() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#9aa1a8';
    ctx.fillRect(0, 0, 256, 256);

    let seed = 991;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
    }

    ctx.strokeStyle = 'rgba(40, 46, 54, 0.32)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }

    return configureTex(c, 1, 1);
  }

  function createPlazaTexture() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c8bfb0';
    ctx.fillRect(0, 0, 256, 256);

    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        const alt = ((x / 32 + y / 32) % 2 === 0);
        ctx.fillStyle = alt ? '#d5ccbd' : '#bab0a0';
        ctx.fillRect(x + 1, y + 1, 30, 30);
      }
    }
    return configureTex(c, 4, 4);
  }

  function createHazardTexture() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f2b118';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#1b1d21';
    for (let i = -256; i < 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 32, 0);
      ctx.lineTo(i - 224, 256);
      ctx.lineTo(i - 256, 256);
      ctx.closePath();
      ctx.fill();
    }
    // Scratched wear
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < 90; i++) {
      ctx.fillRect((i * 53) % 256, (i * 97) % 256, 12, 2);
    }
    return configureTex(c, 1, 1);
  }

  function createBillboardTexture(bg, accent, title, subtitle) {
    const c = makeCanvas(512, 256);
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, bg);
    grad.addColorStop(1, '#121824');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 18, 256);
    ctx.fillRect(0, 212, 512, 12);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 62px system-ui, -apple-system, sans-serif';
    ctx.fillText(title, 42, 118);

    ctx.fillStyle = accent;
    ctx.font = '700 30px system-ui, -apple-system, sans-serif';
    ctx.fillText(subtitle, 44, 174);

    return configureTex(c, 1, 1);
  }

  function createHelipadTexture() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#575d66';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#f2c138';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(128, 128, 92, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f4f6f8';
    ctx.fillRect(82, 66, 20, 124);
    ctx.fillRect(154, 66, 20, 124);
    ctx.fillRect(82, 118, 92, 20);
    return configureTex(c, 1, 1);
  }

  window.CityTextures.buildAll = function () {
    return {
      glassBlue: createGlassFacade('#2a638e', '#1a2736', '#ffd285', 4, 2),
      glassTeal: createGlassFacade('#217078', '#142329', '#ffcf91', 4, 2),
      glassGold: createGlassFacade('#6b5a3d', '#242220', '#ffe399', 4, 2),
      glassDark: createGlassFacade('#273242', '#12161f', '#ffb96e', 5, 2),
      artDeco: createArtDecoTexture(),
      storefront: createStorefrontTexture(),
      concreteLight: createConcreteTexture('#b8bcc2', 'rgba(0,0,0,0.08)', 'rgba(255,255,255,0.08)', true),
      concreteDark: createConcreteTexture('#585e68', 'rgba(0,0,0,0.12)', 'rgba(255,255,255,0.06)', true),
      brickWarm: createConcreteTexture('#a65c47', 'rgba(40,12,8,0.14)', 'rgba(255,210,180,0.08)', true),
      road: createRoadTexture(),
      sidewalk: createSidewalkTexture(),
      plaza: createPlazaTexture(),
      hazard: createHazardTexture(),
      helipad: createHelipadTexture(),
      billboardA: createBillboardTexture('#18365e', '#ff9f1c', 'APEX CORP', 'SKYLINE INNOVATIONS'),
      billboardB: createBillboardTexture('#4d1633', '#2ec4b6', 'SOLAR GRID', 'METRO TRANSIT HUB'),
    };
  };
})();
