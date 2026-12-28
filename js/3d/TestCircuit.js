import * as THREE from 'three';

const ROAD_HALF = 13;
const START_INDEX = 0;

const TRACK_POINTS = [
  [0, -110],
  [80, -110],
  [110, -80],
  [120, -30],
  [110, 20],
  [80, 90],
  [30, 120],
  [-30, 120],
  [-80, 90],
  [-110, 20],
  [-120, -30],
  [-110, -80],
  [-80, -110],
  [-30, -115],
  [0, -110]
];

function makeSky() {
  const geometry = new THREE.SphereGeometry(900, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x05030f) },
      horizonColor: { value: new THREE.Color(0x2a0b3d) },
      glowColor: { value: new THREE.Color(0xff2e88) }
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPosition = world.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 glowColor;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition).y;
        float t = smoothstep(-0.08, 0.72, h);
        vec3 color = mix(vec3(0.018, 0.012, 0.045), topColor, t);
        color = mix(color, horizonColor, 1.0 - smoothstep(0.0, 0.32, h));
        color += glowColor * pow(1.0 - abs(h), 8.0) * 0.12;
        gl_FragColor = vec4(color, 1.0);
      }
    `
  });
  const sky = new THREE.Mesh(geometry, material);
  sky.name = 'test-sky-dome';
  sky.frustumCulled = false;
  return sky;
}

function makeStars() {
  const count = 700;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const radius = 760 + Math.random() * 80;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi);
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xdff4ff,
    size: 1.7,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.85,
    depthWrite: false
  });
  const stars = new THREE.Points(geometry, material);
  stars.name = 'test-stars';
  stars.frustumCulled = false;
  return stars;
}

function makeCheckerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 16;
  const context = canvas.getContext('2d');
  context.fillStyle = '#05050d';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#e9ffff';
  const stripe = canvas.width / 26;
  for (let i = 0; i < 26; i += 2) context.fillRect(i * stripe, 0, stripe, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function ribbon(centerPoints, width, y) {
  const count = centerPoints.length;
  const left = [];
  const right = [];
  for (let i = 0; i < count; i++) {
    const point = centerPoints[i];
    const prev = centerPoints[(i - 1 + count) % count];
    const next = centerPoints[(i + 1) % count];
    const tangent = new THREE.Vector3().subVectors(next, prev).normalize();
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    left.push(point.clone().addScaledVector(normal, -width / 2));
    right.push(point.clone().addScaledVector(normal, width / 2));
  }
  const positions = [];
  const indices = [];
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    positions.push(
      left[i].x, y, left[i].z,
      right[i].x, y, right[i].z
    );
    const a = i * 2;
    const b = i * 2 + 1;
    const c = j * 2;
    const d = j * 2 + 1;
    indices.push(a, b, c, b, d, c);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return { geometry, left, right, indices, vertices: positions };
}

export class TestCircuit {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'test-circuit';
    scene.add(this.group);
    this.colliders = [];
    this.roadCollider = null;
    this.start = { x: 0, z: -110, yaw: -Math.PI / 2 };
  }

  build() {
    const centerPoints = TRACK_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(centerPoints, true, 'catmullrom', 0.5);
    curve.loop = true;

    this.scene.add(makeSky());
    this.scene.add(makeStars());

    const hemi = new THREE.HemisphereLight(0x2b4c8f, 0x06030d, 1.05);
    hemi.name = 'test-hemisphere';
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
    sun.name = 'test-sun';
    sun.position.set(90, 150, 70);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 420;
    sun.shadow.camera.left = -150;
    sun.shadow.camera.right = 150;
    sun.shadow.camera.top = 150;
    sun.shadow.camera.bottom = -150;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.05;
    this.scene.add(sun);
    this.scene.add(sun.target);
    sun.target.position.set(0, 0, 0);
    this.scene.add(sun.target);

    const rim = new THREE.DirectionalLight(0x22e3ff, 0.85);
    rim.name = 'test-rim';
    rim.position.set(-100, 60, -120);
    this.scene.add(rim);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(520, 520),
      new THREE.MeshStandardMaterial({ color: 0x070812, roughness: 0.97, metalness: 0.0 })
    );
    ground.name = 'test-ground';
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.4;
    ground.receiveShadow = true;
    this.group.add(ground);

    const borderGeometry = ribbon(curve.getPoints(240), ROAD_HALF + 2.4, 0.02);
    const border = new THREE.Mesh(
      borderGeometry.geometry,
      new THREE.MeshStandardMaterial({ color: 0x191233, roughness: 0.85, metalness: 0.15 })
    );
    border.name = 'test-track-border';
    border.receiveShadow = true;
    this.group.add(border);

    const roadGeometry = ribbon(curve.getPoints(240), ROAD_HALF * 2, 0.08);
    const road = new THREE.Mesh(
      roadGeometry.geometry,
      new THREE.MeshStandardMaterial({ color: 0x0a0a16, roughness: 0.52, metalness: 0.18 })
    );
    road.name = 'test-road';
    road.receiveShadow = true;
    this.group.add(road);

    const dashGeometry = new THREE.CylinderGeometry(0.1, 0.1, 1.3, 8);
    const dashMaterial = new THREE.MeshStandardMaterial({
      color: 0xd8ffff,
      emissive: 0x26d8ff,
      emissiveIntensity: 0.9,
      roughness: 0.35,
      metalness: 0.2
    });
    const length = curve.getLength();
    const startTangent = curve.getTangentAt(0);
    const startYaw = Math.atan2(-startTangent.z, startTangent.x);
    const dashCount = 72;
    for (let i = 0; i < dashCount; i++) {
      const distance = ((i + 0.5) / dashCount) * length;
      const point = curve.getPointAt(distance / length);
      const tangent = curve.getTangentAt(distance / length);
      const dash = new THREE.Mesh(dashGeometry, dashMaterial);
      dash.name = 'test-road-dash';
      dash.position.set(point.x, 0.24, point.z);
      dash.rotation.y = Math.atan2(tangent.x, tangent.z);
      this.group.add(dash);
    }

    const checker = new THREE.Mesh(
      new THREE.BoxGeometry(26, 0.08, 2),
      new THREE.MeshStandardMaterial({ map: makeCheckerTexture(), roughness: 0.55, metalness: 0.15 })
    );
    checker.name = 'test-start-line';
    checker.position.set(this.start.x, 0.16, this.start.z);
    checker.rotation.y = startYaw;
    this.group.add(checker);

    const gate = new THREE.Group();
    gate.name = 'test-start-gate';
    gate.position.set(this.start.x, 0, this.start.z);
    gate.rotation.y = startYaw;
    const legMaterial = new THREE.MeshStandardMaterial({
      color: 0x22e3ff,
      emissive: 0x22e3ff,
      emissiveIntensity: 1.8,
      roughness: 0.35,
      metalness: 0.4
    });
    const legGeometry = new THREE.BoxGeometry(1.2, 8, 1.2);
    for (const z of [-7, 7]) {
      const leg = new THREE.Mesh(legGeometry, legMaterial);
      leg.position.set(0, 4, z);
      leg.castShadow = true;
      gate.add(leg);
    }
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(20, 1.1, 1.2), legMaterial);
    crossbar.position.set(0, 7.6, 0);
    crossbar.castShadow = true;
    gate.add(crossbar);
    this.group.add(gate);

    const coneGeometry = new THREE.CylinderGeometry(0.32, 0.46, 1.9, 8);
    const coneMaterial = new THREE.MeshStandardMaterial({
      color: 0xff5a2a,
      emissive: 0xff2e00,
      emissiveIntensity: 0.85,
      roughness: 0.55,
      metalness: 0.15
    });
    for (let i = 0; i < 64; i++) {
      const distance = ((i + 0.5) / 64) * length;
      const point = curve.getPointAt(distance / length);
      const tangent = curve.getTangentAt(distance / length);
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      const side = i % 2 === 0 ? 1 : -1;
      const offset = ROAD_HALF + 1.6 + (i % 8) * 0.12;
      const cone = new THREE.Mesh(coneGeometry, coneMaterial);
      cone.name = 'test-track-cone';
      cone.position.set(point.x + normal.x * offset * side, 0.95, point.z + normal.z * offset * side);
      cone.castShadow = true;
      this.group.add(cone);
    }

    const edgeMaterial = new THREE.MeshStandardMaterial({
      color: 0x7c5cff,
      emissive: 0x7c5cff,
      emissiveIntensity: 1.1,
      roughness: 0.4
    });
    const edgeGeometry = new THREE.BoxGeometry(0.8, 0.7, 2.4);
    for (const distance of [0, 0.22, 0.46, 0.7, 0.9]) {
      const point = curve.getPointAt(distance);
      const tangent = curve.getTangentAt(distance);
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      const edge = new THREE.Mesh(edgeGeometry, edgeMaterial);
      edge.name = 'test-start-edge';
      edge.position.set(point.x + normal.x * 14.4, 0.35, point.z + normal.z * 14.4);
      edge.rotation.y = Math.atan2(tangent.x, tangent.z);
      this.group.add(edge);
    }

    const vertices = roadGeometry.vertices;
    const indices = roadGeometry.indices;
    this.roadCollider = this.scene.userData.physics.addTrimesh(vertices, indices, {
      friction: 0.95,
      restitution: 0.05
    });
    this.colliders.push(this.roadCollider);

    const groundCollider = this.scene.userData.physics.addCuboid(0, -5, 0, 260, 5, 260, {
      friction: 0.9,
      restitution: 0.1
    });

    this.groundCollider = groundCollider;
    this.colliders.push(groundCollider);

    this.curve = curve;
    this.centerPoints = centerPoints;
    this.roadGeometry = roadGeometry;
    return this;
  }

  sampleHeight(x, z) {
    let best = Infinity;
    for (const point of this.centerPoints) {
      const dx = point.x - x;
      const dz = point.z - z;
      const distance = dx * dx + dz * dz;
      if (distance < best) best = distance;
    }
    if (best > ROAD_HALF * ROAD_HALF) return null;
    return 0.08;
  }

  dispose() {
    this.group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => {
          Object.values(material).forEach((value) => {
            if (value && value.isTexture) value.dispose();
          });
          material.dispose();
        });
      }
    });
    this.scene.remove(this.group);
    this.colliders.forEach((collider) => this.scene.userData.physics.removeCollider(collider));
    this.colliders = [];
  }
}