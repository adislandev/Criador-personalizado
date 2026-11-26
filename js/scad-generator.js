/**
 * scad-generator.js
 * Gera o código OpenSCAD (.scad) parametrizado de acordo com as opções do usuário
 */

export function generateScadCode(options) {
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

    const namesFormatted = names.map(n => `    "${options.uppercase ? n.toUpperCase() : n}"`).join(',\n');

    return `/*
  FAMILY PRINT — NOMES PERSONALIZADOS COM ESTRELA
  Gerado automaticamente pelo Personalizador 3D
  
  Tamanho Total Desejado: ${desiredHeight} mm (${(desiredHeight / 10).toFixed(1)} cm)
  Espessura Z: ${thickness} mm
*/

// ================================================================
// 1. NOMES PERSONALIZADOS
// ================================================================

nomes = [
${namesFormatted}
];

// ================================================================
// 2. TAMANHO FINAL DO PRODUTO (em mm)
// ================================================================

altura_total_desejada = ${desiredHeight};

// ================================================================
// 3. DIMENSÕES E GEOMETRIA
// ================================================================

altura_camada = ${thickness};                 // Espessura no eixo Z
largura_maxima = ${baseMaxWidth};
altura_nome = ${nominalLetterHeight};

fonte = "Liberation Sans:style=Bold";

altura_trilho = ${railHeight};
sobreposicao_trilho = ${railOverlap};
espaco_entre_placas = ${rowGap};

raio_estrela = ${starRadius};
espaco_estrela = ${starGap};

indice_com_trilho_superior = 0;

// ================================================================
// 4. CÁLCULOS AUTOMÁTICOS
// ================================================================

total = len(nomes);

altura_placa = altura_nome + 2 * (altura_trilho - sobreposicao_trilho);
passo_y = altura_placa + espaco_entre_placas;

altura_total_original =
    (total - 1) * passo_y
    + altura_nome / 2
    + (altura_trilho - sobreposicao_trilho)
    + espaco_estrela
    + 2 * raio_estrela
    + altura_placa / 2;

escala_xy = altura_total_desejada / altura_total_original;

function largura_da_linha(i) =
    largura_maxima * (0.38 + 0.62 * ((total == 1) ? 0.5 : (i + 1) / total));

function y_da_linha(i) =
    (total - 1 - i) * passo_y;

// ================================================================
// 5. MÓDULOS DE MODELAGEM
// ================================================================

module nome_3d(texto, largura_alvo) {
    linear_extrude(height = altura_camada)
        resize([largura_alvo, altura_nome, 0], auto = true)
            text(texto, font = fonte, halign = "center", valign = "center");
}

module estrela_3d(raio = 10, espessura = altura_camada) {
    linear_extrude(height = espessura)
        polygon(points = [
            for (i = [0 : 9])
                let(
                    r = (i % 2 == 0) ? raio : raio * 0.45,
                    ang = i * 36 - 90
                )
                [r * cos(ang), r * sin(ang)]
        ]);
}

module nome_com_trilhos(texto, largura, y, trilho_superior = true) {
    union() {
        translate([0, y, 0])
            nome_3d(texto, largura);

        // Trilho inferior
        translate([
            0,
            y - altura_nome / 2 - altura_trilho / 2 + sobreposicao_trilho,
            0
        ])
            linear_extrude(height = altura_camada)
                square([largura + 2, altura_trilho], center = true);

        // Trilho superior
        if (trilho_superior)
            translate([
                0,
                y + altura_nome / 2 + altura_trilho / 2 - sobreposicao_trilho,
                0
            ])
                linear_extrude(height = altura_camada)
                    square([largura + 2, altura_trilho], center = true);
    }
}

// ================================================================
// 6. MONTAGEM
// ================================================================

module modelo_completo() {
    for (i = [0 : total - 1])
        nome_com_trilhos(
            nomes[i],
            largura_da_linha(i),
            y_da_linha(i),
            i == indice_com_trilho_superior
        );

    // Estrela no topo
    translate([
        0,
        y_da_linha(0)
          + altura_nome / 2
          + (altura_trilho - sobreposicao_trilho)
          + espaco_estrela
          + raio_estrela,
        0
    ])
        estrela_3d(raio = raio_estrela, espessura = altura_camada);
}

// Renderização final com escala em X e Y mantendo espessura Z
scale([escala_xy, escala_xy, 1])
    modelo_completo();
`;
}
