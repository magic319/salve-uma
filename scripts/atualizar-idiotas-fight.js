// Copia a versão web do Idiotas Fight (exportada pelo Godot) para public/godot/idiotas-fight/,
// e o servidor do modo online para lib/idiotas-fight-relay.js.
// Uso, depois de exportar no Godot (Projeto → Exportar → Web):
//   node scripts/atualizar-idiotas-fight.js ["C:/caminho/Idiotas Fight"]
// Sem o caminho, procura a pasta "Idiotas Fight" ao lado deste projeto.
const fs = require('fs');
const path = require('path');

const projeto = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'Idiotas Fight'));
const origem = path.join(projeto, 'build', 'web');
const destino = path.join(__dirname, '..', 'public', 'godot', 'idiotas-fight');
const relay = path.join(projeto, 'tools', 'server', 'relay.js');

if (!fs.existsSync(path.join(origem, 'index.html')) || !fs.existsSync(path.join(origem, 'index.wasm'))) {
  console.error('Não achei a exportação web em', origem, '(falta index.html ou index.wasm).');
  process.exit(1);
}
// só os arquivos que o Godot gera para a web
const OK = /\.(html|js|wasm|pck|png|ico|svg|json)$/i;
fs.rmSync(destino, { recursive: true, force: true });
fs.mkdirSync(destino, { recursive: true });
let total = 0;
for (const f of fs.readdirSync(origem)) {
  const de = path.join(origem, f);
  if (!fs.statSync(de).isFile() || !OK.test(f)) continue;
  fs.copyFileSync(de, path.join(destino, f));
  total += fs.statSync(de).size;
  console.log('  ' + f);
}
console.log('Jogo copiado para', destino, '(' + (total / 1048576).toFixed(1) + ' MB)');
if (fs.existsSync(relay)) {
  fs.copyFileSync(relay, path.join(__dirname, '..', 'lib', 'idiotas-fight-relay.js'));
  console.log('Servidor online copiado para lib/idiotas-fight-relay.js');
}
