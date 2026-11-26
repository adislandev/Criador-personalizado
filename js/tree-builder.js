/**
 * tree-builder.js
 * Gerador de Geometria 3D para Árvore de Nomes Personalizada
 * Calcula dimensões, trilhos, estrela e posicionamento em Assemble e Plates.
 */

import * as THREE from 'three';
import { TextGeometry } from 'three/addons/TextGeometry.js';

export class TreeBuilder {
    constructor(font) {
        this.font = font;
    }

    /**
     * Calcula os parâmetros geométricos e escala
     */
    calculateMetrics(options) {
        const getNum = (val, defaultVal) => {
            const num = parseFloat(val);
            return isNaN(num) ? defaultVal : num;
        };

        const names = options.names || ['BRUNO', 'YANNE', 'MANDI', 'Feliz Natal'];
        const desiredHeight = getNum(options.desiredHeight, 150);
        const thickness = getNum(options.thickness, 8);
        const baseMaxWidth = getNum(options.baseMaxWidth, 90);
        const nominalLetterHeight = getNum(options.nominalLetterHeight, 16);
        const railHeight = getNum(options.railHeight, 2.8);
        const railOverlap = getNum(options.railOverlap, 0.8);
        const rowGap = getNum(options.rowGap, 2.0);
        const starRadius = getNum(options.starRadius, 12);
        const starGap = getNum(options.starGap, 3);

        const total = names.length;
        const effectiveRail = railHeight - railOverlap;
        const altura_placa = nominalLetterHeight + 2 * effectiveRail;
        const passo_y = altura_placa + rowGap;

        // Altura total original sem escala
        const unscaledTotalHeight =
            (total - 1) * passo_y +
            nominalLetterHeight / 2 +
            effectiveRail +
            starGap +
            2 * starRadius +
            altura_placa / 2;

        // Fator de escala proporcional para X e Y
        const scale_xy = desiredHeight / unscaledTotalHeight;

        // Medidas finais escaladas
        const finalLetterHeight = nominalLetterHeight * scale_xy;
        const finalRailHeight = railHeight * scale_xy;
        const finalRailOverlap = railOverlap * scale_xy;
        const finalStarRadius = starRadius * scale_xy;
        const finalStarGap = starGap * scale_xy;
        const finalPassoY = passo_y * scale_xy;

        // Largura de cada linha
        const rowWidths = names.map((_, i) => {
            const factor = 0.38 + 0.62 * (total === 1 ? 0.5 : (i + 1) / total);
            return baseMaxWidth * factor * scale_xy;
        });

        // Elevação base para que a barra inferior repouse perfeitamente em Y = 0
        const baseElevation = (finalLetterHeight / 2) + finalRailHeight - finalRailOverlap;

        // Altura Y de montagem de cada linha (i=0 no topo)
        const rowAssembleY = names.map((_, i) => {
            return (total - 1 - i) * finalPassoY + baseElevation;
        });

        // Posição Y da estrela
        const starAssembleY =
            rowAssembleY[0] +
            finalLetterHeight / 2 +
            (finalRailHeight - finalRailOverlap) +
            finalStarGap +
            finalStarRadius;

        // Bounding box total estimada
        const finalWidth = rowWidths[rowWidths.length - 1];

        return {
            names,
            total,
            desiredHeight,
            thickness,
            scale_xy,
            finalLetterHeight,
            finalRailHeight,
            finalRailOverlap,
            finalStarRadius,
            finalStarGap,
            finalPassoY,
            rowWidths,
            rowAssembleY,
            starAssembleY,
            finalWidth
        };
    }

    /**
     * Constrói todas as peças em 3D
     * Retorna array de objetos com metadados e meshes
     */
    buildTreePieces(options, materials) {
        const metrics = this.calculateMetrics(options);
        const {
            names,
            total,
            thickness,
            scale_xy,
            finalLetterHeight,
            finalRailHeight,
            finalRailOverlap,
            finalStarRadius,
            rowWidths,
            rowAssembleY,
            starAssembleY
        } = metrics;

        const pieces = [];

        // 1. Estrela (Peça 0)
        const starGroup = new THREE.Group();
        starGroup.name = 'star_piece';
        const starShape = new THREE.Shape();
        const outerR = finalStarRadius;
        const innerR = finalStarRadius * 0.45;

        for (let p = 0; p < 10; p++) {
            const r = p % 2 === 0 ? outerR : innerR;
            const angle = (p * 36 - 90) * (Math.PI / 180);
            const px = r * Math.cos(angle);
            const py = r * Math.sin(angle);
            if (p === 0) starShape.moveTo(px, py);
            else starShape.lineTo(px, py);
        }
        starShape.closePath();

        const starGeometry = new THREE.ExtrudeGeometry(starShape, {
            depth: thickness,
            bevelEnabled: true,
            bevelThickness: 0.4 * scale_xy,
            bevelSize: 0.3 * scale_xy,
            bevelSegments: 2
        });
        starGeometry.center(); // Centraliza no ponto médio
        // Ajusta para que a base Z fique em 0
        starGeometry.translate(0, 0, thickness / 2);

        const starMaterial = materials.star || new THREE.MeshStandardMaterial({
            color: 0xffd700,
            roughness: 0.3,
            metalness: 0.2
        });
        const starMesh = new THREE.Mesh(starGeometry, starMaterial);
        starMesh.castShadow = true;
        starMesh.receiveShadow = true;
        starGroup.add(starMesh);

        // Plate da estrela: configurável (padrão Plate 3 para estrela independente)
        const starPlateNum = options.starPlate !== undefined ? parseInt(options.starPlate, 10) : 3;

        pieces.push({
            id: 'star',
            type: 'star',
            title: 'Estrela',
            plate: starPlateNum,
            defaultColor: '#ffd700',
            group: starGroup,
            assemblePos: new THREE.Vector3(0, starAssembleY, 0),
            assembleRot: new THREE.Euler(0, 0, 0),
            width: outerR * 2,
            height: outerR * 2,
            thickness: thickness
        });

        // 2. Nomes e Trilhos
        for (let i = 0; i < total; i++) {
            const textStr = options.uppercase ? names[i].toUpperCase() : names[i];
            const targetWidth = rowWidths[i];
            const assembleY = rowAssembleY[i];

            const rowGroup = new THREE.Group();
            rowGroup.name = `row_${i}_${textStr}`;

            // Determina qual plate pertence: se customizado ou padrão alternado
            let plateNum = (i % 2 === 0) ? 1 : 2;
            if (options.rowPlates && options.rowPlates[i] !== undefined) {
                plateNum = parseInt(options.rowPlates[i], 10);
            }
            const rowMaterial = (plateNum === 1 ? materials.plate1 : (plateNum === 3 ? materials.star : materials.plate2)) ||
                new THREE.MeshStandardMaterial({
                    color: plateNum === 1 ? 0x2e7d32 : 0xc62828,
                    roughness: 0.4,
                    metalness: 0.1
                });

            // Geometria das Letras
            const textGeom = new TextGeometry(textStr, {
                font: this.font,
                size: finalLetterHeight,
                height: thickness,
                curveSegments: 5,
                bevelEnabled: true,
                bevelThickness: 0.3 * scale_xy,
                bevelSize: 0.2 * scale_xy,
                bevelSegments: 2
            });

            textGeom.computeBoundingBox();
            const rawBox = textGeom.boundingBox;
            const rawW = Math.max(0.01, rawBox.max.x - rawBox.min.x);
            const rawH = Math.max(0.01, rawBox.max.y - rawBox.min.y);

            // Centraliza em X e Y
            textGeom.translate(
                -(rawBox.min.x + rawBox.max.x) / 2,
                -(rawBox.min.y + rawBox.max.y) / 2,
                0
            );

            // Escala horizontalmente para bater com targetWidth da árvore piramidal
            const scaleX = targetWidth / rawW;
            textGeom.scale(scaleX, 1, 1);

            const textMesh = new THREE.Mesh(textGeom, rowMaterial);
            textMesh.castShadow = true;
            textMesh.receiveShadow = true;
            rowGroup.add(textMesh);

            // Trilho Inferior (Barra que une todas as letras da linha)
            const railWidth = targetWidth + 2 * scale_xy;
            const bottomRailGeom = new THREE.BoxGeometry(railWidth, finalRailHeight, thickness);
            const bottomRailY = -(finalLetterHeight / 2) - (finalRailHeight / 2) + finalRailOverlap;
            bottomRailGeom.translate(0, bottomRailY, thickness / 2);

            const bottomRailMesh = new THREE.Mesh(bottomRailGeom, rowMaterial);
            bottomRailMesh.castShadow = true;
            bottomRailMesh.receiveShadow = true;
            rowGroup.add(bottomRailMesh);

            // Trilho Superior (Somente no primeiro nome, i === 0, para apoiar a estrela)
            let topRailMesh = null;
            if (i === 0) {
                const topRailGeom = new THREE.BoxGeometry(railWidth, finalRailHeight, thickness);
                const topRailY = (finalLetterHeight / 2) + (finalRailHeight / 2) - finalRailOverlap;
                topRailGeom.translate(0, topRailY, thickness / 2);

                topRailMesh = new THREE.Mesh(topRailGeom, rowMaterial);
                topRailMesh.castShadow = true;
                topRailMesh.receiveShadow = true;
                rowGroup.add(topRailMesh);
            }

            pieces.push({
                id: `row_${i}`,
                index: i,
                type: 'row',
                text: textStr,
                title: textStr,
                plate: plateNum,
                defaultColor: plateNum === 1 ? '#2e7d32' : '#c62828',
                group: rowGroup,
                assemblePos: new THREE.Vector3(0, assembleY, 0),
                assembleRot: new THREE.Euler(0, 0, 0),
                width: railWidth,
                height: finalLetterHeight + finalRailHeight,
                thickness: thickness
            });
        }

        // Calcula posições de layout para as Plates
        this.calculatePlateLayouts(pieces, options);

        return {
            metrics,
            pieces
        };
    }

    /**
     * Organiza as peças deitadas nas mesas de impressão (Plate 1, Plate 2, Plate 3, etc.)
     */
    calculatePlateLayouts(pieces, options) {
        const plateSize = parseFloat(options.plateSize) || 256;
        const plateMargin = 12; // Espaçamento entre peças na mesa

        // Agrupa dinamicamente por Plate (suporta 2, 3 ou mais plates!)
        const platesMap = {};
        pieces.forEach(p => {
            const num = p.plate || 1;
            if (!platesMap[num]) platesMap[num] = [];
            platesMap[num].push(p);
        });

        const arrangePlate = (list) => {
            if (list.length === 0) return;

            // Altura total ocupada pelas peças
            let totalHeightNeeded = 0;
            list.forEach(p => {
                totalHeightNeeded += p.height;
            });
            totalHeightNeeded += (list.length - 1) * plateMargin;

            // Ponto inicial Y
            let currentY = totalHeightNeeded / 2;

            list.forEach(p => {
                const pieceCenterY = currentY - p.height / 2;
                // Na mesa de impressão: peça deitada plana (X horizontal, Y vertical, Z para cima)
                p.platePos = new THREE.Vector3(0, pieceCenterY, 0);
                p.plateRot = new THREE.Euler(0, 0, 0);

                currentY -= (p.height + plateMargin);
            });
        };

        Object.keys(platesMap).forEach(key => {
            arrangePlate(platesMap[key]);
        });

        // Também calcula para modo "Todas as Peças em 1 Mesa Só" (Plate Única)
        let totalAllHeight = 0;
        pieces.forEach(p => totalAllHeight += p.height);
        totalAllHeight += (pieces.length - 1) * 8;
        let singleY = totalAllHeight / 2;
        pieces.forEach(p => {
            p.singlePlatePos = new THREE.Vector3(0, singleY - p.height / 2, 0);
            p.singlePlateRot = new THREE.Euler(0, 0, 0);
            singleY -= (p.height + 8);
        });
    }
}
