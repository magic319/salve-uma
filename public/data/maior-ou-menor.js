/*
 * Maior ou menor: dados que só este jogo usa (os outros vêm de precos.js, brasileirao.js e da lista de músicas).
 *
 * VALOR_JOGADORES: valor de mercado no Transfermarkt, em milhões de euros. É estimativa do site, não preço de
 * venda, e muda a cada atualização (atualize esta lista de tempos em tempos).
 *   [nome, clube, valor, de quando é o valor]
 * Fontes: ranking mundial divulgado em out./nov. 2026 (top 10) e o top 10 do Brasileirão de 22/10/2026.
 *
 * POPULACAO: estimativa da ONU para 2024, em milhões de habitantes (arredondada). O jogo só junta países
 * com diferença de pelo menos 15%, então o arredondamento não muda a resposta.
 *   [código do país (bandeira em /flags), nome, milhões]
 */
window.VALOR_JOGADORES = [
  ['Lamine Yamal', 'Barcelona', 220, 'nov. 2026'],
  ['Erling Haaland', 'Manchester City', 220, 'nov. 2026'],
  ['Kylian Mbappé', 'Real Madrid', 200, 'nov. 2026'],
  ['Michael Olise', 'Bayern de Munique', 180, 'nov. 2026'],
  ['Jude Bellingham', 'Real Madrid', 160, 'nov. 2026'],
  ['Pedri', 'Barcelona', 150, 'nov. 2026'],
  ['João Neves', 'PSG', 140, 'nov. 2026'],
  ['Kvaratskhelia', 'PSG', 140, 'nov. 2026'],
  ['Vitinha', 'PSG', 140, 'nov. 2026'],
  ['Vinícius Júnior', 'Real Madrid', 130, 'nov. 2026'],
  ['Vitor Roque', 'Palmeiras', 38, 'out. 2026'],
  ['Danilo', 'Botafogo', 32, 'out. 2026'],
  ['Flaco López', 'Palmeiras', 30, 'out. 2026'],
  ['Lucas Paquetá', 'Flamengo', 27, 'out. 2026'],
  ['Breno Bidon', 'Corinthians', 25, 'out. 2026'],
  ['Kaio Jorge', 'Cruzeiro', 25, 'out. 2026'],
  ['Yuri Alberto', 'Corinthians', 23, 'out. 2026'],
  ['Pedro', 'Flamengo', 22, 'out. 2026'],
  ['Kevin Viveros', 'Athletico', 20, 'out. 2026'],
  ['Samuel Lino', 'Flamengo', 20, 'out. 2026'],
  ['Arthur Dias', 'Athletico', 15, 'out. 2026'],
  ['Andrés Gómez', 'Vasco', 15, 'out. 2026'],
  ['Evertton Araújo', 'Flamengo', 14, 'out. 2026'],
  ['Gabriel Bontempo', 'Santos', 12, 'out. 2026'],
  ['Otávio', 'Cruzeiro', 10, 'out. 2026'],
  ['Paulinho', 'Palmeiras', 9, 'mai. 2026'],
  ['Neymar', 'Santos', 8, 'mai. 2026']
];

window.POPULACAO = [
  ['in', 'Índia', 1451], ['cn', 'China', 1419], ['us', 'Estados Unidos', 345], ['id', 'Indonésia', 283],
  ['pk', 'Paquistão', 251], ['ng', 'Nigéria', 232], ['br', 'Brasil', 212], ['bd', 'Bangladesh', 173],
  ['ru', 'Rússia', 144], ['et', 'Etiópia', 132], ['mx', 'México', 131], ['jp', 'Japão', 124],
  ['eg', 'Egito', 116], ['ph', 'Filipinas', 116], ['cd', 'República Democrática do Congo', 109], ['vn', 'Vietnã', 101],
  ['ir', 'Irã', 91], ['tr', 'Turquia', 87], ['de', 'Alemanha', 84], ['th', 'Tailândia', 72],
  ['gb', 'Reino Unido', 69], ['tz', 'Tanzânia', 69], ['fr', 'França', 66], ['za', 'África do Sul', 64],
  ['it', 'Itália', 59], ['ke', 'Quênia', 56], ['co', 'Colômbia', 53], ['kr', 'Coreia do Sul', 52],
  ['es', 'Espanha', 48], ['dz', 'Argélia', 47], ['ar', 'Argentina', 45], ['iq', 'Iraque', 46],
  ['ca', 'Canadá', 40], ['ua', 'Ucrânia', 38], ['ma', 'Marrocos', 38], ['pl', 'Polônia', 38],
  ['ao', 'Angola', 37], ['my', 'Malásia', 35], ['pe', 'Peru', 34], ['gh', 'Gana', 34],
  ['sa', 'Arábia Saudita', 33], ['ci', 'Costa do Marfim', 32], ['cm', 'Camarões', 29], ['ve', 'Venezuela', 28],
  ['au', 'Austrália', 27], ['kp', 'Coreia do Norte', 26], ['cl', 'Chile', 20], ['ro', 'Romênia', 19],
  ['sn', 'Senegal', 18.5], ['nl', 'Holanda', 18], ['ec', 'Equador', 18], ['bo', 'Bolívia', 12.4],
  ['be', 'Bélgica', 11.8], ['ht', 'Haiti', 11.8], ['cu', 'Cuba', 11], ['ae', 'Emirados Árabes Unidos', 11],
  ['se', 'Suécia', 10.6], ['pt', 'Portugal', 10.4], ['gr', 'Grécia', 10.2], ['hu', 'Hungria', 9.7],
  ['il', 'Israel', 9.4], ['at', 'Áustria', 9.1], ['ch', 'Suíça', 8.9], ['py', 'Paraguai', 6.9],
  ['rs', 'Sérvia', 6.6], ['dk', 'Dinamarca', 6], ['sg', 'Singapura', 6], ['fi', 'Finlândia', 5.6],
  ['no', 'Noruega', 5.6], ['ie', 'Irlanda', 5.3], ['nz', 'Nova Zelândia', 5.2], ['cr', 'Costa Rica', 5.1],
  ['pa', 'Panamá', 4.5], ['hr', 'Croácia', 3.9], ['uy', 'Uruguai', 3.4], ['qa', 'Catar', 3.1],
  ['jm', 'Jamaica', 2.8], ['is', 'Islândia', 0.39]
];
