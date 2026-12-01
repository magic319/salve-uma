/*
 * "Quem disse isso?" — [tema, frase, quem disse, [outros nomes que valem], de onde é (aparece na revelação)].
 * Para personagens, o nome do filme/série/desenho também vale como resposta.
 * Uma frase por linha; para tirar, é só apagar.
 */
window.FRASE_TEMAS = { pessoas: 'Pessoas e livros', filmes: 'Filmes e séries', desenhos: 'Desenhos e animes', tv: 'TV, esporte e Chaves', musica: 'Música' };

window.FRASES = [
  // pessoas e livros
  ['pessoas', 'Penso, logo existo.', 'René Descartes', ['Descartes'], 'Filósofo francês, em 1637.'],
  ['pessoas', 'Vim, vi, venci.', 'Júlio César', ['Julio Cesar', 'Cesar'], 'Depois de uma vitória rápida, em 47 a.C.'],
  ['pessoas', 'Independência ou morte!', 'Dom Pedro I', ['Pedro I', 'D. Pedro I', 'Pedro primeiro'], 'Às margens do Ipiranga, em 7 de setembro de 1822.'],
  ['pessoas', 'Eu tenho um sonho.', 'Martin Luther King', ['Luther King', 'MLK'], 'Discurso em Washington, em 1963.'],
  ['pessoas', 'É um pequeno passo para o homem, mas um salto gigante para a humanidade.', 'Neil Armstrong', ['Armstrong'], 'Ao pisar na Lua, em 1969.'],
  ['pessoas', 'Só sei que nada sei.', 'Sócrates', ['Socrates'], 'Filósofo grego (a frase é atribuída a ele por Platão).'],
  ['pessoas', 'Tudo vale a pena se a alma não é pequena.', 'Fernando Pessoa', ['Pessoa'], 'Poema "Mar Português".'],
  ['pessoas', 'Ser ou não ser, eis a questão.', 'Hamlet', ['Shakespeare', 'William Shakespeare'], 'Peça "Hamlet", de Shakespeare.'],
  ['pessoas', 'Ai, que preguiça!', 'Macunaíma', ['Macunaima', 'Mario de Andrade'], 'Livro "Macunaíma", de Mário de Andrade.'],
  ['pessoas', 'A imaginação é mais importante que o conhecimento.', 'Albert Einstein', ['Einstein'], 'Numa entrevista de 1929.'],
  ['pessoas', 'Eureka!', 'Arquimedes', [], 'Ao descobrir, no banho, como medir o volume de um objeto.'],
  ['pessoas', 'Dai-me uma alavanca e um ponto de apoio, e eu moverei o mundo.', 'Arquimedes', [], 'Frase atribuída a ele sobre o princípio da alavanca.'],
  ['pessoas', 'Elementar, meu caro Watson.', 'Sherlock Holmes', ['Sherlock'], 'O detetive dos livros e filmes.'],

  // filmes e séries
  ['filmes', 'Não. Eu sou seu pai.', 'Darth Vader', ['Vader', 'Star Wars'], 'Star Wars: O Império Contra-Ataca (1980).'],
  ['filmes', 'Hasta la vista, baby.', 'Exterminador do Futuro', ['O Exterminador do Futuro', 'Exterminador', 'Terminator', 'Schwarzenegger', 'Arnold Schwarzenegger'], 'O Exterminador do Futuro 2 (1991).'],
  ['filmes', 'Eu vejo gente morta.', 'Cole', ['O Sexto Sentido', 'Sexto Sentido'], 'O Sexto Sentido (1999).'],
  ['filmes', 'Meu precioso.', 'Gollum', ['Smeagol', 'Senhor dos Aneis', 'O Senhor dos Aneis'], 'O Senhor dos Anéis.'],
  ['filmes', 'Você não passará!', 'Gandalf', ['Senhor dos Aneis', 'O Senhor dos Aneis'], 'O Senhor dos Anéis: A Sociedade do Anel (2001).'],
  ['filmes', 'Com grandes poderes vêm grandes responsabilidades.', 'Tio Ben', ['Ben Parker', 'Homem-Aranha', 'Homem Aranha'], 'Homem-Aranha.'],
  ['filmes', 'Eu sou inevitável.', 'Thanos', ['Vingadores'], 'Vingadores: Ultimato (2019).'],
  ['filmes', 'Eu sou o Homem de Ferro.', 'Tony Stark', ['Homem de Ferro', 'Iron Man'], 'Homem de Ferro (2008) e Vingadores: Ultimato (2019).'],
  ['filmes', 'Eu sou Groot.', 'Groot', ['Guardioes da Galaxia'], 'Guardiões da Galáxia.'],
  ['filmes', 'Wakanda para sempre!', 'Pantera Negra', ['TChalla', 'T Challa', 'Black Panther'], 'Pantera Negra (2018).'],
  ['filmes', 'A vida é como uma caixa de chocolates: você nunca sabe o que vai encontrar.', 'Forrest Gump', ['Forrest'], 'Forrest Gump (1994).'],
  ['filmes', 'Que a sorte esteja sempre a seu favor.', 'Effie Trinket', ['Effie', 'Jogos Vorazes'], 'Jogos Vorazes.'],
  ['filmes', 'Bazinga!', 'Sheldon Cooper', ['Sheldon', 'The Big Bang Theory', 'Big Bang Theory', 'Big Bang'], 'The Big Bang Theory.'],
  ['filmes', 'O inverno está chegando.', 'Ned Stark', ['Ned', 'Game of Thrones'], 'Game of Thrones.'],
  ['filmes', 'Diga o meu nome.', 'Walter White', ['Heisenberg', 'Breaking Bad'], 'Breaking Bad.'],
  ['filmes', 'Houston, temos um problema.', 'Apollo 13', ['Jim Lovell', 'Tom Hanks'], 'Filme Apollo 13 (1995).'],
  ['filmes', 'Por que tão sério?', 'Coringa', ['Joker', 'Batman', 'O Cavaleiro das Trevas', 'Cavaleiro das Trevas'], 'Batman: O Cavaleiro das Trevas (2008).'],
  ['filmes', 'Eu sou o Batman.', 'Batman', ['Bruce Wayne'], 'Os filmes do Batman.'],

  // desenhos e animes
  ['desenhos', 'Ao infinito e além!', 'Buzz Lightyear', ['Buzz', 'Toy Story'], 'Toy Story.'],
  ['desenhos', 'Hakuna Matata!', 'Timão e Pumba', ['Timao', 'Pumba', 'O Rei Leao', 'Rei Leao'], 'O Rei Leão (1994).'],
  ['desenhos', 'Continue a nadar.', 'Dory', ['Procurando Nemo', 'Procurando Dory'], 'Procurando Nemo (2003).'],
  ['desenhos', 'Ohana quer dizer família.', 'Lilo', ['Stitch', 'Lilo e Stitch', 'Lilo & Stitch'], 'Lilo & Stitch (2002).'],
  ['desenhos', 'Isso é tudo, pessoal!', 'Gaguinho', ['Porky', 'Looney Tunes'], 'Fim dos desenhos dos Looney Tunes.'],
  ['desenhos', 'O que é que há, velhinho?', 'Pernalonga', ['Bugs Bunny', 'Looney Tunes'], 'Looney Tunes.'],
  ['desenhos', 'Eu acho que vi um gatinho!', 'Piu-Piu', ['Piu Piu', 'Tweety', 'Looney Tunes'], 'Looney Tunes.'],
  ['desenhos', 'Yabba dabba doo!', 'Fred Flintstone', ['Fred', 'Os Flintstones', 'Flintstones'], 'Os Flintstones.'],
  ['desenhos', 'D\'oh!', 'Homer Simpson', ['Homer', 'Os Simpsons', 'Simpsons'], 'Os Simpsons.'],
  ['desenhos', 'Cowabunga!', 'Michelangelo', ['Tartarugas Ninja'], 'Tartarugas Ninja.'],
  ['desenhos', 'Para o alto e avante!', 'Superman', ['Super-Homem', 'Super Homem'], 'Superman.'],
  ['desenhos', 'Pikachu, eu escolho você!', 'Ash', ['Ash Ketchum', 'Pokemon'], 'Pokémon.'],
  ['desenhos', 'Kamehameha!', 'Goku', ['Dragon Ball'], 'Dragon Ball.'],
  ['desenhos', 'Eu vou ser o Rei dos Piratas!', 'Luffy', ['Monkey D. Luffy', 'One Piece'], 'One Piece.'],

  // TV, esporte e Chaves
  ['tv', 'Foi sem querer querendo.', 'Chaves', ['El Chavo'], 'Chaves.'],
  ['tv', 'Ninguém tem paciência comigo.', 'Chaves', ['El Chavo'], 'Chaves.'],
  ['tv', 'Vamos, tesouro, não se misture com essa gentalha!', 'Dona Florinda', ['Florinda', 'Chaves'], 'Chaves.'],
  ['tv', 'Não contavam com minha astúcia!', 'Chapolin Colorado', ['Chapolin'], 'Chapolin.'],
  ['tv', 'Sigam-me os bons!', 'Chapolin Colorado', ['Chapolin'], 'Chapolin.'],
  ['tv', 'Senta lá, Cláudia!', 'Faustão', ['Fausto Silva', 'Faustao'], 'Domingão do Faustão.'],
  ['tv', 'Ô loco, meu!', 'Faustão', ['Fausto Silva', 'Faustao'], 'Domingão do Faustão.'],
  ['tv', 'Quem quer dinheiro?', 'Silvio Santos', ['Silvio', 'SS'], 'Programa Silvio Santos.'],
  ['tv', 'Beijinho, beijinho, tchau, tchau!', 'Xuxa', ['Xuxa Meneghel'], 'Xou da Xuxa.'],
  ['tv', 'É tetra! É tetra!', 'Galvão Bueno', ['Galvao', 'Galvao Bueno'], 'Na final da Copa de 1994.'],
  ['tv', 'Haja coração!', 'Galvão Bueno', ['Galvao', 'Galvao Bueno'], 'Narrações de jogos emocionantes.'],
  ['tv', 'Pode isso, Arnaldo?', 'Galvão Bueno', ['Galvao', 'Galvao Bueno'], 'Perguntando ao comentarista de arbitragem.'],
  ['tv', 'A regra é clara.', 'Arnaldo César Coelho', ['Arnaldo', 'Arnaldo Cesar Coelho'], 'Comentarista de arbitragem da Globo.'],
  ['tv', 'Que deselegante!', 'Sandra Annenberg', ['Sandra'], 'No Jornal Hoje.'],
  ['tv', 'Vocês vão ter que me engolir!', 'Zagallo', ['Mario Zagallo'], 'Depois do título da Copa América de 1997.'],

  // música (o chat diz quem canta)
  ['musica', 'Nossa, nossa, assim você me mata... ai, se eu te pego!', 'Michel Teló', ['Michel Telo', 'Telo'], 'Ai Se Eu Te Pego (2011).'],
  ['musica', 'Que tiro foi esse?', 'Jojo Todynho', ['Jojo Maronttinni', 'Jojo'], 'Que Tiro Foi Esse (2017).'],
  ['musica', 'Tá tranquilo, tá favorável.', 'MC Bin Laden', ['Bin Laden'], 'Tá Tranquilo, Tá Favorável (2015).'],
  ['musica', 'Prepara, que agora é hora do show das poderosas.', 'Anitta', [], 'Show das Poderosas (2013).'],
  ['musica', 'Eu quero tchu, eu quero tcha.', 'João Lucas e Marcelo', ['Joao Lucas e Marcelo', 'Joao Lucas'], 'Eu Quero Tchu, Eu Quero Tcha (2012).'],
  ['musica', 'Bum bum tam tam.', 'MC Fioti', ['Fioti'], 'Bum Bum Tam Tam (2017).'],
  ['musica', 'Olha que coisa mais linda, mais cheia de graça.', 'Tom Jobim', ['Vinicius de Moraes', 'Joao Gilberto'], 'Garota de Ipanema.'],
  ['musica', 'E nessa loucura de dizer que não te quero...', 'Chitãozinho e Xororó', ['Chitaozinho e Xororo', 'Chitaozinho', 'Xororo'], 'Evidências (1990).'],
  ['musica', 'Pense em mim, chore por mim...', 'Leandro e Leonardo', ['Leonardo', 'Leandro'], 'Pense em Mim (1990).'],
  ['musica', 'Never gonna give you up, never gonna let you down.', 'Rick Astley', ['Astley'], 'Never Gonna Give You Up (1987).'],
  ['musica', 'Is this the real life? Is this just fantasy?', 'Queen', ['Freddie Mercury'], 'Bohemian Rhapsody (1975).'],
  ['musica', 'Hello from the other side...', 'Adele', [], 'Hello (2015).'],
  ['musica', 'Baby, baby, baby, oh!', 'Justin Bieber', ['Bieber'], 'Baby (2010).'],
  ['musica', 'Oops!... I did it again.', 'Britney Spears', ['Britney'], 'Oops!... I Did It Again (2000).'],
  ['musica', 'Des-pa-cito...', 'Luis Fonsi', ['Fonsi', 'Daddy Yankee'], 'Despacito (2017).'],
  ['musica', 'Oppa Gangnam Style!', 'PSY', [], 'Gangnam Style (2012).'],
  ['musica', 'Billie Jean is not my lover.', 'Michael Jackson', ['Jackson'], 'Billie Jean (1983).'],
  ['musica', 'Aserehe ra de re...', 'Rouge', [], 'Ragatanga (2002).']
];
