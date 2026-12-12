// TITAN-9 Armored Demolition Rig: 6x6 siege vehicle, hydraulic spiked ram, 360° aiming cannon, nitro slam & projectiles
(function () {
  const _vA = new THREE.Vector3();
  const _vB = new THREE.Vector3();
  const _vC = new THREE.Vector3();
  const _raycaster = new THREE.Raycaster();
  const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6);

  class DemolitionRig {
    constructor(scene, world, textures, audio) {
      this.scene = scene;
      this.world = world;
      this.textures = textures;
      this.audio = audio;

      this.pos = new THREE.Vector3(0, 0.08, 22);
      this.heading = Math.PI; // Facing North (-Z) toward Central Plaza & Skyline!
      this.speed = 0;
      this.steerAngle = 0;

      // Boost / Slam state
      this.boostEnergy = 1.0; // 0..1
      this.isBoosting = false;
      this.boostBurstTimer = 0;
      this.slamCooldown = 0;

      // Cannon state
      this.fireCooldown = 0;
      this.heavyCooldown = 0;
      this.recoilOffset = 0;
      this.turretYaw = 0;
      this.barrelPitch = 0.08;
      this.aimPoint = new THREE.Vector3(0, 4, -20);
      this.aimLocked = false;
      this.projectiles = [];

      // Dynamic suspension pitch/roll state
      this.hullPitch = 0;
      this.hullRoll = 0;
      this.hullPitchVel = 0;
      this.hullRollVel = 0;
      this.muzzleFlashTimer = 0;

      // Vehicle mesh references
      this.root = new THREE.Group();
      this.wheels = [];
      this.frontWheelPivots = [];
      this.beacons = [];
      this.boostFlames = [];
      this.ramGroup = null;
      this.turretPivot = null;
      this.barrelPivot = null;
      this.barrelSlide = null;

      this._buildMesh();
      this._buildAimReticle();
      this.scene.add(this.root);
      this.reset();
    }

    _buildMesh() {
      const armorMat = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.48, metalness: 0.65 });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0xeda618, roughness: 0.4, metalness: 0.45 });
      const hazardMat = new THREE.MeshStandardMaterial({ map: this.textures.hazard, roughness: 0.45, metalness: 0.42 });
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x86909c, roughness: 0.32, metalness: 0.85 });
      const rubberMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.92, metalness: 0.05 });
      const visorMat = new THREE.MeshStandardMaterial({
        color: 0xffb838,
        emissive: 0xff8c1a,
        emissiveIntensity: 0.7,
        roughness: 0.15,
        metalness: 0.8,
      });

      this.bodyGroup = new THREE.Group();
      this.root.add(this.bodyGroup);

      // Lower armored hull
      const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.05, 6.2), armorMat);
      lowerHull.position.set(0, 1.15, 0);
      lowerHull.castShadow = true;
      lowerHull.receiveShadow = true;
      this.bodyGroup.add(lowerHull);

      // Sloped yellow-trimmed armored side skirts
      [-1.68, 1.68].forEach((sx) => {
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 5.4), trimMat);
        skirt.position.set(sx, 1.25, -0.1);
        skirt.castShadow = true;
        this.bodyGroup.add(skirt);
      });

      // Forward Armored Cab
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.25, 2.45), armorMat);
      cab.position.set(0, 2.15, 1.25);
      cab.castShadow = true;
      this.bodyGroup.add(cab);

      // Cab roof plate + amber visor slit
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.22, 2.2), trimMat);
      roof.position.set(0, 2.85, 1.22);
      roof.castShadow = true;
      this.bodyGroup.add(roof);

      const visor = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.36, 0.16), visorMat);
      visor.position.set(0, 2.28, 2.45);
      this.bodyGroup.add(visor);

      // Twin rotating amber roof beacons
      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffae00 });
      [-0.85, 0.85].forEach((bx) => {
        const bGroup = new THREE.Group();
        bGroup.position.set(bx, 3.05, 1.45);
        const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.28, 8), beaconMat);
        bGroup.add(dome);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.1), new THREE.MeshBasicMaterial({ color: 0xfff0b3 }));
        bar.position.y = 0.04;
        bGroup.add(bar);
        this.bodyGroup.add(bGroup);
        this.beacons.push(bGroup);
      });

      // Dual chrome exhaust stacks behind cab
      [-1.15, 1.15].forEach((ex) => {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.7, 8), steelMat);
        pipe.position.set(ex, 2.35, -0.2);
        pipe.castShadow = true;
        this.bodyGroup.add(pipe);
      });

      // Headlights & Taillights
      const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });
      const tlMat = new THREE.MeshBasicMaterial({ color: 0xff2d20 });
      [-1.05, 1.05].forEach((lx) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.24, 0.12), hlMat);
        hl.position.set(lx, 1.38, 3.12);
        this.bodyGroup.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.12), tlMat);
        tl.position.set(lx, 1.38, -3.12);
        this.bodyGroup.add(tl);
      });

      // Dual Rear Nitro Thrusters + Animated Flame Cones
      const flameMat = new THREE.MeshBasicMaterial({
        color: 0xff8c24,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
      });
      const innerFlameMat = new THREE.MeshBasicMaterial({
        color: 0x7ce8ff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
      });
      [-0.75, 0.75].forEach((tx) => {
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.65, 10), steelMat);
        nozzle.rotation.x = Math.PI / 2;
        nozzle.position.set(tx, 1.18, -3.28);
        this.bodyGroup.add(nozzle);

        const fGroup = new THREE.Group();
        fGroup.position.set(tx, 1.18, -3.65);
        const outer = new THREE.Mesh(new THREE.ConeGeometry(0.38, 2.5, 8), flameMat);
        outer.rotation.x = -Math.PI / 2;
        outer.position.z = -1.25;
        fGroup.add(outer);
        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.6, 8), innerFlameMat);
        inner.rotation.x = -Math.PI / 2;
        inner.position.z = -0.8;
        fGroup.add(inner);
        fGroup.visible = false;
        this.bodyGroup.add(fGroup);
        this.boostFlames.push(fGroup);
      });

      // --- FRONT HYDRAULIC SPIKED DOZER RAM ---
      this.ramGroup = new THREE.Group();
      this.ramGroup.position.set(0, 0.95, 3.55);
      this.bodyGroup.add(this.ramGroup);

      // Twin hydraulic piston arms
      [-0.95, 0.95].forEach((px) => {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 1.25), steelMat);
        arm.position.set(px, 0.1, -0.35);
        this.ramGroup.add(arm);
      });

      // Heavy angled hazard-striped plow blade
      const blade = new THREE.Mesh(new THREE.BoxGeometry(4.35, 1.48, 0.45), hazardMat);
      blade.position.set(0, 0.12, 0.32);
      blade.rotation.x = -0.22;
      blade.castShadow = true;
      this.ramGroup.add(blade);

      // Reinforced forged steel wedge spikes along blade bottom & front!
      for (let sx = -1.75; sx <= 1.75; sx += 0.7) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.92, 4), steelMat);
        spike.rotation.x = Math.PI / 2;
        spike.position.set(sx, -0.22, 0.82);
        spike.castShadow = true;
        this.ramGroup.add(spike);
      }

      // --- 6 OVERSIZED RUGGED OFF-ROAD WHEELS ---
      const wheelGeo = new THREE.CylinderGeometry(0.84, 0.84, 0.68, 16);
      wheelGeo.rotateZ(Math.PI / 2);
      const hubGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.72, 8);
      hubGeo.rotateZ(Math.PI / 2);

      const axleZs = [2.05, 0.0, -2.05];
      axleZs.forEach((az, aIdx) => {
        [-1.82, 1.82].forEach((ax) => {
          const pivot = new THREE.Group();
          pivot.position.set(ax, 0.84, az);
          const wheel = new THREE.Group();
          const tire = new THREE.Mesh(wheelGeo, rubberMat);
          tire.castShadow = true;
          wheel.add(tire);
          const hub = new THREE.Mesh(hubGeo, trimMat);
          wheel.add(hub);
          // Tread lug indicator so wheel rotation is super crisp visually
          const lug = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.72, 0.18), armorMat);
          wheel.add(lug);
          pivot.add(wheel);
          this.root.add(pivot);
          this.wheels.push(wheel);
          if (aIdx === 0) this.frontWheelPivots.push(pivot);
        });
      });

      // --- 360° TURRET-MOUNTED HEAVY DEMOLITION CANNON ---
      this.turretPivot = new THREE.Group();
      this.turretPivot.position.set(0, 2.52, -1.25);
      this.bodyGroup.add(this.turretPivot);

      const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.32, 0.95, 10), armorMat);
      turretBase.castShadow = true;
      this.turretPivot.add(turretBase);

      const turretHood = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.95, 2.2), armorMat);
      turretHood.position.set(0, 0.72, -0.15);
      turretHood.castShadow = true;
      this.turretPivot.add(turretHood);

      const turretStripe = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.24, 1.7), hazardMat);
      turretStripe.position.set(0, 0.82, -0.2);
      this.turretPivot.add(turretStripe);

      this.barrelPivot = new THREE.Group();
      this.barrelPivot.position.set(0, 0.78, 0.72);
      this.turretPivot.add(this.barrelPivot);

      this.barrelSlide = new THREE.Group();
      this.barrelPivot.add(this.barrelSlide);

      // Main heavy cannon barrel + muzzle brake
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 3.6, 12), steelMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0, 1.75);
      barrel.castShadow = true;
      this.barrelSlide.add(barrel);

      const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.62, 1.6), armorMat);
      shroud.position.set(0, 0, 0.65);
      this.barrelSlide.add(shroud);

      const muzzleBrake = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.68), trimMat);
      muzzleBrake.position.set(0, 0, 3.55);
      this.barrelSlide.add(muzzleBrake);

      const muzzleGlow = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.14, 10),
        new THREE.MeshBasicMaterial({ color: 0xffaa33 })
      );
      muzzleGlow.rotation.x = Math.PI / 2;
      muzzleGlow.position.set(0, 0, 3.9);
      this.barrelSlide.add(muzzleGlow);

      // Visible spiky muzzle flash mesh
      this.muzzleFlash = new THREE.Mesh(
        new THREE.ConeGeometry(0.75, 2.2, 6),
        new THREE.MeshBasicMaterial({
          color: 0xffe082,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.muzzleFlash.rotation.x = Math.PI / 2;
      this.muzzleFlash.position.set(0, 0, 5.0);
      this.muzzleFlash.visible = false;
      this.barrelSlide.add(this.muzzleFlash);
    }

    _buildAimReticle() {
      this.reticleGroup = new THREE.Group();
      this.reticleRingMat = new THREE.MeshBasicMaterial({
        color: 0xff9f1c,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        depthTest: false,
      });
      const outer = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.16, 24), this.reticleRingMat);
      outer.rotation.x = -Math.PI / 2;
      this.reticleGroup.add(outer);

      // Crosshair tick arms
      const tickGeo = new THREE.BoxGeometry(0.65, 0.08, 0.12);
      [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((a) => {
        const tick = new THREE.Mesh(tickGeo, this.reticleRingMat);
        tick.position.set(Math.cos(a) * 1.45, 0, Math.sin(a) * 1.45);
        tick.rotation.y = -a;
        this.reticleGroup.add(tick);
      });

      this.reticleDotMat = new THREE.MeshBasicMaterial({ color: 0xffe27a, depthTest: false });
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), this.reticleDotMat);
      this.reticleGroup.add(dot);
      this.reticleGroup.renderOrder = 999;
      this.scene.add(this.reticleGroup);

      // Subtle laser aiming line from cannon muzzle to 3D aim point
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 3, 22),
        new THREE.Vector3(0, 3, 0),
      ]);
      this.aimLineMat = new THREE.LineBasicMaterial({
        color: 0xff9f1c,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.aimLine = new THREE.Line(lineGeo, this.aimLineMat);
      this.aimLine.frustumCulled = false;
      this.scene.add(this.aimLine);
    }

    reset() {
      this.pos.set(0, 0.08, 22);
      this.heading = Math.PI; // Facing North (-Z)
      this.speed = 0;
      this.steerAngle = 0;
      this.boostEnergy = 1.0;
      this.isBoosting = false;
      this.boostBurstTimer = 0;
      this.fireCooldown = 0;
      this.heavyCooldown = 0;
      this.recoilOffset = 0;

      // Clear active projectiles
      for (let i = 0; i < this.projectiles.length; i++) {
        this.scene.remove(this.projectiles[i].mesh);
      }
      this.projectiles = [];

      this._syncTransform();
    }

    updateAimFromMouse(ndcX, ndcY, camera) {
      _raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
      const origin = _raycaster.ray.origin;
      const dir = _raycaster.ray.direction;

      // 1. Raycast directly against structural buildings so you can aim at specific columns or upper floors!
      const bHit = this.world.raycastBuildings(origin, dir, 220);
      if (bHit) {
        this.aimPoint.copy(bHit.point);
        this.aimLocked = true;
      } else {
        this.aimLocked = false;
        // 2. Intersect ground plane
        const hit = _raycaster.ray.intersectPlane(_groundPlane, _vA);
        if (hit) {
          this.aimPoint.copy(hit);
          this.aimPoint.x = Math.max(-92, Math.min(92, this.aimPoint.x));
          this.aimPoint.z = Math.max(-92, Math.min(92, this.aimPoint.z));
          this.aimPoint.y = 0.8;
        }
      }

      this.reticleGroup.position.copy(this.aimPoint);
      this.reticleGroup.position.y = Math.max(0.35, this.aimPoint.y);
      this.reticleGroup.rotation.y += this.aimLocked ? 0.08 : 0.035;
      const pulse = this.aimLocked ? (1.12 + Math.sin(performance.now() * 0.015) * 0.14) : 1.0;
      this.reticleGroup.scale.setScalar(pulse);
      this.reticleRingMat.color.setHex(this.aimLocked ? 0xff3b1f : 0xffaa33);
      this.reticleDotMat.color.setHex(this.aimLocked ? 0xfff0a0 : 0xffd166);
      this.aimLineMat.color.setHex(this.aimLocked ? 0xff4d24 : 0xffaa33);
      this.aimLineMat.opacity = this.aimLocked ? 0.45 : 0.24;
    }

    fireCannon(heavy) {
      if (heavy) {
        if (this.heavyCooldown > 0) return false;
        this.heavyCooldown = 2.0;
      } else {
        if (this.fireCooldown > 0) return false;
        this.fireCooldown = 0.27;
      }

      // Compute exact world muzzle position
      this.root.updateMatrixWorld(true);
      const muzzlePos = new THREE.Vector3(0, 0, 3.95);
      this.barrelSlide.localToWorld(muzzlePos);

      const dir = _vA.copy(this.aimPoint).sub(muzzlePos);
      const dist = dir.length();
      if (dist < 1.0) {
        dir.set(Math.sin(this.heading), 0, Math.cos(this.heading));
      } else {
        dir.divideScalar(dist);
      }

      const projSpeed = heavy ? 78 : 96;
      const shellGroup = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(heavy ? 0.52 : 0.34, 8, 8),
        new THREE.MeshBasicMaterial({ color: heavy ? 0xff4500 : 0xffd166 })
      );
      shellGroup.add(core);
      const tail = new THREE.Mesh(
        new THREE.ConeGeometry(heavy ? 0.38 : 0.24, heavy ? 2.4 : 1.7, 6),
        new THREE.MeshBasicMaterial({
          color: heavy ? 0xff9f1c : 0xff7b00,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
        })
      );
      tail.rotation.x = -Math.PI / 2;
      tail.position.z = -1.0;
      shellGroup.add(tail);

      shellGroup.position.copy(muzzlePos);
      shellGroup.lookAt(muzzlePos.x + dir.x * 10, muzzlePos.y + dir.y * 10, muzzlePos.z + dir.z * 10);
      this.scene.add(shellGroup);

      this.projectiles.push({
        mesh: shellGroup,
        pos: muzzlePos.clone(),
        vel: dir.clone().multiplyScalar(projSpeed),
        age: 0,
        maxAge: 2.6,
        heavy: !!heavy,
      });

      // Recoil, hull suspension kick & muzzle FX
      this.recoilOffset = heavy ? 0.72 : 0.45;
      this.muzzleFlashTimer = heavy ? 0.095 : 0.065;
      this.muzzleFlash.visible = true;
      this.muzzleFlash.scale.setScalar(heavy ? 1.5 : 1.0);
      this.hullPitchVel -= Math.cos(this.turretYaw) * (heavy ? 0.95 : 0.48);
      this.hullRollVel += Math.sin(this.turretYaw) * (heavy ? 0.85 : 0.42);
      this.world.spawnFlash(muzzlePos.x, muzzlePos.y, muzzlePos.z, 0xffaa33, heavy ? 6.5 : 4.2);
      this.world.spawnSparks(muzzlePos.x, muzzlePos.y, muzzlePos.z, heavy ? 12 : 7, 16, true);
      this.world.spawnDust(muzzlePos.x, muzzlePos.y, muzzlePos.z, 3, 0.8, 0xbdb7ad, 0.85);
      if (this.audio) this.audio.playCannon(heavy);

      return true;
    }

    triggerBoostSlam() {
      if (this.boostEnergy < 0.22) return false;
      this.boostBurstTimer = 0.55;
      this.isBoosting = true;
      this.speed = Math.max(this.speed + 14, 30);

      if (this.slamCooldown <= 0) {
        this.slamCooldown = 0.75;
        const fx = Math.sin(this.heading);
        const fz = Math.cos(this.heading);
        // Kinetic shockwave blast right in front of the hydraulic ram!
        this.world.applyExplosion(
          this.pos.x + fx * 4.5,
          1.4,
          this.pos.z + fz * 4.5,
          9.2,
          44,
          105,
          { flashColor: 0x6ce5ff, ringColor: 0x6ce5ff }
        );
        if (this.audio) this.audio.playBoostSlam();
      }
      return true;
    }

    update(dt, input, isPlaying) {
      const cdt = Math.min(0.033, dt);

      if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - cdt);
      if (this.heavyCooldown > 0) this.heavyCooldown = Math.max(0, this.heavyCooldown - cdt);
      if (this.slamCooldown > 0) this.slamCooldown = Math.max(0, this.slamCooldown - cdt);

      // Driving Controls
      const throttle = isPlaying ? ((input.forward ? 1 : 0) - (input.backward ? 1 : 0)) : 0;
      const steer = isPlaying ? ((input.left ? 1 : 0) - (input.right ? 1 : 0)) : 0;
      const wantsBoost = isPlaying && (input.boost || this.boostBurstTimer > 0);

      if (this.boostBurstTimer > 0) this.boostBurstTimer -= cdt;

      if (wantsBoost && this.boostEnergy > 0.02) {
        this.isBoosting = true;
        this.boostEnergy = Math.max(0, this.boostEnergy - cdt * 0.42);
      } else {
        this.isBoosting = false;
        this.boostEnergy = Math.min(1, this.boostEnergy + cdt * 0.24);
      }

      const maxForward = this.isBoosting ? 36.0 : 21.5;
      const maxReverse = -12.5;
      const accel = this.isBoosting ? 58.0 : 34.0;

      if (this.isBoosting && throttle >= 0) {
        this.speed = Math.min(maxForward, this.speed + accel * cdt);
      } else if (throttle > 0) {
        this.speed = Math.min(maxForward, this.speed + accel * cdt);
      } else if (throttle < 0) {
        this.speed = Math.max(maxReverse, this.speed - accel * 0.9 * cdt);
      } else {
        // Smooth rolling drag
        this.speed *= Math.pow(0.08, cdt);
        if (Math.abs(this.speed) < 0.08) this.speed = 0;
      }

      // Crisp steering (can also pivot gently in place like a heavy tracked crawler!)
      const turnRate = Math.abs(this.speed) > 1.2
        ? (2.35 * (this.speed >= 0 ? 1 : -1) * Math.min(1, 0.45 + Math.abs(this.speed) / 14))
        : 1.55;
      this.heading += steer * turnRate * cdt;
      this.steerAngle += (steer * 0.48 - this.steerAngle) * Math.min(1, cdt * 12);

      const dirX = Math.sin(this.heading);
      const dirZ = Math.cos(this.heading);

      // Move rig
      const nextX = this.pos.x + dirX * this.speed * cdt;
      const nextZ = this.pos.z + dirZ * this.speed * cdt;

      // Check hydraulic ram impacts when moving forward or boosting!
      const ramX = nextX + dirX * 4.1;
      const ramZ = nextZ + dirZ * 4.1;
      const ramRes = this.world.applyVehicleRam(ramX, 1.2, ramZ, dirX, dirZ, this.speed, this.isBoosting);

      if (ramRes.blocked && this.speed > 0) {
        this.speed *= -0.22;
        this.hullPitchVel += 0.7;
      } else {
        // Resolve solid body collision so rig never reverses or clips through intact walls/pillars
        const col = this.world.resolveVehicleBodyCollision(
          Math.max(-85, Math.min(85, nextX)),
          Math.max(-85, Math.min(85, nextZ)),
          2.25
        );
        this.pos.x = col.x;
        this.pos.z = col.z;
        if (col.collided && !this.isBoosting) {
          this.speed *= 0.4;
        }
      }

      // Dynamic chassis pitch & roll suspension spring
      const targetHullPitch = (this.isBoosting ? -0.06 : -throttle * 0.028);
      const targetHullRoll = steer * Math.min(1, Math.abs(this.speed) / 14) * 0.065 * (this.speed >= 0 ? 1 : -1);
      this.hullPitchVel += ((targetHullPitch - this.hullPitch) * 38 - this.hullPitchVel * 7.5) * cdt;
      this.hullRollVel += ((targetHullRoll - this.hullRoll) * 38 - this.hullRollVel * 7.5) * cdt;
      this.hullPitch += this.hullPitchVel * cdt;
      this.hullRoll += this.hullRollVel * cdt;

      if (this.muzzleFlashTimer > 0) {
        this.muzzleFlashTimer -= cdt;
        if (this.muzzleFlashTimer <= 0) this.muzzleFlash.visible = false;
      }

      // Ride smoothly over settled rubble piles!
      const rubbleY = this.world.getRubbleHeight(this.pos.x, this.pos.z) * 0.42;
      this.pos.y += (0.08 + rubbleY - this.pos.y) * Math.min(1, cdt * 10);

      // Water splash when driving through the central reflecting pool!
      if (Math.abs(this.pos.x) < 8.5 && Math.abs(this.pos.z) < 8.5 && Math.abs(this.speed) > 3.5) {
        if (Math.random() < 0.45) {
          this.world.spawnWaterSpray(this.pos.x, 0.38, this.pos.z, 2, 5.5);
        }
      }

      // Boost flames & dust trail
      for (let i = 0; i < this.boostFlames.length; i++) {
        const f = this.boostFlames[i];
        f.visible = this.isBoosting;
        if (this.isBoosting) {
          const flick = 0.8 + Math.random() * 0.55;
          f.scale.set(1, 1, flick);
        }
      }
      if (this.isBoosting && Math.random() < 0.65) {
        this.world.spawnDust(this.pos.x - dirX * 3.8, 0.7, this.pos.z - dirZ * 3.8, 1, 1.2, 0xcabfaf, 0.9);
      }

      // Continuous firing if mouse held
      if (isPlaying && input.fireHeld) {
        this.fireCannon(false);
      }

      // Update turret rotation toward world aimPoint
      const dx = this.aimPoint.x - this.pos.x;
      const dz = this.aimPoint.z - this.pos.z;
      const worldYaw = Math.atan2(dx, dz);
      let relYaw = worldYaw - this.heading;
      while (relYaw > Math.PI) relYaw -= Math.PI * 2;
      while (relYaw < -Math.PI) relYaw += Math.PI * 2;

      let yawDiff = relYaw - this.turretYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.turretYaw += yawDiff * Math.min(1, cdt * 16);

      const horizDist = Math.max(3.0, Math.hypot(dx, dz));
      const targetPitch = Math.max(-0.18, Math.min(0.68, Math.atan2(this.aimPoint.y - 2.8, horizDist)));
      this.barrelPitch += (targetPitch - this.barrelPitch) * Math.min(1, cdt * 14);

      // Barrel recoil recovery
      this.recoilOffset *= Math.pow(0.004, cdt);

      // Animate wheels, beacons, ram plunge, chassis pitch
      const wheelSpin = (this.speed * cdt) / 0.84;
      for (let i = 0; i < this.wheels.length; i++) {
        this.wheels[i].rotation.x += wheelSpin;
      }
      for (let i = 0; i < this.frontWheelPivots.length; i++) {
        this.frontWheelPivots[i].rotation.y = this.steerAngle;
      }
      for (let i = 0; i < this.beacons.length; i++) {
        this.beacons[i].rotation.y += cdt * 8.5 * (i === 0 ? 1 : -1);
      }
      if (this.ramGroup) {
        const targetZ = this.isBoosting ? 3.92 : 3.55;
        this.ramGroup.position.z += (targetZ - this.ramGroup.position.z) * Math.min(1, cdt * 14);
      }

      // Update engine audio
      if (this.audio) {
        this.audio.updateEngine(Math.abs(this.speed) / 22.0, this.isBoosting, isPlaying);
      }

      this._syncTransform();
      this._stepProjectiles(cdt);
    }

    _syncTransform() {
      this.root.position.copy(this.pos);
      this.root.rotation.set(0, this.heading, 0);
      this.bodyGroup.rotation.x = this.hullPitch;
      this.bodyGroup.rotation.z = this.hullRoll;
      this.turretPivot.rotation.y = this.turretYaw;
      this.barrelPivot.rotation.x = -this.barrelPitch;
      this.barrelSlide.position.z = -this.recoilOffset;

      // Update laser aiming line from muzzle to world aim point
      if (this.aimLine) {
        this.root.updateMatrixWorld(true);
        _vC.set(0, 0, 3.95);
        this.barrelSlide.localToWorld(_vC);
        const posAttr = this.aimLine.geometry.attributes.position;
        posAttr.setXYZ(0, _vC.x, _vC.y, _vC.z);
        posAttr.setXYZ(1, this.aimPoint.x, Math.max(0.35, this.aimPoint.y), this.aimPoint.z);
        posAttr.needsUpdate = true;
      }
    }

    _stepProjectiles(dt) {
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const pr = this.projectiles[i];
        pr.age += dt;
        pr.vel.y -= 8.5 * dt; // Slight ballistic arc for satisfying feel

        const stepLen = pr.vel.length() * dt;
        _vB.copy(pr.vel).normalize();

        // Check building hit along segment
        const hit = this.world.raycastBuildings(pr.pos, _vB, stepLen + 0.6);
        let exploded = false;
        let hitPos = null;

        if (hit) {
          exploded = true;
          hitPos = hit.point;
        } else {
          pr.pos.addScaledVector(pr.vel, dt);
          pr.mesh.position.copy(pr.pos);
          pr.mesh.lookAt(pr.pos.x + pr.vel.x, pr.pos.y + pr.vel.y, pr.pos.z + pr.vel.z);

          // Check ground or prop hit
          if (pr.pos.y <= 0.35) {
            exploded = true;
            hitPos = pr.pos.clone();
            hitPos.y = 0.4;
          } else {
            // Check prop hits (cars, billboards)
            for (let k = 0; k < this.world.props.length; k++) {
              const prop = this.world.props[k];
              const dSq = prop.mesh.position.distanceToSquared(pr.pos);
              if (dSq < (prop.radius + 0.9) ** 2) {
                exploded = true;
                hitPos = pr.pos.clone();
                break;
              }
            }
          }
        }

        if (exploded || pr.age >= pr.maxAge) {
          if (exploded && hitPos) {
            this.world.applyExplosion(
              hitPos.x,
              hitPos.y,
              hitPos.z,
              pr.heavy ? 12.8 : 8.2,
              pr.heavy ? 68 : 44,
              pr.heavy ? 210 : 125,
              pr.heavy ? { flashColor: 0xff5a1f, ringColor: 0xff7b24 } : {}
            );
          }
          this.scene.remove(pr.mesh);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  window.DemolitionRig = DemolitionRig;
})();
