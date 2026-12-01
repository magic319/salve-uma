/*
 * Verdade ou mentira — [tema, afirmação, é verdade?, explicação curta mostrada na revelação].
 * Um fato por linha. Para tirar um, é só apagar a linha.
 */
window.FATO_TEMAS = {
  animais: 'Animais',
  corpo: 'Corpo humano',
  historia: 'História',
  brasil: 'Brasil',
  ciencia: 'Ciência e espaço',
  comida: 'Comida',
  esporte: 'Esporte',
  mundo: 'Mundo',
  internet: 'Internet e games'
};

window.FATOS = [
  // animais
  ['animais', 'O polvo tem três corações.', true, 'Dois bombeiam sangue para as brânquias e um para o resto do corpo.'],
  ['animais', 'O avestruz enterra a cabeça na areia quando sente medo.', false, 'É mito. Ele se abaixa e encosta a cabeça no chão para se esconder ou virar os ovos.'],
  ['animais', 'O peixinho-dourado tem memória de só 3 segundos.', false, 'Estudos mostram que eles lembram de coisas por meses.'],
  ['animais', 'O flamingo já nasce cor-de-rosa.', false, 'Nasce cinza. A cor rosa vem da alimentação, com algas e pequenos crustáceos.'],
  ['animais', 'O coala dorme cerca de 20 horas por dia.', true, 'A dieta de eucalipto dá pouca energia, então ele passa quase o dia todo dormindo.'],
  ['animais', 'Morcegos são cegos.', false, 'Todos enxergam. Muitos também usam ecolocalização para caçar no escuro.'],
  ['animais', 'O camelo guarda água na corcova.', false, 'A corcova guarda gordura, que vira energia quando falta comida.'],
  ['animais', 'Os tubarões existem há mais tempo do que as árvores.', true, 'Tubarões têm uns 450 milhões de anos; as primeiras árvores, uns 385 milhões.'],
  ['animais', 'O bicho-preguiça desce da árvore mais ou menos uma vez por semana só para fazer cocô.', true, 'A digestão dele é tão lenta que ele só precisa ir ao "banheiro" uma vez por semana.'],
  ['animais', 'Por baixo do pelo branco, o urso-polar tem a pele preta.', true, 'A pele preta ajuda a absorver calor, e os pelos são, na verdade, transparentes.'],
  ['animais', 'Toda abelha morre depois de picar alguém.', false, 'Só as operárias da abelha-europeia morrem ao picar pele de mamífero. A rainha pode picar várias vezes, e os zangões nem têm ferrão.'],
  ['animais', 'Gatos não sentem o gosto doce.', true, 'Eles não têm o receptor de sabor doce funcionando.'],
  ['animais', 'O touro fica bravo por causa da cor vermelha.', false, 'Ele reage ao movimento da capa. Touros enxergam mal o vermelho.'],
  ['animais', 'Golfinhos dormem com metade do cérebro de cada vez.', true, 'Assim eles continuam subindo para respirar e de olho nos predadores.'],
  ['animais', 'A formiga consegue carregar várias vezes o próprio peso.', true, 'Dependendo da espécie, de 10 a 50 vezes o próprio peso.'],
  ['animais', 'Vacas têm "melhores amigas" e ficam mais estressadas quando são separadas delas.', true, 'Um estudo de 2013 mediu que o estresse cai quando elas estão com a parceira preferida.'],

  // corpo humano
  ['corpo', 'A gente usa só 10% do cérebro.', false, 'Exames mostram atividade em praticamente todo o cérebro ao longo do dia.'],
  ['corpo', 'O menor osso do corpo humano fica dentro do ouvido.', true, 'É o estribo, com uns 3 milímetros.'],
  ['corpo', 'Estalar os dedos causa artrite.', false, 'Os estudos não encontraram ligação. O barulho é de bolhas de gás na articulação.'],
  ['corpo', 'Bebês nascem com mais ossos do que os adultos têm.', true, 'Nascem com uns 300; vários se juntam com o tempo e o adulto fica com 206.'],
  ['corpo', 'Gêmeos idênticos têm a mesma impressão digital.', false, 'O DNA é quase igual, mas as digitais se formam de um jeito diferente no útero.'],
  ['corpo', 'O coração fica todo do lado esquerdo do peito.', false, 'Ele fica no meio do peito, só um pouco inclinado para a esquerda.'],
  ['corpo', 'Cabelo e unhas continuam crescendo depois da morte.', false, 'É a pele que seca e se retrai, dando essa impressão.'],
  ['corpo', 'A língua tem uma região para cada sabor: doce na ponta, amargo no fundo...', false, 'O "mapa da língua" é um mito. Toda a língua sente todos os sabores.'],
  ['corpo', 'O estômago troca o revestimento de dentro a cada poucos dias para não se digerir.', true, 'As células da parede do estômago se renovam a cada 3 a 5 dias.'],
  ['corpo', 'O corpo humano tem 10 vezes mais bactérias do que células.', false, 'Essa conta era antiga. As estimativas atuais falam em mais ou menos a mesma quantidade.'],
  ['corpo', 'É impossível espirrar de olhos abertos.', false, 'O reflexo fecha os olhos quase sempre, mas dá para espirrar de olho aberto.'],

  // história
  ['historia', 'A Cleópatra viveu mais perto da invenção do iPhone do que da construção da Grande Pirâmide.', true, 'A pirâmide é de uns 2560 a.C.; Cleópatra morreu em 30 a.C.; o iPhone é de 2007.'],
  ['historia', 'Napoleão era muito baixinho.', false, 'Tinha cerca de 1,69 m, normal para a época. A fama veio de confusão de medidas e de propaganda inglesa.'],
  ['historia', 'Os vikings usavam capacetes com chifres.', false, 'Nunca acharam um capacete viking com chifres. A imagem veio de figurinos de ópera do século 19.'],
  ['historia', 'Dá para ver a Muralha da China da Lua a olho nu.', false, 'Da Lua não dá para ver nenhuma construção humana. A muralha é comprida, mas é estreita.'],
  ['historia', 'O Brasil foi o último país das Américas a abolir a escravidão.', true, 'Foi em 1888, com a Lei Áurea.'],
  ['historia', 'A Universidade de Oxford é mais antiga do que o Império Asteca.', true, 'Oxford já tinha aulas em 1096; a capital asteca, Tenochtitlán, foi fundada em 1325.'],
  ['historia', 'Einstein ia mal em matemática na escola.', false, 'Ele era ótimo em matemática desde novo. O boato surgiu de uma confusão com as notas da escola suíça.'],
  ['historia', 'A guerra mais curta da história durou menos de uma hora.', true, 'A Guerra Anglo-Zanzibari, de 1896, durou cerca de 40 minutos.'],
  ['historia', 'Dom Pedro II foi o primeiro imperador do Brasil.', false, 'O primeiro foi Dom Pedro I, que proclamou a independência em 1822.'],
  ['historia', 'Os primeiros Jogos Olímpicos da era moderna foram em Atenas, em 1896.', true, 'Foram feitos na Grécia em homenagem aos jogos da Antiguidade.'],
  ['historia', 'Santos Dumont voou com o 14-Bis em Paris.', true, 'Foi em 1906, em frente a uma multidão no campo de Bagatelle.'],
  ['historia', 'Os Beatles, como banda, fizeram show no Brasil.', false, 'A banda nunca tocou aqui. Paul McCartney só veio depois, em carreira solo.'],

  // brasil
  ['brasil', 'Brasília foi inaugurada em 1960.', true, 'Foi construída em uns 4 anos, no governo de Juscelino Kubitschek.'],
  ['brasil', 'O Brasil faz fronteira com todos os países da América do Sul.', false, 'Só não faz com o Chile e o Equador.'],
  ['brasil', 'O Brasil é o maior produtor de café do mundo.', true, 'Há mais de 150 anos o Brasil lidera a produção mundial.'],
  ['brasil', 'Antes de Brasília, Salvador e o Rio de Janeiro já foram capitais do Brasil.', true, 'Salvador foi até 1763 e o Rio até 1960.'],
  ['brasil', 'O Rio Amazonas deságua no Oceano Pacífico.', false, 'Ele deságua no Oceano Atlântico, no Norte do Brasil.'],
  ['brasil', 'O Cristo Redentor foi eleito uma das sete maravilhas do mundo moderno.', true, 'Foi escolhido numa votação mundial em 2007.'],
  ['brasil', 'O Brasil tem mais de 200 milhões de habitantes.', true, 'O Censo de 2022 contou cerca de 203 milhões.'],
  ['brasil', 'O Pantanal fica só no Brasil.', false, 'Uma parte fica na Bolívia e no Paraguai.'],
  ['brasil', 'O Brasil tem 26 estados mais o Distrito Federal.', true, 'São 27 unidades da federação no total.'],
  ['brasil', 'O português é a língua oficial de mais de cinco países.', true, 'São nove, entre eles Portugal, Angola, Moçambique e Cabo Verde.'],
  ['brasil', 'O pão francês, do jeito que a gente conhece, foi criado no Brasil.', true, 'Foi inspirado no pão da França, mas a receita com casquinha e miolo macio é brasileira.'],

  // ciência e espaço
  ['ciencia', 'Em Vênus, um dia dura mais do que um ano.', true, 'Vênus gira tão devagar que uma volta nele mesmo demora mais do que uma volta no Sol.'],
  ['ciencia', 'Um raio nunca cai duas vezes no mesmo lugar.', false, 'Cai sim. Prédios altos são atingidos várias vezes por ano.'],
  ['ciencia', 'Em Marte, o pôr do sol é azulado.', true, 'A poeira fina de lá espalha mais a luz azul perto do Sol.'],
  ['ciencia', 'O diamante e o grafite do lápis são feitos do mesmo elemento.', true, 'Os dois são carbono puro. Só muda o jeito como os átomos estão arrumados.'],
  ['ciencia', 'A água sempre ferve a 100 °C, em qualquer lugar.', false, 'No alto das montanhas a pressão é menor e ela ferve antes. Em La Paz, a uns 88 °C.'],
  ['ciencia', 'O som não se propaga no espaço.', true, 'O som precisa de ar ou de outro meio para viajar, e o espaço é quase vazio.'],
  ['ciencia', 'A Lua tem um lado que fica sempre no escuro.', false, 'Tem um lado que a gente nunca vê daqui, mas ele recebe luz do Sol normalmente.'],
  ['ciencia', 'Plutão ainda é considerado um planeta.', false, 'Desde 2006 ele é um planeta anão.'],
  ['ciencia', 'A luz do Sol leva uns 8 minutos para chegar à Terra.', true, 'Se o Sol sumisse, a gente só perceberia uns 8 minutos depois.'],
  ['ciencia', 'O Everest é a montanha mais alta do mundo medindo da base até o topo.', false, 'Da base ao topo, o Mauna Kea, no Havaí, é maior. Boa parte dele fica debaixo do mar.'],
  ['ciencia', 'O vidro é um líquido que escorre bem devagar.', false, 'É um sólido. Vitrais antigos são mais grossos embaixo por causa do jeito como foram feitos.'],

  // comida
  ['comida', 'O mel não estraga se for bem guardado.', true, 'Já acharam mel comestível em tumbas do Egito com milhares de anos.'],
  ['comida', 'Para a botânica, o tomate é uma fruta.', true, 'Ele nasce da flor e tem sementes, então é fruto.'],
  ['comida', 'Para a botânica, a banana é uma baga, mas o morango não é.', true, 'O morango é um "falso fruto": as sementinhas por fora é que são os frutos.'],
  ['comida', 'Chocolate faz mal para cachorro.', true, 'Tem teobromina, que o organismo do cachorro não consegue eliminar direito.'],
  ['comida', 'Comer manga com leite faz mal.', false, 'É um mito da época da escravidão, para impedir que as pessoas escravizadas tomassem o leite.'],
  ['comida', 'O amendoim é uma castanha.', false, 'É uma leguminosa, parente do feijão e da ervilha.'],
  ['comida', 'O ketchup já foi vendido como remédio.', true, 'Nos Estados Unidos dos anos 1830, ketchup de tomate era vendido em pílulas.'],
  ['comida', 'A Coca-Cola, no começo, era verde.', false, 'Sempre foi marrom-escura, por causa do caramelo.'],
  ['comida', 'Comer cenoura faz enxergar no escuro.', false, 'A vitamina A ajuda a visão, mas a fama veio de uma propaganda inglesa na Segunda Guerra.'],

  // esporte
  ['esporte', 'O Brasil é o único país que jogou todas as Copas do Mundo.', true, 'A seleção nunca ficou de fora de uma Copa.'],
  ['esporte', 'O Pelé fez mais de mil gols na carreira.', true, 'O milésimo foi de pênalti, no Maracanã, em 1969.'],
  ['esporte', 'A primeira Copa do Mundo foi no Brasil.', false, 'Foi no Uruguai, em 1930, e o próprio Uruguai foi campeão.'],
  ['esporte', 'Um jogo oficial de futebol tem dois tempos de 50 minutos.', false, 'São dois tempos de 45 minutos, mais os acréscimos.'],
  ['esporte', 'O Ronaldo Fenômeno foi o artilheiro da Copa de 2002.', true, 'Fez 8 gols, dois deles na final contra a Alemanha.'],
  ['esporte', 'O Brasil nunca perdeu uma final de Copa do Mundo.', false, 'Perdeu a final de 1998 para a França, por 3 a 0.'],
  ['esporte', 'O Michael Phelps tem mais medalhas de ouro olímpicas do que muitos países.', true, 'São 23 ouros, mais do que a maioria dos países já ganhou na história.'],
  ['esporte', 'O Maracanã foi construído para a Copa de 1950.', true, 'Foi inaugurado naquele ano e recebeu a final, o famoso "Maracanaço".'],

  // mundo
  ['mundo', 'A Austrália é mais larga do que a Lua.', true, 'A Austrália tem uns 4.000 km de leste a oeste; a Lua tem uns 3.475 km de diâmetro.'],
  ['mundo', 'A Rússia tem mais área do que a superfície de Plutão.', true, 'A Rússia tem uns 17,1 milhões de km²; Plutão, uns 16,7 milhões.'],
  ['mundo', 'O Japão é uma ilha só.', false, 'São mais de 14 mil ilhas. As quatro principais são Honshu, Hokkaido, Kyushu e Shikoku.'],
  ['mundo', 'Praticamente não existem mosquitos na Islândia.', true, 'O clima de lá atrapalha o ciclo de vida deles.'],
  ['mundo', 'Existe um país inteiro dentro de uma cidade.', true, 'O Vaticano fica dentro de Roma.'],
  ['mundo', 'O inglês é a língua com mais falantes nativos do mundo.', false, 'É o mandarim. O inglês ganha quando se contam os que aprenderam como segunda língua.'],
  ['mundo', 'O Saara é o maior deserto do mundo.', false, 'Deserto é lugar com pouca chuva, e por isso a Antártida é o maior. O Saara é o maior deserto quente.'],
  ['mundo', 'A Torre Eiffel fica um pouco mais alta no verão.', true, 'O ferro dilata com o calor, e ela pode crescer uns 15 cm.'],
  ['mundo', 'O Canadá tem mais lagos do que todo o resto do mundo junto.', true, 'Mais da metade dos lagos do planeta fica lá.'],

  // internet e games
  ['internet', 'O Minecraft é o jogo mais vendido da história.', true, 'Já passou de 300 milhões de cópias vendidas.'],
  ['internet', 'O Mario já era encanador no primeiro jogo em que apareceu.', false, 'No Donkey Kong, de 1981, ele era carpinteiro.'],
  ['internet', 'O primeiro vídeo do YouTube foi gravado num zoológico.', true, '"Me at the zoo", de 2005, tem 19 segundos e mostra os elefantes.'],
  ['internet', 'O Pac-Man foi inspirado numa pizza sem uma fatia.', true, 'O criador, Toru Iwatani, contou que teve a ideia vendo uma pizza.'],
  ['internet', 'O emoji mais usado no mundo é o 😂.', true, 'Segundo o Unicode, é o mais usado há anos, seguido pelo ❤️.'],
  ['internet', 'O GTA V vendeu menos de 100 milhões de cópias.', false, 'Já passou de 200 milhões e é um dos jogos mais vendidos da história.'],
  ['internet', 'O Google se chama assim por causa de "googol", o número 1 seguido de 100 zeros.', true, 'A ideia era mostrar a quantidade enorme de informação que ele organizaria.']
];
