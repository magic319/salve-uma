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
1990|b|sert|Chitãozinho & Xororó|Nuvem de Lágrimas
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
1999|b|pag|Soweto|Farol das Estrelas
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
2011|b|popbr|Claudia Leitte|Largadinho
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
2015|b|funk|MC Bin Laden|Tá Tranquilo, Tá Favorável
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
1970|g|rock|The Beatles|Let It Be
1970|g|pop|The Jackson 5|ABC
1970|g|pop|Simon & Garfunkel|Bridge Over Troubled Water
1970|g|rock|Black Sabbath|Paranoid
1970|g|hip|Diana Ross|Ain't No Mountain High Enough
1970|g|lat|José Feliciano|Feliz Navidad
1970|g|hip|James Brown|Get Up (I Feel Like Being a) Sex Machine
1970|g|hip|Edwin Starr|War
1970|g|pop|Elton John|Your Song
1970|g|pop|Carpenters|(They Long to Be) Close to You
1971|g|rock|Led Zeppelin|Stairway to Heaven
1971|g|pop|John Lennon|Imagine
1971|g|hip|Marvin Gaye|What's Going On
1971|g|pop|Don McLean|American Pie
1971|g|pop|John Denver|Take Me Home, Country Roads
1971|g|rock|The Rolling Stones|Brown Sugar
1971|g|hip|Bill Withers|Ain't No Sunshine
1971|g|rock|Rod Stewart|Maggie May
1971|g|rock|The Who|Baba O'Riley
1971|g|hip|Isaac Hayes|Theme from Shaft
1972|g|hip|Stevie Wonder|Superstition
1972|g|pop|Elton John|Rocket Man
1972|g|hip|Bill Withers|Lean on Me
1972|g|rock|Neil Young|Heart of Gold
1972|g|rock|Lou Reed|Walk on the Wild Side
1972|g|rock|Deep Purple|Smoke on the Water
1972|g|hip|The Temptations|Papa Was a Rollin' Stone
1972|g|hip|The Staple Singers|I'll Take You There
1972|g|pop|Carly Simon|You're So Vain
1972|g|rock|David Bowie|Starman
1973|g|rock|Aerosmith|Dream On
1973|g|pop|Billy Joel|Piano Man
1973|g|hip|Marvin Gaye|Let's Get It On
1973|g|pop|Dolly Parton|Jolene
1973|g|rock|Pink Floyd|Money
1973|g|pop|Elton John|Goodbye Yellow Brick Road
1973|g|hip|Gladys Knight & The Pips|Midnight Train to Georgia
1973|g|rock|Bob Dylan|Knockin' on Heaven's Door
1973|g|rock|Lynyrd Skynyrd|Free Bird
1973|g|rock|Steve Miller Band|The Joker
1974|g|rock|Lynyrd Skynyrd|Sweet Home Alabama
1974|g|pop|ABBA|Waterloo
1974|g|pop|Bob Marley & The Wailers|No Woman, No Cry
1974|g|hip|Carl Douglas|Kung Fu Fighting
1974|g|pop|Dolly Parton|I Will Always Love You
1974|g|rock|Queen|Killer Queen
1974|g|hip|George McCrae|Rock Your Baby
1974|g|rock|Bachman-Turner Overdrive|You Ain't Seen Nothing Yet
1974|g|pop|Harry Chapin|Cat's in the Cradle
1974|g|hip|Barry White|Can't Get Enough of Your Love, Babe
1975|g|rock|Queen|Bohemian Rhapsody
1975|g|rock|Bruce Springsteen|Born to Run
1975|g|rock|Pink Floyd|Wish You Were Here
1975|g|rock|Fleetwood Mac|Landslide
1975|g|pop|ABBA|Mamma Mia
1975|g|ele|KC and the Sunshine Band|That's the Way (I Like It)
1975|g|ele|Donna Summer|Love to Love You Baby
1975|g|pop|Glen Campbell|Rhinestone Cowboy
1975|g|rock|Eagles|One of These Nights
1975|g|hip|The Isley Brothers|Fight the Power
1976|g|pop|ABBA|Dancing Queen
1976|g|rock|Eagles|Hotel California
1976|g|rock|Fleetwood Mac|Go Your Own Way
1976|g|rock|Blue Öyster Cult|(Don't Fear) The Reaper
1976|g|rock|Queen|Somebody to Love
1976|g|rock|Sex Pistols|Anarchy in the U.K.
1976|g|rock|Boston|More Than a Feeling
1976|g|rock|Kansas|Carry On Wayward Son
1976|g|pop|ABBA|Fernando
1976|g|ele|Candi Staton|Young Hearts Run Free
1977|g|ele|Bee Gees|Stayin' Alive
1977|g|rock|Fleetwood Mac|Dreams
1977|g|ele|Donna Summer|I Feel Love
1977|g|rock|Queen|We Will Rock You
1977|g|rock|David Bowie|Heroes
1977|g|pop|Bob Marley & The Wailers|Three Little Birds
1977|g|rock|Electric Light Orchestra|Mr. Blue Sky
1977|g|rock|Queen|We Are the Champions
1977|g|rock|Sex Pistols|God Save the Queen
1977|g|pop|Bee Gees|How Deep Is Your Love
1978|g|hip|Earth, Wind & Fire|September
1978|g|ele|Chic|Le Freak
1978|g|ele|Gloria Gaynor|I Will Survive
1978|g|rock|Blondie|Heart of Glass
1978|g|pop|Kate Bush|Wuthering Heights
1978|g|ele|Village People|Y.M.C.A.
1978|g|rock|Dire Straits|Sultans of Swing
1978|g|rock|The Police|Roxanne
1978|g|rock|Queen|Don't Stop Me Now
1978|g|ele|Bee Gees|Night Fever
1979|g|rock|Pink Floyd|Another Brick in the Wall, Pt. 2
1979|g|pop|Michael Jackson|Don't Stop 'Til You Get Enough
1979|g|pop|Miki Matsubara|Stay With Me
1979|g|hip|The Sugarhill Gang|Rapper's Delight
1979|g|rock|The Clash|London Calling
1979|g|rock|AC/DC|Highway to Hell
1979|g|pop|The Buggles|Video Killed the Radio Star
1979|g|ele|Donna Summer|Hot Stuff
1979|g|rock|The Police|Message in a Bottle
1979|g|pop|ABBA|Gimme! Gimme! Gimme! (A Man After Midnight)
1980|g|rock|Queen|Another One Bites the Dust
1980|g|rock|AC/DC|Back in Black
1980|g|hip|Diana Ross|Upside Down
1980|g|hip|Kool & The Gang|Celebration
1980|g|ele|Lipps Inc.|Funkytown
1980|g|rock|Joy Division|Love Will Tear Us Apart
1980|g|rock|Motörhead|Ace of Spades
1980|g|rock|Ozzy Osbourne|Crazy Train
1980|g|rock|Blondie|Call Me
1980|g|pop|Bob Marley & The Wailers|Could You Be Loved
1981|g|rock|Journey|Don't Stop Believin'
1981|g|hip|Rick James|Super Freak
1981|g|pop|Phil Collins|In the Air Tonight
1981|g|hip|Luther Vandross|Never Too Much
1981|g|rock|Queen & David Bowie|Under Pressure
1981|g|pop|Kim Carnes|Bette Davis Eyes
1981|g|hip|Rick James|Give It to Me Baby
1981|g|hip|Earth, Wind & Fire|Let's Groove
1981|g|pop|The Specials|Ghost Town
1981|g|rock|Rush|Tom Sawyer
1982|g|pop|Michael Jackson|Billie Jean
1982|g|pop|Michael Jackson|Beat It
1982|g|rock|Survivor|Eye of the Tiger
1982|g|rock|Toto|Africa
1982|g|rock|The Clash|Should I Stay or Should I Go
1982|g|pop|Dexys Midnight Runners|Come On Eileen
1982|g|hip|Marvin Gaye|Sexual Healing
1982|g|pop|Prince|1999
1982|g|hip|Grandmaster Flash and the Furious Five|The Message
1982|g|hip|Afrika Bambaataa & The Soulsonic Force|Planet Rock
1983|g|pop|Eurythmics|Sweet Dreams (Are Made of This)
1983|g|rock|The Police|Every Breath You Take
1983|g|pop|Cyndi Lauper|Girls Just Want to Have Fun
1983|g|ele|New Order|Blue Monday
1983|g|pop|Lionel Richie|All Night Long (All Night)
1983|g|pop|Culture Club|Karma Chameleon
1983|g|pop|David Bowie|Let's Dance
1983|g|pop|Bonnie Tyler|Total Eclipse of the Heart
1983|g|rock|Van Halen|Jump
1983|g|pop|Nena|99 Luftballons
1984|g|pop|Prince & The Revolution|Purple Rain
1984|g|pop|Wham!|Last Christmas
1984|g|rock|Bryan Adams|Summer of '69
1984|g|pop|Wham!|Wake Me Up Before You Go-Go
1984|g|pop|Kenny Loggins|Footloose
1984|g|rock|Bruce Springsteen|Born in the U.S.A.
1984|g|pop|Sade|Smooth Operator
1984|g|pop|Madonna|Like a Virgin
1984|g|pop|Tina Turner|What's Love Got to Do with It
1984|g|pop|Prince & The Revolution|When Doves Cry
1985|g|pop|a-ha|Take On Me
1985|g|pop|Kate Bush|Running Up That Hill (A Deal with God)
1985|g|pop|Tears for Fears|Everybody Wants to Rule the World
1985|g|rock|Dire Straits|Money for Nothing
1985|g|rock|Simple Minds|Don't You (Forget About Me)
1985|g|pop|Pet Shop Boys|West End Girls
1985|g|rock|Starship|We Built This City
1985|g|pop|Whitney Houston|Saving All My Love for You
1985|g|pop|George Michael|Careless Whisper
1985|g|pop|Madonna|Into the Groove
1986|g|rock|Bon Jovi|Livin' on a Prayer
1986|g|rock|Europe|The Final Countdown
1986|g|pop|Prince & The Revolution|Kiss
1986|g|hip|Run-DMC feat. Aerosmith|Walk This Way
1986|g|pop|Madonna|Papa Don't Preach
1986|g|pop|Cyndi Lauper|True Colors
1986|g|pop|Madonna|La Isla Bonita
1986|g|pop|Janet Jackson|Nasty
1986|g|rock|Bon Jovi|You Give Love a Bad Name
1986|g|pop|The Bangles|Walk Like an Egyptian
1987|g|pop|Rick Astley|Never Gonna Give You Up
1987|g|pop|Whitney Houston|I Wanna Dance with Somebody (Who Loves Me)
1987|g|rock|Guns N' Roses|Sweet Child O' Mine
1987|g|rock|U2|With or Without You
1987|g|pop|Inner Circle|Bad Boys
1987|g|pop|Michael Jackson|The Way You Make Me Feel
1987|g|lat|Los Lobos|La Bamba
1987|g|rock|Def Leppard|Pour Some Sugar on Me
1987|g|pop|Michael Jackson|Bad
1987|g|pop|Bill Medley & Jennifer Warnes|(I've Had) The Time of My Life
1988|g|pop|Tracy Chapman|Fast Car
1988|g|hip|N.W.A|Straight Outta Compton
1988|g|rock|Poison|Every Rose Has Its Thorn
1988|g|rock|Metallica|One
1988|g|pop|Tracy Chapman|Give Me One Reason
1988|g|hip|Tone Lōc|Wild Thing
1988|g|hip|Rob Base & DJ E-Z Rock|It Takes Two
1988|g|pop|Bobby McFerrin|Don't Worry, Be Happy
1988|g|pop|Enya|Orinoco Flow
1988|g|pop|Whitney Houston|One Moment in Time
1989|g|pop|Madonna|Like a Prayer
1989|g|rock|The B-52's|Love Shack
1989|g|hip|Public Enemy|Fight the Power
1989|g|ele|Technotronic|Pump Up the Jam
1989|g|rock|Tom Petty|Free Fallin'
1989|g|ele|Depeche Mode|Personal Jesus
1989|g|hip|Soul II Soul|Back to Life (However Do You Want Me)
1989|g|hip|Vanilla Ice|Ice Ice Baby
1989|g|pop|Phil Collins|Another Day in Paradise
1989|g|lat|Kaoma|Lambada
1990|g|pop|Madonna|Vogue
1990|g|hip|MC Hammer|U Can't Touch This
1990|g|hip|A Tribe Called Quest|Can I Kick It?
1990|g|pop|Wilson Phillips|Hold On
1990|g|hip|Bell Biv DeVoe|Poison
1990|g|rock|AC/DC|Thunderstruck
1990|g|ele|Depeche Mode|Enjoy the Silence
1990|g|ele|C+C Music Factory|Gonna Make You Sweat (Everybody Dance Now)
1990|g|rock|Warrant|Cherry Pie
1990|g|rock|Scorpions|Wind of Change
1991|g|rock|Nirvana|Smells Like Teen Spirit
1991|g|rock|R.E.M.|Losing My Religion
1991|g|pop|Michael Jackson|Black or White
1991|g|rock|Metallica|Enter Sandman
1991|g|rock|Guns N' Roses|November Rain
1991|g|rock|Red Hot Chili Peppers|Under the Bridge
1991|g|pop|Michael Jackson|Remember the Time
1991|g|rock|Queen|The Show Must Go On
1991|g|hip|A Tribe Called Quest|Check the Rhime
1991|g|hip|Boyz II Men|Motownphilly
1992|g|pop|Whitney Houston|I Will Always Love You
1992|g|rock|Radiohead|Creep
1992|g|hip|Boyz II Men|End of the Road
1992|g|hip|Sir Mix-a-Lot|Baby Got Back
1992|g|rock|R.E.M.|Everybody Hurts
1992|g|hip|Dr. Dre feat. Snoop Dogg|Nuthin' but a 'G' Thang
1992|g|rock|Rage Against the Machine|Killing in the Name
1992|g|hip|Ice Cube|It Was a Good Day
1992|g|hip|SWV|Weak
1992|g|ele|Snap!|Rhythm Is a Dancer
1993|g|ele|Haddaway|What Is Love
1993|g|hip|A Tribe Called Quest|Electric Relaxation
1993|g|pop|UB40|(I Can't Help) Falling in Love with You
1993|g|rock|Nirvana|Heart-Shaped Box
1993|g|hip|Wu-Tang Clan|C.R.E.A.M.
1993|g|ele|Culture Beat|Mr. Vain
1993|g|hip|Snoop Dogg|Gin and Juice
1993|g|pop|Mariah Carey|Hero
1993|g|pop|Ace of Base|The Sign
1993|g|hip|Tevin Campbell|Can We Talk
1994|g|rock|Green Day|Basket Case
1994|g|rock|Soundgarden|Black Hole Sun
1994|g|rock|Oasis|Live Forever
1994|g|hip|The Notorious B.I.G.|Big Poppa
1994|g|pop|Mariah Carey|All I Want for Christmas Is You
1994|g|rock|Beck|Loser
1994|g|rock|The Cranberries|Zombie
1994|g|ele|Rednex|Cotton Eye Joe
1994|g|pop|Elton John|Can You Feel the Love Tonight
1994|g|hip|Nas|N.Y. State of Mind
1995|g|rock|Oasis|Wonderwall
1995|g|hip|Coolio feat. L.V.|Gangsta's Paradise
1995|g|pop|Mariah Carey|Fantasy
1995|g|rock|No Doubt|Don't Speak
1995|g|hip|2Pac feat. Dr. Dre|California Love
1995|g|rock|Alanis Morissette|You Oughta Know
1995|g|pop|Michael Jackson|You Are Not Alone
1995|g|hip|2Pac|Dear Mama
1995|g|hip|Shaggy|Boombastic
1995|g|hip|Montell Jordan|This Is How We Do It
1996|g|pop|Spice Girls|Wannabe
1996|g|hip|Fugees|Killing Me Softly with His Song
1996|g|hip|Blackstreet feat. Dr. Dre|No Diggity
1996|g|ele|The Prodigy|Firestarter
1996|g|pop|Jamiroquai|Virtual Insanity
1996|g|pop|The Cardigans|Lovefool
1996|g|hip|R. Kelly|I Believe I Can Fly
1996|g|hip|Mark Morrison|Return of the Mack
1996|g|hip|2Pac|Hit 'Em Up
1996|g|lat|Los del Río|Macarena
1997|g|rock|The Verve|Bitter Sweet Symphony
1997|g|pop|Celine Dion|My Heart Will Go On
1997|g|pop|Aqua|Barbie Girl
1997|g|hip|The Notorious B.I.G.|Mo Money Mo Problems
1997|g|pop|Natalie Imbruglia|Torn
1997|g|pop|Backstreet Boys|Everybody (Backstreet's Back)
1997|g|rock|Chumbawamba|Tubthumping
1997|g|rock|Blur|Song 2
1997|g|rock|Foo Fighters|Everlong
1997|g|hip|The Notorious B.I.G.|Hypnotize
1998|g|hip|2Pac feat. Talent|Changes
1998|g|pop|Britney Spears|...Baby One More Time
1998|g|rock|Goo Goo Dolls|Iris
1998|g|rock|Aerosmith|I Don't Want to Miss a Thing
1998|g|hip|Aaliyah|Are You That Somebody?
1998|g|ele|Eiffel 65|Blue (Da Ba Dee)
1998|g|ele|Stardust|Music Sounds Better with You
1998|g|hip|Lauryn Hill|Doo Wop (That Thing)
1998|g|pop|Cher|Believe
1998|g|hip|DMX|Ruff Ryders' Anthem
1999|g|pop|Santana feat. Rob Thomas|Smooth
1999|g|hip|TLC|No Scrubs
1999|g|pop|Backstreet Boys|I Want It That Way
1999|g|lat|Ricky Martin|Livin' la Vida Loca
1999|g|hip|Dr. Dre feat. Snoop Dogg|Still D.R.E.
1999|g|rock|Smash Mouth|All Star
1999|g|rock|Red Hot Chili Peppers|Scar Tissue
1999|g|pop|Jamiroquai|Canned Heat
1999|g|hip|Eminem|My Name Is
1999|g|hip|Destiny's Child|Say My Name
2000|g|rock|Linkin Park|In the End
2000|g|rock|Coldplay|Yellow
2000|g|hip|OutKast|Ms. Jackson
2000|g|pop|NSYNC|Bye Bye Bye
2000|g|ele|Modjo|Lady (Hear Me Tonight)
2000|g|hip|Eminem|The Real Slim Shady
2000|g|hip|Shaggy feat. Rikrok|It Wasn't Me
2000|g|hip|Alicia Keys|Fallin'
2000|g|pop|Britney Spears|Oops!... I Did It Again
2000|g|hip|Eminem feat. Dido|Stan
2001|g|hip|Destiny's Child|Survivor
2001|g|rock|System of a Down|Aerials
2001|g|lat|Shakira|Whenever, Wherever
2001|g|hip|Missy Elliott|Get Ur Freak On
2001|g|ele|Daft Punk|Harder, Better, Faster, Stronger
2001|g|rock|System of a Down|Chop Suey!
2001|g|rock|Nickelback|How You Remind Me
2001|g|hip|Mary J. Blige|Family Affair
2001|g|pop|Gorillaz|Clint Eastwood
2001|g|rock|Train|Drops of Jupiter (Tell Me)
2002|g|hip|Eminem|Lose Yourself
2002|g|hip|Nelly|Hot in Herre
2002|g|rock|Avril Lavigne|Complicated
2002|g|hip|Eminem|'Till I Collapse
2002|g|rock|Coldplay|The Scientist
2002|g|hip|Eminem|Without Me
2002|g|pop|Vanessa Carlton|A Thousand Miles
2002|g|pop|Justin Timberlake|Cry Me a River
2002|g|hip|Nelly feat. Kelly Rowland|Dilemma
2002|g|pop|Justin Timberlake|Rock Your Body
2003|g|hip|Beyoncé feat. Jay-Z|Crazy in Love
2003|g|hip|OutKast|Hey Ya!
2003|g|hip|Twista feat. Kanye West & Jamie Foxx|Slow Jamz
2003|g|hip|50 Cent|In da Club
2003|g|pop|Britney Spears|Toxic
2003|g|rock|Linkin Park|Numb
2003|g|rock|Evanescence|Bring Me to Life
2003|g|hip|50 Cent|21 Questions
2003|g|rock|The Killers|Mr. Brightside
2003|g|hip|The Black Eyed Peas|Where Is the Love?
2004|g|hip|Usher feat. Lil Jon & Ludacris|Yeah!
2004|g|pop|Maroon 5|This Love
2004|g|hip|Snoop Dogg feat. Pharrell|Drop It Like It's Hot
2004|g|rock|Green Day|American Idiot
2004|g|hip|Mario|Let Me Love You
2004|g|rock|Green Day|Boulevard of Broken Dreams
2004|g|rock|Slipknot|Duality
2004|g|rock|The Killers|Somebody Told Me
2004|g|hip|Kanye West|Jesus Walks
2004|g|hip|Alicia Keys|If I Ain't Got You
2005|g|hip|Kanye West feat. Jamie Foxx|Gold Digger
2005|g|pop|Madonna|Hung Up
2005|g|pop|Gorillaz|Feel Good Inc.
2005|g|rock|Nickelback|Photograph
2005|g|hip|Amerie|1 Thing
2005|g|hip|Keyshia Cole|Love
2005|g|hip|The Black Eyed Peas|Pump It
2005|g|pop|James Blunt|You're Beautiful
2005|g|pop|Sean Paul|Temperature
2005|g|pop|Daniel Powter|Bad Day
2006|g|lat|Shakira feat. Wyclef Jean|Hips Don't Lie
2006|g|hip|Gnarls Barkley|Crazy
2006|g|pop|Amy Winehouse|Rehab
2006|g|pop|Justin Timberlake|SexyBack
2006|g|rock|My Chemical Romance|Welcome to the Black Parade
2006|g|rock|Panic! at the Disco|I Write Sins Not Tragedies
2006|g|pop|Nelly Furtado feat. Timbaland|Promiscuous
2006|g|pop|Rihanna|SOS
2006|g|pop|Rascal Flatts|Life Is a Highway
2006|g|hip|Akon feat. Eminem|Smack That
2007|g|pop|Rihanna feat. Jay-Z|Umbrella
2007|g|hip|Timbaland feat. Keri Hilson|The Way I Are
2007|g|hip|Akon|Don't Matter
2007|g|pop|Timbaland feat. OneRepublic|Apologize
2007|g|pop|Nelly Furtado|Say It Right
2007|g|hip|Flo Rida feat. T-Pain|Low
2007|g|pop|Sean Kingston|Beautiful Girls
2007|g|hip|Kanye West feat. Dwele|Flashing Lights
2007|g|rock|Linkin Park|What I've Done
2007|g|hip|Kanye West|I Wonder
2008|g|hip|Beyoncé|Single Ladies (Put a Ring on It)
2008|g|pop|Lady Gaga|Poker Face
2008|g|rock|Coldplay|Viva la Vida
2008|g|hip|Kanye West|Heartless
2008|g|hip|Lil Wayne|A Milli
2008|g|pop|Katy Perry|Hot n Cold
2008|g|hip|Kid Cudi|Day 'n' Nite
2008|g|pop|Katy Perry|I Kissed a Girl
2008|g|hip|Ne-Yo|Closer
2008|g|pop|Rihanna|Disturbia
2009|g|pop|Lady Gaga|Bad Romance
2009|g|hip|Jay-Z feat. Alicia Keys|Empire State of Mind
2009|g|pop|Miley Cyrus|Party in the U.S.A.
2009|g|ele|Owl City|Fireflies
2009|g|hip|Flo Rida|Right Round
2009|g|pop|The Black Eyed Peas|I Gotta Feeling
2009|g|pop|Kesha|TiK ToK
2009|g|hip|K'naan|Wavin' Flag
2009|g|pop|Lady A|Need You Now
2009|g|hip|Drake feat. Kanye West, Lil Wayne & Eminem|Forever
2010|g|pop|Adele|Rolling in the Deep
2010|g|hip|Eminem feat. Rihanna|Love the Way You Lie
2010|g|pop|Bruno Mars|Just the Way You Are
2010|g|pop|Justin Bieber feat. Ludacris|Baby
2010|g|pop|Rihanna|Only Girl (In the World)
2010|g|pop|Katy Perry|Firework
2010|g|pop|Katy Perry feat. Snoop Dogg|California Gurls
2010|g|hip|B.o.B feat. Hayley Williams|Airplanes
2010|g|hip|Kanye West feat. Pusha T|Runaway
2010|g|rock|Foster the People|Pumped Up Kicks
2011|g|pop|Adele|Someone Like You
2011|g|pop|Bruno Mars|The Lazy Song
2011|g|pop|Rihanna feat. Calvin Harris|We Found Love
2011|g|hip|Jay-Z & Kanye West|Ni**as in Paris
2011|g|pop|Maroon 5 feat. Christina Aguilera|Moves Like Jagger
2011|g|lat|Jennifer Lopez feat. Pitbull|On the Floor
2011|g|pop|One Direction|What Makes You Beautiful
2011|g|pop|Christina Perri|A Thousand Years
2011|g|hip|Drake|Headlines
2011|g|pop|Gotye feat. Kimbra|Somebody That I Used to Know
2012|g|hip|Kendrick Lamar|Swimming Pools (Drank)
2012|g|pop|Rihanna|Diamonds
2012|g|pop|Bruno Mars|Locked Out of Heaven
2012|g|pop|fun. feat. Janelle Monáe|We Are Young
2012|g|pop|PSY|Gangnam Style
2012|g|pop|Adele|Skyfall
2012|g|pop|Carly Rae Jepsen|Call Me Maybe
2012|g|rock|The Neighbourhood|Sweater Weather
2012|g|pop|Maroon 5 feat. Wiz Khalifa|Payphone
2012|g|hip|Macklemore & Ryan Lewis feat. Wanz|Thrift Shop
2013|g|ele|Daft Punk feat. Pharrell Williams|Get Lucky
2013|g|ele|Avicii|Wake Me Up
2013|g|pop|Lorde|Royals
2013|g|pop|Katy Perry|Roar
2013|g|hip|Eminem feat. Rihanna|The Monster
2013|g|hip|Macklemore & Ryan Lewis feat. Ray Dalton|Can't Hold Us
2013|g|pop|Miley Cyrus|Wrecking Ball
2013|g|pop|P!nk feat. Nate Ruess|Just Give Me a Reason
2013|g|pop|John Newman|Love Me Again
2013|g|rock|Imagine Dragons|Demons
2014|g|pop|Mark Ronson feat. Bruno Mars|Uptown Funk
2014|g|pop|Taylor Swift|Shake It Off
2014|g|hip|The Weeknd|Often
2014|g|pop|Sia|Chandelier
2014|g|hip|Fetty Wap|Trap Queen
2014|g|pop|Maroon 5|Sugar
2014|g|pop|Ariana Grande & The Weeknd|Love Me Harder
2014|g|ele|Clean Bandit feat. Jess Glynne|Rather Be
2014|g|hip|J. Cole|No Role Modelz
2014|g|pop|Nico & Vinz|Am I Wrong
2015|g|hip|Drake|Hotline Bling
2015|g|pop|Justin Bieber|Love Yourself
2015|g|ele|Robin Schulz feat. Francesco Yates|Sugar
2015|g|ele|Major Lazer & DJ Snake feat. MØ|Lean On
2015|g|pop|The Weeknd|Can't Feel My Face
2015|g|hip|Wiz Khalifa feat. Charlie Puth|See You Again
2015|g|rock|Twenty One Pilots|Stressed Out
2015|g|hip|Kendrick Lamar|Alright
2015|g|rock|Tame Impala|The Less I Know the Better
2015|g|pop|The Weeknd|The Hills
2016|g|hip|Drake feat. Wizkid & Kyla|One Dance
2016|g|ele|The Chainsmokers feat. Halsey|Closer
2016|g|pop|Sia feat. Sean Paul|Cheap Thrills
2016|g|hip|Rae Sremmurd feat. Gucci Mane|Black Beatles
2016|g|hip|Frank Ocean|Pink + White
2016|g|ele|Calvin Harris feat. Rihanna|This Is What You Came For
2016|g|hip|Childish Gambino|Redbone
2016|g|hip|Post Malone feat. Quavo|Congratulations
2016|g|hip|Frank Ocean|Nights
2016|g|pop|The Weeknd feat. Daft Punk|I Feel It Coming
2017|g|lat|Luis Fonsi feat. Daddy Yankee|Despacito
2017|g|hip|Tyler, the Creator feat. Kali Uchis|See You Again
2017|g|hip|Kendrick Lamar|HUMBLE.
2017|g|hip|Post Malone feat. 21 Savage|Rockstar
2017|g|hip|Playboi Carti|Magnolia
2017|g|pop|Bruno Mars|That's What I Like
2017|g|hip|Lil Uzi Vert|XO Tour Llif3
2017|g|rock|Imagine Dragons|Believer
2017|g|pop|Sam Smith|Too Good at Goodbyes
2017|g|pop|Camila Cabello feat. Young Thug|Havana
2018|g|hip|Drake|God's Plan
2018|g|pop|MGMT|Little Dark Age
2018|g|hip|XXXTENTACION|SAD!
2018|g|hip|Travis Scott feat. Drake|SICKO MODE
2018|g|hip|Juice WRLD|Lucid Dreams
2018|g|hip|Post Malone & Swae Lee|Sunflower
2018|g|pop|Lady Gaga & Bradley Cooper|Shallow
2018|g|ele|Zedd, Maren Morris & Grey|The Middle
2018|g|ele|Calvin Harris & Dua Lipa|One Kiss
2018|g|pop|Joji|Slow Dancing in the Dark
2019|g|pop|Billie Eilish|bad guy
2019|g|pop|The Weeknd|Blinding Lights
2019|g|hip|Roddy Ricch|The Box
2019|g|hip|Tyler, the Creator|EARFQUAKE
2019|g|hip|Post Malone|Circles
2019|g|hip|Juice WRLD|Robbery
2019|g|pop|BTS feat. Halsey|Boy With Luv
2019|g|pop|Ariana Grande|7 rings
2019|g|hip|Travis Scott|HIGHEST IN THE ROOM
2019|g|pop|Halsey|Without Me
2020|g|pop|Glass Animals|Heat Waves
2020|g|pop|BTS|Dynamite
2020|g|pop|Dua Lipa|Levitating
2020|g|pop|The Weeknd|Save Your Tears
2020|g|lat|Bad Bunny & Jhay Cortez|DÁKITI
2020|g|hip|Pop Smoke feat. Lil Baby & DaBaby|For the Night
2020|g|pop|Dua Lipa|Break My Heart
2020|g|hip|DaBaby feat. Roddy Ricch|ROCKSTAR
2020|g|hip|Future feat. Drake|Life Is Good
2020|g|pop|Ariana Grande|positions
2021|g|hip|Justin Bieber feat. Daniel Caesar & Giveon|Peaches
2021|g|pop|Silk Sonic|Leave the Door Open
2021|g|hip|Lil Nas X|MONTERO (Call Me By Your Name)
2021|g|pop|Billie Eilish|Happier Than Ever
2021|g|pop|Doja Cat feat. SZA|Kiss Me More
2021|g|pop|Olivia Rodrigo|drivers license
2021|g|hip|Drake feat. Travis Scott|Fair Trade
2021|g|hip|Lil Nas X feat. Jack Harlow|INDUSTRY BABY
2021|g|pop|Olivia Rodrigo|good 4 u
2021|g|pop|The Kid LAROI & Justin Bieber|STAY
2022|g|pop|Harry Styles|As It Was
2022|g|pop|The Weeknd|Is There Someone Else?
2022|g|pop|Joji|Glimpse of Us
2022|g|hip|SZA|Snooze
2022|g|hip|Steve Lacy|Bad Habit
2022|g|hip|Metro Boomin feat. Future & Chris Brown|Superhero (Heroes & Villains)
2022|g|lat|Bad Bunny|Tití Me Preguntó
2022|g|pop|Taylor Swift|Anti-Hero
2022|g|hip|SZA|Kill Bill
2022|g|hip|Drake feat. 21 Savage|Jimmy Cooks
2023|g|pop|Jung Kook feat. Latto|Seven
2023|g|hip|Drake feat. Yeat|IDGAF
2023|g|lat|Eslabon Armado & Peso Pluma|Ella Baila Sola
2023|g|pop|Olivia Rodrigo|vampire
2023|g|hip|Doja Cat|Paint the Town Red
2023|g|hip|Drake feat. J. Cole|First Person Shooter
2023|g|hip|Travis Scott feat. Playboi Carti|FE!N
2023|g|pop|Miley Cyrus|Flowers
2023|g|pop|Rema & Selena Gomez|Calm Down
2023|g|pop|The Weeknd feat. Madonna & Playboi Carti|Popular
2024|g|pop|Sabrina Carpenter|Espresso
2024|g|hip|Kendrick Lamar|Not Like Us
2024|g|pop|Chappell Roan|Good Luck, Babe!
2024|g|pop|The Weeknd & Playboi Carti|Timeless
2024|g|pop|Billie Eilish|BIRDS OF A FEATHER
2024|g|pop|Teddy Swims|Lose Control
2024|g|rock|Benson Boone|Beautiful Things
2024|g|pop|Lady Gaga & Bruno Mars|Die With a Smile
2024|g|rock|Hozier|Too Sweet
2024|g|hip|Tyler, the Creator|Like Him
2025|g|pop|The Weeknd|Cry for Me
2025|g|pop|Alex Warren|Ordinary
2025|g|lat|Bad Bunny|DtMF
2025|g|hip|Playboi Carti & The Weeknd|RATHER LIE
2025|g|pop|HUNTR/X, EJAE, Audrey Nuna & REI AMI|Golden
2025|g|hip|Drake|NOKIA
2025|g|lat|Bad Bunny|BAILE INoLVIDABLE
2025|g|pop|Taylor Swift|The Fate of Ophelia
2025|g|hip|Kehlani|Folded
2025|g|rock|sombr|back to friends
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

  // type: 'br' = só Brasil, 'gr' = só gringa, 'mix' = Brasil x gringa, 'kpop' = só K-pop
  // br: 10 músicas brasileiras por ano; mix: 5 brasileiras (sorteadas entre as 10 do ano) x 5 gringas
  const CATEGORIES = [
    { key: 'br-todos', type: 'br', name: 'Todo o Brasil', genres: null },
    // off: true = categoria desligada (some da página inicial, mas as músicas e os votos continuam guardados)
    { key: 'br-x-gringa', type: 'mix', name: 'Brasil x Gringa', genres: null, off: true },
    { key: 'kpop', type: 'kpop', name: 'K-pop', genres: ['kpop'] },
    // Gringa: lista escolhida a dedo ano a ano, a partir de 1970. maxYear: anos depois disso ainda não foram revisados
    { key: 'gringa', type: 'gr', name: 'Gringa', genres: null }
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
      .filter((year) => !cat.maxYear || year <= cat.maxYear)
      .map((year) => ({ id: cat.key + ':' + year, cat: cat.key, year, options: optionsFor(cat, year) }))
      .filter((r) => r.options.length);
  }

  const ROUNDS = {};
  CATEGORIES.forEach((c) => roundsFor(c.key).forEach((r) => { ROUNDS[r.id] = r; }));

  const api = { SONGS, SONG_BY_ID, GENRES, CATEGORIES, ROUNDS, roundsFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Game = api;
})(typeof window !== 'undefined' ? window : globalThis);
