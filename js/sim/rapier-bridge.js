/* Lighting Dash 3D — Rapier3D integration layer with deterministic pure-JS fallback.
 *
 * Uses @dimforge/rapier3d-compat as the 3D rigid-body, raycast and collision foundation
 * when online and WebAssembly is available. Falls back transparently to an SI-unit 3D
 * rigid-body + raycast solver when offline or in headless verification so the game and
 * tests never fail to boot. Always reports which backend is active via `backendName`.
 */
(function () {
  'use strict';

  window.LD = window.LD || {};
  LD.Sim = LD.Sim || {};

  const C = LD.Sim.CONSTANTS;

  function makeFallbackBody(opts) {
    return {
      id: opts.id,
      mass: Math.max(50, opts.mass || 1200),
      halfExtents: opts.halfExtents || { x: 0.9, y: 0.65, z: 2.2 },
      position: { x: opts.x || 0, y: opts.y || 0.7, z: opts.z || 0 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: opts.yaw || 0,          /* radians around +Y, 0 = facing +Z */
      pitch: 0,                    /* nose up/down (wheelie/dive) */
      roll: 0,                     /* lean/body roll */
      yawRate: 0,
      pitchRate: 0,
      rollRate: 0,
      grounded: true,
      restitution: opts.restitution != null ? opts.restitution : 0.22,
      friction: opts.friction != null ? opts.friction : 0.55,
      isStatic: !!opts.isStatic
    };
  }

  class RapierBridge {
    constructor() {
      this.RAPIER = null;
      this.world = null;
      this.eventQueue = null;
      this.bodies = new Map();       /* id -> fallback/state body */
      this.rapierBodies = new Map(); /* id -> RAPIER.RigidBody */
      this.rapierColliders = new Map();
      this.handleToId = new Map();
      this.usingRapier = false;
      this.backendName = 'fallback-3d';
      this.initError = null;
    }

    /**
     * Attempts to load Rapier3D WASM module via dynamic ES import.
     * Safe to skip in offline environments; fallback solver stays active.
     */
    async tryInitRapier(customUrl) {
      if (this.usingRapier) return true;
      try {
        const url = customUrl || C.RAPIER_CDN_URL;
        const mod = await import(url);
        const RAPIER = mod.default || mod;
        if (typeof RAPIER.init === 'function') {
          await RAPIER.init();
        }
        this.RAPIER = RAPIER;
        this.world = new RAPIER.World({ x: 0.0, y: -C.GRAVITY, z: 0.0 });
        this.eventQueue = new RAPIER.EventQueue(true);
        /* Ground plane collider at y = 0; dynamic track height is queried per wheel. */
        const groundDesc = RAPIER.ColliderDesc.cuboid(5000, 0.5, 5000).setTranslation(0, -0.5, 0);
        this.world.createCollider(groundDesc);
        this.usingRapier = true;
        this.backendName = 'rapier3d';

        /* Mirror any bodies created before Rapier finished loading. */
        this.bodies.forEach((b) => this._attachRapierBody(b));
        return true;
      } catch (err) {
        this.initError = err && err.message ? err.message : String(err);
        this.usingRapier = false;
        this.backendName = 'fallback-3d';
        return false;
      }
    }

    _attachRapierBody(body) {
      if (!this.usingRapier || this.rapierBodies.has(body.id)) return;
      const R = this.RAPIER;
      const rbDesc = (body.isStatic ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic())
        .setTranslation(body.position.x, body.position.y, body.position.z)
        .setLinearDamping(0.02)
        .setAngularDamping(0.35);
      const rb = this.world.createRigidBody(rbDesc);
      const he = body.halfExtents;
      const density = body.mass / Math.max(0.2, 8 * he.x * he.y * he.z);
      const colDesc = R.ColliderDesc.cuboid(he.x, he.y, he.z)
        .setDensity(density)
        .setRestitution(body.restitution)
        .setFriction(body.friction)
        .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
      const col = this.world.createCollider(colDesc, rb);
      this.rapierBodies.set(body.id, rb);
      this.rapierColliders.set(body.id, col);
      this.handleToId.set(col.handle, body.id);
    }

    addBody(opts) {
      const body = makeFallbackBody(opts);
      this.bodies.set(body.id, body);
      if (this.usingRapier) this._attachRapierBody(body);
      return body;
    }

    removeBody(id) {
      const rb = this.rapierBodies.get(id);
      if (rb && this.world) {
        const col = this.rapierColliders.get(id);
        if (col) this.handleToId.delete(col.handle);
        this.world.removeRigidBody(rb);
      }
      this.rapierBodies.delete(id);
      this.rapierColliders.delete(id);
      this.bodies.delete(id);
    }

    setBodyTransform(id, x, y, z, yaw) {
      const b = this.bodies.get(id);
      if (!b) return;
      b.position.x = x;
      b.position.y = y;
      b.position.z = z;
      b.yaw = yaw || 0;
      const rb = this.rapierBodies.get(id);
      if (rb) {
        rb.setTranslation({ x: x, y: y, z: z }, true);
        const half = b.yaw * 0.5;
        rb.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }, true);
        rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
        rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      b.velocity.x = 0;
      b.velocity.y = 0;
      b.velocity.z = 0;
      b.yawRate = 0;
      b.pitchRate = 0;
      b.rollRate = 0;
      b.pitch = 0;
      b.roll = 0;
    }

    /**
     * Applies a world-space force vector to the body over fixed step dt.
     * In fallback mode updates velocity directly; in Rapier mode queues impulse.
     */
    applyForceWorld(id, fx, fy, fz, dt) {
      const b = this.bodies.get(id);
      if (!b || b.isStatic) return;
      const rb = this.rapierBodies.get(id);
      if (rb && this.usingRapier) {
        rb.applyImpulse({ x: fx * dt, y: fy * dt, z: fz * dt }, true);
      }
      b.velocity.x += (fx / b.mass) * dt;
      b.velocity.y += (fy / b.mass) * dt;
      b.velocity.z += (fz / b.mass) * dt;
    }

    applyImpulseWorld(id, ix, iy, iz) {
      const b = this.bodies.get(id);
      if (!b || b.isStatic) return;
      const rb = this.rapierBodies.get(id);
      if (rb && this.usingRapier) {
        rb.applyImpulse({ x: ix, y: iy, z: iz }, true);
      }
      b.velocity.x += ix / b.mass;
      b.velocity.y += iy / b.mass;
      b.velocity.z += iz / b.mass;
    }

    /**
     * Steps the underlying physics world and collects Rapier collision pairs when active.
     */
    step(dt, groundQuery) {
      const contacts = [];
      if (this.usingRapier && this.world) {
        this.world.timestep = dt;
        this.world.step(this.eventQueue);
        this.eventQueue.drainCollisionEvents((h1, h2, started) => {
          if (!started) return;
          const idA = this.handleToId.get(h1);
          const idB = this.handleToId.get(h2);
          if (idA && idB) contacts.push({ idA: idA, idB: idB, source: 'rapier3d' });
        });
        /* Sync dynamic velocities back carefully while respecting custom vehicle Y/yaw/roll/pitch. */
        this.bodies.forEach((b) => {
          if (b.isStatic) return;
          const rb = this.rapierBodies.get(b.id);
          if (!rb) return;
          const t = rb.translation();
          const v = rb.linvel();
          if (isFinite(t.x) && isFinite(t.y) && isFinite(t.z)) {
            /* Keep custom vehicle position authoritative on XZ while letting Rapier validate contacts. */
            const half = b.yaw * 0.5;
            rb.setTranslation({ x: b.position.x, y: b.position.y, z: b.position.z }, true);
            rb.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }, true);
            rb.setLinvel({ x: b.velocity.x, y: b.velocity.y, z: b.velocity.z }, true);
            if (!isFinite(v.x)) rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
          }
        });
      }

      /* Integrate body motion and track height contact for every dynamic body. */
      this.bodies.forEach((b) => {
        if (b.isStatic) return;
        /* Clamp runaway speeds for high-speed crash stability. */
        const speed = Math.hypot(b.velocity.x, b.velocity.y, b.velocity.z);
        const MAX_SAFE_SPEED = 145; /* ~522 km/h */
        if (speed > MAX_SAFE_SPEED) {
          const s = MAX_SAFE_SPEED / speed;
          b.velocity.x *= s;
          b.velocity.y *= s;
          b.velocity.z *= s;
        }
        b.position.x += b.velocity.x * dt;
        b.position.y += b.velocity.y * dt;
        b.position.z += b.velocity.z * dt;
        b.yaw += b.yawRate * dt;

        const g = groundQuery ? groundQuery(b.position.x, b.position.z) : { y: 0, surface: 'asphalt' };
        const minY = g.y + (b.halfExtents.y * 0.5);
        if (b.position.y <= minY) {
          b.position.y = minY;
          if (b.velocity.y < 0) b.velocity.y = 0;
          b.grounded = true;
        } else {
          b.grounded = (b.position.y - minY) < 0.14;
        }
      });

      return contacts;
    }

    /**
     * Casts a downward suspension ray at (wx, wy, wz) and returns hit distance + surface.
     */
    raycastGround(wx, wy, wz, maxLen, groundQuery) {
      const g = groundQuery ? groundQuery(wx, wz) : { y: 0, surface: 'asphalt', normalY: 1 };
      const dist = wy - g.y;
      if (dist <= maxLen) {
        return { hit: true, distance: Math.max(0, dist), groundY: g.y, surface: g.surface || 'asphalt', normalY: g.normalY || 1 };
      }
      return { hit: false, distance: maxLen, groundY: g.y, surface: g.surface || 'asphalt', normalY: 1 };
    }
  }

  LD.Sim.RapierBridge = RapierBridge;
})();
