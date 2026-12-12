// Stylized 3D Downtown City Builder: segmented breakable towers, skybridge, overpass, plaza, traffic & props
(function () {
  window.CityBuilder = {
    build(scene, world, textures) {
      const staticGroup = new THREE.Group();
      scene.add(staticGroup);

      // 1. Ground, Roads, Sidewalks, Central Plaza & Animated Water
      const waterRef = this._buildGroundAndPlaza(staticGroup, textures);

      // 2. Distant Skyline & Harbor Backdrop (visual depth)
      this._buildBackdropSkyline(staticGroup);

      // 3. Structural Breakable Buildings & Overpass
      this._buildAllBuildings(world, textures, staticGroup);

      // 4. Finalize InstancedMeshes for all structural pieces
      world.finalizeStructuralMeshes();

      // 5. Dynamic Street Props, Moving Traffic, Parked Cars, Lamps, Trees, Hydrants
      this._buildStreetPropsAndTraffic(scene, world, textures);

      return { staticGroup, waterMesh: waterRef };
    },

    disposeStatic(staticGroup) {
      if (!staticGroup) return;
      staticGroup.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (m.map && m.userData && m.userData.ownsMap) {
              m.map.dispose();
            }
            m.dispose();
          });
        }
      });
    },

    _buildGroundAndPlaza(group, T) {
      // Base city concrete pad
      const baseGeo = new THREE.PlaneGeometry(210, 210);
      baseGeo.rotateX(-Math.PI / 2);
      const baseMat = new THREE.MeshStandardMaterial({
        map: T.sidewalk,
        roughness: 0.92,
        metalness: 0.04,
      });
      T.sidewalk.repeat.set(28, 28);
      const base = new THREE.Mesh(baseGeo, baseMat);
      base.receiveShadow = true;
      group.add(base);

      // Outer scenic bay water surrounding downtown island
      const bayGeo = new THREE.PlaneGeometry(760, 760);
      bayGeo.rotateX(-Math.PI / 2);
      const bayMat = new THREE.MeshStandardMaterial({
        color: 0x1e4e6e,
        roughness: 0.22,
        metalness: 0.55,
      });
      const bay = new THREE.Mesh(bayGeo, bayMat);
      bay.position.y = -1.6;
      group.add(bay);

      // Concrete seawall rim around island
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x676d76, roughness: 0.9 });
      const wallGeo = new THREE.BoxGeometry(214, 2.2, 214);
      const wall = new THREE.Mesh(wallGeo, wallMat);
      wall.position.y = -1.12;
      group.add(wall);

      // Road Helper
      const makeRoad = (x, z, w, l, horizontal) => {
        const tex = T.road.clone();
        tex.needsUpdate = true;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        if (horizontal) {
          tex.rotation = Math.PI / 2;
          tex.repeat.set(1, l / 14);
        } else {
          tex.repeat.set(1, l / 14);
        }
        const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0.05 });
        mat.userData.ownsMap = true;
        const geo = new THREE.PlaneGeometry(horizontal ? l : w, horizontal ? w : l);
        geo.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, 0.03, z);
        m.receiveShadow = true;
        group.add(m);
      };

      // Inner Ring Boulevard at ±22 and Outer Ring at ±66
      makeRoad(-22, 0, 14, 148, false);
      makeRoad(22, 0, 14, 148, false);
      makeRoad(0, -22, 14, 148, true);
      makeRoad(0, 22, 14, 148, true);

      makeRoad(-66, 0, 12, 144, false);
      makeRoad(66, 0, 12, 144, false);
      makeRoad(0, -66, 12, 144, true);
      makeRoad(0, 66, 12, 144, true);

      // Intersection asphalt patches & crisp zebra crosswalks (sRGB-matched dark asphalt)
      const interColor = new THREE.Color(0x2c3038).convertSRGBToLinear();
      const interMat = new THREE.MeshStandardMaterial({ color: interColor, roughness: 0.92, metalness: 0.04 });
      const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe9eef4, roughness: 0.8 });
      const coords = [-66, -22, 22, 66];
      coords.forEach((ix) => {
        coords.forEach((iz) => {
          const sz = (Math.abs(ix) === 22 && Math.abs(iz) === 22) ? 14.4 : 13.4;
          const p = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), interMat);
          p.rotation.x = -Math.PI / 2;
          p.position.set(ix, 0.045, iz);
          p.receiveShadow = true;
          group.add(p);

          // Crosswalk stripes on inner intersections
          if (Math.abs(ix) === 22 && Math.abs(iz) === 22) {
            for (let s = -4.5; s <= 4.5; s += 2.25) {
              const st1 = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.0), stripeMat);
              st1.rotation.x = -Math.PI / 2;
              st1.position.set(ix + s, 0.052, iz + 8.6);
              group.add(st1);
              const st2 = st1.clone();
              st2.position.set(ix + s, 0.052, iz - 8.6);
              group.add(st2);
            }
          }
        });
      });

      // Raised Central Civic Plaza ([-14.5, 14.5] x [-14.5, 14.5])
      const plazaMat = new THREE.MeshStandardMaterial({ map: T.plaza, roughness: 0.78, metalness: 0.08 });
      const plaza = new THREE.Mesh(new THREE.BoxGeometry(28.5, 0.22, 28.5), plazaMat);
      plaza.position.set(0, 0.11, 0);
      plaza.receiveShadow = true;
      group.add(plaza);

      // Reflecting Pool Basin + Shimmering Water Surface
      const poolRimMat = new THREE.MeshStandardMaterial({ color: 0xd8cfc2, roughness: 0.65 });
      const rimThickness = 0.7;
      const rimH = 0.42;
      const rimLen = 17.4;
      [
        [0, -8.35, rimLen, rimThickness],
        [0, 8.35, rimLen, rimThickness],
        [-8.35, 0, rimThickness, rimLen],
        [8.35, 0, rimThickness, rimLen],
      ].forEach(([rx, rz, rw, rl]) => {
        const r = new THREE.Mesh(new THREE.BoxGeometry(rw, rimH, rl), poolRimMat);
        r.position.set(rx, 0.28, rz);
        r.castShadow = true;
        r.receiveShadow = true;
        group.add(r);
      });

      const waterGeo = new THREE.PlaneGeometry(16.0, 16.0, 16, 16);
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x26a6c7,
        emissive: 0x093545,
        emissiveIntensity: 0.35,
        roughness: 0.08,
        metalness: 0.62,
        transparent: true,
        opacity: 0.88,
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.set(0, 0.34, 0);
      waterMesh.receiveShadow = true;
      group.add(waterMesh);

      // Subtle grass park strips around the South Pavilion
      const grassMat = new THREE.MeshStandardMaterial({ color: 0x4b7d42, roughness: 0.95 });
      [
        [-9.5, 45, 7, 18],
        [9.5, 45, 7, 18],
      ].forEach(([gx, gz, gw, gl]) => {
        const g = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.14, gl), grassMat);
        g.position.set(gx, 0.07, gz);
        g.receiveShadow = true;
        group.add(g);
      });

      return waterMesh;
    },

    _buildBackdropSkyline(group) {
      // Distant atmospheric silhouettes across the harbor for depth
      const matA = new THREE.MeshStandardMaterial({ color: 0x3b495e, roughness: 0.85, metalness: 0.2 });
      const matB = new THREE.MeshStandardMaterial({ color: 0x4c586d, roughness: 0.82, metalness: 0.25 });
      const count = 44;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const dist = 148 + (i % 4) * 18;
        const w = 12 + (i * 7) % 16;
        const d = 12 + (i * 11) % 16;
        const h = 24 + (i * 19) % 68;
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), i % 2 === 0 ? matA : matB);
        m.position.set(Math.cos(angle) * dist, h * 0.5 - 1.5, Math.sin(angle) * dist);
        group.add(m);
      }
    },

    // Modular Multi-Story Structural Tower Builder (pillars + glass facades + floor slabs + roof)
    _buildTower(world, opts) {
      const b = world.registerBuilding(opts.name, opts.valueM, opts.cx, opts.cz);
      const floors = opts.floors;
      const floorH = opts.floorH || 4.0;
      const baseW = opts.width;
      const baseD = opts.depth;
      const setbackFloor = opts.setbackFloor || 99;
      const pillarMat = opts.pillarMat || 'concreteLight';
      const facadeMat = opts.facadeMat || 'glassBlue';
      const groundFacadeMat = opts.groundFacadeMat || 'storefront';
      const slabMat = opts.slabMat || 'concreteDark';
      const debrisColor = opts.debrisColor || 0xb0b5bc;

      const pieceVal = opts.valueM / Math.max(12, floors * 10);

      for (let f = 0; f < floors; f++) {
        const shrink = f >= setbackFloor ? 0.72 : 1.0;
        const w = baseW * shrink;
        const d = baseD * shrink;
        const hw = w * 0.5;
        const hd = d * 0.5;
        const yBase = f * floorH;
        const slabH = 0.52;
        const colH = floorH - slabH;
        const colY = yBase + colH * 0.5;
        const slabY = yBase + colH + slabH * 0.5;
        const colW = opts.colW || 1.65;

        // 4 Corner Load-Bearing Pillars (plus middle side pillars for wide towers)
        const pillarPositions = [
          [-hw + colW * 0.5, -hd + colW * 0.5],
          [hw - colW * 0.5, -hd + colW * 0.5],
          [-hw + colW * 0.5, hd - colW * 0.5],
          [hw - colW * 0.5, hd - colW * 0.5],
        ];
        if (w >= 14 && f < setbackFloor) {
          pillarPositions.push([0, -hd + colW * 0.5], [0, hd - colW * 0.5]);
        }

        for (let pi = 0; pi < pillarPositions.length; pi++) {
          const [px, pz] = pillarPositions[pi];
          world.addStructuralPiece(b, {
            floor: f,
            role: 'pillar',
            isSupport: true,
            x: opts.cx + px,
            y: colY,
            z: opts.cz + pz,
            sx: colW,
            sy: colH,
            sz: colW,
            hp: f === 0 ? 105 : 80,
            materialKey: pillarMat,
            debrisColorHex: debrisColor,
            valueM: pieceVal * 1.1,
            tintHex: opts.pillarTint || 0xffffff,
          });
        }

        // Interior elevator / service shaft core on tall towers (visible when glass facades shatter!)
        if (floors >= 5 && f < floors - 1) {
          const coreW = Math.min(3.6, w * 0.24);
          const coreD = Math.min(3.6, d * 0.24);
          world.addStructuralPiece(b, {
            floor: f,
            role: 'core',
            isSupport: false,
            x: opts.cx,
            y: colY,
            z: opts.cz,
            sx: coreW,
            sy: colH - 0.06,
            sz: coreD,
            hp: 85,
            materialKey: 'concreteDark',
            debrisColorHex: 0x676d77,
            valueM: pieceVal * 0.75,
          });
        }

        // 4 Curtain-Wall Glass / Storefront Facades between corner columns
        const fMat = f === 0 ? groundFacadeMat : facadeMat;
        const spanW = Math.max(2.0, w - colW * 2 - 0.12);
        const spanD = Math.max(2.0, d - colW * 2 - 0.12);
        const wallT = 0.72;

        // Front (+Z) and Back (-Z) facades (split into 2 panels on wide towers for richer shattering!)
        if (spanW > 8.5) {
          const halfSpan = spanW * 0.5 - 0.1;
          [-halfSpan * 0.52, halfSpan * 0.52].forEach((ox) => {
            [hd - wallT * 0.5 - 0.15, -hd + wallT * 0.5 + 0.15].forEach((oz) => {
              world.addStructuralPiece(b, {
                floor: f,
                role: 'facade',
                isSupport: false,
                x: opts.cx + ox,
                y: colY,
                z: opts.cz + oz,
                sx: halfSpan,
                sy: colH - 0.08,
                sz: wallT,
                hp: 34,
                materialKey: fMat,
                debrisColorHex: 0x8cd5f5,
                valueM: pieceVal * 0.85,
              });
            });
          });
        } else {
          [hd - wallT * 0.5 - 0.15, -hd + wallT * 0.5 + 0.15].forEach((oz) => {
            world.addStructuralPiece(b, {
              floor: f,
              role: 'facade',
              isSupport: false,
              x: opts.cx,
              y: colY,
              z: opts.cz + oz,
              sx: spanW,
              sy: colH - 0.08,
              sz: wallT,
              hp: 34,
              materialKey: fMat,
              debrisColorHex: 0x8cd5f5,
              valueM: pieceVal * 0.9,
            });
          });
        }

        // Left (-X) and Right (+X) facades
        [hw - wallT * 0.5 - 0.15, -hw + wallT * 0.5 + 0.15].forEach((ox) => {
          world.addStructuralPiece(b, {
            floor: f,
            role: 'facade',
            isSupport: false,
            x: opts.cx + ox,
            y: colY,
            z: opts.cz,
            sx: wallT,
            sy: colH - 0.08,
            sz: spanD,
            hp: 34,
            materialKey: fMat,
            debrisColorHex: 0x8cd5f5,
            valueM: pieceVal * 0.9,
          });
        });

        // Structural Floor Slab (split into 2 heavy concrete plates so it fractures cleanly on collapse!)
        const isTop = f === floors - 1;
        if (isTop && opts.helipad) {
          world.addStructuralPiece(b, {
            floor: f,
            role: 'roof',
            isSupport: false,
            x: opts.cx,
            y: slabY,
            z: opts.cz,
            sx: w + 0.3,
            sy: slabH + 0.15,
            sz: d + 0.3,
            hp: 95,
            materialKey: 'helipad',
            debrisColorHex: 0x767c84,
            valueM: pieceVal * 1.4,
          });
        } else {
          const halfW = w * 0.5 - 0.08;
          [-halfW * 0.5 - 0.04, halfW * 0.5 + 0.04].forEach((sxOff) => {
            world.addStructuralPiece(b, {
              floor: f,
              role: isTop ? 'roof' : 'slab',
              isSupport: false,
              x: opts.cx + sxOff,
              y: slabY,
              z: opts.cz,
              sx: halfW,
              sy: slabH,
              sz: d + 0.25,
              hp: 88,
              materialKey: isTop ? 'roof' : slabMat,
              debrisColorHex: debrisColor,
              valueM: pieceVal * 1.15,
            });
          });
        }
      }

      // Rooftop Mechanical Penthouse / Spire / AC Units (adds dramatic skyline silhouette!)
      const topY = floors * floorH;
      const topScale = floors > setbackFloor ? 0.72 : 1.0;
      if (opts.spire) {
        world.addStructuralPiece(b, {
          floor: floors,
          role: 'roof',
          isSupport: false,
          x: opts.cx,
          y: topY + 1.5,
          z: opts.cz,
          sx: baseW * topScale * 0.45,
          sy: 3.0,
          sz: baseD * topScale * 0.45,
          hp: 65,
          materialKey: pillarMat,
          debrisColorHex: debrisColor,
          valueM: pieceVal * 1.5,
        });
        world.addStructuralPiece(b, {
          floor: floors + 1,
          role: 'roof',
          isSupport: false,
          x: opts.cx,
          y: topY + 6.8,
          z: opts.cz,
          sx: 0.75,
          sy: 7.8,
          sz: 0.75,
          hp: 40,
          materialKey: 'steel',
          debrisColorHex: 0xc24d38,
          valueM: pieceVal * 1.2,
        });
      } else if (!opts.helipad) {
        // Rooftop HVAC & water tower blocks
        world.addStructuralPiece(b, {
          floor: floors,
          role: 'roof',
          isSupport: false,
          x: opts.cx - 2.2,
          y: topY + 1.1,
          z: opts.cz - 1.5,
          sx: 3.4,
          sy: 2.1,
          sz: 3.0,
          hp: 50,
          materialKey: 'concreteDark',
          debrisColorHex: 0x6f757e,
          valueM: pieceVal,
        });
        world.addStructuralPiece(b, {
          floor: floors,
          role: 'roof',
          isSupport: false,
          x: opts.cx + 2.4,
          y: topY + 0.85,
          z: opts.cz + 1.8,
          sx: 2.2,
          sy: 1.6,
          sz: 2.2,
          hp: 45,
          materialKey: 'steel',
          debrisColorHex: 0x995544,
          valueM: pieceVal * 0.9,
        });
      }

      world.buildBuildingSupportGraph(b);
      return b;
    },

    _buildAllBuildings(world) {
      // 1. APEX GLASS SKYSCRAPER (North-West Hero Tower - 8 Floors + Helipad)
      this._buildTower(world, {
        name: 'APEX SKYSCRAPER',
        valueM: 48.0,
        cx: -45,
        cz: -45,
        width: 16,
        depth: 15,
        floors: 8,
        floorH: 4.1,
        pillarMat: 'concreteLight',
        facadeMat: 'glassBlue',
        groundFacadeMat: 'storefront',
        helipad: true,
        debrisColor: 0xb8bec7,
      });

      // 2. OBSIDIAN CORPORATE TOWER (North Center Hero Tower - 7 Floors + Spire)
      this._buildTower(world, {
        name: 'OBSIDIAN TOWER',
        valueM: 44.5,
        cx: 0,
        cz: -45,
        width: 15,
        depth: 14,
        floors: 7,
        floorH: 4.1,
        setbackFloor: 5,
        pillarMat: 'concreteDark',
        facadeMat: 'glassGold',
        groundFacadeMat: 'glassDark',
        spire: true,
        debrisColor: 0x626872,
      });

      // 3. TERRACOTTA ART-DECO TOWER (North-East - 6 Floors Stepped + Spire)
      this._buildTower(world, {
        name: 'GRAND DECO TOWER',
        valueM: 36.0,
        cx: 45,
        cz: -45,
        width: 15,
        depth: 15,
        floors: 6,
        floorH: 4.2,
        setbackFloor: 4,
        pillarMat: 'brickWarm',
        facadeMat: 'artDeco',
        groundFacadeMat: 'storefront',
        spire: true,
        debrisColor: 0xc29572,
      });

      // 4. TWIN SKYBRIDGE TOWERS (West Mid-Block - Two 5-Story Towers + Connecting Glass Skybridge!)
      this._buildTwinSkybridgeTowers(world);

      // 5. METRO GALLERIA STOREFRONTS (East Mid-Block - 2 Stylized Retail/Office Blocks)
      this._buildTower(world, {
        name: 'METRO GALLERIA NORTH',
        valueM: 18.5,
        cx: 46,
        cz: -7.5,
        width: 14,
        depth: 10.5,
        floors: 3,
        floorH: 4.0,
        pillarMat: 'brickWarm',
        facadeMat: 'glassTeal',
        groundFacadeMat: 'storefront',
        debrisColor: 0xa66753,
      });

      this._buildTower(world, {
        name: 'METRO GALLERIA SOUTH',
        valueM: 21.0,
        cx: 46,
        cz: 7.5,
        width: 14,
        depth: 10.5,
        floors: 4,
        floorH: 3.9,
        pillarMat: 'concreteLight',
        facadeMat: 'artDeco',
        groundFacadeMat: 'storefront',
        debrisColor: 0xc2b8aa,
      });

      // 6. FIRST METRO BANK & OFFICES (South-West - 5 Floors)
      this._buildTower(world, {
        name: 'METRO RESERVE BANK',
        valueM: 31.0,
        cx: -45,
        cz: 45,
        width: 15,
        depth: 14,
        floors: 5,
        floorH: 4.0,
        pillarMat: 'concreteDark',
        facadeMat: 'glassDark',
        groundFacadeMat: 'storefront',
        debrisColor: 0x6f747d,
      });

      // 7. HARBORVIEW TOWER (South-East - 6 Floors + Helipad)
      this._buildTower(world, {
        name: 'HARBORVIEW PLAZA',
        valueM: 35.5,
        cx: 45,
        cz: 45,
        width: 14.5,
        depth: 14.5,
        floors: 6,
        floorH: 4.0,
        pillarMat: 'concreteLight',
        facadeMat: 'glassTeal',
        groundFacadeMat: 'storefront',
        helipad: true,
        debrisColor: 0xa9b4bd,
      });

      // 8. CIVIC GLASS PAVILION (South Center Park)
      this._buildTower(world, {
        name: 'CIVIC PAVILION',
        valueM: 14.0,
        cx: 0,
        cz: 45,
        width: 11.5,
        depth: 11.5,
        floors: 2,
        floorH: 4.4,
        pillarMat: 'concreteLight',
        facadeMat: 'glassBlue',
        groundFacadeMat: 'glassBlue',
        debrisColor: 0xc5cbd3,
      });

      // 9. CENTRAL PLAZA FOUNTAIN OBELISK (Breakable Centerpiece!)
      this._buildPlazaMonument(world);

      // 10. ELEVATED EXPRESSWAY OVERPASS BRIDGE (Along East Boulevard x = +22!)
      this._buildElevatedOverpass(world);
    },

    _buildTwinSkybridgeTowers(world) {
      // Build North & South Towers independently so toppling one tears down the Skybridge while the other stands!
      const floors = 5;
      const floorH = 4.0;
      const w = 11.5, d = 9.5;
      const cx = -45;
      const colW = 1.45;
      const slabH = 0.5;
      const colH = floorH - slabH;

      const anchorSlabs = [];
      const towerDefs = [
        { name: 'SKYBRIDGE TOWER NORTH', cz: -8.5 },
        { name: 'SKYBRIDGE TOWER SOUTH', cz: 8.5 },
      ];

      towerDefs.forEach((td) => {
        const b = world.registerBuilding(td.name, 19.0, cx, td.cz);
        for (let f = 0; f < floors; f++) {
          const yBase = f * floorH;
          const colY = yBase + colH * 0.5;
          const slabY = yBase + colH + slabH * 0.5;
          const hw = w * 0.5, hd = d * 0.5;

          [
            [-hw + colW * 0.5, -hd + colW * 0.5],
            [hw - colW * 0.5, -hd + colW * 0.5],
            [-hw + colW * 0.5, hd - colW * 0.5],
            [hw - colW * 0.5, hd - colW * 0.5],
          ].forEach(([px, pz]) => {
            world.addStructuralPiece(b, {
              floor: f,
              role: 'pillar',
              isSupport: true,
              x: cx + px,
              y: colY,
              z: td.cz + pz,
              sx: colW,
              sy: colH,
              sz: colW,
              hp: f === 0 ? 95 : 75,
              materialKey: 'concreteLight',
              debrisColorHex: 0xb7bdc4,
              valueM: 0.48,
            });
          });

          const fMat = f === 0 ? 'storefront' : 'glassTeal';
          [hd - 0.45, -hd + 0.45].forEach((oz) => {
            world.addStructuralPiece(b, {
              floor: f,
              role: 'facade',
              isSupport: false,
              x: cx,
              y: colY,
              z: td.cz + oz,
              sx: w - colW * 2 - 0.1,
              sy: colH - 0.08,
              sz: 0.65,
              hp: 30,
              materialKey: fMat,
              valueM: 0.36,
            });
          });
          [hw - 0.45, -hw + 0.45].forEach((ox) => {
            world.addStructuralPiece(b, {
              floor: f,
              role: 'facade',
              isSupport: false,
              x: cx + ox,
              y: colY,
              z: td.cz,
              sx: 0.65,
              sy: colH - 0.08,
              sz: d - colW * 2 - 0.1,
              hp: 30,
              materialKey: fMat,
              valueM: 0.36,
            });
          });

          const slab = world.addStructuralPiece(b, {
            floor: f,
            role: f === floors - 1 ? 'roof' : 'slab',
            isSupport: false,
            x: cx,
            y: slabY,
            z: td.cz,
            sx: w + 0.2,
            sy: slabH,
            sz: d + 0.2,
            hp: 82,
            materialKey: f === floors - 1 ? 'roof' : 'concreteDark',
            valueM: 0.55,
          });
          if (f === 2) anchorSlabs.push(slab);
        }
        world.buildBuildingSupportGraph(b);
      });

      // Dramatic Glass & Red Steel Skybridge anchored to Floor-3 of BOTH towers
      const sb = world.registerBuilding('WEST SKYBRIDGE', 6.5, cx, 0, { isBridge: true });
      const bridgeY = 3 * floorH + 0.25;
      world.addStructuralPiece(sb, {
        floor: 1,
        role: 'deck',
        isSupport: true,
        externalSupports: anchorSlabs,
        x: cx,
        y: bridgeY,
        z: 0,
        sx: 5.4,
        sy: 0.7,
        sz: 7.6,
        hp: 70,
        materialKey: 'steel',
        debrisColorHex: 0xc24d38,
        valueM: 1.8,
      });
      [-2.35, 2.35].forEach((ox) => {
        world.addStructuralPiece(sb, {
          floor: 1,
          role: 'facade',
          isSupport: false,
          externalSupports: anchorSlabs,
          x: cx + ox,
          y: bridgeY + 1.8,
          z: 0,
          sx: 0.55,
          sy: 2.9,
          sz: 7.4,
          hp: 26,
          materialKey: 'glassBlue',
          valueM: 1.1,
        });
      });
      world.addStructuralPiece(sb, {
        floor: 2,
        role: 'roof',
        isSupport: false,
        externalSupports: anchorSlabs,
        x: cx,
        y: bridgeY + 3.45,
        z: 0,
        sx: 5.6,
        sy: 0.5,
        sz: 7.6,
        hp: 60,
        materialKey: 'steel',
        debrisColorHex: 0xc24d38,
        valueM: 1.4,
      });
      world.buildBuildingSupportGraph(sb);
    },

    _buildPlazaMonument(world) {
      const b = world.registerBuilding('CIVIC FOUNTAIN MONUMENT', 8.5, 0, 0);
      // Pedestal
      world.addStructuralPiece(b, {
        floor: 0, role: 'pillar', isSupport: true,
        x: 0, y: 1.2, z: 0, sx: 4.2, sy: 2.4, sz: 4.2,
        hp: 75, materialKey: 'concreteLight', valueM: 1.8,
      });
      // Mid obelisk shaft
      world.addStructuralPiece(b, {
        floor: 1, role: 'pillar', isSupport: true,
        x: 0, y: 4.4, z: 0, sx: 2.4, sy: 4.0, sz: 2.4,
        hp: 65, materialKey: 'artDeco', valueM: 2.2,
      });
      // Upper golden glass beacon sculpture
      world.addStructuralPiece(b, {
        floor: 2, role: 'roof', isSupport: false,
        x: 0, y: 7.8, z: 0, sx: 1.8, sy: 2.8, sz: 1.8,
        hp: 40, materialKey: 'glassGold', valueM: 2.4,
      });
      // 4 decorative plaza arch pillars around pool corners
      [[-10.5, -10.5], [10.5, -10.5], [-10.5, 10.5], [10.5, 10.5]].forEach(([px, pz]) => {
        world.addStructuralPiece(b, {
          floor: 0, role: 'pillar', isSupport: true,
          x: px, y: 2.4, z: pz, sx: 1.5, sy: 4.8, sz: 1.5,
          hp: 60, materialKey: 'concreteLight', valueM: 0.55,
        });
      });
      world.buildBuildingSupportGraph(b);
    },

    _buildElevatedOverpass(world) {
      // Dramatic Elevated Highway Overpass spanning North-South along East Boulevard (x = +22)
      // Marked isBridge:true so knocking out a bent collapses ONLY the local spans resting on it!
      const b = world.registerBuilding('EASTBAY OVERPASS', 28.0, 22, 0, { isBridge: true });
      const bx = 22;
      const pierZs = [-38, -22, -6, 10, 26, 42];
      const deckY = 6.5;

      // Twin support piers at each bent (straddling the road edges so center lane stays wide open!)
      pierZs.forEach((pz) => {
        [-5.6, 5.6].forEach((ox) => {
          world.addStructuralPiece(b, {
            floor: 0,
            role: 'pier',
            isSupport: true,
            x: bx + ox,
            y: 3.0,
            z: pz,
            sx: 1.8,
            sy: 6.0,
            sz: 1.8,
            hp: 95,
            materialKey: 'concreteDark',
            debrisColorHex: 0x737882,
            valueM: 1.1,
          });
        });
        // Steel crossbeam cap spanning between the twin piers
        world.addStructuralPiece(b, {
          floor: 1,
          role: 'pillar',
          isSupport: true,
          x: bx,
          y: 6.0,
          z: pz,
          sx: 13.4,
          sy: 0.85,
          sz: 1.9,
          hp: 90,
          materialKey: 'steel',
          debrisColorHex: 0xc24d38,
          valueM: 1.0,
        });
      });

      // Elevated road deck segments & red steel truss side rails between bents
      for (let i = 0; i < pierZs.length - 1; i++) {
        const zMid = (pierZs[i] + pierZs[i + 1]) * 0.5;
        const spanLen = (pierZs[i + 1] - pierZs[i]) - 0.25;
        world.addStructuralPiece(b, {
          floor: 2,
          role: 'deck',
          isSupport: false,
          x: bx,
          y: deckY + 0.45,
          z: zMid,
          sx: 10.6,
          sy: 0.9,
          sz: spanLen,
          hp: 105,
          materialKey: 'concreteDark',
          debrisColorHex: 0x555b66,
          valueM: 1.9,
        });
        // Guardrails
        [-5.4, 5.4].forEach((ox) => {
          world.addStructuralPiece(b, {
            floor: 2,
            role: 'facade',
            isSupport: false,
            x: bx + ox,
            y: deckY + 1.45,
            z: zMid,
            sx: 0.55,
            sy: 1.15,
            sz: spanLen - 0.3,
            hp: 45,
            materialKey: 'steel',
            debrisColorHex: 0xc24d38,
            valueM: 0.55,
          });
        });
      }

      world.buildBuildingSupportGraph(b);
    },

    // --- Street Props, Moving Cars, Trees, Lamps, Hydrants, Billboards ---
    _buildStreetPropsAndTraffic(scene, world, T) {
      // Reusable geometries & materials for crisp stylized props
      const carColors = [0xe63946, 0xf4a261, 0x2a9d8f, 0x457b9d, 0xf2c12e, 0xe9ecef, 0x7b2cbf, 0xff6b35];
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x1d2128, roughness: 0.7 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x8cc9e8, roughness: 0.15, metalness: 0.7 });
      const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
      const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

      const createCarMesh = (colorHex, isBus) => {
        const g = new THREE.Group();
        const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.35 });
        if (isBus) {
          const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 6.8), bodyMat);
          body.position.y = 1.45;
          body.castShadow = true;
          g.add(body);
          const win = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.8, 5.8), glassMat);
          win.position.y = 1.85;
          g.add(win);
        } else {
          const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.75, 4.1), bodyMat);
          chassis.position.y = 0.65;
          chassis.castShadow = true;
          g.add(chassis);
          const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.68, 2.05), glassMat);
          cabin.position.set(0, 1.28, -0.15);
          cabin.castShadow = true;
          g.add(cabin);
          const roof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.14, 1.85), bodyMat);
          roof.position.set(0, 1.65, -0.15);
          g.add(roof);
        }
        // 4 Wheels
        const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 10);
        wheelGeo.rotateZ(Math.PI / 2);
        const zOff = isBus ? 2.1 : 1.25;
        const xOff = isBus ? 1.18 : 0.95;
        [[-xOff, zOff], [xOff, zOff], [-xOff, -zOff], [xOff, -zOff]].forEach(([wx, wz]) => {
          const w = new THREE.Mesh(wheelGeo, darkMat);
          w.position.set(wx, 0.38, wz);
          g.add(w);
        });
        // Headlights / Taillights
        const hl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 0.1), headMat);
        hl.position.set(0, 0.72, isBus ? 3.42 : 2.07);
        g.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 0.1), tailMat);
        tl.position.set(0, 0.72, isBus ? -3.42 : -2.07);
        g.add(tl);
        return g;
      };

      // 1. Moving Traffic Loop on Inner Boulevard (clockwise & counter-clockwise lanes!)
      const cwRoute = [
        { x: -19, z: -19 }, { x: 19, z: -19 }, { x: 19, z: 19 }, { x: -19, z: 19 },
      ];
      const ccwRoute = [
        { x: -25, z: 25 }, { x: 25, z: 25 }, { x: 25, z: -25 }, { x: -25, z: -25 },
      ];
      const outerRoute = [
        { x: -63, z: -63 }, { x: 63, z: -63 }, { x: 63, z: 63 }, { x: -63, z: 63 },
      ];

      for (let i = 0; i < 6; i++) {
        const isBus = i === 1 || i === 4;
        const m = createCarMesh(isBus ? 0xf2b118 : carColors[i % carColors.length], isBus);
        scene.add(m);
        world.addProp({
          kind: 'car',
          mesh: m,
          isTraffic: true,
          route: i % 2 === 0 ? cwRoute : ccwRoute,
          routeProgress: i * 0.68,
          speed: isBus ? 0.19 : 0.26 + (i % 3) * 0.04,
          baseY: 0.04,
          radius: isBus ? 2.6 : 1.7,
          halfY: 0.75,
          valueM: isBus ? 0.65 : 0.22,
          weight: isBus ? 1.4 : 0.8,
        });
      }

      for (let i = 0; i < 6; i++) {
        const m = createCarMesh(carColors[(i + 3) % carColors.length], false);
        scene.add(m);
        world.addProp({
          kind: 'car',
          mesh: m,
          isTraffic: true,
          route: outerRoute,
          routeProgress: i * 0.66,
          speed: 0.14,
          baseY: 0.04,
          radius: 1.7,
          halfY: 0.75,
          valueM: 0.22,
          weight: 0.8,
        });
      }

      // 2. Parked Cars along Storefronts & Side Streets
      const parkedSpots = [
        [-33.5, -36, 0], [-33.5, -44, 0], [-33.5, -52, 0],
        [33.5, -38, 0], [33.5, -48, 0],
        [33.5, -4, 0], [33.5, 4, 0], [33.5, 11, 0],
        [-33.5, 38, 0], [-33.5, 48, 0],
        [33.5, 38, 0], [33.5, 48, 0],
        [-10, -33.5, Math.PI / 2], [10, -33.5, Math.PI / 2],
        [-12, 33.5, Math.PI / 2], [12, 33.5, Math.PI / 2],
      ];
      parkedSpots.forEach(([px, pz, ry], idx) => {
        const m = createCarMesh(carColors[(idx * 3) % carColors.length], false);
        m.position.set(px, 0.05, pz);
        m.rotation.y = ry;
        scene.add(m);
        world.addProp({
          kind: 'car',
          mesh: m,
          isTraffic: false,
          radius: 1.7,
          halfY: 0.7,
          valueM: 0.2,
          weight: 0.75,
        });
      });

      // 3. Streetlamps
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.5, metalness: 0.7 });
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });
      const lampSpots = [
        [-14.8, -14.8], [14.8, -14.8], [-14.8, 14.8], [14.8, 14.8],
        [-29.5, -30], [-29.5, -12], [-29.5, 12], [-29.5, 30],
        [29.5, -30], [29.5, -12], [29.5, 12], [29.5, 30],
        [-12, -29.5], [12, -29.5], [-12, 29.5], [12, 29.5],
        [-58, -29.5], [58, -29.5], [-58, 29.5], [58, 29.5],
      ];
      lampSpots.forEach(([lx, lz]) => {
        const g = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 6.2, 6), poleMat);
        pole.position.y = 3.1;
        pole.castShadow = true;
        g.add(pole);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.14), poleMat);
        arm.position.set(0.6, 6.05, 0);
        g.add(arm);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.35), bulbMat);
        bulb.position.set(1.1, 5.9, 0);
        g.add(bulb);
        g.position.set(lx, 0, lz);
        g.rotation.y = Math.atan2(-lx, -lz);
        scene.add(g);
        world.addProp({
          kind: 'lamp',
          mesh: g,
          radius: 0.7,
          halfY: 0.8,
          valueM: 0.08,
          weight: 0.35,
        });
      });

      // 4. Stylized Trees (layered low-poly warm-green foliage canopies)
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4b35, roughness: 0.9 });
      const leafMats = [
        new THREE.MeshStandardMaterial({ color: 0x427a3e, roughness: 0.85 }),
        new THREE.MeshStandardMaterial({ color: 0x569445, roughness: 0.85 }),
        new THREE.MeshStandardMaterial({ color: 0x82993d, roughness: 0.85 }), // warm autumn-sunset touch!
      ];
      const treeSpots = [
        [-12.2, -5], [-12.2, 5], [12.2, -5], [12.2, 5],
        [-5, -12.2], [5, -12.2], [-5, 12.2], [5, 12.2],
        [-10, 38], [-10, 45], [-10, 52],
        [10, 38], [10, 45], [10, 52],
        [-31, -14], [-31, 0], [-31, 14],
        [31, -14], [31, 0], [31, 14],
        [-31, -55], [31, -55], [-31, 55], [31, 55],
      ];
      treeSpots.forEach(([tx, tz], idx) => {
        const g = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 2.2, 6), trunkMat);
        trunk.position.y = 1.1;
        trunk.castShadow = true;
        g.add(trunk);
        const lm = leafMats[idx % leafMats.length];
        const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.85, 0), lm);
        c1.position.y = 3.2;
        c1.scale.set(1.0, 0.9, 1.0);
        c1.castShadow = true;
        g.add(c1);
        const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 0), lm);
        c2.position.set(0.35, 4.5, -0.2);
        c2.castShadow = true;
        g.add(c2);
        g.position.set(tx, 0.1, tz);
        scene.add(g);
        world.addProp({
          kind: 'tree',
          mesh: g,
          radius: 1.3,
          halfY: 1.2,
          valueM: 0.06,
          weight: 0.4,
        });
      });

      // 5. Red Fire Hydrants (erupt into pressurized water geysers when smashed!)
      const hydMat = new THREE.MeshStandardMaterial({ color: 0xd92b2b, roughness: 0.35, metalness: 0.4 });
      const hydSpots = [
        [-15.2, -8], [15.2, 8], [-29.2, 16], [29.2, -16],
        [-14, 29.5], [14, -29.5], [-29.2, -40], [29.2, 40],
      ];
      hydSpots.forEach(([hx, hz]) => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.95, 8), hydMat);
        body.position.y = 0.48;
        body.castShadow = true;
        g.add(body);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), hydMat);
        cap.position.y = 0.98;
        g.add(cap);
        const side = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.65, 6), hydMat);
        side.rotation.z = Math.PI / 2;
        side.position.y = 0.65;
        g.add(side);
        g.position.set(hx, 0, hz);
        scene.add(g);
        world.addProp({
          kind: 'hydrant',
          mesh: g,
          radius: 0.65,
          halfY: 0.45,
          valueM: 0.09,
          weight: 0.25,
        });
      });

      // 6. Iconic Roadside Advertising Billboards
      const makeBillboard = (x, z, rotY, tex) => {
        const g = new THREE.Group();
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 6.2, 8), poleMat);
        leg.position.y = 3.1;
        leg.castShadow = true;
        g.add(leg);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(8.8, 4.4, 0.5), poleMat);
        frame.position.y = 7.4;
        frame.castShadow = true;
        g.add(frame);
        const face = new THREE.Mesh(
          new THREE.PlaneGeometry(8.4, 4.0),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.15 })
        );
        face.position.set(0, 7.4, 0.28);
        g.add(face);
        const back = face.clone();
        back.position.z = -0.28;
        back.rotation.y = Math.PI;
        g.add(back);
        g.position.set(x, 0, z);
        g.rotation.y = rotY;
        scene.add(g);
        world.addProp({
          kind: 'billboard',
          mesh: g,
          radius: 2.2,
          halfY: 1.5,
          valueM: 0.55,
          weight: 1.1,
        });
      };

      makeBillboard(-31.5, -28.5, Math.PI * 0.25, T.billboardA);
      makeBillboard(31.5, 29.5, -Math.PI * 0.75, T.billboardB);
    },
  };
})();
