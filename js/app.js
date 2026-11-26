/**
 * app.js
 * Ponto de entrada da aplicação, gerenciamento de estado e interface do usuário
 */

import * as THREE from 'three';
import { FontLoader } from 'three/addons/FontLoader.js';
import { TreeBuilder } from './tree-builder.js';
import { SceneManager } from './scene-manager.js';
import { STLExportHelper } from './stl-exporter-helper.js';
import { generateScadCode } from './scad-generator.js';

window.addEventListener('error', (e) => {
    fetch('/log?msg=' + encodeURIComponent(`ERROR: ${e.message} at ${e.filename}:${e.lineno}`));
});

window.addEventListener('unhandledrejection', (e) => {
    fetch('/log?msg=' + encodeURIComponent(`REJECTION: ${e.reason}`));
});

class App {
    constructor() {
        this.state = {
            names: ['BRUNO', 'YANNE', 'MANDI', 'Feliz Natal'],
            rowPlates: [1, 2, 1, 2],
            starPlate: 3,
            desiredHeight: 150,
            thickness: 8,
            plateSize: 256,
            uppercase: true,
            colorPlate1: '#1e7e34',
            colorPlate2: '#c82333',
            colorStar: '#ffb300',
            currentView: 'assemble'
        };

        this.treeBuilder = null;
        this.sceneManager = null;
        this.stlHelper = new STLExportHelper();
        this.currentPieces = [];

        this.init();
    }

    async init() {
        // 1. Inicializa o Gerenciador de Cena 3D
        const container = document.getElementById('canvas-container');
        this.sceneManager = new SceneManager(container);

        // 2. Carrega a Fonte 3D (Droid Sans Bold com suporte total a acentos e português)
        const fontLoader = new FontLoader();
        fontLoader.load('./vendor/droid_sans_bold.typeface.json', (font) => {
            this.treeBuilder = new TreeBuilder(font);
            this.setupUI();
            this.updateModel();
        }, undefined, (err) => {
            console.error('Erro ao carregar fonte:', err);
            // Fallback para Helvetiker se houver erro
            fontLoader.load('./vendor/helvetiker_bold.typeface.json', (fallbackFont) => {
                this.treeBuilder = new TreeBuilder(fallbackFont);
                this.setupUI();
                this.updateModel();
            });
        });
    }

    setupUI() {
        this.renderNamesList();

        // Botão Adicionar Nome
        document.getElementById('btn-add-name').addEventListener('click', () => {
            const nextPlate = this.state.names.length % 2 === 0 ? 1 : 2;
            this.state.names.push(`NOME ${this.state.names.length + 1}`);
            if (!this.state.rowPlates) this.state.rowPlates = [];
            this.state.rowPlates.push(nextPlate);
            this.renderNamesList();
            this.updateModel();
        });

        // Checkbox Maiúsculas
        const checkUpper = document.getElementById('check-uppercase');
        checkUpper.addEventListener('change', (e) => {
            this.state.uppercase = e.target.checked;
            this.updateModel();
        });

        // Presets de Tamanho (13cm, 15cm, 22cm)
        const presetBtns = document.querySelectorAll('.preset-btn');
        presetBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                presetBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const size = parseInt(btn.dataset.size, 10);
                this.state.desiredHeight = size;
                document.getElementById('slider-height').value = size;
                document.getElementById('label-height').textContent = `${size} mm (${(size / 10).toFixed(1)} cm)`;
                this.updateModel();
            });
        });

        // Slider Altura
        const sliderHeight = document.getElementById('slider-height');
        sliderHeight.addEventListener('input', (e) => {
            const val = parseInt(e.target.value, 10);
            this.state.desiredHeight = val;
            document.getElementById('label-height').textContent = `${val} mm (${(val / 10).toFixed(1)} cm)`;

            // Atualiza classe ativa dos botões preset
            presetBtns.forEach(b => {
                if (parseInt(b.dataset.size, 10) === val) b.classList.add('active');
                else b.classList.remove('active');
            });

            this.updateModel();
        });

        // Slider Espessura
        const sliderThickness = document.getElementById('slider-thickness');
        sliderThickness.addEventListener('input', (e) => {
            const val = parseInt(e.target.value, 10);
            this.state.thickness = val;
            document.getElementById('label-thickness').textContent = `${val.toFixed(1)} mm`;
            this.updateModel();
        });

        // Seletor de Mesa
        const selectPlateSize = document.getElementById('select-plate-size');
        selectPlateSize.addEventListener('change', (e) => {
            this.state.plateSize = parseInt(e.target.value, 10);
            this.updateModel();
        });

        // Color Pickers
        const colorP1 = document.getElementById('color-plate1');
        const colorP2 = document.getElementById('color-plate2');
        const colorStar = document.getElementById('color-star');

        const onColorChange = () => {
            this.state.colorPlate1 = colorP1.value;
            this.state.colorPlate2 = colorP2.value;
            this.state.colorStar = colorStar.value;
            this.updateMaterials();
        };

        colorP1.addEventListener('input', onColorChange);
        colorP2.addEventListener('input', onColorChange);
        colorStar.addEventListener('input', onColorChange);

        // View Tabs (Montado, Plate 1, Plate 2, Ambas, Única)
        const viewTabs = document.querySelectorAll('.view-tab');
        viewTabs.forEach(tab => {
            tab.addEventListener('click', () => {
                viewTabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                const view = tab.dataset.view;
                this.state.currentView = view;
                this.sceneManager.setViewMode(view, this.state.plateSize);
            });
        });

        // Controles de Câmera
        document.getElementById('btn-cam-reset').addEventListener('click', () => this.sceneManager.resetCamera());
        document.getElementById('btn-cam-top').addEventListener('click', () => this.sceneManager.setTopView());
        document.getElementById('btn-cam-front').addEventListener('click', () => this.sceneManager.setFrontView());

        // Botões de Exportação 3MF, ZIP e STL
        document.getElementById('btn-export-3mf').addEventListener('click', () => {
            this.stlHelper.export3MF(this.currentPieces, `arvore_familia_3_plates_${this.state.desiredHeight}mm.3mf`, this.state.plateSize, this.state);
        });

        document.getElementById('btn-export-zip').addEventListener('click', () => {
            this.stlHelper.exportZip(this.currentPieces, `arvore_familia_pacote_completo_${this.state.desiredHeight}mm.zip`, this.state.desiredHeight);
        });

        document.getElementById('btn-export-p1').addEventListener('click', () => {
            this.stlHelper.exportPlate(this.currentPieces, 1, `arvore_familia_plate_1_${this.state.desiredHeight}mm.stl`);
        });

        document.getElementById('btn-export-p2').addEventListener('click', () => {
            this.stlHelper.exportPlate(this.currentPieces, 2, `arvore_familia_plate_2_${this.state.desiredHeight}mm.stl`);
        });

        document.getElementById('btn-export-p3').addEventListener('click', () => {
            this.stlHelper.exportPlate(this.currentPieces, 3, `arvore_familia_plate_3_estrela_${this.state.desiredHeight}mm.stl`);
        });

        document.getElementById('btn-export-assembled').addEventListener('click', () => {
            this.stlHelper.exportAssembled(this.currentPieces, `arvore_familia_completa_${this.state.desiredHeight}mm.stl`);
        });

        // Modal OpenSCAD
        const modal = document.getElementById('scad-modal');
        const scadArea = document.getElementById('scad-code-area');

        document.getElementById('btn-open-scad-modal').addEventListener('click', () => {
            scadArea.value = generateScadCode(this.state);
            modal.classList.add('open');
        });

        document.getElementById('btn-close-scad-modal').addEventListener('click', () => {
            modal.classList.remove('open');
        });

        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.classList.remove('open');
        });

        document.getElementById('btn-copy-scad').addEventListener('click', () => {
            navigator.clipboard.writeText(scadArea.value);
            alert('Código OpenSCAD copiado para a área de transferência!');
        });

        document.getElementById('btn-download-scad').addEventListener('click', () => {
            const blob = new Blob([scadArea.value], { type: 'text/plain;charset=utf-8' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = `arvore_familia_${this.state.desiredHeight}mm.scad`;
            link.click();
            URL.revokeObjectURL(link.href);
        });
    }

    renderNamesList() {
        const container = document.getElementById('names-container');
        container.innerHTML = '';

        document.getElementById('names-count-badge').textContent = `${this.state.names.length} Nomes`;

        this.state.names.forEach((name, index) => {
            const row = document.createElement('div');
            row.className = 'name-row';

            // Tag da Plate correspondente
            if (!this.state.rowPlates) this.state.rowPlates = [];
            if (this.state.rowPlates[index] === undefined) {
                this.state.rowPlates[index] = index % 2 === 0 ? 1 : 2;
            }
            const plateNum = this.state.rowPlates[index];
            const plateClass = `p${plateNum}`;
            const plateText = `Pl. ${plateNum}`;

            row.innerHTML = `
                <div class="name-index-badge">${index + 1}</div>
                <input type="text" class="name-input" value="${name}" placeholder="Digite o nome..." data-index="${index}">
                <span class="plate-indicator-tag ${plateClass}" title="Clique para alternar a plate desta peça">${plateText}</span>
                <div class="row-actions">
                    <button type="button" class="btn-icon move-up" title="Mover para cima" data-index="${index}" ${index === 0 ? 'disabled style="opacity:0.2;"' : ''}>▲</button>
                    <button type="button" class="btn-icon move-down" title="Mover para baixo" data-index="${index}" ${index === this.state.names.length - 1 ? 'disabled style="opacity:0.2;"' : ''}>▼</button>
                    <button type="button" class="btn-icon delete" title="Remover" data-index="${index}" ${this.state.names.length <= 1 ? 'disabled style="opacity:0.2;"' : ''}>✕</button>
                </div>
            `;

            // Evento de clique para trocar a plate da peça individual
            const tag = row.querySelector('.plate-indicator-tag');
            tag.addEventListener('click', () => {
                this.state.rowPlates[index] = this.state.rowPlates[index] === 1 ? 2 : 1;
                this.renderNamesList();
                this.updateModel();
            });

            // Eventos do input
            const input = row.querySelector('.name-input');
            input.addEventListener('focus', () => row.classList.add('focus-within'));
            input.addEventListener('blur', () => row.classList.remove('focus-within'));
            input.addEventListener('input', (e) => {
                this.state.names[index] = e.target.value;
                this.debounceUpdateModel();
            });

            // Eventos das ações
            const btnUp = row.querySelector('.move-up');
            const btnDown = row.querySelector('.move-down');
            const btnDelete = row.querySelector('.delete');

            if (btnUp) {
                btnUp.addEventListener('click', () => {
                    if (index > 0) {
                        const tempN = this.state.names[index];
                        this.state.names[index] = this.state.names[index - 1];
                        this.state.names[index - 1] = tempN;
                        const tempP = this.state.rowPlates[index];
                        this.state.rowPlates[index] = this.state.rowPlates[index - 1];
                        this.state.rowPlates[index - 1] = tempP;
                        this.renderNamesList();
                        this.updateModel();
                    }
                });
            }

            if (btnDown) {
                btnDown.addEventListener('click', () => {
                    if (index < this.state.names.length - 1) {
                        const tempN = this.state.names[index];
                        this.state.names[index] = this.state.names[index + 1];
                        this.state.names[index + 1] = tempN;
                        const tempP = this.state.rowPlates[index];
                        this.state.rowPlates[index] = this.state.rowPlates[index + 1];
                        this.state.rowPlates[index + 1] = tempP;
                        this.renderNamesList();
                        this.updateModel();
                    }
                });
            }

            if (btnDelete) {
                btnDelete.addEventListener('click', () => {
                    if (this.state.names.length > 1) {
                        this.state.names.splice(index, 1);
                        this.state.rowPlates.splice(index, 1);
                        this.renderNamesList();
                        this.updateModel();
                    }
                });
            }

            container.appendChild(row);
        });
    }

    debounceUpdateModel() {
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
            this.updateModel();
        }, 150);
    }

    getMaterials() {
        return {
            plate1: new THREE.MeshStandardMaterial({
                color: new THREE.Color(this.state.colorPlate1),
                roughness: 0.35,
                metalness: 0.1
            }),
            plate2: new THREE.MeshStandardMaterial({
                color: new THREE.Color(this.state.colorPlate2),
                roughness: 0.35,
                metalness: 0.1
            }),
            star: new THREE.MeshStandardMaterial({
                color: new THREE.Color(this.state.colorStar),
                roughness: 0.25,
                metalness: 0.4
            })
        };
    }

    updateMaterials() {
        if (!this.currentPieces || this.currentPieces.length === 0) return;
        const mats = this.getMaterials();

        this.currentPieces.forEach(p => {
            let mat = mats.plate1;
            if (p.type === 'star') mat = mats.star;
            else if (p.plate === 2) mat = mats.plate2;

            p.group.traverse((obj) => {
                if (obj.isMesh) obj.material = mat;
            });
        });
    }

    updateModel() {
        if (!this.treeBuilder || !this.sceneManager) return;

        try {
            const materials = this.getMaterials();
            const buildResult = this.treeBuilder.buildTreePieces(this.state, materials);
            this.currentPieces = buildResult.pieces;

            // Atualiza a cena
            this.sceneManager.setPieces(this.currentPieces, this.state.plateSize);

            // Atualiza painel de métricas
            const { desiredHeight, thickness, finalWidth } = buildResult.metrics;
            document.getElementById('metric-h').textContent = `${(desiredHeight / 10).toFixed(1)} cm`;
            document.getElementById('metric-w').textContent = `${(finalWidth / 10).toFixed(1)} cm`;
            document.getElementById('metric-t').textContent = `${thickness.toFixed(1)} mm`;

            // Verifica se cabe na mesa de impressão
            const fitBadge = document.getElementById('plate-fit-status');
            const exceeds = finalWidth > this.state.plateSize;

            if (exceeds) {
                fitBadge.className = 'plate-status-badge warning';
                fitBadge.innerHTML = `<span>⚠️</span><span>A base (${(finalWidth / 10).toFixed(1)}cm) ultrapassa a mesa de ${this.state.plateSize}mm! Reduza a altura.</span>`;
            } else {
                fitBadge.className = 'plate-status-badge';
                fitBadge.innerHTML = `<span>✅</span><span>Todas as peças cabem com folga na mesa (${this.state.plateSize} × ${this.state.plateSize} mm)!</span>`;
            }
        } catch (err) {
            console.error('Erro em updateModel:', err);
        }
    }
}

// Inicializa a aplicação quando a página carregar
window.addEventListener('DOMContentLoaded', () => {
    window.familyApp = new App();
});
