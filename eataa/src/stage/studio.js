import { BackSide, BoxGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, SphereGeometry } from 'three';

// A photographic studio made of soft boxes, baked once into an environment map.
// No image download needed.
export function studioEnvironment(renderer) {
  const scene = new Scene();
  const room = new Mesh(new SphereGeometry(30, 32, 16), new MeshBasicMaterial({ color: '#aab0c8', side: BackSide }));
  scene.add(room);
  const box = (w, h, x, y, z, power, colour = '#ffffff') => {
    const material = new MeshBasicMaterial({ color: colour });
    material.color.multiplyScalar(power);
    const mesh = new Mesh(new PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  box(16, 9, -10, 13, 14, 5.5);
  box(5, 20, 17, 2, 8, 4.2, '#ffe3f7');
  box(5, 18, -18, -4, 7, 2.6, '#d7e0ff');
  box(22, 4, 0, -17, 9, 1.8, '#ffffff');
  const floor = new Mesh(new BoxGeometry(50, 50, 1), new MeshBasicMaterial({ color: '#777d99' }));
  floor.position.z = -12;
  scene.add(floor);
  const pmrem = new PMREMGenerator(renderer);
  const texture = pmrem.fromScene(scene, 0.035).texture;
  pmrem.dispose();
  return texture;
}
