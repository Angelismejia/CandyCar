/**
 * Kart + piloto, generados por codigo.
 *
 * Todo es geometria procedural de Three.js: no hay archivos .glb que cargar.
 * Eso mantiene el proyecto autocontenido y permite que cada personaje salga del
 * mismo molde cambiando solo colores y proporciones.
 *
 * Las ruedas delanteras giran con el volante, las cuatro ruedan segun la
 * distancia recorrida, el chasis se tumba en las curvas y el piloto se inclina:
 * esas cuatro cosas son el 90% de que un kart "se sienta" vivo.
 */

import * as THREE from 'three';
import type { CharacterDefinition, KartMotif, VehicleState } from '@candy-car/shared';
import { kartColorOf } from '@candy-car/shared';

const WHEEL_RADIUS = 0.42;

/** Geometrias compartidas por todos los karts: se crean una vez. */
interface SharedGeometries {
  body: THREE.BoxGeometry;
  nose: THREE.BoxGeometry;
  sidePod: THREE.BoxGeometry;
  spoilerWing: THREE.BoxGeometry;
  spoilerPost: THREE.BoxGeometry;
  wheel: THREE.CylinderGeometry;
  hubcap: THREE.CylinderGeometry;
  seat: THREE.BoxGeometry;
  torso: THREE.CapsuleGeometry;
  head: THREE.SphereGeometry;
  faceDetail: THREE.SphereGeometry;
  hair: THREE.SphereGeometry;
  ponytail: THREE.CapsuleGeometry;
  helmet: THREE.SphereGeometry;
  arm: THREE.CapsuleGeometry;
  bun: THREE.SphereGeometry;
  curl: THREE.SphereGeometry;
  braid: THREE.CapsuleGeometry;
  accessoryRing: THREE.TorusGeometry;
  goggleFrame: THREE.TorusGeometry;
  goggleLens: THREE.SphereGeometry;
  capBrim: THREE.BoxGeometry;
  earCup: THREE.SphereGeometry;
  wheelRim: THREE.TorusGeometry;
  flame: THREE.ConeGeometry;
  shield: THREE.SphereGeometry;
  alaCentro: THREE.BoxGeometry;
  alaLado: THREE.BoxGeometry;
  alaMastil: THREE.CylinderGeometry;
}

let shared: SharedGeometries | null = null;

function getShared(): SharedGeometries {
  if (shared) return shared;
  shared = {
    body: new THREE.BoxGeometry(1.5, 0.46, 2.3),
    nose: new THREE.BoxGeometry(1.0, 0.3, 0.9),
    sidePod: new THREE.BoxGeometry(0.34, 0.34, 1.5),
    spoilerWing: new THREE.BoxGeometry(1.7, 0.1, 0.44),
    spoilerPost: new THREE.BoxGeometry(0.12, 0.42, 0.12),
    wheel: new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.34, 16),
    hubcap: new THREE.CylinderGeometry(0.2, 0.2, 0.36, 12),
    seat: new THREE.BoxGeometry(0.72, 0.62, 0.2),
    torso: new THREE.CapsuleGeometry(0.26, 0.34, 4, 10),
    head: new THREE.SphereGeometry(0.21, 16, 14),
    faceDetail: new THREE.SphereGeometry(0.04, 12, 10),
    hair: new THREE.SphereGeometry(0.235, 16, 14),
    ponytail: new THREE.CapsuleGeometry(0.1, 0.34, 4, 8),
    helmet: new THREE.SphereGeometry(0.25, 16, 14),
    arm: new THREE.CapsuleGeometry(0.075, 0.3, 4, 8),
    bun: new THREE.SphereGeometry(0.14, 14, 12),
    curl: new THREE.SphereGeometry(0.09, 12, 10),
    braid: new THREE.CapsuleGeometry(0.075, 0.3, 4, 8),
    accessoryRing: new THREE.TorusGeometry(0.24, 0.035, 8, 24),
    goggleFrame: new THREE.TorusGeometry(0.12, 0.035, 8, 18),
    goggleLens: new THREE.SphereGeometry(0.09, 12, 10),
    capBrim: new THREE.BoxGeometry(0.42, 0.055, 0.2),
    earCup: new THREE.SphereGeometry(0.105, 12, 10),
    wheelRim: new THREE.TorusGeometry(0.17, 0.035, 8, 16),
    flame: new THREE.ConeGeometry(0.17, 0.75, 8),
    shield: new THREE.SphereGeometry(1.7, 20, 16),
    alaCentro: new THREE.BoxGeometry(1.5, 0.08, 0.9),
    alaLado: new THREE.BoxGeometry(1.5, 0.07, 0.8),
    alaMastil: new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8),
  };
  return shared;
}

/**
 * Formas planas del motivo decorativo de cada piloto.
 *
 * Se dibujan con `THREE.Shape`, que es el equivalente en 3D a trazar un camino
 * con lápiz: una figura cerrada que luego se convierte en geometría. Es mucho
 * más barato que un modelo importado y permite recolorearlo por personaje.
 */
function formaDeMotivo(motivo: KartMotif): THREE.Shape {
  const s = new THREE.Shape();

  switch (motivo) {
    case 'corazones': {
      // Un corazón: dos lóbulos arriba y una punta abajo.
      s.moveTo(0, -0.1);
      s.bezierCurveTo(0, 0.06, -0.06, 0.14, -0.14, 0.14);
      s.bezierCurveTo(-0.27, 0.14, -0.27, -0.02, -0.27, -0.02);
      s.bezierCurveTo(-0.27, -0.1, -0.19, -0.19, 0, -0.3);
      s.bezierCurveTo(0.19, -0.19, 0.27, -0.1, 0.27, -0.02);
      s.bezierCurveTo(0.27, -0.02, 0.27, 0.14, 0.14, 0.14);
      s.bezierCurveTo(0.07, 0.14, 0, 0.06, 0, -0.1);
      return s;
    }
    case 'lunas': {
      // Luna creciente: un círculo al que se le resta otro desplazado.
      s.absarc(0, 0, 0.22, Math.PI * 0.42, Math.PI * 1.58, false);
      s.absarc(-0.1, 0, 0.21, Math.PI * 1.58, Math.PI * 0.42, true);
      return s;
    }
    case 'cuadros': {
      // Un rombo, que es lo que mejor lee de lejos para la bandera a cuadros.
      s.moveTo(0, 0.24);
      s.lineTo(0.2, 0);
      s.lineTo(0, -0.24);
      s.lineTo(-0.2, 0);
      s.closePath();
      return s;
    }
    default: {
      // Estrella de cinco puntas.
      const puntas = 5;
      const re = 0.24;
      const ri = 0.1;
      for (let i = 0; i < puntas * 2; i++) {
        const r = i % 2 === 0 ? re : ri;
        const a = (i / (puntas * 2)) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) s.moveTo(x, y);
        else s.lineTo(x, y);
      }
      s.closePath();
      return s;
    }
  }
}

/** Mancha de glaseado derretido para el capó, con goterones irregulares. */
function formaGlaseado(): THREE.Shape {
  const s = new THREE.Shape();
  const puntos = 28;
  for (let i = 0; i <= puntos; i++) {
    const t = i / puntos;
    const a = t * Math.PI * 2;
    // Radio ondulado: evita que parezca una elipse perfecta.
    const r =
      0.42 +
      Math.sin(a * 3) * 0.06 +
      Math.sin(a * 5 + 1.2) * 0.035 +
      (a > Math.PI ? Math.max(0, Math.sin(a * 4)) * 0.09 : 0);
    const x = Math.cos(a) * r * 1.5;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

export class KartModel {
  readonly group = new THREE.Group();
  readonly character: CharacterDefinition;

  private wheels: THREE.Object3D[] = [];
  private frontWheels: THREE.Object3D[] = [];
  private chassis = new THREE.Group();
  private driver = new THREE.Group();
  private steeringWheel = new THREE.Group();
  private flames: THREE.Mesh[] = [];
  private shieldMesh: THREE.Mesh;
  /** Ala del planeador: aparece al volar y se pliega al aterrizar. */
  private planeador = new THREE.Group();
  private materials: THREE.Material[] = [];
  /** Geometrías propias de este kart (las compartidas no se liberan aquí). */
  private disposables: { dispose: () => void }[] = [];
  /** Inclinacion del piloto, suavizada a mano para que no tiemble. */
  private driverLean = 0;
  private bobPhase = Math.random() * Math.PI * 2;

  constructor(character: CharacterDefinition, kartColorIndex = 0) {
    this.character = character;
    const g = getShared();
    const bodyColor = kartColorOf(character, kartColorIndex);
    const look = character.look;

    const mat = (
      color: string,
      options: Partial<THREE.MeshStandardMaterialParameters> = {},
    ): THREE.MeshStandardMaterial => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.15, ...options });
      this.materials.push(m);
      return m;
    };

    // Geometrías propias de este kart (dependen del personaje).
    const motivoGeo = new THREE.ShapeGeometry(formaDeMotivo(character.motif));
    const glaseadoGeo = new THREE.ShapeGeometry(formaGlaseado());
    this.disposables.push(motivoGeo, glaseadoGeo);
    const motivoMat = mat(character.kartAccent, {
      roughness: 0.3,
      metalness: 0.25,
      side: THREE.DoubleSide,
    });

    const bodyMat = mat(bodyColor, { roughness: 0.32, metalness: 0.32 });
    const accentMat = mat(character.kartAccent, { roughness: 0.3 });
    const darkMat = mat('#1b1526', { roughness: 0.7, metalness: 0.1 });
    const rimMat = mat('#e7e7ef', { roughness: 0.25, metalness: 0.7 });

    // --- Chasis ------------------------------------------------------------
    const body = new THREE.Mesh(g.body, bodyMat);
    body.position.y = 0.52;
    body.castShadow = true;
    this.chassis.add(body);

    const nose = new THREE.Mesh(g.nose, bodyMat);
    nose.position.set(0, 0.44, 1.42);
    nose.castShadow = true;
    this.chassis.add(nose);

    for (const sign of [-1, 1]) {
      const pod = new THREE.Mesh(g.sidePod, accentMat);
      pod.position.set(sign * 0.82, 0.44, 0.1);
      pod.castShadow = true;
      this.chassis.add(pod);
    }

    // Aleron trasero.
    const wing = new THREE.Mesh(g.spoilerWing, accentMat);
    wing.position.set(0, 1.02, -1.26);
    wing.castShadow = true;
    this.chassis.add(wing);
    for (const sign of [-1, 1]) {
      const post = new THREE.Mesh(g.spoilerPost, darkMat);
      post.position.set(sign * 0.5, 0.78, -1.26);
      this.chassis.add(post);
    }

    // Glaseado derretido sobre el capó, como en la ilustración.
    const glaseadoMat = mat(character.frosting, { roughness: 0.3, metalness: 0.05 });
    const glaseado = new THREE.Mesh(glaseadoGeo, glaseadoMat);
    glaseado.rotation.x = -Math.PI / 2;
    glaseado.position.set(0, 0.76, 0.95);
    glaseado.scale.set(0.62, 0.62, 1);
    this.chassis.add(glaseado);

    // Granillos de colores sobre el glaseado.
    const coloresGranillo = ['#ff4d8d', '#ffd166', '#4fc3d9', '#b5c47d', '#c084fc'];
    const granilloGeo = new THREE.BoxGeometry(0.11, 0.035, 0.035);
    this.disposables.push(granilloGeo);
    for (let i = 0; i < 9; i++) {
      const gm = mat(coloresGranillo[i % coloresGranillo.length]!, { roughness: 0.5 });
      const granillo = new THREE.Mesh(granilloGeo, gm);
      const ang = (i / 9) * Math.PI * 2 + 0.7;
      granillo.position.set(
        Math.cos(ang) * 0.26,
        0.775,
        0.95 + Math.sin(ang) * 0.16,
      );
      granillo.rotation.y = ang * 1.7;
      this.chassis.add(granillo);
    }

    // Asiento.
    const seat = new THREE.Mesh(g.seat, darkMat);
    seat.position.set(0, 0.95, -0.52);
    this.chassis.add(seat);

    // --- Ruedas -------------------------------------------------------------
    const wheelMat = mat('#201a2b', { roughness: 0.85, metalness: 0 });
    const wheelPositions: [number, number, boolean][] = [
      [-0.86, 1.0, true],
      [0.86, 1.0, true],
      [-0.9, -0.95, false],
      [0.9, -0.95, false],
    ];
    for (const [x, z, isFront] of wheelPositions) {
      // Pivote que gira con la direccion; dentro, la rueda que rueda.
      const pivot = new THREE.Group();
      pivot.position.set(x, WHEEL_RADIUS, z);

      const spin = new THREE.Group();
      const tyre = new THREE.Mesh(g.wheel, wheelMat);
      tyre.rotation.z = Math.PI / 2;
      tyre.castShadow = true;
      spin.add(tyre);

      const hub = new THREE.Mesh(g.hubcap, rimMat);
      hub.rotation.z = Math.PI / 2;
      spin.add(hub);

      // Motivo del piloto en la cara exterior del tapacubos.
      const decal = new THREE.Mesh(motivoGeo, motivoMat);
      decal.rotation.y = (Math.PI / 2) * (x < 0 ? -1 : 1);
      decal.position.x = x < 0 ? -0.19 : 0.19;
      spin.add(decal);

      pivot.add(spin);
      this.chassis.add(pivot);
      this.wheels.push(spin);
      if (isFront) this.frontWheels.push(pivot);
    }

    // --- Piloto -------------------------------------------------------------
    const skinMat = mat(look.skin, { roughness: 0.65, metalness: 0 });
    const eyeMat = mat('#30213a', { roughness: 0.2, metalness: 0 });
    const eyeShineMat = new THREE.MeshBasicMaterial({ color: '#fffaf3' });
    const blushMat = mat('#ff8ba8', { roughness: 0.5, transparent: true, opacity: 0.7 });
    this.materials.push(eyeShineMat);
    const outfitMat = mat(look.outfit, { roughness: 0.55 });
    const hairMat = mat(look.hair, { roughness: 0.75 });
    const hairAccentMat = mat(look.hairAccent, { roughness: 0.7 });
    const accessoryMat = mat(look.helmet, { roughness: 0.3, metalness: 0.15 });
    const accessoryAccentMat = mat(look.outfitAccent, { roughness: 0.35, metalness: 0.1 });

    const part = (
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      position: THREE.Vector3Tuple,
      scale: THREE.Vector3Tuple = [1, 1, 1],
      rotation: THREE.Vector3Tuple = [0, 0, 0],
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...position);
      mesh.scale.set(...scale);
      mesh.rotation.set(...rotation);
      mesh.castShadow = true;
      this.driver.add(mesh);
      return mesh;
    };

    const torso = new THREE.Mesh(g.torso, outfitMat);
    torso.position.y = 0.3;
    torso.castShadow = true;
    this.driver.add(torso);

    const head = new THREE.Mesh(g.head, skinMat);
    head.position.y = 0.72;
    head.scale.set(1.12, 1.12, 1.05);
    head.castShadow = true;
    this.driver.add(head);

    // Ojos brillantes y mejillas suaves que mantienen la lectura cute de los retratos.
    for (const sign of [-1, 1]) {
      const eye = new THREE.Mesh(g.faceDetail, eyeMat);
      eye.position.set(sign * 0.078, 0.735, 0.191);
      eye.scale.set(0.82, 1.22, 0.55);
      this.driver.add(eye);
      const glint = new THREE.Mesh(g.faceDetail, eyeShineMat);
      glint.position.set(sign * 0.078 - 0.012, 0.751, 0.213);
      glint.scale.setScalar(0.28);
      this.driver.add(glint);
      const cheek = new THREE.Mesh(g.faceDetail, blushMat);
      cheek.position.set(sign * 0.145, 0.674, 0.15);
      cheek.scale.set(0.78, 0.42, 0.35);
      this.driver.add(cheek);
    }
    const smile = new THREE.Shape();
    smile.moveTo(-0.045, 0.675);
    smile.quadraticCurveTo(0, 0.635, 0.045, 0.675);
    smile.quadraticCurveTo(0, 0.657, -0.045, 0.675);
    const smileGeo = new THREE.ShapeGeometry(smile);
    const smileMesh = new THREE.Mesh(smileGeo, eyeMat);
    smileMesh.position.set(0, 0, 0.205);
    this.driver.add(smileMesh);
    this.disposables.push(smileGeo);

    // La silueta cambia por piloto para que se reconozcan también desde atrás.
    const hair = new THREE.Mesh(g.hair, hairMat);
    hair.position.set(0, 0.79, -0.045);
    hair.scale.set(1.1, 0.94, 1.08);
    this.driver.add(hair);

    const sideLock = (sign: number, material = hairMat): THREE.Mesh =>
      part(g.ponytail, material, [sign * 0.19, 0.61, -0.13], [0.9, 1.15, 0.9], [0.08, 0, sign * 0.16]);
    const curl = (x: number, y: number, z: number, size: number, material = hairMat): void => {
      part(g.curl, material, [x, y, z], [size, size, size]);
    };

    switch (character.id) {
      case 'candy': {
        sideLock(-1);
        sideLock(1);
        part(g.ponytail, hairMat, [0, 0.52, -0.27], [1.2, 1.5, 1.1], [0.45, 0, 0]);
        break;
      }
      case 'mandy': {
        part(g.bun, accessoryMat, [0, 0.98, -0.015], [1.75, 0.78, 1.65]);
        const cuff = part(g.accessoryRing, accessoryAccentMat, [0, 0.87, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
        cuff.scale.set(0.9, 0.9, 0.9);
        for (const sign of [-1, 1]) {
          part(g.braid, hairAccentMat, [sign * 0.23, 0.52, 0.01], [0.95, 1.25, 0.95], [0, 0, sign * -0.13]);
          curl(sign * 0.22, 0.33, 0.04, 0.8, hairAccentMat);
        }
        break;
      }
      case 'andy': {
        // Gorra hacia atrás y rizos visibles por la nuca.
        part(g.bun, accessoryMat, [0, 0.94, -0.02], [1.7, 0.72, 1.5]);
        part(g.capBrim, accessoryMat, [0, 0.82, -0.25], [1, 1, 1]);
        for (const x of [-0.16, 0, 0.16]) curl(x, 0.62, -0.2, 0.85);
        for (const sign of [-1, 1]) part(g.earCup, accessoryAccentMat, [sign * 0.27, 0.68, -0.015], [0.8, 0.8, 0.55]);
        break;
      }
      case 'caily': {
        for (const sign of [-1, 1]) {
          part(g.bun, hairMat, [sign * 0.24, 0.88, -0.04], [1, 1, 1]);
          curl(sign * 0.25, 0.9, 0.045, 0.68, hairAccentMat);
          sideLock(sign, hairAccentMat);
        }
        break;
      }
      case 'luna': {
        sideLock(-1, hairMat);
        sideLock(1, hairMat);
        part(g.ponytail, hairAccentMat, [0, 0.56, -0.25], [1.2, 1.45, 1], [0.5, 0, 0]);
        // Broches de luna y estrella a ambos lados del cabello.
        for (const sign of [-1, 1]) {
          const clip = new THREE.Mesh(new THREE.ShapeGeometry(formaDeMotivo(sign < 0 ? 'lunas' : 'estrellas')), accessoryAccentMat);
          clip.position.set(sign * 0.21, 0.91, 0.19);
          clip.scale.setScalar(0.65);
          this.driver.add(clip);
          this.disposables.push(clip.geometry);
        }
        break;
      }
      case 'sol': {
        for (const x of [-0.2, -0.1, 0, 0.1, 0.2]) {
          curl(x, 0.88 + (Math.abs(x) < 0.15 ? 0.04 : 0), -0.02, 0.9);
          if (x !== 0) curl(x * 1.18, 0.7, -0.12, 0.72);
        }
        const band = part(g.accessoryRing, accessoryMat, [0, 0.83, -0.015], [1, 1, 1], [Math.PI / 2, 0, 0]);
        band.scale.set(0.95, 0.95, 0.95);
        break;
      }
    }

    // Gafas grandes inspiradas en las ilustraciones. La banda también se ve
    // por detrás, que es el ángulo habitual de la cámara de carrera.
    if (character.id === 'candy' || character.id === 'caily' || character.id === 'sol') {
      part(g.accessoryRing, accessoryMat, [0, 0.82, -0.02], [0.98, 0.98, 0.98], [Math.PI / 2, 0, 0]);
      for (const sign of [-1, 1]) {
        part(g.goggleFrame, accessoryMat, [sign * 0.115, 0.84, 0.205], [1, 1, 0.65]);
        part(g.goggleLens, accessoryAccentMat, [sign * 0.115, 0.84, 0.205], [0.83, 0.83, 0.35]);
      }
    }

    // Brazos hacia el volante.
    for (const sign of [-1, 1]) {
      const arm = new THREE.Mesh(g.arm, skinMat);
      arm.position.set(sign * 0.23, 0.42, 0.24);
      arm.rotation.set(-0.9, 0, sign * 0.3);
      this.driver.add(arm);
    }

    // Volante, que gira de verdad con la direccion.
    const rim = new THREE.Mesh(g.wheelRim, darkMat);
    rim.rotation.x = 1.15;
    this.steeringWheel.position.set(0, 0.5, 0.42);
    this.steeringWheel.add(rim);
    this.driver.add(this.steeringWheel);

    this.driver.position.set(0, 0.62, -0.26);
    this.chassis.add(this.driver);

    // --- Llamas del turbo ---------------------------------------------------
    const flameMat = new THREE.MeshBasicMaterial({
      color: '#ffb05c',
      transparent: true,
      opacity: 0.9,
    });
    this.materials.push(flameMat);
    for (const sign of [-1, 1]) {
      const flame = new THREE.Mesh(g.flame, flameMat);
      flame.position.set(sign * 0.4, 0.5, -1.45);
      flame.rotation.x = Math.PI / 2;
      flame.visible = false;
      this.chassis.add(flame);
      this.flames.push(flame);
    }

    // --- Escudo (habilidad defensiva) ---------------------------------------
    const shieldMat = new THREE.MeshBasicMaterial({
      color: '#9ae6ff',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
    });
    this.materials.push(shieldMat);
    this.shieldMesh = new THREE.Mesh(g.shield, shieldMat);
    this.shieldMesh.position.y = 0.8;
    this.shieldMesh.visible = false;
    this.chassis.add(this.shieldMesh);

    // --- Planeador ----------------------------------------------------
    // Un ala delta de tres paños sobre dos mástiles. Se pliega (escala cero)
    // mientras rueda y se despliega de golpe al despegar.
    const telaMat = mat(bodyColor, {
      roughness: 0.4,
      metalness: 0.1,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const telaBorde = mat(character.kartAccent, { roughness: 0.4, side: THREE.DoubleSide });

    for (const sign of [-1, 1]) {
      const mastil = new THREE.Mesh(g.alaMastil, darkMat);
      mastil.position.set(sign * 0.45, 1.3, -0.3);
      mastil.rotation.z = sign * 0.25;
      this.planeador.add(mastil);
    }
    const centro = new THREE.Mesh(g.alaCentro, telaBorde);
    centro.position.set(0, 1.78, -0.3);
    this.planeador.add(centro);
    for (const sign of [-1, 1]) {
      const lado = new THREE.Mesh(g.alaLado, telaMat);
      lado.position.set(sign * 1.42, 1.68, -0.3);
      lado.rotation.z = sign * -0.2;
      lado.rotation.y = sign * 0.12;
      this.planeador.add(lado);
    }
    this.planeador.scale.setScalar(0);
    this.planeador.visible = false;
    this.chassis.add(this.planeador);

    this.group.add(this.chassis);
  }

  /** Sincroniza el modelo con el estado que acaba de calcular la fisica. */
  update(state: VehicleState, dt: number, time: number): void {
    this.group.position.set(state.position.x, state.position.y, state.position.z);
    this.group.rotation.y = state.yaw;

    // Balanceo e inclinacion van en el chasis, no en el grupo: asi el kart se
    // tumba sin que su posicion en el mundo se mueva.
    this.chassis.rotation.z = state.roll;
    this.chassis.rotation.x = state.pitch;

    // Vibracion al correr y al salirse del asfalto.
    this.bobPhase += dt * (6 + Math.abs(state.speed) * 0.5);
    const bump = state.offRoad && !state.airborne ? 0.05 : 0.012;
    this.chassis.position.y = Math.sin(this.bobPhase) * bump;

    // Ruedas.
    for (const spin of this.wheels) {
      spin.rotation.x = state.wheelSpin;
    }
    // Derrapando, las ruedas delanteras se cruzan mas (contravolante).
    // El signo va invertido porque un giro positivo sobre Y apunta a la
    // izquierda, mientras que `steerAngle` positivo significa derecha.
    const steerVisual = state.steerAngle * (state.drifting ? 1.35 : 1);
    for (const pivot of this.frontWheels) {
      pivot.rotation.y = -steerVisual;
    }

    // Piloto: se inclina hacia dentro de la curva y mueve el volante.
    // El eje X local del kart apunta a su izquierda, asi que un giro positivo
    // sobre Z sube ese lado: inclinarse a la derecha es valor positivo.
    const leanTarget = state.steerAngle * 0.55;
    this.driverLean += (leanTarget - this.driverLean) * Math.min(1, dt * 8);
    this.driver.rotation.z = this.driverLean;
    this.driver.rotation.x = state.airborne ? -0.12 : 0.04;
    this.steeringWheel.rotation.z = state.steerAngle * 2.2;
    // Llamas del turbo: parpadean mientras hay impulso.
    const boosting = state.boostTime > 0;
    for (const flame of this.flames) {
      flame.visible = boosting;
      if (boosting) {
        const flicker = 0.75 + Math.sin(time * 40 + flame.position.x * 10) * 0.25;
        flame.scale.set(flicker, 1 + flicker * 0.6, flicker);
      }
    }

    // Planeador: se despliega con un pequeño rebote y se pliega al tocar suelo.
    const objetivo = state.gliding ? 1 : 0;
    const actual = this.planeador.scale.x;
    const nuevo = actual + (objetivo - actual) * Math.min(1, dt * 9);
    this.planeador.scale.setScalar(nuevo);
    this.planeador.visible = nuevo > 0.02;
    if (state.gliding) {
      // Oscila un poco, como una tela cogiendo el viento.
      this.planeador.rotation.z = Math.sin(time * 3.5) * 0.04;
      this.planeador.position.y = Math.sin(time * 2.2) * 0.04;
    }

    if (this.shieldMesh.visible) {
      this.shieldMesh.rotation.y += dt * 1.4;
      this.shieldMesh.scale.setScalar(1 + Math.sin(time * 6) * 0.03);
    }
  }

  setShield(active: boolean): void {
    this.shieldMesh.visible = active;
  }

  dispose(): void {
    for (const m of this.materials) m.dispose();
    for (const d of this.disposables) d.dispose();
    this.group.removeFromParent();
  }
}
