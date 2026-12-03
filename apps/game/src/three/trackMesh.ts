/**
 * Construye la geometria 3D de un circuito a partir de su spline.
 *
 * Idea: recorremos las muestras de la linea central y, en cada una, calculamos
 * el borde izquierdo y el derecho (centro +/- mitad del ancho por el vector
 * "right" que ya nos da la pista). Uniendo dos muestras consecutivas sale un
 * cuadrilatero de asfalto. Repetido ~1500 veces, eso es la carretera.
 *
 * El mismo truco sirve para los bordillos y los quitamiedos: solo cambia a que
 * distancia del centro empieza y acaba la cinta, y a que altura.
 */

import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { TrackGeometry } from '@candy-car/shared';

const FINISH_MODEL_URL = '/models/candy_meta_3d.glb';
let finishModel: Promise<GLTF> | null = null;

function loadFinishModel(): Promise<GLTF> {
  if (!finishModel) {
    finishModel = new GLTFLoader().loadAsync(FINISH_MODEL_URL).catch((error: unknown) => {
      finishModel = null;
      throw error;
    });
  }
  return finishModel;
}

/** Una cinta a lo largo de la pista: de `from` a `to` metros del centro. */
interface RibbonOptions {
  from: number;
  to: number;
  /** Altura sobre el asfalto. */
  lift?: number;
  /** Cuantos metros de pista cubre una repeticion vertical de la textura. */
  textureLength?: number;
}

function buildRibbon(track: TrackGeometry, opts: RibbonOptions): THREE.BufferGeometry {
  const { from, to, lift = 0, textureLength = 12 } = opts;
  const samples = track.samples;
  const n = samples.length;

  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    const s = samples[i]!;
    const p = s.position;
    const r = s.right;
    const base = i * 6;
    positions[base + 0] = p.x + r.x * from;
    positions[base + 1] = p.y + lift;
    positions[base + 2] = p.z + r.z * from;
    positions[base + 3] = p.x + r.x * to;
    positions[base + 4] = p.y + lift;
    positions[base + 5] = p.z + r.z * to;

    const v = s.distance / textureLength;
    const uvBase = i * 4;
    uvs[uvBase + 0] = 0;
    uvs[uvBase + 1] = v;
    uvs[uvBase + 2] = 1;
    uvs[uvBase + 3] = v;
  }

  for (let i = 0; i < n; i++) {
    const a = i * 2;
    const b = a + 1;
    const next = ((i + 1) % n) * 2;
    const c = next;
    const d = next + 1;
    indices.push(a, c, b, b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/** Pared vertical a una distancia fija del centro, de altura `height`. */
function buildWall(
  track: TrackGeometry,
  lateral: number,
  height: number,
): THREE.BufferGeometry {
  const samples = track.samples;
  const n = samples.length;
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    const s = samples[i]!;
    const x = s.position.x + s.right.x * lateral;
    const z = s.position.z + s.right.z * lateral;
    const base = i * 6;
    positions[base + 0] = x;
    positions[base + 1] = s.position.y;
    positions[base + 2] = z;
    positions[base + 3] = x;
    positions[base + 4] = s.position.y + height;
    positions[base + 5] = z;

    const u = s.distance / 8;
    const uvBase = i * 4;
    uvs[uvBase + 0] = u;
    uvs[uvBase + 1] = 0;
    uvs[uvBase + 2] = u;
    uvs[uvBase + 3] = 1;
  }

  for (let i = 0; i < n; i++) {
    const a = i * 2;
    const b = a + 1;
    const next = ((i + 1) % n) * 2;
    indices.push(a, next, b, b, next, next + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Textura de asfalto generada al vuelo con un canvas.
 * Generarla en codigo en vez de cargar un PNG tiene dos ventajas: el proyecto
 * no depende de archivos externos que puedan faltar, y podemos recolorearla
 * por mundo sin exportar nada.
 */
function makeAsphaltTexture(base: string, lineColor: string): THREE.Texture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Grano del asfalto.
  for (let i = 0; i < 2600; i++) {
    const a = Math.random() * 0.07;
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  // Lineas continuas de los bordes.
  ctx.fillStyle = lineColor;
  ctx.fillRect(6, 0, 7, size);
  ctx.fillRect(size - 13, 0, 7, size);

  // Linea discontinua central.
  for (let y = 0; y < size; y += 64) {
    ctx.fillRect(size / 2 - 3, y, 6, 36);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Textura de bordillo a rayas, estilo baston de caramelo. */
function makeCurbTexture(colorA: string, colorB: string): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = colorB;
  ctx.fillRect(0, 32, 32, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Textura de cuadros blanco y negro para la linea de meta. */
function makeFinishTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const cell = 16;
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#20141f';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export interface TrackVisual {
  group: THREE.Group;
  /** Materiales y geometrias creadas, para liberarlas al cambiar de pista. */
  dispose: () => void;
  /** Mallas de las plataformas de turbo, para animarlas. */
  boostPads: THREE.Mesh[];
}

export function buildTrackVisual(track: TrackGeometry): TrackVisual {
  const def = track.def;
  const amb = def.ambience;
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  let disposed = false;
  const hw = track.halfWidth;

  const keep = <T extends { dispose: () => void }>(x: T): T => {
    disposables.push(x);
    return x;
  };

  // --- Asfalto ------------------------------------------------------------
  const asphaltTex = keep(makeAsphaltTexture(roadBaseColor(def.id), roadLineColor(def.id)));
  asphaltTex.repeat.set(1, 1);
  const roadGeo = keep(buildRibbon(track, { from: -hw, to: hw, lift: 0, textureLength: 26 }));
  const roadMat = keep(
    new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: def.id === 'reino-helado' ? 0.25 : 0.82,
      metalness: def.id === 'ciudad-neon' ? 0.35 : 0.05,
      side: THREE.DoubleSide,
    }),
  );
  const road = new THREE.Mesh(roadGeo, roadMat);
  road.receiveShadow = true;
  road.name = 'asfalto';
  group.add(road);

  // --- Bordillos a rayas ---------------------------------------------------
  const curbTex = keep(makeCurbTexture(curbColors(def.id)[0]!, curbColors(def.id)[1]!));
  curbTex.repeat.set(1, 1);
  const curbMat = keep(new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.6 }));
  for (const sign of [-1, 1]) {
    const geo = keep(
      buildRibbon(track, {
        from: sign * hw,
        to: sign * (hw + 1.6),
        lift: 0.08,
        textureLength: 4,
      }),
    );
    const mesh = new THREE.Mesh(geo, curbMat);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // --- Zona de escape (lo que hay justo fuera de la pista) -----------------
  const runoffMat = keep(
    new THREE.MeshStandardMaterial({ color: amb.groundColor, roughness: 0.95 }),
  );
  for (const sign of [-1, 1]) {
    const geo = keep(
      buildRibbon(track, {
        from: sign * (hw + 1.6),
        to: sign * (hw + 9),
        lift: -0.05,
        textureLength: 20,
      }),
    );
    group.add(new THREE.Mesh(geo, runoffMat));
  }

  // --- Quitamiedos ---------------------------------------------------------
  const wallMat = keep(
    new THREE.MeshStandardMaterial({
      color: wallColor(def.id),
      roughness: 0.5,
      metalness: 0.2,
      emissive: new THREE.Color(wallEmissive(def.id)),
      emissiveIntensity: def.id === 'ciudad-neon' || def.id === 'ruta-galaxia' ? 0.8 : 0.12,
      side: THREE.DoubleSide,
    }),
  );
  for (const sign of [-1, 1]) {
    const geo = keep(buildWall(track, sign * (hw + 9), 2.2));
    const mesh = new THREE.Mesh(geo, wallMat);
    mesh.castShadow = false;
    group.add(mesh);
  }

  // --- Linea de meta -------------------------------------------------------
  const finishTex = keep(makeFinishTexture());
  finishTex.repeat.set(10, 1);
  const finishSample = track.sampleAtDistance(0);
  const finishGeo = keep(new THREE.PlaneGeometry(track.def.roadWidth, 4));
  const finishMat = keep(new THREE.MeshStandardMaterial({ map: finishTex, roughness: 0.7 }));
  const finish = new THREE.Mesh(finishGeo, finishMat);
  // Orden de Euler XYZ: primero gira en su propio plano (z) y luego se tumba (x).
  // Con ese orden, el eje X local acaba apuntando a (cos yaw, 0, -sin yaw),
  // que es justo el vector "derecha" de la pista. Por eso aqui va +yaw y no -yaw.
  finish.rotation.x = -Math.PI / 2;
  finish.rotation.z = finishSample.yaw;
  finish.position.set(
    finishSample.position.x,
    finishSample.position.y + 0.06,
    finishSample.position.z,
  );
  group.add(finish);

  // Arco de reserva mientras carga el GLB, o si falla la red.
  const archFallback = new THREE.Group();
  group.add(archFallback);
  const archMat = keep(
    new THREE.MeshStandardMaterial({ color: '#ff4d8d', roughness: 0.4, metalness: 0.3 }),
  );
  const postGeo = keep(new THREE.CylinderGeometry(0.5, 0.6, 9, 10));
  const beamGeo = keep(new THREE.BoxGeometry(track.def.roadWidth + 4, 1.6, 1.2));
  for (const sign of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, archMat);
    post.position.set(
      finishSample.position.x + finishSample.right.x * sign * (hw + 1.5),
      finishSample.position.y + 4.5,
      finishSample.position.z + finishSample.right.z * sign * (hw + 1.5),
    );
    post.castShadow = true;
    archFallback.add(post);
  }
  const beam = new THREE.Mesh(beamGeo, archMat);
  beam.position.set(
    finishSample.position.x,
    finishSample.position.y + 9.2,
    finishSample.position.z,
  );
  beam.rotation.y = finishSample.yaw;
  archFallback.add(beam);

  // El GLB está modelado en Z-up. Se convierte a Y-up, se ajusta a cada pista
  // y se combinan sus piezas para no elevar los draw calls en móviles.
  void loadFinishModel()
    .then((gltf) => {
      if (disposed) return;
      gltf.scene.updateMatrixWorld(true);
      const parts: THREE.BufferGeometry[] = [];
      gltf.scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        const geometry = object.geometry.clone();
        geometry.applyMatrix4(object.matrixWorld);
        const support = object.name.match(/^(?:pillar|band|base|cap|ring)([01])/i);
        if (support) geometry.translate(Number(support[1]) === 0 ? -0.9 : 0.9, 0, 0);
        parts.push(geometry);
      });

      const merged = mergeGeometries(parts, false);
      for (const part of parts) part.dispose();
      if (!merged || disposed) {
        merged?.dispose();
        return;
      }
      if (!merged.hasAttribute('normal')) merged.computeVertexNormals();
      const material = new THREE.MeshStandardMaterial({
        vertexColors: merged.hasAttribute('color'),
        color: '#ffffff',
        roughness: 0.28,
        metalness: 0.08,
        envMapIntensity: 1.2,
      });
      const archMesh = new THREE.Mesh(merged, material);
      archMesh.name = 'arco-meta-candy-glb';
      archMesh.castShadow = true;
      archMesh.receiveShadow = true;

      const scaleX = (track.def.roadWidth + 4) / 10.8;
      archMesh.scale.set(scaleX, scaleX, 10 / 6.79);
      archMesh.rotation.set(-Math.PI / 2, finishSample.yaw, 0);
      archMesh.position.set(
        finishSample.position.x,
        finishSample.position.y,
        finishSample.position.z,
      );
      if (disposed) {
        merged.dispose();
        material.dispose();
        return;
      }
      group.add(archMesh);
      archFallback.visible = false;
      disposables.push(merged, material);
    })
    .catch((error: unknown) => {
      console.warn('No se pudo cargar el arco GLB; se conserva el arco de reserva.', error);
    });

  // --- Plataformas de turbo -------------------------------------------------
  const padMat = keep(
    new THREE.MeshStandardMaterial({
      color: '#ffd166',
      emissive: new THREE.Color('#ff8a3d'),
      emissiveIntensity: 1.2,
      roughness: 0.3,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const padGeo = keep(new THREE.PlaneGeometry(6, 7));
  const boostPads: THREE.Mesh[] = [];
  for (const pad of def.boostPads) {
    const distance = pad.t * track.length;
    const sample = track.sampleAtDistance(distance);
    const lateral = pad.lateral * hw * 0.8;
    const mesh = new THREE.Mesh(padGeo, padMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = sample.yaw;
    mesh.position.set(
      sample.position.x + sample.right.x * lateral,
      sample.position.y + 0.09,
      sample.position.z + sample.right.z * lateral,
    );
    group.add(mesh);
    boostPads.push(mesh);
  }

  // --- Rampas de despegue del planeador ------------------------------------
  // Una cuña que sube: se ve de lejos y se entiende sola. Encima, flechas
  // que apuntan arriba para que nadie dude de para qué sirve.
  const rampaMat = keep(
    new THREE.MeshStandardMaterial({
      color: '#ffd166',
      emissive: new THREE.Color('#ff9f1c'),
      emissiveIntensity: 0.45,
      roughness: 0.4,
      metalness: 0.2,
    }),
  );
  const flechaMat = keep(
    new THREE.MeshBasicMaterial({ color: '#fffaf3', side: THREE.DoubleSide }),
  );
  const rampaGeo = keep(new THREE.BoxGeometry(14, 0.5, 11));
  const flechaGeo = keep(new THREE.ConeGeometry(0.9, 2, 3));

  for (const pad of def.glidePads ?? []) {
    const distance = pad.t * track.length;
    const sample = track.sampleAtDistance(distance);
    const lateral = pad.lateral * hw * 0.8;

    const rampa = new THREE.Mesh(rampaGeo, rampaMat);
    rampa.position.set(
      sample.position.x + sample.right.x * lateral,
      sample.position.y + 0.55,
      sample.position.z + sample.right.z * lateral,
    );
    rampa.rotation.y = sample.yaw;
    // Inclinada hacia arriba en el sentido de la marcha.
    rampa.rotateX(-0.3);
    rampa.castShadow = true;
    rampa.receiveShadow = true;
    group.add(rampa);

    for (let i = 0; i < 3; i++) {
      const flecha = new THREE.Mesh(flechaGeo, flechaMat);
      flecha.position.set(
        sample.position.x + sample.right.x * (lateral + (i - 1) * 3.6),
        sample.position.y + 1.9,
        sample.position.z + sample.right.z * (lateral + (i - 1) * 3.6),
      );
      flecha.rotation.y = sample.yaw;
      flecha.rotateX(Math.PI / 2 - 0.5);
      group.add(flecha);
    }
  }

  return {
    group,
    boostPads,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

// --- Paletas por mundo ------------------------------------------------------

function roadBaseColor(id: string): string {
  switch (id) {
    case 'candy-kingdom':
      return '#6b4a7a';
    case 'paraiso-caribeno':
      return '#4a4a52';
    case 'ciudad-neon':
      return '#171428';
    case 'reino-helado':
      return '#efe2d2';
    case 'volcan-rush':
      return '#40281a';
    default:
      return '#1b1836';
  }
}

function roadLineColor(id: string): string {
  switch (id) {
    case 'ciudad-neon':
      return '#4de3ff';
    case 'volcan-rush':
      return '#ffb05c';
    case 'ruta-galaxia':
      return '#c9b8ff';
    case 'reino-helado':
      return '#7ab4e0';
    default:
      return '#fff6d8';
  }
}

function curbColors(id: string): [string, string] {
  switch (id) {
    case 'candy-kingdom':
      return ['#ff4d8d', '#fff0f7'];
    case 'paraiso-caribeno':
      return ['#14b8a6', '#fff7e0'];
    case 'ciudad-neon':
      return ['#7b5cff', '#4de3ff'];
    case 'reino-helado':
      return ['#f6a8c0', '#fff6ea'];
    case 'volcan-rush':
      return ['#8b4a1f', '#f5deb8'];
    default:
      return ['#8b5cf6', '#ffe169'];
  }
}

function wallColor(id: string): string {
  switch (id) {
    case 'candy-kingdom':
      return '#ffb3d9';
    case 'paraiso-caribeno':
      return '#fde9c0';
    case 'ciudad-neon':
      return '#1d1540';
    case 'reino-helado':
      return '#fff1e2';
    case 'volcan-rush':
      return '#5a3520';
    default:
      return '#211a4d';
  }
}

function wallEmissive(id: string): string {
  switch (id) {
    case 'ciudad-neon':
      return '#4de3ff';
    case 'ruta-galaxia':
      return '#9f7bff';
    case 'volcan-rush':
      return '#a85c22';
    default:
      return '#000000';
  }
}
