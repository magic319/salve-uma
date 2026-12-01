/*
 * Palavras do "Desenha aí" e da "Mímica", separadas por tema. Uma por item; para tirar, é só apagar.
 */
window.PALAVRAS_DESENHO = {
  objetos: ['Guarda-chuva', 'Óculos', 'Tesoura', 'Relógio', 'Chave', 'Cadeira', 'Escada', 'Vela', 'Lâmpada', 'Mochila', 'Bicicleta', 'Avião', 'Foguete', 'Navio', 'Telefone', 'Televisão', 'Controle remoto', 'Violão', 'Bateria', 'Microfone', 'Fone de ouvido', 'Câmera', 'Pipa', 'Balão', 'Coroa', 'Espada', 'Martelo', 'Vassoura', 'Escova de dente', 'Sabonete', 'Cama', 'Sofá', 'Geladeira', 'Ventilador', 'Bola de futebol', 'Troféu', 'Carta', 'Presente', 'Âncora', 'Bússola'],
  animais: ['Cachorro', 'Gato', 'Peixe', 'Tubarão', 'Baleia', 'Polvo', 'Caranguejo', 'Tartaruga', 'Cobra', 'Jacaré', 'Sapo', 'Elefante', 'Girafa', 'Leão', 'Macaco', 'Zebra', 'Cavalo', 'Vaca', 'Porco', 'Galinha', 'Pato', 'Coruja', 'Pinguim', 'Papagaio', 'Borboleta', 'Abelha', 'Aranha', 'Formiga', 'Caracol', 'Coelho', 'Rato', 'Morcego', 'Dinossauro', 'Unicórnio', 'Dragão'],
  comida: ['Pizza', 'Hambúrguer', 'Cachorro-quente', 'Sorvete', 'Bolo', 'Pipoca', 'Ovo frito', 'Banana', 'Melancia', 'Abacaxi', 'Morango', 'Uva', 'Cenoura', 'Milho', 'Pão', 'Queijo', 'Coxinha', 'Pastel', 'Brigadeiro', 'Espetinho', 'Sushi', 'Batata frita', 'Donut', 'Pirulito', 'Café', 'Chocolate', 'Cerveja', 'Coco', 'Taco', 'Macarrão'],
  lugares: ['Praia', 'Castelo', 'Igreja', 'Escola', 'Hospital', 'Farol', 'Ilha', 'Vulcão', 'Montanha', 'Cachoeira', 'Deserto', 'Pirâmide', 'Estádio', 'Circo', 'Fazenda', 'Cidade', 'Ponte', 'Casa na árvore', 'Iglu', 'Cristo Redentor', 'Torre Eiffel', 'Prisão', 'Cemitério', 'Parque de diversões', 'Supermercado'],
  natureza: ['Sol', 'Lua', 'Estrela', 'Nuvem', 'Chuva', 'Raio', 'Arco-íris', 'Neve', 'Boneco de neve', 'Árvore', 'Flor', 'Cacto', 'Folha', 'Coqueiro', 'Fogo', 'Onda', 'Tornado', 'Planeta', 'Cometa', 'Eclipse'],
  diversos: ['Fantasma', 'Robô', 'Alienígena', 'Pirata', 'Princesa', 'Bruxa', 'Palhaço', 'Astronauta', 'Super-herói', 'Zumbi', 'Sereia', 'Vampiro', 'Ninja', 'Papai Noel', 'Coelhinho da Páscoa', 'Coração partido', 'Selfie', 'Wi-Fi', 'Videogame', 'Carnaval']
};
window.TEMAS_DESENHO = { objetos: 'Objetos', animais: 'Animais', comida: 'Comida', lugares: 'Lugares', natureza: 'Natureza', diversos: 'Personagens e mais' };

window.PALAVRAS_MIMICA = {
  acoes: ['Dormir', 'Nadar', 'Cozinhar', 'Dirigir', 'Escovar os dentes', 'Tomar banho', 'Dançar', 'Cantar', 'Chorar', 'Rir', 'Espirrar', 'Bocejar', 'Pescar', 'Pular corda', 'Andar de bicicleta', 'Passar roupa', 'Lavar louça', 'Tirar uma selfie', 'Mandar áudio', 'Digitar no celular', 'Pintar a parede', 'Plantar', 'Escalar', 'Surfar', 'Esquiar', 'Remar', 'Fazer flexão', 'Abraçar', 'Assoviar', 'Maquiar'],
  profissoes: ['Médico', 'Dentista', 'Bombeiro', 'Policial', 'Professor', 'Cozinheiro', 'Garçom', 'Motorista', 'Piloto de avião', 'Cabeleireiro', 'Pedreiro', 'Pintor', 'Fotógrafo', 'Jogador de futebol', 'Goleiro', 'Juiz de futebol', 'Mágico', 'Palhaço', 'Maestro', 'DJ', 'Streamer', 'Carteiro', 'Astronauta', 'Salva-vidas', 'Mecânico'],
  animais: ['Macaco', 'Galinha', 'Cachorro', 'Gato', 'Cobra', 'Elefante', 'Canguru', 'Pinguim', 'Coelho', 'Caranguejo', 'Sapo', 'Leão', 'Peixe', 'Pato', 'Cavalo', 'Gorila', 'Borboleta', 'Polvo', 'Tartaruga', 'Bicho-preguiça'],
  esportes: ['Futebol', 'Vôlei', 'Basquete', 'Tênis', 'Boxe', 'Natação', 'Golfe', 'Boliche', 'Skate', 'Ciclismo', 'Arco e flecha', 'Levantamento de peso', 'Corrida', 'Ginástica', 'Judô', 'Pingue-pongue', 'Beisebol', 'Patinação', 'Karatê', 'Corrida com obstáculos'],
  personagens: ['Homem-Aranha', 'Super-Homem', 'Batman', 'Hulk', 'Harry Potter', 'Zumbi', 'Vampiro', 'Robô', 'Pirata', 'Múmia', 'Fantasma', 'Rei', 'Bebê', 'Idoso', 'Noivo', 'Cowboy', 'Mímico', 'Estátua', 'Bailarina', 'Rockstar'],
  situacoes: ['Pisar em lego', 'Perder o ônibus', 'Ganhar na loteria', 'Levar um choque', 'Comer pimenta', 'Abrir um presente', 'Ver uma barata', 'Ficar preso no elevador', 'Primeiro encontro', 'Acordar atrasado', 'Achar dinheiro no bolso', 'Tropeçar', 'Bater o dedinho', 'Sorvete caindo', 'Esquecer a senha']
};
window.TEMAS_MIMICA = { acoes: 'Ações', profissoes: 'Profissões', animais: 'Animais', esportes: 'Esportes', personagens: 'Personagens', situacoes: 'Situações' };
