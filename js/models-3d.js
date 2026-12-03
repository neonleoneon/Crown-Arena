// --- REAL 3D PROCEDURAL MODEL FACTORY (Three.js) FOR ALL 60 CARDS, TOWERS, BUILDINGS & PROJECTILES ---
// Uses shared geometry & material caches so 60 FPS holds rock-solid even during massive 2x Elixir pushes!

function getTHREE() {
    return typeof window !== 'undefined' ? window.THREE : null;
}

const matCache = new Map();
const geoCache = new Map();

export function getMat(color, opts = {}) {
    const THREE = getTHREE();
    const rawOp = opts.opacity ?? 1;
    const opacity = rawOp < 1 ? Math.round(rawOp * 20) / 20 : 1;
    const key = `${color}_${opts.roughness ?? 0.65}_${opts.metalness ?? 0.1}_${opts.emissive ?? 0}_${opts.emissiveIntensity ?? 0}_${opacity}_${opts.transparent ? 1 : 0}_${opts.flatShading ? 1 : 0}`;
    if (matCache.has(key)) return matCache.get(key);
    const m = new THREE.MeshStandardMaterial({
        color,
        roughness: opts.roughness ?? 0.65,
        metalness: opts.metalness ?? 0.1,
        emissive: opts.emissive ?? 0x000000,
        emissiveIntensity: opts.emissiveIntensity ?? 0,
        transparent: Boolean(opts.transparent),
        opacity,
        flatShading: Boolean(opts.flatShading)
    });
    matCache.set(key, m);
    return m;
}

function getBox(w, h, d) {
    const THREE = getTHREE();
    const k = `b_${w}_${h}_${d}`;
    if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(w, h, d));
    return geoCache.get(k);
}

function getSphere(r, ws = 12, hs = 10) {
    const THREE = getTHREE();
    const k = `s_${r}_${ws}_${hs}`;
    if (!geoCache.has(k)) geoCache.set(k, new THREE.SphereGeometry(r, ws, hs));
    return geoCache.get(k);
}

function getCyl(rt, rb, h, seg = 10) {
    const THREE = getTHREE();
    const k = `c_${rt}_${rb}_${h}_${seg}`;
    if (!geoCache.has(k)) geoCache.set(k, new THREE.CylinderGeometry(rt, rb, h, seg));
    return geoCache.get(k);
}

function getCone(r, h, seg = 10) {
    const THREE = getTHREE();
    const k = `n_${r}_${h}_${seg}`;
    if (!geoCache.has(k)) geoCache.set(k, new THREE.ConeGeometry(r, h, seg));
    return geoCache.get(k);
}

function makeMesh(geo, mat, x = 0, y = 0, z = 0, shadow = true) {
    const THREE = getTHREE();
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (shadow) {
        m.castShadow = true;
        m.receiveShadow = true;
    }
    return m;
}

// ==================== 1. REAL 3D PRINCESS & KING TOWERS ====================
export function buildTower3D(tower) {
    const THREE = getTHREE();
    const root = new THREE.Group();
    const isPlayer = tower.team === 'player';
    const isKing = tower.kind === 'king';
    const teamHex = isPlayer ? 0x2563eb : 0xdc2626;
    const teamLight = isPlayer ? 0x60a5fa : 0xf87171;
    const stoneLight = getMat(0xcbd5e1, { roughness: 0.85, flatShading: true });
    const stoneMid = getMat(0x94a3b8, { roughness: 0.9, flatShading: true });
    const stoneDark = getMat(0x64748b, { roughness: 0.9, flatShading: true });
    const woodMat = getMat(0x92400e, { roughness: 0.8 });
    const goldMat = getMat(0xfacc15, { roughness: 0.28, metalness: 0.72 });
    const teamMat = getMat(teamHex, { roughness: 0.55 });
    const teamTrim = getMat(teamLight, { roughness: 0.45 });
    const skinMat = getMat(0xfdba74, { roughness: 0.7 });

    const aliveGroup = new THREE.Group();
    root.add(aliveGroup);

    const w = isKing ? 2.8 : 2.1;
    const h = isKing ? 3.2 : 2.55;

    // Stepped stone foundation plinth
    aliveGroup.add(makeMesh(getBox(w + 0.45, 0.35, w + 0.45), stoneDark, 0, 0.175, 0));
    aliveGroup.add(makeMesh(getBox(w + 0.22, 0.3, w + 0.22), stoneMid, 0, 0.48, 0));

    // Main stone tower body
    aliveGroup.add(makeMesh(getBox(w, h, w), stoneLight, 0, 0.6 + h / 2, 0));

    // Corner stone buttresses
    const cOff = w * 0.48;
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            aliveGroup.add(makeMesh(getBox(0.42, h + 0.15, 0.42), stoneMid, sx * cOff, 0.6 + h / 2, sz * cOff));
        }
    }

    // Team-colored royal banner draped on front & back
    const bannerDir = isPlayer ? -1 : 1;
    aliveGroup.add(makeMesh(getBox(w * 0.62, h * 0.65, 0.14), teamMat, 0, 0.6 + h * 0.52, bannerDir * (w / 2 + 0.04)));
    aliveGroup.add(makeMesh(getBox(w * 0.7, 0.14, 0.18), goldMat, 0, 0.6 + h * 0.85, bannerDir * (w / 2 + 0.05)));
    // Golden crown emblem on banner
    aliveGroup.add(makeMesh(getCyl(0.28, 0.22, 0.24, 6), goldMat, 0, 0.6 + h * 0.56, bannerDir * (w / 2 + 0.1)));

    // Wooden top parapet platform
    const topY = 0.6 + h;
    aliveGroup.add(makeMesh(getBox(w + 0.24, 0.24, w + 0.24), woodMat, 0, topY + 0.12, 0));
    // Colored trim belt
    aliveGroup.add(makeMesh(getBox(w + 0.3, 0.18, w + 0.3), teamMat, 0, topY - 0.06, 0));

    // Individual 3D stone battlements (crenellations) around parapet
    const battOff = (w + 0.06) / 2;
    const battCoords = [
        [-battOff, -battOff], [0, -battOff], [battOff, -battOff],
        [-battOff, battOff], [0, battOff], [battOff, battOff],
        [-battOff, 0], [battOff, 0]
    ];
    for (const [bx, bz] of battCoords) {
        aliveGroup.add(makeMesh(getBox(0.44, 0.45, 0.44), stoneLight, bx, topY + 0.42, bz));
    }

    // Rotating top defender (King + Cannon OR Princess Archer)
    const turret = new THREE.Group();
    turret.position.set(0, topY + 0.28, 0);
    turret.rotation.y = isPlayer ? Math.PI : 0;
    aliveGroup.add(turret);

    if (isKing) {
        // Royal King standing on citadel!
        turret.add(makeMesh(getCyl(0.36, 0.48, 0.85, 10), teamMat, 0, 0.42, -0.2));
        turret.add(makeMesh(getSphere(0.34, 12, 10), skinMat, 0, 1.05, -0.2));
        // Beard & Mustache
        turret.add(makeMesh(getBox(0.42, 0.18, 0.22), getMat(0x5c3a21), 0, 0.94, 0.06));
        // Iconic 3D Golden King Crown!
        turret.add(makeMesh(getCyl(0.36, 0.28, 0.3, 8), goldMat, 0, 1.38, -0.2));
        turret.add(makeMesh(getSphere(0.1, 8, 8), teamTrim, 0, 1.42, 0.08, false));

        // King Cannon (hidden until tower.active === true!)
        const cannon = new THREE.Group();
        cannon.position.set(0, 0.45, 0.55);
        const ironMat = getMat(0x1e293b, { roughness: 0.35, metalness: 0.78 });
        const barrel = makeMesh(getCyl(0.24, 0.3, 1.35, 12), ironMat, 0, 0, 0.45);
        barrel.rotation.x = Math.PI / 2;
        cannon.add(barrel);
        const rim = makeMesh(getCyl(0.28, 0.28, 0.12, 12), goldMat, 0, 0, 1.1);
        rim.rotation.x = Math.PI / 2;
        cannon.add(rim);
        cannon.visible = Boolean(tower.active);
        turret.add(cannon);
        root.userData.kingCannon = cannon;
    } else {
        // Royal Princess Archer standing on top!
        turret.add(makeMesh(getCone(0.4, 0.9, 10), teamMat, 0, 0.45, 0));
        turret.add(makeMesh(getSphere(0.27, 10, 10), skinMat, 0, 1.05, 0));
        // Hair & Golden Tiara
        turret.add(makeMesh(getSphere(0.29, 10, 8), getMat(0x78350f), 0, 1.12, -0.07));
        turret.add(makeMesh(getCyl(0.24, 0.18, 0.2, 6), goldMat, 0, 1.32, 0));
        // Drawn Bow
        const bow = makeMesh(getCyl(0.05, 0.05, 0.75, 6), woodMat, 0.35, 0.72, 0.38);
        bow.rotation.z = 0.2;
        turret.add(bow);
    }

    // Destroyed 3D Stone Rubble Ruins (shown when tower.destroyed === true)
    const ruinGroup = new THREE.Group();
    ruinGroup.visible = false;
    ruinGroup.add(makeMesh(getBox(w + 0.3, 0.32, w + 0.3), stoneDark, 0, 0.16, 0));
    ruinGroup.add(makeMesh(getBox(w * 0.55, 0.55, w * 0.5), stoneMid, -0.4, 0.42, 0.3));
    ruinGroup.add(makeMesh(getBox(w * 0.45, 0.42, w * 0.48), stoneLight, 0.48, 0.35, -0.35));
    ruinGroup.add(makeMesh(getBox(w * 0.35, 0.35, w * 0.35), getMat(0x334155), 0.1, 0.32, 0.45));
    // Glowing ember core
    ruinGroup.add(makeMesh(getSphere(0.4, 8, 8), getMat(0xf97316, { emissive: 0xea580c, emissiveIntensity: 0.9 }), 0, 0.28, 0, false));
    root.add(ruinGroup);

    // Translucent 3D Ice Block for Freeze Spell
    const iceBlock = makeMesh(
        getBox(w + 0.55, h + 1.5, w + 0.55),
        getMat(0x7dd3fc, { roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.45, emissive: 0x38bdf8, emissiveIntensity: 0.35 }),
        0, (h + 1.5) / 2, 0, false
    );
    iceBlock.visible = false;
    root.add(iceBlock);

    root.userData.aliveGroup = aliveGroup;
    root.userData.ruinGroup = ruinGroup;
    root.userData.turret = turret;
    root.userData.iceBlock = iceBlock;
    return root;
}

// ==================== 2. REAL 3D BUILDINGS ====================
export function buildBuilding3D(u) {
    const THREE = getTHREE();
    const id = u.def.id;
    const root = new THREE.Group();
    const isPlayer = u.team === 'player';
    const teamHex = isPlayer ? 0x2563eb : 0xdc2626;
    const stoneMat = getMat(0x64748b, { roughness: 0.85, flatShading: true });
    const woodMat = getMat(0x92400e, { roughness: 0.8 });
    const ironMat = getMat(0x1e293b, { roughness: 0.35, metalness: 0.78 });
    const goldMat = getMat(0xfacc15, { roughness: 0.28, metalness: 0.75 });
    const teamMat = getMat(teamHex, { roughness: 0.5 });

    // Base plinth
    root.add(makeMesh(getCyl(0.85, 0.95, 0.22, 10), stoneMat, 0, 0.11, 0));

    const turret = new THREE.Group();
    turret.position.set(0, 0.22, 0);
    root.add(turret);

    if (id === 'cannon') {
        // Wooden wheeled carriage + heavy iron cannon barrel
        turret.add(makeMesh(getBox(0.95, 0.35, 1.05), woodMat, 0, 0.32, 0));
        turret.add(makeMesh(getCyl(0.32, 0.32, 0.16, 10), woodMat, -0.54, 0.28, 0).rotateZ(Math.PI / 2));
        turret.add(makeMesh(getCyl(0.32, 0.32, 0.16, 10), woodMat, 0.54, 0.28, 0).rotateZ(Math.PI / 2));
        const barrel = makeMesh(getCyl(0.24, 0.32, 1.3, 12), ironMat, 0, 0.62, 0.25);
        barrel.rotation.x = Math.PI / 2;
        turret.add(barrel);
        const band = makeMesh(getCyl(0.29, 0.29, 0.14, 12), teamMat, 0, 0.62, 0.7);
        band.rotation.x = Math.PI / 2;
        turret.add(band);
    } else if (id === 'tesla') {
        // Wooden trapdoor hatch + retractable copper Tesla coil!
        root.add(makeMesh(getBox(1.25, 0.14, 1.25), woodMat, 0, 0.22, 0));
        const spire = new THREE.Group();
        spire.add(makeMesh(getCyl(0.22, 0.38, 1.2, 10), woodMat, 0, 0.6, 0));
        spire.add(makeMesh(getCyl(0.36, 0.36, 0.14, 10), getMat(0xd97706, { metalness: 0.7, roughness: 0.3 }), 0, 1.05, 0));
        spire.add(makeMesh(getCyl(0.3, 0.3, 0.12, 10), getMat(0xd97706, { metalness: 0.7, roughness: 0.3 }), 0, 1.3, 0));
        spire.add(makeMesh(getSphere(0.28, 10, 10), getMat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 1.0, roughness: 0.2 }), 0, 1.65, 0, false));
        turret.add(spire);
        root.userData.teslaSpire = spire;
    } else if (id === 'infernotower') {
        // Volcanic obsidian spire with glowing spinning magma eye!
        turret.add(makeMesh(getCyl(0.45, 0.75, 1.65, 8), getMat(0x334155, { roughness: 0.9, flatShading: true }), 0, 0.82, 0));
        turret.add(makeMesh(getCyl(0.55, 0.55, 0.2, 8), teamMat, 0, 0.9, 0));
        // Twin volcanic horns cradling the burning eye
        turret.add(makeMesh(getCone(0.18, 0.75, 6), ironMat, -0.38, 1.9, 0));
        turret.add(makeMesh(getCone(0.18, 0.75, 6), ironMat, 0.38, 1.9, 0));
        const eye = makeMesh(getSphere(0.36, 12, 10), getMat(0xfef08a, { emissive: 0xf97316, emissiveIntensity: 1.3, roughness: 0.15 }), 0, 2.0, 0, false);
        turret.add(eye);
        root.userData.infernoEye = eye;
    } else if (id === 'bombtower') {
        // Stone watchtower + Bomber Skeleton holding a big lit black bomb!
        turret.add(makeMesh(getBox(1.3, 1.45, 1.3), stoneMat, 0, 0.72, 0));
        turret.add(makeMesh(getBox(1.42, 0.22, 1.42), teamMat, 0, 1.38, 0));
        // Bomber skeleton on top
        turret.add(makeMesh(getSphere(0.28, 10, 10), getMat(0xf8fafc), 0, 1.85, 0));
        turret.add(makeMesh(getSphere(0.32, 10, 10), ironMat, 0.42, 1.88, 0.2));
        turret.add(makeMesh(getSphere(0.1, 6, 6), getMat(0xfef08a, { emissive: 0xf97316, emissiveIntensity: 1.4 }), 0.42, 2.24, 0.2, false));
    } else if (id === 'xbow') {
        // Giant rotating 3D siege crossbow!
        turret.add(makeMesh(getBox(1.15, 0.35, 1.15), woodMat, 0, 0.22, 0));
        turret.add(makeMesh(getBox(0.36, 0.32, 1.45), ironMat, 0, 0.65, 0.15));
        turret.add(makeMesh(getBox(1.65, 0.18, 0.22), goldMat, 0, 0.68, 0.55));
        turret.add(makeMesh(getBox(0.14, 0.12, 0.85), getMat(0xfde047, { emissive: 0xfacc15, emissiveIntensity: 0.7 }), 0, 0.84, 0.35, false));
    } else if (id === 'mortar') {
        // Heavy tilted cast-iron mortar tube with golden rim!
        turret.add(makeMesh(getBox(1.25, 0.35, 1.25), woodMat, 0, 0.2, 0));
        const tube = makeMesh(getCyl(0.46, 0.54, 1.25, 12), ironMat, 0, 0.85, 0.15);
        tube.rotation.x = 0.52;
        turret.add(tube);
        const rim = makeMesh(getCyl(0.5, 0.5, 0.14, 12), goldMat, 0, 1.38, 0.45);
        rim.rotation.x = 0.52;
        turret.add(rim);
    } else if (id === 'goblincage') {
        // Iron-barred prison cage with angry green Goblin Brawler inside!
        turret.add(makeMesh(getBox(1.3, 0.18, 1.3), woodMat, 0, 0.1, 0));
        turret.add(makeMesh(getBox(1.32, 0.18, 1.32), teamMat, 0, 1.32, 0));
        for (const bx of [-0.55, -0.18, 0.18, 0.55]) {
            turret.add(makeMesh(getCyl(0.055, 0.055, 1.2, 6), ironMat, bx, 0.7, 0.55));
            turret.add(makeMesh(getCyl(0.055, 0.055, 1.2, 6), ironMat, bx, 0.7, -0.55));
        }
        // Brawler peeking inside
        turret.add(makeMesh(getSphere(0.36, 10, 10), getMat(0x16a34a), 0, 0.65, 0));
    }

    const iceBlock = makeMesh(
        getBox(1.85, 2.2, 1.85),
        getMat(0x7dd3fc, { roughness: 0.15, transparent: true, opacity: 0.45, emissive: 0x38bdf8, emissiveIntensity: 0.35 }),
        0, 1.1, 0, false
    );
    iceBlock.visible = false;
    root.add(iceBlock);

    root.userData.turret = turret;
    root.userData.iceBlock = iceBlock;
    return root;
}

// ==================== 3. REAL ARTICULATED 3D TROOP MODELS (ALL TROOPS & TOKENS) ====================
export function buildTroop3D(u) {
    const THREE = getTHREE();
    const id = u.def.id;
    const root = new THREE.Group();
    const isPlayer = u.team === 'player';
    const teamHex = isPlayer ? 0x2563eb : 0xdc2626;
    const teamLight = isPlayer ? 0x38bdf8 : 0xf87171;
    const teamMat = getMat(teamHex, { roughness: 0.5 });
    const teamGlow = getMat(teamLight, { roughness: 0.4 });
    const skinMat = getMat(0xfdba74, { roughness: 0.7 });
    const ironMat = getMat(0x334155, { roughness: 0.35, metalness: 0.75 });
    const steelMat = getMat(0xcbd5e1, { roughness: 0.28, metalness: 0.82 });
    const goldMat = getMat(0xfacc15, { roughness: 0.25, metalness: 0.8 });
    const woodMat = getMat(0x92400e, { roughness: 0.8 });
    const darkMat = getMat(0x1e293b, { roughness: 0.7 });

    // Team-colored ground selection ring for instant readability in 3D!
    const ringR = Math.max(0.42, (u.def.radius || 0.4) * 1.18);
    const ringGeo = new THREE.RingGeometry(ringR * 0.72, ringR, 20);
    const baseRing = new THREE.Mesh(ringGeo, getMat(teamLight, { emissive: teamHex, emissiveIntensity: 0.55, transparent: true, opacity: 0.72 }));
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.04;
    root.add(baseRing);

    const body = new THREE.Group();
    root.add(body);

    const r = u.def.radius || 0.42;
    const scale = Math.max(0.62, Math.min(1.85, r * 2.15));

    // ---- SPECIAL NON-HUMANOID 3D MODELS ----
    if (id === 'balloon') {
        // Real 3D Hot-Air Balloon with striped envelope, ropes, wooden basket & bomber!
        const bag = makeMesh(getSphere(0.95, 16, 14), teamMat, 0, 1.55, 0);
        bag.scale.set(1, 1.18, 1);
        body.add(bag);
        body.add(makeMesh(getCyl(0.97, 0.97, 0.22, 16), goldMat, 0, 1.55, 0));
        body.add(makeMesh(getBox(0.62, 0.48, 0.62), woodMat, 0, 0.25, 0));
        // Ropes
        for (const sx of [-0.26, 0.26]) {
            for (const sz of [-0.26, 0.26]) {
                body.add(makeMesh(getCyl(0.025, 0.025, 0.65, 5), woodMat, sx, 0.72, sz, false));
            }
        }
        // Skeleton pilot
        body.add(makeMesh(getSphere(0.22, 8, 8), getMat(0xf8fafc), 0, 0.62, 0.08));
    } else if (id === 'babydragon' || id === 'infernodragon' || id === 'electrodragon' || id === 'lavahound' || id === 'lavapup') {
        // Real 3D Articulated Winged Dragons & Lava Hound!
        const isLava = id === 'lavahound' || id === 'lavapup';
        const isElectro = id === 'electrodragon';
        const isInferno = id === 'infernodragon';
        const mainCol = isLava ? 0x44403c : (isElectro ? 0x0284c7 : (isInferno ? 0x15803d : 0x10b981));
        const bellyCol = isLava ? 0xf97316 : (isElectro ? 0x7dd3fc : (isInferno ? 0xf97316 : 0x86efac));
        const dScale = id === 'lavahound' ? 1.55 : (id === 'lavapup' ? 0.62 : 1.0);
        body.scale.setScalar(dScale);

        const dMat = getMat(mainCol, { roughness: isLava ? 0.9 : 0.55, flatShading: isLava });
        const bMat = getMat(bellyCol, { emissive: isLava || isElectro ? bellyCol : 0x000000, emissiveIntensity: isLava ? 0.75 : (isElectro ? 0.55 : 0) });

        // Torso, Snout & Tail
        const torso = makeMesh(getSphere(0.48, 12, 10), dMat, 0, 0.5, 0);
        torso.scale.set(0.95, 0.85, 1.35);
        body.add(torso);
        body.add(makeMesh(getSphere(0.34, 10, 10), dMat, 0, 0.72, 0.58));
        body.add(makeMesh(getBox(0.32, 0.22, 0.34), bMat, 0, 0.66, 0.84));
        body.add(makeMesh(getCone(0.18, 0.68, 8), dMat, 0, 0.45, -0.78).rotateX(-Math.PI / 2));

        // Helmet for Inferno Dragon / Glowing Horns for Electro Dragon
        if (isInferno) {
            body.add(makeMesh(getCyl(0.36, 0.38, 0.42, 10), ironMat, 0, 0.82, 0.58));
            body.add(makeMesh(getBox(0.36, 0.14, 0.14), getMat(0xfef08a, { emissive: 0xf97316, emissiveIntensity: 1.2 }), 0, 0.82, 0.88, false));
        } else if (isElectro) {
            body.add(makeMesh(getCone(0.1, 0.4, 6), getMat(0xe0f2fe, { emissive: 0x38bdf8, emissiveIntensity: 1.0 }), -0.2, 1.08, 0.52, false));
            body.add(makeMesh(getCone(0.1, 0.4, 6), getMat(0xe0f2fe, { emissive: 0x38bdf8, emissiveIntensity: 1.0 }), 0.2, 1.08, 0.52, false));
        }

        // Articulated Flapping 3D Wings!
        const leftWing = new THREE.Group();
        leftWing.position.set(-0.42, 0.65, 0);
        leftWing.add(makeMesh(getBox(0.95, 0.08, 0.58), isLava ? bMat : teamMat, -0.45, 0, 0));
        body.add(leftWing);

        const rightWing = new THREE.Group();
        rightWing.position.set(0.42, 0.65, 0);
        rightWing.add(makeMesh(getBox(0.95, 0.08, 0.58), isLava ? bMat : teamMat, 0.45, 0, 0));
        body.add(rightWing);
        root.userData.wings = [leftWing, rightWing];
    } else if (id === 'minionhorde' || id === 'megaminion' || id === 'bat') {
        // Flying Minions, Armored Mega Minion & Bats!
        const isMega = id === 'megaminion';
        const isBat = id === 'bat';
        const mScale = isMega ? 1.15 : (isBat ? 0.62 : 0.72);
        body.scale.setScalar(mScale);
        const mCol = isBat ? 0x581c87 : 0x3b82f6;
        body.add(makeMesh(getSphere(0.38, 10, 10), getMat(mCol, { roughness: 0.55 }), 0, 0.5, 0));
        if (isMega) {
            body.add(makeMesh(getCyl(0.42, 0.44, 0.45, 10), ironMat, 0, 0.58, 0));
            body.add(makeMesh(getCone(0.1, 0.32, 6), steelMat, -0.26, 0.92, 0));
            body.add(makeMesh(getCone(0.1, 0.32, 6), steelMat, 0.26, 0.92, 0));
        }
        const leftWing = new THREE.Group();
        leftWing.position.set(-0.32, 0.58, 0);
        leftWing.add(makeMesh(getBox(0.68, 0.06, 0.38), darkMat, -0.34, 0, 0));
        body.add(leftWing);
        const rightWing = new THREE.Group();
        rightWing.position.set(0.32, 0.58, 0);
        rightWing.add(makeMesh(getBox(0.68, 0.06, 0.38), darkMat, 0.34, 0, 0));
        body.add(rightWing);
        root.userData.wings = [leftWing, rightWing];
    } else if (id === 'sparky') {
        // Real 3D Wheeled Siege Tesla Tank (Sparky!)
        body.add(makeMesh(getBox(1.15, 0.45, 1.35), woodMat, 0, 0.48, 0));
        for (const wx of [-0.66, 0.66]) {
            for (const wz of [-0.42, 0.42]) {
                body.add(makeMesh(getCyl(0.28, 0.28, 0.16, 10), darkMat, wx, 0.28, wz).rotateZ(Math.PI / 2));
            }
        }
        // Twin golden/copper Tesla coils + glowing electric plasma cannon!
        body.add(makeMesh(getCyl(0.2, 0.24, 0.95, 10), goldMat, -0.32, 0.95, 0.2).rotateX(Math.PI / 3));
        body.add(makeMesh(getCyl(0.2, 0.24, 0.95, 10), goldMat, 0.32, 0.95, 0.2).rotateX(Math.PI / 3));
        body.add(makeMesh(getSphere(0.34, 12, 10), getMat(0x7dd3fc, { emissive: 0x38bdf8, emissiveIntensity: 1.4 }), 0, 1.05, 0.72, false));
    } else if (id === 'firespirit') {
        // Blazing 3D Fire Spirit!
        body.add(makeMesh(getSphere(0.36, 12, 10), getMat(0xf97316, { emissive: 0xea580c, emissiveIntensity: 1.0 }), 0, 0.45, 0, false));
        body.add(makeMesh(getCone(0.3, 0.58, 8), getMat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 1.3 }), 0, 0.85, 0, false));
        body.add(makeMesh(getSphere(0.07, 6, 6), getMat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 1.2 }), -0.13, 0.5, 0.32, false));
        body.add(makeMesh(getSphere(0.07, 6, 6), getMat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 1.2 }), 0.13, 0.5, 0.32, false));
    } else if (id === 'hogrider' || id === 'prince' || id === 'darkprince' || id === 'ramrider') {
        // Real 3D Mounted Cavalry (Hog / White Steed / Dark Armored Steed / Horned Ram + Articulated Rider!)
        const isHog = id === 'hogrider';
        const isRam = id === 'ramrider';
        const isDark = id === 'darkprince';
        const mountMat = isHog ? getMat(0x9a3412, { roughness: 0.85 }) : (isRam ? getMat(0xf5f5f4, { roughness: 0.9 }) : (isDark ? ironMat : getMat(0xf8fafc, { roughness: 0.6 })));

        // Mount torso + head
        body.add(makeMesh(getBox(0.68, 0.56, 1.15), mountMat, 0, 0.58, 0));
        body.add(makeMesh(getBox(0.46, 0.44, 0.5), mountMat, 0, 0.76, 0.72));
        if (isHog) {
            // Tusks
            body.add(makeMesh(getCone(0.06, 0.25, 6), getMat(0xfef3c7), -0.18, 0.72, 1.0));
            body.add(makeMesh(getCone(0.06, 0.25, 6), getMat(0xfef3c7), 0.18, 0.72, 1.0));
        } else if (isRam) {
            // Curled Ram Horns!
            body.add(makeMesh(getCyl(0.09, 0.12, 0.45, 8), getMat(0xd6d3d1), -0.32, 0.88, 0.75).rotateZ(0.6));
            body.add(makeMesh(getCyl(0.09, 0.12, 0.45, 8), getMat(0xd6d3d1), 0.32, 0.88, 0.75).rotateZ(-0.6));
        }
        // 4 animated mount legs
        const lLeg = makeMesh(getBox(0.18, 0.42, 0.18), darkMat, -0.24, 0.21, 0.36);
        const rLeg = makeMesh(getBox(0.18, 0.42, 0.18), darkMat, 0.24, 0.21, 0.36);
        body.add(lLeg, rLeg);
        body.add(makeMesh(getBox(0.18, 0.42, 0.18), darkMat, -0.24, 0.21, -0.36));
        body.add(makeMesh(getBox(0.18, 0.42, 0.18), darkMat, 0.24, 0.21, -0.36));
        root.userData.leftLeg = lLeg;
        root.userData.rightLeg = rLeg;

        // Rider on top
        const riderMat = isDark ? ironMat : (id === 'prince' ? goldMat : teamMat);
        body.add(makeMesh(getBox(0.48, 0.56, 0.38), riderMat, 0, 1.12, -0.05));
        body.add(makeMesh(getSphere(0.24, 10, 10), isHog || isRam ? getMat(0x7c2d12) : skinMat, 0, 1.56, -0.05));
        if (isHog) {
            // Iconic Mohawk!
            body.add(makeMesh(getBox(0.12, 0.28, 0.36), darkMat, 0, 1.78, -0.05));
        } else if (isDark) {
            body.add(makeMesh(getCyl(0.27, 0.29, 0.38, 10), ironMat, 0, 1.58, -0.05));
        } else if (id === 'prince') {
            body.add(makeMesh(getCyl(0.26, 0.26, 0.24, 8), goldMat, 0, 1.74, -0.05));
        }

        // Rider Weapon Arm
        const rArm = new THREE.Group();
        rArm.position.set(0.36, 1.25, 0.05);
        if (id === 'prince') {
            rArm.add(makeMesh(getCone(0.14, 1.55, 8), goldMat, 0, 0.05, 0.75).rotateX(Math.PI / 2));
        } else if (isDark) {
            rArm.add(makeMesh(getCyl(0.05, 0.05, 0.85, 6), woodMat, 0, 0.25, 0.25));
            rArm.add(makeMesh(getSphere(0.24, 8, 8), steelMat, 0, 0.68, 0.3));
        } else if (isHog) {
            rArm.add(makeMesh(getCyl(0.06, 0.06, 0.72, 6), woodMat, 0, 0.25, 0.2));
            rArm.add(makeMesh(getBox(0.38, 0.26, 0.26), ironMat, 0, 0.62, 0.2));
        } else if (isRam) {
            rArm.add(makeMesh(getSphere(0.2, 8, 8), goldMat, 0, 0.35, 0.28));
        }
        body.add(rArm);
        root.userData.rightArm = rArm;

        if (isDark) {
            const shield = makeMesh(getCyl(0.38, 0.38, 0.1, 10), ironMat, -0.44, 1.12, 0.2);
            shield.rotation.z = Math.PI / 2;
            body.add(shield);
            root.userData.shieldMesh = shield;
        }
    } else {
        // ---- ARTICULATED 3D HUMANOID / TITAN / GOLEM / SKELETON / GOBLIN RIGS ----
        const isSkeleton = id === 'skarmy' || id === 'skeleton_token' || id === 'guards' || id === 'giantskeleton';
        const isGoblin = id === 'speargoblins' || id === 'goblin' || id === 'goblinbrawler' || id === 'dartgoblin';
        const isGolem = id === 'golem';
        const isPekka = id === 'pekka' || id === 'minipekka';
        const isMegaKnight = id === 'megaknight';
        const isBowler = id === 'bowler';

        const headSkin = isSkeleton ? getMat(0xf8fafc, { roughness: 0.75 })
            : (isGoblin ? getMat(0x22c55e, { roughness: 0.65 })
            : (isGolem ? getMat(0x57534e, { roughness: 0.95, flatShading: true })
            : (isBowler ? getMat(0x7c3aed, { roughness: 0.75 })
            : (isPekka ? getMat(0x312e81, { roughness: 0.3, metalness: 0.85 })
            : (isMegaKnight ? ironMat : skinMat)))));

        const armorMat = isPekka ? getMat(0x312e81, { roughness: 0.28, metalness: 0.85 })
            : (isMegaKnight ? getMat(0x1e293b, { roughness: 0.3, metalness: 0.85 })
            : (isGolem ? getMat(0x44403c, { roughness: 0.95, flatShading: true })
            : (id === 'witch' || id === 'nightwitch' ? getMat(0x581c87, { roughness: 0.65 })
            : (id === 'icewizard' ? getMat(0x0284c7, { roughness: 0.5 })
            : (id === 'giant' || id === 'royalgiant' ? getMat(0x92400e, { roughness: 0.8 })
            : teamMat)))));

        body.scale.setScalar(scale);

        // Legs (articulated!)
        const lLeg = makeMesh(getBox(0.2, 0.42, 0.2), darkMat, -0.16, 0.21, 0);
        const rLeg = makeMesh(getBox(0.2, 0.42, 0.2), darkMat, 0.16, 0.21, 0);
        body.add(lLeg, rLeg);
        root.userData.leftLeg = lLeg;
        root.userData.rightLeg = rLeg;

        // Torso
        const torsoW = isGolem || isMegaKnight || id === 'giant' || id === 'royalgiant' ? 0.78 : (isSkeleton ? 0.4 : 0.54);
        const torsoH = isGolem ? 0.72 : 0.58;
        body.add(makeMesh(getBox(torsoW, torsoH, 0.38), armorMat, 0, 0.42 + torsoH / 2, 0));
        // Team shoulder belt / sash
        body.add(makeMesh(getBox(torsoW + 0.06, 0.12, 0.42), teamGlow, 0, 0.68, 0));

        // Head
        const headY = 0.42 + torsoH + 0.26;
        body.add(makeMesh(getSphere(0.26, 10, 10), headSkin, 0, headY, 0));

        // Left & Right Arms (articulated!)
        const lArm = new THREE.Group();
        lArm.position.set(-(torsoW / 2 + 0.12), 0.42 + torsoH - 0.1, 0);
        lArm.add(makeMesh(getBox(0.18, 0.44, 0.18), armorMat, 0, -0.18, 0));
        body.add(lArm);

        const rArm = new THREE.Group();
        rArm.position.set(torsoW / 2 + 0.12, 0.42 + torsoH - 0.1, 0);
        rArm.add(makeMesh(getBox(0.18, 0.44, 0.18), armorMat, 0, -0.18, 0));
        body.add(rArm);

        root.userData.leftArm = lArm;
        root.userData.rightArm = rArm;

        // ---- ICONIC CARD-SPECIFIC 3D DETAILS, HELMETS & WEAPONS ----
        if (isPekka) {
            // Samurai Horns + Glowing Visor + Giant Broadsword!
            const glowCol = id === 'pekka' ? 0xe879f9 : 0x38bdf8;
            body.add(makeMesh(getCone(0.09, 0.36, 6), getMat(glowCol, { emissive: glowCol, emissiveIntensity: 0.9 }), -0.22, headY + 0.28, 0, false));
            body.add(makeMesh(getCone(0.09, 0.36, 6), getMat(glowCol, { emissive: glowCol, emissiveIntensity: 0.9 }), 0.22, headY + 0.28, 0, false));
            body.add(makeMesh(getBox(0.32, 0.1, 0.1), getMat(glowCol, { emissive: glowCol, emissiveIntensity: 1.4 }), 0, headY + 0.02, 0.24, false));
            rArm.add(makeMesh(getBox(0.12, 0.95, 0.22), steelMat, 0, -0.22, 0.36).rotateX(Math.PI / 3));
        } else if (isMegaKnight) {
            // Giant Spiked Gauntlet Maces on BOTH fists + Horned Dark Visor!
            body.add(makeMesh(getBox(0.34, 0.1, 0.1), getMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 1.0 }), 0, headY, 0.24, false));
            lArm.add(makeMesh(getSphere(0.26, 8, 8), ironMat, 0, -0.4, 0.14));
            rArm.add(makeMesh(getSphere(0.26, 8, 8), ironMat, 0, -0.4, 0.14));
        } else if (isGolem) {
            // Glowing Purple Elixir Crystals embedded in Rocky Back!
            const crystalMat = getMat(0xd946ef, { emissive: 0xa855f7, emissiveIntensity: 1.1 });
            body.add(makeMesh(getCone(0.16, 0.45, 5), crystalMat, -0.24, 1.25, -0.18, false));
            body.add(makeMesh(getCone(0.14, 0.38, 5), crystalMat, 0.22, 1.2, -0.15, false));
        } else if (id === 'royalgiant') {
            // Golden Crown + Massive Shoulder-Mounted Iron Cannon!
            body.add(makeMesh(getCyl(0.24, 0.2, 0.22, 6), goldMat, 0, headY + 0.24, 0));
            const rgCannon = makeMesh(getCyl(0.22, 0.26, 1.15, 10), ironMat, 0.12, 0.0, 0.42);
            rgCannon.rotation.x = Math.PI / 2;
            rArm.add(rgCannon);
        } else if (id === 'knight') {
            body.add(makeMesh(getCyl(0.28, 0.28, 0.28, 10), steelMat, 0, headY + 0.14, 0));
            rArm.add(makeMesh(getBox(0.09, 0.82, 0.14), steelMat, 0, -0.2, 0.32).rotateX(Math.PI / 3));
        } else if (id === 'valkyrie') {
            // Ginger hair + Double-sided Battle Axe!
            body.add(makeMesh(getSphere(0.28, 8, 8), getMat(0xea580c), 0, headY + 0.08, -0.06));
            rArm.add(makeMesh(getCyl(0.05, 0.05, 1.0, 6), woodMat, 0, -0.2, 0.3).rotateX(Math.PI / 2.5));
            rArm.add(makeMesh(getBox(0.48, 0.1, 0.32), steelMat, 0, -0.25, 0.72));
        } else if (id === 'wizard' || id === 'icewizard' || id === 'ewiz') {
            const orbCol = id === 'wizard' ? 0xf97316 : (id === 'icewizard' ? 0x7dd3fc : 0x38bdf8);
            const orbMat = getMat(orbCol, { emissive: orbCol, emissiveIntensity: 1.3 });
            lArm.add(makeMesh(getSphere(0.16, 8, 8), orbMat, 0, -0.38, 0.16, false));
            rArm.add(makeMesh(getSphere(0.16, 8, 8), orbMat, 0, -0.38, 0.16, false));
            if (id === 'wizard') body.add(makeMesh(getCone(0.32, 0.45, 8), teamMat, 0, headY + 0.22, 0));
            else body.add(makeMesh(getCone(0.26, 0.38, 6), getMat(id === 'icewizard' ? 0xbae6fd : 0x1e293b), 0, headY + 0.24, 0));
        } else if (id === 'witch' || id === 'nightwitch') {
            const staffCol = id === 'nightwitch' ? 0xe879f9 : 0xc084fc;
            body.add(makeMesh(getCone(0.3, 0.42, 8), getMat(0x3b0764), 0, headY + 0.2, 0));
            rArm.add(makeMesh(getCyl(0.045, 0.045, 1.1, 6), woodMat, 0, -0.05, 0.2));
            rArm.add(makeMesh(getSphere(0.16, 8, 8), getMat(staffCol, { emissive: staffCol, emissiveIntensity: 1.3 }), 0, 0.52, 0.2, false));
        } else if (id === 'musketeer' || id === 'hunter' || id === 'firecracker') {
            body.add(makeMesh(getCyl(0.34, 0.34, 0.18, 10), id === 'firecracker' ? getMat(0xe11d48) : darkMat, 0, headY + 0.2, 0));
            const gun = makeMesh(getCyl(0.08, 0.1, 0.95, 8), id === 'firecracker' ? goldMat : ironMat, 0, -0.15, 0.42);
            gun.rotation.x = Math.PI / 2;
            rArm.add(gun);
        } else if (id === 'princess' || id === 'archers' || id === 'magicarcher') {
            const bowCol = id === 'magicarcher' ? 0x22d3ee : 0x92400e;
            body.add(makeMesh(getCyl(0.24, 0.2, 0.2, 8), id === 'princess' ? goldMat : (id === 'archers' ? getMat(0xec4899) : getMat(0x0f766e)), 0, headY + 0.2, 0));
            rArm.add(makeMesh(getCyl(0.045, 0.045, 0.78, 6), getMat(bowCol, { emissive: id === 'magicarcher' ? 0x06b6d4 : 0x000000, emissiveIntensity: 1.0 }), 0, -0.12, 0.35));
        } else if (id === 'dartgoblin') {
            // Tribal wooden mask + long bamboo blowpipe!
            body.add(makeMesh(getBox(0.36, 0.36, 0.18), woodMat, 0, headY, 0.2));
            rArm.add(makeMesh(getCyl(0.045, 0.045, 1.05, 6), getMat(0x15803d), 0, -0.05, 0.5).rotateX(Math.PI / 2));
        } else if (id === 'giantskeleton') {
            body.add(makeMesh(getBox(0.46, 0.2, 0.46), getMat(0x1e3a8a), 0, headY + 0.22, 0));
            // Huge Black Bomb with Glowing Fuse!
            body.add(makeMesh(getSphere(0.4, 10, 10), ironMat, 0, 0.85, -0.38));
            body.add(makeMesh(getSphere(0.1, 6, 6), getMat(0xfef08a, { emissive: 0xf97316, emissiveIntensity: 1.5 }), 0, 1.3, -0.38, false));
        } else if (id === 'bowler') {
            rArm.add(makeMesh(getSphere(0.36, 10, 10), getMat(0x64748b, { flatShading: true }), -0.1, -0.22, 0.38));
        } else if (id === 'executioner') {
            body.add(makeMesh(getSphere(0.29, 8, 8), darkMat, 0, headY + 0.05, 0));
            rArm.add(makeMesh(getCyl(0.34, 0.34, 0.07, 10), steelMat, 0, -0.15, 0.42));
        } else if (id === 'miner') {
            body.add(makeMesh(getCyl(0.29, 0.3, 0.2, 10), goldMat, 0, headY + 0.18, 0));
            body.add(makeMesh(getSphere(0.09, 6, 6), getMat(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 1.4 }), 0, headY + 0.34, 0.18, false));
            rArm.add(makeMesh(getCyl(0.05, 0.05, 0.85, 6), woodMat, 0, -0.18, 0.28).rotateX(Math.PI / 3));
        } else if (id === 'lumberjack') {
            body.add(makeMesh(getBox(0.38, 0.22, 0.38), getMat(0x78350f), 0, headY + 0.2, 0));
            body.add(makeMesh(getCyl(0.14, 0.14, 0.35, 8), getMat(0xd946ef, { emissive: 0xa855f7, emissiveIntensity: 1.0 }), 0, 0.8, -0.28, false));
            rArm.add(makeMesh(getBox(0.1, 0.72, 0.24), steelMat, 0, -0.2, 0.3).rotateX(Math.PI / 3));
        } else if (id === 'guards') {
            const shield = makeMesh(getCyl(0.32, 0.32, 0.08, 10), steelMat, -0.12, -0.18, 0.22);
            shield.rotation.x = Math.PI / 2;
            lArm.add(shield);
            root.userData.shieldMesh = shield;
            rArm.add(makeMesh(getCyl(0.04, 0.04, 1.05, 6), woodMat, 0, -0.1, 0.38).rotateX(Math.PI / 2.6));
        } else if (isGoblin) {
            // Pointy green goblin ears!
            body.add(makeMesh(getCone(0.09, 0.32, 5), getMat(0x22c55e), -0.34, headY, 0).rotateZ(1.1));
            body.add(makeMesh(getCone(0.09, 0.32, 5), getMat(0x22c55e), 0.34, headY, 0).rotateZ(-1.1));
            if (id === 'speargoblins') {
                rArm.add(makeMesh(getCyl(0.04, 0.04, 1.0, 6), woodMat, 0, -0.1, 0.35).rotateX(Math.PI / 2.8));
            }
        }
    }

    // Golden Charge Aura (Dark Prince & Ram Rider)
    const chargeAura = new THREE.Mesh(
        new THREE.RingGeometry(ringR * 0.95, ringR * 1.32, 20),
        getMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 1.2, transparent: true, opacity: 0.85 })
    );
    chargeAura.rotation.x = -Math.PI / 2;
    chargeAura.position.y = 0.07;
    chargeAura.visible = false;
    root.add(chargeAura);

    // Translucent 3D Ice Block when Frozen
    const iceBlock = makeMesh(
        getBox(ringR * 2.1, Math.max(1.2, scale * 1.45), ringR * 2.1),
        getMat(0x7dd3fc, { roughness: 0.12, transparent: true, opacity: 0.46, emissive: 0x38bdf8, emissiveIntensity: 0.4 }),
        0, Math.max(0.6, scale * 0.72), 0, false
    );
    iceBlock.visible = false;
    root.add(iceBlock);

    root.userData.body = body;
    root.userData.baseRing = baseRing;
    root.userData.chargeAura = chargeAura;
    root.userData.iceBlock = iceBlock;
    return root;
}

// ==================== 4. REAL 3D PROJECTILES ====================
export function buildProjectile3D(p) {
    const THREE = getTHREE();
    const g = new THREE.Group();

    if (p.kind === 'barrel') {
        const cyl = makeMesh(getCyl(0.32, 0.32, 0.72, 10), getMat(0x92400e, { roughness: 0.8 }), 0, 0, 0);
        cyl.rotation.z = Math.PI / 2;
        g.add(cyl);
        g.add(makeMesh(getCyl(0.34, 0.34, 0.1, 10), getMat(0x334155, { metalness: 0.8 }), 0, 0, 0).rotateZ(Math.PI / 2));
        return g;
    }

    if (p.kind === 'fireball') {
        if (p.isRocket) {
            // Real 3D Warhead Rocket with nosecone, fins & glowing exhaust!
            const body = makeMesh(getCyl(0.24, 0.26, 1.0, 10), getMat(0xe2e8f0, { metalness: 0.5, roughness: 0.35 }), 0, 0, 0);
            body.rotation.x = Math.PI / 2;
            g.add(body);
            const nose = makeMesh(getCone(0.24, 0.45, 10), getMat(0xdc2626, { roughness: 0.4 }), 0, 0, 0.72);
            nose.rotation.x = Math.PI / 2;
            g.add(nose);
            g.add(makeMesh(getSphere(0.28, 8, 8), getMat(0xfef08a, { emissive: 0xf97316, emissiveIntensity: 1.6 }), 0, 0, -0.62, false));
            return g;
        }
        if (p.isArrows) {
            // Cluster of 5 flying 3D arrows!
            const woodMat = getMat(0xb45309);
            const tipMat = getMat(0xe2e8f0, { metalness: 0.8 });
            for (const [ox, oz] of [[0, 0], [-0.45, -0.25], [0.45, -0.25], [-0.25, 0.32], [0.25, 0.32]]) {
                const shaft = makeMesh(getCyl(0.035, 0.035, 0.85, 5), woodMat, ox, 0, oz, false);
                shaft.rotation.x = Math.PI / 2;
                g.add(shaft);
                const tip = makeMesh(getCone(0.07, 0.18, 5), tipMat, ox, 0, oz + 0.48, false);
                tip.rotation.x = Math.PI / 2;
                g.add(tip);
            }
            return g;
        }
        // Blazing 3D Fireball!
        g.add(makeMesh(getSphere(0.45, 12, 10), getMat(0xfef08a, { emissive: 0xf97316, emissiveIntensity: 1.5 }), 0, 0, 0, false));
        g.add(makeMesh(getSphere(0.58, 10, 8), getMat(0xef4444, { emissive: 0xea580c, emissiveIntensity: 1.0, transparent: true, opacity: 0.45 }), 0, 0, 0, false));
        return g;
    }

    if (p.kind === 'boomerang') {
        g.add(makeMesh(getCyl(0.46, 0.46, 0.08, 12), getMat(0xf8fafc, { metalness: 0.85, roughness: 0.2 }), 0, 0, 0));
        return g;
    }

    if (p.kind === 'pierce_arrow') {
        const bolt = makeMesh(getCyl(0.055, 0.055, 1.25, 6), getMat(0x67e8f9, { emissive: 0x06b6d4, emissiveIntensity: 1.5 }), 0, 0, 0, false);
        bolt.rotation.x = Math.PI / 2;
        g.add(bolt);
        return g;
    }

    if (p.kind === 'hunter_pellet' || p.kind === 'fc_spark') {
        const col = p.kind === 'fc_spark' ? 0xfb7185 : 0xfbbf24;
        g.add(makeMesh(getSphere(0.12, 6, 6), getMat(col, { emissive: col, emissiveIntensity: 1.3 }), 0, 0, 0, false));
        return g;
    }

    // Standard ranged shots by style
    const st = p.style || 'orb';
    if (st === 'mortar_shell' || st === 'bomb' || st === 'cannonball') {
        g.add(makeMesh(getSphere(st === 'cannonball' ? 0.22 : 0.3, 10, 8), getMat(0x1e293b, { metalness: 0.75, roughness: 0.35 }), 0, 0, 0));
        if (st !== 'cannonball') {
            g.add(makeMesh(getSphere(0.09, 6, 6), getMat(0xfef08a, { emissive: 0xf97316, emissiveIntensity: 1.5 }), 0, 0.32, 0, false));
        }
    } else if (st === 'sparky') {
        g.add(makeMesh(getSphere(0.42, 10, 10), getMat(0xe0f2fe, { emissive: 0x38bdf8, emissiveIntensity: 1.8 }), 0, 0, 0, false));
    } else if (st === 'lightning') {
        g.add(makeMesh(getSphere(0.18, 8, 8), getMat(0xbae6fd, { emissive: 0x38bdf8, emissiveIntensity: 1.7 }), 0, 0, 0, false));
    } else if (st === 'fireorb' || st === 'princess' || st === 'firecracker') {
        const c = st === 'fireorb' ? 0xf97316 : 0xfb7185;
        g.add(makeMesh(getSphere(0.22, 8, 8), getMat(0xfef08a, { emissive: c, emissiveIntensity: 1.5 }), 0, 0, 0, false));
    } else if (st === 'iceshard') {
        g.add(makeMesh(getCone(0.14, 0.45, 5), getMat(0xbae6fd, { emissive: 0x38bdf8, emissiveIntensity: 1.1 }), 0, 0, 0, false).rotateX(Math.PI / 2));
    } else if (st === 'magicorb') {
        g.add(makeMesh(getSphere(0.2, 8, 8), getMat(0xe879f9, { emissive: 0xa855f7, emissiveIntensity: 1.4 }), 0, 0, 0, false));
    } else if (st === 'bola') {
        g.add(makeMesh(getSphere(0.13, 6, 6), getMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.9 }), -0.22, 0, 0, false));
        g.add(makeMesh(getSphere(0.13, 6, 6), getMat(0xfacc15, { emissive: 0xf59e0b, emissiveIntensity: 0.9 }), 0.22, 0, 0, false));
        g.add(makeMesh(getBox(0.44, 0.04, 0.04), getMat(0xfde047), 0, 0, 0, false));
    } else if (st === 'dart') {
        g.add(makeMesh(getCyl(0.04, 0.04, 0.55, 6), getMat(0x4ade80, { emissive: 0x22c55e, emissiveIntensity: 1.2 }), 0, 0, 0, false).rotateX(Math.PI / 2));
    } else if (st === 'arrow' || st === 'spear' || st === 'xbow_bolt') {
        const col = st === 'xbow_bolt' ? 0xfde047 : 0xd97706;
        g.add(makeMesh(getCyl(0.035, 0.035, 0.65, 5), getMat(col, { emissive: st === 'xbow_bolt' ? 0xfacc15 : 0x000000, emissiveIntensity: 0.8 }), 0, 0, 0, false).rotateX(Math.PI / 2));
    } else {
        g.add(makeMesh(getSphere(0.15, 8, 8), getMat(p.color || 0xfde047, { emissive: p.color || 0xfacc15, emissiveIntensity: 1.0 }), 0, 0, 0, false));
    }
    return g;
}
