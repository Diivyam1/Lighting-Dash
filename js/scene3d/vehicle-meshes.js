/* Lighting Dash 3D — distinct procedural 3D meshes for Cars, F1, Superbikes, Cruisers and MotoGP.
 *
 * Exposes structured mesh handles compatible with Phase 4 VisualDamage (`bodyPanels`, `lights`,
 * `windshield`, `detachable`, `fairings`, `originalPositions`) and Phase 3 wheel suspension/spin.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Scene3D = LD.Scene3D || {};

  function backupGeo(mesh) {
    if (!mesh || !mesh.geometry || !mesh.geometry.attributes.position) return null;
    mesh.geometry = mesh.geometry.clone();
    return new Float32Array(mesh.geometry.attributes.position.array);
  }

  function makeWheel(THREE, radius, width, tireColor, rimColor) {
    const pivot = new THREE.Group();
    const spin = new THREE.Group();
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, width, 24),
      new THREE.MeshStandardMaterial({ color: tireColor || '#111827', roughness: 0.9, metalness: 0.05 })
    );
    tire.rotation.z = Math.PI / 2;
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 16),
      new THREE.MeshPhysicalMaterial({ color: rimColor || '#cbd5e1', roughness: 0.25, metalness: 0.85, clearcoat: 0.6, clearcoatRoughness: 0.1 })
    );
    rim.rotation.z = Math.PI / 2;
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.04, radius * 1.1, radius * 0.14),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.7 })
    );
    spin.add(tire, rim, spoke);
    pivot.add(spin);
    return { pivot: pivot, spin: spin };
  }

  function buildCarMesh(THREE, profile) {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const bodyMat = new THREE.MeshPhysicalMaterial({ color: profile.colors.body, roughness: 0.22, metalness: 0.7, clearcoat: 1.0, clearcoatRoughness: 0.05, reflectivity: 0.9 });
    const darkMat = new THREE.MeshStandardMaterial({ color: profile.colors.dark, roughness: 0.5, metalness: 0.4 });
    const accentMat = new THREE.MeshStandardMaterial({ color: profile.colors.accent, roughness: 0.3, metalness: 0.6 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: '#0f172a', roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.6, transmission: 0.6, thickness: 0.5, clearcoat: 1.0 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fef08a', emissiveIntensity: 1.6 });
    const tailMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#ef4444', emissiveIntensity: 1.0 });

    const W = profile.width, H = profile.height, L = profile.length;
    const wheelR = profile.wheelRadius;
    const chassisY = wheelR + 0.18;

    const bodyPanels = {};
    const detachable = {};
    const originalPositions = {};
    const lights = { headlightL: null, headlightR: null, taillightL: null, taillightR: null };
    let windshield = null;

    if (profile.style === 'f1') {
      /* Formula 1 open-wheel monocoque, sidepods, Halo, front & rear wings */
      const tub = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.42, L * 0.62), bodyMat);
      tub.position.set(0, chassisY + 0.14, 0.05);
      const nose = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 1.55), bodyMat);
      nose.position.set(0, chassisY + 0.04, L * 0.36);
      const sidepodL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 2.0), darkMat);
      sidepodL.position.set(-0.60, chassisY + 0.08, -0.35);
      const sidepodR = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 2.0), darkMat);
      sidepodR.position.set(0.60, chassisY + 0.08, -0.35);
      const airbox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 1.15), accentMat);
      airbox.position.set(0, chassisY + 0.46, -0.65);

      const frontWing = new THREE.Mesh(new THREE.BoxGeometry(W, 0.09, 0.52), accentMat);
      frontWing.position.set(0, wheelR * 0.42, L * 0.48);
      const rearWing = new THREE.Group();
      const rwMain = new THREE.Mesh(new THREE.BoxGeometry(W * 0.64, 0.08, 0.42), accentMat);
      rwMain.position.set(0, chassisY + 0.66, -L * 0.46);
      const rwEndL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.5), bodyMat);
      rwEndL.position.set(-W * 0.32, chassisY + 0.5, -L * 0.46);
      const rwEndR = rwEndL.clone(); rwEndR.position.x = W * 0.32;
      rearWing.add(rwMain, rwEndL, rwEndR);

      /* Protective Halo arch */
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.038, 8, 20, Math.PI), darkMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.set(0, chassisY + 0.44, 0.36);

      /* Rear FIA rain light */
      const rainLight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.08), tailMat.clone());
      rainLight.position.set(0, chassisY + 0.1, -L * 0.5);
      lights.taillightL = rainLight;

      bodyGroup.add(tub, nose, sidepodL, sidepodR, airbox, frontWing, rearWing, halo, rainLight);
      bodyPanels.front = nose;
      bodyPanels.left = sidepodL;
      bodyPanels.right = sidepodR;
      detachable.aeroFront = frontWing;
      detachable.aeroRear = rearWing;
      originalPositions.front = backupGeo(nose);
      originalPositions.left = backupGeo(sidepodL);
      originalPositions.right = backupGeo(sidepodR);
    } else {
      /* Road / Muscle / Supercar / Rally / FWD Hatch chassis */
      const lowH = H * 0.42;
      const cabinH = H * 0.36;
      const isSuper = profile.style === 'super';
      const isHatch = profile.style === 'hatch' || profile.style === 'rally';

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(W, lowH, L * 0.90), bodyMat);
      chassis.position.set(0, chassisY + lowH * 0.5, 0);
      const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, lowH * 0.62, 0.34), darkMat);
      frontBumper.position.set(0, chassisY + lowH * 0.3, L * 0.47);
      const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, lowH * 0.64, 0.34), darkMat);
      rearBumper.position.set(0, chassisY + lowH * 0.32, -L * 0.47);

      const cabinLen = isHatch ? L * 0.54 : (isSuper ? L * 0.42 : L * 0.46);
      const cabinZ = isHatch ? -L * 0.08 : (isSuper ? 0.06 : -0.10);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(W * 0.80, cabinH, cabinLen), darkMat);
      cabin.position.set(0, chassisY + lowH + cabinH * 0.42, cabinZ);

      windshield = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.72, cabinH * 0.95), glassMat.clone());
      windshield.position.set(0, chassisY + lowH + cabinH * 0.44, cabinZ + cabinLen * 0.51);
      windshield.rotation.x = -0.35;

      const spoiler = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.07, 0.28), accentMat);
      spoiler.position.set(0, chassisY + lowH + (profile.style === 'rally' ? cabinH + 0.08 : 0.28), -L * 0.42);
      const hasSpoiler = profile.detachableParts && profile.detachableParts.includes('spoiler');

      /* Headlights & taillights */
      const hlGeo = new THREE.BoxGeometry(0.32, 0.14, 0.08);
      const tlGeo = new THREE.BoxGeometry(0.38, 0.12, 0.08);
      lights.headlightL = new THREE.Mesh(hlGeo, headMat.clone()); lights.headlightL.position.set(-W * 0.34, chassisY + lowH * 0.68, L * 0.48);
      lights.headlightR = new THREE.Mesh(hlGeo, headMat.clone()); lights.headlightR.position.set(W * 0.34, chassisY + lowH * 0.68, L * 0.48);
      lights.taillightL = new THREE.Mesh(tlGeo, tailMat.clone()); lights.taillightL.position.set(-W * 0.32, chassisY + lowH * 0.68, -L * 0.48);
      lights.taillightR = new THREE.Mesh(tlGeo, tailMat.clone()); lights.taillightR.position.set(W * 0.32, chassisY + lowH * 0.68, -L * 0.48);

      bodyGroup.add(chassis, frontBumper, rearBumper, cabin, windshield, lights.headlightL, lights.headlightR, lights.taillightL, lights.taillightR);
      if (hasSpoiler) {
        bodyGroup.add(spoiler);
        detachable.spoiler = spoiler;
      }

      bodyPanels.main = chassis;
      bodyPanels.front = frontBumper;
      bodyPanels.rear = rearBumper;
      detachable.frontBumper = frontBumper;
      detachable.rearBumper = rearBumper;
      originalPositions.main = backupGeo(chassis);
      originalPositions.front = backupGeo(frontBumper);
      originalPositions.rear = backupGeo(rearBumper);
    }

    /* Four independently suspended wheels */
    const wheelW = profile.style === 'f1' ? 0.38 : 0.28;
    const wheels = ['FL', 'FR', 'RL', 'RR'].map((id, i) => {
      const isFront = i < 2;
      const isLeft = i % 2 === 0;
      const w = makeWheel(THREE, wheelR, wheelW, '#111827', profile.colors.accent);
      w.id = id;
      w.baseX = (isLeft ? -1 : 1) * (profile.trackWidth * 0.5 + (profile.style === 'f1' ? 0.08 : -0.04));
      w.baseZ = (isFront ? 1 : -1) * (profile.wheelbase * 0.5);
      w.pivot.position.set(w.baseX, wheelR, w.baseZ);
      root.add(w.pivot);
      return w;
    });

    return {
      root: root,
      bodyGroup: bodyGroup,
      wheels: wheels,
      bodyPanels: bodyPanels,
      detachable: detachable,
      originalPositions: originalPositions,
      lights: lights,
      windshield: windshield,
      fairings: {}
    };
  }

  function buildBikeMesh(THREE, profile) {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const bodyMat = new THREE.MeshStandardMaterial({ color: profile.colors.body, roughness: 0.24, metalness: 0.58 });
    const darkMat = new THREE.MeshStandardMaterial({ color: profile.colors.dark, roughness: 0.5, metalness: 0.5 });
    const accentMat = new THREE.MeshStandardMaterial({ color: profile.colors.accent, roughness: 0.32, metalness: 0.6 });
    const wheelR = profile.wheelRadius;
    const isCruiser = profile.style === 'cruiser';
    const isMotoGP = profile.style === 'motogp';

    const fairing = new THREE.Mesh(
      new THREE.BoxGeometry(isCruiser ? 0.44 : 0.42, isCruiser ? 0.42 : 0.52, isCruiser ? 1.0 : 0.92),
      bodyMat
    );
    fairing.position.set(0, wheelR + 0.46, 0.16);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.22, 0.68), accentMat);
    tail.position.set(0, wheelR + 0.52, -0.58);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.58), bodyMat);
    tank.position.set(0, wheelR + 0.60, 0.12);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.72, 10), darkMat);
    exhaust.rotation.x = Math.PI / 2 - 0.12;
    exhaust.position.set(0.24, wheelR + 0.18, -0.35);

    /* MotoGP aerodynamic winglets */
    if (isMotoGP) {
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.20), accentMat);
      wingL.position.set(-0.28, wheelR + 0.54, 0.48);
      wingL.rotation.z = 0.22;
      const wingR = wingL.clone();
      wingR.position.x = 0.28;
      wingR.rotation.z = -0.22;
      bodyGroup.add(wingL, wingR);
    }

    /* Non-graphic stylized rider silhouette leaning with the bike */
    const suitMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });
    const helmetMat = new THREE.MeshStandardMaterial({ color: profile.colors.accent, roughness: 0.22, metalness: 0.5 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.26), suitMat);
    torso.position.set(0, wheelR + (isCruiser ? 0.92 : 0.88), -0.18);
    torso.rotation.x = isCruiser ? -0.05 : 0.58;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), helmetMat);
    helmet.position.set(0, wheelR + (isCruiser ? 1.28 : 1.15), isCruiser ? -0.22 : 0.05);

    /* Headlight & tail light */
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.08), new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fef08a', emissiveIntensity: 1.5 }));
    hl.position.set(0, wheelR + 0.54, 0.64);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.06), new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.9 }));
    tl.position.set(0, wheelR + 0.56, -0.92);

    bodyGroup.add(fairing, tail, tank, exhaust, torso, helmet, hl, tl);

    const fWheel = makeWheel(THREE, wheelR, 0.14, '#111827', profile.colors.accent);
    fWheel.id = 'F'; fWheel.baseX = 0; fWheel.baseZ = profile.wheelbase * 0.5;
    fWheel.pivot.position.set(0, wheelR, fWheel.baseZ);

    const rWheel = makeWheel(THREE, wheelR, 0.20, '#111827', profile.colors.accent);
    rWheel.id = 'R'; rWheel.baseX = 0; rWheel.baseZ = -profile.wheelbase * 0.5;
    rWheel.pivot.position.set(0, wheelR, rWheel.baseZ);

    bodyGroup.add(fWheel.pivot, rWheel.pivot);

    return {
      root: root,
      bodyGroup: bodyGroup,
      wheels: [fWheel, rWheel],
      bodyPanels: { front: fairing },
      fairings: { front: fairing, tail: tail },
      detachable: {},
      originalPositions: { front: backupGeo(fairing) },
      lights: { headlightL: hl, taillightL: tl },
      windshield: null
    };
  }

  function build(THREE, profile) {
    if (!THREE) return null;
    if (profile.type === 'bike') return buildBikeMesh(THREE, profile);
    return buildCarMesh(THREE, profile);
  }

  /**
   * Syncs 3D vehicle mesh transform, suspension travel, steering angle, wheel spin and brake lights
   * directly from live PhysicsWorld entity state.
   */
  function updateMesh(meshHandle, pose, entity) {
    if (!meshHandle || !pose || !entity) return;
    meshHandle.root.position.set(pose.x, pose.y - (entity.rideOffset ?? entity.profile.height * 0.5), pose.z);
    meshHandle.root.rotation.set(0, pose.yaw, 0);
    if (meshHandle.contact) {
      const b=entity.body;
      meshHandle.contact.rotation.set(entity.roadPitch||0,0,
        Math.atan((b.slopeX||0)*Math.cos(pose.yaw)-(b.slopeZ||0)*Math.sin(pose.yaw)));
    }

    if (entity.isBike) {
      meshHandle.bodyGroup.rotation.set(pose.pitch, 0, -pose.roll);
    } else {
      meshHandle.bodyGroup.rotation.set(pose.pitch, 0, -pose.roll);
    }

    const wheels = entity.dyn.wheels;
    for (let i = 0; i < meshHandle.wheels.length && i < wheels.length; i++) {
      const wm = meshHandle.wheels[i];
      const ws = wheels[i];
      wm.pivot.position.y = (wm.ride || entity.profile.wheelRadius) + ((ws.compression || 0) - .06) * .18;
      wm.pivot.rotation.y = ws.steerAngle || 0;
      wm.spin.rotation.x = ws.wheelSpinAngle || 0;
    }

    /* Live brake-light intensity */
    const braking = entity.dyn.longAccel < -3.2;
    ['taillightL', 'taillightR'].forEach((k) => {
      const l = meshHandle.lights[k];
      if (l && l.material && !(entity.damage && entity.damage.zones[k] > 0.6)) {
        l.material.emissiveIntensity = braking ? 2.6 : 0.7;
      }
    });
  }

  LD.Scene3D.VehicleMeshes = {
    build: build,
    updateMesh: updateMesh
  };
})();
