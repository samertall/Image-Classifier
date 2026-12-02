import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.181.2/+esm";

const canvas = document.querySelector("#hero-canvas");
const art = document.querySelector("#hero-art");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

if (canvas && art && !reducedMotion.matches) {
  try {
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "low-power"
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 50);
    camera.position.set(0, 0, 8.2);

    scene.add(new THREE.HemisphereLight(0xfff8e9, 0x4d5c42, 1.25));
    const keyLight = new THREE.DirectionalLight(0xfff1cf, 3.1);
    keyLight.intensity = 1.8;
    keyLight.position.set(-3.4, 4.7, 6);
    scene.add(keyLight);
    const fillLight = new THREE.PointLight(0xc5dd90, 0.75, 12);
    fillLight.position.set(3.2, -1.6, 3);
    scene.add(fillLight);

    const botanical = createBotanicalTexture();
    const field = new THREE.Mesh(
      new THREE.CircleGeometry(1.84, 80),
      new THREE.MeshBasicMaterial({ color: 0x879a65, transparent: true, opacity: 0.16 })
    );
    field.position.set(-0.02, 0.02, -0.5);
    scene.add(field);

    const orbitMaterial = new THREE.MeshBasicMaterial({ color: 0x8c9a69, transparent: true, opacity: 0.55 });
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.009, 8, 160), orbitMaterial);
    orbit.rotation.set(1.08, 0.22, -0.25);
    orbit.position.z = -0.34;
    scene.add(orbit);

    const orbitOuter = new THREE.Mesh(
      new THREE.TorusGeometry(2.37, 0.004, 6, 160),
      new THREE.MeshBasicMaterial({ color: 0xc1aa75, transparent: true, opacity: 0.48 })
    );
    orbitOuter.rotation.set(0.82, -0.18, 0.4);
    orbitOuter.position.z = -0.52;
    scene.add(orbitOuter);

    const specimen = new THREE.Group();
    scene.add(specimen);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(3.12, 2.56, 0.17),
      new THREE.MeshStandardMaterial({ color: 0xf3eddb, roughness: 0.77, metalness: 0.02 })
    );
    frame.position.z = 0;
    specimen.add(frame);

    const photo = new THREE.Mesh(
      new THREE.PlaneGeometry(2.94, 2.38),
      new THREE.MeshBasicMaterial({ map: botanical, toneMapped: false })
    );
    photo.position.z = 0.091;
    specimen.add(photo);

    const inset = new THREE.Mesh(
      new THREE.PlaneGeometry(2.72, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xf0ebdc, transparent: true, opacity: 0.94 })
    );
    inset.position.set(0, -1.14, 0.095);
    specimen.add(inset);

    const speckMaterial = new THREE.MeshStandardMaterial({
      color: 0xe7d39a,
      roughness: 0.35,
      metalness: 0.18,
      emissive: 0x625631,
      emissiveIntensity: 0.12
    });
    const specks = [];
    for (let index = 0; index < 7; index += 1) {
      const angle = (index / 7) * Math.PI * 2 + 0.2;
      const radius = 2.05 + (index % 3) * 0.16;
      const speck = new THREE.Mesh(new THREE.SphereGeometry(index % 2 ? 0.045 : 0.065, 16, 12), speckMaterial);
      speck.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.68, 0.08 + (index % 2) * 0.17);
      scene.add(speck);
      specks.push({ mesh: speck, angle, radius });
    }

    const pointer = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };
    const clock = new THREE.Clock();
    let frameId;
    let visible = false;
    let disposed = false;

    function sizeRenderer() {
      const { width, height } = art.getBoundingClientRect();
      if (!width || !height || disposed) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.position.z = width < 430 ? 8.7 : 8.2;
      camera.updateProjectionMatrix();
      draw(clock.getElapsedTime());
    }

    function draw(time) {
      if (disposed) return;
      target.x += (pointer.x - target.x) * 0.045;
      target.y += (pointer.y - target.y) * 0.045;
      specimen.rotation.y = Math.sin(time * 0.42) * 0.11 + target.x * 0.14;
      specimen.rotation.x = Math.sin(time * 0.31) * 0.055 - target.y * 0.12;
      specimen.position.y = Math.sin(time * 0.62) * 0.055;
      orbit.rotation.z = -0.25 + time * 0.045;
      orbitOuter.rotation.z = 0.4 - time * 0.026;
      field.scale.setScalar(1 + Math.sin(time * 0.5) * 0.012);

      specks.forEach(({ mesh, angle, radius }, index) => {
        const phase = angle + time * (index % 2 ? 0.12 : -0.09);
        mesh.position.x = Math.cos(phase) * radius;
        mesh.position.y = Math.sin(phase) * radius * 0.68;
        mesh.position.z = 0.08 + (index % 2) * 0.17 + Math.sin(time * 0.8 + index) * 0.06;
      });

      renderer.render(scene, camera);
    }

    function animate() {
      if (!visible || disposed) return;
      draw(clock.getElapsedTime());
      frameId = window.requestAnimationFrame(animate);
    }

    function onPointerMove(event) {
      const bounds = art.getBoundingClientRect();
      pointer.x = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
      pointer.y = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
    }

    function onPointerLeave() {
      pointer.x = 0;
      pointer.y = 0;
    }

    function stopScene() {
      visible = false;
      window.cancelAnimationFrame(frameId);
      draw(clock.getElapsedTime());
    }

    const visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && !document.hidden;
      window.cancelAnimationFrame(frameId);
      if (visible) animate();
    }, { threshold: 0.02 });

    const resizeObserver = new ResizeObserver(sizeRenderer);
    visibilityObserver.observe(art);
    resizeObserver.observe(art);
    art.addEventListener("pointermove", onPointerMove, { passive: true });
    art.addEventListener("pointerleave", onPointerLeave, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopScene();
      else if (visible) animate();
    });

    reducedMotion.addEventListener("change", (event) => {
      if (event.matches) stopScene();
      else if (visible) animate();
    });

    sizeRenderer();
    art.classList.add("is-rendered");

    window.addEventListener("pagehide", () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      visibilityObserver.disconnect();
      resizeObserver.disconnect();
      art.removeEventListener("pointermove", onPointerMove);
      art.removeEventListener("pointerleave", onPointerLeave);
      botanical.dispose();
      scene.traverse((object) => {
        if (object.geometry) object.geometry.dispose();
        if (object.material) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
    }, { once: true });
  } catch (error) {
    console.warn("The animated field study could not be initialized; showing its illustrated fallback.", error);
    canvas.hidden = true;
  }
}

function createBotanicalTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 620;
  const context = canvas.getContext("2d");
  const background = context.createLinearGradient(0, 0, 640, 620);
  background.addColorStop(0, "#dce6c6");
  background.addColorStop(0.55, "#c8d4af");
  background.addColorStop(1, "#e5ddc2");
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.fillStyle = "rgba(238, 221, 165, .76)";
  context.beginPath();
  context.arc(545, 152, 74, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "rgba(250, 247, 231, .2)";
  context.beginPath();
  context.ellipse(250, 490, 260, 104, -0.08, 0, Math.PI * 2);
  context.fill();

  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = "#526447";
  context.lineWidth = 12;
  context.beginPath();
  context.moveTo(348, 546);
  context.bezierCurveTo(383, 435, 351, 330, 425, 218);
  context.stroke();

  drawLeaf(context, [375, 431], [252, 360], [271, 470], "#778c5d");
  drawLeaf(context, [381, 398], [486, 335], [470, 450], "#667d53");
  drawLeaf(context, [390, 358], [292, 276], [310, 383], "#8ca174");
  drawLeaf(context, [404, 319], [495, 252], [467, 352], "#536a4a");
  drawLeaf(context, [418, 277], [352, 201], [366, 294], "#718a59");
  drawLeaf(context, [431, 242], [479, 175], [458, 275], "#84996a");

  context.strokeStyle = "rgba(242, 240, 218, .68)";
  context.lineWidth = 3;
  [[375, 431, 252, 360, 271, 470], [381, 398, 486, 335, 470, 450], [404, 319, 495, 252, 467, 352]].forEach((leaf) => {
    context.beginPath();
    context.moveTo(leaf[0], leaf[1]);
    context.quadraticCurveTo(leaf[2], leaf[3], leaf[4], leaf[5]);
    context.stroke();
  });

  context.fillStyle = "rgba(53, 65, 48, .72)";
  context.font = "500 18px monospace";
  context.fillText("FIELD NOTE  /  01", 38, 48);
  context.strokeStyle = "rgba(68, 82, 57, .48)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(38, 64);
  context.lineTo(220, 64);
  context.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function drawLeaf(context, start, tip, control, color) {
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(start[0], start[1]);
  context.quadraticCurveTo(control[0] - 25, control[1] - 55, tip[0], tip[1]);
  context.quadraticCurveTo(control[0] + 35, control[1] + 5, start[0], start[1]);
  context.fill();
}
