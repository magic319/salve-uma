/*
 * Salve Uma — dados e regras do jogo.
 * Este arquivo roda no navegador (window.Game) e no servidor (require).
 *
 * COMO EDITAR A LISTA: uma música por linha, no formato
 *   ano|origem|gênero|artista|título
 * origem: b = Brasil, g = gringa
 * gêneros BR:     sert, funk, pag, mpb, rocknac, rapnac, popbr
 * gêneros gringa: pop, rock, hip, ele, lat
 * K-pop:         origem k, gênero kpop (categoria própria, fora do Brasil x Gringa)
 * Um ano só vira rodada quando tem pelo menos 2 músicas na categoria. O jogo começa em 1980.
 * Cada ano do Brasil tem 10 músicas escolhidas a dedo. "Todo o Brasil" mostra as 10;
 * "Brasil x Gringa" mostra 5 delas contra 5 gringas. Sempre as mesmas para todo mundo.
 */
(function (root) {
  const SONGS_RAW = `
1980|b|rocknac|Rita Lee|Lança Perfume
1980|b|rocknac|Raul Seixas|Aluga-se
1980|b|mpb|Toquinho|Aquarela
1980|b|mpb|Djavan|Meu Bem Querer
1980|b|pag|Clara Nunes|Morena de Angola
1980|b|rocknac|Rita Lee|Mania de Você
1980|b|mpb|Zé Ramalho|Admirável Gado Novo
1980|b|mpb|Roberto Carlos|Cama e Mesa
1980|b|mpb|Ivan Lins|Novo Tempo
1980|b|mpb|Alceu Valença|Coração Bobo
1981|b|sert|Almir Rogério|Fuscão Preto
1981|b|rocknac|Rita Lee|Mutante
1981|b|rocknac|Rita Lee|Baila Comigo
1981|b|mpb|Gal Costa|Meu Bem, Meu Mal
1981|b|mpb|Gilberto Gil|Palco
1981|b|mpb|Ney Matogrosso|Homem com H
1981|b|pag|Almir Guineto|Mordomia
1981|b|popbr|Roupa Nova|Clarear
1981|b|mpb|Caetano Veloso|Lua e Estrela
1981|b|mpb|Roberto Carlos|Emoções
1982|b|mpb|Alceu Valença|Morena Tropicana
1982|b|rocknac|Rita Lee|Banho de Espuma
1982|b|popbr|Dalto|Muito Estranho
1982|b|mpb|Djavan|Samurai
1982|b|rocknac|Blitz|Você Não Soube Me Amar
1982|b|mpb|Elba Ramalho|Bate Coração
1982|b|popbr|Lulu Santos|Tempos Modernos
1982|b|popbr|Biafra|Leão Ferido
1982|b|mpb|Gal Costa|Festa do Interior
1982|b|mpb|Simone|Alma
1983|b|popbr|Ritchie|Menina Veneno
1983|b|mpb|Alceu Valença|Anunciação
1983|b|popbr|Lulu Santos|Como uma Onda
1983|b|mpb|Milton Nascimento|Coração de Estudante
1983|b|popbr|Roupa Nova|Anjo
1983|b|mpb|Tim Maia|Descobridor dos Sete Mares
1983|b|rocknac|Raul Seixas|O Carimbador Maluco
1983|b|mpb|Tim Maia|Me Dê Motivo
1983|b|rocknac|Gang 90 & As Absurdettes|Nosso Louco Amor
1983|b|pag|Fundo de Quintal|Canto de Rainha
1984|b|rocknac|Titãs|Sonífera Ilha
1984|b|rocknac|Kid Abelha|Como Eu Quero
1984|b|mpb|Djavan|Lilás
1984|b|rocknac|Ultraje a Rigor|Inútil
1984|b|rocknac|Barão Vermelho|Bete Balanço
1984|b|rocknac|Os Paralamas do Sucesso|Meu Erro
1984|b|mpb|Djavan|Esquinas
1984|b|pag|Agepê|Deixa Eu Te Amar
1984|b|rocknac|Os Paralamas do Sucesso|Óculos
1984|b|popbr|Lulu Santos|Certas Coisas
1985|b|popbr|Roupa Nova|Dona
1985|b|mpb|Gal Costa & Tim Maia|Um Dia de Domingo
1985|b|popbr|Roupa Nova|Whisky a Go-Go
1985|b|rocknac|Cazuza|Exagerado
1985|b|rocknac|Legião Urbana|Será
1985|b|rocknac|Legião Urbana|Ainda É Cedo
1985|b|popbr|Tunai|Sintonia
1985|b|rocknac|RPM|Olhar 43
1985|b|rocknac|Metrô|Beat Acelerado
1985|b|rocknac|RPM|Louras Geladas
1986|b|rocknac|Legião Urbana|Tempo Perdido
1986|b|rocknac|RPM|Rádio Pirata
1986|b|rocknac|Titãs|Polícia
1986|b|rocknac|Engenheiros do Hawaii|Toda Forma de Poder
1986|b|sert|Roberta Miranda|A Majestade, o Sabiá
1986|b|rocknac|Os Paralamas do Sucesso|Alagados
1986|b|rocknac|Rita Lee|Pega Rapaz
1986|b|rocknac|Legião Urbana|Quase Sem Querer
1986|b|popbr|Lulu Santos|Um Certo Alguém
1986|b|mpb|Sandra de Sá|Joga Fora
1987|b|rocknac|Cazuza|Brasil
1987|b|rocknac|Legião Urbana|Que País É Este
1987|b|popbr|Lulu Santos|Toda Forma de Amor
1987|b|rocknac|Biquini Cavadão|Tédio
1987|b|mpb|Roberto Carlos|Amigo
1987|b|rocknac|Os Paralamas do Sucesso|Lanterna dos Afogados
1987|b|rocknac|Legião Urbana|Faroeste Caboclo
1987|b|popbr|Marina Lima|Virgem
1987|b|popbr|Roupa Nova|A Paz
1987|b|rocknac|RPM|A Cruz e a Espada
1988|b|rocknac|Cazuza|Faz Parte do Meu Show
1988|b|rocknac|Cazuza|Ideologia
1988|b|popbr|Xuxa|Ilariê
1988|b|popbr|Lulu Santos|A Cura
1988|b|popbr|Yahoo|Mordida de Amor
1988|b|rocknac|Titãs|Marvin (Patches)
1988|b|mpb|Gal Costa|Brasil
1988|b|popbr|Placa Luminosa|Mais uma Vez
1988|b|rocknac|Os Paralamas do Sucesso|O Beco
1988|b|popbr|Ed Motta|Vamos Dançar
1989|b|mpb|Marisa Monte|Bem Que Se Quis
1989|b|mpb|Djavan|Oceano
1989|b|mpb|Tim Maia|Paixão Antiga
1989|b|sert|Leandro & Leonardo|Entre Tapas e Beijos
1989|b|popbr|Beto Barbosa|Adocica
1989|b|rocknac|Legião Urbana|Pais e Filhos
1989|b|rocknac|Cazuza|Burguesia
1989|b|sert|Wando|Deus Te Proteja de Mim
1989|b|pag|Zeca Pagodinho|Boêmio Feliz
1989|b|rocknac|Titãs|Flores
1990|b|sert|Chitãozinho & Xororó|Evidências
1990|b|sert|Leandro & Leonardo|Pense em Mim
1990|b|popbr|Kaoma|Lambada
1990|b|popbr|Xuxa|Lua de Cristal
1990|b|rocknac|Cássia Eller|Por Enquanto
1990|b|popbr|Sidney Magal|Me Chama Que Eu Vou
1990|b|popbr|Roupa Nova|Amo em Silêncio
1990|b|popbr|José Augusto|Aguenta Coração
1990|b|popbr|Banda Mel|Prefixo de Verão
1990|b|rocknac|Barão Vermelho|O Poeta Está Vivo
1991|b|rocknac|Legião Urbana|Teatro dos Vampiros
1991|b|sert|Zezé Di Camargo & Luciano|É o Amor
1991|b|mpb|Marisa Monte|Beija Eu
1991|b|pag|Raça Negra|Quero Ver Você Chorar
1991|b|sert|Leandro & Leonardo|Não Aprendi a Dizer Adeus
1991|b|pag|Fundo de Quintal|Lucidez
1991|b|rocknac|Os Paralamas do Sucesso|Tendo a Lua
1991|b|sert|Chitãozinho & Xororó|Página de Amigos
1991|b|mpb|Armandinho & Moraes Moreira|Chame Gente
1991|b|popbr|Fábio Jr.|Lua
1992|b|mpb|Djavan|Se...
1992|b|mpb|Adriana Calcanhotto|Esquadros
1992|b|popbr|Fernanda Abreu|Rio 40 Graus
1992|b|popbr|Daniela Mercury|O Canto da Cidade
1992|b|pag|Raça Negra|Cheia de Manias
1992|b|pag|Raça Negra|Cigana
1992|b|mpb|Alceu Valença|La Belle de Jour
1992|b|mpb|Marisa Monte|Ainda Lembro
1992|b|rocknac|Os Paralamas do Sucesso|Sábado
1992|b|rapnac|Gabriel o Pensador|Tô Feliz (Matei o Presidente)
1993|b|mpb|Chico Buarque|Paratodos
1993|b|rocknac|Legião Urbana|Giz
1993|b|rocknac|Legião Urbana|Perfeição
1993|b|rapnac|Gabriel o Pensador|Lôraburra
1993|b|mpb|Tim Maia|Essa Tal Felicidade
1993|b|pag|Só Pra Contrariar|Domingo
1993|b|popbr|Sandy & Junior|Tô Ligado em Você
1993|b|mpb|Chico Buarque|Futuros Amantes
1993|b|sert|Zezé Di Camargo & Luciano|Faz Mais uma Vez Comigo
1993|b|popbr|Cidade Negra|Onde Você Mora?
1994|b|rocknac|Cássia Eller|Malandragem
1994|b|rocknac|Cássia Eller|E.C.T.
1994|b|rocknac|Chico Science & Nação Zumbi|Da Lama ao Caos
1994|b|rocknac|Skank|Te Ver
1994|b|pag|Raça Negra|Te Quero Comigo
1994|b|funk|Cidinho & Doca|Rap da Felicidade
1994|b|popbr|Latino|Só Você
1994|b|rapnac|Sistema Negro|Cada Um por Si
1994|b|mpb|Gilberto Gil|Esotérico
1994|b|rocknac|Cássia Eller|1º de Julho
1995|b|rocknac|Mamonas Assassinas|Vira-Vira
1995|b|rocknac|Mamonas Assassinas|Pelados em Santos
1995|b|funk|William & Duda|Rap do Borel
1995|b|pag|Martinho da Vila|Devagar, Devagarinho
1995|b|rocknac|Raimundos|Eu Quero Ver o Oco
1995|b|pag|Raça Negra|É Tarde Demais
1995|b|pag|Zeca Pagodinho|Samba pras Moças
1995|b|mpb|Zélia Duncan|Catedral
1995|b|pag|Companhia do Pagode|Na Boquinha da Garrafa
1995|b|rapnac|Gabriel o Pensador|Pega Ladrão
1996|b|rocknac|Skank|Garota Nacional
1996|b|funk|MC Marcinho|Garota Nota 100
1996|b|pag|É o Tchan|Dança do Bumbum
1996|b|popbr|Sandy & Junior|Dig-Dig-Joy
1996|b|sert|João Paulo & Daniel|Estou Apaixonado
1996|b|rocknac|O Rappa|A Feira
1996|b|funk|MC Júnior & MC Leonardo|Endereço dos Bailes
1996|b|mpb|Carlinhos Brown|A Namorada
1996|b|popbr|Banda Eva|Beleza Rara
1996|b|popbr|Daniela Mercury|À Primeira Vista
1997|b|funk|Claudinho & Buchecha|Tempos Modernos
1997|b|rapnac|Racionais MC's|Diário de um Detento
1997|b|rapnac|Gabriel o Pensador|Cachimbo da Paz
1997|b|funk|Claudinho & Buchecha|Quero Te Encontrar
1997|b|rocknac|Skank|É uma Partida de Futebol
1997|b|rocknac|Raimundos|Andar na Pedra
1997|b|pag|Art Popular|Agamamou
1997|b|popbr|Fernanda Abreu|Um Amor, Um Lugar
1997|b|rapnac|Racionais MC's|Capítulo 4, Versículo 3
1997|b|popbr|Banda Eva|Eva
1998|b|rapnac|Marcelo D2|1967
1998|b|funk|Claudinho & Buchecha|Só Love
1998|b|funk|MC Marcinho|Glamurosa
1998|b|rocknac|Jota Quest|Fácil
1998|b|rocknac|Skank|Resposta
1998|b|rocknac|Os Paralamas do Sucesso|Ela Disse Adeus
1998|b|pag|Só Pra Contrariar|Quando É Amor
1998|b|sert|Daniel|Declaração de Amor
1998|b|popbr|Fat Family|Jeito Sexy
1998|b|popbr|Cidade Negra|Realidade Virtual
1999|b|rocknac|Los Hermanos|Anna Júlia
1999|b|rocknac|Raimundos|Mulher de Fases
1999|b|pag|Solweto|Farol das Estrelas
1999|b|rocknac|Charlie Brown Jr.|Zóio de Lula
1999|b|pag|Os Morenos|Mina de Fé
1999|b|rocknac|Barão Vermelho|Por Você
1999|b|pag|Exaltasamba|Me Apaixonei pela Pessoa Errada
1999|b|sert|Daniel|Pra Falar a Verdade
1999|b|popbr|Maurício Manieri|Bem Querer
1999|b|rapnac|Gabriel o Pensador|Cachorrada
2000|b|rapnac|Sabotage|Um Bom Lugar
2000|b|funk|MC Beth|Dança da Motinha
2000|b|funk|Jonathan Costa|Nova Geração
2000|b|mpb|Marisa Monte|Amor I Love You
2000|b|rocknac|Capital Inicial|Tudo Que Vai
2000|b|pag|Harmonia do Samba|Vem Neném
2000|b|pag|Só Pra Contrariar|Você Virou Saudade
2000|b|mpb|Adriana Calcanhotto|Devolva-me
2000|b|rocknac|Nando Reis|Relicário
2000|b|sert|Leonardo|Deixaria Tudo
2001|b|popbr|Kelly Key|Cachorrinho
2001|b|funk|Bonde do Tigrão|O Baile Todo
2001|b|funk|Bonde do Tigrão|Cerol na Mão
2001|b|rapnac|Racionais MC's|A Vida É Desafio
2001|b|rocknac|Charlie Brown Jr.|Lugar ao Sol
2001|b|mpb|Ana Carolina|Quem de Nós Dois
2001|b|sert|Bruno & Marrone|Dormi na Praça
2001|b|pag|Os Travessos|Vou Te Procurar
2001|b|rocknac|Skank|Acima do Sol
2001|b|rocknac|Frejat|Amor pra Recomeçar
2002|b|funk|Claudinho & Buchecha|Fico Assim Sem Você
2002|b|rapnac|Racionais MC's|Da Ponte pra Cá
2002|b|rapnac|Racionais MC's|Jesus Chorou
2002|b|rapnac|Racionais MC's|Negro Drama
2002|b|rocknac|Titãs|Epitáfio
2002|b|pag|Zeca Pagodinho|Deixa a Vida Me Levar
2002|b|pag|Grupo Revelação|Grades do Coração
2002|b|popbr|Rouge|Ragatanga
2002|b|mpb|Tribalistas|Já Sei Namorar
2002|b|rocknac|Capital Inicial|À Sua Maneira
2003|b|funk|Bola de Fogo|Atoladinha
2003|b|rocknac|Skank|Dois Rios
2003|b|rocknac|CPM 22|Dias Atrás
2003|b|rocknac|Jota Quest|Só Hoje
2003|b|pag|Só Pra Contrariar|Minha Fantasia
2003|b|rocknac|Pitty|Equalize
2003|b|rocknac|Charlie Brown Jr.|Só por uma Noite
2003|b|sert|Bruno & Marrone|Ligação Urbana
2003|b|popbr|Babado Novo|Cai Fora
2003|b|rapnac|Marcelo D2|A Maldição do Samba
2004|b|funk|Tati Quebra Barraco|Dako é Bom
2004|b|popbr|Latino|Festa no Apê
2004|b|rocknac|Skank|Vou Deixar
2004|b|rocknac|Titãs|Enquanto Houver Sol
2004|b|pag|Grupo Revelação|Talvez
2004|b|rapnac|Helião & Negra Li|Exército do Rap
2004|b|rocknac|Pitty|Teto de Vidro
2004|b|sert|Leonardo|Fantasias
2004|b|rocknac|LS Jack|Amanhã Não Se Sabe
2004|b|popbr|Felipe Dylon|Musa do Verão
2005|b|rocknac|CPM 22|Um Minuto para o Fim do Mundo
2005|b|rocknac|Skank|Vamos Fugir
2005|b|mpb|Ana Carolina & Seu Jorge|É Isso Aí
2005|b|rocknac|NX Zero|Além de Mim
2005|b|popbr|Ivete Sangalo|Céu da Boca
2005|b|sert|Zezé Di Camargo & Luciano|Fui Eu
2005|b|sert|Bruno & Marrone|Choram as Rosas
2005|b|rocknac|Pitty|Memórias
2005|b|popbr|Kelly Key|Barbie Girl
2005|b|pag|Grupo Revelação|Compasso do Amor
2006|b|funk|Mr. Catra|Adultério
2006|b|popbr|Edu Ribeiro|Me Namora
2006|b|funk|MC Leozinho|Ela Só Pensa em Beijar
2006|b|popbr|Perlla|Tremendo Vacilão
2006|b|rocknac|Jota Quest|O Sol
2006|b|rapnac|Negra Li|Você Vai Estar na Minha
2006|b|pag|Sorriso Maroto|Ainda Gosto de Você
2006|b|pag|Grupo Revelação|Deixa Acontecer
2006|b|sert|Bruno & Marrone|Por Te Amar Demais
2006|b|popbr|Wanessa Camargo|Não Resisto a Nós Dois
2007|b|rocknac|NX Zero|Razões e Emoções
2007|b|mpb|Seu Jorge|Mina do Condomínio
2007|b|pag|Exaltasamba|Livre pra Voar
2007|b|mpb|Seu Jorge|Burguesinha
2007|b|sert|César Menotti & Fabiano|Leilão
2007|b|rocknac|Pitty|Na Sua Estante
2007|b|funk|MC Créu|Dança do Créu
2007|b|rocknac|Tihuana|Tropa de Elite
2007|b|mpb|Ana Carolina|Rosas
2007|b|pag|Sorriso Maroto|Não Tem Perdão
2008|b|sert|Victor & Leo|Borboletas
2008|b|rocknac|Skank|Ainda Gosto Dela
2008|b|popbr|Latino|Selinho na Boca
2008|b|rocknac|CPM 22|Nossa Música
2008|b|pag|Alexandre Pires|Pode Chorar
2008|b|funk|Mc Buiu|Aquecimento das Panteras
2008|b|pag|Grupo Revelação|Aventureiro
2008|b|rapnac|Marcelo D2|Desabafo
2008|b|pag|Pixote|Insegurança
2008|b|pag|Belo|Pra Ver o Sol Brilhar
2009|b|funk|Os Hawaianos|É o Pente
2009|b|sert|Luan Santana|Meteoro
2009|b|sert|João Bosco & Vinícius|Chora, Me Liga
2009|b|rocknac|Skank|Sutilmente
2009|b|pag|Exaltasamba|Abandonado
2009|b|rocknac|NX Zero|Cartas pra Você
2009|b|rapnac|Filipe Ret|Asfalto do Catete
2009|b|funk|Valesca Popozuda|Bebida Que Pisca
2009|b|pag|Sorriso Maroto|E Agora Nós?
2009|b|popbr|Wanessa|Não Me Leve a Mal
2010|b|pag|Exaltasamba|Tá Vendo Aquela Lua
2010|b|sert|Luan Santana|Você Não Sabe o Que É Amor
2010|b|sert|Michel Teló|Fugidinha
2010|b|rocknac|Charlie Brown Jr.|Só os Loucos Sabem
2010|b|sert|Paula Fernandes|Pássaro de Fogo
2010|b|popbr|Parangolé|Rebolation
2010|b|funk|Avassaladores|Sou Foda
2010|b|rapnac|Emicida|Triunfo
2010|b|sert|Jorge & Mateus|Amo Noite e Dia
2010|b|sert|Paula Fernandes|Pra Você
2011|b|sert|Michel Teló|Ai Se Eu Te Pego
2011|b|sert|Gusttavo Lima|Balada (Tchê Tcherere Tchê Tchê)
2011|b|sert|Luan Santana|Amar Não É Pecado
2011|b|sert|Luan Santana|Um Beijo
2011|b|popbr|Leva Noiz|Liga da Justiça
2011|b|pag|Reginho|Minha Mulher Não Deixa Não
2011|b|rocknac|Restart|Pra Você Lembrar
2011|b|rapnac|Criolo|Não Existe Amor em SP
2011|b|pag|Exaltasamba|Viver Sem Ti
2011|b|funk|MC Guimê|Tá Patrão
2012|b|sert|Munhoz & Mariano|Camaro Amarelo
2012|b|sert|João Lucas & Marcelo|Eu Quero Tchu, Eu Quero Tchá
2012|b|sert|Gusttavo Lima|Gatinha Assanhada
2012|b|pag|Sorriso Maroto|Assim Você Mata o Papai
2012|b|pag|Thiaguinho|Sou o Cara pra Você
2012|b|popbr|Gaby Amarantos|Ex Mai Love
2012|b|funk|MC Guimê|Plaquê de 100
2012|b|funk|Naldo|Amor de Chocolate
2012|b|popbr|Anitta|Menina Má
2012|b|pag|Thiaguinho|Ousadia e Alegria
2013|b|popbr|Anitta|Show das Poderosas
2013|b|popbr|Anitta|Não Para
2013|b|popbr|Pollo|Vagalumes
2013|b|sert|Luan Santana|Te Esperando
2013|b|sert|Cristiano Araújo|Caso Indefinido
2013|b|funk|Valesca Popozuda|Beijinho no Ombro
2013|b|funk|MC Federado e os Leleks|Passinho do Volante (Ah Lelek Lek Lek)
2013|b|pag|Péricles|Depois da Briga
2013|b|popbr|Ivete Sangalo|Dançando
2013|b|pag|Péricles|Se Eu Largar o Freio
2014|b|funk|MC Guimê|País do Futebol
2014|b|sert|Luan Santana|Cê Topa
2014|b|sert|Marcos & Belutti|Domingo de Manhã
2014|b|funk|Ludmilla|Hoje
2014|b|pag|Thiaguinho|Caraca, Muleke!
2014|b|sert|Gusttavo Lima|Fui Fiel
2014|b|popbr|Anitta|Ritmo Perfeito
2014|b|funk|Ludmilla|Te Ensinei Certin
2014|b|popbr|Psirico|Lepo Lepo
2014|b|sert|Cristiano Araújo|Cê Que Sabe
2015|b|sert|Luan Santana|Escreve Aí
2015|b|sert|Henrique & Diego|Suíte 14
2015|b|sert|Marcos & Belutti|Aquele 1%
2015|b|funk|MC João|Baile de Favela
2015|b|popbr|Anitta|Bang
2015|b|mpb|Tiago Iorc|Amei Te Ver
2015|b|popbr|Banda Vingadora|Paredão Metralhadora
2015|b|sert|Henrique & Juliano feat. Marília Mendonça|Impasse
2015|b|sert|Matheus & Kauan|A Rosa e o Beija-Flor
2015|b|sert|Wesley Safadão|Camarote
2016|b|sert|Marília Mendonça|Infiel
2016|b|sert|Naiara Azevedo|50 Reais
2016|b|funk|Dennis DJ feat. MC Nandinho & MC Nego Bam|Malandramente
2016|b|funk|MC G15|Deu Onda
2016|b|mpb|Ana Vilela|Trem-Bala
2016|b|sert|Henrique & Juliano feat. Marília Mendonça|Flor e o Beija-Flor
2016|b|sert|Jorge & Mateus|Sosseguei
2016|b|funk|MC Zaac & Jerry|Bumbum Granada
2016|b|funk|MC Zaac & Jerry Smith|Vai Embrazando
2016|b|pag|Thiaguinho|Cancun
2017|b|sert|Henrique & Juliano|Vidinha de Balada
2017|b|sert|Marília Mendonça|Amante Não Tem Lar
2017|b|popbr|Anitta|Paradinha
2017|b|popbr|Pabllo Vittar|K.O.
2017|b|funk|Nego do Borel|Você Partiu Meu Coração
2017|b|funk|MC Kevinho|Olha a Explosão
2017|b|popbr|Iza|Pesadão
2017|b|pag|Thiaguinho|Fotos Antigas
2017|b|pag|Sorriso Maroto|Indiferença
2017|b|rapnac|Pineapple StormTv|Poesia Acústica #2: Sobre Nós
2018|b|sert|Gusttavo Lima|Apelido Carinhoso
2018|b|sert|Zé Neto & Cristiano|Largado às Traças
2018|b|sert|Thiago Brava|Dona Maria
2018|b|funk|MC L da Vinte & MC Gury|Parado no Bailão
2018|b|sert|Felipe Araújo|Atrasadinha
2018|b|sert|Gabriel Diniz|Jenifer
2018|b|popbr|Vitor Kley|O Sol
2018|b|rapnac|Djonga|Junho de 94
2018|b|rapnac|Recayd Mob|Plaqtudum
2018|b|rapnac|Baco Exu do Blues|Me Desculpa Jay Z
2019|b|sert|Luan Santana|Quando a Bad Bater
2019|b|sert|Marília Mendonça|Todo Mundo Vai Sofrer
2019|b|funk|Dadá Boladão feat. Tati Zaqui & OIK|Surtada
2019|b|funk|Pedro Sampaio|Sentadão
2019|b|rapnac|Matuê|Kenny G
2019|b|rapnac|Djonga|Leal
2019|b|rapnac|Pineapple StormTv|Poesia Acústica #6: Era Uma Vez
2019|b|funk|Kevin o Chris|Ela É do Tipo
2019|b|pag|Dilsinho|Onze e Pouquinho
2019|b|sert|Gusttavo Lima|Cem Mil
2020|b|sert|Gustavo Mioto|Com ou Sem Mim
2020|b|sert|Barões da Pisadinha|Recairei
2020|b|sert|Jonas Esticado|Investe em Mim
2020|b|funk|MC Niack|Oh Juliana
2020|b|rapnac|Orochi|Amor de Fim de Noite
2020|b|rapnac|Matuê|Máquina do Tempo
2020|b|pag|Grupo Menos É Mais|Melhor Eu Ir / Ligando os Fatos / Sonho de Amor / Deixa Eu Te Querer
2020|b|sert|João Gomes|Dengo
2020|b|rapnac|Teto|M4
2020|b|sert|Barões da Pisadinha|Tá Rocheda
2021|b|sert|Luan Santana|Morena
2021|b|sert|Zé Neto & Cristiano|Alô Ambev
2021|b|sert|Tierry|Hackearam-me
2021|b|rapnac|L7nnon|Freio da Blazer
2021|b|popbr|Gloria Groove|Bonekinha
2021|b|popbr|Gloria Groove|A Queda
2021|b|rapnac|Matuê|Sem Dó
2021|b|sert|Matheus Fernandes|Baby Me Atende
2021|b|sert|Gustavo Mioto|Despedida de Casal
2021|b|sert|Israel & Rodolffo|Batom de Cereja
2022|b|funk|Pedro Sampaio|Dançarina
2022|b|funk|Wiu & MC Ryan SP|Felina
2022|b|rapnac|Teto|Fim de Semana no Rio
2022|b|popbr|Jão|Idiota
2022|b|popbr|Gloria Groove|Vermelho
2022|b|popbr|Luísa Sonza|Cachorrinhas
2022|b|funk|MC Hariel|O Fim É Triste
2022|b|sert|Hugo & Guilherme feat. Marília Mendonça|Mal Feito
2022|b|funk|MC Paiva|Casei com a Putaria
2022|b|sert|Matheus Fernandes|Balanço da Rede
2023|b|sert|Simone Mendes|Erro Gostoso
2023|b|sert|Zé Neto & Cristiano|Oi Balde
2023|b|funk|Dennis DJ & MC Kevin o Chris|Tá OK
2023|b|funk|Bibi Babydoll & DJ Brunin XM|Automotivo Bibi Fogosa
2023|b|rapnac|Veigh|Novo Balanço
2023|b|rapnac|Matuê feat. Rich the Kid|Conexões de Máfia
2023|b|rapnac|Vulgo FK|2023
2023|b|pag|Sorriso Maroto|Segredos
2023|b|popbr|Luísa Sonza|Chico
2023|b|rapnac|Marcos Baroni|Melhor Dia 11: Ilusão com Autoestima
2024|b|sert|Manu & Simone Mendes|Daqui Pra Sempre
2024|b|sert|Lauana Prado|Escrito nas Estrelas
2024|b|sert|Simone Mendes|Dois Tristes
2024|b|funk|MC IG|Let's Go 4
2024|b|funk|MC PH|Os Menino Tá com Pacote
2024|b|rapnac|Matuê|Crack com Mussilon
2024|b|pag|Ferrugem|Me Bloqueia
2024|b|popbr|Pabllo Vittar|São Amores
2024|b|sert|Grelo|Só Fé
2024|b|sert|J. Eskine|Resenha do Arrocha
2025|b|sert|Simone Mendes|Me Ama ou Me Larga
2025|b|funk|Major RD|Só Rock 3
2025|b|pag|Grupo Menos É Mais & Simone Mendes|P do Pecado
2025|b|pag|Grupo Menos É Mais|Coração Partido
2025|b|rapnac|Kayblack|Discreto
2025|b|rapnac|BK|Cacos de Vidro
2025|b|sert|Ana Castela|Olha Onde Eu Tô
2025|b|sert|Matheus & Kauan|Ilusão de Ótica
2025|b|funk|DG & Batidão Stronda|Mãe Solteira
2025|b|pag|Vitinho Imperador|Eu Me Apaixonei
1980|g|pop|Olivia Newton-John|Magic
1980|g|pop|Christopher Cross|Sailing
1980|g|pop|ABBA|The Winner Takes It All
1980|g|pop|Lipps Inc.|Funkytown
1980|g|pop|Irene Cara|Fame
1980|g|pop|Barbra Streisand|Woman in Love
1980|g|pop|ABBA|Super Trouper
1980|g|pop|Diana Ross|Upside Down
1981|g|pop|Kim Carnes|Bette Davis Eyes
1981|g|pop|Olivia Newton-John|Physical
1981|g|pop|Sheena Easton|Morning Train (Nine to Five)
1981|g|pop|Soft Cell|Tainted Love
1981|g|pop|The Human League|Don't You Want Me
1981|g|pop|ABBA|One of Us
1981|g|pop|Christopher Cross|Arthur's Theme (Best That You Can Do)
1981|g|pop|Diana Ross & Lionel Richie|Endless Love
1982|g|pop|Daryl Hall & John Oates|Maneater
1982|g|pop|Paul McCartney & Stevie Wonder|Ebony and Ivory
1982|g|pop|Dexys Midnight Runners|Come On Eileen
1982|g|pop|Toni Basil|Mickey
1982|g|pop|Joe Cocker & Jennifer Warnes|Up Where We Belong
1982|g|pop|Culture Club|Do You Really Want to Hurt Me
1982|g|pop|Duran Duran|Hungry Like the Wolf
1982|g|pop|Laura Branigan|Gloria
1983|g|pop|Michael Jackson|Billie Jean
1983|g|pop|Irene Cara|Flashdance... What a Feeling
1983|g|pop|Culture Club|Karma Chameleon
1983|g|pop|Bonnie Tyler|Total Eclipse of the Heart
1983|g|pop|Madonna|Holiday
1983|g|pop|Eurythmics|Sweet Dreams (Are Made of This)
1983|g|pop|Spandau Ballet|True
1983|g|pop|Billy Joel|Uptown Girl
1984|g|pop|Madonna|Like a Virgin
1984|g|pop|Wham!|Wake Me Up Before You Go-Go
1984|g|pop|Wham!|Last Christmas
1984|g|pop|Cyndi Lauper|Time After Time
1984|g|pop|George Michael|Careless Whisper
1984|g|pop|Tina Turner|What's Love Got to Do with It
1984|g|pop|Cyndi Lauper|Girls Just Want to Have Fun
1984|g|pop|Lionel Richie|Hello
1985|g|pop|a-ha|Take On Me
1985|g|pop|Tears for Fears|Everybody Wants to Rule the World
1985|g|pop|USA for Africa|We Are the World
1985|g|pop|Madonna|Into the Groove
1985|g|pop|Paul Young|Every Time You Go Away
1985|g|pop|Madonna|Material Girl
1985|g|pop|Phil Collins|One More Night
1985|g|pop|Jennifer Rush|The Power of Love
1986|g|pop|Madonna|Papa Don't Preach
1986|g|pop|Whitney Houston|Greatest Love of All
1986|g|pop|Berlin|Take My Breath Away
1986|g|pop|Bananarama|Venus
1986|g|pop|Cyndi Lauper|True Colors
1986|g|pop|Patti LaBelle & Michael McDonald|On My Own
1986|g|pop|The Bangles|Walk Like an Egyptian
1986|g|pop|Dionne Warwick & Friends|That's What Friends Are For
1987|g|pop|Whitney Houston|I Wanna Dance with Somebody
1987|g|pop|Michael Jackson|Bad
1987|g|pop|Rick Astley|Never Gonna Give You Up
1987|g|pop|George Michael|Faith
1987|g|pop|Madonna|La Isla Bonita
1987|g|pop|Belinda Carlisle|Heaven Is a Place on Earth
1987|g|pop|Bill Medley & Jennifer Warnes|(I've Had) The Time of My Life
1987|g|pop|Starship|Nothing's Gonna Stop Us Now
1988|g|pop|Kylie Minogue|I Should Be So Lucky
1988|g|pop|Rick Astley|Together Forever
1988|g|pop|George Michael|Father Figure
1988|g|pop|Michael Jackson|Man in the Mirror
1988|g|pop|Whitney Houston|One Moment in Time
1988|g|pop|Bobby McFerrin|Don't Worry, Be Happy
1988|g|pop|Phil Collins|A Groovy Kind of Love
1988|g|pop|The Beach Boys|Kokomo
1989|g|pop|Madonna|Like a Prayer
1989|g|pop|Roxette|The Look
1989|g|pop|Bette Midler|Wind Beneath My Wings
1989|g|pop|Milli Vanilli|Girl I'm Gonna Miss You
1989|g|pop|Richard Marx|Right Here Waiting
1989|g|pop|Cher|If I Could Turn Back Time
1989|g|pop|Paula Abdul|Straight Up
1989|g|pop|The Bangles|Eternal Flame
1990|g|pop|Madonna|Vogue
1990|g|pop|Sinéad O'Connor|Nothing Compares 2 U
1990|g|pop|Roxette|It Must Have Been Love
1990|g|pop|Wilson Phillips|Hold On
1990|g|pop|Janet Jackson|Escapade
1990|g|pop|Whitney Houston|I'm Your Baby Tonight
1990|g|pop|Mariah Carey|Vision of Love
1990|g|pop|Michael Bolton|How Am I Supposed to Live Without You
1991|g|pop|Michael Jackson|Black or White
1991|g|pop|Mariah Carey|Emotions
1991|g|pop|Paula Abdul|Rush Rush
1991|g|pop|Roxette|Joyride
1991|g|pop|Amy Grant|Baby Baby
1991|g|pop|Cher|The Shoop Shoop Song (It's in His Kiss)
1991|g|pop|Seal|Crazy
1991|g|pop|Bryan Adams|(Everything I Do) I Do It for You
1992|g|pop|Whitney Houston|I Will Always Love You
1992|g|pop|Céline Dion & Peabo Bryson|Beauty and the Beast
1992|g|pop|Shakespears Sister|Stay
1992|g|pop|Vanessa Williams|Save the Best for Last
1992|g|pop|Mariah Carey|I'll Be There
1992|g|pop|Michael Jackson|Remember the Time
1992|g|pop|Charles & Eddie|Would I Lie to You?
1992|g|pop|Right Said Fred|I'm Too Sexy
1993|g|pop|Mariah Carey|Dreamlover
1993|g|pop|Mariah Carey|Hero
1993|g|pop|Gabrielle|Dreams
1993|g|pop|Take That|Pray
1993|g|pop|Whitney Houston|I Have Nothing
1993|g|pop|UB40|Can't Help Falling in Love
1993|g|pop|Ace of Base|All That She Wants
1993|g|pop|Duran Duran|Ordinary World
1994|g|pop|Mariah Carey|All I Want for Christmas Is You
1994|g|pop|Céline Dion|The Power of Love
1994|g|pop|Wet Wet Wet|Love Is All Around
1994|g|pop|Elton John|Can You Feel the Love Tonight
1994|g|pop|Mariah Carey|Without You
1994|g|pop|Lisa Loeb|Stay (I Missed You)
1994|g|pop|Ace of Base|The Sign
1994|g|pop|All-4-One|I Swear
1995|g|pop|Take That|Back for Good
1995|g|pop|Mariah Carey|Fantasy
1995|g|pop|Mariah Carey & Boyz II Men|One Sweet Day
1995|g|pop|Michael Jackson|You Are Not Alone
1995|g|pop|Seal|Kiss from a Rose
1995|g|pop|Whitney Houston|Exhale (Shoop Shoop)
1995|g|pop|Michael Jackson|Earth Song
1995|g|pop|Madonna|Take a Bow
1996|g|pop|Spice Girls|Wannabe
1996|g|pop|Céline Dion|Because You Loved Me
1996|g|pop|Céline Dion|It's All Coming Back to Me Now
1996|g|pop|Spice Girls|Say You'll Be There
1996|g|pop|Mariah Carey|Always Be My Baby
1996|g|pop|George Michael|Jesus to a Child
1996|g|pop|Spice Girls|2 Become 1
1996|g|pop|Donna Lewis|I Love You Always Forever
1997|g|pop|Backstreet Boys|Everybody (Backstreet's Back)
1997|g|pop|Hanson|MMMBop
1997|g|pop|Spice Girls|Spice Up Your Life
1997|g|pop|Elton John|Candle in the Wind 1997
1997|g|pop|Aqua|Barbie Girl
1997|g|pop|Backstreet Boys|As Long as You Love Me
1997|g|pop|No Doubt|Don't Speak
1997|g|pop|Jewel|You Were Meant for Me
1998|g|pop|Cher|Believe
1998|g|pop|Madonna|Frozen
1998|g|pop|Madonna|Ray of Light
1998|g|pop|Robbie Williams|Millennium
1998|g|pop|*NSYNC|Tearin' Up My Heart
1998|g|pop|Céline Dion|My Heart Will Go On
1998|g|pop|Savage Garden|Truly Madly Deeply
1998|g|pop|Natalie Imbruglia|Torn
1999|g|pop|Backstreet Boys|I Want It That Way
1999|g|pop|Christina Aguilera|Genie in a Bottle
1999|g|pop|Westlife|Flying Without Wings
1999|g|pop|Backstreet Boys|Larger than Life
1999|g|pop|Savage Garden|I Knew I Loved You
1999|g|pop|Britney Spears|...Baby One More Time
1999|g|pop|Lou Bega|Mambo No. 5 (A Little Bit Of...)
1999|g|pop|Sixpence None the Richer|Kiss Me
2000|g|pop|*NSYNC|Bye Bye Bye
2000|g|pop|Britney Spears|Oops!... I Did It Again
2000|g|pop|Christina Aguilera|Come On Over Baby (All I Want Is You)
2000|g|pop|Madonna|Music
2000|g|pop|Britney Spears|Lucky
2000|g|pop|Robbie Williams|Rock DJ
2000|g|pop|Backstreet Boys|Shape of My Heart
2000|g|pop|*NSYNC|It's Gonna Be Me
2001|g|pop|Kylie Minogue|Can't Get You Out of My Head
2001|g|pop|*NSYNC|Pop
2001|g|pop|Britney Spears|I'm a Slave 4 U
2001|g|pop|Robbie Williams & Nicole Kidman|Somethin' Stupid
2001|g|pop|Geri Halliwell|It's Raining Men
2001|g|pop|Atomic Kitten|Whole Again
2001|g|pop|Christina Aguilera, Lil' Kim, Mýa & Pink|Lady Marmalade
2001|g|pop|Dido|Thank You
2002|g|pop|Avril Lavigne|Complicated
2002|g|pop|Avril Lavigne|Sk8er Boi
2002|g|pop|Justin Timberlake|Like I Love You
2002|g|pop|Justin Timberlake|Cry Me a River
2002|g|pop|Christina Aguilera|Dirrty
2002|g|pop|Vanessa Carlton|A Thousand Miles
2002|g|pop|Kelly Clarkson|A Moment Like This
2002|g|pop|Pink|Get the Party Started
2003|g|pop|Kelly Clarkson|Miss Independent
2003|g|pop|Britney Spears feat. Madonna|Me Against the Music
2003|g|pop|Justin Timberlake|Rock Your Body
2003|g|pop|Avril Lavigne|I'm with You
2003|g|pop|Christina Aguilera|Fighter
2003|g|pop|Kylie Minogue|Slow
2003|g|pop|Dido|White Flag
2003|g|pop|Christina Aguilera|Beautiful
2004|g|pop|Britney Spears|Toxic
2004|g|pop|Avril Lavigne|My Happy Ending
2004|g|pop|Anastacia|Left Outside Alone
2004|g|pop|Ashlee Simpson|Pieces of Me
2004|g|pop|Kelly Clarkson|Breakaway
2004|g|pop|Gwen Stefani|What You Waiting For?
2004|g|pop|Maroon 5|This Love
2004|g|pop|Britney Spears|Everytime
2005|g|pop|Gwen Stefani|Hollaback Girl
2005|g|pop|James Blunt|You're Beautiful
2005|g|pop|The Pussycat Dolls feat. Busta Rhymes|Don't Cha
2005|g|pop|Madonna|Hung Up
2005|g|pop|Kelly Clarkson|Because of You
2005|g|pop|The Pussycat Dolls|Stickwitu
2005|g|pop|Kelly Clarkson|Since U Been Gone
2005|g|pop|Rihanna|Pon de Replay
2006|g|pop|Nelly Furtado|Promiscuous
2006|g|pop|Justin Timberlake|SexyBack
2006|g|pop|Nelly Furtado|Maneater
2006|g|pop|Rihanna|SOS
2006|g|pop|Fergie|London Bridge
2006|g|pop|Justin Timberlake|My Love
2006|g|pop|Daniel Powter|Bad Day
2006|g|pop|Gnarls Barkley|Crazy
2007|g|pop|Rihanna|Umbrella
2007|g|pop|Fergie|Big Girls Don't Cry
2007|g|pop|Avril Lavigne|Girlfriend
2007|g|pop|Mika|Grace Kelly
2007|g|pop|Leona Lewis|Bleeding Love
2007|g|pop|Britney Spears|Gimme More
2007|g|pop|Rihanna|Don't Stop the Music
2007|g|pop|Timbaland feat. OneRepublic|Apologize
2008|g|pop|Lady Gaga|Just Dance
2008|g|pop|Katy Perry|I Kissed a Girl
2008|g|pop|Rihanna|Disturbia
2008|g|pop|Pink|So What
2008|g|pop|Britney Spears|Womanizer
2008|g|pop|Duffy|Mercy
2008|g|pop|Lady Gaga|Poker Face
2008|g|pop|Madonna feat. Justin Timberlake & Timbaland|4 Minutes
2009|g|pop|Lady Gaga|Bad Romance
2009|g|pop|Lady Gaga|Paparazzi
2009|g|pop|Kelly Clarkson|My Life Would Suck Without You
2009|g|pop|Taylor Swift|You Belong with Me
2009|g|pop|Miley Cyrus|Party in the U.S.A.
2009|g|pop|Britney Spears|3
2009|g|pop|Owl City|Fireflies
2009|g|pop|La Roux|Bulletproof
2010|g|pop|Katy Perry|California Gurls
2010|g|pop|Kesha|Tik Tok
2010|g|pop|Katy Perry|Teenage Dream
2010|g|pop|Rihanna|Only Girl (In the World)
2010|g|pop|Bruno Mars|Just the Way You Are
2010|g|pop|Lady Gaga|Alejandro
2010|g|pop|Justin Bieber feat. Ludacris|Baby
2010|g|pop|Taio Cruz|Dynamite
2011|g|pop|Rihanna|S&M
2011|g|pop|Lady Gaga|The Edge of Glory
2011|g|pop|Lady Gaga|Born This Way
2011|g|pop|Katy Perry|Last Friday Night (T.G.I.F.)
2011|g|pop|Jessie J feat. B.o.B|Price Tag
2011|g|pop|Maroon 5 feat. Christina Aguilera|Moves like Jagger
2011|g|pop|Katy Perry|Firework
2011|g|pop|Bruno Mars|Grenade
2012|g|pop|Carly Rae Jepsen|Call Me Maybe
2012|g|pop|PSY|Gangnam Style
2012|g|pop|Gotye feat. Kimbra|Somebody That I Used to Know
2012|g|pop|Taylor Swift|We Are Never Ever Getting Back Together
2012|g|pop|Bruno Mars|Locked Out of Heaven
2012|g|pop|Rihanna|Diamonds
2012|g|pop|One Direction|What Makes You Beautiful
2012|g|pop|Maroon 5 feat. Wiz Khalifa|Payphone
2013|g|pop|Miley Cyrus|Wrecking Ball
2013|g|pop|Lorde|Royals
2013|g|pop|Katy Perry|Roar
2013|g|pop|Bruno Mars|When I Was Your Man
2013|g|pop|Justin Timberlake|Mirrors
2013|g|pop|Ellie Goulding|Burn
2013|g|pop|Pink feat. Nate Ruess|Just Give Me a Reason
2013|g|pop|OneRepublic|Counting Stars
2014|g|pop|Taylor Swift|Shake It Off
2014|g|pop|Meghan Trainor|All About That Bass
2014|g|pop|Ariana Grande feat. Iggy Azalea|Problem
2014|g|pop|Sam Smith|Stay with Me
2014|g|pop|Taylor Swift|Blank Space
2014|g|pop|Sia|Chandelier
2014|g|pop|Pharrell Williams|Happy
2014|g|pop|John Legend|All of Me
2015|g|pop|OMI|Cheerleader (Felix Jaehn Remix)
2015|g|pop|Justin Bieber|Sorry
2015|g|pop|Mark Ronson feat. Bruno Mars|Uptown Funk
2015|g|pop|Ellie Goulding|Love Me like You Do
2015|g|pop|Taylor Swift feat. Kendrick Lamar|Bad Blood
2015|g|pop|Justin Bieber|What Do You Mean?
2015|g|pop|Shawn Mendes|Stitches
2015|g|pop|Ed Sheeran|Thinking Out Loud
2016|g|pop|Sia|Cheap Thrills
2016|g|pop|Justin Timberlake|Can't Stop the Feeling!
2016|g|pop|Shawn Mendes|Treat You Better
2016|g|pop|Fifth Harmony feat. Ty Dolla $ign|Work from Home
2016|g|pop|Charlie Puth feat. Selena Gomez|We Don't Talk Anymore
2016|g|pop|Bruno Mars|24K Magic
2016|g|pop|Justin Bieber|Love Yourself
2016|g|pop|Lukas Graham|7 Years
2017|g|pop|Ed Sheeran|Shape of You
2017|g|pop|Dua Lipa|New Rules
2017|g|pop|Ed Sheeran|Perfect
2017|g|pop|Taylor Swift|Look What You Made Me Do
2017|g|pop|Harry Styles|Sign of the Times
2017|g|pop|Charlie Puth|Attention
2017|g|pop|Sam Smith|Too Good at Goodbyes
2017|g|pop|Bruno Mars|That's What I Like
2018|g|pop|Ariana Grande|thank u, next
2018|g|pop|Ariana Grande|no tears left to cry
2018|g|pop|Lady Gaga & Bradley Cooper|Shallow
2018|g|pop|Dua Lipa|IDGAF
2018|g|pop|Maroon 5 feat. Cardi B|Girls Like You
2018|g|pop|Taylor Swift|Delicate
2018|g|pop|Camila Cabello feat. Young Thug|Havana
2018|g|pop|5 Seconds of Summer|Youngblood
2019|g|pop|Billie Eilish|bad guy
2019|g|pop|Ariana Grande|7 rings
2019|g|pop|Shawn Mendes & Camila Cabello|Señorita
2019|g|pop|Ed Sheeran & Justin Bieber|I Don't Care
2019|g|pop|Jonas Brothers|Sucker
2019|g|pop|Selena Gomez|Lose You to Love Me
2019|g|pop|Halsey|Without Me
2019|g|pop|Lewis Capaldi|Someone You Loved
2020|g|pop|Harry Styles|Watermelon Sugar
2020|g|pop|Lady Gaga & Ariana Grande|Rain on Me
2020|g|pop|BTS|Dynamite
2020|g|pop|Taylor Swift|cardigan
2020|g|pop|Ariana Grande|positions
2020|g|pop|The Weeknd|Blinding Lights
2020|g|pop|Dua Lipa|Don't Start Now
2020|g|pop|Maroon 5|Memories
2021|g|pop|Olivia Rodrigo|drivers license
2021|g|pop|Ed Sheeran|Bad Habits
2021|g|pop|Olivia Rodrigo|good 4 u
2021|g|pop|The Kid LAROI & Justin Bieber|Stay
2021|g|pop|Adele|Easy on Me
2021|g|pop|BTS|Butter
2021|g|pop|Dua Lipa|Levitating
2021|g|pop|The Weeknd|Save Your Tears
2022|g|pop|Harry Styles|As It Was
2022|g|pop|Taylor Swift|Anti-Hero
2022|g|pop|Lizzo|About Damn Time
2022|g|pop|Sam Smith & Kim Petras|Unholy
2022|g|pop|Meghan Trainor|Made You Look
2022|g|pop|Nicky Youre & dazy|Sunroof
2022|g|pop|Glass Animals|Heat Waves
2022|g|pop|Justin Bieber|Ghost
2023|g|pop|Miley Cyrus|Flowers
2023|g|pop|Olivia Rodrigo|vampire
2023|g|pop|Dua Lipa|Dance the Night
2023|g|pop|Billie Eilish|What Was I Made For?
2023|g|pop|Tate McRae|greedy
2023|g|pop|Jung Kook feat. Latto|Seven
2023|g|pop|Taylor Swift|Cruel Summer
2023|g|pop|The Weeknd & Ariana Grande|Die for You (Remix)
2024|g|pop|Sabrina Carpenter|Espresso
2024|g|pop|Chappell Roan|Good Luck, Babe!
2024|g|pop|Billie Eilish|Birds of a Feather
2024|g|pop|Lady Gaga & Bruno Mars|Die with a Smile
2024|g|pop|ROSÉ & Bruno Mars|APT.
2024|g|pop|Benson Boone|Beautiful Things
2024|g|pop|Sabrina Carpenter|Please Please Please
2024|g|pop|Teddy Swims|Lose Control
2025|g|pop|Alex Warren|Ordinary
2025|g|pop|Lady Gaga|Abracadabra
2025|g|pop|Sabrina Carpenter|Manchild
2025|g|pop|Tate McRae|Sports Car
2025|g|pop|Taylor Swift|The Fate of Ophelia
2025|g|pop|Justin Bieber|Daisies
2025|g|pop|HUNTR/X|Golden
2025|g|pop|Chappell Roan|Pink Pony Club
1980|g|rock|AC/DC|Back in Black
1980|g|rock|Queen|Another One Bites the Dust
1980|g|rock|AC/DC|You Shook Me All Night Long
1980|g|rock|Pat Benatar|Hit Me with Your Best Shot
1980|g|rock|The Police|Don't Stand So Close to Me
1980|g|rock|Joy Division|Love Will Tear Us Apart
1980|g|rock|Ozzy Osbourne|Crazy Train
1980|g|rock|Billy Joel|It's Still Rock and Roll to Me
1981|g|rock|Journey|Don't Stop Believin'
1981|g|rock|Queen & David Bowie|Under Pressure
1981|g|rock|The Rolling Stones|Start Me Up
1981|g|rock|Rush|Tom Sawyer
1981|g|rock|Foreigner|Urgent
1981|g|rock|Rick Springfield|Jessie's Girl
1981|g|rock|Billy Squier|The Stroke
1981|g|rock|REO Speedwagon|Keep On Loving You
1982|g|rock|Survivor|Eye of the Tiger
1982|g|rock|The Clash|Should I Stay or Should I Go
1982|g|rock|The Clash|Rock the Casbah
1982|g|rock|Iron Maiden|Run to the Hills
1982|g|rock|Joan Jett & the Blackhearts|I Love Rock 'n' Roll
1982|g|rock|Toto|Africa
1982|g|rock|John Cougar|Jack & Diane
1982|g|rock|Asia|Heat of the Moment
1983|g|rock|The Police|Every Breath You Take
1983|g|rock|Def Leppard|Photograph
1983|g|rock|ZZ Top|Sharp Dressed Man
1983|g|rock|ZZ Top|Gimme All Your Lovin'
1983|g|rock|Quiet Riot|Cum On Feel the Noize
1983|g|rock|Iron Maiden|The Trooper
1983|g|rock|U2|Sunday Bloody Sunday
1983|g|rock|Yes|Owner of a Lonely Heart
1984|g|rock|Van Halen|Jump
1984|g|rock|Bruce Springsteen|Born in the U.S.A.
1984|g|rock|Don Henley|The Boys of Summer
1984|g|rock|Bruce Springsteen|Dancing in the Dark
1984|g|rock|Twisted Sister|We're Not Gonna Take It
1984|g|rock|Scorpions|Rock You Like a Hurricane
1984|g|rock|U2|Pride (In the Name of Love)
1984|g|rock|The Cars|Drive
1985|g|rock|Dire Straits|Money for Nothing
1985|g|rock|Dire Straits|Walk of Life
1985|g|rock|Bryan Adams|Summer of '69
1985|g|rock|Simple Minds|Don't You (Forget About Me)
1985|g|rock|Huey Lewis and the News|The Power of Love
1985|g|rock|Starship|We Built This City
1985|g|rock|Mr. Mister|Broken Wings
1985|g|rock|Bruce Springsteen|Glory Days
1986|g|rock|Bon Jovi|Livin' on a Prayer
1986|g|rock|Europe|The Final Countdown
1986|g|rock|Bon Jovi|You Give Love a Bad Name
1986|g|rock|Metallica|Master of Puppets
1986|g|rock|Robert Palmer|Addicted to Love
1986|g|rock|Iron Maiden|Wasted Years
1986|g|rock|Peter Gabriel|Sledgehammer
1986|g|rock|Van Halen|Why Can't This Be Love
1987|g|rock|U2|With or Without You
1987|g|rock|U2|I Still Haven't Found What I'm Looking For
1987|g|rock|U2|Where the Streets Have No Name
1987|g|rock|Guns N' Roses|Welcome to the Jungle
1987|g|rock|Whitesnake|Here I Go Again
1987|g|rock|Heart|Alone
1987|g|rock|Bon Jovi|Wanted Dead or Alive
1987|g|rock|Crowded House|Don't Dream It's Over
1988|g|rock|Guns N' Roses|Sweet Child o' Mine
1988|g|rock|Def Leppard|Pour Some Sugar on Me
1988|g|rock|Poison|Every Rose Has Its Thorn
1988|g|rock|Bon Jovi|Bad Medicine
1988|g|rock|U2|Desire
1988|g|rock|Metallica|One
1988|g|rock|INXS|Need You Tonight
1988|g|rock|Pixies|Where Is My Mind?
1989|g|rock|Aerosmith|Love in an Elevator
1989|g|rock|Mötley Crüe|Dr. Feelgood
1989|g|rock|Mötley Crüe|Kickstart My Heart
1989|g|rock|Tom Petty|Free Fallin'
1989|g|rock|Billy Joel|We Didn't Start the Fire
1989|g|rock|The Cure|Lovesong
1989|g|rock|Guns N' Roses|Paradise City
1989|g|rock|Red Hot Chili Peppers|Higher Ground
1990|g|rock|AC/DC|Thunderstruck
1990|g|rock|Scorpions|Wind of Change
1990|g|rock|Faith No More|Epic
1990|g|rock|Alannah Myles|Black Velvet
1990|g|rock|Jane's Addiction|Been Caught Stealing
1990|g|rock|Pantera|Cowboys from Hell
1990|g|rock|Jon Bon Jovi|Blaze of Glory
1990|g|rock|Skid Row|I Remember You
1991|g|rock|Nirvana|Smells Like Teen Spirit
1991|g|rock|Guns N' Roses|November Rain
1991|g|rock|R.E.M.|Losing My Religion
1991|g|rock|Metallica|Enter Sandman
1991|g|rock|Pearl Jam|Alive
1991|g|rock|Extreme|More Than Words
1991|g|rock|Red Hot Chili Peppers|Give It Away
1991|g|rock|Queen|The Show Must Go On
1992|g|rock|Red Hot Chili Peppers|Under the Bridge
1992|g|rock|Rage Against the Machine|Killing in the Name
1992|g|rock|Radiohead|Creep
1992|g|rock|The Cure|Friday I'm in Love
1992|g|rock|Metallica|Nothing Else Matters
1992|g|rock|Pearl Jam|Jeremy
1992|g|rock|Nirvana|Come as You Are
1992|g|rock|Eric Clapton|Tears in Heaven
1993|g|rock|4 Non Blondes|What's Up?
1993|g|rock|Aerosmith|Cryin'
1993|g|rock|Meat Loaf|I'd Do Anything for Love (But I Won't Do That)
1993|g|rock|R.E.M.|Everybody Hurts
1993|g|rock|The Smashing Pumpkins|Today
1993|g|rock|Nirvana|Heart-Shaped Box
1993|g|rock|The Cranberries|Linger
1993|g|rock|Counting Crows|Mr. Jones
1994|g|rock|The Cranberries|Zombie
1994|g|rock|Green Day|Basket Case
1994|g|rock|Weezer|Buddy Holly
1994|g|rock|Soundgarden|Black Hole Sun
1994|g|rock|The Offspring|Self Esteem
1994|g|rock|Oasis|Live Forever
1994|g|rock|Stone Temple Pilots|Interstate Love Song
1994|g|rock|Bon Jovi|Always
1995|g|rock|Oasis|Wonderwall
1995|g|rock|Alanis Morissette|You Oughta Know
1995|g|rock|The Smashing Pumpkins|Bullet with Butterfly Wings
1995|g|rock|Hootie & the Blowfish|Only Wanna Be with You
1995|g|rock|Blur|Country House
1995|g|rock|Goo Goo Dolls|Name
1995|g|rock|Pulp|Common People
1995|g|rock|Oasis|Champagne Supernova
1996|g|rock|The Smashing Pumpkins|1979
1996|g|rock|Metallica|Until It Sleeps
1996|g|rock|Rage Against the Machine|Bulls on Parade
1996|g|rock|Sublime|What I Got
1996|g|rock|Bush|Swallowed
1996|g|rock|Manic Street Preachers|A Design for Life
1996|g|rock|Oasis|Don't Look Back in Anger
1996|g|rock|Alanis Morissette|Ironic
1997|g|rock|Radiohead|Karma Police
1997|g|rock|Chumbawamba|Tubthumping
1997|g|rock|Foo Fighters|Everlong
1997|g|rock|The Verve|Bitter Sweet Symphony
1997|g|rock|Third Eye Blind|Semi-Charmed Life
1997|g|rock|Blur|Song 2
1997|g|rock|Green Day|Good Riddance (Time of Your Life)
1997|g|rock|Smash Mouth|Walkin' on the Sun
1998|g|rock|Aerosmith|I Don't Want to Miss a Thing
1998|g|rock|Goo Goo Dolls|Iris
1998|g|rock|The Offspring|Pretty Fly (for a White Guy)
1998|g|rock|Semisonic|Closing Time
1998|g|rock|Fastball|The Way
1998|g|rock|Marcy Playground|Sex and Candy
1998|g|rock|Eagle-Eye Cherry|Save Tonight
1998|g|rock|Barenaked Ladies|One Week
1999|g|rock|Red Hot Chili Peppers|Scar Tissue
1999|g|rock|Blink-182|All the Small Things
1999|g|rock|Santana feat. Rob Thomas|Smooth
1999|g|rock|Limp Bizkit|Nookie
1999|g|rock|Smash Mouth|All Star
1999|g|rock|Korn|Freak on a Leash
1999|g|rock|Foo Fighters|Learn to Fly
1999|g|rock|Creed|Higher
2000|g|rock|Linkin Park|In the End
2000|g|rock|Coldplay|Yellow
2000|g|rock|3 Doors Down|Kryptonite
2000|g|rock|Creed|With Arms Wide Open
2000|g|rock|Papa Roach|Last Resort
2000|g|rock|U2|Beautiful Day
2000|g|rock|Bon Jovi|It's My Life
2000|g|rock|Red Hot Chili Peppers|Californication
2001|g|rock|The Strokes|Last Nite
2001|g|rock|System of a Down|Chop Suey!
2001|g|rock|Nickelback|How You Remind Me
2001|g|rock|Weezer|Island in the Sun
2001|g|rock|Staind|It's Been Awhile
2001|g|rock|Lifehouse|Hanging by a Moment
2001|g|rock|Jimmy Eat World|The Middle
2001|g|rock|Train|Drops of Jupiter (Tell Me)
2002|g|rock|Red Hot Chili Peppers|By the Way
2002|g|rock|Red Hot Chili Peppers|Can't Stop
2002|g|rock|Queens of the Stone Age|No One Knows
2002|g|rock|Coldplay|The Scientist
2002|g|rock|Coldplay|Clocks
2002|g|rock|Foo Fighters|All My Life
2002|g|rock|Audioslave|Cochise
2002|g|rock|System of a Down|Aerials
2003|g|rock|The White Stripes|Seven Nation Army
2003|g|rock|Evanescence|Bring Me to Life
2003|g|rock|Linkin Park|Numb
2003|g|rock|The Darkness|I Believe in a Thing Called Love
2003|g|rock|Jet|Are You Gonna Be My Girl
2003|g|rock|Muse|Time Is Running Out
2003|g|rock|Three Days Grace|I Hate Everything About You
2003|g|rock|Yeah Yeah Yeahs|Maps
2004|g|rock|The Killers|Mr. Brightside
2004|g|rock|Green Day|Boulevard of Broken Dreams
2004|g|rock|Franz Ferdinand|Take Me Out
2004|g|rock|Green Day|American Idiot
2004|g|rock|The Killers|Somebody Told Me
2004|g|rock|Keane|Somewhere Only We Know
2004|g|rock|Modest Mouse|Float On
2004|g|rock|Hoobastank|The Reason
2005|g|rock|Coldplay|Fix You
2005|g|rock|Gorillaz|Feel Good Inc.
2005|g|rock|Foo Fighters|Best of You
2005|g|rock|System of a Down|B.Y.O.B.
2005|g|rock|Arctic Monkeys|I Bet You Look Good on the Dancefloor
2005|g|rock|Fall Out Boy|Sugar, We're Goin Down
2005|g|rock|Nickelback|Photograph
2005|g|rock|Green Day|Wake Me Up When September Ends
2006|g|rock|My Chemical Romance|Welcome to the Black Parade
2006|g|rock|Snow Patrol|Chasing Cars
2006|g|rock|The Killers|When You Were Young
2006|g|rock|Muse|Supermassive Black Hole
2006|g|rock|The Fray|How to Save a Life
2006|g|rock|Red Hot Chili Peppers|Dani California
2006|g|rock|Red Hot Chili Peppers|Snow (Hey Oh)
2006|g|rock|Panic! at the Disco|I Write Sins Not Tragedies
2007|g|rock|Paramore|Misery Business
2007|g|rock|Foo Fighters|The Pretender
2007|g|rock|Linkin Park|What I've Done
2007|g|rock|Linkin Park|Shadow of the Day
2007|g|rock|Fall Out Boy|Thnks fr th Mmrs
2007|g|rock|Arctic Monkeys|Fluorescent Adolescent
2007|g|rock|Plain White T's|Hey There Delilah
2007|g|rock|The White Stripes|Icky Thump
2008|g|rock|Coldplay|Viva la Vida
2008|g|rock|Kings of Leon|Use Somebody
2008|g|rock|Kings of Leon|Sex on Fire
2008|g|rock|The Killers|Human
2008|g|rock|Metallica|The Day That Never Comes
2008|g|rock|AC/DC|Rock N Roll Train
2008|g|rock|MGMT|Kids
2008|g|rock|Paramore|Decode
2009|g|rock|Muse|Uprising
2009|g|rock|Green Day|21 Guns
2009|g|rock|The All-American Rejects|Gives You Hell
2009|g|rock|Paramore|Ignorance
2009|g|rock|Kasabian|Fire
2009|g|rock|Arctic Monkeys|Crying Lightning
2009|g|rock|Phoenix|1901
2009|g|rock|Linkin Park|New Divide
2010|g|rock|Linkin Park|The Catalyst
2010|g|rock|Mumford & Sons|Little Lion Man
2010|g|rock|Kings of Leon|Radioactive
2010|g|rock|Train|Hey, Soul Sister
2010|g|rock|Arcade Fire|The Suburbs
2010|g|rock|The Black Keys|Tighten Up
2010|g|rock|Neon Trees|Animal
2010|g|rock|Avenged Sevenfold|Nightmare
2011|g|rock|Foster the People|Pumped Up Kicks
2011|g|rock|Foo Fighters|Rope
2011|g|rock|Foo Fighters|Walk
2011|g|rock|The Black Keys|Lonely Boy
2011|g|rock|Coldplay|Paradise
2011|g|rock|Coldplay|Every Teardrop Is a Waterfall
2011|g|rock|Florence + The Machine|Dog Days Are Over
2011|g|rock|AWOLNATION|Sail
2012|g|rock|Imagine Dragons|It's Time
2012|g|rock|Muse|Madness
2012|g|rock|Linkin Park|Burn It Down
2012|g|rock|Arctic Monkeys|R U Mine?
2012|g|rock|The Lumineers|Ho Hey
2012|g|rock|Of Monsters and Men|Little Talks
2012|g|rock|Mumford & Sons|I Will Wait
2012|g|rock|fun.|Some Nights
2013|g|rock|Arctic Monkeys|Do I Wanna Know?
2013|g|rock|Arctic Monkeys|Why'd You Only Call Me When You're High?
2013|g|rock|Imagine Dragons|Radioactive
2013|g|rock|Imagine Dragons|Demons
2013|g|rock|Paramore|Still Into You
2013|g|rock|Fall Out Boy|My Songs Know What You Did in the Dark (Light Em Up)
2013|g|rock|The Neighbourhood|Sweater Weather
2013|g|rock|Avenged Sevenfold|Hail to the King
2014|g|rock|Royal Blood|Figure It Out
2014|g|rock|Hozier|Take Me to Church
2014|g|rock|Vance Joy|Riptide
2014|g|rock|The Black Keys|Fever
2014|g|rock|Fall Out Boy|Centuries
2014|g|rock|Imagine Dragons|I Bet My Life
2014|g|rock|Paramore|Ain't It Fun
2014|g|rock|Arctic Monkeys|Arabella
2015|g|rock|Muse|Psycho
2015|g|rock|Disturbed|The Sound of Silence
2015|g|rock|Fall Out Boy|Uma Thurman
2015|g|rock|Coldplay|Adventure of a Lifetime
2015|g|rock|Bring Me the Horizon|Throne
2015|g|rock|WALK THE MOON|Shut Up and Dance
2015|g|rock|twenty one pilots|Stressed Out
2015|g|rock|X Ambassadors|Renegades
2016|g|rock|Red Hot Chili Peppers|Dark Necessities
2016|g|rock|twenty one pilots|Heathens
2016|g|rock|Coldplay|Hymn for the Weekend
2016|g|rock|KALEO|Way Down We Go
2016|g|rock|The Lumineers|Ophelia
2016|g|rock|Metallica|Hardwired
2016|g|rock|Green Day|Bang Bang
2016|g|rock|Radiohead|Burn the Witch
2017|g|rock|Imagine Dragons|Believer
2017|g|rock|Imagine Dragons|Thunder
2017|g|rock|Foo Fighters|Run
2017|g|rock|Queens of the Stone Age|The Way You Used to Do
2017|g|rock|Linkin Park|Heavy
2017|g|rock|Portugal. The Man|Feel It Still
2017|g|rock|Foster the People|Sit Next to Me
2017|g|rock|The Killers|The Man
2018|g|rock|Greta Van Fleet|When the Curtain Falls
2018|g|rock|Arctic Monkeys|Four Out of Five
2018|g|rock|Imagine Dragons|Natural
2018|g|rock|Muse|Thought Contagion
2018|g|rock|Panic! at the Disco|High Hopes
2018|g|rock|Imagine Dragons|Whatever It Takes
2018|g|rock|Bring Me the Horizon|Mantra
2018|g|rock|Ghost|Rats
2019|g|rock|Bring Me the Horizon|Ludens
2019|g|rock|The Black Keys|Lo/Hi
2019|g|rock|Green Day|Father of All...
2019|g|rock|Slipknot|Unsainted
2019|g|rock|Panic! at the Disco|Hey Look Ma, I Made It
2019|g|rock|Tool|Fear Inoculum
2019|g|rock|Imagine Dragons|Bad Liar
2019|g|rock|twenty one pilots|Chlorine
2020|g|rock|AC/DC|Shot in the Dark
2020|g|rock|Foo Fighters|Shame Shame
2020|g|rock|The Killers|Caution
2020|g|rock|The Strokes|The Adults Are Talking
2020|g|rock|All Time Low|Monsters
2020|g|rock|Machine Gun Kelly|Bloody Valentine
2020|g|rock|Bring Me the Horizon|Parasite Eve
2020|g|rock|Royal Blood|Trouble's Coming
2021|g|rock|Måneskin|Beggin'
2021|g|rock|Måneskin|Zitti e buoni
2021|g|rock|Måneskin|I Wanna Be Your Slave
2021|g|rock|Imagine Dragons & JID|Enemy
2021|g|rock|Foo Fighters|Waiting on a War
2021|g|rock|Royal Blood|Typhoons
2021|g|rock|Twenty One Pilots|Shy Away
2021|g|rock|Wolf Alice|Smile
1980|g|hip|Kurtis Blow|The Breaks
1980|g|hip|Yarbrough & Peoples|Don't Stop the Music
1980|g|hip|Stevie Wonder|Master Blaster (Jammin')
1980|g|hip|George Benson|Give Me the Night
1980|g|hip|The S.O.S. Band|Take Your Time (Do It Right)
1980|g|hip|Michael Jackson|Rock with You
1980|g|hip|Jermaine Jackson|Let's Get Serious
1980|g|hip|The Manhattans|Shining Star
1981|g|hip|Rick James|Super Freak
1981|g|hip|Rick James|Give It to Me Baby
1981|g|hip|Luther Vandross|Never Too Much
1981|g|hip|Earth, Wind & Fire|Let's Groove
1981|g|hip|Smokey Robinson|Being with You
1981|g|hip|Stevie Wonder|Lately
1981|g|hip|Grover Washington Jr. feat. Bill Withers|Just the Two of Us
1981|g|hip|Kool & the Gang|Celebration
1982|g|hip|Grandmaster Flash & The Furious Five|The Message
1982|g|hip|Marvin Gaye|Sexual Healing
1982|g|hip|Afrika Bambaataa & The Soulsonic Force|Planet Rock
1982|g|hip|The Gap Band|Outstanding
1982|g|hip|Prince|1999
1982|g|hip|Evelyn "Champagne" King|Love Come Down
1982|g|hip|Dazz Band|Let It Whip
1982|g|hip|Kool & the Gang|Get Down on It
1983|g|hip|Midnight Star|Freak-A-Zoid
1983|g|hip|Michael Jackson|Wanna Be Startin' Somethin'
1983|g|hip|Herbie Hancock|Rockit
1983|g|hip|Run-D.M.C.|It's Like That
1983|g|hip|Mtume|Juicy Fruit
1983|g|hip|New Edition|Candy Girl
1983|g|hip|Rufus & Chaka Khan|Ain't Nobody
1983|g|hip|Lionel Richie|All Night Long (All Night)
1984|g|hip|Prince & The Revolution|When Doves Cry
1984|g|hip|Chaka Khan|I Feel for You
1984|g|hip|Run-D.M.C.|Rock Box
1984|g|hip|Whodini|Friends
1984|g|hip|Cameo|She's Strange
1984|g|hip|Rockwell|Somebody's Watching Me
1984|g|hip|Billy Ocean|Caribbean Queen (No More Love on the Run)
1984|g|hip|Ray Parker Jr.|Ghostbusters
1985|g|hip|Freddie Jackson|Rock Me Tonight (For Old Times Sake)
1985|g|hip|Sade|Smooth Operator
1985|g|hip|Doug E. Fresh & The Get Fresh Crew|The Show
1985|g|hip|Ready for the World|Oh Sheila
1985|g|hip|Aretha Franklin|Freeway of Love
1985|g|hip|Kool & the Gang|Cherish
1985|g|hip|UTFO|Roxanne, Roxanne
1985|g|hip|Whitney Houston|Saving All My Love for You
1986|g|hip|Run-D.M.C. & Aerosmith|Walk This Way
1986|g|hip|Janet Jackson|Nasty
1986|g|hip|Run-D.M.C.|My Adidas
1986|g|hip|Cameo|Word Up!
1986|g|hip|Prince & The Revolution|Kiss
1986|g|hip|Anita Baker|Sweet Love
1986|g|hip|Timex Social Club|Rumors
1986|g|hip|Eric B. & Rakim|Eric B. Is President
1987|g|hip|Beastie Boys|(You Gotta) Fight for Your Right (To Party!)
1987|g|hip|LL Cool J|I Need Love
1987|g|hip|Eric B. & Rakim|Paid in Full
1987|g|hip|Public Enemy|Rebel Without a Pause
1987|g|hip|Club Nouveau|Lean on Me
1987|g|hip|Jody Watley|Looking for a New Love
1987|g|hip|LeVert|Casanova
1987|g|hip|Gregory Abbott|Shake You Down
1988|g|hip|Public Enemy|Don't Believe the Hype
1988|g|hip|N.W.A|Straight Outta Compton
1988|g|hip|Rob Base & DJ E-Z Rock|It Takes Two
1988|g|hip|DJ Jazzy Jeff & The Fresh Prince|Parents Just Don't Understand
1988|g|hip|Bobby Brown|My Prerogative
1988|g|hip|Keith Sweat|I Want Her
1988|g|hip|Salt-N-Pepa|Push It
1988|g|hip|Michael Jackson|The Way You Make Me Feel
1989|g|hip|Public Enemy|Fight the Power
1989|g|hip|Tone Lōc|Wild Thing
1989|g|hip|Young MC|Bust a Move
1989|g|hip|De La Soul|Me Myself and I
1989|g|hip|Bobby Brown|Every Little Step
1989|g|hip|Soul II Soul|Back to Life (However Do You Want Me)
1989|g|hip|Janet Jackson|Miss You Much
1989|g|hip|Neneh Cherry|Buffalo Stance
1990|g|hip|MC Hammer|U Can't Touch This
1990|g|hip|Vanilla Ice|Ice Ice Baby
1990|g|hip|Bell Biv DeVoe|Poison
1990|g|hip|Johnny Gill|My, My, My
1990|g|hip|A Tribe Called Quest|Can I Kick It?
1990|g|hip|Tony! Toni! Toné!|Feels Good
1990|g|hip|Digital Underground|The Humpty Dance
1990|g|hip|En Vogue|Hold On
1991|g|hip|Naughty by Nature|O.P.P.
1991|g|hip|DJ Jazzy Jeff & The Fresh Prince|Summertime
1991|g|hip|Boyz II Men|Motownphilly
1991|g|hip|P.M. Dawn|Set Adrift on Memory Bliss
1991|g|hip|A Tribe Called Quest|Check the Rhime
1991|g|hip|Color Me Badd|I Wanna Sex You Up
1991|g|hip|Salt-N-Pepa|Let's Talk About Sex
1991|g|hip|Jodeci|Forever My Lady
1992|g|hip|Kris Kross|Jump
1992|g|hip|Sir Mix-a-Lot|Baby Got Back
1992|g|hip|Boyz II Men|End of the Road
1992|g|hip|House of Pain|Jump Around
1992|g|hip|Arrested Development|Tennessee
1992|g|hip|Mary J. Blige|Real Love
1992|g|hip|Pete Rock & C.L. Smooth|They Reminisce Over You (T.R.O.Y.)
1992|g|hip|Wreckx-n-Effect|Rump Shaker
1993|g|hip|Snoop Doggy Dogg|Who Am I? (What's My Name?)
1993|g|hip|Tag Team|Whoomp! (There It Is)
1993|g|hip|Onyx|Slam
1993|g|hip|SWV|Weak
1993|g|hip|Ice Cube|It Was a Good Day
1993|g|hip|Dr. Dre feat. Snoop Dogg|Nuthin' but a "G" Thang
1993|g|hip|Janet Jackson|That's the Way Love Goes
1993|g|hip|Silk|Freak Me
1994|g|hip|Warren G & Nate Dogg|Regulate
1994|g|hip|The Notorious B.I.G.|Juicy
1994|g|hip|Snoop Doggy Dogg|Gin and Juice
1994|g|hip|Boyz II Men|I'll Make Love to You
1994|g|hip|TLC|Creep
1994|g|hip|Coolio|Fantastic Voyage
1994|g|hip|Aaliyah|Back & Forth
1994|g|hip|R. Kelly|Bump n' Grind
1995|g|hip|Coolio|Gangsta's Paradise
1995|g|hip|TLC|Waterfalls
1995|g|hip|Montell Jordan|This Is How We Do It
1995|g|hip|Bone Thugs-n-Harmony|1st of tha Month
1995|g|hip|The Notorious B.I.G.|Big Poppa
1995|g|hip|D'Angelo|Brown Sugar
1995|g|hip|Mobb Deep|Shook Ones (Part II)
1995|g|hip|2Pac|Dear Mama
1996|g|hip|2Pac feat. Dr. Dre|California Love
1996|g|hip|Fugees|Killing Me Softly
1996|g|hip|Bone Thugs-n-Harmony|Tha Crossroads
1996|g|hip|Ginuwine|Pony
1996|g|hip|Busta Rhymes|Woo Hah!! Got You All in Check
1996|g|hip|Nas|If I Ruled the World (Imagine That)
1996|g|hip|Keith Sweat|Twisted
1996|g|hip|Blackstreet feat. Dr. Dre|No Diggity
1997|g|hip|The Notorious B.I.G.|Hypnotize
1997|g|hip|Puff Daddy feat. Faith Evans & 112|I'll Be Missing You
1997|g|hip|The Notorious B.I.G. feat. Puff Daddy & Mase|Mo Money Mo Problems
1997|g|hip|Missy Elliott|The Rain (Supa Dupa Fly)
1997|g|hip|Erykah Badu|On & On
1997|g|hip|Busta Rhymes|Put Your Hands Where My Eyes Could See
1997|g|hip|Usher|You Make Me Wanna...
1997|g|hip|Mase|Feel So Good
1998|g|hip|Lauryn Hill|Doo Wop (That Thing)
1998|g|hip|Jay-Z|Hard Knock Life (Ghetto Anthem)
1998|g|hip|DMX|Ruff Ryders' Anthem
1998|g|hip|Brandy & Monica|The Boy Is Mine
1998|g|hip|Big Pun feat. Joe|Still Not a Player
1998|g|hip|Will Smith|Gettin' Jiggy wit It
1998|g|hip|Next|Too Close
1998|g|hip|Usher|Nice & Slow
1999|g|hip|TLC|No Scrubs
1999|g|hip|Eminem|My Name Is
1999|g|hip|Dr. Dre feat. Snoop Dogg|Still D.R.E.
1999|g|hip|Destiny's Child|Bills, Bills, Bills
1999|g|hip|Juvenile feat. Mannie Fresh & Lil Wayne|Back That Azz Up
1999|g|hip|Mariah Carey feat. Jay-Z|Heartbreaker
1999|g|hip|702|Where My Girls At?
1999|g|hip|The Roots feat. Erykah Badu|You Got Me
2000|g|hip|Eminem|The Real Slim Shady
2000|g|hip|OutKast|Ms. Jackson
2000|g|hip|Destiny's Child|Say My Name
2000|g|hip|Sisqó|Thong Song
2000|g|hip|Jay-Z feat. UGK|Big Pimpin'
2000|g|hip|DMX|Party Up (Up in Here)
2000|g|hip|Dr. Dre feat. Eminem|Forgot About Dre
2000|g|hip|Nelly|Country Grammar
2001|g|hip|Missy Elliott|Get Ur Freak On
2001|g|hip|Destiny's Child|Survivor
2001|g|hip|Alicia Keys|Fallin'
2001|g|hip|Jay-Z|Izzo (H.O.V.A.)
2001|g|hip|Ja Rule feat. Ashanti|Always on Time
2001|g|hip|Aaliyah|Rock the Boat
2001|g|hip|Usher|U Remind Me
2001|g|hip|Mary J. Blige|Family Affair
2002|g|hip|Eminem|Lose Yourself
2002|g|hip|Nelly|Hot in Herre
2002|g|hip|Nelly feat. Kelly Rowland|Dilemma
2002|g|hip|Missy Elliott|Work It
2002|g|hip|Ashanti|Foolish
2002|g|hip|Eminem|Without Me
2002|g|hip|Fat Joe feat. Ashanti|What's Luv?
2002|g|hip|Cam'ron feat. Juelz Santana|Oh Boy
2003|g|hip|50 Cent|In da Club
2003|g|hip|Beyoncé|Crazy in Love
2003|g|hip|OutKast|Hey Ya!
2003|g|hip|Chingy|Right Thurr
2003|g|hip|Ludacris feat. Shawnna|Stand Up
2003|g|hip|Lil Jon & The East Side Boyz feat. Ying Yang Twins|Get Low
2003|g|hip|R. Kelly|Ignition (Remix)
2003|g|hip|Busta Rhymes & Mariah Carey|I Know What You Want
2004|g|hip|Usher|Yeah!
2004|g|hip|Usher|Burn
2004|g|hip|Kanye West|Jesus Walks
2004|g|hip|Snoop Dogg feat. Pharrell|Drop It Like It's Hot
2004|g|hip|Ciara feat. Petey Pablo|Goodies
2004|g|hip|Alicia Keys|If I Ain't Got You
2004|g|hip|Terror Squad|Lean Back
2004|g|hip|Jay-Z|99 Problems
2005|g|hip|Kanye West|Gold Digger
2005|g|hip|50 Cent feat. Olivia|Candy Shop
2005|g|hip|Mike Jones feat. Slim Thug & Paul Wall|Still Tippin'
2005|g|hip|The Game feat. 50 Cent|Hate It or Love It
2005|g|hip|Ciara feat. Missy Elliott|1, 2 Step
2005|g|hip|Chris Brown|Run It!
2005|g|hip|Missy Elliott|Lose Control
2005|g|hip|Mariah Carey|We Belong Together
2006|g|hip|Beyoncé|Irreplaceable
2006|g|hip|Ne-Yo|So Sick
2006|g|hip|T.I.|What You Know
2006|g|hip|Chamillionaire feat. Krayzie Bone|Ridin'
2006|g|hip|Jim Jones|We Fly High
2006|g|hip|Akon feat. Eminem|Smack That
2006|g|hip|Cassie|Me & U
2006|g|hip|Yung Joc|It's Goin' Down
2007|g|hip|Kanye West|Stronger
2007|g|hip|Soulja Boy Tell 'Em|Crank That (Soulja Boy)
2007|g|hip|T-Pain feat. Yung Joc|Buy U a Drank (Shawty Snappin')
2007|g|hip|Alicia Keys|No One
2007|g|hip|Chris Brown|Kiss Kiss
2007|g|hip|Fabolous feat. Ne-Yo|Make Me Better
2007|g|hip|Ne-Yo|Because of You
2007|g|hip|Mims|This Is Why I'm Hot
2008|g|hip|Lil Wayne|Lollipop
2008|g|hip|T.I. feat. Rihanna|Live Your Life
2008|g|hip|T.I.|Whatever You Like
2008|g|hip|Lil Wayne|A Milli
2008|g|hip|Flo Rida feat. T-Pain|Low
2008|g|hip|Beyoncé|Single Ladies (Put a Ring on It)
2008|g|hip|Kanye West|Love Lockdown
2008|g|hip|Estelle feat. Kanye West|American Boy
2009|g|hip|Jay-Z & Alicia Keys|Empire State of Mind
2009|g|hip|Drake|Best I Ever Had
2009|g|hip|Jay-Z feat. Rihanna & Kanye West|Run This Town
2009|g|hip|Jeremih|Birthday Sex
2009|g|hip|Eminem feat. Dr. Dre & 50 Cent|Crack a Bottle
2009|g|hip|Jay Sean feat. Lil Wayne|Down
2009|g|hip|Young Money feat. Lloyd|BedRock
2009|g|hip|Keri Hilson feat. Kanye West & Ne-Yo|Knock You Down
2010|g|hip|Eminem feat. Rihanna|Love the Way You Lie
2010|g|hip|Kanye West feat. Pusha T|Runaway
2010|g|hip|B.o.B feat. Bruno Mars|Nothin' on You
2010|g|hip|Rihanna|Rude Boy
2010|g|hip|Drake|Over
2010|g|hip|Eminem|Not Afraid
2010|g|hip|Trey Songz feat. Nicki Minaj|Bottoms Up
2010|g|hip|Usher feat. will.i.am|OMG
2011|g|hip|Nicki Minaj|Super Bass
2011|g|hip|Lil Wayne|How to Love
2011|g|hip|Drake|Headlines
2011|g|hip|The Weeknd|Wicked Games
2011|g|hip|Beyoncé|Love On Top
2011|g|hip|Tyga|Rack City
2011|g|hip|Wiz Khalifa|Black and Yellow
2011|g|hip|Chris Brown feat. Lil Wayne & Busta Rhymes|Look at Me Now
2012|g|hip|Kendrick Lamar|Swimming Pools (Drank)
2012|g|hip|Frank Ocean|Thinkin Bout You
2012|g|hip|2 Chainz feat. Kanye West|Birthday Song
2012|g|hip|Kanye West feat. Big Sean, Pusha T & 2 Chainz|Mercy
2012|g|hip|Drake feat. Rihanna|Take Care
2012|g|hip|Chief Keef|Love Sosa
2012|g|hip|Miguel|Adorn
2012|g|hip|Usher|Climax
2013|g|hip|Drake|Hold On, We're Going Home
2013|g|hip|Drake|Started from the Bottom
2013|g|hip|J. Cole feat. Miguel|Power Trip
2013|g|hip|Eminem|Rap God
2013|g|hip|Kendrick Lamar feat. Drake|Poetic Justice
2013|g|hip|Beyoncé feat. Jay-Z|Drunk in Love
2013|g|hip|Macklemore & Ryan Lewis|Thrift Shop
2013|g|hip|Macklemore & Ryan Lewis|Can't Hold Us
2014|g|hip|Iggy Azalea feat. Charli XCX|Fancy
2014|g|hip|Nicki Minaj|Anaconda
2014|g|hip|ILoveMakonnen feat. Drake|Tuesday
2014|g|hip|Rae Sremmurd|No Type
2014|g|hip|Kendrick Lamar|i
2014|g|hip|Chris Brown feat. Lil Wayne & Tyga|Loyal
2014|g|hip|Tinashe feat. ScHoolboy Q|2 On
2014|g|hip|Eminem feat. Rihanna|The Monster
2015|g|hip|Kendrick Lamar|Alright
2015|g|hip|Drake|Hotline Bling
2015|g|hip|The Weeknd|Can't Feel My Face
2015|g|hip|Silentó|Watch Me (Whip/Nae Nae)
2015|g|hip|Drake & Future|Jumpman
2015|g|hip|Rihanna|Bitch Better Have My Money
2015|g|hip|Fetty Wap feat. Remy Boyz|679
2015|g|hip|Fetty Wap|Trap Queen
2016|g|hip|Drake|One Dance
2016|g|hip|Rae Sremmurd feat. Gucci Mane|Black Beatles
2016|g|hip|Desiigner|Panda
2016|g|hip|Beyoncé|Formation
2016|g|hip|Kanye West|Famous
2016|g|hip|The Weeknd feat. Daft Punk|Starboy
2016|g|hip|Rihanna feat. Drake|Work
2016|g|hip|Chance the Rapper feat. 2 Chainz & Lil Wayne|No Problem
2017|g|hip|Kendrick Lamar|HUMBLE.
2017|g|hip|Cardi B|Bodak Yellow
2017|g|hip|Migos feat. Lil Uzi Vert|Bad and Boujee
2017|g|hip|Post Malone feat. 21 Savage|rockstar
2017|g|hip|Lil Uzi Vert|XO Tour Llif3
2017|g|hip|Future|Mask Off
2017|g|hip|Logic feat. Alessia Cara & Khalid|1-800-273-8255
2017|g|hip|French Montana feat. Swae Lee|Unforgettable
2018|g|hip|Drake|God's Plan
2018|g|hip|Travis Scott|SICKO MODE
2018|g|hip|Childish Gambino|This Is America
2018|g|hip|Drake|In My Feelings
2018|g|hip|Juice WRLD|Lucid Dreams
2018|g|hip|Kendrick Lamar & SZA|All the Stars
2018|g|hip|Post Malone feat. Ty Dolla $ign|Psycho
2018|g|hip|Ella Mai|Boo'd Up
2019|g|hip|Lil Nas X|Old Town Road
2019|g|hip|DaBaby|Suge
2019|g|hip|Megan Thee Stallion feat. Nicki Minaj & Ty Dolla $ign|Hot Girl Summer
2019|g|hip|Lil Tecca|Ransom
2019|g|hip|Travis Scott|HIGHEST IN THE ROOM
2019|g|hip|Khalid|Talk
2019|g|hip|Tyler, the Creator|EARFQUAKE
2019|g|hip|Post Malone|Wow.
2020|g|hip|DaBaby feat. Roddy Ricch|ROCKSTAR
2020|g|hip|Megan Thee Stallion|Savage
2020|g|hip|Cardi B feat. Megan Thee Stallion|WAP
2020|g|hip|Jack Harlow|WHATS POPPIN
2020|g|hip|Drake|Toosie Slide
2020|g|hip|Future feat. Drake|Life Is Good
2020|g|hip|Pop Smoke feat. Lil Baby & DaBaby|For the Night
2020|g|hip|Roddy Ricch|The Box
2021|g|hip|Lil Nas X|MONTERO (Call Me by Your Name)
2021|g|hip|Doja Cat feat. SZA|Kiss Me More
2021|g|hip|Drake feat. Future & Young Thug|Way 2 Sexy
2021|g|hip|Silk Sonic|Leave the Door Open
2021|g|hip|Polo G|RAPSTAR
2021|g|hip|Lil Nas X & Jack Harlow|INDUSTRY BABY
2021|g|hip|Masked Wolf|Astronaut in the Ocean
2021|g|hip|Cardi B|Up
2022|g|hip|Jack Harlow|First Class
2022|g|hip|Kendrick Lamar|N95
2022|g|hip|Future feat. Drake & Tems|WAIT FOR U
2022|g|hip|Steve Lacy|Bad Habit
2022|g|hip|Central Cee|Doja
2022|g|hip|Drake & 21 Savage|Rich Flex
2022|g|hip|Kodak Black|Super Gremlin
2022|g|hip|Latto|Big Energy
2023|g|hip|Doja Cat|Paint the Town Red
2023|g|hip|Metro Boomin, The Weeknd & 21 Savage|Creepin'
2023|g|hip|Travis Scott|FE!N
2023|g|hip|SZA|Snooze
2023|g|hip|Ice Spice & Nicki Minaj|Princess Diana
2023|g|hip|Lil Durk feat. J. Cole|All My Life
2023|g|hip|Drake feat. J. Cole|First Person Shooter
2023|g|hip|SZA|Kill Bill
2024|g|hip|Kendrick Lamar|Not Like Us
2024|g|hip|Tommy Richman|Million Dollar Baby
2024|g|hip|Future, Metro Boomin & Kendrick Lamar|Like That
2024|g|hip|SZA|Saturn
2024|g|hip|Kanye West & Ty Dolla $ign|CARNIVAL
2024|g|hip|Muni Long|Made for Me
2024|g|hip|Jack Harlow|Lovin On Me
2024|g|hip|The Weeknd & Playboi Carti|Timeless
1990|g|ele|Snap!|The Power
1990|g|ele|Deee-Lite|Groove Is in the Heart
1990|g|ele|Black Box|Everybody Everybody
1990|g|ele|C+C Music Factory|Gonna Make You Sweat (Everybody Dance Now)
1990|g|ele|Adamski|Killer
1990|g|ele|Enigma|Sadeness (Part I)
1990|g|ele|Technotronic|Get Up! (Before the Night Is Over)
1990|g|ele|Snap!|Ooops Up
1991|g|ele|2 Unlimited|Get Ready for This
1991|g|ele|Crystal Waters|Gypsy Woman (She's Homeless)
1991|g|ele|C+C Music Factory|Things That Make You Go Hmmm...
1991|g|ele|Moby|Go
1991|g|ele|The Prodigy|Charly
1991|g|ele|Massive Attack|Unfinished Sympathy
1991|g|ele|Rozalla|Everybody's Free (To Feel Good)
1991|g|ele|The KLF|Last Train to Trancentral
1992|g|ele|Snap!|Rhythm Is a Dancer
1992|g|ele|Dr. Alban|It's My Life
1992|g|ele|The Prodigy|Out of Space
1992|g|ele|The Shamen|Ebeneezer Goode
1992|g|ele|Captain Hollywood Project|More and More
1992|g|ele|Utah Saints|Something Good
1992|g|ele|Felix|Don't You Want Me
1992|g|ele|2 Unlimited|Twilight Zone
1993|g|ele|Haddaway|What Is Love
1993|g|ele|2 Unlimited|No Limit
1993|g|ele|Culture Beat|Mr. Vain
1993|g|ele|Haddaway|Life
1993|g|ele|2 Unlimited|Tribal Dance
1993|g|ele|Robin S.|Show Me Love
1993|g|ele|Cappella|U Got 2 Let the Music
1993|g|ele|Urban Cookie Collective|The Key the Secret
1994|g|ele|Corona|The Rhythm of the Night
1994|g|ele|Whigfield|Saturday Night
1994|g|ele|Ice MC|Think About the Way
1994|g|ele|Reel 2 Real feat. The Mad Stuntman|I Like to Move It
1994|g|ele|2 Unlimited|The Real Thing
1994|g|ele|The Prodigy|No Good (Start the Dance)
1994|g|ele|Real McCoy|Another Night
1994|g|ele|Rednex|Cotton Eye Joe
1995|g|ele|Robert Miles|Children
1995|g|ele|La Bouche|Be My Lover
1995|g|ele|Scatman John|Scatman (Ski-Ba-Bop-Ba-Dop-Bop)
1995|g|ele|Real McCoy|Run Away
1995|g|ele|Corona|Baby Baby
1995|g|ele|Everything but the Girl|Missing
1995|g|ele|Livin' Joy|Dreamer
1995|g|ele|Captain Jack|Captain Jack
1996|g|ele|Robert Miles|Fable
1996|g|ele|The Prodigy|Firestarter
1996|g|ele|The Prodigy|Breathe
1996|g|ele|Underworld|Born Slippy .NUXX
1996|g|ele|BBE|Seven Days and One Week
1996|g|ele|Faithless|Insomnia
1996|g|ele|Gala|Freed from Desire
1996|g|ele|Mr. President|Coco Jamboo
1997|g|ele|Daft Punk|Around the World
1997|g|ele|The Chemical Brothers|Block Rockin' Beats
1997|g|ele|The Prodigy|Smack My Bitch Up
1997|g|ele|Sash!|Encore une fois
1997|g|ele|Sash!|Ecuador
1997|g|ele|Bellini|Samba de Janeiro
1997|g|ele|Olive|You're Not Alone
1997|g|ele|Ultra Naté|Free
1998|g|ele|Mousse T. & Hot 'n' Juicy|Horny '98
1998|g|ele|Stardust|Music Sounds Better with You
1998|g|ele|Fatboy Slim|The Rockafeller Skank
1998|g|ele|Sash!|La Primavera
1998|g|ele|Vengaboys|We Like to Party! (The Vengabus)
1998|g|ele|Massive Attack|Teardrop
1998|g|ele|Tamperer feat. Maya|Feel It
1998|g|ele|DJ Quicksilver|Bellissima
1999|g|ele|Alice Deejay|Better Off Alone
1999|g|ele|ATB|9 PM (Till I Come)
1999|g|ele|Fatboy Slim|Praise You
1999|g|ele|Vengaboys|Boom, Boom, Boom, Boom!!
1999|g|ele|Mr. Oizo|Flat Beat
1999|g|ele|The Chemical Brothers|Hey Boy Hey Girl
1999|g|ele|Darude|Sandstorm
1999|g|ele|Eiffel 65|Blue (Da Ba Dee)
2000|g|ele|Daft Punk|One More Time
2000|g|ele|Modjo|Lady (Hear Me Tonight)
2000|g|ele|Spiller|Groovejet (If This Ain't Love)
2000|g|ele|Moby|Porcelain
2000|g|ele|Fragma|Toca's Miracle
2000|g|ele|ATC|Around the World (La La La La La)
2000|g|ele|Moby|Natural Blues
2000|g|ele|Bomfunk MC's|Freestyler
2001|g|ele|Daft Punk|Harder, Better, Faster, Stronger
2001|g|ele|Basement Jaxx|Where's Your Head At
2001|g|ele|Röyksopp|Eple
2001|g|ele|Kosheen|Hide U
2001|g|ele|Roger Sanchez|Another Chance
2001|g|ele|Fatboy Slim|Weapon of Choice
2001|g|ele|Ian Van Dahl|Castles in the Sky
2001|g|ele|Safri Duo|Played-A-Live (The Bongo Song)
2002|g|ele|DJ Sammy|Heaven
2002|g|ele|Moby|We Are All Made of Stars
2002|g|ele|Groove Coverage|Moonlight Shadow
2002|g|ele|Elvis vs. JXL|A Little Less Conversation
2002|g|ele|The Chemical Brothers|Star Guitar
2002|g|ele|Paul Oakenfold|Starry Eyed Surprise
2002|g|ele|Scooter|Nessaja
2002|g|ele|Sophie Ellis-Bextor|Murder on the Dancefloor
2003|g|ele|Room 5 feat. Oliver Cheatham|Make Luv
2003|g|ele|Tomcraft|Loneliness
2003|g|ele|Basement Jaxx feat. Lisa Kekaula|Good Luck
2003|g|ele|Benny Benassi|Satisfaction
2003|g|ele|Junior Senior|Move Your Feet
2003|g|ele|Tiësto|Traffic
2003|g|ele|Bob Sinclar|Kiss My Eyes
2003|g|ele|Panjabi MC|Mundian To Bach Ke
2004|g|ele|Eric Prydz|Call on Me
2004|g|ele|Mylo|Drop the Pressure
2004|g|ele|Shapeshifters|Lola's Theme
2004|g|ele|Tiësto feat. BT|Love Comes Again
2004|g|ele|Global Deejays|The Sound of San Francisco
2004|g|ele|Junior Jack|Stupidisco
2004|g|ele|O-Zone|Dragostea Din Tei
2004|g|ele|Uniting Nations|Out of Touch
2005|g|ele|Daft Punk|Robot Rock
2005|g|ele|Bob Sinclar|Love Generation
2005|g|ele|Tiësto|Adagio for Strings
2005|g|ele|Deep Dish|Say Hello
2005|g|ele|Freemasons|Love on My Mind
2005|g|ele|Daft Punk|Technologic
2005|g|ele|Bodyrockers|I Like the Way
2005|g|ele|Crazy Frog|Axel F
2006|g|ele|Cascada|Everytime We Touch
2006|g|ele|Bob Sinclar|Rock This Party (Everybody Dance Now)
2006|g|ele|Basshunter|Boten Anna
2006|g|ele|Fedde Le Grand|Put Your Hands Up for Detroit
2006|g|ele|Justice vs. Simian|We Are Your Friends
2006|g|ele|David Guetta vs. The Egg|Love Don't Let Me Go (Walking Away)
2006|g|ele|Sharam|PATT (Party All the Time)
2006|g|ele|Bob Sinclar feat. Steve Edwards|World, Hold On (Children of the Sky)
2007|g|ele|Justice|D.A.N.C.E.
2007|g|ele|Basshunter|Now You're Gone
2007|g|ele|Calvin Harris|Acceptable in the 80's
2007|g|ele|Calvin Harris|The Girls
2007|g|ele|Eric Prydz vs. Floyd|Proper Education
2007|g|ele|Axwell|I Found U
2007|g|ele|David Guetta feat. Cozi|Baby When the Light
2007|g|ele|Alex Gaudino feat. Crystal Waters|Destination Calabria
2008|g|ele|deadmau5 & Kaskade|I Remember
2008|g|ele|Martin Solveig|C'est la vie
2008|g|ele|Basshunter|All I Ever Wanted
2008|g|ele|Laurent Wolf feat. Eric Carter|No Stress
2008|g|ele|Sam Sparro|Black & Gold
2008|g|ele|Armin van Buuren feat. Sharon den Adel|In and Out of Love
2008|g|ele|Eric Prydz|Pjanoo
2008|g|ele|Guru Josh Project|Infinity 2008
2009|g|ele|David Guetta feat. Kelly Rowland|When Love Takes Over
2009|g|ele|David Guetta feat. Akon|Sexy Bitch
2009|g|ele|Calvin Harris|I'm Not Alone
2009|g|ele|Calvin Harris|Ready for the Weekend
2009|g|ele|deadmau5 feat. Rob Swire|Ghosts 'n' Stuff
2009|g|ele|The Prodigy|Omen
2009|g|ele|The Black Eyed Peas|I Gotta Feeling
2009|g|ele|Cascada|Evacuate the Dancefloor
2010|g|ele|Duck Sauce|Barbra Streisand
2010|g|ele|Swedish House Mafia feat. Pharrell|One (Your Name)
2010|g|ele|David Guetta feat. Kid Cudi|Memories
2010|g|ele|Yolanda Be Cool & DCUP|We No Speak Americano
2010|g|ele|Swedish House Mafia feat. Tinie Tempah|Miami 2 Ibiza
2010|g|ele|Martin Solveig & Dragonette|Hello
2010|g|ele|David Guetta & Chris Willis feat. Fergie & LMFAO|Gettin' Over You
2010|g|ele|Stromae|Alors on danse
2011|g|ele|Avicii|Levels
2011|g|ele|LMFAO|Party Rock Anthem
2011|g|ele|David Guetta feat. Sia|Titanium
2011|g|ele|Rihanna feat. Calvin Harris|We Found Love
2011|g|ele|David Guetta feat. Flo Rida & Nicki Minaj|Where Them Girls At
2011|g|ele|Swedish House Mafia|Save the World
2011|g|ele|Calvin Harris|Feel So Close
2011|g|ele|Example|Changed the Way You Kiss Me
2012|g|ele|Swedish House Mafia|Don't You Worry Child
2012|g|ele|Calvin Harris feat. Ne-Yo|Let's Go
2012|g|ele|Zedd feat. Foxes|Clarity
2012|g|ele|Nicky Romero & Avicii|I Could Be the One
2012|g|ele|David Guetta feat. Sia|She Wolf (Falling to Pieces)
2012|g|ele|Calvin Harris feat. Florence Welch|Sweet Nothing
2012|g|ele|Otto Knows|Million Voices
2012|g|ele|Icona Pop feat. Charli XCX|I Love It
2013|g|ele|Avicii|Wake Me Up
2013|g|ele|Daft Punk feat. Pharrell Williams|Get Lucky
2013|g|ele|Baauer|Harlem Shake
2013|g|ele|Avicii|Hey Brother
2013|g|ele|Calvin Harris feat. Ellie Goulding|I Need Your Love
2013|g|ele|Martin Garrix|Animals
2013|g|ele|Naughty Boy feat. Sam Smith|La La La
2013|g|ele|Duke Dumont feat. A*M*E|Need U (100%)
2014|g|ele|Calvin Harris|Summer
2014|g|ele|Clean Bandit feat. Jess Glynne|Rather Be
2014|g|ele|Calvin Harris feat. John Newman|Blame
2014|g|ele|Kiesza|Hideaway
2014|g|ele|Duke Dumont|I Got U
2014|g|ele|David Guetta feat. Sam Martin|Lovers on the Sun
2014|g|ele|Kygo feat. Conrad Sewell|Firestone
2014|g|ele|Lilly Wood & The Prick and Robin Schulz|Prayer in C
2015|g|ele|Major Lazer & DJ Snake|Lean On
2015|g|ele|Jack Ü feat. Justin Bieber|Where Are Ü Now
2015|g|ele|Kygo feat. Parson James|Stole the Show
2015|g|ele|Robin Schulz feat. Francesco Yates|Sugar
2015|g|ele|Felix Jaehn feat. Jasmine Thompson|Ain't Nobody (Loves Me Better)
2015|g|ele|Calvin Harris & Disciples|How Deep Is Your Love
2015|g|ele|Avicii|Waiting for Love
2015|g|ele|Lost Frequencies|Are You with Me
2016|g|ele|The Chainsmokers feat. Halsey|Closer
2016|g|ele|Calvin Harris feat. Rihanna|This Is What You Came For
2016|g|ele|The Chainsmokers feat. Daya|Don't Let Me Down
2016|g|ele|Major Lazer feat. Justin Bieber & MØ|Cold Water
2016|g|ele|DJ Snake feat. Justin Bieber|Let Me Love You
2016|g|ele|Mike Posner|I Took a Pill in Ibiza (Seeb Remix)
2016|g|ele|Martin Garrix & Bebe Rexha|In the Name of Love
2016|g|ele|Alan Walker|Faded
2017|g|ele|The Chainsmokers & Coldplay|Something Just like This
2017|g|ele|Kygo & Selena Gomez|It Ain't Me
2017|g|ele|Calvin Harris feat. Pharrell Williams, Katy Perry & Big Sean|Feels
2017|g|ele|Zedd & Alessia Cara|Stay
2017|g|ele|Marshmello feat. Khalid|Silence
2017|g|ele|Martin Garrix & Dua Lipa|Scared to Be Lonely
2017|g|ele|David Guetta feat. Justin Bieber|2U
2017|g|ele|Clean Bandit feat. Sean Paul & Anne-Marie|Rockabye
2018|g|ele|Calvin Harris & Dua Lipa|One Kiss
2018|g|ele|Marshmello & Bastille|Happier
2018|g|ele|Zedd, Maren Morris & Grey|The Middle
2018|g|ele|Marshmello & Anne-Marie|Friends
2018|g|ele|Clean Bandit feat. Demi Lovato|Solo
2018|g|ele|Calvin Harris & Sam Smith|Promises
2018|g|ele|David Guetta feat. Sia|Flames
2018|g|ele|Dynoro & Gigi D'Agostino|In My Mind
2019|g|ele|Avicii feat. Aloe Blacc|SOS
2019|g|ele|Marshmello feat. CHVRCHES|Here with Me
2019|g|ele|Calvin Harris & Rag'n'Bone Man|Giant
2019|g|ele|Kygo & Whitney Houston|Higher Love
2019|g|ele|Regard|Ride It
2019|g|ele|Meduza feat. Goodboys|Piece of Your Heart
2019|g|ele|The Chainsmokers feat. 5 Seconds of Summer|Who Do You Love
2019|g|ele|Martin Garrix feat. Macklemore & Patrick Stump|Summer Days
2020|g|ele|Joel Corry feat. MNEK|Head & Heart
2020|g|ele|Regard & Raye|Secrets
2020|g|ele|Joel Corry|Lonely
2020|g|ele|Tiësto|The Business
2020|g|ele|Clean Bandit & Mabel feat. 24kGoldn|Tick Tock
2020|g|ele|Calvin Harris & The Weeknd|Over Now
2020|g|ele|Kygo & OneRepublic|Lose Somebody
2020|g|ele|Topic & A7S|Breaking Me
2021|g|ele|Joel Corry, Raye & David Guetta|Bed
2021|g|ele|Elton John & Dua Lipa|Cold Heart (PNAU Remix)
2021|g|ele|Riton x Nightcrawlers feat. Mufasa & Hypeman|Friday
2021|g|ele|Becky Hill & David Guetta|Remember
2021|g|ele|Acraze feat. Cherish|Do It to It
2021|g|ele|Tiësto & Ava Max|The Motto
2021|g|ele|Imanbek & Byor|Belly Dancer
2021|g|ele|Fred again.. & The Blessed Madonna|Marea (We've Lost Dancing)
2022|g|ele|David Guetta & Bebe Rexha|I'm Good (Blue)
2022|g|ele|Tiësto feat. Tate McRae|10:35
2022|g|ele|Eliza Rose & Interplanetary Criminal|B.O.T.A. (Baddest of Them All)
2022|g|ele|LF System|Afraid to Feel
2022|g|ele|Calvin Harris, Dua Lipa & Young Thug|Potion
2022|g|ele|Oliver Tree & Robin Schulz|Miss You
2022|g|ele|Meduza & James Carter|Bad Memories
2022|g|ele|Tiësto & Charli XCX|Hot in It
2023|g|ele|Calvin Harris & Ellie Goulding|Miracle
2023|g|ele|Kenya Grace|Strangers
2023|g|ele|Peggy Gou|(It Goes Like) Nanana
2023|g|ele|Calvin Harris & Sam Smith|Desire
2023|g|ele|David Guetta, Anne-Marie & Coi Leray|Baby Don't Hurt Me
2023|g|ele|Skrillex, Fred again.. & Flowdan|Rumble
2023|g|ele|Cassö, Raye & D-Block Europe|Prada
2023|g|ele|Mau P|Drugs from Amsterdam
1996|g|lat|Los del Río|Macarena
1996|g|lat|Shakira|Estoy Aquí
1996|g|lat|Enrique Iglesias|Experiencia Religiosa
1996|g|lat|Fey|Azúcar Amargo
1996|g|lat|Chayanne|Volver a Nacer
1996|g|lat|Ricky Martin|María
1996|g|lat|Enrique Iglesias|Por Amarte
1996|g|lat|Luis Miguel|Cómo Es Posible Que a Mi Lado
1997|g|lat|Enrique Iglesias|Enamorado por Primera Vez
1997|g|lat|Enrique Iglesias|Sólo en Ti
1997|g|lat|Alejandro Sanz|Corazón Partío
1997|g|lat|Thalía|Amor a la Mexicana
1997|g|lat|Maná|Clavado en un Bar
1997|g|lat|Maná|En el Muelle de San Blas
1997|g|lat|Luis Miguel|Por Debajo de la Mesa
1997|g|lat|Marc Anthony|Y Hubo Alguien
1998|g|lat|Ricky Martin|La Copa de la Vida
1998|g|lat|Ricky Martin|Vuelve
1998|g|lat|Elvis Crespo|Suavemente
1998|g|lat|Shakira|Ciega, Sordomuda
1998|g|lat|Shakira|Ojos Así
1998|g|lat|Alejandro Fernández|Si Tú Supieras
1998|g|lat|Chayanne|Dejaría Todo
1998|g|lat|Chayanne|Atado a Tu Amor
1999|g|lat|Ricky Martin|Livin' la Vida Loca
1999|g|lat|Enrique Iglesias|Bailamos
1999|g|lat|Marc Anthony|I Need to Know
1999|g|lat|Shakira|Inevitable
1999|g|lat|Maná|Se Me Olvidó Otra Vez
1999|g|lat|Jennifer Lopez & Marc Anthony|No Me Ames
1999|g|lat|Luis Miguel|Amarte Es un Placer
1999|g|lat|Elvis Crespo|Píntame
2000|g|lat|Thalía|Arrasando
2000|g|lat|Christina Aguilera|Genio Atrapado
2000|g|lat|Enrique Iglesias|Be with You
2000|g|lat|Alejandro Sanz|El Alma al Aire
2000|g|lat|Alejandro Sanz|Cuando Nadie Me Ve
2000|g|lat|Paulina Rubio|Y Yo Sigo Aquí
2000|g|lat|Paulina Rubio|Lo Haré por Ti
2000|g|lat|Son by Four|A Puro Dolor
2001|g|lat|Shakira|Whenever, Wherever
2001|g|lat|Shakira|Te Aviso, Te Anuncio (Tango)
2001|g|lat|Juan Gabriel|Abrázame Muy Fuerte
2001|g|lat|Cristian Castro|Azul
2001|g|lat|Cristian Castro|Lloran las Rosas
2001|g|lat|Marc Anthony|Celos
2001|g|lat|Enrique Iglesias|Héroe
2001|g|lat|Ricky Martin & Christina Aguilera|Nobody Wants to Be Lonely
2002|g|lat|Las Ketchup|Aserejé
2002|g|lat|Juanes|A Dios le Pido
2002|g|lat|David Bisbal|Ave María
2002|g|lat|Chayanne|Torero
2002|g|lat|Ricardo Arjona|El Problema
2002|g|lat|Bacilos|Mi Primer Millón
2002|g|lat|Thalía|Tú y Yo
2002|g|lat|Sin Bandera|Entra en Mi Vida
2003|g|lat|Ricky Martin|Tal Vez
2003|g|lat|Sin Bandera|Mientes Tan Bien
2003|g|lat|Celia Cruz|Ríe y Llora
2003|g|lat|Don Omar|Dale Don Dale
2003|g|lat|Alejandro Sanz|No Es lo Mismo
2003|g|lat|La Oreja de Van Gogh|Puedes Contar Conmigo
2003|g|lat|La Oreja de Van Gogh|Rosas
2003|g|lat|Aventura|Obsesión
2004|g|lat|Daddy Yankee|Gasolina
2004|g|lat|Daddy Yankee|Lo Que Pasó, Pasó
2004|g|lat|N.O.R.E. feat. Daddy Yankee & Nina Sky|Oye Mi Canto
2004|g|lat|Juanes|Nada Valgo Sin Tu Amor
2004|g|lat|David Bisbal|Bulería
2004|g|lat|Alejandro Fernández|Me Dediqué a Perderte
2004|g|lat|Don Omar|Pobre Diabla
2004|g|lat|Bebe|Malo
2005|g|lat|Shakira feat. Alejandro Sanz|La Tortura
2005|g|lat|Shakira|No
2005|g|lat|Juanes|La Camisa Negra
2005|g|lat|Daddy Yankee|Rompe
2005|g|lat|Wisin & Yandel|Rakata
2005|g|lat|Calle 13|Atrévete-te-te
2005|g|lat|Aventura & Don Omar|Ella y Yo
2005|g|lat|Don Omar|Reggaetón Latino
2006|g|lat|Shakira feat. Wyclef Jean|Hips Don't Lie
2006|g|lat|Julieta Venegas|Me Voy
2006|g|lat|R.K.M & Ken-Y|Down
2006|g|lat|Don Omar|Angelito
2006|g|lat|Wisin & Yandel|Llamé pa' Verte
2006|g|lat|Tito El Bambino|Caile
2006|g|lat|RBD|Ser o Parecer
2006|g|lat|Maná|Labios Compartidos
2007|g|lat|Juanes|Me Enamora
2007|g|lat|Maná feat. Juan Luis Guerra|Bendita Tu Luz
2007|g|lat|Wisin & Yandel|Sexy Movimiento
2007|g|lat|Wisin & Yandel|Yo Te Quiero
2007|g|lat|Daddy Yankee|Impacto
2007|g|lat|Daddy Yankee|Ella Me Levantó
2007|g|lat|Juan Luis Guerra|La Llave de Mi Corazón
2007|g|lat|Enrique Iglesias|Dímelo
2008|g|lat|Enrique Iglesias|¿Dónde Están Corazón?
2008|g|lat|Camila|Todo Cambió
2008|g|lat|Wisin & Yandel|Me Estás Tentando
2008|g|lat|Jesse & Joy|Espacio Sideral
2008|g|lat|Maná|Si No Te Hubieras Ido
2008|g|lat|Flex|Te Quiero
2008|g|lat|Daddy Yankee|Llamado de Emergencia
2008|g|lat|Luis Fonsi|No Me Doy por Vencido
2009|g|lat|Shakira|Loba
2009|g|lat|David Bisbal|Esclavo de Sus Besos
2009|g|lat|Wisin & Yandel|Abusadora
2009|g|lat|Aventura|Por un Segundo
2009|g|lat|Aventura|El Perdedor
2009|g|lat|Don Omar|Virtual Diva
2009|g|lat|Alejandro Sanz feat. Alicia Keys|Looking for Paradise
2009|g|lat|Paulina Rubio|Ni Rosas Ni Juguetes
2010|g|lat|Shakira|Waka Waka (This Time for Africa)
2010|g|lat|Don Omar & Lucenzo|Danza Kuduro
2010|g|lat|Enrique Iglesias|Cuando Me Enamoro
2010|g|lat|Camila|Mientes
2010|g|lat|Prince Royce|Stand by Me
2010|g|lat|Prince Royce|Corazón Sin Cara
2010|g|lat|Shakira feat. El Cata|Loca
2010|g|lat|Chino & Nacho|Mi Niña Bonita
2011|g|lat|Don Omar|Taboo
2011|g|lat|Romeo Santos|You
2011|g|lat|Romeo Santos feat. Usher|Promise
2011|g|lat|Don Omar & Natti Natasha|Dutty Love
2011|g|lat|Maná|El Verdadero Amor Perdona
2011|g|lat|Jesse & Joy|¡Corre!
2011|g|lat|Calle 13|Latinoamérica
2011|g|lat|Shakira|Rabiosa
2012|g|lat|Prince Royce|Las Cosas Pequeñas
2012|g|lat|Prince Royce|Incondicional
2012|g|lat|Daddy Yankee|Limbo
2012|g|lat|Daddy Yankee|Lovumba
2012|g|lat|Wisin & Yandel|Algo Me Gusta de Ti
2012|g|lat|Don Omar|Hasta Que Salga el Sol
2012|g|lat|Carlos Vives|Volví a Nacer
2012|g|lat|Yandar & Yostin|Te Pintaron Pajaritos
2013|g|lat|Marc Anthony|Vivir Mi Vida
2013|g|lat|Pitbull|Echa Pa'lla (Manos Pa'rriba)
2013|g|lat|Romeo Santos|Propuesta Indecente
2013|g|lat|Wisin|Que Viva la Vida
2013|g|lat|Enrique Iglesias|Loco
2013|g|lat|Carlos Vives|Bailar Contigo
2013|g|lat|Carlos Vives|Como Le Gusta a Tu Cuerpo
2013|g|lat|Prince Royce|Darte un Beso
2014|g|lat|Enrique Iglesias|Bailando
2014|g|lat|J Balvin|Ay Vamos
2014|g|lat|J Balvin feat. Farruko|6 AM
2014|g|lat|Nicky Jam|Travesuras
2014|g|lat|Romeo Santos|Eres Mía
2014|g|lat|Romeo Santos feat. Drake|Odio
2014|g|lat|J Balvin|Tranquila
2014|g|lat|Shakira|Nunca Me Acuerdo de Olvidarte
2015|g|lat|Nicky Jam & Enrique Iglesias|El Perdón
2015|g|lat|Gente de Zona feat. Marc Anthony|La Gozadera
2015|g|lat|J Balvin|Ginza
2015|g|lat|Ricky Martin|La Mordidita
2015|g|lat|Maluma|Borró Cassette
2015|g|lat|Daddy Yankee|Sígueme y Te Sigo
2015|g|lat|Yandel|Encantadora
2015|g|lat|Farruko|Chillax
2016|g|lat|Carlos Vives & Shakira|La Bicicleta
2016|g|lat|Nicky Jam|Hasta el Amanecer
2016|g|lat|Enrique Iglesias feat. Wisin|Duele el Corazón
2016|g|lat|J Balvin|Bobo
2016|g|lat|Daddy Yankee|Shaky Shaky
2016|g|lat|CNCO|Reggaetón Lento (Bailemos)
2016|g|lat|Shakira feat. Maluma|Chantaje
2016|g|lat|Maluma|Cuatro Babys
2017|g|lat|Luis Fonsi feat. Daddy Yankee|Despacito
2017|g|lat|J Balvin & Willy William|Mi Gente
2017|g|lat|Maluma|Felices los 4
2017|g|lat|Shakira|Me Enamoré
2017|g|lat|Nicky Jam|El Amante
2017|g|lat|Becky G feat. Bad Bunny|Mayores
2017|g|lat|Natti Natasha & Ozuna|Criminal
2017|g|lat|Enrique Iglesias|Súbeme la Radio
2018|g|lat|Cardi B, Bad Bunny & J Balvin|I Like It
2018|g|lat|DJ Snake, Selena Gomez, Ozuna & Cardi B|Taki Taki
2018|g|lat|Daddy Yankee|Dura
2018|g|lat|Nicky Jam & J Balvin|X (Equis)
2018|g|lat|Bad Bunny feat. Drake|Mía
2018|g|lat|Becky G & Natti Natasha|Sin Pijama
2018|g|lat|Casper Mágico, Nio García, Darell, Nicky Jam, Ozuna & Bad Bunny|Te Boté (Remix)
2018|g|lat|Rosalía|Malamente
2019|g|lat|Rosalía & J Balvin|Con Altura
2019|g|lat|Daddy Yankee feat. Snow|Con Calma
2019|g|lat|Karol G & Nicki Minaj|Tusa
2019|g|lat|Sech feat. Darell|Otro Trago
2019|g|lat|Anuel AA, Daddy Yankee & Karol G feat. J Balvin & Ozuna|China
2019|g|lat|Bad Bunny & Tainy|Callaita
2019|g|lat|J Balvin & Bad Bunny|Qué Pretendes
2019|g|lat|Pedro Capó & Farruko|Calma (Remix)
2020|g|lat|Bad Bunny & Jhay Cortez|Dákiti
2020|g|lat|Bad Bunny|Safaera
2020|g|lat|Bad Bunny|Yo Perreo Sola
2020|g|lat|Rauw Alejandro|Tattoo
2020|g|lat|Maluma|Hawái
2020|g|lat|Karol G|Bichota
2020|g|lat|Camilo|Vida de Rico
2020|g|lat|Myke Towers & Juhn|Bandido
2021|g|lat|Rauw Alejandro|Todo de Ti
2021|g|lat|Farruko|Pepas
2021|g|lat|Bad Bunny|Yonaguni
2021|g|lat|Aventura & Bad Bunny|Volví
2021|g|lat|Karol G|El Makinon
2021|g|lat|Rauw Alejandro & Chencho Corleone|Desesperados
2021|g|lat|Sebastián Yatra & Myke Towers|Pareja del Año
2021|g|lat|Tainy, Bad Bunny & Julieta Venegas|Lo Siento BB:/
2022|g|lat|Bad Bunny|Tití Me Preguntó
2022|g|lat|Bad Bunny & Chencho Corleone|Me Porto Bonito
2022|g|lat|Manuel Turizo|La Bachata
2022|g|lat|Bad Bunny & Bomba Estéreo|Ojitos Lindos
2022|g|lat|Becky G & Karol G|MAMIII
2022|g|lat|Rosalía|DESPECHÁ
2022|g|lat|Karol G|Provenza
2022|g|lat|Bizarrap & Quevedo|Quevedo: Bzrp Music Sessions, Vol. 52
2023|g|lat|Karol G & Shakira|TQG
2023|g|lat|Bizarrap & Shakira|Shakira: Bzrp Music Sessions, Vol. 53
2023|g|lat|Grupo Frontera & Bad Bunny|un x100to
2023|g|lat|Eslabon Armado & Peso Pluma|Ella Baila Sola
2023|g|lat|Bad Bunny|WHERE SHE GOES
2023|g|lat|Bad Bunny|MONACO
2023|g|lat|Karol G|Mi Ex Tenía Razón
2023|g|lat|Yng Lvcas & Peso Pluma|La Bebé (Remix)
2024|g|lat|Karol G|Si Antes Te Hubiera Conocido
2024|g|lat|Shakira|Soltera
2024|g|lat|FloyyMenor & Cris MJ|Gata Only
2024|g|lat|Xavi|La Diabla
2024|g|lat|Feid & ATL Jacob|LUNA
2024|g|lat|Kapo|Ohnana
2024|g|lat|Luck Ra & KHEA|Hola Perdida
2024|g|lat|Rauw Alejandro & Bad Bunny|Qué Pasaría...
2025|g|lat|Bad Bunny|DtMF
2025|g|lat|Bad Bunny|BAILE INoLVIDABLE
2025|g|lat|Bad Bunny|NUEVAYoL
2025|g|lat|Bad Bunny|EoO
2025|g|lat|W Sound, Beéle & Ovy On The Drums|La Plena (W Sound 05)
2025|g|lat|Rels B|TU VAS SIN (fav)
2025|g|lat|Karol G|Latina Foreva
2025|g|lat|Karol G|Ivonny Bonita
2010|k|kpop|SHINee|Lucifer
2010|k|kpop|Girls' Generation|Oh!
2010|k|kpop|2NE1|Go Away
2010|k|kpop|f(x)|NU ABO
2010|k|kpop|G-Dragon|A Boy
2010|k|kpop|Super Junior|Bonamana
2010|k|kpop|miss A|Bad Girl Good Girl
2010|k|kpop|Girls' Generation|Run Devil Run
2010|k|kpop|KARA|Lupin
2010|k|kpop|2AM|Can't Let You Go Even If I Die
2011|k|kpop|BIGBANG|Tonight
2011|k|kpop|BIGBANG|Love Song
2011|k|kpop|T-ARA|Roly-Poly
2011|k|kpop|SISTAR|So Cool
2011|k|kpop|INFINITE|Be Mine
2011|k|kpop|Super Junior|Mr. Simple
2011|k|kpop|TVXQ|Keep Your Head Down
2011|k|kpop|4Minute|Mirror Mirror
2011|k|kpop|IU|You & I
2011|k|kpop|Wonder Girls|Be My Baby
2012|k|kpop|BIGBANG|Fantastic Baby
2012|k|kpop|BIGBANG|Monster
2012|k|kpop|EXO|MAMA
2012|k|kpop|SISTAR|Alone
2012|k|kpop|miss A|Touch
2012|k|kpop|T-ARA|Sexy Love
2012|k|kpop|INFINITE|The Chaser
2012|k|kpop|TVXQ|Catch Me
2012|k|kpop|BIGBANG|Bad Boy
2012|k|kpop|Wonder Girls|Like This
2013|k|kpop|Girls' Generation|I Got a Boy
2013|k|kpop|SISTAR|Give It to Me
2013|k|kpop|4Minute|What's Your Name?
2013|k|kpop|EXO|Growl
2013|k|kpop|EXO|Wolf
2013|k|kpop|BTS|No More Dream
2013|k|kpop|PSY|Gentleman
2013|k|kpop|SHINee|Dream Girl
2013|k|kpop|Taeyang|Ringa Linga
2013|k|kpop|f(x)|Rum Pum Pum Pum
2014|k|kpop|EXID|Up & Down
2014|k|kpop|KARA|Mamma Mia
2014|k|kpop|Girl's Day|Something
2014|k|kpop|Girls' Generation|Mr.Mr.
2014|k|kpop|AOA|Miniskirt
2014|k|kpop|BTS|Danger
2014|k|kpop|Apink|Mr. Chu
2014|k|kpop|Super Junior|Mamacita
2014|k|kpop|GOT7|A
2014|k|kpop|Taeyang|Eyes, Nose, Lips
2015|k|kpop|Red Velvet|Ice Cream Cake
2015|k|kpop|TWICE|Like Ooh-Ahh
2015|k|kpop|4Minute|Crazy
2015|k|kpop|BIGBANG|Bang Bang Bang
2015|k|kpop|BIGBANG|Bae Bae
2015|k|kpop|EXO|Call Me Baby
2015|k|kpop|BTS|Run
2015|k|kpop|GOT7|Just Right
2015|k|kpop|Girls' Generation|Party
2015|k|kpop|Super Junior|Devil
2016|k|kpop|TWICE|TT
2016|k|kpop|MAMAMOO|You're the Best
2016|k|kpop|BLACKPINK|Whistle
2016|k|kpop|AOA|Good Luck
2016|k|kpop|BTS|Blood Sweat & Tears
2016|k|kpop|EXO|Monster
2016|k|kpop|DEAN|Half Moon
2016|k|kpop|NCT U|The 7th Sense
2016|k|kpop|BIGBANG|FXXK IT
2016|k|kpop|Red Velvet|Russian Roulette
2017|k|kpop|TWICE|Likey
2017|k|kpop|TWICE|Knock Knock
2017|k|kpop|Red Velvet|Peek-A-Boo
2017|k|kpop|Dreamcatcher|Chase Me
2017|k|kpop|HyunA|Babe
2017|k|kpop|BTS|Spring Day
2017|k|kpop|BTS|DNA
2017|k|kpop|EXO|Ko Ko Bop
2017|k|kpop|MONSTA X|Dramarama
2017|k|kpop|Red Velvet|Red Flavor
2018|k|kpop|BLACKPINK|DDU-DU DDU-DU
2018|k|kpop|TWICE|What Is Love?
2018|k|kpop|GFRIEND|Time for the Moon Night
2018|k|kpop|MOMOLAND|BBoom BBoom
2018|k|kpop|BTS|Airplane pt.2
2018|k|kpop|iKON|Love Scenario
2018|k|kpop|EXO|Tempo
2018|k|kpop|(G)I-DLE|LATATA
2018|k|kpop|BTS|Fake Love
2018|k|kpop|PENTAGON|Shine
2019|k|kpop|BLACKPINK|Kill This Love
2019|k|kpop|ITZY|ICY
2019|k|kpop|Red Velvet|Psycho
2019|k|kpop|TWICE|Fancy
2019|k|kpop|EXO|Obsession
2019|k|kpop|BTS|Boy With Luv
2019|k|kpop|NCT 127|Superhuman
2019|k|kpop|TXT|Crown
2019|k|kpop|ITZY|DALLA DALLA
2019|k|kpop|(G)I-DLE|Senorita
`;

  const GENRES = {
    sert: 'Sertanejo', funk: 'Funk', pag: 'Pagode & Samba', mpb: 'MPB',
    rocknac: 'Rock Nacional', rapnac: 'Rap Nacional', popbr: 'Pop BR',
    pop: 'Pop', rock: 'Rock', hip: 'Hip-Hop & R&B', ele: 'Eletrônica', lat: 'Latino',
    kpop: 'K-pop'
  };

  // type: 'br' = só Brasil, 'mix' = Brasil x gringa, 'kpop' = só K-pop
  // br: 10 músicas brasileiras por ano; mix: 5 brasileiras (sorteadas entre as 10 do ano) x 5 gringas
  const CATEGORIES = [
    { key: 'br-todos', type: 'br', name: 'Todo o Brasil', genres: null },
    // off: true = categoria desligada (some da página inicial, mas as músicas e os votos continuam guardados)
    { key: 'br-x-gringa', type: 'mix', name: 'Brasil x Gringa', genres: null, off: true },
    { key: 'kpop', type: 'kpop', name: 'K-pop', genres: ['kpop'] }
  ];

  const MAX_OPTIONS = 10;

  function slug(s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  }

  // Hash estável (FNV-1a) para que todo mundo veja as mesmas opções em cada rodada.
  function hash(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }

  const SONGS = [];
  const SONG_BY_ID = {};
  SONGS_RAW.split('\n').forEach((line) => {
    const t = line.trim();
    if (!t) return;
    const [y, o, g, artist, title] = t.split('|');
    if (!GENRES[g]) throw new Error('Gênero desconhecido na linha: ' + t);
    const song = { id: slug(artist + '-' + title), year: Number(y), origin: o === 'b' ? 'br' : o === 'k' ? 'kpop' : 'gr', genre: g, artist, title };
    if (SONG_BY_ID[song.id]) throw new Error('Música repetida: ' + t);
    SONGS.push(song);
    SONG_BY_ID[song.id] = song;
  });

  function byHash(roundId) {
    return (a, b) => hash(roundId + a.id) - hash(roundId + b.id);
  }

  // Escolhe até `n` músicas revezando entre os gêneros, para nenhum dominar a rodada.
  function spread(list, n, roundId) {
    const sorted = list.slice().sort(byHash(roundId));
    const queues = {};
    sorted.forEach((s) => (queues[s.genre] = queues[s.genre] || []).push(s));
    const order = Object.keys(queues).sort((a, b) => hash(roundId + a) - hash(roundId + b));
    const picked = [];
    while (picked.length < n && order.some((g) => queues[g].length)) {
      for (const g of order) if (picked.length < n && queues[g].length) picked.push(queues[g].shift());
    }
    return picked.sort(byHash(roundId + 'order'));
  }

  function optionsFor(cat, year) {
    const roundId = cat.key + ':' + year;
    const inYear = SONGS.filter((s) => s.year === year && (!cat.genres || cat.genres.includes(s.genre)));
    let opts;
    if (cat.type === 'mix') {
      const br = spread(inYear.filter((s) => s.origin === 'br'), MAX_OPTIONS / 2, roundId);
      const gr = spread(inYear.filter((s) => s.origin === 'gr'), MAX_OPTIONS / 2, roundId);
      if (!br.length || !gr.length) return [];
      opts = br.concat(gr).sort(byHash(roundId + 'order'));
    } else {
      opts = spread(inYear.filter((s) => s.origin === cat.type), MAX_OPTIONS, roundId);
    }
    return opts.length >= 2 ? opts : [];
  }

  function roundsFor(catKey) {
    const cat = CATEGORIES.find((c) => c.key === catKey);
    if (!cat) return [];
    const years = [...new Set(SONGS.map((s) => s.year))].sort((a, b) => a - b);
    return years
      .map((year) => ({ id: cat.key + ':' + year, cat: cat.key, year, options: optionsFor(cat, year) }))
      .filter((r) => r.options.length);
  }

  const ROUNDS = {};
  CATEGORIES.forEach((c) => roundsFor(c.key).forEach((r) => { ROUNDS[r.id] = r; }));

  const api = { SONGS, SONG_BY_ID, GENRES, CATEGORIES, ROUNDS, roundsFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Game = api;
})(typeof window !== 'undefined' ? window : globalThis);
