let scene;
let threeCamera;
let renderer;
let pedestrians = [];
let remotePlayers = {};
let walkableMeshes = [];
let walkableBounds = [];
let staticObstacles = [];
let stampSpots = [];
let activeStamp = null;
let playerObj = null;
let targetMarker = null;
let gameStarted = false;

let viewSize = 1.0;
let cameraYaw = Math.PI / 4;
let cameraPitch = Math.PI / 4;
const baseDistance = 38;

function initThreeScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd9f2ff);
  scene.fog = new THREE.FogExp2(0xd9f2ff, 0.008);

  const aspect = window.innerWidth / window.innerHeight;
  threeCamera = new THREE.PerspectiveCamera(45, aspect, 0.1, 1000);
  updateCameraPosition();

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  renderer.domElement.style.position = 'fixed';
  renderer.domElement.style.top = '0px';
  renderer.domElement.style.left = '0px';
  renderer.domElement.style.zIndex = '1';
  document.body.appendChild(renderer.domElement);

  setupLights();
  createWater();
  createPlatformsAndBridges();
  populateProps();
  createStampSpots();
  createMovers();
  createTargetMarker();
}

function setupLights() {
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xfff8e7, 0.85);
  dirLight.position.set(25, 45, 25);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.near = 5;
  dirLight.shadow.camera.far = 120;
  const d = 32;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  dirLight.shadow.bias = -0.0005;
  scene.add(dirLight);
}

function createHazardStripeTexture() {
  const stripeCanvas = document.createElement('canvas');
  stripeCanvas.width = 256;
  stripeCanvas.height = 256;
  const ctx = stripeCanvas.getContext('2d');

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#1f2937';
  const stripeWidth = 32;
  for (let i = -256; i < 512; i += stripeWidth * 2) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + stripeWidth, 0);
    ctx.lineTo(i + stripeWidth - 256, 256);
    ctx.lineTo(i - 256, 256);
    ctx.closePath();
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(stripeCanvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 1);
  return texture;
}

function createWater() {
  const waterGeo = new THREE.PlaneGeometry(300, 300);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.25,
    metalness: 0.1
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.8;
  water.receiveShadow = true;
  scene.add(water);
}

function createPlatformsAndBridges() {
  const stripeTex = createHazardStripeTexture();
  const sideMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.6 });
  const topMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 });
  const bottomMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });

  const platformMaterials = [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat];

  const platformConfigs = [
    { x: -11, z: -8, size: 12, name: '左後島（1號平台）' },
    { x: 11, z: -8, size: 12, name: '右後島（2號平台）' },
    { x: 11, z: 12, size: 12, name: '右前島（3號平台）' }
  ];

  const margin = 0.45;
  platformConfigs.forEach((cfg) => {
    const geo = new THREE.BoxGeometry(cfg.size, 1.6, cfg.size);
    const mesh = new THREE.Mesh(geo, platformMaterials);
    mesh.position.set(cfg.x, -0.8, cfg.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    walkableMeshes.push(mesh);

    const half = cfg.size / 2 - margin;
    walkableBounds.push({
      minX: cfg.x - half,
      maxX: cfg.x + half,
      minZ: cfg.z - half,
      maxZ: cfg.z + half,
      areaName: cfg.name
    });
  });

  createBridge(-5, -8, 5, -8, 10, 3.2, true, '東西向黃欄杆橋');
  createBridge(11, -2, 11, 6, 8, 3.2, false, '南北向黃欄杆橋');
}

function createBridge(x1, z1, x2, z2, length, width, isHorizontalX, areaName) {
  const bridgeGroup = new THREE.Group();
  const cx = (x1 + x2) / 2;
  const cz = (z1 + z2) / 2;

  const deckGeo = isHorizontalX
    ? new THREE.BoxGeometry(length + 0.4, 0.3, width)
    : new THREE.BoxGeometry(width, 0.3, length + 0.4);
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7 });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(cx, 0.05, cz);
  deck.castShadow = true;
  deck.receiveShadow = true;
  bridgeGroup.add(deck);
  walkableMeshes.push(deck);

  const railPadding = 0.45;
  if (isHorizontalX) {
    walkableBounds.push({
      minX: cx - (length / 2 + 0.6),
      maxX: cx + (length / 2 + 0.6),
      minZ: cz - (width / 2 - railPadding),
      maxZ: cz + (width / 2 - railPadding),
      areaName: areaName
    });
  } else {
    walkableBounds.push({
      minX: cx - (width / 2 - railPadding),
      maxX: cx + (width / 2 - railPadding),
      minZ: cz - (length / 2 + 0.6),
      maxZ: cz + (length / 2 + 0.6),
      areaName: areaName
    });
  }

  const railMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
  const postCount = 5;

  for (let side of [-1, 1]) {
    const offset = side * (width / 2 - 0.15);

    const railGeo = isHorizontalX
      ? new THREE.BoxGeometry(length, 0.12, 0.12)
      : new THREE.BoxGeometry(0.12, 0.12, length);
    const topRail = new THREE.Mesh(railGeo, railMat);
    topRail.position.set(isHorizontalX ? cx : cx + offset, 1.05, isHorizontalX ? cz + offset : cz);
    topRail.castShadow = true;
    bridgeGroup.add(topRail);

    const midRail = new THREE.Mesh(railGeo, railMat);
    midRail.position.set(isHorizontalX ? cx : cx + offset, 0.55, isHorizontalX ? cz + offset : cz);
    midRail.castShadow = true;
    bridgeGroup.add(midRail);

    for (let i = 0; i < postCount; i++) {
      const t = (i / (postCount - 1)) - 0.5;
      const posAlong = t * (length - 0.4);
      const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.05, 8);
      const post = new THREE.Mesh(postGeo, railMat);
      post.position.set(isHorizontalX ? cx + posAlong : cx + offset, 0.55, isHorizontalX ? cz + offset : cz + posAlong);
      post.castShadow = true;
      bridgeGroup.add(post);
    }
  }

  scene.add(bridgeGroup);
}

function createPolygonTree(x, z, isPurple = false, scale = 1.0) {
  const treeGroup = new THREE.Group();

  const trunkGeo = new THREE.CylinderGeometry(0.18 * scale, 0.28 * scale, 1.6 * scale, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 0.8 * scale;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  treeGroup.add(trunk);

  const colors = isPurple
    ? [0x9333ea, 0xa855f7, 0xc084fc]
    : [0x15803d, 0x22c55e, 0x4ade80];

  const foliageSpecs = [
    { radius: 1.05 * scale, y: 2.0 * scale, ox: 0, oz: 0, color: colors[0] },
    { radius: 0.82 * scale, y: 2.75 * scale, ox: 0.25 * scale, oz: 0.2 * scale, color: colors[1] },
    { radius: 0.62 * scale, y: 3.35 * scale, ox: -0.2 * scale, oz: -0.15 * scale, color: colors[2] }
  ];

  foliageSpecs.forEach((spec) => {
    const icoGeo = new THREE.IcosahedronGeometry(spec.radius, 0);
    const icoMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.75, flatShading: true });
    const crown = new THREE.Mesh(icoGeo, icoMat);
    crown.position.set(spec.ox, spec.y, spec.oz);
    crown.rotation.set(Math.random() * 2, Math.random() * 2, 0);
    crown.castShadow = true;
    crown.receiveShadow = true;
    treeGroup.add(crown);
  });

  treeGroup.position.set(x, 0, z);
  scene.add(treeGroup);

  staticObstacles.push({ x: x, z: z, radius: 0.45 * scale });
}

function createBench(x, z, rotationY = 0) {
  const benchGroup = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });

  const seatGeo = new THREE.BoxGeometry(1.8, 0.12, 0.65);
  const seat = new THREE.Mesh(seatGeo, woodMat);
  seat.position.set(0, 0.45, 0);
  seat.castShadow = true;
  seat.receiveShadow = true;
  benchGroup.add(seat);

  const backGeo = new THREE.BoxGeometry(1.8, 0.5, 0.1);
  const back = new THREE.Mesh(backGeo, woodMat);
  back.position.set(0, 0.78, -0.28);
  back.rotation.x = -0.15;
  back.castShadow = true;
  benchGroup.add(back);

  const legGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.45, 8);
  const legPositions = [[-0.75, 0.225, 0.22], [0.75, 0.225, 0.22], [-0.75, 0.225, -0.22], [0.75, 0.225, -0.22]];
  legPositions.forEach((pos) => {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(pos[0], pos[1], pos[2]);
    leg.castShadow = true;
    benchGroup.add(leg);
  });

  benchGroup.position.set(x, 0, z);
  benchGroup.rotation.y = rotationY;
  scene.add(benchGroup);

  staticObstacles.push({ x: x, z: z, radius: 0.85 });
}

function createStreetLamp(x, z) {
  const lampGroup = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.5 });

  const baseGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.25, 8);
  const base = new THREE.Mesh(baseGeo, poleMat);
  base.position.y = 0.125;
  base.castShadow = true;
  lampGroup.add(base);

  const poleGeo = new THREE.CylinderGeometry(0.07, 0.1, 3.2, 8);
  const pole = new THREE.Mesh(poleGeo, poleMat);
  pole.position.y = 1.6;
  pole.castShadow = true;
  lampGroup.add(pole);

  const armGeo = new THREE.BoxGeometry(0.7, 0.08, 0.08);
  const arm = new THREE.Mesh(armGeo, poleMat);
  arm.position.set(0.28, 3.15, 0);
  arm.castShadow = true;
  lampGroup.add(arm);

  const bulbGeo = new THREE.SphereGeometry(0.24, 12, 12);
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.8, roughness: 0.2 });
  const bulb = new THREE.Mesh(bulbGeo, bulbMat);
  bulb.position.set(0.55, 2.98, 0);
  lampGroup.add(bulb);

  lampGroup.position.set(x, 0, z);
  scene.add(lampGroup);

  staticObstacles.push({ x: x, z: z, radius: 0.35 });
}

function createHouse(x, z, wallColor = 0xfef3c7, roofColor = 0xef4444, rotationY = 0) {
  const houseGroup = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.6, flatShading: true });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.3 });

  const bodyGeo = new THREE.BoxGeometry(2.4, 1.8, 2.2);
  const body = new THREE.Mesh(bodyGeo, wallMat);
  body.position.y = 0.9;
  body.castShadow = true;
  body.receiveShadow = true;
  houseGroup.add(body);

  const roofGeo = new THREE.ConeGeometry(2.05, 1.2, 4);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 2.4;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  houseGroup.add(roof);

  const doorGeo = new THREE.BoxGeometry(0.55, 0.95, 0.1);
  const door = new THREE.Mesh(doorGeo, doorMat);
  door.position.set(0, 0.475, 1.11);
  houseGroup.add(door);

  const winGeo = new THREE.BoxGeometry(0.42, 0.42, 0.1);
  const leftWin = new THREE.Mesh(winGeo, winMat);
  leftWin.position.set(-0.68, 1.05, 1.11);
  houseGroup.add(leftWin);
  const rightWin = new THREE.Mesh(winGeo, winMat);
  rightWin.position.set(0.68, 1.05, 1.11);
  houseGroup.add(rightWin);

  houseGroup.position.set(x, 0, z);
  houseGroup.rotation.y = rotationY;
  scene.add(houseGroup);

  staticObstacles.push({ x: x, z: z, radius: 1.55 });
}

function populateProps() {
  createHouse(-13.8, -11.2, 0xfef3c7, 0xef4444, Math.PI / 6);
  createPolygonTree(-14.5, -4.5, true, 0.95);
  createPolygonTree(-7.5, -12.0, false, 0.85);
  createBench(-10.2, -11.5, 0);
  createStreetLamp(-7.2, -5.8);

  createHouse(13.8, -11.0, 0xe0f2fe, 0x2563eb, -Math.PI / 5);
  createPolygonTree(7.5, -11.8, false, 0.95);
  createPolygonTree(14.8, -5.0, false, 1.0);
  createBench(10.0, -11.6, 0);
  createStreetLamp(7.2, -5.8);
  createStreetLamp(13.2, -3.5);

  createPolygonTree(14.5, 15.2, false, 1.15);
  createPolygonTree(7.5, 15.0, true, 1.05);
  createPolygonTree(7.2, 8.8, false, 0.85);
  createBench(14.2, 11.5, -Math.PI / 2);
  createStreetLamp(8.8, 7.5);
}

function createStampSpots() {
  const spotConfigs = [
    {
      id: 1,
      title: '集章點 1（左後島南側）',
      x: -11.2,
      z: -4.2,
      question: '小島上有 3 棵綠樹和 2 棵紫樹，每棵樹有 3 顆樹冠球，請問總共有幾顆樹冠球？',
      options: ['12 顆', '15 顆', '18 顆', '9 顆'],
      correctIndex: 1
    },
    {
      id: 2,
      title: '集章點 2（左後島橋口）',
      x: -7.5,
      z: -8.8,
      question: '一條橋長 10 公尺，公仔每秒走 2.5 公尺，請問走完這座橋需要幾秒鐘？',
      options: ['3 秒', '4 秒', '5 秒', '6 秒'],
      correctIndex: 1
    },
    {
      id: 3,
      title: '集章點 3（右後島廣場）',
      x: 11.0,
      z: -8.0,
      question: '計算算式： 24 ÷ 3 + 7 × 2 = ？',
      options: ['30', '22', '18', '26'],
      correctIndex: 1
    },
    {
      id: 4,
      title: '集章點 4（右前島中央）',
      x: 11.0,
      z: 11.5,
      question: '一個正方形平台的邊長是 12 公尺，請問它的周長是多少公尺？',
      options: ['36 公尺', '48 公尺', '144 公尺', '24 公尺'],
      correctIndex: 1
    },
    {
      id: 5,
      title: '集章點 5（右前島南側）',
      x: 11.0,
      z: 15.2,
      question: '如果 3x + 5 = 20，請問 x 等於多少？',
      options: ['3', '4', '5', '6'],
      correctIndex: 2
    }
  ];

  const orangeMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    side: THREE.DoubleSide
  });

  spotConfigs.forEach((cfg) => {
    const spotGroup = new THREE.Group();
    spotGroup.position.set(cfg.x, 0.04, cfg.z);

    const hollowGeo = new THREE.RingGeometry(0.62, 0.85, 32);
    hollowGeo.rotateX(-Math.PI / 2);
    const hollowMesh = new THREE.Mesh(hollowGeo, orangeMat);
    spotGroup.add(hollowMesh);

    const solidGeo = new THREE.CircleGeometry(0.85, 32);
    solidGeo.rotateX(-Math.PI / 2);
    const solidMesh = new THREE.Mesh(solidGeo, orangeMat);
    solidMesh.visible = false;
    spotGroup.add(solidMesh);

    scene.add(spotGroup);

    stampSpots.push({
      ...cfg,
      group: spotGroup,
      hollowMesh: hollowMesh,
      solidMesh: solidMesh,
      solved: false,
      cooldown: false
    });
  });
}

function markStampAsSolved(spot) {
  if (!spot) return;
  spot.solved = true;
  if (spot.hollowMesh) spot.hollowMesh.visible = false;
  if (spot.solidMesh) spot.solidMesh.visible = true;
}

function getStampProgressInfo() {
  const solvedCount = stampSpots.filter((s) => s.solved).length;
  const totalCount = stampSpots.length;
  return {
    solvedCount: solvedCount,
    totalCount: totalCount,
    allCompleted: totalCount > 0 && solvedCount === totalCount
  };
}

function createNameTagSprite(nickname) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(16, 10, 224, 44, 22);
  } else {
    ctx.rect(16, 10, 224, 44);
  }
  ctx.fill();

  ctx.font = 'bold 26px "Microsoft JhengHei", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(nickname || '玩家', 128, 33);

  const texture = new THREE.CanvasTexture(canvas);
  const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(2.2, 0.55, 1);
  return sprite;
}

function createPetMesh(petColor) {
  const petGroup = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: petColor, roughness: 0.6 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });

  const bodyGeo = new THREE.CapsuleGeometry(0.11, 0.16, 6, 10);
  bodyGeo.rotateX(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.set(0, 0.16, 0);
  body.castShadow = true;
  petGroup.add(body);

  const headGeo = new THREE.SphereGeometry(0.13, 12, 12);
  const head = new THREE.Mesh(headGeo, bodyMat);
  head.position.set(0, 0.27, 0.14);
  head.castShadow = true;
  petGroup.add(head);

  const earGeo = new THREE.SphereGeometry(0.05, 8, 8);
  const leftEar = new THREE.Mesh(earGeo, bodyMat);
  leftEar.position.set(-0.09, 0.37, 0.12);
  petGroup.add(leftEar);
  const rightEar = new THREE.Mesh(earGeo, bodyMat);
  rightEar.position.set(0.09, 0.37, 0.12);
  petGroup.add(rightEar);

  const noseGeo = new THREE.SphereGeometry(0.025, 8, 8);
  const nose = new THREE.Mesh(noseGeo, darkMat);
  nose.position.set(0, 0.26, 0.26);
  petGroup.add(nose);

  const legGeo = new THREE.CapsuleGeometry(0.03, 0.06, 4, 6);
  const legOffsets = [[-0.06, 0.07, 0.09], [0.06, 0.07, 0.09], [-0.06, 0.07, -0.09], [0.06, 0.07, -0.09]];
  legOffsets.forEach((pos) => {
    const leg = new THREE.Mesh(legGeo, bodyMat);
    leg.position.set(pos[0], pos[1], pos[2]);
    petGroup.add(leg);
  });

  return petGroup;
}

function createChibiCharacter(options) {
  const {
    nickname = '',
    shirtColor = 0xef4444,
    pantsColor = 0x334155,
    hairColor = 0x3b2f2f,
    hasHat = false,
    hatColor = 0xfacc15,
    hasBackpack = false,
    backpackColor = 0x0ea5e9,
    hasPet = false,
    petColor = 0xf59e0b,
    hasBike = false,
    bikeColor = 0xe11d48
  } = options || {};

  const rootGroup = new THREE.Group();
  const bodyRig = new THREE.Group();
  rootGroup.add(bodyRig);

  const headRadius = 0.36;
  const torsoRadius = 0.21;
  const torsoLength = 0.24;
  const legRadius = 0.085;
  const legLength = 0.25;
  const armRadius = 0.072;
  const armLength = 0.26;

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffedd5, roughness: 0.55 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.75 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.8 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });
  const blushMat = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.6 });

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.38, 0);
  bodyRig.add(headGroup);

  const headGeo = new THREE.SphereGeometry(headRadius, 20, 20);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  const eyeGeo = new THREE.SphereGeometry(0.036, 10, 10);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.12, 0.02, 0.33);
  headGroup.add(leftEye);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.12, 0.02, 0.33);
  headGroup.add(rightEye);

  const blushGeo = new THREE.SphereGeometry(0.042, 10, 10);
  blushGeo.scale(1.2, 0.7, 0.5);
  const leftBlush = new THREE.Mesh(blushGeo, blushMat);
  leftBlush.position.set(-0.19, -0.04, 0.30);
  headGroup.add(leftBlush);
  const rightBlush = new THREE.Mesh(blushGeo, blushMat);
  rightBlush.position.set(0.19, -0.04, 0.30);
  headGroup.add(rightBlush);

  const hairGeo = new THREE.SphereGeometry(headRadius * 1.04, 20, 20, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const hairMesh = new THREE.Mesh(hairGeo, hairMat);
  hairMesh.rotation.x = -0.32;
  hairMesh.castShadow = true;
  headGroup.add(hairMesh);

  const hairBunGeo = new THREE.SphereGeometry(0.13, 12, 12);
  const hairBun = new THREE.Mesh(hairBunGeo, hairMat);
  hairBun.position.set(0, 0.28, -0.24);
  headGroup.add(hairBun);

  if (hasHat) {
    const hatGroup = new THREE.Group();
    const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.5 });
    const crownGeo = new THREE.CylinderGeometry(0.24, 0.29, 0.2, 16);
    const crown = new THREE.Mesh(crownGeo, hatMat);
    crown.position.y = 0.08;
    crown.castShadow = true;
    hatGroup.add(crown);

    const brimGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.03, 18);
    const brim = new THREE.Mesh(brimGeo, hatMat);
    brim.castShadow = true;
    hatGroup.add(brim);

    hatGroup.position.set(0, 0.30, -0.03);
    hatGroup.rotation.x = -0.12;
    headGroup.add(hatGroup);
  }

  if (nickname) {
    const nameSprite = createNameTagSprite(nickname);
    nameSprite.position.set(0, hasHat ? 0.85 : 0.68, 0);
    headGroup.add(nameSprite);
  }

  const torsoGeo = new THREE.CapsuleGeometry(torsoRadius, torsoLength, 8, 16);
  const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat);
  torsoMesh.position.set(0, 0.72, 0);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyRig.add(torsoMesh);

  if (hasBackpack) {
    const packMat = new THREE.MeshStandardMaterial({ color: backpackColor, roughness: 0.6 });
    const packGeo = new THREE.CapsuleGeometry(0.15, 0.16, 6, 12);
    packGeo.scale(1.1, 1.0, 0.75);
    const backpack = new THREE.Mesh(packGeo, packMat);
    backpack.position.set(0, 0.74, -0.23);
    backpack.castShadow = true;
    bodyRig.add(backpack);
  }

  const armGeo = new THREE.CapsuleGeometry(armRadius, armLength, 6, 12);
  armGeo.translate(0, -(armLength / 2 + armRadius * 0.4), 0);

  const leftShoulderPivot = new THREE.Group();
  leftShoulderPivot.position.set(-0.26, 0.94, 0);
  const leftArmMesh = new THREE.Mesh(armGeo, shirtMat);
  leftArmMesh.castShadow = true;
  leftShoulderPivot.add(leftArmMesh);
  bodyRig.add(leftShoulderPivot);

  const rightShoulderPivot = new THREE.Group();
  rightShoulderPivot.position.set(0.26, 0.94, 0);
  const rightArmMesh = new THREE.Mesh(armGeo, shirtMat);
  rightArmMesh.castShadow = true;
  rightShoulderPivot.add(rightArmMesh);
  bodyRig.add(rightShoulderPivot);

  const legGeo = new THREE.CapsuleGeometry(legRadius, legLength, 6, 12);
  legGeo.translate(0, -(legLength / 2 + legRadius * 0.6), 0);

  const leftHipPivot = new THREE.Group();
  leftHipPivot.position.set(-0.11, 0.42, 0);
  const leftLegMesh = new THREE.Mesh(legGeo, pantsMat);
  leftLegMesh.castShadow = true;
  leftHipPivot.add(leftLegMesh);
  bodyRig.add(leftHipPivot);

  const rightHipPivot = new THREE.Group();
  rightHipPivot.position.set(0.11, 0.42, 0);
  const rightLegMesh = new THREE.Mesh(legGeo, pantsMat);
  rightLegMesh.castShadow = true;
  rightHipPivot.add(rightLegMesh);
  bodyRig.add(rightHipPivot);

  rootGroup.userData.bodyRig = bodyRig;
  rootGroup.userData.leftShoulder = leftShoulderPivot;
  rootGroup.userData.rightShoulder = rightShoulderPivot;
  rootGroup.userData.leftHip = leftHipPivot;
  rootGroup.userData.rightHip = rightHipPivot;

  if (hasBike) {
    bodyRig.position.set(0, 0.36, -0.05);

    const frameMat = new THREE.MeshStandardMaterial({ color: bikeColor, metalness: 0.35, roughness: 0.4 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.3 });

    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.08, 16);
    wheelGeo.rotateZ(Math.PI / 2);

    const frontWheel = new THREE.Mesh(wheelGeo, wheelMat);
    frontWheel.position.set(0, 0.32, 0.56);
    frontWheel.castShadow = true;
    rootGroup.add(frontWheel);

    const backWheel = new THREE.Mesh(wheelGeo, wheelMat);
    backWheel.position.set(0, 0.32, -0.52);
    backWheel.castShadow = true;
    rootGroup.add(backWheel);

    const frameGeo = new THREE.BoxGeometry(0.08, 0.1, 1.08);
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.set(0, 0.52, 0.02);
    frame.castShadow = true;
    rootGroup.add(frame);

    const seatPostGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.35, 8);
    const seatPost = new THREE.Mesh(seatPostGeo, metalMat);
    seatPost.position.set(0, 0.65, -0.08);
    rootGroup.add(seatPost);

    const saddleGeo = new THREE.CapsuleGeometry(0.08, 0.12, 4, 8);
    saddleGeo.rotateX(Math.PI / 2);
    const saddle = new THREE.Mesh(saddleGeo, wheelMat);
    saddle.position.set(0, 0.80, -0.08);
    rootGroup.add(saddle);

    const stemGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.62, 8);
    const stem = new THREE.Mesh(stemGeo, metalMat);
    stem.position.set(0, 0.72, 0.44);
    stem.rotation.x = -0.25;
    rootGroup.add(stem);

    const handleGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.58, 10);
    handleGeo.rotateZ(Math.PI / 2);
    const handlebar = new THREE.Mesh(handleGeo, metalMat);
    handlebar.position.set(0, 1.02, 0.37);
    handlebar.castShadow = true;
    rootGroup.add(handlebar);

    leftShoulderPivot.rotation.x = -1.15;
    leftShoulderPivot.rotation.z = -0.08;
    rightShoulderPivot.rotation.x = -1.15;
    rightShoulderPivot.rotation.z = 0.08;
  }

  if (hasPet) {
    const petMesh = createPetMesh(petColor);
    petMesh.position.set(0.58, 0, -0.35);
    rootGroup.add(petMesh);
    rootGroup.userData.petMesh = petMesh;
  }

  scene.add(rootGroup);
  return rootGroup;
}

function spawnPlayer(config) {
  if (playerObj && playerObj.mesh) {
    scene.remove(playerObj.mesh);
  }

  const playerMesh = createChibiCharacter({
    nickname: config.nickname,
    shirtColor: config.shirtColor,
    pantsColor: 0x1e293b,
    hairColor: config.hairColor,
    hasHat: config.hasHat,
    hatColor: 0xfacc15,
    hasBackpack: config.hasBackpack,
    backpackColor: 0x0ea5e9,
    hasPet: config.hasPet,
    petColor: 0xf59e0b,
    hasBike: false
  });

  const startPos = new THREE.Vector3(-10.5, 0, -7.5);
  playerMesh.position.copy(startPos);

  playerObj = {
    mesh: playerMesh,
    config: {
      nickname: config.nickname,
      shirtColor: config.shirtColor,
      hairColor: config.hairColor,
      hasHat: config.hasHat,
      hasBackpack: config.hasBackpack,
      hasPet: config.hasPet
    },
    pos: startPos.clone(),
    targetPos: startPos.clone(),
    isMoving: false,
    speed: 4.5,
    radius: 0.42
  };

  gameStarted = true;
}

function syncRemotePlayers(playersList) {
  if (!scene || !playersList) return;

  const list = Array.isArray(playersList)
    ? playersList
    : (typeof playersList === 'object' ? Object.values(playersList) : []);

  const myId = (window.MP && MP.id) ? MP.id : null;
  const activeIds = new Set();

  list.forEach((p) => {
    if (!p || typeof p !== 'object') return;
    const pid = p.id || p.socketId;
    if (!pid || (myId && pid === myId)) return;
    activeIds.add(pid);

    const cfg = p.config || p.data || {};
    const x = typeof p.x === 'number' ? p.x : (typeof cfg.x === 'number' ? cfg.x : -10.5);
    const z = typeof p.z === 'number' ? p.z : (typeof cfg.z === 'number' ? cfg.z : -7.5);

    if (!remotePlayers[pid]) {
      const mesh = createChibiCharacter({
        nickname: cfg.nickname || '其他探險家',
        shirtColor: cfg.shirtColor || '#38bdf8',
        pantsColor: 0x334155,
        hairColor: cfg.hairColor || '#3b2f2f',
        hasHat: Boolean(cfg.hasHat),
        hatColor: 0xfacc15,
        hasBackpack: Boolean(cfg.hasBackpack),
        backpackColor: 0x0ea5e9,
        hasPet: Boolean(cfg.hasPet),
        petColor: 0xf59e0b,
        hasBike: false
      });
      mesh.position.set(x, 0, z);

      remotePlayers[pid] = {
        id: pid,
        mesh: mesh,
        pos: new THREE.Vector3(x, 0, z),
        targetPos: new THREE.Vector3(x, 0, z),
        isMoving: false,
        animPhase: 0
      };
    } else {
      const rp = remotePlayers[pid];
      rp.targetPos.set(x, 0, z);
      if (rp.pos.distanceToSquared(rp.targetPos) > 0.04) {
        rp.isMoving = true;
      }
    }
  });

  Object.keys(remotePlayers).forEach((id) => {
    if (!activeIds.has(id)) {
      scene.remove(remotePlayers[id].mesh);
      delete remotePlayers[id];
    }
  });
}

function updateRemotePlayersAnimation(dt) {
  Object.keys(remotePlayers).forEach((id) => {
    const rp = remotePlayers[id];
    if (!rp || !rp.mesh || !rp.mesh.userData) return;

    const { leftShoulder, rightShoulder, leftHip, rightHip, bodyRig, petMesh } = rp.mesh.userData;
    const toTarget = new THREE.Vector3().subVectors(rp.targetPos, rp.pos);
    toTarget.y = 0;
    const dist = toTarget.length();

    if (dist > 0.05) {
      const dir = toTarget.clone().normalize();
      rp.mesh.lookAt(new THREE.Vector3(rp.pos.x + dir.x, 0, rp.pos.z + dir.z));
      const step = Math.min(4.5 * dt, dist);
      rp.pos.addScaledVector(dir, step);
      rp.mesh.position.copy(rp.pos);

      rp.animPhase += dt * 11;
      const swing = Math.sin(rp.animPhase) * 0.7;
      if (leftHip) leftHip.rotation.x = swing;
      if (rightHip) rightHip.rotation.x = -swing;
      if (leftShoulder) leftShoulder.rotation.x = -swing;
      if (rightShoulder) rightShoulder.rotation.x = swing;
      if (bodyRig) bodyRig.position.y = Math.abs(Math.sin(rp.animPhase)) * 0.06;
      if (petMesh) petMesh.position.y = Math.abs(Math.sin(rp.animPhase * 1.2)) * 0.07;
    } else {
      if (leftHip) leftHip.rotation.x *= 0.82;
      if (rightHip) rightHip.rotation.x *= 0.82;
      if (leftShoulder) leftShoulder.rotation.x *= 0.82;
      if (rightShoulder) rightShoulder.rotation.x *= 0.82;
      if (bodyRig) bodyRig.position.y *= 0.82;
      if (petMesh) petMesh.position.y *= 0.82;
    }
  });
}

function getPlayerCurrentAreaName() {
  if (!playerObj) return '尚未進入場景';
  const x = playerObj.pos.x;
  const z = playerObj.pos.z;
  for (let b of walkableBounds) {
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
      return b.areaName;
    }
  }
  return '平台邊緣';
}

function createTargetMarker() {
  const ringGeo = new THREE.RingGeometry(0.25, 0.42, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85
  });
  targetMarker = new THREE.Mesh(ringGeo, ringMat);
  targetMarker.position.y = 0.06;
  targetMarker.visible = false;
  scene.add(targetMarker);
}

function isPointOnWalkableSurface(x, z) {
  for (let b of walkableBounds) {
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
      return true;
    }
  }
  return false;
}

function isCollidingWithObstacles(x, z, playerRadius) {
  for (let obs of staticObstacles) {
    const dx = x - obs.x;
    const dz = z - obs.z;
    const minDist = playerRadius + obs.radius;
    if (dx * dx + dz * dz < minDist * minDist) {
      return true;
    }
  }

  for (let npc of pedestrians) {
    const npcPos = npc.mesh.position;
    const dx = x - npcPos.x;
    const dz = z - npcPos.z;
    const npcRadius = npc.isBike ? 0.65 : 0.42;
    const minDist = playerRadius + npcRadius;
    if (dx * dx + dz * dz < minDist * minDist) {
      return true;
    }
  }

  return false;
}

function handleSceneClick(mouseX, mouseY) {
  if (!gameStarted || !playerObj || !threeCamera || activeStamp !== null) return;

  const ndcX = (mouseX / window.innerWidth) * 2 - 1;
  const ndcY = -(mouseY / window.innerHeight) * 2 + 1;

  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), threeCamera);

  const intersects = raycaster.intersectObjects(walkableMeshes, false);

  if (intersects.length > 0) {
    const hitPoint = intersects[0].point;

    if (isPointOnWalkableSurface(hitPoint.x, hitPoint.z)) {
      playerObj.targetPos.set(hitPoint.x, 0, hitPoint.z);
      playerObj.isMoving = true;

      if (targetMarker) {
        targetMarker.position.set(hitPoint.x, 0.06, hitPoint.z);
        targetMarker.visible = true;
      }
    }
  }
}

function createMovers() {
  const walker1 = createChibiCharacter({
    shirtColor: 0xef4444, pantsColor: 0x1e3a8a, hairColor: 0x451a03,
    hasHat: true, hatColor: 0xfacc15, hasBackpack: true, backpackColor: 0x0284c7,
    hasPet: true, petColor: 0xf59e0b, hasBike: false
  });
  pedestrians.push({
    mesh: walker1, isBike: false,
    waypoints: [
      new THREE.Vector3(-12.5, 0, -9.0), new THREE.Vector3(-7.0, 0, -8.0),
      new THREE.Vector3(7.0, 0, -8.0), new THREE.Vector3(12.5, 0, -8.5),
      new THREE.Vector3(7.0, 0, -8.0), new THREE.Vector3(-7.0, 0, -8.0)
    ],
    currentIdx: 0, progress: 0, speed: 2.2
  });

  const walker2 = createChibiCharacter({
    shirtColor: 0xa855f7, pantsColor: 0x334155, hairColor: 0xfbbf24,
    hasHat: false, hasBackpack: true, backpackColor: 0xf43f5e,
    hasPet: false, hasBike: false
  });
  pedestrians.push({
    mesh: walker2, isBike: false,
    waypoints: [
      new THREE.Vector3(13.0, 0, -5.5), new THREE.Vector3(11.0, 0, -2.0),
      new THREE.Vector3(11.0, 0, 6.5), new THREE.Vector3(13.5, 0, 13.5),
      new THREE.Vector3(8.5, 0, 13.5), new THREE.Vector3(11.0, 0, 6.5), new THREE.Vector3(11.0, 0, -2.0)
    ],
    currentIdx: 0, progress: 0.2, speed: 2.0
  });

  const cyclist1 = createChibiCharacter({
    shirtColor: 0x3b82f6, pantsColor: 0x1e293b, hairColor: 0xea580c,
    hasHat: false, hasBackpack: true, backpackColor: 0xfacc15,
    hasPet: false, hasBike: true, bikeColor: 0xe11d48
  });
  pedestrians.push({
    mesh: cyclist1, isBike: true,
    waypoints: [new THREE.Vector3(-13.0, 0, -7.2), new THREE.Vector3(13.0, 0, -7.2)],
    currentIdx: 0, progress: 0.3, speed: 4.0
  });

  const cyclist2 = createChibiCharacter({
    shirtColor: 0xf59e0b, pantsColor: 0x0f172a, hairColor: 0x3b2f2f,
    hasHat: true, hatColor: 0x0284c7, hasBackpack: false,
    hasPet: false, hasBike: true, bikeColor: 0x10b981
  });
  pedestrians.push({
    mesh: cyclist2, isBike: true,
    waypoints: [new THREE.Vector3(10.2, 0, -9.0), new THREE.Vector3(10.2, 0, 14.0)],
    currentIdx: 0, progress: 0.6, speed: 4.2
  });
}

let lastAnimTime = 0;

function updateSceneAnimation(timeSec) {
  const dt = lastAnimTime === 0 ? 0.016 : Math.min(timeSec - lastAnimTime, 0.1);
  lastAnimTime = timeSec;

  pedestrians.forEach((p, idx) => {
    const pts = p.waypoints;
    const startPt = pts[p.currentIdx];
    const endPt = pts[(p.currentIdx + 1) % pts.length];

    const segmentDist = startPt.distanceTo(endPt);
    const stepProgress = segmentDist > 0 ? (p.speed * dt) / segmentDist : 1;
    p.progress += stepProgress;

    if (p.progress >= 1.0) {
      p.progress = 0.0;
      p.currentIdx = (p.currentIdx + 1) % pts.length;
    }

    const currStart = pts[p.currentIdx];
    const currEnd = pts[(p.currentIdx + 1) % pts.length];
    p.mesh.position.lerpVectors(currStart, currEnd, p.progress);
    p.mesh.lookAt(currEnd);

    const { leftShoulder, rightShoulder, leftHip, rightHip, bodyRig, petMesh } = p.mesh.userData;

    if (p.isBike) {
      const pedalPhase = timeSec * 10 + idx;
      leftShoulder.rotation.x = -1.15 + Math.sin(pedalPhase) * 0.03;
      rightShoulder.rotation.x = -1.15 - Math.sin(pedalPhase) * 0.03;
      const pedalAngle = Math.sin(pedalPhase) * 0.55;
      leftHip.rotation.x = -0.65 + pedalAngle;
      rightHip.rotation.x = -0.65 - pedalAngle;
    } else {
      const walkPhase = timeSec * 8.5 + idx * 1.3;
      const swingAngle = Math.sin(walkPhase) * 0.65;
      leftHip.rotation.x = swingAngle;
      rightHip.rotation.x = -swingAngle;
      leftShoulder.rotation.x = -swingAngle;
      rightShoulder.rotation.x = swingAngle;
      bodyRig.position.y = Math.abs(Math.sin(walkPhase)) * 0.05;
      if (petMesh) {
        petMesh.position.y = Math.abs(Math.sin(walkPhase * 1.2)) * 0.06;
      }
    }
  });

  if (gameStarted && playerObj && playerObj.mesh) {
    const { leftShoulder, rightShoulder, leftHip, rightHip, bodyRig, petMesh } = playerObj.mesh.userData;

    if (playerObj.isMoving && activeStamp === null) {
      const toTarget = new THREE.Vector3().subVectors(playerObj.targetPos, playerObj.pos);
      toTarget.y = 0;
      const dist = toTarget.length();

      if (dist <= 0.08) {
        playerObj.isMoving = false;
        if (targetMarker) targetMarker.visible = false;
      } else {
        const moveStep = Math.min(playerObj.speed * dt, dist);
        const dir = toTarget.clone().normalize();

        const lookTarget = new THREE.Vector3(playerObj.pos.x + dir.x, 0, playerObj.pos.z + dir.z);
        playerObj.mesh.lookAt(lookTarget);

        const nextX = playerObj.pos.x + dir.x * moveStep;
        const nextZ = playerObj.pos.z + dir.z * moveStep;

        let movedAny = false;

        if (isPointOnWalkableSurface(nextX, playerObj.pos.z) && !isCollidingWithObstacles(nextX, playerObj.pos.z, playerObj.radius)) {
          playerObj.pos.x = nextX;
          movedAny = true;
        }

        if (isPointOnWalkableSurface(playerObj.pos.x, nextZ) && !isCollidingWithObstacles(playerObj.pos.x, nextZ, playerObj.radius)) {
          playerObj.pos.z = nextZ;
          movedAny = true;
        }

        playerObj.mesh.position.copy(playerObj.pos);

        if (!movedAny) {
          playerObj.isMoving = false;
          if (targetMarker) targetMarker.visible = false;
        } else {
          const walkPhase = timeSec * 11;
          const swingAngle = Math.sin(walkPhase) * 0.7;
          leftHip.rotation.x = swingAngle;
          rightHip.rotation.x = -swingAngle;
          leftShoulder.rotation.x = -swingAngle;
          rightShoulder.rotation.x = swingAngle;
          bodyRig.position.y = Math.abs(Math.sin(walkPhase)) * 0.06;
          if (petMesh) {
            petMesh.position.y = Math.abs(Math.sin(walkPhase * 1.2)) * 0.07;
          }
        }
      }
    } else {
      leftHip.rotation.x *= 0.82;
      rightHip.rotation.x *= 0.82;
      leftShoulder.rotation.x *= 0.82;
      rightShoulder.rotation.x *= 0.82;
      bodyRig.position.y *= 0.82;
      if (petMesh) petMesh.position.y *= 0.82;
    }

    stampSpots.forEach((spot) => {
      const dx = playerObj.pos.x - spot.x;
      const dz = playerObj.pos.z - spot.z;
      const distSq = dx * dx + dz * dz;

      if (distSq < 0.95 * 0.95) {
        if (!spot.solved && !spot.cooldown && activeStamp === null) {
          playerObj.isMoving = false;
          if (targetMarker) targetMarker.visible = false;
          if (typeof openMathQuizModal === 'function') {
            openMathQuizModal(spot);
          }
        }
      } else if (distSq > 1.35 * 1.35) {
        spot.cooldown = false;
      }
    });
  }

  updateRemotePlayersAnimation(dt);

  if (targetMarker && targetMarker.visible) {
    const pulse = 1 + Math.sin(timeSec * 8) * 0.15;
    targetMarker.scale.set(pulse, pulse, 1);
  }
}

function updateCameraPosition() {
  if (!threeCamera) return;
  const dist = baseDistance / viewSize;
  const horizontalDist = dist * Math.cos(cameraPitch);
  threeCamera.position.x = horizontalDist * Math.sin(cameraYaw);
  threeCamera.position.y = dist * Math.sin(cameraPitch);
  threeCamera.position.z = horizontalDist * Math.cos(cameraYaw);
  threeCamera.lookAt(2, 0, 0);
}

function renderThreeScene() {
  if (renderer && scene && threeCamera) {
    renderer.render(scene, threeCamera);
  }
}