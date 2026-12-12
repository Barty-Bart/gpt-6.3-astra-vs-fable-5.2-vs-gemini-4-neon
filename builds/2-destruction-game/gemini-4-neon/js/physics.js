// High-performance structural destruction, cantilever toppling, OBB rigid-body & instanced FX engine
(function () {
  const GRAVITY = -26.0;
  const WORLD_LIMIT = 92;

  // Reusable math scratch objects (zero per-frame allocations)
  const _mat4 = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3();
  const _vecA = new THREE.Vector3();
  const _vecB = new THREE.Vector3();
  const _vecC = new THREE.Vector3();
  const _axisX = new THREE.Vector3();
  const _axisY = new THREE.Vector3();
  const _axisZ = new THREE.Vector3();
  const _dq = new THREE.Quaternion();
  const _color = new THREE.Color();

  class DestructionWorld {
    constructor(scene, textures, audio, callbacks) {
      this.scene = scene;
      this.textures = textures;
      this.audio = audio;
      this.callbacks = callbacks || {};

      this.buildings = [];
      this.pieces = [];
      this.dynamicPieces = [];
      this.topplingClusters = [];
      this.props = [];
      this.geysers = [];

      // Rubble elevation field for realistic debris piles
      this.gridSize = 84;
      this.cellSize = 2.4;
      this.gridOrigin = -(this.gridSize * this.cellSize) * 0.5;
      this.rubbleGrid = new Float32Array(this.gridSize * this.gridSize);

      // Destruction metrics
      this.totalDestructibleWeight = 0;
      this.destroyedWeight = 0;
      this.totalDamageValue = 0; // in $M
      this.destroyedCount = 0;

      // Instanced batches for structural building pieces
      this.unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
      this.materialBatches = {};
      this.batchGroup = new THREE.Group();
      this.scene.add(this.batchGroup);
      this.ramSfxCooldown = 0;

      // Pooled instanced FX
      this._initInstancedFX();

      // Dynamic flash point lights pool
      this.flashLights = [];
      for (let i = 0; i < 4; i++) {
        const l = new THREE.PointLight(0xffaa44, 0, 28, 1.8);
        l.position.set(0, -100, 0);
        this.scene.add(l);
        this.flashLights.push({ light: l, life: 0, maxLife: 0.25 });
      }
      this.flashCursor = 0;
    }

    _initInstancedFX() {
      // 1. Concrete & brick debris chunks
      this.maxDebris = 420;
      const debrisGeo = new THREE.BoxGeometry(1, 1, 1);
      const debrisMat = new THREE.MeshStandardMaterial({
        map: this.textures.concreteLight,
        roughness: 0.88,
        metalness: 0.08,
      });
      this.debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, this.maxDebris);
      this.debrisMesh.castShadow = true;
      this.debrisMesh.receiveShadow = true;
      this.debrisMesh.frustumCulled = false;
      this.scene.add(this.debrisMesh);

      this.debrisPool = [];
      this.debrisCursor = 0;
      for (let i = 0; i < this.maxDebris; i++) {
        this.debrisPool.push({
          active: false,
          sleeping: false,
          sleepTimer: 0,
          age: 0,
          pos: new THREE.Vector3(0, -50, 0),
          vel: new THREE.Vector3(),
          quat: new THREE.Quaternion(),
          angVel: new THREE.Vector3(),
          scale: new THREE.Vector3(1, 1, 1),
          restitution: 0.26,
        });
        _mat4.makeScale(0, 0, 0);
        this.debrisMesh.setMatrixAt(i, _mat4);
        this.debrisMesh.setColorAt(i, _color.setHex(0xb8bcc2));
      }
      this.debrisMesh.instanceMatrix.needsUpdate = true;
      if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;

      // 2. Sparkling Glass Shards
      this.maxShards = 260;
      const shardGeo = new THREE.BoxGeometry(0.8, 0.08, 0.55);
      const shardMat = new THREE.MeshStandardMaterial({
        color: 0x9de0ff,
        roughness: 0.12,
        metalness: 0.78,
        transparent: true,
        opacity: 0.82,
      });
      this.shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, this.maxShards);
      this.shardMesh.frustumCulled = false;
      this.scene.add(this.shardMesh);

      this.shardPool = [];
      this.shardCursor = 0;
      for (let i = 0; i < this.maxShards; i++) {
        this.shardPool.push({
          active: false,
          age: 0,
          maxAge: 2.2,
          pos: new THREE.Vector3(0, -50, 0),
          vel: new THREE.Vector3(),
          quat: new THREE.Quaternion(),
          angVel: new THREE.Vector3(),
          scale: new THREE.Vector3(1, 1, 1),
        });
        _mat4.makeScale(0, 0, 0);
        this.shardMesh.setMatrixAt(i, _mat4);
      }
      this.shardMesh.instanceMatrix.needsUpdate = true;

      // 3. Dust / Smoke / Water Puffs
      this.maxDust = 340;
      const dustGeo = new THREE.IcosahedronGeometry(1.0, 1);
      const dustMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 1.0,
        metalness: 0.0,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
      });
      this.dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, this.maxDust);
      this.dustMesh.frustumCulled = false;
      this.scene.add(this.dustMesh);

      this.dustPool = [];
      this.dustCursor = 0;
      for (let i = 0; i < this.maxDust; i++) {
        this.dustPool.push({
          active: false,
          age: 0,
          maxAge: 1.5,
          pos: new THREE.Vector3(0, -50, 0),
          vel: new THREE.Vector3(),
          startScale: 0.6,
          endScale: 3.4,
          rot: Math.random() * 6.28,
          gravity: 1.2,
        });
        _mat4.makeScale(0, 0, 0);
        this.dustMesh.setMatrixAt(i, _mat4);
        this.dustMesh.setColorAt(i, _color.setHex(0xd8cfc2));
      }
      this.dustMesh.instanceMatrix.needsUpdate = true;
      if (this.dustMesh.instanceColor) this.dustMesh.instanceColor.needsUpdate = true;

      // 4. Fireballs & Impact Sparks (additive glow)
      this.maxSparks = 280;
      const sparkGeo = new THREE.BoxGeometry(0.32, 0.32, 0.72);
      const sparkMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, this.maxSparks);
      this.sparkMesh.frustumCulled = false;
      this.scene.add(this.sparkMesh);

      this.sparkPool = [];
      this.sparkCursor = 0;
      for (let i = 0; i < this.maxSparks; i++) {
        this.sparkPool.push({
          active: false,
          age: 0,
          maxAge: 0.5,
          pos: new THREE.Vector3(0, -50, 0),
          vel: new THREE.Vector3(),
          size: 1,
          isFire: false,
        });
        _mat4.makeScale(0, 0, 0);
        this.sparkMesh.setMatrixAt(i, _mat4);
        this.sparkMesh.setColorAt(i, _color.setHex(0xffb84d));
      }
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;

      // 5. Expanding Shockwave Rings
      this.shockwaves = [];
      const ringGeo = new THREE.RingGeometry(0.72, 1.0, 28);
      ringGeo.rotateX(-Math.PI / 2);
      for (let i = 0; i < 10; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xffc66d,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const m = new THREE.Mesh(ringGeo, mat);
        m.visible = false;
        this.scene.add(m);
        this.shockwaves.push({ mesh: m, mat, active: false, age: 0, maxAge: 0.42, maxRadius: 12 });
      }
      this.shockwaveCursor = 0;

      // 6. Ground Scorch Decals
      this.maxScorches = 48;
      const scorchGeo = new THREE.CircleGeometry(1, 14);
      scorchGeo.rotateX(-Math.PI / 2);
      const scorchMat = new THREE.MeshBasicMaterial({
        color: 0x161414,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      });
      this.scorchMesh = new THREE.InstancedMesh(scorchGeo, scorchMat, this.maxScorches);
      this.scorchMesh.frustumCulled = false;
      this.scene.add(this.scorchMesh);
      this.scorchCursor = 0;
      for (let i = 0; i < this.maxScorches; i++) {
        _mat4.makeScale(0, 0, 0);
        this.scorchMesh.setMatrixAt(i, _mat4);
      }
      this.scorchMesh.instanceMatrix.needsUpdate = true;
    }

    initStructuralMaterials() {
      const T = this.textures;
      const specs = {
        concreteLight: new THREE.MeshStandardMaterial({ map: T.concreteLight, roughness: 0.85, metalness: 0.06 }),
        concreteDark: new THREE.MeshStandardMaterial({ map: T.concreteDark, roughness: 0.82, metalness: 0.12 }),
        glassBlue: new THREE.MeshStandardMaterial({ map: T.glassBlue, roughness: 0.18, metalness: 0.55 }),
        glassTeal: new THREE.MeshStandardMaterial({ map: T.glassTeal, roughness: 0.18, metalness: 0.55 }),
        glassGold: new THREE.MeshStandardMaterial({ map: T.glassGold, roughness: 0.2, metalness: 0.62 }),
        glassDark: new THREE.MeshStandardMaterial({ map: T.glassDark, roughness: 0.16, metalness: 0.65 }),
        artDeco: new THREE.MeshStandardMaterial({ map: T.artDeco, roughness: 0.62, metalness: 0.18 }),
        storefront: new THREE.MeshStandardMaterial({ map: T.storefront, roughness: 0.28, metalness: 0.35 }),
        brickWarm: new THREE.MeshStandardMaterial({ map: T.brickWarm, roughness: 0.86, metalness: 0.05 }),
        steel: new THREE.MeshStandardMaterial({ color: 0xc24d38, roughness: 0.45, metalness: 0.68 }),
        roof: new THREE.MeshStandardMaterial({ map: T.concreteDark, color: 0x8b929c, roughness: 0.9, metalness: 0.08 }),
        helipad: new THREE.MeshStandardMaterial({ map: T.helipad, roughness: 0.82, metalness: 0.08 }),
        roadDeck: new THREE.MeshStandardMaterial({ map: T.road, roughness: 0.88, metalness: 0.05 }),
      };

      this.materialSpecs = specs;
    }

    // Call after city finishes queuing all structural pieces so InstancedMeshes are sized tightly
    finalizeStructuralMeshes() {
      // Clear old batches cleanly (keep shared unitBoxGeo alive)
      while (this.batchGroup.children.length > 0) {
        const ch = this.batchGroup.children[0];
        this.batchGroup.remove(ch);
      }
      this.materialBatches = {};

      const counts = {};
      for (let i = 0; i < this.pieces.length; i++) {
        const k = this.pieces[i].materialKey;
        counts[k] = (counts[k] || 0) + 1;
      }

      Object.keys(counts).forEach((k) => {
        const mat = this.materialSpecs[k] || this.materialSpecs.concreteLight;
        const mesh = new THREE.InstancedMesh(this.unitBoxGeo, mat, counts[k]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        this.batchGroup.add(mesh);
        this.materialBatches[k] = { mesh, cursor: 0, dirty: true };
      });

      for (let i = 0; i < this.pieces.length; i++) {
        const p = this.pieces[i];
        const batch = this.materialBatches[p.materialKey];
        p.batch = batch;
        p.instanceIndex = batch.cursor++;
        this._writePieceMatrix(p);
        batch.mesh.setColorAt(p.instanceIndex, _color.setHex(p.tintHex));
      }

      Object.keys(this.materialBatches).forEach((k) => {
        const b = this.materialBatches[k];
        b.mesh.instanceMatrix.needsUpdate = true;
        if (b.mesh.instanceColor) b.mesh.instanceColor.needsUpdate = true;
      });
    }

    _writePieceMatrix(p) {
      if (!p.batch) return;
      if (p.state === 'shattered') {
        _mat4.makeScale(0, 0, 0);
      } else {
        _mat4.compose(p.pos, p.quat, p.size);
      }
      p.batch.mesh.setMatrixAt(p.instanceIndex, _mat4);
      p.batch.dirty = true;
    }

    clearAll() {
      this.buildings = [];
      this.pieces = [];
      this.dynamicPieces = [];
      this.topplingClusters = [];
      this.geysers = [];
      this.rubbleGrid.fill(0);
      this.totalDestructibleWeight = 0;
      this.destroyedWeight = 0;
      this.totalDamageValue = 0;
      this.destroyedCount = 0;

      // Remove props from scene
      for (let i = 0; i < this.props.length; i++) {
        if (this.props[i].mesh && this.props[i].mesh.parent) {
          this.props[i].mesh.parent.remove(this.props[i].mesh);
        }
      }
      this.props = [];

      // Reset FX pools
      _mat4.makeScale(0, 0, 0);
      for (let i = 0; i < this.maxDebris; i++) {
        this.debrisPool[i].active = false;
        this.debrisMesh.setMatrixAt(i, _mat4);
      }
      this.debrisMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < this.maxShards; i++) {
        this.shardPool[i].active = false;
        this.shardMesh.setMatrixAt(i, _mat4);
      }
      this.shardMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < this.maxDust; i++) {
        this.dustPool[i].active = false;
        this.dustMesh.setMatrixAt(i, _mat4);
      }
      this.dustMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < this.maxSparks; i++) {
        this.sparkPool[i].active = false;
        this.sparkMesh.setMatrixAt(i, _mat4);
      }
      this.sparkMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < this.maxScorches; i++) {
        this.scorchMesh.setMatrixAt(i, _mat4);
      }
      this.scorchMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < this.shockwaves.length; i++) {
        this.shockwaves[i].active = false;
        this.shockwaves[i].mesh.visible = false;
      }
    }

    registerBuilding(name, totalValueM, centerX, centerZ, opts) {
      const o = opts || {};
      const b = {
        id: this.buildings.length,
        name,
        totalValueM,
        centerX,
        centerZ,
        isBridge: !!o.isBridge,
        pieces: [],
        floorsCount: 0,
        floorInitialSupports: {},
        collapsedAnnounced: false,
        intactCount: 0,
      };
      this.buildings.push(b);
      return b;
    }

    addStructuralPiece(building, opts) {
      const sx = opts.sx, sy = opts.sy, sz = opts.sz;
      const isGlass = opts.materialKey.startsWith('glass') || opts.materialKey === 'storefront';
      const weight = opts.weight != null ? opts.weight : Math.max(0.8, (sx * sy * sz) * 0.08);
      const piece = {
        id: this.pieces.length,
        building,
        floor: opts.floor || 0,
        gx: opts.gx || 0,
        gz: opts.gz || 0,
        role: opts.role || 'block', // 'pillar', 'pier', 'facade', 'slab', 'roof', 'deck'
        isSupport: opts.isSupport !== undefined ? opts.isSupport : (opts.role === 'pillar' || opts.role === 'pier' || opts.role === 'core'),
        pos: new THREE.Vector3(opts.x, opts.y, opts.z),
        quat: new THREE.Quaternion(),
        size: new THREE.Vector3(sx, sy, sz),
        hx: sx * 0.5,
        hy: sy * 0.5,
        hz: sz * 0.5,
        radius: Math.sqrt(sx * sx + sy * sy + sz * sz) * 0.5,
        hp: opts.hp || (isGlass ? 32 : 95),
        maxHp: opts.hp || (isGlass ? 32 : 95),
        mass: Math.max(2, sx * sy * sz * (isGlass ? 0.5 : 1.4)),
        materialKey: opts.materialKey || 'concreteLight',
        isGlass,
        tintHex: opts.tintHex != null ? opts.tintHex : 0xffffff,
        debrisColorHex: opts.debrisColorHex != null ? opts.debrisColorHex : (isGlass ? 0x8ad6f5 : 0xaeb3ba),
        valueM: opts.valueM || 0.45,
        weight,
        state: 'intact', // 'intact', 'tilting', 'dynamic', 'sleeping', 'shattered'
        scored: false,
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        sleepTimer: 0,
        supportIds: [],
        sameFloorNeighbors: [],
        externalSupports: opts.externalSupports || [],
        batch: null,
        instanceIndex: -1,
        cluster: null,
        localOffset: new THREE.Vector3(),
      };
      if (opts.rotY) {
        piece.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), opts.rotY);
      }

      this.pieces.push(piece);
      building.pieces.push(piece);
      building.intactCount++;
      if (piece.floor + 1 > building.floorsCount) building.floorsCount = piece.floor + 1;
      if (piece.isSupport) {
        building.floorInitialSupports[piece.floor] = (building.floorInitialSupports[piece.floor] || 0) + 1;
      }

      this.totalDestructibleWeight += weight;
      return piece;
    }

    // Build structural support links automatically by spatial overlap between adjacent floors
    buildBuildingSupportGraph(building) {
      const byFloor = {};
      for (let i = 0; i < building.pieces.length; i++) {
        const p = building.pieces[i];
        if (!byFloor[p.floor]) byFloor[p.floor] = [];
        byFloor[p.floor].push(p);
      }

      for (let i = 0; i < building.pieces.length; i++) {
        const p = building.pieces[i];
        // Same-floor neighbors (within touching distance)
        const same = byFloor[p.floor] || [];
        for (let j = 0; j < same.length; j++) {
          const o = same[j];
          if (o === p) continue;
          const dx = Math.abs(p.pos.x - o.pos.x);
          const dz = Math.abs(p.pos.z - o.pos.z);
          if (dx <= p.hx + o.hx + 0.85 && dz <= p.hz + o.hz + 0.85) {
            p.sameFloorNeighbors.push(o);
          }
        }

        // Direct supports on floor - 1 (glass facades cannot bear upper-floor structural loads)
        if (p.floor > 0) {
          const below = byFloor[p.floor - 1] || [];
          for (let j = 0; j < below.length; j++) {
            const b = below[j];
            if (b.isGlass && !b.isSupport) continue;
            const dx = Math.abs(p.pos.x - b.pos.x);
            const dz = Math.abs(p.pos.z - b.pos.z);
            if (dx <= p.hx + b.hx + 0.75 && dz <= p.hz + b.hz + 0.75) {
              p.supportIds.push(b);
            }
          }
        }
      }
    }

    addProp(prop) {
      prop.weight = prop.weight || 0.7;
      prop.valueM = prop.valueM || 0.12;
      prop.scored = false;
      prop.state = prop.isTraffic ? 'traffic' : 'static';
      prop.vel = new THREE.Vector3();
      prop.angVel = new THREE.Vector3();
      prop.sleepTimer = 0;
      prop.radius = prop.radius || 1.4;
      prop.halfY = prop.halfY || 0.8;
      this.props.push(prop);
      this.totalDestructibleWeight += prop.weight;
      return prop;
    }

    // --- Rubble heightfield helpers ---
    getRubbleHeight(x, z) {
      const gx = Math.floor((x - this.gridOrigin) / this.cellSize);
      const gz = Math.floor((z - this.gridOrigin) / this.cellSize);
      if (gx < 0 || gx >= this.gridSize || gz < 0 || gz >= this.gridSize) return 0;
      return this.rubbleGrid[gz * this.gridSize + gx];
    }

    addRubbleHeight(x, z, amount) {
      const gx = Math.floor((x - this.gridOrigin) / this.cellSize);
      const gz = Math.floor((z - this.gridOrigin) / this.cellSize);
      if (gx < 0 || gx >= this.gridSize || gz < 0 || gz >= this.gridSize) return;
      const idx = gz * this.gridSize + gx;
      this.rubbleGrid[idx] = Math.min(3.2, this.rubbleGrid[idx] + amount);
    }

    // --- Scoring & Destruction Tracking ---
    _scorePiece(p) {
      if (p.scored) return;
      p.scored = true;
      this.destroyedWeight += p.weight;
      this.totalDamageValue += p.valueM;
      this.destroyedCount++;
      if (p.building) {
        p.building.intactCount = Math.max(0, p.building.intactCount - 1);
      }
      if (this.callbacks.onScore) {
        this.callbacks.onScore(p.valueM, p.isGlass ? 'glass' : 'structure');
      }
    }

    _scoreProp(prop) {
      if (prop.scored) return;
      prop.scored = true;
      this.destroyedWeight += prop.weight;
      this.totalDamageValue += prop.valueM;
      this.destroyedCount++;
      if (this.callbacks.onScore) {
        this.callbacks.onScore(prop.valueM, prop.kind || 'prop');
      }
    }

    getDestructionPercent() {
      if (this.totalDestructibleWeight <= 0) return 0;
      return Math.min(100, (this.destroyedWeight / this.totalDestructibleWeight) * 100);
    }

    // --- FX Spawners ---
    spawnFlash(x, y, z, colorHex, intensity) {
      const f = this.flashLights[this.flashCursor];
      this.flashCursor = (this.flashCursor + 1) % this.flashLights.length;
      f.light.position.set(x, y, z);
      f.light.color.setHex(colorHex || 0xff9f38);
      f.light.intensity = intensity || 5.5;
      f.life = f.maxLife;
    }

    spawnShockwave(x, y, z, maxRadius, colorHex) {
      const s = this.shockwaves[this.shockwaveCursor];
      this.shockwaveCursor = (this.shockwaveCursor + 1) % this.shockwaves.length;
      s.active = true;
      s.age = 0;
      s.maxAge = 0.42;
      s.maxRadius = maxRadius || 12;
      s.mat.color.setHex(colorHex || 0xffc66d);
      s.mat.opacity = 0.85;
      s.mesh.position.set(x, Math.max(0.18, y), z);
      s.mesh.scale.set(0.5, 0.5, 0.5);
      s.mesh.visible = true;
    }

    spawnScorch(x, z, radius) {
      const idx = this.scorchCursor;
      this.scorchCursor = (this.scorchCursor + 1) % this.maxScorches;
      _pos.set(x, 0.06 + (idx % 5) * 0.004, z);
      _quat.identity();
      _scale.set(radius, 1, radius);
      _mat4.compose(_pos, _quat, _scale);
      this.scorchMesh.setMatrixAt(idx, _mat4);
      this.scorchMesh.instanceMatrix.needsUpdate = true;
    }

    spawnDust(x, y, z, count, spread, colorHex, scaleMult) {
      const sm = scaleMult || 1.0;
      for (let i = 0; i < count; i++) {
        const d = this.dustPool[this.dustCursor];
        const idx = this.dustCursor;
        this.dustCursor = (this.dustCursor + 1) % this.maxDust;
        d.active = true;
        d.age = 0;
        d.maxAge = 1.1 + Math.random() * 1.3;
        d.pos.set(
          x + (Math.random() - 0.5) * spread,
          Math.max(0.4, y + (Math.random() - 0.3) * spread * 0.6),
          z + (Math.random() - 0.5) * spread
        );
        d.vel.set(
          (Math.random() - 0.5) * 5.2,
          1.4 + Math.random() * 3.8,
          (Math.random() - 0.5) * 5.2
        );
        d.startScale = (0.45 + Math.random() * 0.45) * sm;
        d.endScale = (1.85 + Math.random() * 1.35) * sm;
        d.gravity = 0.9;
        this.dustMesh.setColorAt(idx, _color.setHex(colorHex || 0xd6cdc0));
      }
      if (this.dustMesh.instanceColor) this.dustMesh.instanceColor.needsUpdate = true;
    }

    spawnWaterSpray(x, y, z, count, upwardSpeed) {
      for (let i = 0; i < count; i++) {
        const d = this.dustPool[this.dustCursor];
        const idx = this.dustCursor;
        this.dustCursor = (this.dustCursor + 1) % this.maxDust;
        d.active = true;
        d.age = 0;
        d.maxAge = 0.55 + Math.random() * 0.45;
        d.pos.set(x + (Math.random() - 0.5) * 0.6, y + Math.random() * 0.4, z + (Math.random() - 0.5) * 0.6);
        d.vel.set(
          (Math.random() - 0.5) * 4.5,
          (upwardSpeed || 9.0) * (0.7 + Math.random() * 0.5),
          (Math.random() - 0.5) * 4.5
        );
        d.startScale = 0.35;
        d.endScale = 1.15;
        d.gravity = -18.0;
        this.dustMesh.setColorAt(idx, _color.setHex(0xbdeeff));
      }
      if (this.dustMesh.instanceColor) this.dustMesh.instanceColor.needsUpdate = true;
    }

    spawnSparks(x, y, z, count, speed, isFire) {
      for (let i = 0; i < count; i++) {
        const s = this.sparkPool[this.sparkCursor];
        const idx = this.sparkCursor;
        this.sparkCursor = (this.sparkCursor + 1) % this.maxSparks;
        s.active = true;
        s.age = 0;
        s.maxAge = isFire ? (0.32 + Math.random() * 0.34) : (0.35 + Math.random() * 0.48);
        s.pos.set(
          x + (Math.random() - 0.5) * (isFire ? 1.8 : 0.7),
          Math.max(0.2, y + (Math.random() - 0.5) * (isFire ? 1.6 : 0.7)),
          z + (Math.random() - 0.5) * (isFire ? 1.8 : 0.7)
        );
        const theta = Math.random() * Math.PI * 2;
        const up = Math.random() * 0.9 + 0.15;
        const spd = (speed || 14) * (0.45 + Math.random() * 0.85);
        s.vel.set(Math.cos(theta) * spd, up * spd, Math.sin(theta) * spd);
        s.size = isFire ? (1.8 + Math.random() * 2.2) : (0.65 + Math.random() * 0.75);
        s.isFire = !!isFire;
        const cHex = isFire
          ? (Math.random() > 0.35 ? 0xff7b24 : 0xffe484)
          : (Math.random() > 0.3 ? 0xffcb5c : 0xffffff);
        this.sparkMesh.setColorAt(idx, _color.setHex(cHex));
      }
      if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    }

    spawnGlassShards(x, y, z, count, baseVel, spread) {
      for (let i = 0; i < count; i++) {
        const sh = this.shardPool[this.shardCursor];
        this.shardCursor = (this.shardCursor + 1) % this.maxShards;
        sh.active = true;
        sh.age = 0;
        sh.maxAge = 1.6 + Math.random() * 1.4;
        sh.pos.set(
          x + (Math.random() - 0.5) * spread,
          Math.max(0.3, y + (Math.random() - 0.5) * spread),
          z + (Math.random() - 0.5) * spread
        );
        sh.vel.set(
          (baseVel ? baseVel.x * 0.5 : 0) + (Math.random() - 0.5) * 14,
          (baseVel ? baseVel.y * 0.4 : 0) + 2 + Math.random() * 8,
          (baseVel ? baseVel.z * 0.5 : 0) + (Math.random() - 0.5) * 14
        );
        sh.quat.setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
        sh.angVel.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18);
        const sc = 0.55 + Math.random() * 1.05;
        sh.scale.set(sc, sc, sc * (0.6 + Math.random() * 0.8));
      }
    }

    spawnDebrisChunk(x, y, z, sx, sy, sz, vx, vy, vz, colorHex) {
      const idx = this.debrisCursor;
      this.debrisCursor = (this.debrisCursor + 1) % this.maxDebris;
      const d = this.debrisPool[idx];
      d.active = true;
      d.sleeping = false;
      d.sleepTimer = 0;
      d.age = 0;
      d.pos.set(x, Math.max(0.35, y), z);
      d.vel.set(vx, vy, vz);
      d.quat.setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
      d.angVel.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
      d.scale.set(sx, sy, sz);
      this.debrisMesh.setColorAt(idx, _color.setHex(colorHex || 0xb0b5bc));
      if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
    }

    shatterPiece(p, impactVel) {
      if (p.state === 'shattered') return;
      p.state = 'shattered';
      this._scorePiece(p);
      this._writePieceMatrix(p);

      const bv = impactVel || p.vel;
      if (p.isGlass) {
        this.spawnGlassShards(p.pos.x, p.pos.y, p.pos.z, 10, bv, Math.max(p.size.x, p.size.y) * 0.8);
        this.spawnSparks(p.pos.x, p.pos.y, p.pos.z, 4, 9, false);
        if (this.audio) this.audio.playGlassShatter(0.8);
      } else {
        const chunks = Math.min(4, Math.max(2, Math.round(Math.cbrt(p.size.x * p.size.y * p.size.z) * 0.8)));
        for (let i = 0; i < chunks; i++) {
          const sx = Math.max(0.55, Math.min(2.0, p.size.x * (0.32 + Math.random() * 0.25)));
          const sy = Math.max(0.45, Math.min(1.6, p.size.y * (0.32 + Math.random() * 0.28)));
          const sz = Math.max(0.55, Math.min(2.0, p.size.z * (0.32 + Math.random() * 0.25)));
          this.spawnDebrisChunk(
            p.pos.x + (Math.random() - 0.5) * p.size.x * 0.6,
            p.pos.y + (Math.random() - 0.5) * p.size.y * 0.6,
            p.pos.z + (Math.random() - 0.5) * p.size.z * 0.6,
            sx, sy, sz,
            bv.x * 0.45 + (Math.random() - 0.5) * 11,
            Math.max(2.0, bv.y * 0.35 + 2.5 + Math.random() * 7),
            bv.z * 0.45 + (Math.random() - 0.5) * 11,
            p.debrisColorHex
          );
        }
        this.spawnDust(p.pos.x, p.pos.y, p.pos.z, 5, Math.max(p.size.x, p.size.z) * 0.7, 0xd4cabd, 1.15);
        this.spawnSparks(p.pos.x, p.pos.y, p.pos.z, 4, 11, false);
        if (this.audio) this.audio.playConcreteCollapse(0.75);
      }
    }

    releasePieceToDynamic(p, vx, vy, vz, wx, wy, wz) {
      if (p.state === 'dynamic' || p.state === 'shattered') return;
      const wasIntact = p.state === 'intact';
      p.state = 'dynamic';
      p.cluster = null;
      p.sleepTimer = 0;
      p.vel.set(vx || 0, vy || 0, vz || 0);
      p.angVel.set(
        wx !== undefined ? wx : (Math.random() - 0.5) * 2.6,
        wy !== undefined ? wy : (Math.random() - 0.5) * 2.2,
        wz !== undefined ? wz : (Math.random() - 0.5) * 2.6
      );
      this._scorePiece(p);
      this.dynamicPieces.push(p);

      // Slight scorch/stress darken when broken loose
      if (wasIntact && p.batch && p.batch.mesh.instanceColor) {
        _color.setHex(p.tintHex).multiplyScalar(0.86);
        p.batch.mesh.setColorAt(p.instanceIndex, _color);
        p.batch.mesh.instanceColor.needsUpdate = true;
      }
    }

    // --- Core Structural Collapse & Cantilever Toppling Solver ---
    evaluateBuildingStability(building, blastOrigin) {
      if (!building || building.intactCount === 0) return;

      const intact = [];
      for (let i = 0; i < building.pieces.length; i++) {
        if (building.pieces[i].state === 'intact') intact.push(building.pieces[i]);
      }
      if (intact.length === 0) return;

      // Step 1: Grounded support BFS from floor 0
      const grounded = new Set();
      const queue = [];

      for (let i = 0; i < intact.length; i++) {
        const p = intact[i];
        if (p.floor === 0) {
          grounded.add(p);
          if (p.isSupport || !p.isGlass) {
            queue.push(p);
          }
        }
      }

      // Propagate vertical support upwards & 1-hop horizontal cantilever support
      const supportedByVertical = new Set(grounded);
      let head = 0;
      while (head < queue.length) {
        const curr = queue[head++];
        // Check pieces on same floor (only if curr is vertically supported and a support/slab)
        if (supportedByVertical.has(curr)) {
          for (let i = 0; i < curr.sameFloorNeighbors.length; i++) {
            const nb = curr.sameFloorNeighbors[i];
            if (nb.state === 'intact' && !grounded.has(nb)) {
              // Bridge decks/skybridges can cantilever 1 hop from a pier
              grounded.add(nb);
              queue.push(nb);
            }
          }
        }
      }

      // Iterative upward pass floor by floor for clean multi-story propagation
      for (let f = 1; f < building.floorsCount; f++) {
        const floorPieces = intact.filter((p) => p.floor === f);
        // First mark pieces directly resting on a grounded piece below (or intact external cross-building support)
        const floorVert = [];
        for (let i = 0; i < floorPieces.length; i++) {
          const p = floorPieces[i];
          let hasBelow = false;
          for (let j = 0; j < p.supportIds.length; j++) {
            if (grounded.has(p.supportIds[j])) {
              hasBelow = true;
              break;
            }
          }
          // For bridge/skybridge spans anchored to both ends: require ALL external supports OR at least 2 direct supports on multi-span deck
          if (p.externalSupports && p.externalSupports.length > 0) {
            let intactExt = 0;
            for (let j = 0; j < p.externalSupports.length; j++) {
              if (p.externalSupports[j].state === 'intact') intactExt++;
            }
            if (intactExt >= Math.min(2, p.externalSupports.length)) {
              hasBelow = true;
            }
          } else if (building.isBridge && p.role === 'deck' && p.supportIds.length >= 2) {
            // Bridge deck span spans between 2 bents: if either supporting bent is gone, that span collapses!
            let intactBents = 0;
            for (let j = 0; j < p.supportIds.length; j++) {
              if (grounded.has(p.supportIds[j])) intactBents++;
            }
            hasBelow = intactBents >= 2;
          }
          if (hasBelow) {
            grounded.add(p);
            floorVert.push(p);
          }
        }
        // Allow 1 horizontal neighbor hop from directly supported pieces on same floor (disabled for bridge spans so damaged spans break locally)
        if (!building.isBridge) {
          for (let i = 0; i < floorVert.length; i++) {
            const vp = floorVert[i];
            for (let j = 0; j < vp.sameFloorNeighbors.length; j++) {
              const nb = vp.sameFloorNeighbors[j];
              if (nb.state === 'intact' && !grounded.has(nb)) {
                grounded.add(nb);
              }
            }
          }
        } else {
          // Guardrails on a bridge follow their directly adjacent supported road deck
          for (let i = 0; i < floorVert.length; i++) {
            const vp = floorVert[i];
            if (vp.role !== 'deck') continue;
            for (let j = 0; j < vp.sameFloorNeighbors.length; j++) {
              const nb = vp.sameFloorNeighbors[j];
              if (nb.state === 'intact' && nb.role !== 'deck' && !grounded.has(nb)) {
                grounded.add(nb);
              }
            }
          }
        }
      }

      // Any intact piece NOT in grounded is disconnected -> collapse!
      const unsupported = [];
      for (let i = 0; i < intact.length; i++) {
        if (!grounded.has(intact[i])) unsupported.push(intact[i]);
      }

      if (unsupported.length >= 3 && !building.isBridge) {
        this._spawnTopplingCluster(building, unsupported, blastOrigin, false);
      } else {
        for (let i = 0; i < unsupported.length; i++) {
          const p = unsupported[i];
          this.releasePieceToDynamic(
            p,
            (Math.random() - 0.5) * 4.0,
            -1.5,
            (Math.random() - 0.5) * 4.0
          );
        }
      }

      // Step 2: Cantilever Overbalance Check per floor (towers LEAN & TOPPLE when one side is blasted; bridges collapse span-by-span!)
      if (!building.isBridge) for (let f = 0; f < building.floorsCount - 1; f++) {
        const initSup = building.floorInitialSupports[f] || 0;
        if (initSup < 2) continue;

        const remSupports = [];
        const upperPieces = [];
        for (let i = 0; i < building.pieces.length; i++) {
          const p = building.pieces[i];
          if (p.state !== 'intact') continue;
          if (p.floor === f && p.isSupport) remSupports.push(p);
          if (p.floor > f) upperPieces.push(p);
        }

        if (upperPieces.length < 3) continue;

        // If ALL supports on floor f are gone, upperPieces already caught above, except if held by facade.
        // If supports dropped below 55% OR COM overhangs remaining supports -> TOPPLE!
        let triggerTopple = false;
        let pivotX = building.centerX;
        let pivotZ = building.centerZ;
        let tipDirX = 1;
        let tipDirZ = 0;

        if (remSupports.length === 0) {
          triggerTopple = true;
        } else {
          // Compute remaining support bounds & centroid
          let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
          let supCx = 0, supCz = 0;
          for (let i = 0; i < remSupports.length; i++) {
            const s = remSupports[i];
            minX = Math.min(minX, s.pos.x - s.hx);
            maxX = Math.max(maxX, s.pos.x + s.hx);
            minZ = Math.min(minZ, s.pos.z - s.hz);
            maxZ = Math.max(maxZ, s.pos.z + s.hz);
            supCx += s.pos.x;
            supCz += s.pos.z;
          }
          supCx /= remSupports.length;
          supCz /= remSupports.length;

          // Compute upper mass center of mass
          let comX = 0, comZ = 0, totalM = 0;
          for (let i = 0; i < upperPieces.length; i++) {
            const u = upperPieces[i];
            comX += u.pos.x * u.mass;
            comZ += u.pos.z * u.mass;
            totalM += u.mass;
          }
          comX /= totalM;
          comZ /= totalM;

          const ratio = remSupports.length / initSup;
          const margin = 0.35;
          const overhang =
            comX < minX - margin || comX > maxX + margin ||
            comZ < minZ - margin || comZ > maxZ + margin;

          if (overhang || ratio <= 0.54) {
            triggerTopple = true;
            pivotX = supCx;
            pivotZ = supCz;
            tipDirX = comX - supCx;
            tipDirZ = comZ - supCz;
            if (Math.hypot(tipDirX, tipDirZ) < 0.4) {
              // Lean toward the blasted side!
              if (blastOrigin) {
                tipDirX = blastOrigin.x - building.centerX;
                tipDirZ = blastOrigin.z - building.centerZ;
              } else {
                tipDirX = Math.random() - 0.5;
                tipDirZ = Math.random() - 0.5;
              }
            }
          }
        }

        if (triggerTopple) {
          // Also include weak intact facades on floor f so the whole upper chunk shears cleanly
          const clusterPieces = upperPieces.slice();
          for (let i = 0; i < building.pieces.length; i++) {
            const p = building.pieces[i];
            if (p.state === 'intact' && p.floor === f && !p.isSupport) {
              clusterPieces.push(p);
            }
          }
          this._spawnTopplingCluster(building, clusterPieces, blastOrigin, true, pivotX, pivotZ, tipDirX, tipDirZ);
          break; // Lowest destabilized floor takes everything above it
        }
      }

      // Check building collapse milestone
      this._checkBuildingCollapsed(building);
    }

    _spawnTopplingCluster(building, pieces, blastOrigin, hasPivot, px, pz, tdx, tdz) {
      if (!pieces.length) return;

      // Find lowest Y and centroid
      let minY = Infinity, cx = 0, cy = 0, cz = 0;
      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        if (p.pos.y - p.hy < minY) minY = p.pos.y - p.hy;
        cx += p.pos.x;
        cy += p.pos.y;
        cz += p.pos.z;
      }
      cx /= pieces.length;
      cy /= pieces.length;
      cz /= pieces.length;

      let tipX = hasPivot ? tdx : (blastOrigin ? blastOrigin.x - cx : (Math.random() - 0.5));
      let tipZ = hasPivot ? tdz : (blastOrigin ? blastOrigin.z - cz : (Math.random() - 0.5));
      const len = Math.hypot(tipX, tipZ);
      if (len < 0.05) {
        tipX = 1;
        tipZ = 0;
      } else {
        tipX /= len;
        tipZ /= len;
      }

      // Pivot on ground/fracture plane
      const pivot = new THREE.Vector3(
        hasPivot ? px : cx + tipX * 1.4,
        Math.max(0.2, minY),
        hasPivot ? pz : cz + tipZ * 1.4
      );

      // Rotation axis perpendicular to tipDir and Up (Y x tipDir)
      // Wait: if tipDir = (1, 0, 0) (+X), rotating +Y toward +X is a NEGATIVE rotation around +Z,
      // which is a POSITIVE rotation around (0, 0, -1) = tipDir x Up? Let's check:
      // cross(Up(0,1,0), tipDir(1,0,0)) = (0,0,-1). Rotating (0,1,0) by +theta around (0,0,-1) gives (sin(t), cos(t), 0) -> +X! YES!
      const axis = new THREE.Vector3(-tipZ, 0, tipX).normalize();
      // Check: cross((0,1,0), (tipX, 0, tipZ)) = (1*tipZ - 0, 0, 0 - 1*tipX) = (tipZ, 0, -tipX).
      // Let's verify with tip=(1,0,0): axis = (0,0,-1). Rotate (0,1,0) by +theta around (0,0,-1):
      // v' = v cos + (k x v) sin = (0,cos,0) + ((0,0,-1) x (0,1,0)) sin = (0,cos,0) + (1,0,0) sin = (+sin, cos, 0)!
      axis.set(tipZ, 0, -tipX).normalize();

      const cluster = {
        building,
        pieces: [],
        pivot,
        axis,
        tipDir: new THREE.Vector3(tipX, 0, tipZ),
        angle: 0,
        angVel: 0.22 + Math.random() * 0.16,
        fallVelY: hasPivot ? 0 : -1.5,
        age: 0,
        dustTimer: 0,
      };

      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];
        if (p.state !== 'intact') continue;
        p.state = 'tilting';
        p.cluster = cluster;
        p.localOffset.copy(p.pos).sub(pivot);
        p.baseQuat = p.quat.clone();
        p.shearAngle = 0.34 + Math.random() * 0.44 + (p.isGlass ? -0.14 : 0);
        this._scorePiece(p);
        cluster.pieces.push(p);
      }

      if (cluster.pieces.length > 0) {
        this.topplingClusters.push(cluster);
        // Dramatic fracture burst along the shear plane!
        this.spawnDust(pivot.x, pivot.y + 1.2, pivot.z, Math.min(18, 6 + Math.floor(cluster.pieces.length * 0.3)), 7.5, 0xd9cfc2, 1.5);
        this.spawnSparks(pivot.x, pivot.y + 1.0, pivot.z, 10, 12, false);
        if (this.audio) {
          this.audio.playConcreteCollapse(Math.min(1.4, 0.7 + cluster.pieces.length * 0.03));
          if (cluster.pieces.length >= 8 && this.audio.playStructuralGroan) {
            this.audio.playStructuralGroan();
          }
        }
        if (this.callbacks.onHeavyEvent) {
          this.callbacks.onHeavyEvent(Math.min(1.2, 0.4 + cluster.pieces.length * 0.02), cluster.pieces.length >= 12);
        }
      }
    }

    _checkBuildingCollapsed(building) {
      if (building.collapsedAnnounced) return;
      const total = building.pieces.length;
      if (total < 6) return;
      const destroyed = total - building.intactCount;
      if (destroyed / total >= 0.62) {
        building.collapsedAnnounced = true;
        if (this.audio) this.audio.playMilestone();
        if (this.callbacks.onBuildingCollapsed) {
          this.callbacks.onBuildingCollapsed(building);
        }
      }
    }

    // --- Explosions & Direct Impacts ---
    applyExplosion(x, y, z, radius, force, damage, options) {
      const opts = options || {};
      const origin = new THREE.Vector3(x, y, z);
      const affectedBuildings = new Set();

      // Visual & audio FX
      this.spawnFlash(x, y + 1.2, z, opts.flashColor || 0xff9b38, Math.min(9, 4.5 + radius * 0.35));
      this.spawnShockwave(x, Math.min(y, 0.5), z, radius * 1.35, opts.ringColor || 0xffc66d);
      if (y < 5.5) this.spawnScorch(x, z, radius * 0.52);
      this.spawnSparks(x, y, z, Math.round(14 + radius * 1.4), 16 + radius * 0.6, true);
      this.spawnSparks(x, y, z, Math.round(12 + radius), 22, false);
      this.spawnDust(x, y, z, Math.round(9 + radius * 0.9), radius * 0.6, 0x736c66, 1.35);

      if (this.audio) this.audio.playExplosion(Math.min(1.4, radius / 9.0));
      if (this.callbacks.onHeavyEvent) {
        this.callbacks.onHeavyEvent(Math.min(1.0, radius / 12.0), radius >= 11);
      }

      // 1. Structural building pieces
      for (let i = 0; i < this.pieces.length; i++) {
        const p = this.pieces[i];
        if (p.state === 'shattered') continue;

        const dx = p.pos.x - x;
        const dy = p.pos.y - y;
        const dz = p.pos.z - z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const effDist = Math.max(0.1, dist - p.radius * 0.65);

        if (effDist > radius) continue;

        const falloff = 1 - effDist / radius;
        const dmg = damage * (0.35 + 0.65 * falloff);
        const invD = 1 / Math.max(0.5, dist);
        const nx = dx * invD;
        const ny = Math.max(0.18, dy * invD + 0.35);
        const nz = dz * invD;
        const impulse = (force * falloff) / Math.sqrt(p.mass);

        if (p.state === 'intact') {
          p.hp -= dmg;
          if (p.hp <= 0) {
            affectedBuildings.add(p.building);
            if (p.isGlass || (falloff > 0.72 && damage > 110)) {
              _vecA.set(nx * impulse * 1.3, ny * impulse * 1.2, nz * impulse * 1.3);
              this.shatterPiece(p, _vecA);
            } else {
              this.releasePieceToDynamic(
                p,
                nx * impulse,
                ny * impulse,
                nz * impulse,
                (Math.random() - 0.5) * 6,
                (Math.random() - 0.5) * 5,
                (Math.random() - 0.5) * 6
              );
            }
          } else {
            // Visibly scorch damaged intact pieces
            if (p.batch && p.batch.mesh.instanceColor) {
              const hpRatio = Math.max(0.45, p.hp / p.maxHp);
              _color.setHex(p.tintHex).multiplyScalar(0.55 + 0.45 * hpRatio);
              p.batch.mesh.setColorAt(p.instanceIndex, _color);
              p.batch.mesh.instanceColor.needsUpdate = true;
            }
          }
        } else if (p.state === 'tilting') {
          // Blasting a mid-collapse toppling skyscraper shears struck sections right out of the cluster!
          p.cluster = null;
          if (p.isGlass || falloff > 0.55) {
            _vecA.set(nx * impulse * 1.4, ny * impulse * 1.3, nz * impulse * 1.4);
            this.shatterPiece(p, _vecA);
          } else {
            this.releasePieceToDynamic(
              p,
              nx * impulse * 1.25,
              ny * impulse * 1.25,
              nz * impulse * 1.25,
              (Math.random() - 0.5) * 8,
              (Math.random() - 0.5) * 6,
              (Math.random() - 0.5) * 8
            );
          }
        } else if (p.state === 'dynamic' || p.state === 'sleeping') {
          if (p.state === 'sleeping') {
            p.state = 'dynamic';
            p.sleepTimer = 0;
            this.dynamicPieces.push(p);
          }
          p.vel.x += nx * impulse * 1.15;
          p.vel.y += ny * impulse * 1.15;
          p.vel.z += nz * impulse * 1.15;
          p.angVel.x += (Math.random() - 0.5) * 7;
          p.angVel.z += (Math.random() - 0.5) * 7;
          if (falloff > 0.65 && (p.isGlass || force > 55)) {
            this.shatterPiece(p, p.vel);
          }
        }
      }

      // 2. Wake & blast nearby debris chunks
      for (let i = 0; i < this.maxDebris; i++) {
        const d = this.debrisPool[i];
        if (!d.active) continue;
        const dx = d.pos.x - x;
        const dy = d.pos.y - y;
        const dz = d.pos.z - z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < radius * radius) {
          const dist = Math.max(0.5, Math.sqrt(distSq));
          const f = (1 - dist / radius) * force * 0.42;
          d.sleeping = false;
          d.sleepTimer = 0;
          d.vel.x += (dx / dist) * f;
          d.vel.y += (0.4 + Math.max(0, dy / dist)) * f;
          d.vel.z += (dz / dist) * f;
          d.angVel.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
        }
      }

      // 3. Launch street props & vehicles!
      for (let i = 0; i < this.props.length; i++) {
        const pr = this.props[i];
        const dx = pr.mesh.position.x - x;
        const dy = pr.mesh.position.y - y;
        const dz = pr.mesh.position.z - z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist > radius * 1.25) continue;
        const falloff = 1 - dist / (radius * 1.25);
        const invD = 1 / Math.max(0.5, dist);
        this.launchProp(
          pr,
          (dx * invD) * force * falloff * 0.72,
          (0.45 + falloff * 0.85) * force * 0.5,
          (dz * invD) * force * falloff * 0.72
        );
      }

      // 4. Re-evaluate structural integrity of affected buildings + any cross-building skybridges
      affectedBuildings.forEach((b) => this.evaluateBuildingStability(b, origin));
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (b.isBridge && !affectedBuildings.has(b) && b.intactCount > 0) {
          this.evaluateBuildingStability(b, origin);
        }
      }
    }

    // Direct ram impact from the demolition rig's dozer blade!
    applyVehicleRam(ramX, ramY, ramZ, dirX, dirZ, forwardSpeed, isBoosting) {
      const canDamage = forwardSpeed > 2.2 || isBoosting;
      const hitRadius = isBoosting ? 4.4 : 3.3;
      const ramForce = (isBoosting ? 2.4 : 1.0) * Math.max(12, Math.abs(forwardSpeed) * 1.7);
      const ramDamage = canDamage ? ((isBoosting ? 135 : 58) + Math.abs(forwardSpeed) * 3.1) : 0;
      const affectedBuildings = new Set();
      let didHitHeavy = false;
      let blocked = false;

      // Check intact / sleeping building pieces within ram height
      for (let i = 0; i < this.pieces.length; i++) {
        const p = this.pieces[i];
        if (p.state === 'shattered' || p.state === 'tilting') continue;
        if (p.pos.y - p.hy > 4.6) continue; // Only ground/low level pieces can be rammed

        const dx = p.pos.x - ramX;
        const dz = p.pos.z - ramZ;
        const reachX = p.hx + hitRadius * 0.52;
        const reachZ = p.hz + hitRadius * 0.52;
        if (Math.abs(dx) > reachX || Math.abs(dz) > reachZ) continue;

        if (p.state === 'intact') {
          if (!canDamage) {
            blocked = true;
            continue;
          }
          p.hp -= ramDamage;
          if (p.hp <= 0) {
            affectedBuildings.add(p.building);
            didHitHeavy = true;
            const iv = _vecB.set(
              dirX * ramForce * 0.65 + (Math.random() - 0.5) * 6,
              3.5 + Math.random() * 4.5,
              dirZ * ramForce * 0.65 + (Math.random() - 0.5) * 6
            );
            if (p.isGlass || isBoosting) {
              this.shatterPiece(p, iv);
            } else {
              this.releasePieceToDynamic(p, iv.x, iv.y, iv.z);
              this.spawnSparks(p.pos.x, ramY + 0.8, p.pos.z, 7, 14, false);
              if (this.audio) this.audio.playMetalCrunch(0.85);
            }
          } else {
            // Knocked but still standing -> scorch, spark (throttled), and mark blocked if not boosting
            if (p.batch && p.batch.mesh.instanceColor) {
              const hpRatio = Math.max(0.45, p.hp / p.maxHp);
              _color.setHex(p.tintHex).multiplyScalar(0.55 + 0.45 * hpRatio);
              p.batch.mesh.setColorAt(p.instanceIndex, _color);
              p.batch.mesh.instanceColor.needsUpdate = true;
            }
            if (this.ramSfxCooldown <= 0) {
              this.ramSfxCooldown = 0.14;
              this.spawnSparks(ramX, ramY + 0.8, ramZ, 6, 11, false);
              if (this.audio) this.audio.playMetalCrunch(0.6);
            }
            if (!isBoosting) blocked = true;
          }
        } else if ((p.state === 'sleeping' || p.state === 'dynamic') && Math.abs(forwardSpeed) > 1.0) {
          // Plow fallen rubble cleanly out of the way!
          if (p.state === 'sleeping') {
            p.state = 'dynamic';
            p.sleepTimer = 0;
            this.dynamicPieces.push(p);
          }
          const sideSign = (dx * -dirZ + dz * dirX) >= 0 ? 1 : -1;
          p.vel.x += dirX * ramForce * 0.45 + (-dirZ * sideSign) * 8;
          p.vel.y += 2.2 + Math.random() * 2.5;
          p.vel.z += dirZ * ramForce * 0.45 + (dirX * sideSign) * 8;
          p.angVel.set((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7);
        }
      }

      // Smash props & cars when moving
      if (Math.abs(forwardSpeed) > 1.2 || isBoosting) {
        for (let i = 0; i < this.props.length; i++) {
          const pr = this.props[i];
          const dx = pr.mesh.position.x - ramX;
          const dz = pr.mesh.position.z - ramZ;
          const dist = Math.hypot(dx, dz);
          if (dist < pr.radius + hitRadius * 0.65 && pr.mesh.position.y < 3.6) {
            const side = (dx * -dirZ + dz * dirX) >= 0 ? 1 : -1;
            this.launchProp(
              pr,
              dirX * ramForce * 0.72 + (-dirZ * side) * 6.5,
              5.5 + ramForce * 0.24,
              dirZ * ramForce * 0.72 + (dirX * side) * 6.5
            );
            didHitHeavy = true;
          }
        }
      }

      if (affectedBuildings.size > 0) {
        const origin = new THREE.Vector3(ramX, ramY, ramZ);
        affectedBuildings.forEach((b) => this.evaluateBuildingStability(b, origin));
        for (let i = 0; i < this.buildings.length; i++) {
          const b = this.buildings[i];
          if (b.isBridge && !affectedBuildings.has(b) && b.intactCount > 0) {
            this.evaluateBuildingStability(b, origin);
          }
        }
      }

      if (didHitHeavy && this.callbacks.onHeavyEvent) {
        this.callbacks.onHeavyEvent(isBoosting ? 0.55 : 0.28, false);
      }
      return { blocked, hit: didHitHeavy };
    }

    // Prevent vehicle body from reversing or sliding through intact solid pillars/walls
    resolveVehicleBodyCollision(x, z, bodyRadius) {
      let rx = x, rz = z;
      let collided = false;
      for (let i = 0; i < this.pieces.length; i++) {
        const p = this.pieces[i];
        if (p.state !== 'intact' || p.isGlass) continue;
        if (p.pos.y - p.hy > 3.6) continue;
        const minX = p.pos.x - p.hx - bodyRadius;
        const maxX = p.pos.x + p.hx + bodyRadius;
        const minZ = p.pos.z - p.hz - bodyRadius;
        const maxZ = p.pos.z + p.hz + bodyRadius;
        if (rx > minX && rx < maxX && rz > minZ && rz < maxZ) {
          const penLeft = rx - minX;
          const penRight = maxX - rx;
          const penTop = rz - minZ;
          const penBot = maxZ - rz;
          const m = Math.min(penLeft, penRight, penTop, penBot);
          if (m === penLeft) rx = minX;
          else if (m === penRight) rx = maxX;
          else if (m === penTop) rz = minZ;
          else rz = maxZ;
          collided = true;
        }
      }
      return { x: rx, z: rz, collided };
    }

    launchProp(pr, vx, vy, vz) {
      const wasIntact = pr.state === 'static' || pr.state === 'traffic';
      pr.state = 'dynamic';
      pr.sleepTimer = 0;
      pr.vel.x += vx;
      pr.vel.y = Math.max(pr.vel.y + vy, vy);
      pr.vel.z += vz;
      pr.angVel.set(
        (Math.random() - 0.5) * 11,
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 11
      );

      if (wasIntact) {
        this._scoreProp(pr);
        this.spawnSparks(pr.mesh.position.x, pr.mesh.position.y + 0.8, pr.mesh.position.z, 6, 12, false);
        if (pr.kind === 'car') {
          if (this.audio) this.audio.playMetalCrunch(0.95);
          this.spawnDust(pr.mesh.position.x, pr.mesh.position.y + 0.8, pr.mesh.position.z, 4, 1.8, 0x555555, 0.9);
        } else if (pr.kind === 'hydrant') {
          if (this.audio) this.audio.playMetalCrunch(0.6);
          this.geysers.push({ x: pr.mesh.position.x, z: pr.mesh.position.z, life: 6.5, timer: 0 });
        } else if (pr.kind === 'tree') {
          this.spawnDust(pr.mesh.position.x, pr.mesh.position.y + 2.5, pr.mesh.position.z, 5, 2.5, 0x5a9e4b, 0.9);
        } else {
          if (this.audio) this.audio.playMetalCrunch(0.65);
        }
      }
    }

    // Raycast against intact & dynamic building pieces (for cannon aiming & shell impact)
    raycastBuildings(origin, dir, maxDist) {
      let bestT = maxDist;
      let hitPiece = null;

      for (let i = 0; i < this.pieces.length; i++) {
        const p = this.pieces[i];
        if (p.state === 'shattered') continue;
        // Fast bounding-sphere reject
        const ox = p.pos.x - origin.x;
        const oy = p.pos.y - origin.y;
        const oz = p.pos.z - origin.z;
        const proj = ox * dir.x + oy * dir.y + oz * dir.z;
        if (proj < -p.radius || proj > bestT + p.radius) continue;
        const dSq = ox * ox + oy * oy + oz * oz - proj * proj;
        if (dSq > p.radius * p.radius) continue;

        // Slab test in local AABB (accurate for intact, close approximation for dynamic)
        const minX = p.pos.x - p.hx, maxX = p.pos.x + p.hx;
        const minY = p.pos.y - p.hy, maxY = p.pos.y + p.hy;
        const minZ = p.pos.z - p.hz, maxZ = p.pos.z + p.hz;

        let tmin = 0;
        let tmax = bestT;

        if (Math.abs(dir.x) < 1e-6) {
          if (origin.x < minX || origin.x > maxX) continue;
        } else {
          let tx1 = (minX - origin.x) / dir.x;
          let tx2 = (maxX - origin.x) / dir.x;
          if (tx1 > tx2) { const tmp = tx1; tx1 = tx2; tx2 = tmp; }
          tmin = Math.max(tmin, tx1);
          tmax = Math.min(tmax, tx2);
          if (tmin > tmax) continue;
        }

        if (Math.abs(dir.y) < 1e-6) {
          if (origin.y < minY || origin.y > maxY) continue;
        } else {
          let ty1 = (minY - origin.y) / dir.y;
          let ty2 = (maxY - origin.y) / dir.y;
          if (ty1 > ty2) { const tmp = ty1; ty1 = ty2; ty2 = tmp; }
          tmin = Math.max(tmin, ty1);
          tmax = Math.min(tmax, ty2);
          if (tmin > tmax) continue;
        }

        if (Math.abs(dir.z) < 1e-6) {
          if (origin.z < minZ || origin.z > maxZ) continue;
        } else {
          let tz1 = (minZ - origin.z) / dir.z;
          let tz2 = (maxZ - origin.z) / dir.z;
          if (tz1 > tz2) { const tmp = tz1; tz1 = tz2; tz2 = tmp; }
          tmin = Math.max(tmin, tz1);
          tmax = Math.min(tmax, tz2);
          if (tmin > tmax) continue;
        }

        if (tmin > 0 && tmin < bestT) {
          bestT = tmin;
          hitPiece = p;
        }
      }

      if (hitPiece) {
        return {
          t: bestT,
          point: new THREE.Vector3(
            origin.x + dir.x * bestT,
            origin.y + dir.y * bestT,
            origin.z + dir.z * bestT
          ),
          piece: hitPiece,
        };
      }
      return null;
    }

    // --- Main Physics Step ---
    step(dt) {
      const clampedDt = Math.min(0.033, dt);
      if (this.ramSfxCooldown > 0) this.ramSfxCooldown = Math.max(0, this.ramSfxCooldown - clampedDt);

      this._stepTopplingClusters(clampedDt);
      this._stepDynamicPieces(clampedDt);
      this._stepProps(clampedDt);
      this._stepDebris(clampedDt);
      this._stepShards(clampedDt);
      this._stepDust(clampedDt);
      this._stepSparks(clampedDt);
      this._stepShockwavesAndLights(clampedDt);
      this._stepGeysers(clampedDt);

      // Flush dirty structural instanced matrices once per frame
      Object.keys(this.materialBatches).forEach((k) => {
        const b = this.materialBatches[k];
        if (b.dirty) {
          b.mesh.instanceMatrix.needsUpdate = true;
          b.dirty = false;
        }
      });
    }

    _stepTopplingClusters(dt) {
      for (let c = this.topplingClusters.length - 1; c >= 0; c--) {
        const cl = this.topplingClusters[c];
        cl.age += dt;
        cl.dustTimer += dt;

        // Gravitational angular acceleration of a toppling skyscraper!
        const angularAccel = 0.72 + Math.sin(cl.angle + 0.25) * 1.95;
        cl.angVel = Math.min(2.4, cl.angVel + angularAccel * dt);
        cl.angle += cl.angVel * dt;

        // Slight downward sink/collapse as supports crush beneath it
        cl.fallVelY = Math.max(-16, cl.fallVelY + GRAVITY * 0.22 * dt);
        cl.pivot.y = Math.max(0.0, cl.pivot.y + cl.fallVelY * dt);

        _quat.setFromAxisAngle(cl.axis, cl.angle);

        if (cl.dustTimer > 0.14) {
          cl.dustTimer = 0;
          this.spawnDust(cl.pivot.x, cl.pivot.y + 1.5, cl.pivot.z, 3, 6.5, 0xd4c9bc, 1.35);
        }

        let remaining = 0;
        for (let i = cl.pieces.length - 1; i >= 0; i--) {
          const p = cl.pieces[i];
          if (p.state !== 'tilting') {
            cl.pieces.splice(i, 1);
            continue;
          }

          // World position & rotation of piece attached to toppling tower
          _vecA.copy(p.localOffset).applyQuaternion(_quat);
          p.pos.copy(cl.pivot).add(_vecA);
          p.quat.copy(_quat).multiply(p.baseQuat);

          const groundY = this.getRubbleHeight(p.pos.x, p.pos.z);
          const hitGround = (p.pos.y - p.hy) <= groundY + 0.35;
          const shearBreak = cl.angle >= p.shearAngle || cl.angle > 0.88 || hitGround;

          if (shearBreak) {
            // Inherit tangential velocity = omega x r
            _vecB.copy(cl.axis).multiplyScalar(cl.angVel).cross(_vecA);
            const vx = _vecB.x + cl.tipDir.x * 2.2 + (Math.random() - 0.5) * 2.5;
            const vy = _vecB.y + cl.fallVelY - 1.5;
            const vz = _vecB.z + cl.tipDir.z * 2.2 + (Math.random() - 0.5) * 2.5;

            cl.pieces.splice(i, 1);
            if (hitGround && p.isGlass) {
              _vecC.set(vx, vy, vz);
              this.shatterPiece(p, _vecC);
            } else {
              this.releasePieceToDynamic(
                p,
                vx, vy, vz,
                cl.axis.x * cl.angVel + (Math.random() - 0.5) * 2.2,
                (Math.random() - 0.5) * 1.8,
                cl.axis.z * cl.angVel + (Math.random() - 0.5) * 2.2
              );
              if (hitGround) {
                this.spawnDust(p.pos.x, Math.max(0.5, p.pos.y), p.pos.z, 4, 3.0, 0xd4cabd, 1.25);
                if (this.audio) this.audio.playConcreteCollapse(0.85);
                if (this.callbacks.onHeavyEvent) this.callbacks.onHeavyEvent(0.32, false);
              }
            }
          } else {
            this._writePieceMatrix(p);
            remaining++;
          }
        }

        if (remaining === 0) {
          this._checkBuildingCollapsed(cl.building);
          this.topplingClusters.splice(c, 1);
        }
      }
    }

    _stepDynamicPieces(dt) {
      for (let i = this.dynamicPieces.length - 1; i >= 0; i--) {
        const p = this.dynamicPieces[i];
        if (p.state !== 'dynamic') {
          this.dynamicPieces.splice(i, 1);
          continue;
        }

        // Integrate gravity & velocity
        p.vel.y += GRAVITY * dt;
        p.pos.x += p.vel.x * dt;
        p.pos.y += p.vel.y * dt;
        p.pos.z += p.vel.z * dt;

        // World boundary bounce
        if (p.pos.x < -WORLD_LIMIT) { p.pos.x = -WORLD_LIMIT; p.vel.x = Math.abs(p.vel.x) * 0.4; }
        if (p.pos.x > WORLD_LIMIT) { p.pos.x = WORLD_LIMIT; p.vel.x = -Math.abs(p.vel.x) * 0.4; }
        if (p.pos.z < -WORLD_LIMIT) { p.pos.z = -WORLD_LIMIT; p.vel.z = Math.abs(p.vel.z) * 0.4; }
        if (p.pos.z > WORLD_LIMIT) { p.pos.z = WORLD_LIMIT; p.vel.z = -Math.abs(p.vel.z) * 0.4; }

        // Integrate quaternion rotation from angVel
        const wx = p.angVel.x, wy = p.angVel.y, wz = p.angVel.z;
        const wLen = Math.sqrt(wx * wx + wy * wy + wz * wz);
        if (wLen > 0.0001) {
          const halfAngle = wLen * dt * 0.5;
          const s = Math.sin(halfAngle) / wLen;
          _dq.set(wx * s, wy * s, wz * s, Math.cos(halfAngle));
          p.quat.premultiply(_dq).normalize();
        }

        // Compute rotated OBB lowest vertical extent (exact projection onto Y axis)
        _axisX.set(1, 0, 0).applyQuaternion(p.quat);
        _axisY.set(0, 1, 0).applyQuaternion(p.quat);
        _axisZ.set(0, 0, 1).applyQuaternion(p.quat);
        const halfHeightY =
          Math.abs(_axisX.y) * p.hx +
          Math.abs(_axisY.y) * p.hy +
          Math.abs(_axisZ.y) * p.hz;

        const floorY = this.getRubbleHeight(p.pos.x, p.pos.z);
        const bottomY = p.pos.y - halfHeightY;

        if (bottomY < floorY) {
          const impactSpeed = -p.vel.y;
          p.pos.y = floorY + halfHeightY;

          // Heavy ground impact -> secondary shatter into rubble chunks + dust!
          if (impactSpeed > 10.5 && (p.isGlass || p.size.x * p.size.y * p.size.z > 6)) {
            this.shatterPiece(p, p.vel);
            if (this.callbacks.onHeavyEvent) this.callbacks.onHeavyEvent(Math.min(0.55, impactSpeed * 0.022), false);
            this.dynamicPieces.splice(i, 1);
            continue;
          }

          // Water splash if hitting central reflecting pool!
          if (Math.abs(p.pos.x) < 11.5 && Math.abs(p.pos.z) < 11.5 && impactSpeed > 3.5) {
            this.spawnWaterSpray(p.pos.x, 0.35, p.pos.z, 6, Math.min(11, impactSpeed * 0.7));
          }

          if (impactSpeed > 4.2) {
            this.spawnDust(p.pos.x, floorY + 0.4, p.pos.z, 3, Math.max(p.size.x, p.size.z) * 0.5, 0xd3c9bc, 0.95);
            if (this.audio) this.audio.playConcreteCollapse(Math.min(0.9, impactSpeed * 0.06));
          }

          // Bounce & ground friction
          p.vel.y = impactSpeed > 1.8 ? impactSpeed * 0.24 : 0;
          p.vel.x *= 0.74;
          p.vel.z *= 0.74;

          // Torque toward settling flat on ground
          p.angVel.multiplyScalar(0.68);
          if (impactSpeed > 2.2) {
            p.angVel.x += (Math.random() - 0.5) * 1.4;
            p.angVel.z += (Math.random() - 0.5) * 1.4;
          }

          // Chain-reaction knock nearby cars/props on heavy slab slam!
          if (impactSpeed > 5.0) {
            for (let k = 0; k < this.props.length; k++) {
              const pr = this.props[k];
              if (pr.state === 'dynamic') continue;
              const pdx = pr.mesh.position.x - p.pos.x;
              const pdz = pr.mesh.position.z - p.pos.z;
              if (pdx * pdx + pdz * pdz < (p.radius + pr.radius + 1.2) ** 2) {
                this.launchProp(pr, pdx * 2.5, 6.5, pdz * 2.5);
              }
            }
          }
        } else {
          // Subtle air damping
          p.vel.x *= 0.996;
          p.vel.z *= 0.996;
          p.angVel.multiplyScalar(0.992);
        }

        // Check sleeping condition
        const speedSq = p.vel.lengthSq() + p.angVel.lengthSq();
        if (speedSq < 0.32 && (p.pos.y - halfHeightY) <= floorY + 0.15) {
          p.sleepTimer += dt;
          if (p.sleepTimer > 0.55) {
            p.state = 'sleeping';
            p.vel.set(0, 0, 0);
            p.angVel.set(0, 0, 0);
            this.addRubbleHeight(p.pos.x, p.pos.z, Math.min(0.65, halfHeightY * 0.35));
            this._writePieceMatrix(p);
            this.dynamicPieces.splice(i, 1);
            continue;
          }
        } else {
          p.sleepTimer = 0;
        }

        this._writePieceMatrix(p);
      }
    }

    _stepProps(dt) {
      for (let i = 0; i < this.props.length; i++) {
        const pr = this.props[i];
        if (pr.state === 'traffic') {
          // Smooth moving city traffic along rectangular loop or straight road lane
          pr.routeProgress += pr.speed * dt;
          const pts = pr.route;
          const segCount = pts.length;
          const idx = Math.floor(pr.routeProgress) % segCount;
          const next = (idx + 1) % segCount;
          const frac = pr.routeProgress - Math.floor(pr.routeProgress);
          const a = pts[idx], b = pts[next];
          const nx = a.x + (b.x - a.x) * frac;
          const nz = a.z + (b.z - a.z) * frac;
          pr.mesh.position.set(nx, pr.baseY, nz);
          pr.mesh.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z), 0);
        } else if (pr.state === 'dynamic') {
          pr.vel.y += GRAVITY * dt;
          pr.mesh.position.x += pr.vel.x * dt;
          pr.mesh.position.y += pr.vel.y * dt;
          pr.mesh.position.z += pr.vel.z * dt;

          pr.mesh.rotation.x += pr.angVel.x * dt;
          pr.mesh.rotation.y += pr.angVel.y * dt;
          pr.mesh.rotation.z += pr.angVel.z * dt;

          const floorY = this.getRubbleHeight(pr.mesh.position.x, pr.mesh.position.z) + pr.halfY;
          if (pr.mesh.position.y < floorY) {
            const imp = -pr.vel.y;
            pr.mesh.position.y = floorY;
            pr.vel.y = imp > 2.2 ? imp * 0.32 : 0;
            pr.vel.x *= 0.72;
            pr.vel.z *= 0.72;
            pr.angVel.multiplyScalar(0.68);
            if (imp > 5.0 && pr.kind === 'car') {
              this.spawnSparks(pr.mesh.position.x, floorY, pr.mesh.position.z, 5, 10, false);
              if (this.audio) this.audio.playMetalCrunch(0.5);
            }
          }

          // Clamp world
          if (Math.abs(pr.mesh.position.x) > WORLD_LIMIT) pr.vel.x *= -0.5;
          if (Math.abs(pr.mesh.position.z) > WORLD_LIMIT) pr.vel.z *= -0.5;

          const spdSq = pr.vel.lengthSq() + pr.angVel.lengthSq();
          if (spdSq < 0.25 && pr.mesh.position.y <= floorY + 0.12) {
            pr.sleepTimer += dt;
            if (pr.sleepTimer > 0.6) {
              pr.state = 'sleeping';
              pr.vel.set(0, 0, 0);
              pr.angVel.set(0, 0, 0);
            }
          } else {
            pr.sleepTimer = 0;
          }
        }
      }
    }

    _stepDebris(dt) {
      let dirty = false;
      for (let i = 0; i < this.maxDebris; i++) {
        const d = this.debrisPool[i];
        if (!d.active || d.sleeping) continue;
        dirty = true;
        d.age += dt;
        d.vel.y += GRAVITY * dt;
        d.pos.x += d.vel.x * dt;
        d.pos.y += d.vel.y * dt;
        d.pos.z += d.vel.z * dt;

        const wLen = d.angVel.length();
        if (wLen > 0.001) {
          const ha = wLen * dt * 0.5;
          const s = Math.sin(ha) / wLen;
          _dq.set(d.angVel.x * s, d.angVel.y * s, d.angVel.z * s, Math.cos(ha));
          d.quat.premultiply(_dq).normalize();
        }

        const floorY = this.getRubbleHeight(d.pos.x, d.pos.z) + d.scale.y * 0.42;
        if (d.pos.y < floorY) {
          d.pos.y = floorY;
          d.vel.y = Math.abs(d.vel.y) > 2.0 ? Math.abs(d.vel.y) * d.restitution : 0;
          d.vel.x *= 0.72;
          d.vel.z *= 0.72;
          d.angVel.multiplyScalar(0.65);
        }

        if (d.vel.lengthSq() + d.angVel.lengthSq() < 0.28 && d.pos.y <= floorY + 0.08) {
          d.sleepTimer += dt;
          if (d.sleepTimer > 0.5) {
            d.sleeping = true;
            d.vel.set(0, 0, 0);
            d.angVel.set(0, 0, 0);
          }
        } else {
          d.sleepTimer = 0;
        }

        _mat4.compose(d.pos, d.quat, d.scale);
        this.debrisMesh.setMatrixAt(i, _mat4);
      }
      if (dirty) this.debrisMesh.instanceMatrix.needsUpdate = true;
    }

    _stepShards(dt) {
      let dirty = false;
      for (let i = 0; i < this.maxShards; i++) {
        const sh = this.shardPool[i];
        if (!sh.active) continue;
        dirty = true;
        sh.age += dt;
        if (sh.age >= sh.maxAge) {
          sh.active = false;
          _mat4.makeScale(0, 0, 0);
          this.shardMesh.setMatrixAt(i, _mat4);
          continue;
        }

        sh.vel.y += GRAVITY * 0.85 * dt;
        sh.pos.x += sh.vel.x * dt;
        sh.pos.y += sh.vel.y * dt;
        sh.pos.z += sh.vel.z * dt;

        const wLen = sh.angVel.length();
        if (wLen > 0.001) {
          const ha = wLen * dt * 0.5;
          const s = Math.sin(ha) / wLen;
          _dq.set(sh.angVel.x * s, sh.angVel.y * s, sh.angVel.z * s, Math.cos(ha));
          sh.quat.premultiply(_dq).normalize();
        }

        if (sh.pos.y < 0.12) {
          sh.pos.y = 0.12;
          sh.vel.y = Math.abs(sh.vel.y) * 0.35;
          sh.vel.x *= 0.7;
          sh.vel.z *= 0.7;
          sh.angVel.multiplyScalar(0.6);
        }

        const fade = sh.age > sh.maxAge * 0.7 ? (1 - (sh.age - sh.maxAge * 0.7) / (sh.maxAge * 0.3)) : 1;
        _scale.copy(sh.scale).multiplyScalar(Math.max(0.01, fade));
        _mat4.compose(sh.pos, sh.quat, _scale);
        this.shardMesh.setMatrixAt(i, _mat4);
      }
      if (dirty) this.shardMesh.instanceMatrix.needsUpdate = true;
    }

    _stepDust(dt) {
      let dirty = false;
      for (let i = 0; i < this.maxDust; i++) {
        const d = this.dustPool[i];
        if (!d.active) continue;
        dirty = true;
        d.age += dt;
        if (d.age >= d.maxAge) {
          d.active = false;
          _mat4.makeScale(0, 0, 0);
          this.dustMesh.setMatrixAt(i, _mat4);
          continue;
        }
        const t = d.age / d.maxAge;
        d.vel.y += d.gravity * dt;
        d.vel.multiplyScalar(0.96);
        d.pos.x += d.vel.x * dt;
        d.pos.y += d.vel.y * dt;
        d.pos.z += d.vel.z * dt;

        // Smooth grow then shrink out cleanly (since instanced opacity is shared)
        const env = t < 0.22 ? (t / 0.22) : Math.max(0, 1 - (t - 0.22) / 0.78);
        const rad = (d.startScale + (d.endScale - d.startScale) * Math.sqrt(t)) * env;
        _quat.setFromAxisAngle(_axisY.set(0, 1, 0), d.rot + d.age * 0.8);
        _scale.set(rad, rad * 0.85, rad);
        _mat4.compose(d.pos, _quat, _scale);
        this.dustMesh.setMatrixAt(i, _mat4);
      }
      if (dirty) this.dustMesh.instanceMatrix.needsUpdate = true;
    }

    _stepSparks(dt) {
      let dirty = false;
      for (let i = 0; i < this.maxSparks; i++) {
        const s = this.sparkPool[i];
        if (!s.active) continue;
        dirty = true;
        s.age += dt;
        if (s.age >= s.maxAge) {
          s.active = false;
          _mat4.makeScale(0, 0, 0);
          this.sparkMesh.setMatrixAt(i, _mat4);
          continue;
        }
        const t = s.age / s.maxAge;
        s.vel.y += (s.isFire ? 6.5 : GRAVITY * 0.75) * dt;
        if (s.isFire) s.vel.multiplyScalar(0.92);
        s.pos.x += s.vel.x * dt;
        s.pos.y += s.vel.y * dt;
        s.pos.z += s.vel.z * dt;

        if (s.pos.y < 0.15) {
          s.pos.y = 0.15;
          s.vel.y = Math.abs(s.vel.y) * 0.45;
        }

        const sc = s.size * (1 - t);
        if (s.isFire) {
          _quat.identity();
          _scale.set(sc * 1.4, sc * 1.4, sc * 1.4);
        } else {
          // Stretch along velocity vector
          _vecA.copy(s.vel).normalize();
          _quat.setFromUnitVectors(_axisZ.set(0, 0, 1), _vecA.lengthSq() > 0.01 ? _vecA : _axisZ);
          _scale.set(sc * 0.55, sc * 0.55, sc * 2.1);
        }
        _mat4.compose(s.pos, _quat, _scale);
        this.sparkMesh.setMatrixAt(i, _mat4);
      }
      if (dirty) this.sparkMesh.instanceMatrix.needsUpdate = true;
    }

    _stepShockwavesAndLights(dt) {
      for (let i = 0; i < this.shockwaves.length; i++) {
        const s = this.shockwaves[i];
        if (!s.active) continue;
        s.age += dt;
        if (s.age >= s.maxAge) {
          s.active = false;
          s.mesh.visible = false;
          continue;
        }
        const t = s.age / s.maxAge;
        const ease = 1 - Math.pow(1 - t, 3);
        const r = 0.8 + ease * s.maxRadius;
        s.mesh.scale.set(r, r, r);
        s.mat.opacity = (1 - t) * 0.78;
      }

      for (let i = 0; i < this.flashLights.length; i++) {
        const f = this.flashLights[i];
        if (f.life <= 0) continue;
        f.life -= dt;
        if (f.life <= 0) {
          f.light.intensity = 0;
        } else {
          f.light.intensity *= 0.84;
        }
      }
    }

    _stepGeysers(dt) {
      for (let i = this.geysers.length - 1; i >= 0; i--) {
        const g = this.geysers[i];
        g.life -= dt;
        g.timer += dt;
        if (g.timer > 0.06) {
          g.timer = 0;
          this.spawnWaterSpray(g.x, 0.4, g.z, 2, 12.5);
        }
        if (g.life <= 0) this.geysers.splice(i, 1);
      }
    }
  }

  window.DestructionWorld = DestructionWorld;
})();
