import * as THREE from "three";
import { RoundedBoxGeometry } from "./vendor/RoundedBoxGeometry.js";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

const defaults = {
  shape: "cube", material: "ceramic", gloss: 1,
  yaw: 30, pitch: 15, color: "#9BBCA6", zoom: 1
};

const finishes = {
  clay:    { roughness: [0.98, 0.76, 0.49], coat: [0, 0.04, 0.16], intensity: 0.45 },
  ceramic: { roughness: [0.73, 0.34, 0.13], coat: [0.06, 0.45, 0.90], intensity: 0.85 },
  acrylic: { roughness: [0.46, 0.19, 0.055], coat: [0.1, 0.47, 0.85], intensity: 1 }
};

function contactTexture() {
  const textureCanvas = document.createElement("canvas");
  textureCanvas.width = textureCanvas.height = 128;
  const ctx = textureCanvas.getContext("2d");
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(53,65,49,0.35)");
  gradient.addColorStop(0.37, "rgba(53,65,49,0.25)");
  gradient.addColorStop(0.74, "rgba(53,65,49,0.085)");
  gradient.addColorStop(1, "rgba(53,65,49,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(textureCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// The stage and the three swatches share a single WebGL context, studio
// environment and pair of geometries. Frames are copied to their own canvases.
function createStudio() {
  const renderer = new THREE.WebGLRenderer({
    antialias: true, alpha: true, powerPreference: "low-power"
  });
  renderer.setClearColor(0xf0f2e8, 0);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);

  const room = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  const studioMap = generator.fromScene(room, 0.035);
  scene.environment = studioMap.texture;
  scene.environmentIntensity = 0.68;
  room.dispose();
  generator.dispose();

  const key = new THREE.DirectionalLight(0xfff7e7, 2.0);
  key.position.set(-3.7, 5.8, 4.2);
  key.castShadow = true;
  key.shadow.mapSize.set(512, 512);
  Object.assign(key.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: 0.1, far: 18 });
  key.shadow.normalBias = 0.018;
  key.shadow.bias = -0.0003;
  key.shadow.radius = 5.5;
  key.shadow.blurSamples = 6;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xe4f1fa, 0.35);
  fill.position.set(3.5, 1.3, -3.5);
  scene.add(fill);

  const geometries = {
    cube: new RoundedBoxGeometry(2, 2, 2, 7, 0.24),
    sphere: new THREE.SphereGeometry(1, 80, 56)
  };
  const material = new THREE.MeshPhysicalMaterial();
  const object = new THREE.Mesh(geometries.cube, material);
  object.castShadow = true;
  scene.add(object);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(32, 32),
    new THREE.ShadowMaterial({ color: 0x39402e, opacity: 0.15, depthWrite: false })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.009;
  scene.add(floor);
  floor.receiveShadow = true;
  const contactMap = contactTexture();
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: contactMap, transparent: true, depthWrite: false, toneMapped: false })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0.07, -1.006, -0.06);
  contact.renderOrder = 1;
  scene.add(contact);

  function draw(canvas, state, miniature) {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2, 1536 / bounds.width, 1200 / bounds.height);
    const width = Math.max(1, Math.round(bounds.width * dpr));
    const height = Math.max(1, Math.round(bounds.height * dpr));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const aspect = width / height;
    const sphere = state.shape === "sphere";
    const glass = state.material === "acrylic";
    const finish = finishes[state.material] || finishes.ceramic;
    const gloss = Math.max(0, Math.min(2, Math.round(state.gloss)));
    object.geometry = sphere ? geometries.sphere : geometries.cube;
    material.color.set(state.color);
    material.roughness = finish.roughness[gloss];
    material.clearcoat = finish.coat[gloss];
    material.clearcoatRoughness = material.roughness * 0.72;
    material.specularIntensity = finish.intensity;
    material.ior = glass ? 1.49 : 1.48;
    material.transmission = glass ? 0.82 : 0;
    material.thickness = glass ? 1.8 : 0;
    material.attenuationColor.set(state.color);
    material.attenuationDistance = glass ? 2.4 : Infinity;
    material.envMapIntensity = glass ? 1.05 : 0.83;
    const shadowScale = sphere ? 2.3 : 3.35;
    contact.scale.set(shadowScale, shadowScale * 0.95, 1);
    contact.material.opacity = glass ? 0.64 : 1;
    floor.material.opacity = glass ? 0.075 : 0.145;

    const yaw = THREE.MathUtils.degToRad(state.yaw);
    const pitch = THREE.MathUtils.degToRad(state.pitch);
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const sp = Math.sin(pitch), cp = Math.cos(pitch);
    const side = Math.abs(sy) + Math.abs(cy);
    const halfX = sphere ? 1 : 0.76 * side + 0.24;
    const halfY = sphere ? 1 : 0.76 * (cp + Math.abs(sp) * side) + 0.24;
    const distance = 8.8;
    const frame = Math.max(halfY / (miniature ? 0.76 : 0.64), halfX / ((miniature ? 0.82 : 0.58) * aspect));
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(frame / (distance * state.zoom)));
    camera.aspect = aspect;
    camera.position.set(sy * cp * distance, sp * distance, cy * cp * distance);
    const eyeOffset = miniature ? 0.05 : 0.10;
    camera.position.y -= eyeOffset;
    camera.lookAt(0, -eyeOffset, 0);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
    const ctx = canvas.getContext("2d", { alpha: true });
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(renderer.domElement, 0, 0);
  }

  return { draw, dispose() {
    geometries.cube.dispose();
    geometries.sphere.dispose();
    material.dispose();
    floor.geometry.dispose();
    floor.material.dispose();
    contact.geometry.dispose();
    contact.material.dispose();
    contactMap.dispose();
    key.shadow.dispose();
    studioMap.dispose();
    renderer.dispose();
  } };
}

let sharedStudio;
function studio() {
  if (sharedStudio !== undefined) return sharedStudio;
  try { sharedStudio = createStudio(); }
  catch (error) { console.warn("3D 미리보기를 시작할 수 없습니다.", error); sharedStudio = null; }
  return sharedStudio;
}

function thumbnail(canvas, next = {}) {
  const state = { ...defaults, shape: "sphere", ...next };
  if (studio()) {
    sharedStudio.draw(canvas, state, true);
  } else {
    // Keep the material picker readable even when the device disables WebGL.
    const highlight = state.material === "clay" ? "#dfe7db" : "#ffffff";
    canvas.style.background = `radial-gradient(circle at 34% 28%, ${highlight}, ${state.color} 38%, #627568 95%)`;
    canvas.style.borderRadius = "50%";
  }
}

function mount(canvas) {
  let state = { ...defaults }, frame = null;
  const engine = studio();
  if (!engine) {
    const note = document.createElement("p");
    note.className = "scene-fallback";
    note.textContent = "3D 미리보기를 보려면 WebGL을 지원하는 브라우저에서 하드웨어 가속을 켜 주세요.";
    canvas.insertAdjacentElement("afterend", note);
    return { update() {}, destroy() { note.remove(); } };
  }
  function schedule() {
    if (frame !== null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      engine.draw(canvas, state, false);
    });
  }
  const observer = new ResizeObserver(schedule);
  observer.observe(canvas);
  schedule();
  return {
    update(next) { state = { ...state, ...next }; schedule(); },
    destroy() {
      if (frame !== null) cancelAnimationFrame(frame);
      observer.disconnect();
    }
  };
}

window.IconRenderer = { mount, thumbnail };
window.addEventListener("pagehide", (event) => {
  if (!event.persisted && sharedStudio) {
    sharedStudio.dispose();
    sharedStudio = undefined;
  }
});
