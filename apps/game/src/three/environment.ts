/**
 * Cielo, luces, niebla y decorado de cada mundo.
 *
 * Toda la decoracion se dibuja con `InstancedMesh`: un unico objeto de dibujo
 * que la GPU repite cientos de veces con distinta posicion y escala. Si
 * pusieramos 400 arboles como 400 mallas separadas, la tarjeta recibiria 400
 * ordenes de dibujo por frame y el juego iria a tirones en un portatil normal.
 *
 * Las posiciones salen de un generador con semilla, asi que el decorado es
 * identico en todas las maquinas (importante para el modo pantalla partida y
 * para que dos jugadores vean el mismo mundo).
 */

import * as THREE from 'three';
import { seededRandom, hashString, type TrackGeometry } from '@candy-car/shared';

export interface EnvironmentHandle {
  update: (dt: number, time: number, cameraPos: THREE.Vector3) => void;
  dispose: () => void;
}

/** Cupula de cielo con degradado vertical, hecha con un shader minimo. */
function buildSky(top: string, bottom: string): THREE.Mesh {
  const geo = new THREE.SphereGeometry(1800, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      colorTop: { value: new THREE.Color(top) },
      colorBottom: { value: new THREE.Color(bottom) },
    },
    vertexShader: /* glsl */ `
      varying float vHeight;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vHeight = normalize(position).y;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 colorTop;
      uniform vec3 colorBottom;
      varying float vHeight;
      void main() {
        float t = clamp(vHeight * 0.5 + 0.5, 0.0, 1.0);
        gl_FragColor = vec4(mix(colorBottom, colorTop, pow(t, 0.8)), 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

interface DecorSpec {
  /** Partes del objeto: cada una es una geometria con su material. */
  parts: { geometry: THREE.BufferGeometry; material: THREE.Material; offsetY: number }[];
  /** Cuantos repartir por el circuito. */
  count: number;
  /** Rango de distancia lateral desde el borde de la pista, en metros. */
  lateralRange: [number, number];
  scaleRange: [number, number];
}

function candyDecor(): DecorSpec {
  const stick = new THREE.CylinderGeometry(0.18, 0.18, 5, 8);
  const head = new THREE.SphereGeometry(1.6, 16, 12);
  const swirl = new THREE.TorusGeometry(1.12, 0.13, 8, 32);
  const candyDrop = new THREE.SphereGeometry(0.28, 8, 6);
  return {
    parts: [
      {
        geometry: stick,
        material: new THREE.MeshStandardMaterial({ color: '#fff0f7', roughness: 0.5 }),
        offsetY: 2.5,
      },
      {
        geometry: head,
        material: new THREE.MeshStandardMaterial({
          color: '#ff4d8d',
          roughness: 0.35,
          emissive: new THREE.Color('#ff86bd'),
          emissiveIntensity: 0.25,
        }),
        offsetY: 6,
      },
      {
        geometry: swirl,
        material: new THREE.MeshStandardMaterial({ color: '#fff3ce', roughness: 0.28, metalness: 0.04 }),
        offsetY: 6,
      },
      {
        geometry: candyDrop,
        material: new THREE.MeshStandardMaterial({ color: '#fff5fa', roughness: 0.24, emissive: '#ffb1d4', emissiveIntensity: 0.12 }),
        offsetY: 8.2,
      },
    ],
    count: 150,
    lateralRange: [12, 52],
    scaleRange: [0.8, 2.1],
  };
}

function palmDecor(): DecorSpec {
  const trunk = new THREE.CylinderGeometry(0.22, 0.34, 7, 7);
  const leaves = new THREE.ConeGeometry(2.6, 2.2, 7, 1, true);
  const canopy = new THREE.SphereGeometry(2.15, 10, 7);
  const coconut = new THREE.SphereGeometry(0.42, 8, 6);
  return {
    parts: [
      {
        geometry: trunk,
        material: new THREE.MeshStandardMaterial({ color: '#8a5c35', roughness: 0.85 }),
        offsetY: 3.5,
      },
      {
        geometry: leaves,
        material: new THREE.MeshStandardMaterial({
          color: '#2f9e55',
          roughness: 0.7,
          side: THREE.DoubleSide,
        }),
        offsetY: 7.4,
      },
      {
        geometry: canopy,
        material: new THREE.MeshStandardMaterial({ color: '#51bd68', roughness: 0.72, flatShading: true }),
        offsetY: 7.4,
      },
      {
        geometry: coconut,
        material: new THREE.MeshStandardMaterial({ color: '#9b6339', roughness: 0.88 }),
        offsetY: 6.2,
      },
    ],
    count: 170,
    lateralRange: [11, 60],
    scaleRange: [0.85, 1.6],
  };
}

/** Textura de ventanas encendidas para los rascacielos de Ciudad Neon. */
function makeWindowTexture(seed: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0d0922';
  ctx.fillRect(0, 0, 64, 128);
  const palette = ['#4de3ff', '#ff5dbd', '#ffe169', '#9f7bff'];
  const random = seededRandom(seed);
  for (let y = 4; y < 124; y += 10) {
    for (let x = 4; x < 60; x += 10) {
      if (random() < 0.68) {
        ctx.fillStyle = palette[Math.floor(random() * palette.length)]!;
        ctx.globalAlpha = 0.5 + random() * 0.5;
        ctx.fillRect(x, y, 6, 6);
      }
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 6);
  return tex;
}

function cityDecor(): DecorSpec {
  const tower = new THREE.BoxGeometry(7, 40, 7);
  const crown = new THREE.BoxGeometry(8.2, 1.1, 8.2);
  const beacon = new THREE.SphereGeometry(0.7, 8, 6);
  const windows = makeWindowTexture(0x4e454f4e);
  return {
    parts: [
      {
        geometry: tower,
        material: new THREE.MeshStandardMaterial({
          color: '#1a1436',
          roughness: 0.4,
          metalness: 0.5,
          map: windows,
          emissiveMap: windows,
          emissive: new THREE.Color('#ffffff'),
          emissiveIntensity: 0.9,
        }),
        offsetY: 20,
      },
      {
        geometry: crown,
        material: new THREE.MeshStandardMaterial({ color: '#ff59c7', roughness: 0.28, metalness: 0.42, emissive: '#a51b8c', emissiveIntensity: 0.65 }),
        offsetY: 40.4,
      },
      {
        geometry: beacon,
        material: new THREE.MeshStandardMaterial({ color: '#aaf8ff', emissive: '#48dcff', emissiveIntensity: 1.8, roughness: 0.18 }),
        offsetY: 42,
      },
    ],
    count: 120,
    lateralRange: [16, 85],
    scaleRange: [0.6, 2.4],
  };
}

/** Moteado sutil para que el terreno lea como arena, azúcar o cacao. */
function makeGroundTexture(base: string, seed: number): THREE.Texture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const random = seededRandom(seed);
  const colors = ['rgba(255,255,255,0.12)', 'rgba(80,35,70,0.08)', 'rgba(255,210,120,0.13)'];
  for (let i = 0; i < 2300; i++) {
    ctx.fillStyle = colors[Math.floor(random() * colors.length)]!;
    const r = 0.5 + random() * 2.2;
    ctx.beginPath();
    ctx.arc(random() * size, random() * size, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(24, 24);
  texture.anisotropy = 8;
  return texture;
}

function groundTextureFor(trackId: string, base: string): THREE.Texture {
  // Las ilustraciones panorámicas sirven de referencia de arte para cada
  // mundo; en el suelo usamos grano procedural para no repetir castillos,
  // carreteras o elementos del paisaje como una textura plana.
  return makeGroundTexture(base, hashString(trackId));
}

/** Montañas de helado: barquillos coronados por bolas de nata y fresa. */
function buildWorldLandmark(
  id: string,
  keep: <T extends { dispose: () => void }>(resource: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const material = (color: string, roughness = 0.4, emissive?: string): THREE.MeshStandardMaterial =>
    keep(new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness: id === 'ciudad-neon' || id === 'ruta-galaxia' ? 0.28 : 0.02,
      ...(emissive ? { emissive: new THREE.Color(emissive), emissiveIntensity: 0.75 } : {}),
    }));
  const add = (geometry: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const mesh = new THREE.Mesh(keep(geometry), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  if (id === 'candy-kingdom') {
    const cake = material('#f3b6ce', 0.3);
    const icing = material('#fff0f5', 0.24);
    const roof = material('#e85e9d', 0.28);
    add(new THREE.BoxGeometry(48, 22, 34), cake, 0, 11, 0);
    add(new THREE.BoxGeometry(52, 4, 38), icing, 0, 23, 0);
    for (const [x, z] of [[-19,-13],[-19,13],[19,-13],[19,13],[0,0]] as const) {
      const tall = x === 0 && z === 0;
      const h = tall ? 48 : 34;
      add(new THREE.CylinderGeometry(5.2, 6.2, h, 16), cake, x, 22 + h / 2 - 5, z);
      add(new THREE.ConeGeometry(8, 15, 16), roof, x, 22 + h + 2.5, z);
      add(new THREE.SphereGeometry(1.5, 12, 8), icing, x, 22 + h + 11, z);
    }
  } else if (id === 'paraiso-caribeno') {
    const porcelain = material('#fff3dd', 0.28);
    const stripe = material('#f17b9b', 0.25);
    add(new THREE.CylinderGeometry(7, 9, 40, 24), porcelain, 0, 20, 0);
    add(new THREE.CylinderGeometry(8, 8, 4, 24), stripe, 0, 31, 0);
    add(new THREE.CylinderGeometry(9, 9, 2, 24), stripe, 0, 41, 0);
    add(new THREE.ConeGeometry(8, 9, 20), stripe, 0, 46, 0);
    add(new THREE.SphereGeometry(2.2, 12, 8), material('#baf8ff', 0.15, '#56e8ff'), 0, 42, 0);
  } else if (id === 'ciudad-neon') {
    const tower = material('#252052', 0.32);
    const cyan = material('#7df6ff', 0.18, '#3deaff');
    const magenta = material('#ff68d2', 0.18, '#ff42ca');
    for (const [x, z, h] of [[-20,0,65],[18,2,90],[0,-17,53]] as const) {
      add(new THREE.BoxGeometry(14, h, 13), tower, x, h / 2, z);
      add(new THREE.BoxGeometry(16, 1.5, 15), x < 0 ? magenta : cyan, x, h + 0.8, z);
    }
    const ring = add(new THREE.TorusGeometry(20, 1.4, 12, 64), cyan, 0, 25, 20);
    ring.rotation.y = Math.PI / 2;
  } else if (id === 'reino-helado') {
    const ice = material('#bceeff', 0.2, '#73d8ff');
    const snow = material('#fff9f0', 0.42);
    for (const [x, h, z] of [[-20,46,0],[-7,62,-4],[11,52,1],[25,38,-2]] as const) {
      add(new THREE.ConeGeometry(17, h, 9), ice, x, h / 2, z);
      add(new THREE.SphereGeometry(14, 12, 8), snow, x, h - 6, z);
    }
    const waterfallMaterial = material('#7deaff', 0.16, '#46d5ff');
    waterfallMaterial.transparent = true;
    waterfallMaterial.opacity = 0.78;
    waterfallMaterial.depthWrite = false;
    add(new THREE.BoxGeometry(8, 42, 1), waterfallMaterial, 7, 22, 4);
  } else if (id === 'volcan-rush') {
    const cocoa = material('#512c27', 0.62);
    const lava = material('#ff8a36', 0.2, '#ff4b17');
    add(new THREE.ConeGeometry(55, 112, 20), cocoa, 0, 56, 0);
    add(new THREE.CylinderGeometry(19, 24, 7, 20), lava, 0, 107, 0);
    const stream = add(new THREE.BoxGeometry(8, 42, 2), lava, 31, 25, 0);
    stream.rotation.z = -0.22;
  } else {
    const candy = material('#f48fdf', 0.24, '#ad5dff');
    const chocolate = material('#613c78', 0.38);
    const ringMat = material('#ffe5a0', 0.18, '#ffbd64');
    add(new THREE.SphereGeometry(26, 24, 16), candy, -18, 42, 0);
    add(new THREE.SphereGeometry(34, 24, 16), chocolate, 27, 61, -8);
    const orbit = add(new THREE.TorusGeometry(43, 1.1, 10, 64), ringMat, 27, 61, -8);
    orbit.rotation.set(0.8, 0.1, 0.2);
  }
  return group;
}

function iceDecor(): DecorSpec {
  const barquillo = new THREE.ConeGeometry(2.2, 8, 8);
  const bola = new THREE.SphereGeometry(2.6, 14, 11);
  const guinda = new THREE.SphereGeometry(0.8, 10, 8);
  const fresa = new THREE.SphereGeometry(2.35, 12, 9);
  const sprinkle = new THREE.CapsuleGeometry(0.12, 0.55, 3, 6);
  return {
    parts: [
      {
        geometry: barquillo,
        material: new THREE.MeshStandardMaterial({ color: '#e0a761', roughness: 0.8 }),
        offsetY: 4,
      },
      {
        geometry: bola,
        material: new THREE.MeshStandardMaterial({ color: '#fff6ea', roughness: 0.45 }),
        offsetY: 8.6,
      },
      {
        geometry: guinda,
        material: new THREE.MeshStandardMaterial({
          color: '#e83e75',
          roughness: 0.35,
          emissive: new THREE.Color('#ff7aa8'),
          emissiveIntensity: 0.2,
        }),
        offsetY: 11.4,
      },
      {
        geometry: fresa,
        material: new THREE.MeshStandardMaterial({ color: '#ff9dbd', roughness: 0.48, flatShading: true }),
        offsetY: 8.9,
      },
      {
        geometry: sprinkle,
        material: new THREE.MeshStandardMaterial({ color: '#72d6ce', roughness: 0.32, emissive: '#238c86', emissiveIntensity: 0.12 }),
        offsetY: 10.4,
      },
    ],
    count: 150,
    lateralRange: [11, 70],
    scaleRange: [0.5, 2.4],
  };
}

/** Volcán de chocolate: pepitas de cacao y chorretones de fondue. */
function volcanoDecor(): DecorSpec {
  const pepita = new THREE.IcosahedronGeometry(2.4, 0);
  const chorreton = new THREE.SphereGeometry(1.5, 10, 8);
  const lava = new THREE.TorusGeometry(1.55, 0.22, 8, 18);
  const ember = new THREE.SphereGeometry(0.45, 7, 5);
  return {
    parts: [
      {
        geometry: pepita,
        material: new THREE.MeshStandardMaterial({
          color: '#4e2a14',
          roughness: 0.6,
          metalness: 0.1,
        }),
        offsetY: 1.2,
      },
      {
        geometry: chorreton,
        material: new THREE.MeshStandardMaterial({
          color: '#8b4a1f',
          roughness: 0.28,
          emissive: new THREE.Color('#c2702c'),
          emissiveIntensity: 0.3,
        }),
        offsetY: 3.2,
      },
      {
        geometry: lava,
        material: new THREE.MeshStandardMaterial({ color: '#ff9a38', roughness: 0.22, emissive: '#ff571e', emissiveIntensity: 1.15 }),
        offsetY: 4.2,
      },
      {
        geometry: ember,
        material: new THREE.MeshStandardMaterial({ color: '#ffb24f', roughness: 0.25, emissive: '#ff5a17', emissiveIntensity: 1.7 }),
        offsetY: 5.4,
      },
    ],
    count: 200,
    lateralRange: [11, 75],
    scaleRange: [0.5, 2.6],
  };
}

function galaxyDecor(): DecorSpec {
  const crystal = new THREE.OctahedronGeometry(2.2, 0);
  const ring = new THREE.TorusGeometry(2.8, 0.12, 8, 32);
  const star = new THREE.SphereGeometry(0.38, 8, 6);
  return {
    parts: [
      {
        geometry: crystal,
        material: new THREE.MeshStandardMaterial({
          color: '#6f5cff',
          roughness: 0.2,
          metalness: 0.6,
          emissive: new THREE.Color('#c9b8ff'),
          emissiveIntensity: 0.7,
        }),
        offsetY: 2,
      },
      {
        geometry: ring,
        material: new THREE.MeshStandardMaterial({ color: '#ffd5fb', roughness: 0.2, metalness: 0.65, emissive: '#c27aff', emissiveIntensity: 0.55 }),
        offsetY: 2,
      },
      {
        geometry: star,
        material: new THREE.MeshStandardMaterial({ color: '#fff2a8', emissive: '#ffcf4d', emissiveIntensity: 1.1, roughness: 0.2 }),
        offsetY: 4.3,
      },
    ],
    count: 160,
    lateralRange: [13, 80],
    scaleRange: [0.5, 2.2],
  };
}

function decorFor(trackId: string): DecorSpec {
  switch (trackId) {
    case 'candy-kingdom':
      return candyDecor();
    case 'paraiso-caribeno':
      return palmDecor();
    case 'ciudad-neon':
      return cityDecor();
    case 'reino-helado':
      return iceDecor();
    case 'volcan-rush':
      return volcanoDecor();
    default:
      return galaxyDecor();
  }
}

/** Mar animado para el mundo caribeno: un plano con olas en el shader. */
function buildOcean(level: number): { mesh: THREE.Mesh; uniforms: Record<string, THREE.IUniform> } {
  const geo = new THREE.PlaneGeometry(4000, 4000, 80, 80);
  const uniforms = {
    time: { value: 0 },
    shallow: { value: new THREE.Color('#38d6d0') },
    deep: { value: new THREE.Color('#0a6f9e') },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: /* glsl */ `
      uniform float time;
      varying float vWave;
      void main() {
        vec3 p = position;
        float w = sin(p.x * 0.02 + time * 1.1) * 0.9 + sin(p.y * 0.031 - time * 0.8) * 0.7;
        p.z += w;
        vWave = w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 shallow;
      uniform vec3 deep;
      varying float vWave;
      void main() {
        float t = clamp(vWave * 0.35 + 0.5, 0.0, 1.0);
        vec3 c = mix(deep, shallow, t);
        // Espuma en las crestas.
        c += smoothstep(0.85, 1.0, t) * 0.5;
        gl_FragColor = vec4(c, 0.88);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = level;
  return { mesh, uniforms };
}

/** Campo de estrellas que acompana a la camara. */
function buildStars(count: number): THREE.Points {
  const positions = new Float32Array(count * 3);
  const random = seededRandom(1337);
  for (let i = 0; i < count; i++) {
    // Distribucion en una capa esferica alta.
    const theta = random() * Math.PI * 2;
    const phi = Math.acos(random() * 0.9 + 0.05);
    const r = 900 + random() * 500;
    positions[i * 3 + 0] = Math.sin(phi) * Math.cos(theta) * r;
    positions[i * 3 + 1] = Math.cos(phi) * r * 0.6 + 150;
    positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: '#ffffff',
    size: 3.2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.9,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

/** Nieve o ceniza cayendo alrededor de la camara. */
function buildFalling(count: number, color: string, size: number): THREE.Points {
  const positions = new Float32Array(count * 3);
  const random = seededRandom(7331);
  for (let i = 0; i < count; i++) {
    positions[i * 3 + 0] = (random() - 0.5) * 220;
    positions[i * 3 + 1] = random() * 90;
    positions[i * 3 + 2] = (random() - 0.5) * 220;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

/** Lo que el preset de calidad decide sobre el decorado. */
export interface AjustesEntorno {
  /** Lado del mapa de sombras. 0 = el sol no proyecta sombra. */
  sombras: number;
  /** Fraccion del decorado que se coloca, de 0 a 1. */
  decorado: number;
}

export function buildEnvironment(
  scene: THREE.Scene,
  track: TrackGeometry,
  ajustes: AjustesEntorno = { sombras: 2048, decorado: 1 },
): EnvironmentHandle {
  const def = track.def;
  const amb = def.ambience;
  const disposables: { dispose: () => void }[] = [];
  const added: THREE.Object3D[] = [];

  const keep = <T extends { dispose: () => void }>(x: T): T => {
    disposables.push(x);
    return x;
  };
  const place = <T extends THREE.Object3D>(o: T): T => {
    scene.add(o);
    added.push(o);
    return o;
  };

  // A sculpted landmark gives each course a recognizable skyline inspired by
  // its approved landscape art without using a flat picture in the 3D scene.
  const landmark = buildWorldLandmark(def.id, keep);
  const landmarkDistance = track.length * 0.38;
  const landmarkPoint = track.pointAt(landmarkDistance, track.halfWidth + 110);
  const landmarkSample = track.sampleAtDistance(landmarkDistance);
  landmark.position.set(landmarkPoint.x, landmarkPoint.y, landmarkPoint.z);
  landmark.rotation.y = Math.atan2(landmarkSample.tangent.x, landmarkSample.tangent.z);
  place(landmark);

  // --- Cielo y niebla ------------------------------------------------------
  const sky = place(buildSky(amb.skyTop, amb.skyBottom));
  keep(sky.geometry);
  keep(sky.material as THREE.Material);

  scene.fog = amb.fogDensity > 0 ? new THREE.FogExp2(amb.fogColor, amb.fogDensity) : null;

  // --- Luces ---------------------------------------------------------------
  const hemi = place(
    new THREE.HemisphereLight(amb.ambientColor, amb.groundColor, amb.ambientIntensity),
  );
  const sun = place(new THREE.DirectionalLight(amb.sunColor, amb.sunIntensity));
  sun.position.set(220, 320, 160);
  // En el preset bajo el sol no proyecta: es el recorte mas grande que hay.
  sun.castShadow = ajustes.sombras > 0;
  const ladoSombra = Math.max(256, ajustes.sombras || 256);
  sun.shadow.mapSize.set(ladoSombra, ladoSombra);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 900;
  const shadowSpan = 260;
  sun.shadow.camera.left = -shadowSpan;
  sun.shadow.camera.right = shadowSpan;
  sun.shadow.camera.top = shadowSpan;
  sun.shadow.camera.bottom = -shadowSpan;
  sun.shadow.bias = -0.0005;
  // La sombra sigue al jugador: un mapa de sombras que cubra todo el circuito
  // seria inutilmente borroso.
  const sunTarget = place(new THREE.Object3D());
  sun.target = sunTarget;

  // --- Suelo ----------------------------------------------------------------
  let minY = Infinity;
  for (const s of track.samples) minY = Math.min(minY, s.position.y);
  const groundGeo = keep(new THREE.PlaneGeometry(6000, 6000));
  const groundTexture = keep(groundTextureFor(def.id, amb.groundColor));
  const groundMat = keep(
    new THREE.MeshStandardMaterial({ map: groundTexture, color: '#ffffff', roughness: 0.94 }),
  );
  const ground = place(new THREE.Mesh(groundGeo, groundMat));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = minY - 6;
  ground.receiveShadow = true;

  // --- Decorado del mundo ---------------------------------------------------
  const spec = decorFor(def.id);
  const random = seededRandom(hashString(def.id));
  const matrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  const scales: number[] = [];

  /*
    Cuantos adornos se colocan de verdad.

    Se reparten igual de espaciados por el circuito, no se quitan de un
    tramo: la distancia entre uno y otro sale de dividir la vuelta entre
    `cuantos`, asi que bajar la densidad deja el mundo mas suelto pero
    igual de poblado en todas partes. Nunca por debajo de 40, porque un
    circuito pelado parece roto y no «de calidad baja».
  */
  const cuantos = Math.max(40, Math.round(spec.count * Math.max(0, Math.min(1, ajustes.decorado))));

  for (let i = 0; i < cuantos; i++) {
    const distance = (i / cuantos) * track.length + random() * 12;
    const side = random() < 0.5 ? -1 : 1;
    const [minLat, maxLat] = spec.lateralRange;
    const lateral = side * (track.halfWidth + minLat + random() * (maxLat - minLat));
    const sample = track.sampleAtDistance(distance);
    const scale = spec.scaleRange[0] + random() * (spec.scaleRange[1] - spec.scaleRange[0]);
    dummy.position.set(
      sample.position.x + sample.right.x * lateral,
      sample.position.y,
      sample.position.z + sample.right.z * lateral,
    );
    dummy.rotation.y = random() * Math.PI * 2;
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    matrices.push(dummy.matrix.clone());
    scales.push(scale);
  }

  for (const part of spec.parts) {
    keep(part.geometry);
    keep(part.material);
    const inst = place(new THREE.InstancedMesh(part.geometry, part.material, matrices.length));
    inst.castShadow = true;
    inst.receiveShadow = false;
    for (let i = 0; i < matrices.length; i++) {
      // Cada parte del objeto va a su propia altura, escalada igual que el resto.
      const m = matrices[i]!.clone();
      const lift = new THREE.Matrix4().makeTranslation(0, part.offsetY * scales[i]!, 0);
      inst.setMatrixAt(i, lift.multiply(m));
    }
    inst.instanceMatrix.needsUpdate = true;
  }

  // --- Extras por mundo -----------------------------------------------------
  let oceanUniforms: Record<string, THREE.IUniform> | null = null;
  let falling: THREE.Points | null = null;
  let stars: THREE.Points | null = null;

  if (def.id === 'paraiso-caribeno') {
    const ocean = buildOcean(minY - 4);
    keep(ocean.mesh.geometry);
    keep(ocean.mesh.material as THREE.Material);
    place(ocean.mesh);
    oceanUniforms = ocean.uniforms;
  }

  if (def.id === 'reino-helado') {
    falling = place(buildFalling(2200, '#ffffff', 0.9));
    keep(falling.geometry);
    keep(falling.material as THREE.Material);
  }

  if (def.id === 'volcan-rush') {
    falling = place(buildFalling(1400, '#c08552', 0.8));
    keep(falling.geometry);
    keep(falling.material as THREE.Material);
  }

  if (def.id === 'ruta-galaxia' || def.id === 'ciudad-neon') {
    stars = place(buildStars(def.id === 'ruta-galaxia' ? 2600 : 900));
    keep(stars.geometry);
    keep(stars.material as THREE.Material);
  }

  // Planetas de fondo para la ruta galactica.
  if (def.id === 'ruta-galaxia') {
    const planetGeo = keep(new THREE.SphereGeometry(1, 24, 18));
    const planetColors = ['#ff7ab8', '#ffd166', '#7cc8ff', '#b980ff'];
    planetColors.forEach((c, i) => {
      const mat = keep(
        new THREE.MeshStandardMaterial({
          color: c,
          emissive: new THREE.Color(c),
          emissiveIntensity: 0.35,
          roughness: 0.6,
        }),
      );
      const planet = place(new THREE.Mesh(planetGeo, mat));
      const angle = (i / planetColors.length) * Math.PI * 2 + 0.6;
      const radius = 1100;
      planet.position.set(Math.cos(angle) * radius, 240 + i * 70, Math.sin(angle) * radius);
      planet.scale.setScalar(70 + i * 35);
    });
  }

  const fallingSpeed = def.id === 'volcan-rush' ? -4 : -9;

  return {
    update: (dt, time, cameraPos) => {
      sky.position.copy(cameraPos);
      if (stars) stars.position.copy(cameraPos);

      // La luz y su sombra acompanan a la camara.
      sun.position.set(cameraPos.x + 220, cameraPos.y + 320, cameraPos.z + 160);
      sunTarget.position.copy(cameraPos);

      if (oceanUniforms) {
        (oceanUniforms.time as THREE.IUniform).value = time;
      }

      if (falling) {
        falling.position.x = cameraPos.x;
        falling.position.z = cameraPos.z;
        const attr = falling.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 1; i < arr.length; i += 3) {
          arr[i] = arr[i]! + fallingSpeed * dt;
          if (arr[i]! < 0) arr[i] = 90;
        }
        attr.needsUpdate = true;
      }
      void hemi;
    },
    dispose: () => {
      for (const o of added) o.removeFromParent();
      for (const d of disposables) d.dispose();
      scene.fog = null;
    },
  };
}
