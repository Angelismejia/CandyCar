import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { TrackGeometry } from '@candy-car/shared';
import {
  obstacleIsActive,
  obstacleIsWarning,
  type TrackObstacle,
} from '@candy-car/physics';

const MODEL_PATH: Record<TrackObstacle['kind'], string> = {
  caramel: 'charco_caramelo.glb',
  marshmallow: 'malvavisco.glb',
  'candy-cane': 'bastones_giratorios.glb',
  cupcake: 'cupcake_monstruoso.glb',
  lollipop: 'piruleta.glb',
  'ice-cream': 'bola_helado.glb',
};
const HEIGHT: Record<TrackObstacle['kind'], number> = {
  caramel: 0.22,
  marshmallow: 5.8,
  'candy-cane': 8,
  cupcake: 5.4,
  lollipop: 7,
  'ice-cream': 4.2,
};
const cache = new Map<string, Promise<THREE.Group>>();

function loadModel(path: string): Promise<THREE.Group> {
  let loaded = cache.get(path);
  if (!loaded) {
    loaded = new GLTFLoader().loadAsync(`/models/obstacles/${path}`).then(({ scene }) => scene);
    cache.set(path, loaded);
  }
  return loaded;
}

interface ObstacleView {
  obstacle: TrackObstacle;
  root: THREE.Group;
  baseY: number;
  warning: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
}

/** GLB based world obstacles with simple, low cost state animation. */
export class ObstaclesVisual {
  readonly group = new THREE.Group();
  private views = new Map<number, ObstacleView>();
  private disposed = false;

  constructor(private track: TrackGeometry, obstacles: TrackObstacle[]) {
    this.group.name = 'dynamic-track-obstacles';
    for (const obstacle of obstacles) void this.addObstacle(obstacle);
  }

  private async addObstacle(obstacle: TrackObstacle): Promise<void> {
    try {
      const source = await loadModel(MODEL_PATH[obstacle.kind]);
      if (this.disposed) return;
      const root = source.clone(true);
      const bounds = new THREE.Box3().setFromObject(root);
      const size = bounds.getSize(new THREE.Vector3());
      const scale = HEIGHT[obstacle.kind] / Math.max(size.y, size.x, size.z, 0.001);
      root.scale.setScalar(scale);
      const scaledBounds = new THREE.Box3().setFromObject(root);
      root.position.y = -scaledBounds.min.y;
      root.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.castShadow = true;
        node.receiveShadow = true;
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials) {
          if (material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshPhysicalMaterial) {
            material.roughness = Math.min(material.roughness, obstacle.kind === 'caramel' ? 0.2 : 0.32);
            material.envMapIntensity = Math.max(material.envMapIntensity, 0.8);
          }
        }
      });
      const sample = this.track.sampleAtDistance(obstacle.distance);
      const yaw = Math.atan2(sample.tangent.x, sample.tangent.z);
      const holder = new THREE.Group();
      holder.position.set(obstacle.x, obstacle.y, obstacle.z);
      holder.rotation.y = yaw;
      holder.add(root);

      const warning = new THREE.Mesh(
        new THREE.TorusGeometry(obstacle.radius + 0.6, 0.12, 8, 48),
        new THREE.MeshBasicMaterial({ color: '#fff17a', transparent: true, opacity: 0.75 }),
      );
      warning.rotation.x = -Math.PI / 2;
      warning.position.y = 0.1;
      holder.add(warning);
      this.group.add(holder);
      this.views.set(obstacle.id, { obstacle, root, baseY: root.position.y, warning });
    } catch (error) {
      console.warn(`No se pudo cargar el obstáculo ${MODEL_PATH[obstacle.kind]}`, error);
    }
  }

  update(time: number): void {
    for (const view of this.views.values()) {
      const { obstacle, root, warning } = view;
      const active = obstacleIsActive(obstacle, time);
      const telegraph = obstacleIsWarning(obstacle, time);
      warning.visible = telegraph;
      warning.material.opacity = 0.42 + (Math.sin(time * 12 + obstacle.phase) + 1) * 0.24;
      const bob = obstacle.kind === 'marshmallow' ? Math.abs(Math.sin(time * 2.5 + obstacle.phase)) * 1.3 : 0;
      root.position.y = view.baseY + bob;
      if (obstacle.kind === 'candy-cane' || obstacle.kind === 'lollipop') {
        root.rotation.y = time * (obstacle.kind === 'lollipop' ? 0.9 : 1.4);
      }
      if (obstacle.kind === 'cupcake') {
        const bite = active ? Math.max(0, Math.sin(time * 4 + obstacle.phase)) : 0;
        root.rotation.x = -bite * 0.2;
        root.scale.y = 1 + bite * 0.08;
      }
      if (obstacle.kind === 'ice-cream') root.rotation.x = time * 1.6;
      const visibleActive = obstacle.kind === 'caramel' || active;
      root.parent!.visible = visibleActive || telegraph;
      root.traverse((node) => { if (node instanceof THREE.Mesh) node.visible = visibleActive || telegraph; });
      root.visible = true;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.group.traverse((node) => {
      if (node instanceof THREE.Mesh && node.parent === this.group) {
        node.geometry.dispose();
        if (Array.isArray(node.material)) node.material.forEach((m) => m.dispose());
        else node.material.dispose();
      }
    });
    this.views.clear();
    this.group.removeFromParent();
  }
}
