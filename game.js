// --- CONSTANTS & CONFIGS ---
const BLOCK_SIZE = 1;
const CHUNK_SIZE = 16;
const WORLD_HEIGHT = 16;
const VIEW_DISTANCE = 2; // radius of chunks loaded around the player

// Block definitions
const BLOCKS = {
    grass:  { id: 1, name: 'Grass',  colors: { top: 0x5c8f2b, side: 0x866043, bottom: 0x5c4033 }, icon: '🌿' },
    dirt:   { id: 2, name: 'Dirt',   colors: { top: 0x866043, side: 0x866043, bottom: 0x866043 }, icon: '🟫' },
    stone:  { id: 3, name: 'Stone',  colors: { top: 0x808080, side: 0x808080, bottom: 0x808080 }, icon: '🪨' },
    wood:   { id: 4, name: 'Wood',   colors: { top: 0xb5651d, side: 0x8b5a2b, bottom: 0xb5651d }, icon: '🪵' },
    leaves: { id: 5, name: 'Leaves', colors: { top: 0x2e8b57, side: 0x2e8b57, bottom: 0x2e8b57 }, icon: '🍃' },
    brick:  { id: 6, name: 'Brick',  colors: { top: 0xb22222, side: 0xb22222, bottom: 0xb22222 }, icon: '🧱' },
    sand:   { id: 7, name: 'Sand',   colors: { top: 0xf4a460, side: 0xf4a460, bottom: 0xf4a460 }, icon: '🏜️' },
    water:  { id: 8, name: 'Water',  colors: { top: 0x1e90ff, side: 0x1e90ff, bottom: 0x1e90ff }, icon: '💧' },
    glass:  { id: 9, name: 'Glass',  colors: { top: 0xe0ffff, side: 0xe0ffff, bottom: 0xe0ffff }, icon: '💎' },
    gold:   { id: 10, name: 'Gold',  colors: { top: 0xffd700, side: 0xffd700, bottom: 0xffd700 }, icon: '🪙' }
};

// Map hotbar index to block names
let hotbar = ['grass', 'dirt', 'stone', 'wood', 'leaves'];
let activeSlotIndex = 0;

// --- INITIALIZE THREE.JS ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7ec0ee); // sky blue
scene.fog = new THREE.FogExp2(0x7ec0ee, 0.015);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('canvas-container').appendChild(renderer.domElement);

// --- LIGHTS ---
const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
dirLight.position.set(20, 40, 20);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 1024;
dirLight.shadow.mapSize.height = 1024;
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far = 150;
const d = 40;
dirLight.shadow.camera.left = -d;
dirLight.shadow.camera.right = d;
dirLight.shadow.camera.top = d;
dirLight.shadow.camera.bottom = -d;
scene.add(dirLight);

// --- WORLD DATA STRUCTURE ---
// We store blocks in a Map with key: "x,y,z" -> blockTypeId
const worldMap = new Map();
const loadedChunks = new Set();
const chunkMeshes = new Map(); // key: "cx,cz" -> array of mesh objects or single merged group

// Shared geometries for performance
const cubeGeo = new THREE.BoxGeometry(BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE);

// Materials cached by block ID to avoid duplicate creations
const materialCache = {};
function getBlockMaterials(blockType) {
    if (materialCache[blockType]) return materialCache[blockType];
    
    const info = BLOCKS[blockType];
    const topMat = new THREE.MeshLambertMaterial({ color: info.colors.top });
    const sideMat = new THREE.MeshLambertMaterial({ color: info.colors.side });
    const bottomMat = new THREE.MeshLambertMaterial({ color: info.colors.bottom });
    
    // Glass or Water transparency
    if (blockType === 'glass') {
        topMat.transparent = true;
        topMat.opacity = 0.6;
        sideMat.transparent = true;
        sideMat.opacity = 0.6;
        bottomMat.transparent = true;
        bottomMat.opacity = 0.6;
    } else if (blockType === 'water') {
        topMat.transparent = true;
        topMat.opacity = 0.8;
        sideMat.transparent = true;
        sideMat.opacity = 0.8;
        bottomMat.transparent = true;
        bottomMat.opacity = 0.8;
    }

    // Order of materials in BoxGeometry: right, left, top, bottom, front, back
    const mats = [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat];
    materialCache[blockType] = mats;
    return mats;
}

// Simple deterministic pseudo-random generator for procedural noise
function createNoise(x, z) {
    // Basic sine wave terrain noise
    let height = Math.sin(x * 0.05) * 4 + Math.cos(z * 0.05) * 4;
    height += Math.sin(x * 0.15 + z * 0.1) * 1.5;
    return Math.floor(height + 6); // Ground starts around y = 6
}

// Generate chunk data
function generateChunkData(cx, cz) {
    const startX = cx * CHUNK_SIZE;
    const startZ = cz * CHUNK_SIZE;

    for (let x = 0; x < CHUNK_SIZE; x++) {
        for (let z = 0; z < CHUNK_SIZE; z++) {
            const worldX = startX + x;
            const worldZ = startZ + z;
            const height = createNoise(worldX, worldZ);

            // Fill block columns
            for (let y = 0; y < WORLD_HEIGHT; y++) {
                let blockType = null;
                if (y === height) {
                    blockType = 'grass';
                } else if (y < height && y >= height - 3) {
                    blockType = 'dirt';
                } else if (y < height - 3) {
                    blockType = 'stone';
                }

                if (blockType) {
                    worldMap.set(`${worldX},${y},${worldZ}`, blockType);
                }
            }

            // Procedural Tree generation
            if (Math.random() < 0.015 && height > 4) {
                const treeH = 4 + Math.floor(Math.random() * 3);
                // Trunk
                for (let ty = 1; ty <= treeH; ty++) {
                    worldMap.set(`${worldX},${height + ty},${worldZ}`, 'wood');
                }
                // Leaves
                const leafRadius = 2;
                for (let lx = -leafRadius; lx <= leafRadius; lx++) {
                    for (let ly = -1; ly <= 1; ly++) {
                        for (let lz = -leafRadius; lz <= leafRadius; lz++) {
                            // Don't place leaves beyond some bounds for roundness
                            if (Math.abs(lx) + Math.abs(ly) + Math.abs(lz) > 3.5) continue;
                            const leafX = worldX + lx;
                            const leafY = height + treeH + ly;
                            const leafZ = worldZ + lz;
                            // Check if empty
                            const key = `${leafX},${leafY},${leafZ}`;
                            if (!worldMap.has(key)) {
                                worldMap.set(key, 'leaves');
                            }
                        }
                    }
                }
            }
        }
    }
}

// Render Chunk in Three.js (uses local face visibility check to speed up rendering)
function buildChunkMesh(cx, cz) {
    const chunkKey = `${cx},${cz}`;
    if (chunkMeshes.has(chunkKey)) {
        removeChunkMesh(cx, cz);
    }

    const startX = cx * CHUNK_SIZE;
    const startZ = cz * CHUNK_SIZE;
    const meshes = [];
    const group = new THREE.Group();

    for (let x = 0; x < CHUNK_SIZE; x++) {
        for (let z = 0; z < CHUNK_SIZE; z++) {
            const worldX = startX + x;
            const worldZ = startZ + z;

            for (let y = 0; y < WORLD_HEIGHT; y++) {
                const key = `${worldX},${y},${worldZ}`;
                const blockType = worldMap.get(key);

                if (blockType) {
                    // Face culling optimization: only render block if at least one face is exposed
                    const hasNeighbor = 
                        worldMap.has(`${worldX+1},${y},${worldZ}`) &&
                        worldMap.has(`${worldX-1},${y},${worldZ}`) &&
                        worldMap.has(`${worldX},${y+1},${worldZ}`) &&
                        worldMap.has(`${worldX},${y-1},${worldZ}`) &&
                        worldMap.has(`${worldX},${y},${worldZ+1}`) &&
                        worldMap.has(`${worldX},${y},${worldZ-1}`);

                    if (!hasNeighbor) {
                        const mats = getBlockMaterials(blockType);
                        const mesh = new THREE.Mesh(cubeGeo, mats);
                        mesh.position.set(worldX + 0.5, y + 0.5, worldZ + 0.5);
                        mesh.castShadow = true;
                        mesh.receiveShadow = true;
                        mesh.userData = { blockKey: key, blockType: blockType };
                        group.add(mesh);
                        meshes.push(mesh);
                    }
                }
            }
        }
    }

    scene.add(group);
    chunkMeshes.set(chunkKey, { group: group, meshes: meshes });
}

function removeChunkMesh(cx, cz) {
    const chunkKey = `${cx},${cz}`;
    if (chunkMeshes.has(chunkKey)) {
        const chunkData = chunkMeshes.get(chunkKey);
        scene.remove(chunkData.group);
        // Dispose of child geometries / references if any (the standard BoxGeo is shared, so don't dispose it)
        chunkMeshes.delete(chunkKey);
    }
}

// Load chunks around a specific position
function updateLoadedChunks(playerX, playerZ) {
    const currentChunkX = Math.floor(playerX / CHUNK_SIZE);
    const currentChunkZ = Math.floor(playerZ / CHUNK_SIZE);

    const neededChunks = new Set();

    for (let dx = -VIEW_DISTANCE; dx <= VIEW_DISTANCE; dx++) {
        for (let dz = -VIEW_DISTANCE; dz <= VIEW_DISTANCE; dz++) {
            const cx = currentChunkX + dx;
            const cz = currentChunkZ + dz;
            const key = `${cx},${cz}`;
            neededChunks.add(key);

            if (!loadedChunks.has(key)) {
                generateChunkData(cx, cz);
                loadedChunks.add(key);
            }
        }
    }

    // Build or rebuild needed chunk meshes
    for (const key of neededChunks) {
        if (!chunkMeshes.has(key)) {
            const [cx, cz] = key.split(',').map(Number);
            buildChunkMesh(cx, cz);
        }
    }

    // Remove old chunk meshes that are too far
    for (const key of chunkMeshes.keys()) {
        if (!neededChunks.has(key)) {
            const [cx, cz] = key.split(',').map(Number);
            removeChunkMesh(cx, cz);
        }
    }
}

// Rebuild specific chunks when block layout changes
function rebuildChunkAt(wx, wz) {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    buildChunkMesh(cx, cz);
    
    // Also rebuild neighbors if we are on the edge
    const rx = wx - cx * CHUNK_SIZE;
    const rz = wz - cz * CHUNK_SIZE;
    if (rx === 0) buildChunkMesh(cx - 1, cz);
    if (rx === CHUNK_SIZE - 1) buildChunkMesh(cx + 1, cz);
    if (rz === 0) buildChunkMesh(cx, cz - 1);
    if (rz === CHUNK_SIZE - 1) buildChunkMesh(cx, cz + 1);
}

// --- PLAYER CONTROLS & PHYSICS ---
const player = {
    position: new THREE.Vector3(8, 15, 8), // Start high up
    velocity: new THREE.Vector3(),
    rotation: new THREE.Vector3(),
    width: 0.6,
    height: 1.8,
    speed: 6.0,
    jumpForce: 7.5,
    onGround: false
};

camera.position.copy(player.position);

const keys = {};
let isPointerLocked = false;

// Event listeners for keys
window.addEventListener('keydown', (e) => {
    keys[e.code] = true;

    // Handle quick-select Hotbar via number keys 1-5
    if (e.code >= 'Digit1' && e.code <= 'Digit5') {
        const slot = parseInt(e.code.replace('Digit', '')) - 1;
        setActiveSlot(slot);
    }

    // E key toggles complete inventory list
    if (e.code === 'KeyE') {
        toggleInventory();
    }

    // R key respawns player
    if (e.code === 'KeyR') {
        respawnPlayer();
    }
});

window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
});

// Pointer Lock setup
const menu = document.getElementById('menu-container');
const playBtn = document.getElementById('play-button');

playBtn.addEventListener('click', () => {
    document.body.requestPointerLock();
});

document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === document.body) {
        menu.style.display = 'none';
        isPointerLocked = true;
    } else {
        // If inventory isn't open, show pause menu
        if (document.getElementById('inventory-container').style.display !== 'flex') {
            menu.style.display = 'flex';
        }
        isPointerLocked = false;
    }
});

// Look around mechanics
const euler = new THREE.Euler(0, 0, 0, 'YXZ');
window.addEventListener('mousemove', (e) => {
    if (!isPointerLocked) return;

    const mouseSensitivity = 0.0025;
    euler.setFromQuaternion(camera.quaternion);

    euler.y -= e.clientX === undefined ? e.movementX * mouseSensitivity : 0;
    euler.x -= e.clientY === undefined ? e.movementY * mouseSensitivity : 0;

    // Constrain pitch so player cannot flip upside down
    euler.x = Math.max(-Math.PI / 2.05, Math.min(Math.PI / 2.05, euler.x));

    camera.quaternion.setFromEuler(euler);
});

// Break or Place Blocks using Raycasting
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2(0, 0); // Center screen crosshair

window.addEventListener('mousedown', (e) => {
    if (!isPointerLocked) return;

    // Perform Raycast
    raycaster.setFromCamera(mouse, camera);
    
    // Collect all meshes inside visible chunks
    const listMeshes = [];
    for (const chunk of chunkMeshes.values()) {
        listMeshes.push(...chunk.meshes);
    }

    const intersects = raycaster.intersectObjects(listMeshes);

    if (intersects.length > 0) {
        const hit = intersects[0];
        // Break only if within reach distance (e.g., 5 blocks)
        if (hit.distance < 6.5) {
            if (e.button === 0) {
                // LEFT CLICK -> BREAK BLOCK
                const blockKey = hit.object.userData.blockKey;
                const [bx, by, bz] = blockKey.split(',').map(Number);
                worldMap.delete(blockKey);
                rebuildChunkAt(bx, bz);
            } else if (e.button === 2) {
                // RIGHT CLICK -> PLACE BLOCK
                // The normal of the intersected face tells us which side to place the block
                const normal = hit.face.normal.clone();
                // We need to apply block's rotation orientation to global normal
                normal.transformDirection(hit.object.matrixWorld);

                const blockKey = hit.object.userData.blockKey;
                const [bx, by, bz] = blockKey.split(',').map(Number);
                
                const targetX = bx + Math.round(normal.x);
                const targetY = by + Math.round(normal.y);
                const targetZ = bz + Math.round(normal.z);

                const targetKey = `${targetX},${targetY},${targetZ}`;

                // Don't place inside player bounding box
                const pMinX = player.position.x - player.width / 2;
                const pMaxX = player.position.x + player.width / 2;
                const pMinZ = player.position.z - player.width / 2;
                const pMaxZ = player.position.z + player.width / 2;
                const pMinY = player.position.y - player.height;
                const pMaxY = player.position.y;

                const intersectsPlayer = (
                    targetX + 1 > pMinX && targetX < pMaxX &&
                    targetZ + 1 > pMinZ && targetZ < pMaxZ &&
                    targetY + 1 > pMinY && targetY < pMaxY
                );

                if (!worldMap.has(targetKey) && !intersectsPlayer && targetY >= 0 && targetY < WORLD_HEIGHT) {
                    const blockToPlace = hotbar[activeSlotIndex];
                    worldMap.set(targetKey, blockToPlace);
                    rebuildChunkAt(targetX, targetZ);
                }
            }
        }
    }
});

// Disable right-click context menu in the browser
window.addEventListener('contextmenu', (e) => e.preventDefault());

// Physics engine with AABB block collisions
function checkCollisions(pos, vel, dt) {
    // Check collisions independently on X, Y, Z axes
    const playerRadius = player.width / 2;
    const nextPos = pos.clone().add(vel.clone().multiplyScalar(dt));

    // Y Axis Collision (Gravity/Jumping)
    player.onGround = false;
    
    // Check blocks in local player neighborhood
    const minX = Math.floor(nextPos.x - playerRadius);
    const maxX = Math.floor(nextPos.x + playerRadius);
    const minZ = Math.floor(nextPos.z - playerRadius);
    const maxZ = Math.floor(nextPos.z + playerRadius);
    const minY = Math.floor(nextPos.y - player.height - 0.1);
    const maxY = Math.ceil(nextPos.y + 0.1);

    // Collision on Y axis
    for (let x = minX; x <= maxX; x++) {
        for (let z = minZ; z <= maxZ; z++) {
            // Check below feet
            const checkY = Math.floor(nextPos.y - player.height);
            if (worldMap.has(`${x},${checkY},${z}`)) {
                if (nextPos.y - player.height < checkY + 1) {
                    nextPos.y = checkY + 1 + player.height;
                    player.velocity.y = 0;
                    player.onGround = true;
                }
            }
            // Check above head
            const headY = Math.floor(nextPos.y);
            if (worldMap.has(`${x},${headY},${z}`)) {
                if (nextPos.y > headY) {
                    nextPos.y = headY;
                    player.velocity.y = 0;
                }
            }
        }
    }

    // Recalculate Y range after Y collision adjustment
    const currentYMin = Math.floor(nextPos.y - player.height + 0.1);
    const currentYMax = Math.floor(nextPos.y - 0.1);
    
    // Recalculate X range for X-axis collision
    const currentXMin = Math.floor(nextPos.x - playerRadius);
    const currentXMax = Math.floor(nextPos.x + playerRadius);
    
    // Recalculate Z range for Z-axis collision  
    const currentZMin = Math.floor(nextPos.z - playerRadius);
    const currentZMax = Math.floor(nextPos.z + playerRadius);

    // Collision on X axis
    for (let y = currentYMin; y <= currentYMax; y++) {
        for (let z = currentZMin; z <= currentZMax; z++) {
            // Movement to the right (positive X)
            if (vel.x > 0) {
                const checkX = Math.floor(nextPos.x + playerRadius);
                if (worldMap.has(`${checkX},${y},${z}`)) {
                    nextPos.x = checkX - playerRadius;
                    player.velocity.x = 0;
                }
            }
            // Movement to the left (negative X)
            else if (vel.x < 0) {
                const checkX = Math.floor(nextPos.x - playerRadius);
                if (worldMap.has(`${checkX},${y},${z}`)) {
                    nextPos.x = checkX + 1 + playerRadius;
                    player.velocity.x = 0;
                }
            }
        }
    }

    // Collision on Z axis
    for (let y = currentYMin; y <= currentYMax; y++) {
        for (let x = currentXMin; x <= currentXMax; x++) {
            // Movement forwards (positive Z)
            if (vel.z > 0) {
                const checkZ = Math.floor(nextPos.z + playerRadius);
                if (worldMap.has(`${x},${y},${checkZ}`)) {
                    nextPos.z = checkZ - playerRadius;
                    player.velocity.z = 0;
                }
            }
            // Movement backwards (negative Z)
            else if (vel.z < 0) {
                const checkZ = Math.floor(nextPos.z - playerRadius);
                if (worldMap.has(`${x},${y},${checkZ}`)) {
                    nextPos.z = checkZ + 1 + playerRadius;
                    player.velocity.z = 0;
                }
            }
        }
    }

    player.position.copy(nextPos);
}

// Respawn player at the top of the safe center column
function respawnPlayer() {
    player.position.set(8, 15, 8);
    player.velocity.set(0, 0, 0);
    camera.position.copy(player.position);
}

// --- HUD & INTERFACE ---
function setActiveSlot(index) {
    if (index < 0 || index > 4) return;
    activeSlotIndex = index;
    
    const slots = document.querySelectorAll('.hotbar-slot');
    slots.forEach(slot => slot.classList.remove('active'));
    
    const activeSlot = document.querySelector(`.hotbar-slot[data-slot="${index}"]`);
    if (activeSlot) activeSlot.classList.add('active');
}

// Fill HUD slots initially
function initHotbarHUD() {
    const slots = document.querySelectorAll('.hotbar-slot');
    slots.forEach((slot, idx) => {
        const blockName = hotbar[idx];
        const blockInfo = BLOCKS[blockName];
        slot.querySelector('.icon').innerText = blockInfo.icon;
        slot.querySelector('.label').innerText = blockInfo.name;
    });
}

// Inventory Screen mechanics
const invContainer = document.getElementById('inventory-container');
const invGrid = document.getElementById('inventory-grid');
const closeInvBtn = document.getElementById('close-inventory-btn');

function populateInventoryGrid() {
    invGrid.innerHTML = '';
    Object.keys(BLOCKS).forEach(key => {
        const block = BLOCKS[key];
        const slot = document.createElement('div');
        slot.className = 'inv-slot';
        slot.innerHTML = `
            <span class="icon">${block.icon}</span>
            <span class="name">${block.name}</span>
        `;
        slot.addEventListener('click', () => {
            // Replace currently selected hotbar slot with this block
            hotbar[activeSlotIndex] = key;
            initHotbarHUD();
            toggleInventory();
            // Request focus back
            document.body.requestPointerLock();
        });
        invGrid.appendChild(slot);
    });
}

function toggleInventory() {
    if (invContainer.style.display === 'flex') {
        invContainer.style.display = 'none';
        if (isPointerLocked === false) {
            document.body.requestPointerLock();
        }
    } else {
        invContainer.style.display = 'flex';
        document.exitPointerLock();
    }
}

closeInvBtn.addEventListener('click', () => {
    invContainer.style.display = 'none';
    document.body.requestPointerLock();
});

// Update Debug panel
const fpsVal = document.getElementById('fps-val');
const posVal = document.getElementById('pos-val');
const chunksVal = document.getElementById('chunks-val');
const blocksVal = document.getElementById('blocks-val');
const facingVal = document.getElementById('facing-val');

function updateDebugPanel(dt) {
    const fps = Math.round(1 / dt);
    fpsVal.innerText = isFinite(fps) ? fps : 0;
    
    posVal.innerText = `X: ${player.position.x.toFixed(1)}, Y: ${player.position.y.toFixed(1)}, Z: ${player.position.z.toFixed(1)}`;
    chunksVal.innerText = loadedChunks.size;
    blocksVal.innerText = worldMap.size;

    // Find look direction
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    let facing = 'N';
    if (Math.abs(dir.x) > Math.abs(dir.z)) {
        facing = dir.x > 0 ? 'E' : 'W';
    } else {
        facing = dir.z > 0 ? 'S' : 'N';
    }
    facingVal.innerText = facing;
}

// Window resizing
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- GAME LOOP ---
let lastTime = performance.now();

function animate() {
    requestAnimationFrame(animate);

    const time = performance.now();
    let dt = (time - lastTime) / 1000;
    if (dt > 0.1) dt = 0.1; // Caps extreme lag spikes
    lastTime = time;

    if (isPointerLocked) {
        // Player input -> compute target vector
        const targetDirection = new THREE.Vector3();
        const frontVector = new THREE.Vector3(0, 0, (keys['KeyS'] ? 1 : 0) - (keys['KeyW'] ? 1 : 0));
        const sideVector = new THREE.Vector3((keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0), 0, 0);

        targetDirection.copy(frontVector).applyQuaternion(camera.quaternion);
        targetDirection.y = 0; // lock to horizontal plane
        targetDirection.normalize();

        const sideTarget = sideVector.clone().applyQuaternion(camera.quaternion);
        sideTarget.y = 0;
        sideTarget.normalize();

        // Calculate combined movement direction
        const moveDir = targetDirection.add(sideTarget).normalize();
        
        player.velocity.x = moveDir.x * player.speed;
        player.velocity.z = moveDir.z * player.speed;

        // Apply gravity
        const gravity = 22.0;
        player.velocity.y -= gravity * dt;
        if (player.velocity.y < -35) player.velocity.y = -35; // terminal velocity

        // Handle jump
        if (keys['Space'] && player.onGround) {
            player.velocity.y = player.jumpForce;
            player.onGround = false;
        }

        // Apply physics engine collision resolution
        checkCollisions(player.position, player.velocity, dt);

        // Match camera to player's eyes
        camera.position.copy(player.position);

        // Dynamically load/unload chunks around player
        updateLoadedChunks(player.position.x, player.position.z);
    } else {
        // Stop movement if paused
        player.velocity.set(0, player.velocity.y, 0);
        const gravity = 22.0;
        player.velocity.y -= gravity * dt;
        checkCollisions(player.position, player.velocity, dt);
        camera.position.copy(player.position);
    }

    // Dynamic light positioning over player to render shadows
    dirLight.position.set(player.position.x + 20, player.position.y + 40, player.position.z + 10);
    dirLight.target = camera;

    renderer.render(scene, camera);
    updateDebugPanel(dt);
}

// --- INIT APP ---
initHotbarHUD();
populateInventoryGrid();
updateLoadedChunks(player.position.x, player.position.z);
animate();
