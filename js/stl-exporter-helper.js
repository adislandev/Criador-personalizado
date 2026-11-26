/**
 * stl-exporter-helper.js
 * Utilitário de exportação para formato 3MF Multi-Plates Nativo Bambu Lab, Pacote ZIP e STL binário
 * Compatível com Bambu Studio, OrcaSlicer, PrusaSlicer, Cura e Creality Print.
 */

import * as THREE from 'three';
import { STLExporter } from 'three/addons/STLExporter.js';

export class STLExportHelper {
    constructor() {
        this.exporter = new STLExporter();
    }

    /**
     * Exporta um arquivo único .3MF contendo as 3 plates como objetos separados e com metadados Bambu Lab.
     * Separa fisicamente as coordenadas no espaço (evitando sobreposição) e inclui model_settings.config.
     */
    export3MF(pieces, filename = 'arvore_familia_3_plates.3mf', plateSize = 256, options = {}) {
        const fflate = window.fflate;
        if (!fflate) {
            alert('Biblioteca fflate não encontrada. Verifique os arquivos na pasta vendor.');
            return;
        }

        // Cores dos filamentos passadas pelo configurador (formato #RRGGBB padrão Bambu Studio)
        const rawP1 = options && options.colorPlate1 ? options.colorPlate1.toUpperCase() : '#1E7E34';
        const rawP2 = options && options.colorPlate2 ? options.colorPlate2.toUpperCase() : '#C82333';
        const rawP3 = options && options.colorStar ? options.colorStar.toUpperCase() : '#FFB300';

        const colorP1 = (rawP1.startsWith('#') ? rawP1 : `#${rawP1}`).slice(0, 7);
        const colorP2 = (rawP2.startsWith('#') ? rawP2 : `#${rawP2}`).slice(0, 7);
        const colorP3 = (rawP3.startsWith('#') ? rawP3 : `#${rawP3}`).slice(0, 7);
        const filamentColors = [colorP1, colorP2, colorP3];

        // Agrupa as peças por plate (1, 2, 3...)
        const platesMap = {};
        pieces.forEach(p => {
            const num = p.plate || 1;
            if (!platesMap[num]) platesMap[num] = [];
            platesMap[num].push(p);
        });

        const plateKeys = Object.keys(platesMap).map(k => parseInt(k, 10)).sort((a, b) => a - b);
        const numPlates = Math.max(1, plateKeys.length);

        // Cálculo oficial de colunas e stride do Bambu Studio (PartPlate.hpp: compute_colum_count & PartPlate.cpp: plate_stride)
        // LOGICAL_PART_PLATE_GAP = 1/5 = 0.2 -> stride = plateSize * 1.2
        const sqrtVal = Math.sqrt(numPlates);
        const roundVal = Math.round(sqrtVal);
        const plateCols = (sqrtVal > roundVal) ? (roundVal + 1) : roundVal;
        const plateStride = plateSize * 1.2;
        const bedHalf = plateSize / 2;

        const objectEntries = [];
        const buildEntries = [];
        const configObjectEntries = [];
        const configPlateEntries = [];
        const assembleEntries = [];

        let objectIdCounter = 1;

        plateKeys.forEach((plateNum, plateIdx) => {
            const platePieces = platesMap[plateNum] || [];

            // Posição global da Plate no grid 2D do Bambu Studio (row = index / cols, col = index % cols)
            const gridRow = Math.floor(plateIdx / plateCols);
            const gridCol = plateIdx % plateCols;
            const plateOriginX = gridCol * plateStride;
            const plateOriginY = -gridRow * plateStride;
            const plateCenterX = plateOriginX + bedHalf;
            const plateCenterY = plateOriginY + bedHalf;

            let displayTitle = `Plate ${plateNum}`;
            if (plateNum === 1) displayTitle = 'Plate 1 - Verde';
            else if (plateNum === 2) displayTitle = 'Plate 2 - Vermelho';
            else if (plateNum === 3) displayTitle = 'Plate 3 - Estrela';

            const plateInstancesXml = [];

            platePieces.forEach((p, idx) => {
                const objId = objectIdCounter++;
                const rawPieceName = p.title || (p.type === 'star' ? 'Estrela' : `Nome_${objId}`);
                const pieceName = String(rawPieceName)
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;');
                const extruderId = Math.min(3, Math.max(1, plateNum)); // 1 = Verde, 2 = Vermelho, 3 = Dourado

                // Coleta todos os triângulos da peça para centralizar o mesh em (0,0,0) como o Bambu Studio espera
                const clone = p.group.clone(true);
                clone.position.set(0, 0, 0);
                clone.rotation.set(0, 0, 0);
                clone.updateMatrixWorld(true);

                const rawTris = [];
                let minX = Infinity, minY = Infinity, minZ = Infinity;
                let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

                const recordVertex = (vec) => {
                    if (vec.x < minX) minX = vec.x;
                    if (vec.x > maxX) maxX = vec.x;
                    if (vec.y < minY) minY = vec.y;
                    if (vec.y > maxY) maxY = vec.y;
                    if (vec.z < minZ) minZ = vec.z;
                    if (vec.z > maxZ) maxZ = vec.z;
                };

                clone.traverse(obj => {
                    if (obj.isMesh && obj.geometry) {
                        const geom = obj.geometry;
                        const posAttr = geom.getAttribute('position');
                        const index = geom.index;
                        const mat = obj.matrixWorld;

                        if (index) {
                            for (let j = 0; j < index.count; j += 3) {
                                const vA = new THREE.Vector3().fromBufferAttribute(posAttr, index.getX(j)).applyMatrix4(mat);
                                const vB = new THREE.Vector3().fromBufferAttribute(posAttr, index.getX(j + 1)).applyMatrix4(mat);
                                const vC = new THREE.Vector3().fromBufferAttribute(posAttr, index.getX(j + 2)).applyMatrix4(mat);
                                recordVertex(vA);
                                recordVertex(vB);
                                recordVertex(vC);
                                rawTris.push([vA, vB, vC]);
                            }
                        } else {
                            for (let j = 0; j < posAttr.count; j += 3) {
                                const vA = new THREE.Vector3().fromBufferAttribute(posAttr, j).applyMatrix4(mat);
                                const vB = new THREE.Vector3().fromBufferAttribute(posAttr, j + 1).applyMatrix4(mat);
                                const vC = new THREE.Vector3().fromBufferAttribute(posAttr, j + 2).applyMatrix4(mat);
                                recordVertex(vA);
                                recordVertex(vB);
                                recordVertex(vC);
                                rawTris.push([vA, vB, vC]);
                            }
                        }
                    }
                });

                const centerX = (minX + maxX) / 2;
                const centerY = (minY + maxY) / 2;
                const centerZ = (minZ + maxZ) / 2;
                const halfZ = (maxZ - minZ) / 2;

                // Soldagem de vértices (Vertex Welding - 0 bordas abertas) com coordenadas centradas na origem local
                const vertexMap = new Map();
                const vertices = [];
                const triangles = [];

                const getOrCreateVertex = (x, y, z) => {
                    const rx = Math.round((x - centerX) * 1000) / 1000;
                    const ry = Math.round((y - centerY) * 1000) / 1000;
                    const rz = Math.round((z - centerZ) * 1000) / 1000;
                    const key = `${rx},${ry},${rz}`;

                    if (vertexMap.has(key)) {
                        return vertexMap.get(key);
                    }
                    const vIdx = vertices.length;
                    vertexMap.set(key, vIdx);
                    vertices.push(`<vertex x="${rx.toFixed(3)}" y="${ry.toFixed(3)}" z="${rz.toFixed(3)}"/>`);
                    return vIdx;
                };

                for (let t = 0; t < rawTris.length; t++) {
                    const [vA, vB, vC] = rawTris[t];
                    const a = getOrCreateVertex(vA.x, vA.y, vA.z);
                    const b = getOrCreateVertex(vB.x, vB.y, vB.z);
                    const c = getOrCreateVertex(vC.x, vC.y, vC.z);
                    if (a !== b && b !== c && a !== c) {
                        triangles.push(`<triangle v1="${a}" v2="${b}" v3="${c}"/>`);
                    }
                }

                // Posição da peça na sua respectiva Plate no Bambu Studio
                const localX = (p.platePos ? p.platePos.x : 0) + centerX;
                const localY = (p.platePos ? p.platePos.y : 0) + centerY;
                const posX = Math.round((plateCenterX + localX) * 1000) / 1000;
                const posY = Math.round((plateCenterY + localY) * 1000) / 1000;
                const posZ = Math.round(halfZ * 1000) / 1000;

                objectEntries.push(`  <object id="${objId}" name="${pieceName}" type="model">
   <mesh>
    <vertices>
     ${vertices.join('\n     ')}
    </vertices>
    <triangles>
     ${triangles.join('\n     ')}
    </triangles>
   </mesh>
  </object>`);

                buildEntries.push(`  <item objectid="${objId}" transform="1 0 0 0 1 0 0 0 1 ${posX} ${posY} ${posZ}" printable="1"/>`);

                configObjectEntries.push(`  <object id="${objId}">
    <metadata key="name" value="${pieceName}"/>
    <metadata key="extruder" value="${extruderId}"/>
    <metadata face_count="${triangles.length}"/>
    <part id="${objId}" subtype="normal_part">
      <metadata key="name" value="${pieceName}"/>
      <metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/>
      <mesh_stat face_count="${triangles.length}" edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/>
    </part>
  </object>`);

                plateInstancesXml.push(`    <model_instance>
      <metadata key="object_id" value="${objId}"/>
      <metadata key="instance_id" value="0"/>
      <metadata key="identify_id" value="${objId * 10}"/>
    </model_instance>`);

                assembleEntries.push(`   <assemble_item object_id="${objId}" instance_id="0" transform="1 0 0 0 1 0 0 0 1 ${posX} ${posY} ${posZ}" offset="0 0 0" />`);
            });

            configPlateEntries.push(`  <plate>
    <metadata key="plater_id" value="${plateIdx + 1}"/>
    <metadata key="plater_name" value="${displayTitle}"/>
    <metadata key="locked" value="false"/>
${plateInstancesXml.join('\n')}
  </plate>`);
        });

        // 1. 3D Model XML com cabeçalho oficial BambuStudio-<versão> (obrigatório para m_is_bbl_3mf = true)
        const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">
 <metadata name="Application">BambuStudio-01.09.03.50</metadata>
 <metadata name="BambuStudio:3mfVersion">1</metadata>
 <metadata name="Title">Family Print 3D</metadata>
 <metadata name="Designer">Family Print 3D</metadata>
 <resources>
${objectEntries.join('\n')}
 </resources>
 <build>
${buildEntries.join('\n')}
 </build>
</model>`;

        // 2. Metadata/model_settings.config (Objetos, Plates e Assemble)
        const modelSettingsXml = `<?xml version="1.0" encoding="UTF-8"?>
<config>
${configObjectEntries.join('\n')}
${configPlateEntries.join('\n')}
  <assemble>
${assembleEntries.join('\n')}
  </assemble>
</config>`;

        // 3. Metadata/project_settings.config (Estrutura JSON completa validada por check_project_config e load_config_file_config)
        const projectSettingsJson = JSON.stringify({
            name: "project_settings",
            type: "project",
            from: "Project",
            version: "01.09.03.50",
            printer_model: "Bambu Lab A1",
            printer_settings_id: "Bambu Lab A1 0.4 nozzle",
            print_settings_id: "0.20mm Standard @BBL A1",
            default_print_profile: "0.20mm Standard @BBL A1",
            default_filament_profile: ["Bambu PLA Basic @BBL A1"],
            filament_settings_id: [
                "Bambu PLA Basic @BBL A1",
                "Bambu PLA Basic @BBL A1",
                "Bambu PLA Basic @BBL A1"
            ],
            filament_colour: filamentColors,
            filament_type: ["PLA", "PLA", "PLA"],
            filament_vendor: ["Bambu Lab", "Bambu Lab", "Bambu Lab"],
            filament_ids: ["GFL99", "GFL99", "GFL99"],
            filament_diameter: ["1.75", "1.75", "1.75"],
            filament_is_support: ["0", "0", "0"],
            filament_self_index: ["1", "2", "3"],
            filament_extruder_variant: [
                "Direct Drive Standard",
                "Direct Drive Standard",
                "Direct Drive Standard"
            ],
            nozzle_diameter: ["0.4"],
            extruder_type: ["DirectDrive"],
            curr_bed_type: "Textured PEI Plate",
            inherits_group: [
                "0.20mm Standard @BBL A1",
                "Bambu PLA Basic @BBL A1",
                "Bambu PLA Basic @BBL A1",
                "Bambu PLA Basic @BBL A1",
                "Bambu Lab A1 0.4 nozzle"
            ],
            different_settings_to_system: ["", "", "", "", ""]
        }, null, 2);

        // 4. Metadata/slice_info.config (Mapeamento de Cores por Plate)
        const sliceInfoPlates = plateKeys.map((plateNum, idx) => {
            const col = filamentColors[Math.min(2, Math.max(0, plateNum - 1))] || colorP1;
            return `  <plate>
    <metadata key="index" value="${idx + 1}"/>
    <filament id="${plateNum}" type="PLA" color="${col}" used_m="0" used_g="0" />
  </plate>`;
        }).join('\n');

        const sliceInfoXml = `<?xml version="1.0" encoding="UTF-8"?>
<config>
  <header>
    <header_item key="X-BBL-Client-Type" value="slicer"/>
    <header_item key="X-BBL-Client-Version" value="01.09.03.50"/>
  </header>
${sliceInfoPlates}
</config>`;

        // 5. [Content_Types].xml
        const contentTypesXml = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodelxml"/>
  <Default Extension="config" ContentType="text/xml"/>
  <Default Extension="json" ContentType="application/json"/>
</Types>`;

        // 6. _rels/.rels (Com os schemas oficiais da Bambu Lab)
        const relsXml = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
  <Relationship Target="/Metadata/model_settings.config" Id="rel1" Type="http://schemas.bambulab.com/package/2021/model-settings"/>
  <Relationship Target="/Metadata/project_settings.config" Id="rel2" Type="http://schemas.bambulab.com/package/2021/project-settings"/>
  <Relationship Target="/Metadata/slice_info.config" Id="rel3" Type="http://schemas.bambulab.com/package/2021/slice-info"/>
</Relationships>`;

        const zipFiles = {
            '[Content_Types].xml': fflate.strToU8(contentTypesXml),
            '_rels/.rels': fflate.strToU8(relsXml),
            '3D/3dmodel.model': fflate.strToU8(modelXml),
            'Metadata/model_settings.config': fflate.strToU8(modelSettingsXml),
            'Metadata/project_settings.config': fflate.strToU8(projectSettingsJson),
            'Metadata/slice_info.config': fflate.strToU8(sliceInfoXml)
        };

        const zipData = fflate.zipSync(zipFiles);
        this.downloadBlob(zipData, filename, 'application/vnd.ms-package.3dmanufacturing-3dmodelxml');
    }

    /**
     * Exporta um arquivo ZIP contendo todos os STLs de cada plate e do modelo montado
     */
    exportZip(pieces, filename = 'arvore_familia_todas_as_plates.zip', desiredHeight = 150) {
        const fflate = window.fflate;
        if (!fflate) {
            alert('Biblioteca fflate não encontrada.');
            return;
        }

        const zipFiles = {};

        // 1. STL Plate 1
        const p1Data = this.getPlateSTLBuffer(pieces, 1);
        if (p1Data) zipFiles[`Plate_1_Verde_${desiredHeight}mm.stl`] = new Uint8Array(p1Data);

        // 2. STL Plate 2
        const p2Data = this.getPlateSTLBuffer(pieces, 2);
        if (p2Data) zipFiles[`Plate_2_Vermelho_${desiredHeight}mm.stl`] = new Uint8Array(p2Data);

        // 3. STL Plate 3 (Estrela)
        const p3Data = this.getPlateSTLBuffer(pieces, 3);
        if (p3Data) zipFiles[`Plate_3_Estrela_${desiredHeight}mm.stl`] = new Uint8Array(p3Data);

        // 4. STL Montado Completo
        const fullData = this.getAssembledSTLBuffer(pieces);
        if (fullData) zipFiles[`Arvore_Completa_Montada_${desiredHeight}mm.stl`] = new Uint8Array(fullData);

        // 5. Guia de Instruções
        const readme = `========================================================
🎄 ARVORE DE NOMES DE FAMILIA 3D — FAMILY PRINT
========================================================
Altura Total: ${desiredHeight} mm (${(desiredHeight / 10).toFixed(1)} cm)

ARQUIVOS INCLUSOS NESTE PACOTE:
1. Plate_1_Verde_${desiredHeight}mm.stl   -> Nomes da Plate 1 (Verde)
2. Plate_2_Vermelho_${desiredHeight}mm.stl-> Nomes da Plate 2 (Vermelho)
3. Plate_3_Estrela_${desiredHeight}mm.stl -> Estrela do topo (Dourada)
4. Arvore_Completa_Montada_${desiredHeight}mm.stl -> Escultura completa montada

DICA BAMBU STUDIO / FATIADORES:
- Se preferir fatiar em mesas separadas, basta selecionar os 3 arquivos
  (Plate_1, Plate_2 e Plate_3) e arrastar juntos para dentro do Bambu Studio.
- O fatiador perguntara se deseja carregar como multiplos objetos:
  clique em SIM e ele colocara cada arquivo em sua respectiva mesa!

CONFIGURACOES DE IMPRESSAO RECOMENDADAS:
- Orientacao: As pecas ja estao deitadas perfeitamente para fatiamento plano.
- Suportes: NAO sao necessarios suportes! (Imprime 100% plano).
- Altura de Camada: 0.20 mm (ou 0.16 mm para melhor acabamento superficial).
- Paredes (Walls): 3 a 4 paredes.
- Preenchimento (Infill): 15% a 20% Gyroid ou Grid.
- Material sugerido: PLA (Verde Pinheiro, Vermelho Rubi e Ouro/Amarelo).
========================================================
`;
        zipFiles['INSTRUCOES_DE_IMPRESSAO.txt'] = fflate.strToU8(readme);

        const zipData = fflate.zipSync(zipFiles);
        this.downloadBlob(zipData, filename, 'application/zip');
    }

    getPlateSTLBuffer(pieces, plateNum) {
        const filtered = pieces.filter(p => p.plate === plateNum);
        if (filtered.length === 0) return null;

        const exportGroup = new THREE.Group();
        filtered.forEach(p => {
            const clone = p.group.clone(true);
            clone.position.set(p.platePos.x, p.platePos.y, 0);
            clone.rotation.set(0, 0, 0);
            exportGroup.add(clone);
        });
        exportGroup.updateMatrixWorld(true);
        return this.exporter.parse(exportGroup, { binary: true });
    }

    getAssembledSTLBuffer(pieces) {
        const exportGroup = new THREE.Group();
        pieces.forEach(p => {
            const clone = p.group.clone(true);
            clone.position.copy(p.assemblePos);
            clone.rotation.copy(p.assembleRot);
            exportGroup.add(clone);
        });
        exportGroup.updateMatrixWorld(true);
        return this.exporter.parse(exportGroup, { binary: true });
    }

    /**
     * Exporta as peças da Plate selecionada (1, 2 ou 3) em STL binário
     */
    exportPlate(pieces, plateNum, filename) {
        const stlResult = this.getPlateSTLBuffer(pieces, plateNum);
        if (!stlResult) {
            alert(`Nenhuma peça encontrada na Plate ${plateNum}!`);
            return;
        }
        const defaultName = filename || `arvore_familia_plate_${plateNum}.stl`;
        this.downloadBlob(stlResult, defaultName);
    }

    /**
     * Exporta todas as peças organizadas em uma única mesa (Plate Única)
     */
    exportSinglePlate(pieces, filename) {
        const exportGroup = new THREE.Group();
        pieces.forEach(p => {
            const clone = p.group.clone(true);
            clone.position.set(p.singlePlatePos.x, p.singlePlatePos.y, 0);
            clone.rotation.set(0, 0, 0);
            exportGroup.add(clone);
        });
        exportGroup.updateMatrixWorld(true);

        const stlResult = this.exporter.parse(exportGroup, { binary: true });
        const defaultName = filename || 'arvore_familia_todas_pecas_mesa_unica.stl';
        this.downloadBlob(stlResult, defaultName);
    }

    /**
     * Exporta o modelo completo montado em STL binário
     */
    exportAssembled(pieces, filename) {
        const stlResult = this.getAssembledSTLBuffer(pieces);
        const defaultName = filename || 'arvore_familia_modelo_completo_montado.stl';
        this.downloadBlob(stlResult, defaultName);
    }

    downloadBlob(data, filename, mimeType = 'application/octet-stream') {
        const blob = new Blob([data], { type: mimeType });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }
}
