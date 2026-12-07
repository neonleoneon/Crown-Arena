// --- REAL 3D WEBGL ARENA RENDERER (Three.js) ---
import { GRID_W, GRID_H, RIVER_Y, BRIDGE_LEFT_X, BRIDGE_RIGHT_X } from './cards.js';
import { buildTower3D, buildBuilding3D, buildTroop3D, buildProjectile3D, getMat, parseHexColor } from './models-3d.js';

// --- 6 UNIQUE 3D ARENA THEMES (Arenas 1–6) ---
export const ARENA_THEMES = {
    1: {
        id: 1,
        name: 'Koboldstadion',
        skyColor: 0x111f36,
        fogColor: 0x111f36,
        hemiSky: 0xa8c5e8,
        hemiGround: 0x1b3016,
        sunColor: 0xffe8c6,
        rimColor: 0x4f86c6,
        outerFloor: 0x1b331d,
        grassA: '#417b2f',
        grassB: '#386d28',
        pathColor: '#9c8660',
        pathLine: 'rgba(65, 48, 28, 0.35)',
        riverBed: 0x082f49,
        waterColor: 0x0284c7,
        waterEmissive: 0x075985,
        waterEmissiveIntensity: 0.22,
        river2d: ['#0284c7', '#38bdf8', '#0369a1'],
        bankColor: 0x64748b,
        plankColor: 0x92400e,
        railColor: 0x5c2808,
        bridge2d: '#92400e',
        wallColor: 0x64748b,
        wallCap: 0x94a3b8,
        flameColor: 0xfef08a,
        flameEmissive: 0xf97316,
        propType: 'torches'
    },
    2: {
        id: 2,
        name: 'Knochengrube',
        skyColor: 0x2b1d12,
        fogColor: 0x2b1d12,
        hemiSky: 0xfde68a,
        hemiGround: 0x451a03,
        sunColor: 0xffedd5,
        rimColor: 0xd97706,
        outerFloor: 0x4a321d,
        grassA: '#c29b61',
        grassB: '#b0884f',
        pathColor: '#dfd3bc',
        pathLine: 'rgba(92, 69, 41, 0.36)',
        riverBed: 0x3b2314,
        waterColor: 0x0d9488,
        waterEmissive: 0x115e59,
        waterEmissiveIntensity: 0.26,
        river2d: ['#0f766e', '#2dd4bf', '#115e59'],
        bankColor: 0xa89274,
        plankColor: 0xd6cfc2,
        railColor: 0x8c7b65,
        bridge2d: '#b8a890',
        wallColor: 0x8b6b4a,
        wallCap: 0xd6cbb8,
        flameColor: 0xfef3c7,
        flameEmissive: 0xea580c,
        propType: 'bones'
    },
    3: {
        id: 3,
        name: 'Barbarenschüssel',
        skyColor: 0x1f2419,
        fogColor: 0x1f2419,
        hemiSky: 0xfef08a,
        hemiGround: 0x2a3614,
        sunColor: 0xffe4b5,
        rimColor: 0xf59e0b,
        outerFloor: 0x2e2a1b,
        grassA: '#6c8a30',
        grassB: '#5c7826',
        pathColor: '#b59457',
        pathLine: 'rgba(72, 52, 20, 0.38)',
        riverBed: 0x0c4a6e,
        waterColor: 0x0369a1,
        waterEmissive: 0x0284c7,
        waterEmissiveIntensity: 0.24,
        river2d: ['#0369a1', '#38bdf8', '#075985'],
        bankColor: 0x92704a,
        plankColor: 0xb45309,
        railColor: 0x78350f,
        bridge2d: '#b45309',
        wallColor: 0x856845,
        wallCap: 0xd4a359,
        flameColor: 0xfde047,
        flameEmissive: 0xdc2626,
        propType: 'banners'
    },
    4: {
        id: 4,
        name: 'P.E.K.K.A-Spielplatz',
        skyColor: 0x1c0b12,
        fogColor: 0x1c0b12,
        hemiSky: 0xfb923c,
        hemiGround: 0x2b0a0a,
        sunColor: 0xffba85,
        rimColor: 0xef4444,
        outerFloor: 0x1f1116,
        grassA: '#3d2c33',
        grassB: '#302128',
        pathColor: '#5c4b51',
        pathLine: 'rgba(249, 115, 22, 0.25)',
        riverBed: 0x7c2d12,
        waterColor: 0xea580c,
        waterEmissive: 0xf97316,
        waterEmissiveIntensity: 1.35,
        river2d: ['#dc2626', '#fb923c', '#b91c1c'],
        bankColor: 0x292524,
        plankColor: 0x44403c,
        railColor: 0x1c1917,
        bridge2d: '#57534e',
        wallColor: 0x27272a,
        wallCap: 0x52525b,
        flameColor: 0xfef08a,
        flameEmissive: 0xef4444,
        propType: 'lava'
    },
    5: {
        id: 5,
        name: 'Zaubertal',
        skyColor: 0x150e2e,
        fogColor: 0x150e2e,
        hemiSky: 0xd8b4fe,
        hemiGround: 0x1e1b4b,
        sunColor: 0xe9d5ff,
        rimColor: 0xa855f7,
        outerFloor: 0x1c1638,
        grassA: '#3b3970',
        grassB: '#302e5e',
        pathColor: '#7a73a8',
        pathLine: 'rgba(216, 180, 254, 0.28)',
        riverBed: 0x3b0764,
        waterColor: 0x9333ea,
        waterEmissive: 0xc084fc,
        waterEmissiveIntensity: 0.95,
        river2d: ['#7e22ce', '#c084fc', '#6b21a8'],
        bankColor: 0x4c1d95,
        plankColor: 0x6d28d9,
        railColor: 0x3b0764,
        bridge2d: '#6d28d9',
        wallColor: 0x3730a3,
        wallCap: 0x818cf8,
        flameColor: 0xf5d0fe,
        flameEmissive: 0xc026d3,
        propType: 'crystals'
    },
    6: {
        id: 6,
        name: 'Königliche Arena',
        skyColor: 0x0f1f3d,
        fogColor: 0x0f1f3d,
        hemiSky: 0xe0f2fe,
        hemiGround: 0x143324,
        sunColor: 0xfff7ed,
        rimColor: 0xfbbf24,
        outerFloor: 0x162d22,
        grassA: '#2f7d4f',
        grassB: '#266b43',
        pathColor: '#e2e8f0',
        pathLine: 'rgba(217, 119, 6, 0.42)',
        riverBed: 0x0c4a6e,
        waterColor: 0x0ea5e9,
        waterEmissive: 0x38bdf8,
        waterEmissiveIntensity: 0.35,
        river2d: ['#0284c7', '#7dd3fc', '#0369a1'],
        bankColor: 0xcbd5e1,
        plankColor: 0xd97706,
        railColor: 0xfbbf24,
        bridge2d: '#d97706',
        wallColor: 0xcbd5e1,
        wallCap: 0xfbbf24,
        flameColor: 0xbae6fd,
        flameEmissive: 0x38bdf8,
        propType: 'royal'
    }
};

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

        this.arenaEnvGroup = null;
        this.arenaGrassTex = null;
        this.activeArenaTheme = null;
        this.hemiLight = null;
        this.sunLight = null;
        this.rimLight = null;
        this.waterMesh = null;
        this.torches = [];
        this.floatingProps = [];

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
            if (THREE.ACESFilmicToneMapping) {
                this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
                this.renderer.toneMappingExposure = 0.84;
            }

            window.addEventListener('beforeunload', () => this.dispose(), { once: true });

            this.scene = new THREE.Scene();
            this.scene.background = new THREE.Color(0x111f36);
            this.scene.fog = new THREE.Fog(0x111f36, 46, 82);

            this.camera = new THREE.PerspectiveCamera(42, 400 / 700, 0.5, 130);
            this.raycaster = new THREE.Raycaster();
            this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

            this._setupLighting();
            this.setArenaTheme(1);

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
            if (this.arenaGrassTex) this.arenaGrassTex.dispose();
            if (this.renderer) {
                this.renderer.dispose();
                this.renderer.forceContextLoss();
            }
        } catch (e) {}
        this.ready = false;
    }

    _setupLighting() {
        const THREE = window.THREE;

        this.hemiLight = new THREE.HemisphereLight(0xa8c5e8, 0x1b3016, 0.48);
        this.scene.add(this.hemiLight);

        const sun = new THREE.DirectionalLight(0xffe8c6, 0.88);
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
        this.sunLight = sun;

        this.rimLight = new THREE.DirectionalLight(0x4f86c6, 0.24);
        this.rimLight.position.set(-10, 18, 4);
        this.scene.add(this.rimLight);
    }

    setArenaTheme(arenaNum) {
        const num = Math.min(6, Math.max(1, Number(arenaNum) || 1));
        if (this.activeArenaTheme === num && this.arenaEnvGroup) return;
        this.activeArenaTheme = num;
        const theme = ARENA_THEMES[num] || ARENA_THEMES[1];
        const THREE = window.THREE;
        if (!THREE || !this.scene) return;

        // Update sky, fog & lighting tints
        this.scene.background = new THREE.Color(theme.skyColor);
        this.scene.fog = new THREE.Fog(theme.fogColor, 46, 82);
        if (this.hemiLight) {
            this.hemiLight.color.setHex(theme.hemiSky);
            this.hemiLight.groundColor.setHex(theme.hemiGround);
        }
        if (this.sunLight) this.sunLight.color.setHex(theme.sunColor);
        if (this.rimLight) this.rimLight.color.setHex(theme.rimColor);

        if (this.arenaEnvGroup) {
            this.scene.remove(this.arenaEnvGroup);
            this.arenaEnvGroup = null;
        }
        if (this.arenaGrassTex) {
            try { this.arenaGrassTex.dispose(); } catch (e) {}
            this.arenaGrassTex = null;
        }

        this._buildArenaEnvironment(theme);
    }

    _createArenaGrassTexture(theme) {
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
                ctx.fillStyle = alt ? theme.grassA : theme.grassB;
                ctx.fillRect(gx * tw, gy * th, tw + 0.5, th + 0.5);
                ctx.fillStyle = alt ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
                ctx.fillRect(gx * tw + 4, gy * th + 6, 4, 2);
                ctx.fillRect(gx * tw + tw * 0.55, gy * th + th * 0.6, 5, 2);
            }
        }

        const drawPath = (x, y, w, h) => {
            const px = x * tw, py = y * th, pw = w * tw, ph = h * th;
            ctx.fillStyle = theme.pathColor;
            ctx.fillRect(px, py, pw, ph);
            ctx.strokeStyle = theme.pathLine;
            ctx.lineWidth = 1.5;
            for (let sy = py; sy < py + ph; sy += 16) {
                ctx.beginPath();
                ctx.moveTo(px, sy);
                ctx.lineTo(px + pw, sy);
                ctx.stroke();
            }
            ctx.strokeStyle = theme.pathLine;
            ctx.lineWidth = 2;
            ctx.strokeRect(px, py, pw, ph);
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
        this.arenaGrassTex = tex;
        return tex;
    }

    _buildArenaEnvironment(theme = ARENA_THEMES[1]) {
        const THREE = window.THREE;
        const env = new THREE.Group();
        this.arenaEnvGroup = env;
        this.scene.add(env);

        // Outer themed courtyard floor
        const outerFloor = new THREE.Mesh(
            new THREE.PlaneGeometry(70, 90),
            getMat(theme.outerFloor, { roughness: 0.96 })
        );
        outerFloor.rotation.x = -Math.PI / 2;
        outerFloor.position.set(GRID_W / 2, -0.55, GRID_H / 2);
        env.add(outerFloor);

        // Textured arena floor & lane paths
        const grassTex = this._createArenaGrassTexture(theme);
        const grassMat = new THREE.MeshStandardMaterial({
            map: grassTex,
            roughness: 0.92,
            metalness: 0.02
        });

        const turf = new THREE.Mesh(new THREE.BoxGeometry(GRID_W, 0.4, GRID_H), grassMat);
        turf.position.set(GRID_W / 2, -0.2, GRID_H / 2);
        turf.receiveShadow = true;
        env.add(turf);

        // Sunken Deep Shimmering River / Lava / Arcane Moat!
        const riverBed = new THREE.Mesh(
            new THREE.BoxGeometry(GRID_W + 0.4, 0.12, 2.2),
            getMat(theme.riverBed, { roughness: 0.92 })
        );
        riverBed.position.set(GRID_W / 2, -0.02, RIVER_Y);
        env.add(riverBed);

        this.waterMesh = new THREE.Mesh(
            new THREE.BoxGeometry(GRID_W + 0.2, 0.14, 1.92),
            getMat(theme.waterColor, {
                roughness: theme.propType === 'lava' ? 0.35 : 0.22,
                metalness: theme.propType === 'lava' ? 0.1 : 0.28,
                emissive: theme.waterEmissive,
                emissiveIntensity: theme.waterEmissiveIntensity,
                transparent: theme.propType !== 'lava',
                opacity: theme.propType === 'lava' ? 1.0 : 0.9
            })
        );
        this.waterMesh.position.set(GRID_W / 2, 0.02, RIVER_Y);
        this.waterMesh.receiveShadow = true;
        env.add(this.waterMesh);

        // Textured riverbanks
        const bankMat = getMat(theme.bankColor, { roughness: 0.9, tex: 'stone', bumpScale: 0.08 });
        for (const zOff of [-1.05, 1.05]) {
            const bank = new THREE.Mesh(new THREE.BoxGeometry(GRID_W + 0.4, 0.22, 0.24), bankMat);
            bank.position.set(GRID_W / 2, 0.05, RIVER_Y + zOff);
            bank.receiveShadow = true;
            env.add(bank);
        }

        // Two Detailed Themed 3D Arch Bridges!
        const plankMat = getMat(theme.plankColor, { roughness: 0.85, tex: 'wood', bumpScale: 0.08 });
        const railMat = getMat(theme.railColor, { roughness: 0.88, tex: 'wood', bumpScale: 0.07 });
        for (const bx of [BRIDGE_LEFT_X, BRIDGE_RIGHT_X]) {
            const bridge = new THREE.Group();
            bridge.position.set(bx, 0.12, RIVER_Y);
            for (let p = -3; p <= 3; p++) {
                const plank = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.16, 0.34), plankMat);
                plank.position.set(0, Math.cos(p * 0.32) * 0.12, p * 0.38);
                plank.castShadow = true;
                plank.receiveShadow = true;
                bridge.add(plank);
            }
            for (const sx of [-1.14, 1.14]) {
                const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 2.75), railMat);
                rail.position.set(sx, 0.3, 0);
                rail.castShadow = true;
                bridge.add(rail);
                for (const sz of [-1.15, 0, 1.15]) {
                    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.54, 0.22), railMat);
                    post.position.set(sx, 0.22, sz);
                    post.castShadow = true;
                    bridge.add(post);
                }
            }
            env.add(bridge);
        }

        // Perimeter Walls around the Arena
        const wallMat = getMat(theme.wallColor, { roughness: 0.92, tex: 'stone', bumpScale: 0.09 });
        const wallCap = getMat(theme.wallCap, { roughness: 0.82, tex: 'stone', bumpScale: 0.07 });
        const addWall = (x, z, w, d, h = 1.1) => {
            const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
            m.position.set(x, h / 2 - 0.1, z);
            m.castShadow = true;
            m.receiveShadow = true;
            env.add(m);
            const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.18, d + 0.14), wallCap);
            cap.position.set(x, h - 0.04, z);
            env.add(cap);
        };
        addWall(-0.55, GRID_H / 2, 0.9, GRID_H + 1.8, 1.15);
        addWall(GRID_W + 0.55, GRID_H / 2, 0.9, GRID_H + 1.8, 1.15);
        addWall(GRID_W / 2, -0.55, GRID_W + 1.8, 0.9, 1.35);
        addWall(GRID_W / 2, GRID_H + 0.55, GRID_W + 1.8, 0.9, 0.85);

        // Corner Pillars + Signature Arena 3D Props!
        this.torches = [];
        this.floatingProps = [];
        const corners = [[-0.55, -0.55], [GRID_W + 0.55, -0.55], [-0.55, GRID_H + 0.55], [GRID_W + 0.55, GRID_H + 0.55]];
        for (const [tx, tz] of corners) {
            const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.2, 1.42), wallCap);
            pillar.position.set(tx, 1.0, tz);
            pillar.castShadow = true;
            env.add(pillar);

            if (theme.propType === 'crystals') {
                // Floating glowing purple arcane crystals in Zaubertal!
                const crystal = new THREE.Mesh(
                    new THREE.OctahedronGeometry(0.62, 0),
                    getMat(0xe879f9, { emissive: 0xa855f7, emissiveIntensity: 1.8, roughness: 0.2 })
                );
                crystal.position.set(tx, 2.9, tz);
                env.add(crystal);
                this.floatingProps.push({ mesh: crystal, baseY: 2.9 });
            } else if (theme.propType === 'bones') {
                // Giant ancient bone spikes in Knochengrube!
                const bone = new THREE.Mesh(
                    new THREE.ConeGeometry(0.38, 1.4, 6),
                    getMat(0xf5f5f4, { roughness: 0.75 })
                );
                bone.position.set(tx, 2.6, tz);
                bone.rotation.z = tx < GRID_W / 2 ? -0.35 : 0.35;
                env.add(bone);
            } else if (theme.propType === 'royal') {
                // Royal golden crown spire + glowing blue torch in Königliche Arena!
                const crown = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.52, 0.42, 0.45, 8),
                    getMat(0xfbbf24, { metalness: 0.75, roughness: 0.25, emissive: 0xb45309, emissiveIntensity: 0.4 })
                );
                crown.position.set(tx, 2.35, tz);
                env.add(crown);
                const flame = new THREE.Mesh(
                    new THREE.ConeGeometry(0.3, 0.82, 7),
                    getMat(theme.flameColor, { emissive: theme.flameEmissive, emissiveIntensity: 1.8 })
                );
                flame.position.set(tx, 2.9, tz);
                env.add(flame);
                this.torches.push(flame);
            } else {
                const flame = new THREE.Mesh(
                    new THREE.ConeGeometry(0.34, 0.9, 7),
                    getMat(theme.flameColor, { emissive: theme.flameEmissive, emissiveIntensity: theme.propType === 'lava' ? 2.4 : 1.8 })
                );
                flame.position.set(tx, 2.55, tz);
                env.add(flame);
                this.torches.push(flame);
            }
        }
    }

    resize(width, height) {
        if (!this.ready || width <= 0 || height <= 0) return;
        this.width = width;
        this.height = height;
        this.renderer.setSize(width, height, false);
        const aspect = width / height;
        this.camera.aspect = aspect;

        // Steeper Clash Royale top-down 3D broadcast camera looking down onto the full 18x32 arena!
        this.camera.fov = 38;
        const fovRad = (this.camera.fov * Math.PI) / 180;
        const distForHeight = (GRID_H * 0.53) / Math.tan(fovRad / 2);
        const hFov = 2 * Math.atan(Math.tan(fovRad / 2) * aspect);
        const distForWidth = (GRID_W * 0.58) / Math.tan(hFov / 2);
        const camDist = Math.max(distForHeight, distForWidth, 28);

        const pitchRad = (75 * Math.PI) / 180;
        const lookZ = GRID_H * 0.50;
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

        const arenaNum = Math.min(6, Math.max(1, 1 + Math.floor(((game && game.trophies) || 0) / 300)));
        if (this.activeArenaTheme !== arenaNum) {
            this.setArenaTheme(arenaNum);
        }

        // Animate shimmering water/lava, flickering corner torches & floating arcane crystals
        if (this.waterMesh) {
            this.waterMesh.position.y = 0.02 + Math.sin(nowSec * 3.0) * 0.025;
        }
        for (let i = 0; i < this.torches.length; i++) {
            const fl = this.torches[i];
            const s = 0.88 + Math.sin(nowSec * 14 + i * 1.7) * 0.16;
            fl.scale.set(s, 0.92 + Math.cos(nowSec * 17 + i) * 0.18, s);
        }
        for (let i = 0; i < this.floatingProps.length; i++) {
            const fp = this.floatingProps[i];
            fp.mesh.position.y = fp.baseY + Math.sin(nowSec * 2.5 + i * 1.4) * 0.25;
            fp.mesh.rotation.y = nowSec * 1.1 + i;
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

        // 3. Sync All 3D Projectiles with Parabolic Arcs & Flight Pitch!
        let pIdx = 0;
        const projTrails = [];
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
                let prog = 0.5;
                let peak = 1.4;
                if (p.sx !== undefined && p.sy !== undefined) {
                    const totalD = Math.max(0.1, Math.hypot(tx - p.sx, ty - p.sy));
                    const curD = Math.hypot(p.x - p.sx, p.y - p.sy);
                    prog = Math.max(0, Math.min(1, curD / totalD));
                    peak = (p.kind === 'fireball' || p.kind === 'barrel') ? 4.8
                        : (p.style === 'mortar_shell' || p.style === 'bomb' ? 3.8 : 1.4);
                    arcY = 0.8 + Math.sin(prog * Math.PI) * peak;
                }
                mesh.position.set(p.x, arcY, p.y);

                if (p.kind === 'boomerang' || p.style === 'bola') {
                    mesh.rotation.set(0, nowSec * 20, 0);
                } else if (p.kind === 'barrel') {
                    mesh.rotation.set(nowSec * 11, Math.atan2(tx - p.x, ty - p.y), 0);
                } else {
                    const ang = Math.atan2(tx - p.x, ty - p.y);
                    // Tilt upward on launch, downward on descent for Fireball/Rocket/Arrows!
                    const pitch = (p.kind === 'fireball' || p.isRocket || p.isArrows) ? -Math.cos(prog * Math.PI) * 0.65 : 0;
                    mesh.rotation.set(pitch, ang, 0);
                }

                // Collect glowing 3D trail behind spell missiles & iconic troop shots!
                const hasTrail = p.kind === 'fireball' || p.isRocket || p.isArrows || p.kind === 'barrel'
                    || p.kind === 'pierce_arrow'
                    || p.style === 'sparky' || p.style === 'fireorb' || p.style === 'iceshard'
                    || p.style === 'magicorb' || p.style === 'princess' || p.style === 'firecracker'
                    || p.style === 'mortar_shell' || p.style === 'bomb';
                if (hasTrail && p.sx !== undefined && p.sy !== undefined) {
                    projTrails.push({ p, tx, ty, peak, prog });
                }
            }
        );

        // 4. Sync Rolling 3D Textured Logs!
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
                    new THREE.CylinderGeometry(0.45, 0.45, lg.width || 3.9, 12),
                    getMat(0x78350f, { roughness: 0.85, tex: 'wood', bumpScale: 0.08 })
                );
                cyl.rotation.z = Math.PI / 2;
                cyl.castShadow = true;
                g.add(cyl);
                const bandMat = getMat(0x334155, { metalness: 0.8, roughness: 0.35, tex: 'metal' });
                for (const bx of [-1.2, 1.2]) {
                    const band = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.055, 6, 14), bandMat);
                    band.rotation.y = Math.PI / 2;
                    band.position.x = bx;
                    g.add(band);
                }
                const spikeMat = getMat(0xe2e8f0, { metalness: 0.88, roughness: 0.22 });
                for (let s = -1.45; s <= 1.45; s += 0.58) {
                    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36, 5), spikeMat);
                    sp.position.set(s, 0.5, 0);
                    g.add(sp);
                }
                return g;
            },
            (mesh, lg) => {
                mesh.position.set(lg.gx, 0.46, lg.gy);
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
                    new THREE.DodecahedronGeometry(0.62, 0),
                    getMat(0x64748b, { roughness: 0.9, flatShading: true, tex: 'stone', bumpScale: 0.08 })
                );
                m.castShadow = true;
                return m;
            },
            (mesh, bd) => {
                mesh.position.set(bd.gx, 0.62, bd.gy);
                mesh.rotation.x = bd.spin || 0;
                mesh.rotation.z = (bd.spin || 0) * 0.4;
            }
        );

        // 6. Sync Miner Underground Burrowers (Churning 3D Dirt Mound hugging the ground & diving under the bridge!)
        this._syncMap(
            this.burrowerMeshes,
            game.burrowers,
            b => {
                if (!b._mid) b._mid = 'm_' + Math.random().toString(36).slice(2, 7);
                return b._mid;
            },
            () => {
                const grp = new THREE.Group();
                const dirtMat = getMat(0x78350f, { roughness: 0.96, flatShading: true, tex: 'stone' });
                const darkDirt = getMat(0x451a03, { roughness: 0.98, flatShading: true });
                // Flat wide disturbed earth mound
                const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 0.24, 9), darkDirt);
                mound.position.y = 0.12;
                grp.add(mound);
                // Churning earth clods erupting around the digger
                const clods = [];
                for (let k = 0; k < 5; k++) {
                    const ang = (k / 5) * Math.PI * 2;
                    const clod = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + (k % 2) * 0.06, 0), dirtMat);
                    clod.position.set(Math.cos(ang) * 0.34, 0.22, Math.sin(ang) * 0.34);
                    grp.add(clod);
                    clods.push({ mesh: clod, ang, phase: k * 1.3 });
                }
                grp.userData.clods = clods;
                return grp;
            },
            (mesh, b) => {
                // Dive slightly lower when tunneling right underneath the bridge!
                const underBridge = Math.abs(b.y - RIVER_Y) < 1.35;
                mesh.position.set(b.x, underBridge ? -0.15 : 0.02, b.y);
                if (mesh.userData.clods) {
                    for (const c of mesh.userData.clods) {
                        const hop = Math.abs(Math.sin(nowSec * 18 + c.phase));
                        c.mesh.position.y = 0.16 + hop * 0.42;
                        c.mesh.rotation.x = nowSec * 12;
                        c.mesh.rotation.z = nowSec * 9;
                    }
                }
            }
        );

        // 7. Rebuild Transient 3D VFX (Beams, Spell Zones, Projectiles Trails, Rings, Explosions, Lightning)
        while (this.dynamicFxGroup.children.length > 0) {
            const ch = this.dynamicFxGroup.children[0];
            this.dynamicFxGroup.remove(ch);
            if (ch.geometry && ch.userData && ch.userData.disposeGeo) ch.geometry.dispose();
        }

        const addFx = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
            const m = new THREE.Mesh(geo, mat);
            m.userData.disposeGeo = true;
            m.position.set(x, y, z);
            if (rx || ry || rz) m.rotation.set(rx, ry, rz);
            this.dynamicFxGroup.add(m);
            return m;
        };

        // 7a. Glowing 3D Trails behind Flying Spell Missiles & Iconic Troop Shots!
        for (const tr of projTrails) {
            const { p, tx, ty, peak, prog } = tr;
            const isSpellMissile = p.kind === 'fireball' || p.isRocket || p.isArrows || p.kind === 'barrel';
            const col = p.isRocket ? 0xf97316
                : (p.isArrows ? 0xe0f2fe
                    : (p.kind === 'barrel' ? 0x4ade80
                        : (p.style === 'iceshard' ? 0x7dd3fc
                            : (p.style === 'sparky' || p.kind === 'pierce_arrow' ? 0x38bdf8
                                : (p.style === 'magicorb' ? 0xe879f9
                                    : (p.style === 'firecracker' ? 0xfb7185 : 0xfb923c))))));
            const steps = isSpellMissile ? (p.isArrows ? 3 : 4) : 3;
            const baseR = p.isRocket ? 0.34 : (p.kind === 'fireball' || p.style === 'sparky' ? 0.28 : 0.16);
            for (let k = 1; k <= steps; k++) {
                const tp = Math.max(0, prog - k * (isSpellMissile ? 0.055 : 0.045));
                const px = p.sx + (tx - p.sx) * tp;
                const py = p.sy + (ty - p.sy) * tp;
                const pzY = 0.8 + Math.sin(tp * Math.PI) * peak;
                const r = Math.max(0.07, baseR * (1 - k * 0.2));
                addFx(
                    new THREE.SphereGeometry(r, 7, 6),
                    getMat(col, { emissive: col, emissiveIntensity: 1.6, transparent: true, opacity: 0.65 - k * 0.13, depthWrite: false }),
                    px, pzY, py
                );
            }
        }

        // 7b. 3D Inferno Heat Beams
        for (const bm of game.beams) {
            const start = new THREE.Vector3(bm.sx, 2.0, bm.sy);
            const end = new THREE.Vector3(bm.tx, 1.0, bm.ty);
            const dist = start.distanceTo(end);
            if (dist > 0.05) {
                const rad = bm.stage === 3 ? 0.24 : (bm.stage === 2 ? 0.15 : 0.09);
                const geo = new THREE.CylinderGeometry(rad, rad * 1.2, dist, 8);
                const col = bm.stage === 3 ? 0xef4444 : 0xf97316;
                const mesh = addFx(
                    geo,
                    getMat(0xfef08a, { emissive: col, emissiveIntensity: 2.0, transparent: true, opacity: 0.92, depthWrite: false }),
                    0, 0, 0
                );
                meshPosAlign(mesh, start, end);
            }
        }

        // 7c. Vivid Volumetric 3D Spell Zones (Rage, Poison, Graveyard, Freeze, Tornado)
        const addSpellZone = (gx, gy, r, fillCol, rimCol, fillOp = 0.42) => {
            // Glowing translucent ground fill disc
            addFx(
                new THREE.CircleGeometry(r, 32),
                getMat(fillCol, { emissive: fillCol, emissiveIntensity: 0.85, transparent: true, opacity: fillOp, doubleSide: true, depthWrite: false }),
                gx, 0.09, gy, -Math.PI / 2, 0, 0
            );
            // Bright crisp glowing outer spell border ring!
            addFx(
                new THREE.RingGeometry(Math.max(0.1, r - 0.22), r + 0.08, 36),
                getMat(rimCol, { emissive: rimCol, emissiveIntensity: 1.8, transparent: true, opacity: 0.92, doubleSide: true, depthWrite: false }),
                gx, 0.13, gy, -Math.PI / 2, 0, 0
            );
        };

        for (const rz of game.rageZones) {
            const pulse = 1 + Math.sin(nowSec * 9) * 0.035;
            const rNow = rz.radius * pulse;
            // Vivid Clash Royale Purple-Pink Elixir Rage Pool!
            addSpellZone(rz.gx, rz.gy, rNow, 0xa21caf, 0xf472b6, 0.54);
            // Secondary hot-pink glowing inner swirl ring
            addFx(
                new THREE.RingGeometry(Math.max(0.1, rNow * 0.58), rNow * 0.72, 32),
                getMat(0xf0abfc, { emissive: 0xec4899, emissiveIntensity: 1.7, transparent: true, opacity: 0.72, doubleSide: true, depthWrite: false }),
                rz.gx, 0.14, rz.gy, -Math.PI / 2, 0, nowSec * 1.5
            );
            // Shattered Rage glass bottle & glowing pink-purple puddle in the center!
            addFx(
                new THREE.CylinderGeometry(0.14, 0.16, 0.34, 8),
                getMat(0xf5d0fe, { emissive: 0xd946ef, emissiveIntensity: 1.5, transparent: true, opacity: 0.85 }),
                rz.gx, 0.18, rz.gy, Math.PI / 2.2, 0.6, 0.4
            );
            // Rising glowing hot-pink & neon-purple elixir droplets/bubbles!
            for (let k = 0; k < 8; k++) {
                const ang = nowSec * 2.2 + (k / 8) * Math.PI * 2;
                const dist = rz.radius * (0.28 + ((k * 29) % 58) / 100);
                const life = (nowSec * 1.8 + k * 0.25) % 1;
                const h = 0.2 + life * 1.7;
                const dropCol = k % 2 === 0 ? 0xf472b6 : 0xc026d3;
                const emCol = k % 2 === 0 ? 0xec4899 : 0xe879f9;
                addFx(
                    new THREE.SphereGeometry(0.12 + Math.sin(life * Math.PI) * 0.08, 7, 6),
                    getMat(dropCol, { emissive: emCol, emissiveIntensity: 1.9, transparent: true, opacity: 0.88 * (1 - life * 0.4), depthWrite: false }),
                    rz.gx + Math.cos(ang) * dist, h, rz.gy + Math.sin(ang) * dist
                );
            }
        }

        for (const pz of game.poisonZones) {
            addSpellZone(pz.gx, pz.gy, pz.radius, 0x9333ea, 0xd8b4fe, 0.45);
            // Rising bubbling 3D toxic poison orbs!
            for (let k = 0; k < 6; k++) {
                const ang = k * 1.05 + nowSec * 0.7;
                const dist = pz.radius * (0.3 + ((k * 37) % 55) / 100);
                const life = (nowSec * 1.3 + k * 0.33) % 1;
                const r = 0.16 + Math.sin(life * Math.PI) * 0.2;
                addFx(
                    new THREE.SphereGeometry(r, 8, 6),
                    getMat(0xc084fc, { emissive: 0xa855f7, emissiveIntensity: 1.4, transparent: true, opacity: 0.8 * (1 - life * 0.5), depthWrite: false }),
                    pz.gx + Math.cos(ang) * dist, 0.2 + life * 1.35, pz.gy + Math.sin(ang) * dist
                );
            }
        }

        for (const gyz of game.graveyards) {
            addSpellZone(gyz.gx, gyz.gy, gyz.radius, 0x581c87, 0xc084fc, 0.46);
            // 6 miniature 3D cursed stone gravestones around the Graveyard perimeter!
            const gravMat = getMat(0x94a3b8, { roughness: 0.9, tex: 'stone', emissive: 0x6b21a8, emissiveIntensity: 0.35 });
            for (let k = 0; k < 6; k++) {
                const ang = (k / 6) * Math.PI * 2 + 0.3;
                const gx = gyz.gx + Math.cos(ang) * (gyz.radius * 0.78);
                const gz = gyz.gy + Math.sin(ang) * (gyz.radius * 0.78);
                addFx(new THREE.BoxGeometry(0.42, 0.68, 0.16), gravMat, gx, 0.34, gz, 0, -ang, 0.12);
            }
        }

        for (const fz of (game.freezeZones || [])) {
            addSpellZone(fz.gx, fz.gy, fz.radius, 0x38bdf8, 0xe0f2fe, 0.48);
            // Crystalline 3D ice spikes jutting around the Freeze zone!
            const iceSpikeMat = getMat(0xbae6fd, { emissive: 0x38bdf8, emissiveIntensity: 1.1, transparent: true, opacity: 0.8, tex: 'ice', depthWrite: false });
            for (let k = 0; k < 7; k++) {
                const ang = (k / 7) * Math.PI * 2;
                const dist = fz.radius * 0.72;
                addFx(
                    new THREE.ConeGeometry(0.24, 0.95, 5),
                    iceSpikeMat,
                    fz.gx + Math.cos(ang) * dist, 0.48, fz.gy + Math.sin(ang) * dist, 0.18, ang, 0
                );
            }
        }

        for (const tz of (game.tornadoZones || [])) {
            addSpellZone(tz.gx, tz.gy, tz.radius, 0x14b8a6, 0x99f6e4, 0.38);
            // Multi-layered swirling 3D Tornado Funnel + 3 spinning helical wind rings!
            const funnelMat = getMat(0x5eead4, { emissive: 0x14b8a6, emissiveIntensity: 1.1, transparent: true, opacity: 0.45, doubleSide: true, depthWrite: false });
            addFx(
                new THREE.CylinderGeometry(tz.radius * 0.65, 0.55, 3.8, 18, 1, true),
                funnelMat,
                tz.gx, 1.9, tz.gy, 0, tz.spin || 0, 0
            );
            for (let k = 0; k < 3; k++) {
                const h = 0.75 + k * 1.05;
                const rad = 0.85 + k * (tz.radius * 0.18);
                addFx(
                    new THREE.TorusGeometry(rad, 0.1, 6, 22),
                    getMat(0xccfbf1, { emissive: 0x2dd4bf, emissiveIntensity: 1.6, transparent: true, opacity: 0.78, depthWrite: false }),
                    tz.gx, h, tz.gy, Math.PI / 2 + Math.sin(nowSec * 8 + k) * 0.15, (tz.spin || 0) * (1 + k * 0.4), 0
                );
            }
        }

        // 7d. ALL Transient Combat & Spell Effects (Explosion, Ring, Skybolt, Chain Bolt, Slash, Trail, Dirt)
        for (const ef of game.effects) {
            const alpha = Math.max(0.05, Math.min(1, ef.alpha ?? 1));
            const col = parseHexColor(ef.color, 0xf97316);

            if (ef.type === 'explosion') {
                const rad = Math.max(0.22, ef.radius || 0.8);
                // Glowing 3D blast dome
                addFx(
                    new THREE.SphereGeometry(rad, 14, 10),
                    getMat(col, { emissive: col, emissiveIntensity: 1.7, transparent: true, opacity: Math.min(0.82, alpha * 0.82), depthWrite: false }),
                    ef.gx, 0.45, ef.gy
                );
                // Bright inner white-hot core
                addFx(
                    new THREE.SphereGeometry(rad * 0.52, 10, 8),
                    getMat(0xffffff, { emissive: 0xfef08a, emissiveIntensity: 2.0, transparent: true, opacity: Math.min(0.85, alpha * 0.85), depthWrite: false }),
                    ef.gx, 0.45, ef.gy
                );
                // Ground shockwave ring
                addFx(
                    new THREE.RingGeometry(Math.max(0.08, rad * 0.75), rad * 1.08, 28),
                    getMat(col, { emissive: col, emissiveIntensity: 2.0, transparent: true, opacity: alpha, doubleSide: true, depthWrite: false }),
                    ef.gx, 0.15, ef.gy, -Math.PI / 2, 0, 0
                );
            } else if (ef.type === 'ring') {
                const rad = Math.max(0.25, ef.radius || 1.0);
                const inner = Math.max(0.08, rad - 0.28);
                addFx(
                    new THREE.RingGeometry(inner, rad + 0.06, 32),
                    getMat(col, { emissive: col, emissiveIntensity: 1.9, transparent: true, opacity: Math.min(0.95, alpha), doubleSide: true, depthWrite: false }),
                    ef.gx, 0.16, ef.gy, -Math.PI / 2, 0, 0
                );
                // Subtle translucent inner glow disc so instant spells pop clearly
                addFx(
                    new THREE.CircleGeometry(rad, 24),
                    getMat(col, { emissive: col, emissiveIntensity: 1.1, transparent: true, opacity: alpha * 0.25, doubleSide: true, depthWrite: false }),
                    ef.gx, 0.11, ef.gy, -Math.PI / 2, 0, 0
                );
            } else if (ef.type === 'skybolt') {
                // Dramatic jagged 4-segment 3D Lightning Bolt from Sky to Ground!
                const pts = [
                    new THREE.Vector3(ef.gx + 0.4, 13.5, ef.gy - 0.3),
                    new THREE.Vector3(ef.gx - 0.55, 9.5, ef.gy + 0.35),
                    new THREE.Vector3(ef.gx + 0.45, 5.2, ef.gy - 0.25),
                    new THREE.Vector3(ef.gx - 0.25, 2.1, ef.gy + 0.15),
                    new THREE.Vector3(ef.gx, 0.2, ef.gy)
                ];
                const coreMat = getMat(0xffffff, { emissive: 0xe0f2fe, emissiveIntensity: 2.4, transparent: true, opacity: alpha, depthWrite: false });
                const glowMat = getMat(0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 2.0, transparent: true, opacity: alpha * 0.55, depthWrite: false });
                for (let s = 0; s < pts.length - 1; s++) {
                    const a = pts[s], b = pts[s + 1];
                    const dist = a.distanceTo(b);
                    const core = addFx(new THREE.CylinderGeometry(0.14, 0.18, dist, 6), coreMat, 0, 0, 0);
                    meshPosAlign(core, a, b);
                    const glow = addFx(new THREE.CylinderGeometry(0.36, 0.42, dist, 6), glowMat, 0, 0, 0);
                    meshPosAlign(glow, a, b);
                }
                // Ground electric flash disc
                addFx(
                    new THREE.CircleGeometry(1.4, 20),
                    getMat(0x7dd3fc, { emissive: 0x38bdf8, emissiveIntensity: 2.0, transparent: true, opacity: alpha * 0.75, doubleSide: true, depthWrite: false }),
                    ef.gx, 0.16, ef.gy, -Math.PI / 2, 0, 0
                );
            } else if (ef.type === 'chain_bolt') {
                const start = new THREE.Vector3(ef.sx, 1.4, ef.sy);
                const end = new THREE.Vector3(ef.tx, 1.1, ef.ty);
                const dist = start.distanceTo(end);
                if (dist > 0.05) {
                    const m = addFx(
                        new THREE.CylinderGeometry(0.12, 0.12, dist, 6),
                        getMat(0xe0f2fe, { emissive: 0x38bdf8, emissiveIntensity: 2.2, transparent: true, opacity: alpha, depthWrite: false }),
                        0, 0, 0
                    );
                    meshPosAlign(m, start, end);
                }
            } else if (ef.type === 'slash') {
                const rad = Math.max(0.4, ef.radius || 0.9);
                addFx(
                    new THREE.RingGeometry(rad * 0.65, rad, 16, 1, 0, Math.PI * 1.15),
                    getMat(col, { emissive: col, emissiveIntensity: 1.8, transparent: true, opacity: alpha, doubleSide: true, depthWrite: false }),
                    ef.gx, 0.95, ef.gy, -Math.PI / 2, ef.angle || 0, 0
                );
            } else if (ef.type === 'trail' || ef.type === 'dirt') {
                const rad = Math.max(0.12, ef.radius || 0.22);
                addFx(
                    new THREE.SphereGeometry(rad, 7, 6),
                    getMat(col, { emissive: ef.type === 'trail' ? col : 0x000000, emissiveIntensity: ef.type === 'trail' ? 1.2 : 0, transparent: true, opacity: alpha * 0.75, depthWrite: false }),
                    ef.gx, ef.type === 'dirt' ? 0.2 : 0.75, ef.gy
                );
            }
        }

        this.renderer.render(this.scene, this.camera);
    }
}

function meshPosAlign(mesh, start, end) {
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new window.THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
}
