/**
 * scene-manager.js
 * Gerenciador de Cena Three.js, Câmera, Luzes, Mesas de Impressão (Plates)
 * e Animações de Transição entre Montado e Plates.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';

export class SceneManager {
    constructor(canvasContainer) {
        this.container = canvasContainer;
        this.currentViewMode = 'assemble'; // 'assemble', 'plate1', 'plate2', 'both', 'single'
        this.pieces = [];
        this.plateMeshes = [];
        this.isAnimating = false;

        this.init();
    }

    init() {
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;

        // 1. Cena
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x181a1f);

        // 2. Câmera
        this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 2000);
        this.camera.position.set(0, 80, 320);

        // 3. Renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.1;
        this.container.appendChild(this.renderer.domElement);

        // 4. OrbitControls
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.06;
        this.controls.minDistance = 40;
        this.controls.maxDistance = 1800;
        this.controls.target.set(0, 60, 0);

        // 5. Iluminação de Estúdio
        this.setupLights();

        // 6. Chão de Apresentação (Assemble View)
        this.setupAssembleStage();

        // 7. Grupo para as Peças da Árvore
        this.piecesRoot = new THREE.Group();
        this.scene.add(this.piecesRoot);

        // 8. Grupo para as Mesas de Impressão (Plates)
        this.platesRoot = new THREE.Group();
        this.scene.add(this.platesRoot);

        // Resize Listener
        window.addEventListener('resize', () => this.onWindowResize());

        // Inicia loop de renderização
        this.animate = this.animate.bind(this);
        requestAnimationFrame(this.animate);
    }

    setupLights() {
        // Luz Ambiente
        const hemiLight = new THREE.HemisphereLight(0xffffff, 0x222233, 0.6);
        this.scene.add(hemiLight);

        // Luz Principal (Key Light)
        const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
        dirLight.position.set(120, 220, 150);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.width = 2048;
        dirLight.shadow.mapSize.height = 2048;
        dirLight.shadow.camera.near = 10;
        dirLight.shadow.camera.far = 600;
        const d = 160;
        dirLight.shadow.camera.left = -d;
        dirLight.shadow.camera.right = d;
        dirLight.shadow.camera.top = d;
        dirLight.shadow.camera.bottom = -d;
        dirLight.shadow.bias = -0.0005;
        this.scene.add(dirLight);

        // Luz de Preenchimento (Fill Light)
        const fillLight = new THREE.DirectionalLight(0x90caf9, 0.5);
        fillLight.position.set(-150, 100, -80);
        this.scene.add(fillLight);

        // Luz de Realce (Rim Light)
        const rimLight = new THREE.DirectionalLight(0xfff3e0, 0.7);
        rimLight.position.set(0, 180, -180);
        this.scene.add(rimLight);
    }

    setupAssembleStage() {
        this.assembleStage = new THREE.Group();

        // Grid circular suave sob a árvore
        const gridHelper = new THREE.GridHelper(300, 30, 0x3a404d, 0x242830);
        gridHelper.position.y = -0.1;
        this.assembleStage.add(gridHelper);

        // Disco receptor de sombras
        const floorGeo = new THREE.CircleGeometry(160, 64);
        const floorMat = new THREE.MeshStandardMaterial({
            color: 0x14161a,
            roughness: 0.8,
            metalness: 0.1
        });
        const floorMesh = new THREE.Mesh(floorGeo, floorMat);
        floorMesh.rotation.x = -Math.PI / 2;
        floorMesh.position.y = -0.2;
        floorMesh.receiveShadow = true;
        this.assembleStage.add(floorMesh);

        this.scene.add(this.assembleStage);
    }

    /**
     * Cria a geometria visual de uma mesa de impressão (Build Plate)
     */
    createBuildPlateMesh(title, size = 256, subtitle = '') {
        const group = new THREE.Group();

        // Chapa de impressão texturizada (PEI dourado escuro / preto)
        const plateGeo = new THREE.BoxGeometry(size, 2, size);
        const plateMat = new THREE.MeshStandardMaterial({
            color: 0x23252b,
            roughness: 0.65,
            metalness: 0.3
        });
        const plate = new THREE.Mesh(plateGeo, plateMat);
        plate.position.y = -1;
        plate.receiveShadow = true;
        group.add(plate);

        // Borda dourada PEI sutil
        const edgeGeo = new THREE.BoxGeometry(size + 2, 1.8, size + 2);
        const edgeMat = new THREE.MeshStandardMaterial({
            color: 0xc8963e,
            roughness: 0.4,
            metalness: 0.6
        });
        const edge = new THREE.Mesh(edgeGeo, edgeMat);
        edge.position.y = -1.1;
        group.add(edge);

        // Linhas de Grid na Mesa (quadriculado de 10mm e 50mm)
        const gridGroup = new THREE.Group();
        const half = size / 2;
        const lineMatThin = new THREE.LineBasicMaterial({ color: 0x3d4450, transparent: true, opacity: 0.6 });
        const lineMatThick = new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.8 });

        for (let x = -half; x <= half; x += 10) {
            const isThick = Math.abs(x) % 50 === 0;
            const points = [new THREE.Vector3(x, 0.05, -half), new THREE.Vector3(x, 0.05, half)];
            const geom = new THREE.BufferGeometry().setFromPoints(points);
            const line = new THREE.Line(geom, isThick ? lineMatThick : lineMatThin);
            gridGroup.add(line);
        }
        for (let z = -half; z <= half; z += 10) {
            const isThick = Math.abs(z) % 50 === 0;
            const points = [new THREE.Vector3(-half, 0.05, z), new THREE.Vector3(half, 0.05, z)];
            const geom = new THREE.BufferGeometry().setFromPoints(points);
            const line = new THREE.Line(geom, isThick ? lineMatThick : lineMatThin);
            gridGroup.add(line);
        }
        group.add(gridGroup);

        // Purge line visual na borda esquerda (detalhe autêntico de fatiador)
        const purgePoints = [
            new THREE.Vector3(-half + 6, 0.1, -half + 20),
            new THREE.Vector3(-half + 6, 0.1, half - 30)
        ];
        const purgeGeom = new THREE.BufferGeometry().setFromPoints(purgePoints);
        const purgeLine = new THREE.Line(purgeGeom, new THREE.LineBasicMaterial({ color: 0x00e676, linewidth: 2 }));
        group.add(purgeLine);

        // Texto em Canvas desenhado na mesa
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 28px Arial, sans-serif';
        ctx.fillText(title, 20, 50);
        ctx.font = '20px Arial, sans-serif';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`${size} x ${size} mm  ${subtitle}`, 20, 85);

        const textTexture = new THREE.CanvasTexture(canvas);
        const textMat = new THREE.MeshBasicMaterial({ map: textTexture, transparent: true });
        const labelGeo = new THREE.PlaneGeometry(80, 20);
        const labelMesh = new THREE.Mesh(labelGeo, textMat);
        labelMesh.rotation.x = -Math.PI / 2;
        labelMesh.position.set(-half + 45, 0.08, half - 15);
        group.add(labelMesh);

        return group;
    }

    /**
     * Atualiza as mesas de impressão baseadas no tamanho e modo de visualização
     */
    updateBuildPlates(plateSize = 256) {
        // Limpa mesas anteriores
        while (this.platesRoot.children.length > 0) {
            this.platesRoot.remove(this.platesRoot.children[0]);
        }
        this.plateMeshes = [];

        if (this.currentViewMode === 'assemble') {
            this.assembleStage.visible = true;
            this.platesRoot.visible = false;
            return;
        }

        this.assembleStage.visible = false;
        this.platesRoot.visible = true;

        if (this.currentViewMode === 'plate1') {
            const p1 = this.createBuildPlateMesh('PLATE 1 — VERDE', plateSize, 'Bambu / PEI');
            p1.position.set(0, 0, 0);
            this.platesRoot.add(p1);
            this.plateMeshes.push(p1);
        } else if (this.currentViewMode === 'plate2') {
            const p2 = this.createBuildPlateMesh('PLATE 2 — VERMELHO', plateSize, 'Bambu / PEI');
            p2.position.set(0, 0, 0);
            this.platesRoot.add(p2);
            this.plateMeshes.push(p2);
        } else if (this.currentViewMode === 'plate3') {
            const p3 = this.createBuildPlateMesh('PLATE 3 — ESTRELA DOURADA', plateSize, 'Bambu / PEI');
            p3.position.set(0, 0, 0);
            this.platesRoot.add(p3);
            this.plateMeshes.push(p3);
        } else if (this.currentViewMode === 'both') {
            const hasP3 = this.pieces.some(p => p.plate === 3);
            if (hasP3) {
                const spacing = plateSize + 25;
                const p1 = this.createBuildPlateMesh('PLATE 1 — VERDE', plateSize);
                p1.position.set(-spacing, 0, 0);
                const p2 = this.createBuildPlateMesh('PLATE 2 — VERMELHO', plateSize);
                p2.position.set(0, 0, 0);
                const p3 = this.createBuildPlateMesh('PLATE 3 — ESTRELA', plateSize);
                p3.position.set(spacing, 0, 0);
                this.platesRoot.add(p1, p2, p3);
                this.plateMeshes.push(p1, p2, p3);
            } else {
                const offset = plateSize / 2 + 20;
                const p1 = this.createBuildPlateMesh('PLATE 1 — VERDE', plateSize);
                p1.position.set(-offset, 0, 0);
                const p2 = this.createBuildPlateMesh('PLATE 2 — VERMELHO', plateSize);
                p2.position.set(offset, 0, 0);
                this.platesRoot.add(p1, p2);
                this.plateMeshes.push(p1, p2);
            }
        } else if (this.currentViewMode === 'single') {
            const p = this.createBuildPlateMesh('MESA ÚNICA — TODAS AS PEÇAS', plateSize);
            p.position.set(0, 0, 0);
            this.platesRoot.add(p);
            this.plateMeshes.push(p);
        }
    }

    /**
     * Define a lista de peças da árvore e adiciona à cena
     */
    setPieces(pieces, plateSize = 256) {
        // Limpa peças anteriores
        while (this.piecesRoot.children.length > 0) {
            this.piecesRoot.remove(this.piecesRoot.children[0]);
        }

        this.pieces = pieces;
        pieces.forEach(p => {
            this.piecesRoot.add(p.group);
        });

        this.updateBuildPlates(plateSize);
        this.applyViewMode(this.currentViewMode, false); // Aplica sem animação inicial
    }

    /**
     * Muda o modo de visualização com animação suave
     */
    setViewMode(mode, plateSize = 256) {
        if (this.currentViewMode === mode) return;
        this.currentViewMode = mode;
        this.updateBuildPlates(plateSize);
        this.applyViewMode(mode, true);
    }

    /**
     * Posiciona as peças dependendo do modo (Montado, Plate 1, Plate 2, Ambas, Única)
     */
    applyViewMode(mode, animate = true) {
        const duration = animate ? 450 : 0;
        const startTime = performance.now();
        const plateSize = 256;
        const bothOffset = plateSize / 2 + 20;

        // Guarda estado inicial e calcula destino
        const targets = this.pieces.map(p => {
            const startPos = p.group.position.clone();
            const startRot = p.group.rotation.clone();
            let targetPos = new THREE.Vector3();
            let targetRot = new THREE.Euler();
            let visible = true;

            if (mode === 'assemble') {
                targetPos.copy(p.assemblePos);
                targetRot.copy(p.assembleRot);
                visible = true;
            } else if (mode === 'plate1') {
                if (p.plate === 1) {
                    // Deitado sobre a mesa (rotaciona -90 deg no X para deitar plano sobre o prato Y=0)
                    targetPos.set(p.platePos.x, 0.5, p.platePos.y);
                    targetRot.set(-Math.PI / 2, 0, 0);
                    visible = true;
                } else {
                    visible = false;
                }
            } else if (mode === 'plate2') {
                if (p.plate === 2) {
                    targetPos.set(p.platePos.x, 0.5, p.platePos.y);
                    targetRot.set(-Math.PI / 2, 0, 0);
                    visible = true;
                } else {
                    visible = false;
                }
            } else if (mode === 'plate3') {
                if (p.plate === 3) {
                    targetPos.set(p.platePos.x, 0.5, p.platePos.y);
                    targetRot.set(-Math.PI / 2, 0, 0);
                    visible = true;
                } else {
                    visible = false;
                }
            } else if (mode === 'both') {
                const hasP3 = this.pieces.some(item => item.plate === 3);
                let offX = 0;
                if (hasP3) {
                    const spacing = plateSize + 25;
                    if (p.plate === 1) offX = -spacing;
                    else if (p.plate === 2) offX = 0;
                    else if (p.plate === 3) offX = spacing;
                } else {
                    offX = p.plate === 1 ? -bothOffset : bothOffset;
                }
                targetPos.set(p.platePos.x + offX, 0.5, p.platePos.y);
                targetRot.set(-Math.PI / 2, 0, 0);
                visible = true;
            } else if (mode === 'single') {
                targetPos.set(p.singlePlatePos.x, 0.5, p.singlePlatePos.y);
                targetRot.set(-Math.PI / 2, 0, 0);
                visible = true;
            }

            return {
                piece: p,
                startPos,
                startRot,
                targetPos,
                targetRot,
                visible
            };
        });

        // Câmera adaptativa ao modo
        let targetCamPos = new THREE.Vector3(0, 80, 320);
        let targetCamTarget = new THREE.Vector3(0, 60, 0);

        if (mode === 'assemble') {
            targetCamPos.set(0, 85, 300);
            targetCamTarget.set(0, 70, 0);
        } else if (mode === 'plate1' || mode === 'plate2' || mode === 'plate3' || mode === 'single') {
            targetCamPos.set(0, 240, 200);
            targetCamTarget.set(0, 0, 0);
        } else if (mode === 'both') {
            const hasP3 = this.pieces.some(item => item.plate === 3);
            targetCamPos.set(0, hasP3 ? 750 : 420, hasP3 ? 650 : 380);
            targetCamTarget.set(0, 0, 0);
        }

        const startCamPos = this.camera.position.clone();
        const startCamTarget = this.controls.target.clone();

        if (!animate) {
            targets.forEach(t => {
                t.piece.group.position.copy(t.targetPos);
                t.piece.group.rotation.copy(t.targetRot);
                t.piece.group.visible = t.visible;
            });
            this.camera.position.copy(targetCamPos);
            this.controls.target.copy(targetCamTarget);
            return;
        }

        // Animação suave com Easing Quad
        const easeOutQuad = t => t * (2 - t);

        const updateAnim = (now) => {
            const elapsed = now - startTime;
            const progress = Math.min(1, elapsed / duration);
            const eased = easeOutQuad(progress);

            targets.forEach(t => {
                t.piece.group.position.lerpVectors(t.startPos, t.targetPos, eased);
                t.piece.group.rotation.x = t.startRot.x + (t.targetRot.x - t.startRot.x) * eased;
                t.piece.group.rotation.y = t.startRot.y + (t.targetRot.y - t.startRot.y) * eased;
                t.piece.group.rotation.z = t.startRot.z + (t.targetRot.z - t.startRot.z) * eased;
                if (progress > 0.1) {
                    t.piece.group.visible = t.visible;
                }
            });

            this.camera.position.lerpVectors(startCamPos, targetCamPos, eased);
            this.controls.target.lerpVectors(startCamTarget, targetCamTarget, eased);

            if (progress < 1) {
                requestAnimationFrame(updateAnim);
            }
        };

        requestAnimationFrame(updateAnim);
    }

    /**
     * Presets de Câmera
     */
    resetCamera() {
        this.applyViewMode(this.currentViewMode, true);
    }

    setTopView() {
        const startCamPos = this.camera.position.clone();
        const startTarget = this.controls.target.clone();
        const targetCamPos = new THREE.Vector3(0, 380, 0.1);
        const targetTarget = new THREE.Vector3(0, 0, 0);
        const startTime = performance.now();
        const duration = 400;

        const anim = (now) => {
            const p = Math.min(1, (now - startTime) / duration);
            const e = p * (2 - p);
            this.camera.position.lerpVectors(startCamPos, targetCamPos, e);
            this.controls.target.lerpVectors(startTarget, targetTarget, e);
            if (p < 1) requestAnimationFrame(anim);
        };
        requestAnimationFrame(anim);
    }

    setFrontView() {
        const startCamPos = this.camera.position.clone();
        const startTarget = this.controls.target.clone();
        const targetCamPos = new THREE.Vector3(0, 70, 320);
        const targetTarget = new THREE.Vector3(0, 70, 0);
        const startTime = performance.now();
        const duration = 400;

        const anim = (now) => {
            const p = Math.min(1, (now - startTime) / duration);
            const e = p * (2 - p);
            this.camera.position.lerpVectors(startCamPos, targetCamPos, e);
            this.controls.target.lerpVectors(startTarget, targetTarget, e);
            if (p < 1) requestAnimationFrame(anim);
        };
        requestAnimationFrame(anim);
    }

    onWindowResize() {
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
    }

    animate() {
        requestAnimationFrame(this.animate);
        this.controls.update();
        this.renderer.render(this.scene, this.camera);
    }
}
