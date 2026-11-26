# 🎄 Family Print 3D — Árvore de Nomes Personalizada

Aplicação web local com visualizador 3D em **Three.js** para criação, personalização e exportação de árvores de Natal com nomes de família para impressão 3D (FDM).

Inspirada no modelo paramétrico do MakerWorld, porém **muito mais simples, direta e com campos individuais para cada nome**, sem necessidade de separar por asteriscos ou editar códigos complexos.

---

## ✨ Funcionalidades Principais

1. **Campos Individuais de Nomes (Sem asteriscos `*`)**:
   - Cada nome fica em seu próprio campo de texto.
   - Adicione quantos nomes quiser com um clique (`+ Adicionar Nome`).
   - Reordene a sequência (subir/descer) ou remova qualquer nome facilmente.
   - Opção para converter automaticamente para MAIÚSCULAS (ideal para impressão 3D).

2. **Tamanhos Comerciais Padrão em 1 Clique**:
   - **13 cm (130 mm)** — Modelo Pequeno
   - **15 cm (150 mm)** — Modelo Padrão Comercial
   - **22 cm (220 mm)** — Modelo Grande de Destaque
   - Slider para qualquer **Altura Personalizada** (de 80 mm até 280 mm).
   - Ajuste de **Espessura Z** (padrão 8.0 mm, ajustável de 4 a 15 mm para ficar em pé com firmeza).
   - **Cálculo em Tempo Real**: Mostra altura total, largura da base e espessura exatas em centímetros e milímetros.

3. **Visualização e Separação em Plates (Mesas de Impressão)**:
   - **🎄 Montado (Assemble View)**: Visualiza a árvore completa em pé como decoração final.
   - **🖨️ Plate 1 (Verde + Estrela)**: Peças deitadas na mesa 1 nas posições prontas para fatiamento sem suportes.
   - **🖨️ Plate 2 (Vermelho)**: Peças deitadas na mesa 2 prontas para fatiamento.
   - **📑 Ambas as Plates**: Visualiza as duas mesas de impressão lado a lado simultaneamente.
   - **📦 Mesa Única**: Todas as peças organizadas juntas em uma única mesa para impressoras com bico único ou trocas manuais.
   - **Verificação de Mesa**: Selecione o tamanho da sua impressora (Bambu 256x256, Ender 220x220, A1 Mini 180x180, Prusa 250x210) e o sistema avisa se as peças cabem com folga!

4. **Exportação STL Direta e Otimizada**:
   - 📥 **Baixar STL — Plate 1** (gera o arquivo binário pronto para arrastar para o Bambu Studio / OrcaSlicer / Cura).
   - 📥 **Baixar STL — Plate 2**.
   - 📥 **Baixar STL — Modelo Montado Completo**.
   - 📥 **Baixar STL — Todas em 1 Mesa Só**.
   - 📜 **Código OpenSCAD (.scad)**: Gere e baixe o código `.scad` atualizado a qualquer momento.

---

## 🚀 Como Executar

### Opção 1: Clique Duplo (Windows)
Basta dar dois cliques no arquivo:
```cmd
iniciar.bat
```
Ele iniciará o servidor local e abrirá seu navegador automaticamente em `http://localhost:8080`.

### Opção 2: Via Terminal / Prompt de Comando
```cmd
python server.py
```

---

## 📂 Estrutura dos Arquivos

```
family-tree-3d/
│
├── index.html                   # Interface gráfica da aplicação
├── iniciar.bat                  # Executável de 1 clique para Windows
├── server.py                    # Servidor local HTTP em Python
├── README.md                    # Documentação do projeto
│
├── css/
│   └── style.css                # Estilo moderno com tema escuro (Bambu Studio / MakerWorld)
│
├── js/
│   ├── app.js                   # Lógica principal, estado e conexão com a interface
│   ├── tree-builder.js          # Matemática e geração 3D dos nomes, trilhos e estrela
│   ├── scene-manager.js         # Cena Three.js, iluminação, sombras e mesas de impressão
│   ├── stl-exporter-helper.js   # Exportador STL binário de alta performance
│   └── scad-generator.js        # Gerador do código OpenSCAD parametrizado
│
└── vendor/                      # Bibliotecas 100% locais e offline
    ├── three.module.js          # Three.js r160
    ├── OrbitControls.js         # Controle de rotação 3D, zoom e pan
    ├── FontLoader.js            # Carregador de tipografia 3D
    ├── TextGeometry.js          # Extrusor de texto 3D
    ├── STLExporter.js           # Exportador STL nativo
    └── droid_sans_bold.typeface.json  # Fonte em negrito com suporte a acentos (Ç, Ã, É, etc.)
```
