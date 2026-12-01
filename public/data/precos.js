/*
 * Quanto custa? — cada item: { q: o que é, ref: de quando é o preço, v: valor, cur: moeda, scale: '' | 'milhões' | 'bilhões', emoji }.
 * Com scale, o chat responde na escala (ex.: "222" para 222 milhões).
 * Valores de referência públicos (preço de lançamento, valor anunciado da compra etc.). Revise antes de usar.
 */
window.PRECOS = [
  // games e celulares
  { emoji: '🎮', q: 'PlayStation 4 no lançamento no Brasil', ref: 'Preço oficial em 2013', v: 3999, cur: 'R$' },
  { emoji: '🎮', q: 'PlayStation 5 (com leitor de disco) no lançamento no Brasil', ref: 'Preço oficial em 2020', v: 4699, cur: 'R$' },
  { emoji: '🎮', q: 'Xbox One no lançamento no Brasil', ref: 'Preço oficial em 2013', v: 2199, cur: 'R$' },
  { emoji: '🎮', q: 'Nintendo Switch 2 no lançamento no Brasil', ref: 'Preço oficial em 2025', v: 4499, cur: 'R$' },
  { emoji: '📱', q: 'iPhone X (64 GB) no lançamento no Brasil', ref: 'Preço oficial em 2017', v: 6999, cur: 'R$' },
  { emoji: '📱', q: 'iPhone 15 Pro Max (256 GB) no lançamento no Brasil', ref: 'Preço oficial em 2023', v: 10999, cur: 'R$' },
  { emoji: '📱', q: 'O primeiro iPhone (4 GB) nos Estados Unidos', ref: 'Preço de lançamento em 2007', v: 499, cur: 'US$' },
  { emoji: '🕹️', q: 'PlayStation 1 nos Estados Unidos', ref: 'Preço de lançamento em 1995', v: 299, cur: 'US$' },
  { emoji: '🕹️', q: 'PlayStation 2 nos Estados Unidos', ref: 'Preço de lançamento em 2000', v: 299, cur: 'US$' },
  { emoji: '🕹️', q: 'PlayStation 3 (60 GB) nos Estados Unidos', ref: 'Preço de lançamento em 2006', v: 599, cur: 'US$' },
  { emoji: '🕹️', q: 'Nintendo Wii nos Estados Unidos', ref: 'Preço de lançamento em 2006', v: 249.99, cur: 'US$' },
  { emoji: '🕹️', q: 'Nintendo Switch nos Estados Unidos', ref: 'Preço de lançamento em 2017', v: 299.99, cur: 'US$' },
  { emoji: '👾', q: 'Game Boy nos Estados Unidos', ref: 'Preço de lançamento em 1989', v: 89.99, cur: 'US$' },

  // dia a dia no Brasil
  { emoji: '💵', q: 'Salário mínimo no Brasil', ref: 'Valor em 2025', v: 1518, cur: 'R$' },
  { emoji: '💵', q: 'Salário mínimo no Brasil', ref: 'Valor em 2010', v: 510, cur: 'R$' },
  { emoji: '💵', q: 'Salário mínimo no Brasil', ref: 'Valor em 2000', v: 151, cur: 'R$' },
  { emoji: '🚌', q: 'Passagem de ônibus em São Paulo que gerou os protestos de 2013', ref: 'Tarifa anunciada em 2013', v: 3.2, cur: 'R$' },
  { emoji: '🚇', q: 'Passagem do metrô de São Paulo', ref: 'Tarifa em 2025', v: 5.2, cur: 'R$' },
  { emoji: '🍀', q: 'Prêmio da Mega da Virada', ref: 'Sorteio de 2024', v: 635, cur: 'R$', scale: 'milhões' },

  // futebol
  { emoji: '⚽', q: 'Neymar, do Barcelona para o PSG', ref: 'Valor da transferência em 2017', v: 222, cur: '€', scale: 'milhões' },
  { emoji: '⚽', q: 'Mbappé, do Monaco para o PSG', ref: 'Valor da transferência em 2018', v: 180, cur: '€', scale: 'milhões' },
  { emoji: '⚽', q: 'Cristiano Ronaldo, do Real Madrid para a Juventus', ref: 'Valor da transferência em 2018', v: 100, cur: '€', scale: 'milhões' },
  { emoji: '⚽', q: 'Kaká, do Milan para o Real Madrid', ref: 'Valor da transferência em 2009', v: 65, cur: '€', scale: 'milhões' },
  { emoji: '⚽', q: 'Ronaldo Fenômeno, da Inter de Milão para o Real Madrid', ref: 'Valor da transferência em 2002', v: 45, cur: '€', scale: 'milhões' },
  { emoji: '⚽', q: 'Vinícius Jr., do Flamengo para o Real Madrid', ref: 'Valor da transferência, acertada em 2017', v: 45, cur: '€', scale: 'milhões' },
  { emoji: '⚽', q: 'Pogba, da Juventus para o Manchester United', ref: 'Valor da transferência em 2016', v: 105, cur: '€', scale: 'milhões' },
  { emoji: '⚽', q: 'Enzo Fernández, do Benfica para o Chelsea', ref: 'Valor da transferência em 2023', v: 121, cur: '€', scale: 'milhões' },
  { emoji: '🏆', q: 'Prêmio da FIFA para a seleção campeã da Copa', ref: 'Copa de 2022 (Argentina)', v: 42, cur: 'US$', scale: 'milhões' },

  // empresas, cinema e curiosidades
  { emoji: '📺', q: 'Comercial de 30 segundos no intervalo do Super Bowl', ref: 'Super Bowl de 2025', v: 8, cur: 'US$', scale: 'milhões' },
  { emoji: '⛏️', q: 'Quanto a Microsoft pagou pelo Minecraft (Mojang)', ref: 'Compra em 2014', v: 2.5, cur: 'US$', scale: 'bilhões' },
  { emoji: '📸', q: 'Quanto o Facebook pagou pelo Instagram', ref: 'Compra em 2012', v: 1, cur: 'US$', scale: 'bilhões' },
  { emoji: '💬', q: 'Quanto o Facebook pagou pelo WhatsApp', ref: 'Compra em 2014', v: 19, cur: 'US$', scale: 'bilhões' },
  { emoji: '▶️', q: 'Quanto o Google pagou pelo YouTube', ref: 'Compra em 2006', v: 1.65, cur: 'US$', scale: 'bilhões' },
  { emoji: '🐦', q: 'Quanto o Elon Musk pagou pelo Twitter', ref: 'Compra em 2022', v: 44, cur: 'US$', scale: 'bilhões' },
  { emoji: '🎮', q: 'Quanto a Microsoft pagou pela Activision Blizzard (dona do Call of Duty)', ref: 'Compra concluída em 2023', v: 69, cur: 'US$', scale: 'bilhões' },
  { emoji: '🖼️', q: 'Salvator Mundi, quadro do Leonardo da Vinci, o mais caro já leiloado', ref: 'Leilão em 2017', v: 450, cur: 'US$', scale: 'milhões' },
  { emoji: '🚢', q: 'Orçamento do filme Titanic', ref: 'Filme de 1997', v: 200, cur: 'US$', scale: 'milhões' },
  { emoji: '🍕', q: 'Quantos bitcoins um programador pagou em 2 pizzas (a primeira compra com bitcoin)', ref: 'Maio de 2010', v: 10000, cur: 'BTC' }
];
