import type * as Three from 'three';

// AMD Ryzen 9 5900X (AM4) by Igor.Jop, CC BY 4.0 — https://sketchfab.com/3d-models/am4-cpu-free-912c9c42d2dc40fe95574345aae51ea0
const MODEL = '/models/am4_cpu.glb';

export async function mountShowcase(host: HTMLElement, signal: AbortSignal) {
  if (signal.aborted || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (connection?.saveData) return false;
  const canvas = document.createElement('canvas');
  canvas.className = 'showcase-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);
  const release: (() => void)[] = [() => canvas.remove()];
  const dispose = () => release.reverse().forEach(cleanup => cleanup());
  try {
    const THREE = await import('three');
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
    const { RectAreaLightUniformsLib } = await import('three/examples/jsm/lights/RectAreaLightUniformsLib.js');
    if (signal.aborted) { dispose(); return false; }

    RectAreaLightUniformsLib.init();
    const draw = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    release.push(() => draw.dispose());
    draw.setPixelRatio(Math.min(devicePixelRatio, 2));
    draw.toneMapping = THREE.ACESFilmicToneMapping;
    draw.toneMappingExposure = 0.92;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(draw);
    const room = new RoomEnvironment();
    try {
      const environment = pmrem.fromScene(room, 0.04);
      release.push(() => environment.dispose());
      scene.environment = environment.texture;
      scene.environmentIntensity = 0.7;
    } finally {
      room.dispose();
      pmrem.dispose();
    }

    const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 100);
    // Softboxes: large key, narrow strip and cool rim for photographic streaks on the anodized lid.
    const softbox = (width: number, height: number, intensity: number, color: number, x: number, y: number, z: number) => {
      const light = new THREE.RectAreaLight(color, intensity, width, height);
      light.position.set(x, y, z);
      light.lookAt(0, 0, 0);
      scene.add(light);
    };
    softbox(3.6, 1.9, 4.2, 0xfff2e2, -2.6, 3.1, 3.6);
    softbox(0.55, 3.4, 3.4, 0xcfe0ff, 3.3, -0.2, 2.4);
    softbox(2.4, 0.5, 2.4, 0xaebcff, 0.4, -1.9, -2.2);

    const cpu = new THREE.Group();
    cpu.rotation.order = 'YXZ';
    scene.add(cpu);

    const gltf = await new GLTFLoader().loadAsync(MODEL);
    if (signal.aborted) { dispose(); return false; }
    const model = gltf.scene;
    // The gold pin side is fully metallic and blows out under the studio environment.
    model.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials as Three.MeshStandardMaterial[]) {
        material.envMapIntensity = 0.65;
        // Satin rather than mirror metal: the pin field stops glare-washing at this small size.
        material.metalness = 0.9;
        material.roughness = Math.max(material.roughness ?? 0.5, 0.55);
      }
    });
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    model.position.sub(center);
    const package_ = new THREE.Group();
    package_.add(model);
    const fit = 2.42 / Math.max(size.x, size.y);
    package_.scale.setScalar(fit);
    cpu.add(package_);
    const thickness = (size.z * 2.42) / Math.max(size.x, size.y);
    release.push(() => {
      const resources = new Set<Three.BufferGeometry | Three.Material | Three.Texture>();
      model.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        resources.add(object.geometry);
        const material = object.material as Three.MeshStandardMaterial;
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) resources.add(value);
        resources.add(material);
      });
      resources.forEach(resource => resource.dispose());
    });

    // Soft contact shadow so the package sits in the card instead of floating like a sticker.
    const blobCanvas = document.createElement('canvas');
    blobCanvas.width = blobCanvas.height = 256;
    const blobCtx = blobCanvas.getContext('2d')!;
    const blobGradient = blobCtx.createRadialGradient(128, 128, 8, 128, 128, 126);
    blobGradient.addColorStop(0, 'rgba(0,0,0,.5)');
    blobGradient.addColorStop(0.55, 'rgba(0,0,0,.2)');
    blobGradient.addColorStop(1, 'rgba(0,0,0,0)');
    blobCtx.fillStyle = blobGradient;
    blobCtx.fillRect(0, 0, 256, 256);
    const blobTexture = new THREE.CanvasTexture(blobCanvas);
    const blobMaterial = new THREE.MeshBasicMaterial({ map: blobTexture, transparent: true, depthWrite: false, opacity: 0.5 });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.5), blobMaterial);
    blob.rotation.x = -Math.PI / 2;
    blob.position.set(0, -1.0 - thickness / 2, 0.15);
    scene.add(blob);
    release.push(() => { blob.geometry.dispose(); blobMaterial.dispose(); blobTexture.dispose(); });

    const resize = () => {
      const width = canvas.clientWidth || 1;
      const height = canvas.clientHeight || 1;
      draw.setSize(width, height, false);
      camera.aspect = width / height;
      camera.position.z = 5.28 / Math.min(camera.aspect, 1);
      camera.updateProjectionMatrix();
      // Portrait puts the chip behind the copy: smaller, and without the contact shadow that would cut across it.
      const portrait = camera.aspect < 1;
      package_.scale.setScalar(fit * (portrait ? 0.68 : 1));
      blob.visible = !portrait;
    };
    const resizeObserver = new ResizeObserver(resize);
    release.push(() => resizeObserver.disconnect());
    resize();
    resizeObserver.observe(host);

    // Automatic sway inside a three-quarter view: a full turn would show the package edge-on as a thin sliver.
    cpu.rotation.x = 0.4;
    cpu.rotation.z = -0.08;
    let frame = 0, last = performance.now(), time = 0;
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      time += dt;
      cpu.rotation.y = -0.15 + Math.sin(time * 0.42) * 0.6;
      cpu.position.y = (camera.aspect > 1 ? 0.06 : -0.62) + Math.sin(time * 1.35) * 0.04;
      draw.render(scene, camera);
      frame = requestAnimationFrame(tick);
    };
    const visibility = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      } else if (!entry.isIntersecting) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    });
    release.push(() => { visibility.disconnect(); cancelAnimationFrame(frame); });
    visibility.observe(host);
    draw.render(scene, camera);
    release.push(() => host.classList.remove('is-3d'));
    host.classList.add('is-3d');
    signal.addEventListener('abort', dispose, { once: true });
    return true;
  } catch {
    dispose();
    return false;
  }
}
