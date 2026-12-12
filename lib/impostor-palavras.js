/*
 * Impostor: as palavras de cada categoria, com a dica que o impostor recebe no lugar da palavra.
 * A dica tem que servir para a palavra certa E para várias outras da mesma categoria. É isso que
 * deixa o impostor disfarçar sem saber a resposta: "África" serve para Leão, Girafa, Zebra, Elefante.
 * Dica que entrega a palavra sozinha ("Kebab" para Turquia) estraga a rodada.
 * Formato: [palavra, dica]. Para tirar uma, é só apagar a linha.
 * Fica só no servidor: quem joga recebe a própria carta, nunca a lista.
 */
module.exports = {
  animais: { nome: 'Animais', emoji: '🐾', itens: [
    ['Leão', 'Felino'], ['Girafa', 'África'], ['Elefante', 'Grande'], ['Pinguim', 'Preto e branco'], ['Golfinho', 'Mar'],
    ['Tubarão', 'Dentes'], ['Cobra', 'Perigoso'], ['Coruja', 'Noite'], ['Macaco', 'Floresta'], ['Canguru', 'Pulo'],
    ['Cachorro', 'Estimação'], ['Gato', 'Bigode'], ['Galinha', 'Fazenda'], ['Vaca', 'Manchas'], ['Abelha', 'Voar'],
    ['Tartaruga', 'Ovo'], ['Papagaio', 'Colorido'], ['Zebra', 'Savana'], ['Polvo', 'Oceano'], ['Jacaré', 'Rio'],
    ['Borboleta', 'Jardim'], ['Coelho', 'Orelhas'], ['Urso', 'Inverno'], ['Morcego', 'Caverna'], ['Lobo', 'Selvagem'],
    ['Camelo', 'Deserto'], ['Flamingo', 'Pernas']
  ] },
  comidas: { nome: 'Comidas', emoji: '🍔', itens: [
    ['Pizza', 'Queijo'], ['Hambúrguer', 'Lanche'], ['Sushi', 'Arroz'], ['Brigadeiro', 'Festa'], ['Coxinha', 'Frango'],
    ['Pastel', 'Frito'], ['Feijoada', 'Panela'], ['Pão de queijo', 'Café da manhã'], ['Açaí', 'Gelado'], ['Lasanha', 'Forno'],
    ['Macarrão', 'Itália'], ['Sorvete', 'Verão'], ['Pipoca', 'Sofá'], ['Churrasco', 'Domingo'], ['Batata frita', 'Fast food'],
    ['Cachorro-quente', 'Rua'], ['Bolo de chocolate', 'Fatia'], ['Tapioca', 'Nordeste'], ['Miojo', 'Rápido'],
    ['Strogonoff', 'Almoço'], ['Panqueca', 'Enrolado'], ['Ovo frito', 'Frigideira'], ['Salada', 'Dieta'], ['Pudim', 'Sobremesa'],
    ['Taco', 'Picante']
  ] },
  objetos: { nome: 'Objetos', emoji: '🧰', itens: [
    ['Guarda-chuva', 'Abrir'], ['Relógio', 'Parede'], ['Óculos', 'Rosto'], ['Tesoura', 'Escola'], ['Escova de dente', 'Banheiro'],
    ['Travesseiro', 'Quarto'], ['Espelho', 'Vidro'], ['Chave', 'Bolso'], ['Mochila', 'Costas'], ['Vela', 'Luz'],
    ['Lâmpada', 'Teto'], ['Celular', 'Bateria'], ['Controle remoto', 'Botões'], ['Geladeira', 'Cozinha'], ['Ventilador', 'Calor'],
    ['Cadeira', 'Madeira'], ['Garfo', 'Mesa'], ['Caneta', 'Papel'], ['Martelo', 'Ferramenta'], ['Fone de ouvido', 'Música'],
    ['Sabonete', 'Cheiro'], ['Vassoura', 'Limpeza'], ['Microfone', 'Voz'], ['Bola', 'Redonda'], ['Carteira', 'Dinheiro']
  ] },
  lugares: { nome: 'Lugares', emoji: '📍', itens: [
    ['Praia', 'Verão'], ['Hospital', 'Emergência'], ['Escola', 'Uniforme'], ['Cinema', 'Ingresso'], ['Aeroporto', 'Mala'],
    ['Shopping', 'Compras'], ['Igreja', 'Casamento'], ['Academia', 'Suor'], ['Restaurante', 'Comida'], ['Supermercado', 'Carrinho'],
    ['Padaria', 'Café'], ['Estádio', 'Grito'], ['Zoológico', 'Animais'], ['Biblioteca', 'Silêncio'], ['Farmácia', 'Remédio'],
    ['Piscina', 'Água'], ['Prisão', 'Grade'], ['Cemitério', 'Flores'], ['Parque de diversões', 'Fila'], ['Banco', 'Dinheiro'],
    ['Hotel', 'Quarto'], ['Delegacia', 'Sirene'], ['Circo', 'Espetáculo'], ['Fazenda', 'Campo'], ['Museu', 'Antigo']
  ] },
  profissoes: { nome: 'Profissões', emoji: '👷', itens: [
    ['Médico', 'Jaleco'], ['Dentista', 'Cadeira'], ['Bombeiro', 'Sirene'], ['Policial', 'Farda'], ['Professor', 'Livros'],
    ['Cozinheiro', 'Avental'], ['Piloto de avião', 'Viagem'], ['Motorista de ônibus', 'Volante'], ['Advogado', 'Terno'], ['Padeiro', 'Madrugada'],
    ['Palhaço', 'Risada'], ['Mágico', 'Show'], ['Jogador de futebol', 'Treino'], ['Cantor', 'Palco'], ['Streamer', 'Fãs'],
    ['Astronauta', 'Capacete'], ['Carteiro', 'Rua'], ['Garçom', 'Gorjeta'], ['Cabeleireiro', 'Espelho'], ['Mecânico', 'Ferramenta'],
    ['Pedreiro', 'Força'], ['Juiz de futebol', 'Apito'], ['Fotógrafo', 'Casamento'], ['Veterinário', 'Vacina'], ['Salva-vidas', 'Sol']
  ] },
  esportes: { nome: 'Esportes', emoji: '🏅', itens: [
    ['Futebol', 'Gol'], ['Vôlei', 'Rede'], ['Basquete', 'Quadra'], ['Tênis', 'Saque'], ['Natação', 'Fôlego'],
    ['Boxe', 'Luvas'], ['Fórmula 1', 'Velocidade'], ['Skate', 'Manobra'], ['Surfe', 'Prancha'], ['Judô', 'Luta'],
    ['Golfe', 'Taco'], ['Ciclismo', 'Rodas'], ['Corrida', 'Chegada'], ['Handebol', 'Arremesso'], ['Xadrez', 'Estratégia'],
    ['Sinuca', 'Mesa'], ['Boliche', 'Pista'], ['Beisebol', 'Rebater'], ['Futebol americano', 'Capacete'], ['Ginástica', 'Equilíbrio'],
    ['Esgrima', 'Duelo'], ['Hipismo', 'Salto'], ['Patinação', 'Gelo'], ['Arco e flecha', 'Mira'], ['Escalada', 'Altura']
  ] },
  animes: { nome: 'Animes', emoji: '🍥', itens: [
    ['Naruto', 'Ninja'], ['Goku', 'Cabelo espetado'], ['Luffy', 'Pirata'], ['Pikachu', 'Amarelo'], ['Sasuke', 'Vingança'],
    ['Vegeta', 'Rival'], ['Zoro', 'Espadas'], ['Tanjiro', 'Família'], ['Nezuko', 'Irmã'], ['Eren', 'Liberdade'],
    ['Mikasa', 'Soldado'], ['Light Yagami', 'Justiça'], ['L', 'Gênio'], ['Saitama', 'Herói'], ['Gon', 'Aventura'],
    ['Itachi', 'Clã'], ['Kakashi', 'Professor'], ['Gojo', 'Olhos'], ['Ash', 'Viagem'], ['Sailor Moon', 'Transformação'],
    ['Seiya', 'Armadura'], ['Edward Elric', 'Metal'], ['Deku', 'Poder'], ['Levi', 'Capitão']
  ] },
  celebridades: { nome: 'Celebridades', emoji: '🌟', itens: [
    ['Taylor Swift', 'Turnê'], ['Beyoncé', 'Diva'], ['Kim Kardashian', 'Influencer'], ['Elon Musk', 'Bilionário'], ['Mark Zuckerberg', 'Tecnologia'],
    ['Leonardo DiCaprio', 'Oscar'], ['The Rock', 'Luta'], ['Will Smith', 'Polêmica'], ['Johnny Depp', 'Chapéu'], ['Brad Pitt', 'Galã'],
    ['Rihanna', 'Maquiagem'], ['Lady Gaga', 'Excêntrica'], ['Michael Jackson', 'Dança'], ['Barack Obama', 'Discurso'], ['MrBeast', 'YouTube'],
    ['Shakira', 'Cantora'], ['Justin Bieber', 'Fãs'], ['Keanu Reeves', 'Ação'], ['Tom Cruise', 'Dublê'], ['Zendaya', 'Tapete vermelho'],
    ['Bill Gates', 'Empresário'], ['Jeff Bezos', 'Careca'], ['Rainha Elizabeth', 'Coroa'], ['Albert Einstein', 'Gênio']
  ] },
  cantores: { nome: 'Cantores', emoji: '🎤', itens: [
    ['Anitta', 'Funk'], ['Ivete Sangalo', 'Carnaval'], ['Gusttavo Lima', 'Sertanejo'], ['Marília Mendonça', 'Sofrência'], ['Roberto Carlos', 'Rei'],
    ['Ludmilla', 'Pagode'], ['Luan Santana', 'Galã'], ['Pabllo Vittar', 'Brilho'], ['Zeca Pagodinho', 'Samba'], ['Caetano Veloso', 'MPB'],
    ['Gilberto Gil', 'Bahia'], ['Ana Castela', 'Chapéu'], ['Djavan', 'Poesia'], ['Seu Jorge', 'Voz grave'], ['Bruno Mars', 'Dançante'],
    ['Ed Sheeran', 'Violão'], ['Billie Eilish', 'Cabelo colorido'], ['Ariana Grande', 'Voz aguda'], ['Bad Bunny', 'Reggaeton'], ['The Weeknd', 'Noite'],
    ['Drake', 'Rap'], ['Adele', 'Balada'], ['Dua Lipa', 'Pop'], ['Eminem', 'Rima']
  ] },
  brasileiros: { nome: 'Brasileiros famosos', emoji: '🇧🇷', itens: [
    ['Silvio Santos', 'Televisão'], ['Faustão', 'Domingo'], ['Ana Maria Braga', 'Loira'], ['Casimiro', 'Live'], ['Gkay', 'Festa'],
    ['Whindersson Nunes', 'Humor'], ['Felipe Neto', 'YouTube'], ['Luciano Huck', 'Reforma'], ['Ayrton Senna', 'Capacete'], ['Gisele Bündchen', 'Modelo'],
    ['Galvão Bueno', 'Voz'], ['Juliette', 'Reality'], ['Carlinhos Maia', 'Stories'], ['Virginia Fonseca', 'Influencer'], ['Paulo Gustavo', 'Comédia'],
    ['William Bonner', 'Jornal'], ['Gaules', 'Games'], ['Alanzoka', 'Terror'], ['Cellbit', 'Mistério'], ['Ratinho', 'Popular'],
    ['Renato Aragão', 'Anos 80'], ['Xuxa', 'Infantil'], ['Rodrigo Faro', 'Dança'], ['Tiago Leifert', 'Apresentador']
  ] },
  jogadores: { nome: 'Jogadores de futebol', emoji: '⚽', itens: [
    ['Neymar', 'Drible'], ['Messi', 'Canhoto'], ['Cristiano Ronaldo', 'Abdômen'], ['Pelé', 'Rei'], ['Ronaldinho', 'Sorriso'],
    ['Ronaldo Fenômeno', 'Copa de 2002'], ['Vinícius Jr.', 'Real Madrid'], ['Mbappé', 'Velocidade'], ['Haaland', 'Gols'], ['Kaká', 'Bola de Ouro'],
    ['Romário', 'Política'], ['Zico', 'Camisa 10'], ['Marta', 'Rainha'], ['Endrick', 'Jovem'], ['Gabigol', 'Comemoração'],
    ['Casemiro', 'Volante'], ['Alisson', 'Goleiro'], ['Rogério Ceni', 'São Paulo'], ['Hulk', 'Força'], ['Lamine Yamal', 'Barcelona'],
    ['Maradona', 'Polêmica'], ['Zidane', 'Careca'], ['Lewandowski', 'Artilheiro'], ['Salah', 'Liverpool'], ['Garrincha', 'Pernas']
  ] },
  filmes: { nome: 'Filmes e séries', emoji: '🎬', itens: [
    ['Titanic', 'Romance'], ['Harry Potter', 'Magia'], ['Star Wars', 'Espaço'], ['Vingadores', 'Heróis'], ['Toy Story', 'Pixar'],
    ['O Rei Leão', 'Disney'], ['Frozen', 'Neve'], ['Shrek', 'Princesa'], ['Stranger Things', 'Anos 80'], ['Round 6', 'Jogo'],
    ['La Casa de Papel', 'Assalto'], ['Breaking Bad', 'Professor'], ['Friends', 'Sitcom'], ['Game of Thrones', 'Dragões'], ['Os Simpsons', 'Desenho'],
    ['Bob Esponja', 'Mar'], ['Procurando Nemo', 'Pai'], ['Jurassic Park', 'Ilha'], ['Homem-Aranha', 'Nova York'], ['Batman', 'Bilionário'],
    ['Velozes e Furiosos', 'Carros'], ['Cidade de Deus', 'Rio de Janeiro'], ['Tropa de Elite', 'Polícia'], ['Chaves', 'Humor'], ['Carros', 'Corrida']
  ] },
  games: { nome: 'Games', emoji: '🎮', itens: [
    ['Minecraft', 'Blocos'], ['Fortnite', 'Battle royale'], ['Free Fire', 'Celular'], ['GTA', 'Cidade'], ['FIFA', 'Futebol'],
    ['Among Us', 'Nave'], ['Roblox', 'Avatar'], ['League of Legends', 'Tóxico'], ['Counter-Strike', 'Bomba'], ['Valorant', 'Tiro'],
    ['Pokémon', 'Monstrinhos'], ['Super Mario', 'Nintendo'], ['Sonic', 'Velocidade'], ['Tetris', 'Peças'], ['Pac-Man', 'Fliperama'],
    ['Clash Royale', 'Cartas'], ['The Sims', 'Casa'], ['Call of Duty', 'Guerra'], ['Zelda', 'Espada'], ['God of War', 'Machado'],
    ['Mortal Kombat', 'Luta'], ['Subway Surfers', 'Correr'], ['Candy Crush', 'Combinar'], ['Resident Evil', 'Zumbis'], ['Fall Guys', 'Obstáculos']
  ] },
  marcas: { nome: 'Marcas', emoji: '🏷️', itens: [
    ['Coca-Cola', 'Refrigerante'], ["McDonald's", 'Batata'], ['Nike', 'Tênis'], ['Apple', 'Celular'], ['Samsung', 'Televisão'],
    ['Netflix', 'Série'], ['Google', 'Internet'], ['Havaianas', 'Verão'], ['Nubank', 'Cartão'], ['Lego', 'Brinquedo'],
    ['Disney', 'Princesas'], ['Adidas', 'Uniforme'], ['iFood', 'Entrega'], ['Uber', 'Aplicativo'], ['Burger King', 'Lanche'],
    ['Ferrari', 'Vermelho'], ['Nintendo', 'Videogame'], ['PlayStation', 'Controle'], ['Guaraná Antarctica', 'Brasil'], ['Nescau', 'Chocolate'],
    ['Mercado Livre', 'Amarelo'], ['Spotify', 'Música'], ['Shopee', 'Compras'], ['Natura', 'Perfume'], ['Bis', 'Doce']
  ] },
  paises: { nome: 'Países', emoji: '🌍', itens: [
    ['Brasil', 'Futebol'], ['Argentina', 'Churrasco'], ['Japão', 'Ilha'], ['China', 'Populoso'], ['Estados Unidos', 'Potência'],
    ['França', 'Moda'], ['Itália', 'Vinho'], ['Egito', 'Deserto'], ['México', 'Pimenta'], ['Portugal', 'Navegação'],
    ['Austrália', 'Praia'], ['Índia', 'Especiarias'], ['Rússia', 'Frio'], ['Canadá', 'Neve'], ['Alemanha', 'Cerveja'],
    ['Espanha', 'Festa'], ['Inglaterra', 'Chá'], ['Grécia', 'Mitologia'], ['Holanda', 'Flores'], ['Coreia do Sul', 'Tecnologia'],
    ['Jamaica', 'Velocidade'], ['Suíça', 'Montanhas'], ['Peru', 'Ruínas'], ['Cuba', 'Caribe'], ['Turquia', 'Tapete']
  ] }
};
