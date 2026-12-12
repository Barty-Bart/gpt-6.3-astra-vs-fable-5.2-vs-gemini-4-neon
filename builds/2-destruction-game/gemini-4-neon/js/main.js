// Main game orchestration: sunset sky, lighting, cameras, screen shake, hit-stop, HUD & Blitz/Free-Roam loop
(function () {
  class CityDestructionGame {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.audio = new window.DemolitionAudio();

      // Core Three.js renderer
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        powerPreference: 'high-performance',
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.12;

      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.FogExp2(0xd49674, 0.0024);

      this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.5, 650);
      this.cameraMode = 0; // 0 = Chase Cam, 1 = Cinematic Wide Cam
      this.camPos = new THREE.Vector3(0, 14, 42);
      this.camLook = new THREE.Vector3(0, 6, 0);

      // Game State
      this.started = false;
      this.mode = 'free'; // 'free' | 'timed'
      this.timeRemaining = 120.0;
      this.roundFinished = false;
      this.combo = 1.0;
      this.maxCombo = 1.0;
      this.comboTimer = 0;
      this.bonusDamageValue = 0;
      this.buildingsCollapsedCount = 0;

      // Juice: camera trauma & hit-stop
      this.shakeTrauma = 0;
      this.hitStopTimer = 0;
      this.elapsed = 0;

      // FPS Tracking
      this.fpsFrames = 0;
      this.fpsAccum = 0;
      this.currentFps = 60;

      // Input state
      this.input = {
        forward: false,
        backward: false,
        left: false,
        right: false,
        boost: false,
        fireHeld: false,
        mouseX: 0,
        mouseY: 0,
      };

      // Build textures, sky, lighting
      this.textures = window.CityTextures.buildAll();
      this._setupSkyAndLighting();

      // Create Physics & Destruction World
      this.world = new window.DestructionWorld(this.scene, this.textures, this.audio, {
        onScore: (valM) => this._onScore(valM),
        onHeavyEvent: (trauma, allowHitStop) => this._onHeavyEvent(trauma, allowHitStop),
        onBuildingCollapsed: (building) => this._onBuildingCollapsed(building),
      });
      this.world.initStructuralMaterials();

      // Build City
      this.cityRefs = window.CityBuilder.build(this.scene, this.world, this.textures);

      // Build TITAN-9 Demolition Rig
      this.rig = new window.DemolitionRig(this.scene, this.world, this.textures, this.audio);

      // Cache HUD elements & bind controls
      this._cacheUI();
      this._bindEvents();
      this._updateHUD(true);

      // Expose clean API for debugging / automated verification
      window.__GAME__ = this;

      // Start render loop
      this.lastTime = performance.now();
      requestAnimationFrame((t) => this._loop(t));
    }

    _setupSkyAndLighting() {
      // Custom Sunset Golden-Hour Gradient Sky Dome with glowing sun disc
      const skyGeo = new THREE.SphereGeometry(420, 24, 16);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          topColor: { value: new THREE.Color(0x1b3a66) },
          midColor: { value: new THREE.Color(0x885c7c) },
          horizonColor: { value: new THREE.Color(0xf7a265) },
          sunDir: { value: new THREE.Vector3(-0.55, 0.34, -0.76).normalize() },
        },
        vertexShader: `
          varying vec3 vWorldDir;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldDir = normalize(wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 midColor;
          uniform vec3 horizonColor;
          uniform vec3 sunDir;
          varying vec3 vWorldDir;
          void main() {
            vec3 d = normalize(vWorldDir);
            float h = clamp(d.y, 0.0, 1.0);
            vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
            col = mix(col, topColor, smoothstep(0.22, 0.82, h));
            float sunDot = max(dot(d, sunDir), 0.0);
            col += vec3(1.0, 0.82, 0.48) * pow(sunDot, 22.0) * 0.55;
            col += vec3(1.0, 0.96, 0.85) * smoothstep(0.996, 0.9992, sunDot) * 1.4;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
      this.scene.add(this.skyMesh);

      // Rich Golden-Hour Hemisphere Fill
      const hemi = new THREE.HemisphereLight(0x9ec5f0, 0x6b4b3e, 0.85);
      this.scene.add(hemi);

      // Warm Golden Sunlight with Crisp Shadows
      const sun = new THREE.DirectionalLight(0xffd5a1, 1.85);
      sun.position.set(-68, 72, -88);
      sun.castShadow = true;
      sun.shadow.mapSize.width = 2048;
      sun.shadow.mapSize.height = 2048;
      sun.shadow.camera.near = 20;
      sun.shadow.camera.far = 260;
      const d = 96;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      this.scene.add(sun);

      // Subtle cool rim fill from opposite side for clear building depth
      const rim = new THREE.DirectionalLight(0x7aa6e0, 0.45);
      rim.position.set(70, 38, 65);
      this.scene.add(rim);
    }

    _cacheUI() {
      this.ui = {
        startOverlay: document.getElementById('start-overlay'),
        startBtn: document.getElementById('start-btn'),
        finishOverlay: document.getElementById('finish-overlay'),
        finishTitle: document.getElementById('finish-title'),
        finishStats: document.getElementById('finish-stats'),
        playAgainBtn: document.getElementById('play-again-btn'),

        pctVal: document.getElementById('hud-pct'),
        pctBar: document.getElementById('hud-pct-bar'),
        dmgVal: document.getElementById('hud-dmg'),
        comboVal: document.getElementById('hud-combo'),
        comboBar: document.getElementById('hud-combo-bar'),
        comboBox: document.getElementById('combo-box'),

        fpsVal: document.getElementById('hud-fps'),
        timerWrap: document.getElementById('hud-timer-wrap'),
        timerVal: document.getElementById('hud-timer'),
        modeBtn: document.getElementById('btn-mode'),
        camBtn: document.getElementById('btn-cam'),
        muteBtn: document.getElementById('btn-mute'),
        resetBtn: document.getElementById('btn-reset'),

        boostBar: document.getElementById('hud-boost-bar'),
        heavyBar: document.getElementById('hud-heavy-bar'),
        toast: document.getElementById('collapse-toast'),
        radarCanvas: document.getElementById('hud-radar'),
      };
      this.radarCtx = this.ui.radarCanvas ? this.ui.radarCanvas.getContext('2d') : null;
      this.toastTimer = 0;
    }

    _bindEvents() {
      window.addEventListener('resize', () => {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
      });

      const onKey = (e, down) => {
        const code = e.code;
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
          e.preventDefault();
        }
        if (code === 'KeyW' || code === 'ArrowUp') this.input.forward = down;
        if (code === 'KeyS' || code === 'ArrowDown') this.input.backward = down;
        if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = down;
        if (code === 'KeyD' || code === 'ArrowRight') this.input.right = down;
        if (code === 'Space') {
          if (down && !this.input.boost && this.started && !this.roundFinished) {
            this.audio.init();
            this.rig.triggerBoostSlam();
          }
          this.input.boost = down;
        }
        if (down) {
          if (code === 'KeyR') this.resetCity();
          if (code === 'KeyC') this.toggleCamera();
          if (code === 'KeyM') this.toggleMute();
          if (code === 'KeyT') this.toggleMode();
          if ((code === 'KeyE' || code === 'KeyQ') && this.started && !this.roundFinished) {
            this.audio.init();
            this.rig.fireCannon(true);
          }
          if (!this.started && (code === 'Enter' || code === 'Space')) {
            this.startGame();
          }
        }
      };

      window.addEventListener('keydown', (e) => onKey(e, true));
      window.addEventListener('keyup', (e) => onKey(e, false));

      this.canvas.addEventListener('mousemove', (e) => {
        this.input.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
        this.input.mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
      });

      this.canvas.addEventListener('mousedown', (e) => {
        if (!this.started || this.roundFinished) return;
        this.audio.init();
        this.input.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
        this.input.mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
        this.rig.updateAimFromMouse(this.input.mouseX, this.input.mouseY, this.camera);
        if (e.button === 0) {
          this.input.fireHeld = true;
          this.rig.fireCannon(false);
        } else if (e.button === 2) {
          this.rig.fireCannon(true);
        }
      });

      window.addEventListener('mouseup', (e) => {
        if (e.button === 0) this.input.fireHeld = false;
      });

      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      // HUD Buttons
      this.ui.startBtn.addEventListener('click', () => this.startGame());
      this.ui.playAgainBtn.addEventListener('click', () => this.resetCity());
      this.ui.modeBtn.addEventListener('click', () => this.toggleMode());
      this.ui.camBtn.addEventListener('click', () => this.toggleCamera());
      this.ui.muteBtn.addEventListener('click', () => this.toggleMute());
      this.ui.resetBtn.addEventListener('click', () => this.resetCity());
    }

    startGame() {
      this.audio.init();
      this.started = true;
      this.ui.startOverlay.classList.add('hidden');
      this.showToast('TITAN-9 DEPLOYED — SMASH SUPPORTS TO TOPPLE TOWERS!', 3.2);
    }

    toggleCamera() {
      this.cameraMode = (this.cameraMode + 1) % 3;
      const labels = ['CAM: CHASE [C]', 'CAM: WIDE [C]', 'CAM: ACTION [C]'];
      this.ui.camBtn.textContent = labels[this.cameraMode];
    }

    toggleMute() {
      this.audio.init();
      const muted = this.audio.toggleMute();
      this.ui.muteBtn.textContent = muted ? 'AUDIO: OFF [M]' : 'AUDIO: ON [M]';
      this.ui.muteBtn.classList.toggle('muted', muted);
    }

    toggleMode() {
      this.mode = this.mode === 'free' ? 'timed' : 'free';
      this.ui.modeBtn.textContent = this.mode === 'free' ? 'MODE: FREE-ROAM' : 'MODE: 2:00 BLITZ';
      this.ui.timerWrap.classList.toggle('hidden', this.mode !== 'timed');
      this.resetCity();
    }

    resetCity() {
      this.roundFinished = false;
      this.ui.finishOverlay.classList.add('hidden');
      this.timeRemaining = 120.0;
      this.combo = 1.0;
      this.maxCombo = 1.0;
      this.comboTimer = 0;
      this.bonusDamageValue = 0;
      this.buildingsCollapsedCount = 0;
      this.shakeTrauma = 0;
      this.hitStopTimer = 0;

      // Clear old static city & dispose GPU resources cleanly before rebuilding
      if (this.cityRefs && this.cityRefs.staticGroup) {
        this.scene.remove(this.cityRefs.staticGroup);
        window.CityBuilder.disposeStatic(this.cityRefs.staticGroup);
      }
      this.world.clearAll();
      this.cityRefs = window.CityBuilder.build(this.scene, this.world, this.textures);
      this.rig.reset();
      this._updateHUD(true);
      if (this.started) {
        this.showToast('CITY RECONSTRUCTED — READY FOR DEMOLITION', 2.0);
      }
    }

    showToast(text, duration) {
      this.ui.toast.textContent = text;
      this.ui.toast.classList.add('visible');
      this.toastTimer = duration || 2.8;
    }

    _onScore(valM) {
      this.comboTimer = 3.8;
      this.combo = Math.min(10.0, +(this.combo + 0.16).toFixed(2));
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      // Add combo bonus on top of base structural damage
      this.bonusDamageValue += valM * Math.max(0, (this.combo - 1.0) * 0.35);
    }

    _onHeavyEvent(trauma, allowHitStop) {
      this.shakeTrauma = Math.min(1.0, this.shakeTrauma + trauma * 0.72);
      if (allowHitStop && this.hitStopTimer <= 0) {
        this.hitStopTimer = 0.042;
      }
    }

    _onBuildingCollapsed(building) {
      this.buildingsCollapsedCount++;
      const bonus = +(building.totalValueM * 0.25 * this.combo).toFixed(1);
      this.bonusDamageValue += bonus;
      this.shakeTrauma = Math.min(1.0, this.shakeTrauma + 0.65);
      this.showToast(`${building.name} COLLAPSED!  +$${bonus.toFixed(1)}M BONUS`, 3.2);
    }

    _finishRound(title) {
      this.roundFinished = true;
      this.input.fireHeld = false;
      const pct = this.world.getDestructionPercent();
      const totalDmg = this.world.totalDamageValue + this.bonusDamageValue;
      this.ui.finishTitle.textContent = title;
      this.ui.finishStats.innerHTML = `
        <div class="stat-row"><span>City Destruction</span><strong>${pct.toFixed(1)}%</strong></div>
        <div class="stat-row"><span>Total Damage Value</span><strong>$${totalDmg.toFixed(1)}M</strong></div>
        <div class="stat-row"><span>Buildings Collapsed</span><strong>${this.buildingsCollapsedCount} / ${this.world.buildings.length}</strong></div>
        <div class="stat-row"><span>Peak Combo Multiplier</span><strong>x${this.maxCombo.toFixed(1)}</strong></div>
      `;
      this.ui.finishOverlay.classList.remove('hidden');
    }

    _updateCamera(dt) {
      const cdt = Math.min(0.05, dt);

      if (!this.started) {
        // Breathtaking live sunset orbit showcase before clicking Start
        const a = this.elapsed * 0.14;
        const radius = 64;
        this.camera.position.set(Math.sin(a) * radius, 26 + Math.sin(a * 0.7) * 4, Math.cos(a) * radius);
        this.camera.lookAt(0, 10, -8);
        return;
      }

      const fx = Math.sin(this.rig.heading);
      const fz = Math.cos(this.rig.heading);

      let desiredPos, desiredLook;
      if (this.cameraMode === 0) {
        // Dynamic Chase Cam (pulls back smoothly on Nitro Boost!)
        const distBack = this.rig.isBoosting ? 21.5 : 17.5;
        const height = this.rig.isBoosting ? 9.8 : 8.6;
        desiredPos = new THREE.Vector3(
          this.rig.pos.x - fx * distBack,
          this.rig.pos.y + height,
          this.rig.pos.z - fz * distBack
        );
        desiredLook = new THREE.Vector3(
          this.rig.pos.x + fx * 11,
          this.rig.pos.y + 3.2,
          this.rig.pos.z + fz * 11
        );
      } else if (this.cameraMode === 1) {
        // Sweeping Cinematic Wide Cam (elevated crane angle showcasing full skyscraper collapses!)
        desiredPos = new THREE.Vector3(
          this.rig.pos.x + 36,
          this.rig.pos.y + 42,
          this.rig.pos.z + 38
        );
        desiredLook = new THREE.Vector3(
          this.rig.pos.x * 0.85,
          this.rig.pos.y + 4.5,
          this.rig.pos.z * 0.85
        );
      } else {
        // Heroic Low-Angle Action Cam (dramatic street-level perspective looking up at towers!)
        const distBack = this.rig.isBoosting ? 14.5 : 12.2;
        desiredPos = new THREE.Vector3(
          this.rig.pos.x - fx * distBack + fz * 2.2,
          this.rig.pos.y + 4.4,
          this.rig.pos.z - fz * distBack - fx * 2.2
        );
        desiredLook = new THREE.Vector3(
          this.rig.pos.x + fx * 16,
          this.rig.pos.y + 6.5,
          this.rig.pos.z + fz * 16
        );
      }

      const lerpAlpha = 1 - Math.exp(-6.5 * cdt);
      this.camPos.lerp(desiredPos, lerpAlpha);
      this.camLook.lerp(desiredLook, 1 - Math.exp(-9.0 * cdt));

      // Apply decaying trauma-squared screen shake
      let sx = 0, sy = 0, sz = 0;
      if (this.shakeTrauma > 0.001) {
        const mag = this.shakeTrauma * this.shakeTrauma * 1.45;
        sx = (Math.random() - 0.5) * 2 * mag;
        sy = (Math.random() - 0.5) * 2 * mag;
        sz = (Math.random() - 0.5) * 2 * mag;
        this.shakeTrauma = Math.max(0, this.shakeTrauma - cdt * 1.85);
      }

      this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z + sz);
      this.camera.lookAt(this.camLook);
    }

    _updateHUD(force) {
      const pct = this.world.getDestructionPercent();
      const totalDmg = this.world.totalDamageValue + this.bonusDamageValue;

      this.ui.pctVal.textContent = `${pct.toFixed(1)}%`;
      this.ui.pctBar.style.width = `${Math.min(100, pct)}%`;
      this.ui.dmgVal.textContent = `$${totalDmg.toFixed(1)}M`;

      this.ui.comboVal.textContent = `x${this.combo.toFixed(1)}`;
      this.ui.comboBar.style.width = `${Math.min(100, (this.comboTimer / 3.8) * 100)}%`;
      this.ui.comboBox.classList.toggle('hot', this.combo >= 2.5);

      this.ui.boostBar.style.width = `${Math.round(this.rig.boostEnergy * 100)}%`;
      const heavyReady = 1 - Math.min(1, this.rig.heavyCooldown / 2.0);
      this.ui.heavyBar.style.width = `${Math.round(heavyReady * 100)}%`;

      if (this.mode === 'timed') {
        const secs = Math.max(0, Math.ceil(this.timeRemaining));
        const m = Math.floor(secs / 60);
        const s = secs % 60;
        this.ui.timerVal.textContent = `${m}:${s < 10 ? '0' : ''}${s}`;
        this.ui.timerVal.classList.toggle('urgent', secs <= 15);
      }

      if (force) {
        this.ui.fpsVal.textContent = `${this.currentFps} FPS`;
      }
      this._drawRadar();
    }

    _drawRadar() {
      const ctx = this.radarCtx;
      if (!ctx) return;
      const w = 112, h = 112;
      const scale = w / 172;
      const cx = w * 0.5, cy = h * 0.5;

      ctx.clearRect(0, 0, w, h);

      // Subtle road grid lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 4;
      [-22, 22].forEach((r) => {
        const px = cx + r * scale;
        const py = cy + r * scale;
        ctx.beginPath();
        ctx.moveTo(px, 6); ctx.lineTo(px, h - 6);
        ctx.moveTo(6, py); ctx.lineTo(w - 6, py);
        ctx.stroke();
      });

      // Central reflecting pool
      ctx.fillStyle = 'rgba(38, 166, 199, 0.45)';
      ctx.fillRect(cx - 8 * scale, cy - 8 * scale, 16 * scale, 16 * scale);

      // Buildings (bright amber = intact, dim = collapsed)
      for (let i = 0; i < this.world.buildings.length; i++) {
        const b = this.world.buildings[i];
        const total = Math.max(1, b.pieces.length);
        const ratio = b.intactCount / total;
        const bx = cx + b.centerX * scale;
        const by = cy + b.centerZ * scale;
        const bw = b.isBridge ? 6 : 10;
        const bh = b.isBridge ? (b.name.includes('OVERPASS') ? 46 : 8) : 10;

        if (b.collapsedAnnounced || ratio < 0.2) {
          ctx.fillStyle = 'rgba(130, 140, 155, 0.28)';
        } else if (ratio < 0.75) {
          ctx.fillStyle = 'rgba(255, 92, 46, 0.85)';
        } else {
          ctx.fillStyle = 'rgba(255, 178, 56, 0.88)';
        }
        ctx.fillRect(bx - bw * 0.5, by - bh * 0.5, bw, bh);
      }

      // Live traffic dots
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      for (let i = 0; i < this.world.props.length; i++) {
        const pr = this.world.props[i];
        if (pr.state !== 'traffic') continue;
        ctx.fillRect(cx + pr.mesh.position.x * scale - 1, cy + pr.mesh.position.z * scale - 1, 2, 2);
      }

      // TITAN-9 Rig position + heading arrow + aim vector
      const rx = cx + this.rig.pos.x * scale;
      const ry = cy + this.rig.pos.z * scale;
      const ax = cx + this.rig.aimPoint.x * scale;
      const ay = cy + this.rig.aimPoint.z * scale;

      ctx.strokeStyle = 'rgba(255, 130, 40, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(ax, ay);
      ctx.stroke();

      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(-this.rig.heading + Math.PI);
      ctx.fillStyle = '#48cae4';
      ctx.beginPath();
      ctx.moveTo(0, -5.5);
      ctx.lineTo(4, 4.5);
      ctx.lineTo(0, 2.2);
      ctx.lineTo(-4, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Helper for automated verification & demoing
    getState() {
      return {
        started: this.started,
        mode: this.mode,
        cameraMode: this.cameraMode,
        fps: this.currentFps,
        destructionPercent: +this.world.getDestructionPercent().toFixed(2),
        damageValueM: +(this.world.totalDamageValue + this.bonusDamageValue).toFixed(2),
        combo: this.combo,
        totalPieces: this.world.pieces.length,
        destroyedPieces: this.world.destroyedCount,
        dynamicPieces: this.world.dynamicPieces.length,
        topplingClusters: this.world.topplingClusters.length,
        buildingsCollapsed: this.buildingsCollapsedCount,
        rigPos: { x: +this.rig.pos.x.toFixed(2), y: +this.rig.pos.y.toFixed(2), z: +this.rig.pos.z.toFixed(2) },
        rigSpeed: +this.rig.speed.toFixed(2),
      };
    }

    _loop(now) {
      requestAnimationFrame((t) => this._loop(t));

      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.elapsed += rawDt;

      // FPS measurement
      this.fpsFrames++;
      this.fpsAccum += rawDt;
      if (this.fpsAccum >= 0.4) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.ui.fpsVal.textContent = `${this.currentFps} FPS`;
        this.fpsFrames = 0;
        this.fpsAccum = 0;
      }

      // Brief hit-stop time dilation for tactile heavy collapse punches
      let simDt = rawDt;
      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= rawDt;
        simDt = rawDt * 0.14;
      }

      // Animate central plaza water ripple shimmer & gentle vertex waves
      if (this.cityRefs && this.cityRefs.waterMesh) {
        const wMesh = this.cityRefs.waterMesh;
        wMesh.material.emissiveIntensity = 0.28 + Math.sin(this.elapsed * 2.6) * 0.12;
        const posAttr = wMesh.geometry.attributes.position;
        if (posAttr) {
          const t = this.elapsed * 2.4;
          for (let i = 0; i < posAttr.count; i++) {
            const vx = posAttr.getX(i);
            const vz = posAttr.getZ(i);
            posAttr.setY(i, Math.sin(vx * 0.65 + t) * 0.045 + Math.cos(vz * 0.65 - t * 0.85) * 0.045);
          }
          posAttr.needsUpdate = true;
        }
      }

      // Combo decay
      if (this.comboTimer > 0) {
        this.comboTimer -= rawDt;
        if (this.comboTimer <= 0) {
          this.comboTimer = 0;
          this.combo = 1.0;
        }
      }

      // Toast decay
      if (this.toastTimer > 0) {
        this.toastTimer -= rawDt;
        if (this.toastTimer <= 0) {
          this.ui.toast.classList.remove('visible');
        }
      }

      // Timed Blitz countdown
      if (this.started && !this.roundFinished && this.mode === 'timed') {
        this.timeRemaining -= rawDt;
        if (this.timeRemaining <= 0) {
          this.timeRemaining = 0;
          this._finishRound('TIME UP — BLITZ COMPLETE!');
        }
      }

      // Total Annihilation check
      if (this.started && !this.roundFinished && this.world.getDestructionPercent() >= 96.5) {
        this._finishRound('CITY ANNIHILATED — 100% DEMOLITION!');
      }

      // Aim raycast, vehicle step, physics step, camera
      if (this.started && !this.roundFinished) {
        this.rig.updateAimFromMouse(this.input.mouseX, this.input.mouseY, this.camera);
      }
      this.rig.update(simDt, this.input, this.started && !this.roundFinished);
      this.world.step(simDt);
      this._updateCamera(rawDt);

      this._updateHUD(false);
      this.renderer.render(this.scene, this.camera);
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    new CityDestructionGame();
  });
})();
