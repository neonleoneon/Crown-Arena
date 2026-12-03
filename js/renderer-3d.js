// --- REAL 3D WEBGL ARENA RENDERER (Three.js) ---
import { GRID_W, GRID_H, RIVER_Y, BRIDGE_LEFT_X, BRIDGE_RIGHT_X } from './cards.js';
import { buildTower3D, buildBuilding3D, buildTroop3D, buildProjectile3D, getMat } from './models-3d.js';

export class Arena3DRenderer {
    constructor(canvasEl) {
        this.canvas = canvasEl;
        this.ready = false;
        this.width = 400;
        this.height = 700;

        this.renderer = null;
        this.scene = null;
        this.camera = null;
        this.raycaster = null;
        this.groundPlane = null;

        this.waterMesh = null;
        this.torches = [];

        this.towerMeshes = new Map();
        this.unitMeshes = new Map();
        this.projMeshes = new Map();
        this.logMeshes = new Map();
        this.boulderMeshes = new Map();
        this.burrowerMeshes = new Map();

        this.dynamicFxGroup = null;
        this._init();
    }

    _init() {
        const THREE = typeof window !== 'undefined' ? window.THREE : null;
        if (!THREE || !this.canvas) return;
        try {
            this.renderer = new THREE.WebGLRenderer({
                canvas: this.canvas,
                antialias: true,
                alpha: false,
                powerPreference: 'high-performance'
            });
            const gl = this.renderer.getContext();
            const glRendererStr = gl ? String(gl.getParameter(gl.RENDERER) || '') : '';
            this.isSoftwareWebGL = /swiftshader|llvmpipe|software|mesa offscreen/i.test(glRendererStr);

            this.renderer.setPixelRatio(this.isSoftwareWebGL ? 1 : Math.min(window.devicePixelRatio || 1, 2));
            this.renderer.shadowMap.enabled = true;
            this.renderer.shadowMap.type = THREE.PCFShadowMap;
            if (THREE.sRGBEncoding) this.renderer.outputEncoding = THREE.sRGBEncoding;

            window.addEventListener('beforeunload', () => this.dispose(), { once: true });

            this.scene = new THREE.Scene();
            this.scene.background = new THREE.Color(0x1e3a5f);
            this.scene.fog = new THREE.Fog(0x1e3a5f, 44, 78);

            this.camera = new THREE.PerspectiveCamera(42, 400 / 700, 0.5, 130);
            this.raycaster = new THREE.Raycaster();
            this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

            this._setupLighting();
            this._buildArenaEnvironment();

            this.dynamicFxGroup = new THREE.Group();
            this.scene.add(this.dynamicFxGroup);

            this.ready = true;
        } catch (e) {
            console.warn('3D WebGL renderer unavailable, using 2D fallback:', e);
            this.ready = false;
        }
    }

    dispose() {
        try {
            if (this.renderer) {
                this.renderer.dispose();
                this.renderer.forceContextLoss();
            }
        } catch (e) {}
        this.ready = false;
    }

    _setupLighting() {
        const THREE = window.THREE;

        // Warm royal sky + lush grass bounce light
        const hemi = new THREE.HemisphereLight(0xdbeafe, 0x3f6b2c, 0.85);
        this.scene.add(hemi);

        // Golden-hour sunlight casting real-time 3D shadows across the arena!
        const sun = new THREE.DirectionalLight(0xfff6e5, 1.25);
        sun.position.set(22, 34, 24);
        sun.castShadow = true;
        const shadowSize = this.isSoftwareWebGL ? 512 : 1024;
        sun.shadow.mapSize.width = shadowSize;
        sun.shadow.mapSize.height = shadowSize;
        sun.shadow.camera.near = 5;
        sun.shadow.camera.far = 90;
        sun.shadow.camera.left = -18;
        sun.shadow.camera.right = 18;
        sun.shadow.camera.top = 24;
        sun.shadow.camera.bottom = -24;
        sun.shadow.bias = -0.0012;
        sun.target.position.set(GRID_W / 2, 0, GRID_H / 2);
        this.scene.add(sun);
        this.scene.add(sun.target);

        // Cool royal rim light from opposite side for crisp metallic armor highlights
        const rim = new THREE.DirectionalLight(0x60a5fa, 0.35);
        rim.position.set(-10, 18, 4);
        this.scene.add(rim);
    }

    _createArenaGrassTexture() {
        const THREE = window.THREE;
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 1024;
        const ctx = c.getContext('2d');

        const tw = c.width / GRID_W;
        const th = c.height / GRID_H;

        for (let gx = 0; gx < GRID_W; gx++) {
            for (let gy = 0; gy < GRID_H; gy++) {
                const alt = (gx + gy) % 2 === 0;
                ctx.fillStyle = alt ? '#64b044' : '#579f3a';
                ctx.fillRect(gx * tw, gy * th, tw + 0.5, th + 0.5);
            }
        }

        // Cobblestone royal lane paths connecting King, Princesses & Bridges!
        ctx.fillStyle = '#c8b38a';
        const drawPath = (x, y, w, h) => {
            ctx.fillRect(x * tw, y * th, w * tw, h * th);
            ctx.strokeStyle = 'rgba(120, 90, 50, 0.32)';
            ctx.lineWidth = 2;
            ctx.strokeRect(x * tw, y * th, w * tw, h * th);
        };
        drawPath(BRIDGE_LEFT_X - 0.85, 5.5, 1.7, 21.0);
        drawPath(BRIDGE_RIGHT_X - 0.85, 5.5, 1.7, 21.0);
        drawPath(BRIDGE_LEFT_X - 0.85, 25.0, (BRIDGE_RIGHT_X - BRIDGE_LEFT_X) + 1.7, 1.5);
        drawPath(BRIDGE_LEFT_X - 0.85, 5.5, (BRIDGE_RIGHT_X - BRIDGE_LEFT_X) + 1.7, 1.5);
        drawPath(8.15, 2.5, 1.7, 4.0);
        drawPath(8.15, 25.5, 1.7, 4.0);

        const tex = new THREE.CanvasTexture(c);
        if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
        tex.anisotropy = 4;
        return tex;
    }

    _buildArenaEnvironment() {
        const THREE = window.THREE;
        const env = new THREE.Group();
        this.scene.add(env);

        // Outer dark castle courtyard floor
        const outerFloor = new THREE.Mesh(
            new THREE.PlaneGeometry(70, 90),
            getMat(0x274c2a, { roughness: 0.95 })
        );
        outerFloor.rotation.x = -Math.PI / 2;
        outerFloor.position.set(GRID_W / 2, -0.55, GRID_H / 2);
        env.add(outerFloor);

        // Split grass turf into North & South halves so the sunken 3D River sits naturally between them!
        const grassTex = this._createArenaGrassTexture();
        const grassMat = new THREE.MeshStandardMaterial({
            map: grassTex,
            roughness: 0.88,
            metalness: 0.02
        });

        const turf = new THREE.Mesh(new THREE.BoxGeometry(GRID_W, 0.4, GRID_H), grassMat);
        turf.position.set(GRID_W / 2, -0.2, GRID_H / 2);
        turf.receiveShadow = true;
        env.add(turf);

        // Sunken Shimmering 3D River!
        const riverBed = new THREE.Mesh(
            new THREE.BoxGeometry(GRID_W + 0.4, 0.12, 2.2),
            getMat(0x0c4a6e, { roughness: 0.9 })
        );
        riverBed.position.set(GRID_W / 2, -0.02, RIVER_Y);
        env.add(riverBed);

        this.waterMesh = new THREE.Mesh(
            new THREE.BoxGeometry(GRID_W + 0.2, 0.14, 1.92),
            getMat(0x0ea5e9, { roughness: 0.18, metalness: 0.25, emissive: 0x0369a1, emissiveIntensity: 0.25, transparent: true, opacity: 0.88 })
        );
        this.waterMesh.position.set(GRID_W / 2, 0.02, RIVER_Y);
        this.waterMesh.receiveShadow = true;
        env.add(this.waterMesh);

        // Stone riverbanks
        const bankMat = getMat(0x64748b, { roughness: 0.9, flatShading: true });
        for (const zOff of [-1.05, 1.05]) {
            const bank = new THREE.Mesh(new THREE.BoxGeometry(GRID_W + 0.4, 0.22, 0.24), bankMat);
            bank.position.set(GRID_W / 2, 0.05, RIVER_Y + zOff);
            bank.receiveShadow = true;
            env.add(bank);
        }

        // Two Detailed 3D Wooden Arch Bridges!
        const plankMat = getMat(0xb45309, { roughness: 0.82 });
        const railMat = getMat(0x78350f, { roughness: 0.85 });
        for (const bx of [BRIDGE_LEFT_X, BRIDGE_RIGHT_X]) {
            const bridge = new THREE.Group();
            bridge.position.set(bx, 0.12, RIVER_Y);
            for (let p = -3; p <= 3; p++) {
                const plank = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.16, 0.34), plankMat);
                plank.position.set(0, Math.cos(p * 0.32) * 0.12, p * 0.38);
                plank.castShadow = true;
                plank.receiveShadow = true;
                bridge.add(plank);
            }
            // Side rails & timber posts
            for (const sx of [-1.12, 1.12]) {
                const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 2.75), railMat);
                rail.position.set(sx, 0.3, 0);
                rail.castShadow = true;
                bridge.add(rail);
                for (const sz of [-1.15, 0, 1.15]) {
                    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.52, 0.2), railMat);
                    post.position.set(sx, 0.22, sz);
                    post.castShadow = true;
                    bridge.add(post);
                }
            }
            env.add(bridge);
        }

        // Extruded Medieval Stone Perimeter Walls around the Arena
        const wallMat = getMat(0x78716c, { roughness: 0.9, flatShading: true });
        const wallCap = getMat(0xa8a29e, { roughness: 0.85, flatShading: true });
        const addWall = (x, z, w, d, h = 1.1) => {
            const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
            m.position.set(x, h / 2 - 0.1, z);
            m.castShadow = true;
            m.receiveShadow = true;
            env.add(m);
            const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.16, d + 0.12), wallCap);
            cap.position.set(x, h - 0.05, z);
            env.add(cap);
        };
        addWall(-0.55, GRID_H / 2, 0.9, GRID_H + 1.8, 1.15);
        addWall(GRID_W + 0.55, GRID_H / 2, 0.9, GRID_H + 1.8, 1.15);
        addWall(GRID_W / 2, -0.55, GRID_W + 1.8, 0.9, 1.35);
        addWall(GRID_W / 2, GRID_H + 0.55, GRID_W + 1.8, 0.9, 0.85);

        // Corner Castle Pillars + Flickering 3D Glowing Torches!
        this.torches = [];
        for (const [tx, tz] of [[-0.55, -0.55], [GRID_W + 0.55, -0.55], [-0.55, GRID_H + 0.55], [GRID_W + 0.55, GRID_H + 0.55]]) {
            const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 1.4), wallCap);
            pillar.position.set(tx, 1.0, tz);
            pillar.castShadow = true;
            env.add(pillar);
            const flame = new THREE.Mesh(
                new THREE.ConeGeometry(0.32, 0.85, 7),
                getMat(0xfef08a, { emissive: 0xf97316, emissiveIntensity: 1.6 })
            );
            flame.position.set(tx, 2.55, tz);
            env.add(flame);
            this.torches.push(flame);
        }
    }

    resize(width, height) {
        if (!this.ready || width <= 0 || height <= 0) return;
        this.width = width;
        this.height = height;
        this.renderer.setSize(width, height, false);
        const aspect = width / height;
        this.camera.aspect = aspect;

        // Dynamically frame the full 18x32 arena cleanly on both mobile portrait and desktop screens!
        const fovRad = (this.camera.fov * Math.PI) / 180;
        const distForHeight = (GRID_H * 0.54) / Math.tan(fovRad / 2);
        const hFov = 2 * Math.atan(Math.tan(fovRad / 2) * aspect);
        const distForWidth = (GRID_W * 0.62) / Math.tan(hFov / 2);
        const camDist = Math.max(distForHeight, distForWidth, 26);

        const pitchRad = (62 * Math.PI) / 180;
        const lookZ = GRID_H * 0.51;
        this.camera.position.set(
            GRID_W / 2,
            Math.sin(pitchRad) * camDist,
            lookZ + Math.cos(pitchRad) * camDist
        );
        this.camera.lookAt(GRID_W / 2, 0, lookZ);
        this.camera.updateProjectionMatrix();
        this.camera.updateMatrixWorld();
    }

    // Exact 3D raycast from pointer coordinates onto the y=0 arena ground plane!
    screenToGrid(clientX, clientY) {
        if (!this.ready) return null;
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
        this.raycaster.setFromCamera({ x: ndcX, y: ndcY }, this.camera);
        const hit = new window.THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
            return { gx: hit.x, gy: hit.z };
        }
        return null;
    }

    // Project any 3D arena coordinate (gx, gy, heightY) onto 2D overlay canvas pixels!
    projectToScreen(gx, gy, heightY = 0) {
        if (!this.ready) return null;
        const v = new window.THREE.Vector3(gx, heightY, gy);
        v.project(this.camera);
        return {
            x: (v.x * 0.5 + 0.5) * this.width,
            y: (-v.y * 0.5 + 0.5) * this.height
        };
    }

    _syncMap(map, activeItems, getKey, createFn, updateFn) {
        const seen = new Set();
        for (const item of activeItems) {
            const key = getKey(item);
            seen.add(key);
            let mesh = map.get(key);
            if (!mesh) {
                mesh = createFn(item);
                this.scene.add(mesh);
                map.set(key, mesh);
            }
            updateFn(mesh, item);
        }
        for (const [key, mesh] of map.entries()) {
            if (!seen.has(key)) {
                this.scene.remove(mesh);
                map.delete(key);
            }
        }
    }

    render(game) {
        if (!this.ready) return;
        const THREE = window.THREE;
        const nowSec = performance.now() / 1000;

        // Animate shimmering water & flickering corner torches
        if (this.waterMesh) {
            this.waterMesh.position.y = 0.02 + Math.sin(nowSec * 3.0) * 0.025;
        }
        for (let i = 0; i < this.torches.length; i++) {
            const fl = this.torches[i];
            const s = 0.88 + Math.sin(nowSec * 14 + i * 1.7) * 0.16;
            fl.scale.set(s, 0.92 + Math.cos(nowSec * 17 + i) * 0.18, s);
        }

        // 1. Sync 6 Royal Towers
        this._syncMap(
            this.towerMeshes,
            game.towers,
            t => t.id,
            t => buildTower3D(t),
            (mesh, t) => {
                mesh.position.set(t.gx, 0, t.gy);
                mesh.userData.aliveGroup.visible = !t.destroyed;
                mesh.userData.ruinGroup.visible = Boolean(t.destroyed);
                if (mesh.userData.kingCannon) {
                    mesh.userData.kingCannon.visible = Boolean(t.active);
                }
                if (mesh.userData.iceBlock) {
                    mesh.userData.iceBlock.visible = t.freezeTimer > 0 && !t.destroyed;
                }
                if (!t.destroyed && t.lockedTarget && mesh.userData.turret) {
                    const ang = Math.atan2(t.lockedTarget.gx - t.gx, t.lockedTarget.gy - t.gy);
                    mesh.userData.turret.rotation.y = ang;
                }
            }
        );

        // 2. Sync All Units & Buildings with Articulated 3D Animations!
        this._syncMap(
            this.unitMeshes,
            game.units,
            u => u.uid,
            u => (u.def.type === 'building' ? buildBuilding3D(u) : buildTroop3D(u)),
            (mesh, u) => {
                const isBuilding = u.def.type === 'building';
                // Compute 3D elevation (flying units hover high, Mega Knight leaps in a real 3D parabolic arc!)
                let yPos = 0;
                if (u.def.flying) {
                    yPos = 2.0 + Math.sin(nowSec * 5 + u.gx) * 0.18;
                } else if (u.isJumping) {
                    yPos = Math.sin(u.jumpProgress * Math.PI) * 3.8;
                }
                mesh.position.set(u.gx, yPos, u.gy);

                // Keep ground selection ring glued to y=0 even for flying/jumping units!
                if (mesh.userData.baseRing) {
                    mesh.userData.baseRing.position.y = 0.04 - yPos;
                }
                if (mesh.userData.chargeAura) {
                    mesh.userData.chargeAura.position.y = 0.07 - yPos;
                    mesh.userData.chargeAura.visible = Boolean(u.isCharged);
                }
                if (mesh.userData.iceBlock) {
                    mesh.userData.iceBlock.visible = u.freezeTimer > 0;
                }
                if (mesh.userData.shieldMesh) {
                    mesh.userData.shieldMesh.visible = Boolean(u.shieldHp && u.shieldHp > 0);
                }

                // Hidden Tesla smoothly sinks underground when idle!
                if (mesh.userData.teslaSpire) {
                    const targetY = u.isHidden ? -1.45 : 0;
                    mesh.userData.teslaSpire.position.y += (targetY - mesh.userData.teslaSpire.position.y) * 0.25;
                }
                if (mesh.userData.infernoEye) {
                    mesh.userData.infernoEye.rotation.y = nowSec * 5;
                    const sc = u.beamTime >= 4 ? 1.32 : (u.beamTime >= 2 ? 1.15 : 1.0);
                    mesh.userData.infernoEye.scale.setScalar(sc);
                }

                // Orientation toward lockedTarget or forward march direction
                const defaultYaw = u.team === 'player' ? Math.PI : 0;
                let yaw = defaultYaw;
                if (u.lockedTarget) {
                    yaw = Math.atan2(u.lockedTarget.gx - u.gx, u.lockedTarget.gy - u.gy);
                }

                if (isBuilding && mesh.userData.turret) {
                    mesh.userData.turret.rotation.y = yaw;
                } else if (mesh.userData.body) {
                    const body = mesh.userData.body;
                    const isAttacking = u.cooldown > (u.def.hitSpeed * 0.65);
                    if (u.def.id === 'valkyrie' && isAttacking) {
                        body.rotation.y = nowSec * 22;
                    } else {
                        body.rotation.y = yaw;
                    }

                    // Walk bob & limb swing animation
                    const phase = nowSec * (u.isCharged ? 16 : 10) + u.gx * 0.7;
                    const moving = u.deployTimer <= 0 && u.freezeTimer <= 0 && u.stunTimer <= 0;
                    body.position.y = moving && !u.def.flying ? Math.abs(Math.sin(phase)) * 0.14 : 0;

                    if (mesh.userData.leftLeg && mesh.userData.rightLeg) {
                        const legAng = moving ? Math.sin(phase) * 0.55 : 0;
                        mesh.userData.leftLeg.rotation.x = legAng;
                        mesh.userData.rightLeg.rotation.x = -legAng;
                    }
                    if (mesh.userData.rightArm) {
                        mesh.userData.rightArm.rotation.x = isAttacking ? -1.15 : (moving ? -Math.sin(phase) * 0.35 : 0);
                    }
                    if (mesh.userData.leftArm) {
                        mesh.userData.leftArm.rotation.x = moving ? Math.sin(phase) * 0.35 : 0;
                    }
                    if (mesh.userData.wings) {
                        const flap = Math.sin(nowSec * 16 + u.gx) * 0.55;
                        mesh.userData.wings[0].rotation.z = flap;
                        mesh.userData.wings[1].rotation.z = -flap;
                    }
                }
            }
        );

        // 3. Sync All 3D Projectiles with Parabolic Arcs!
        let pIdx = 0;
        this._syncMap(
            this.projMeshes,
            game.projectiles,
            p => {
                if (!p._pid) p._pid = 'p_' + (++pIdx) + '_' + Math.random().toString(36).slice(2, 6);
                return p._pid;
            },
            p => buildProjectile3D(p),
            (mesh, p) => {
                const tx = p.targetUnit ? p.targetUnit.gx : (p.tx ?? p.x);
                const ty = p.targetUnit ? p.targetUnit.gy : (p.ty ?? p.y);
                let arcY = 1.15;
                if (p.sx !== undefined && p.sy !== undefined) {
                    const totalD = Math.max(0.1, Math.hypot(tx - p.sx, ty - p.sy));
                    const curD = Math.hypot(p.x - p.sx, p.y - p.sy);
                    const prog = Math.max(0, Math.min(1, curD / totalD));
                    const peak = (p.kind === 'fireball' || p.kind === 'barrel') ? 5.2
                        : (p.style === 'mortar_shell' || p.style === 'bomb' ? 4.2 : 1.4);
                    arcY = 0.8 + Math.sin(prog * Math.PI) * peak;
                }
                mesh.position.set(p.x, arcY, p.y);

                if (p.kind === 'boomerang' || p.style === 'bola') {
                    mesh.rotation.y = nowSec * 20;
                } else if (p.kind === 'barrel') {
                    mesh.rotation.x = nowSec * 12;
                } else {
                    const ang = Math.atan2(tx - p.x, ty - p.y);
                    mesh.rotation.y = ang;
                }
            }
        );

        // 4. Sync Rolling 3D Logs!
        this._syncMap(
            this.logMeshes,
            game.logs,
            lg => {
                if (!lg._lid) lg._lid = 'lg_' + Math.random().toString(36).slice(2, 7);
                return lg._lid;
            },
            lg => {
                const g = new THREE.Group();
                const cyl = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.42, 0.42, lg.width || 3.9, 12),
                    getMat(0x78350f, { roughness: 0.85 })
                );
                cyl.rotation.z = Math.PI / 2;
                cyl.castShadow = true;
                g.add(cyl);
                // Iron spikes along the log!
                const spikeMat = getMat(0xcbd5e1, { metalness: 0.85, roughness: 0.25 });
                for (let s = -1.4; s <= 1.4; s += 0.7) {
                    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 5), spikeMat);
                    sp.position.set(s, 0.48, 0);
                    g.add(sp);
                }
                return g;
            },
            (mesh, lg) => {
                mesh.position.set(lg.gx, 0.44, lg.gy);
                mesh.rotation.x = nowSec * 10 * lg.dir;
            }
        );

        // 5. Sync Rolling 3D Bowler Boulders!
        this._syncMap(
            this.boulderMeshes,
            game.boulders,
            bd => {
                if (!bd._bid) bd._bid = 'bd_' + Math.random().toString(36).slice(2, 7);
                return bd._bid;
            },
            () => {
                const m = new THREE.Mesh(
                    new THREE.DodecahedronGeometry(0.58, 0),
                    getMat(0x64748b, { roughness: 0.9, flatShading: true })
                );
                m.castShadow = true;
                return m;
            },
            (mesh, bd) => {
                mesh.position.set(bd.gx, 0.58, bd.gy);
                mesh.rotation.x = bd.spin || 0;
                mesh.rotation.z = (bd.spin || 0) * 0.4;
            }
        );

        // 6. Sync Miner Underground Burrowers (3D Dirt Mound!)
        this._syncMap(
            this.burrowerMeshes,
            game.burrowers,
            b => {
                if (!b._mid) b._mid = 'm_' + Math.random().toString(36).slice(2, 7);
                return b._mid;
            },
            () => new THREE.Mesh(
                new THREE.DodecahedronGeometry(0.55, 0),
                getMat(0x78350f, { roughness: 0.95, flatShading: true })
            ),
            (mesh, b) => {
                mesh.position.set(b.x, 0.25, b.y);
                mesh.rotation.y = nowSec * 8;
            }
        );

        // 7. Rebuild Transient 3D VFX (Beams, Spell Zones, Explosions, Lightning Bolts)
        while (this.dynamicFxGroup.children.length > 0) {
            const ch = this.dynamicFxGroup.children[0];
            this.dynamicFxGroup.remove(ch);
            if (ch.geometry && ch.userData && ch.userData.disposeGeo) ch.geometry.dispose();
        }

        // 7a. 3D Inferno Heat Beams
        for (const bm of game.beams) {
            const start = new THREE.Vector3(bm.sx, 2.0, bm.sy);
            const end = new THREE.Vector3(bm.tx, 1.0, bm.ty);
            const dist = start.distanceTo(end);
            if (dist > 0.05) {
                const rad = bm.stage === 3 ? 0.22 : (bm.stage === 2 ? 0.14 : 0.08);
                const geo = new THREE.CylinderGeometry(rad, rad * 1.2, dist, 8);
                const col = bm.stage === 3 ? 0xef4444 : 0xf97316;
                const mesh = new THREE.Mesh(geo, getMat(0xfef08a, { emissive: col, emissiveIntensity: 1.8, transparent: true, opacity: 0.9 }));
                mesh.userData.disposeGeo = true;
                mesh.position.copy(start).add(end).multiplyScalar(0.5);
                mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
                this.dynamicFxGroup.add(mesh);
            }
        }

        // 7b. 3D Spell Zones (Rage, Poison, Graveyard, Freeze, Tornado)
        const addZoneRing = (gx, gy, r, col, opacity = 0.28) => {
            const geo = new THREE.CircleGeometry(r, 28);
            const m = new THREE.Mesh(geo, getMat(col, { emissive: col, emissiveIntensity: 0.55, transparent: true, opacity }));
            m.userData.disposeGeo = true;
            m.rotation.x = -Math.PI / 2;
            m.position.set(gx, 0.06, gy);
            this.dynamicFxGroup.add(m);
        };
        for (const rz of game.rageZones) addZoneRing(rz.gx, rz.gy, rz.radius, 0xd946ef, 0.26);
        for (const pz of game.poisonZones) addZoneRing(pz.gx, pz.gy, pz.radius, 0xa855f7, 0.3);
        for (const gyz of game.graveyards) addZoneRing(gyz.gx, gyz.gy, gyz.radius, 0x6b21a8, 0.26);
        for (const fz of (game.freezeZones || [])) {
            addZoneRing(fz.gx, fz.gy, fz.radius, 0x7dd3fc, 0.32);
        }
        for (const tz of (game.tornadoZones || [])) {
            // Swirling 3D Tornado Funnel!
            const funnelGeo = new THREE.CylinderGeometry(tz.radius * 0.72, 0.55, 3.2, 16, 1, true);
            const funnel = new THREE.Mesh(funnelGeo, getMat(0x2dd4bf, { emissive: 0x14b8a6, emissiveIntensity: 0.7, transparent: true, opacity: 0.34 }));
            funnel.userData.disposeGeo = true;
            funnel.position.set(tz.gx, 1.65, tz.gy);
            funnel.rotation.y = tz.spin || 0;
            this.dynamicFxGroup.add(funnel);
        }

        // 7c. 3D Explosions, Rings, Skybolts & Chain Bolts
        for (const ef of game.effects) {
            if (ef.type === 'explosion') {
                const rad = Math.max(0.15, ef.radius);
                const geo = new THREE.SphereGeometry(rad, 12, 10);
                const m = new THREE.Mesh(geo, getMat(ef.color || 0xf97316, { emissive: ef.color || 0xf97316, emissiveIntensity: 1.4, transparent: true, opacity: Math.min(0.75, ef.alpha * 0.75) }));
                m.userData.disposeGeo = true;
                m.position.set(ef.gx, 0.45, ef.gy);
                this.dynamicFxGroup.add(m);
            } else if (ef.type === 'skybolt') {
                const geo = new THREE.CylinderGeometry(0.18, 0.26, 11, 6);
                const m = new THREE.Mesh(geo, getMat(0xe0f2fe, { emissive: 0x38bdf8, emissiveIntensity: 2.0, transparent: true, opacity: ef.alpha }));
                m.userData.disposeGeo = true;
                m.position.set(ef.gx, 5.5, ef.gy);
                this.dynamicFxGroup.add(m);
            } else if (ef.type === 'chain_bolt') {
                const start = new THREE.Vector3(ef.sx, 1.4, ef.sy);
                const end = new THREE.Vector3(ef.tx, 1.1, ef.ty);
                const dist = start.distanceTo(end);
                if (dist > 0.05) {
                    const geo = new THREE.CylinderGeometry(0.09, 0.09, dist, 6);
                    const m = new THREE.Mesh(geo, getMat(0xe0f2fe, { emissive: 0x38bdf8, emissiveIntensity: 2.0, transparent: true, opacity: ef.alpha }));
                    m.userData.disposeGeo = true;
                    meshPosAlign(m, start, end);
                    this.dynamicFxGroup.add(m);
                }
            }
        }

        this.renderer.render(this.scene, this.camera);
    }
}

function meshPosAlign(mesh, start, end) {
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new window.THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
}
