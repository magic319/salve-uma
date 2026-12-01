/*
 * Países para os jogos de geografia. Uma linha por país:
 *   código ISO | nome | capital | continente | famoso (1 = entra no modo "Mais conhecidos") | outros nomes do país (;) | outros nomes da capital (;) | nome em inglês (Wikimedia Commons)
 * Capital vazia = o país fica fora do jogo de capitais.
 * Continentes: am = Américas, eu = Europa, af = África, as = Ásia, oc = Oceania.
 */
(function () {
  const RAW = `
ar|Argentina|Buenos Aires|am|1|||Argentina
bo|Bolívia|Sucre|am|1||La Paz|Bolivia
br|Brasil|Brasília|am|1|||Brazil
cl|Chile|Santiago|am|1||Santiago do Chile;Santiago de Chile|Chile
co|Colômbia|Bogotá|am|1|||Colombia
ec|Equador|Quito|am|1|Ecuador||Ecuador
gy|Guiana|Georgetown|am|0|Guyana||Guyana
py|Paraguai|Assunção|am|1|Paraguay|Asuncion|Paraguay
pe|Peru|Lima|am|1|||Peru
sr|Suriname|Paramaribo|am|0|||Suriname
uy|Uruguai|Montevidéu|am|1|Uruguay|Montevideo|Uruguay
ve|Venezuela|Caracas|am|1|||Venezuela
mx|México|Cidade do México|am|1||Mexico City;Ciudad de Mexico|Mexico
us|Estados Unidos|Washington, D.C.|am|1|EUA;USA;Estados Unidos da America;America|Washington;Washington DC|the United States
ca|Canadá|Ottawa|am|1|||Canada
cu|Cuba|Havana|am|1||Habana;La Habana|Cuba
jm|Jamaica|Kingston|am|1|||Jamaica
ht|Haiti|Porto Príncipe|am|0||Port-au-Prince|Haiti
do|República Dominicana|Santo Domingo|am|0|||the Dominican Republic
bs|Bahamas|Nassau|am|0|||the Bahamas
bb|Barbados|Bridgetown|am|0|||Barbados
tt|Trinidad e Tobago|Port of Spain|am|0||Porto de Espanha|Trinidad and Tobago
gt|Guatemala|Cidade da Guatemala|am|0||Guatemala|Guatemala
hn|Honduras|Tegucigalpa|am|0|||Honduras
sv|El Salvador|San Salvador|am|0|Salvador||El Salvador
ni|Nicarágua|Manágua|am|0|||Nicaragua
cr|Costa Rica|San José|am|0||Sao Jose|Costa Rica
pa|Panamá|Cidade do Panamá|am|0||Panama|Panama
bz|Belize|Belmopan|am|0|||Belize
ag|Antígua e Barbuda|Saint John's|am|0||St Johns|Antigua and Barbuda
dm|Dominica|Roseau|am|0|||Dominica
gd|Granada|Saint George's|am|0|Grenada|St Georges|Grenada
kn|São Cristóvão e Névis|Basseterre|am|0|Saint Kitts and Nevis||Saint Kitts and Nevis
lc|Santa Lúcia|Castries|am|0|Saint Lucia||Saint Lucia
vc|São Vicente e Granadinas|Kingstown|am|0|Saint Vincent||Saint Vincent and the Grenadines
pt|Portugal|Lisboa|eu|1||Lisbon|Portugal
es|Espanha|Madri|eu|1|Spain|Madrid|Spain
fr|França|Paris|eu|1|||France
it|Itália|Roma|eu|1|Italy|Rome|Italy
de|Alemanha|Berlim|eu|1|Germany|Berlin|Germany
gb|Reino Unido|Londres|eu|1|Inglaterra;Gra-Bretanha;UK;United Kingdom|London|the United Kingdom
ie|Irlanda|Dublin|eu|1|Ireland||Ireland
nl|Países Baixos|Amsterdã|eu|1|Holanda;Netherlands|Amsterdam|the Netherlands
be|Bélgica|Bruxelas|eu|1|Belgium|Brussels|Belgium
lu|Luxemburgo|Luxemburgo|eu|0|Luxembourg|Luxembourg|Luxembourg
ch|Suíça|Berna|eu|1|Switzerland|Bern|Switzerland
at|Áustria|Viena|eu|1|Austria|Vienna|Austria
dk|Dinamarca|Copenhague|eu|1|Denmark|Copenhagen|Denmark
no|Noruega|Oslo|eu|1|Norway||Norway
se|Suécia|Estocolmo|eu|1|Sweden|Stockholm|Sweden
fi|Finlândia|Helsinque|eu|1|Finland|Helsinki|Finland
is|Islândia|Reykjavík|eu|1|Iceland|Reiquiavique|Iceland
pl|Polônia|Varsóvia|eu|1|Poland|Warsaw|Poland
cz|Tchéquia|Praga|eu|1|Republica Tcheca;Czech Republic;Czechia|Prague|the Czech Republic
sk|Eslováquia|Bratislava|eu|0|Slovakia||Slovakia
hu|Hungria|Budapeste|eu|1|Hungary|Budapest|Hungary
ro|Romênia|Bucareste|eu|0|Romania|Bucharest|Romania
bg|Bulgária|Sófia|eu|0|Bulgaria||Bulgaria
gr|Grécia|Atenas|eu|1|Greece|Athens|Greece
hr|Croácia|Zagreb|eu|1|Croatia||Croatia
si|Eslovênia|Liubliana|eu|0|Slovenia|Ljubljana|Slovenia
rs|Sérvia|Belgrado|eu|0|Serbia|Belgrade|Serbia
ba|Bósnia e Herzegovina|Sarajevo|eu|0|Bosnia||Bosnia and Herzegovina
me|Montenegro|Podgorica|eu|0|||Montenegro
mk|Macedônia do Norte|Escópia|eu|0|Macedonia|Skopje|North Macedonia
al|Albânia|Tirana|eu|0|Albania||Albania
ua|Ucrânia|Kiev|eu|1|Ukraine|Kyiv|Ukraine
by|Bielorrússia|Minsk|eu|0|Belarus||Belarus
md|Moldávia|Chisinau|eu|0|Moldova||Moldova
ru|Rússia|Moscou|eu|1|Russia|Moscow|Russia
ee|Estônia|Tallinn|eu|0|Estonia||Estonia
lv|Letônia|Riga|eu|0|Latvia||Latvia
lt|Lituânia|Vilnius|eu|0|Lithuania||Lithuania
mt|Malta|Valletta|eu|0||Valeta|Malta
cy|Chipre|Nicósia|eu|0|Cyprus|Nicosia|Cyprus
ad|Andorra|Andorra-a-Velha|eu|0||Andorra la Vella|Andorra
mc|Mônaco|Mônaco|eu|0|Monaco|Monaco|Monaco
sm|San Marino|San Marino|eu|0|Sao Marinho|Sao Marinho|San Marino
li|Liechtenstein|Vaduz|eu|0|||Liechtenstein
va|Vaticano|Cidade do Vaticano|eu|1|Vatican|Vaticano|Vatican City
cn|China|Pequim|as|1||Beijing|China
jp|Japão|Tóquio|as|1|Japan|Tokyo|Japan
kr|Coreia do Sul|Seul|as|1|South Korea;Coreia|Seoul|South Korea
kp|Coreia do Norte|Pyongyang|as|1|North Korea|Pionguiangue|North Korea
in|Índia|Nova Délhi|as|1|India|Nova Deli;New Delhi;Delhi|India
pk|Paquistão|Islamabad|as|0|Pakistan|Islamabade|Pakistan
bd|Bangladesh|Daca|as|0||Dhaka|Bangladesh
lk|Sri Lanka|Sri Jayawardenepura Kotte|as|0||Colombo;Kotte|Sri Lanka
np|Nepal|Katmandu|as|0||Kathmandu|Nepal
bt|Butão|Thimphu|as|0|Bhutan|Timphu|Bhutan
mv|Maldivas|Malé|as|0|Maldives||the Maldives
af|Afeganistão|Cabul|as|0|Afghanistan|Kabul|Afghanistan
ir|Irã|Teerã|as|1|Iran;Ira|Tehran;Teera|Iran
iq|Iraque|Bagdá|as|1|Iraq|Bagdad;Baghdad|Iraq
sa|Arábia Saudita|Riad|as|1|Saudi Arabia;Arabia|Riyadh;Riade|Saudi Arabia
ae|Emirados Árabes Unidos|Abu Dhabi|as|1|Emirados;Emirados Arabes;UAE|Abu Dabi|the United Arab Emirates
qa|Catar|Doha|as|1|Qatar||Qatar
kw|Kuwait|Kuwait|as|0|Kuweit|Cidade do Kuwait;Kuwait City|Kuwait
bh|Bahrein|Manama|as|0|Bahrain||Bahrain
om|Omã|Mascate|as|0|Oman|Muscat|Oman
ye|Iêmen|Sanaa|as|0|Yemen;Iemen||Yemen
jo|Jordânia|Amã|as|0|Jordan|Amman|Jordan
lb|Líbano|Beirute|as|0|Lebanon|Beirut|Lebanon
sy|Síria|Damasco|as|0|Syria|Damascus|Syria
il|Israel||as|1|||Israel
tr|Turquia|Ancara|as|1|Turkey;Turkiye|Ankara|Turkey
ge|Geórgia|Tbilisi|as|0|Georgia||Georgia (country)
am|Armênia|Erevan|as|0|Armenia|Yerevan|Armenia
az|Azerbaijão|Baku|as|0|Azerbaijan;Azerbaijao||Azerbaijan
kz|Cazaquistão|Astana|as|0|Kazakhstan||Kazakhstan
uz|Uzbequistão|Tashkent|as|0|Uzbekistan|Tasquente|Uzbekistan
tm|Turcomenistão|Asgabate|as|0|Turkmenistan|Ashgabat|Turkmenistan
kg|Quirguistão|Bishkek|as|0|Kyrgyzstan;Quirguizistao|Bisqueque|Kyrgyzstan
tj|Tajiquistão|Duchambe|as|0|Tajikistan|Dushanbe|Tajikistan
mn|Mongólia|Ulan Bator|as|0|Mongolia|Ulaanbaatar|Mongolia
th|Tailândia|Bangkok|as|1|Thailand|Banguecoque|Thailand
vn|Vietnã|Hanói|as|1|Vietnam;Vietname|Hanoi|Vietnam
kh|Camboja|Phnom Penh|as|0|Cambodia|Phnom Pen|Cambodia
la|Laos|Vientiane|as|0||Vienciana|Laos
mm|Mianmar|Naypyidaw|as|0|Myanmar;Birmania|Nepiedo|Myanmar
my|Malásia|Kuala Lumpur|as|0|Malaysia||Malaysia
sg|Singapura|Singapura|as|1|Singapore|Singapore|Singapore
id|Indonésia|Jacarta|as|1|Indonesia|Jakarta|Indonesia
ph|Filipinas|Manila|as|1|Philippines||the Philippines
bn|Brunei|Bandar Seri Begawan|as|0|||Brunei
tl|Timor-Leste|Díli|as|0|Timor;East Timor|Dili|East Timor
eg|Egito|Cairo|af|1|Egypt|O Cairo|Egypt
ma|Marrocos|Rabat|af|1|Morocco||Morocco
dz|Argélia|Argel|af|0|Algeria|Algiers|Algeria
tn|Tunísia|Túnis|af|0|Tunisia|Tunis|Tunisia
ly|Líbia|Trípoli|af|0|Libya|Tripoli|Libya
sd|Sudão|Cartum|af|0|Sudan|Khartoum|Sudan
ss|Sudão do Sul|Juba|af|0|South Sudan||South Sudan
et|Etiópia|Adis Abeba|af|0|Ethiopia|Addis Ababa|Ethiopia
er|Eritreia|Asmara|af|0|Eritrea||Eritrea
dj|Djibuti|Djibuti|af|0|Djibouti|Djibouti|Djibouti
so|Somália|Mogadíscio|af|0|Somalia|Mogadishu|Somalia
ke|Quênia|Nairóbi|af|1|Kenya|Nairobi|Kenya
ug|Uganda|Kampala|af|0|||Uganda
rw|Ruanda|Kigali|af|0|Rwanda||Rwanda
bi|Burundi|Gitega|af|0|||Burundi
tz|Tanzânia|Dodoma|af|0|Tanzania||Tanzania
mz|Moçambique|Maputo|af|1|Mozambique||Mozambique
ao|Angola|Luanda|af|1|||Angola
za|África do Sul|Pretória|af|1|South Africa|Pretoria;Cidade do Cabo;Cape Town;Bloemfontein|South Africa
na|Namíbia|Windhoek|af|0|Namibia||Namibia
bw|Botsuana|Gaborone|af|0|Botswana||Botswana
zw|Zimbábue|Harare|af|0|Zimbabwe||Zimbabwe
zm|Zâmbia|Lusaka|af|0|Zambia|Lusaca|Zambia
mw|Malawi|Lilongwe|af|0|Malaui||Malawi
mg|Madagascar|Antananarivo|af|0|||Madagascar
mu|Maurício|Port Louis|af|0|Mauritius;Ilhas Mauricio||Mauritius
sc|Seicheles|Victoria|af|0|Seychelles|Vitoria|Seychelles
km|Comores|Moroni|af|0|Comoros||the Comoros
ls|Lesoto|Maseru|af|0|Lesotho||Lesotho
sz|Essuatíni|Mbabane|af|0|Eswatini;Suazilandia;Swaziland||Eswatini
ng|Nigéria|Abuja|af|1|Nigeria||Nigeria
gh|Gana|Acra|af|0|Ghana|Accra|Ghana
ci|Costa do Marfim|Yamoussoukro|af|0|Ivory Coast||Ivory Coast
sn|Senegal|Dakar|af|1||Dacar|Senegal
cm|Camarões|Iaundé|af|0|Cameroon|Yaounde|Cameroon
cv|Cabo Verde|Praia|af|1|Cape Verde||Cape Verde
gw|Guiné-Bissau|Bissau|af|0|Guinea-Bissau||Guinea-Bissau
gn|Guiné|Conacri|af|0|Guinea;Guine Conacri|Conakry|Guinea
gq|Guiné Equatorial|Malabo|af|0|Equatorial Guinea||Equatorial Guinea
st|São Tomé e Príncipe|São Tomé|af|0|Sao Tome||São Tomé and Príncipe
ml|Mali|Bamako|af|0|||Mali
bf|Burkina Faso|Uagadugu|af|0||Ouagadougou|Burkina Faso
ne|Níger|Niamey|af|0|Niger|Niamei|Niger
td|Chade|N'Djamena|af|0|Chad|Jamena;Ndjamena|Chad
mr|Mauritânia|Nouakchott|af|0|Mauritania|Nuakchott|Mauritania
gm|Gâmbia|Banjul|af|0|Gambia||the Gambia
sl|Serra Leoa|Freetown|af|0|Sierra Leone||Sierra Leone
lr|Libéria|Monróvia|af|0|Liberia|Monrovia|Liberia
tg|Togo|Lomé|af|0|||Togo
bj|Benim|Porto Novo|af|0|Benin|Porto-Novo|Benin
cf|República Centro-Africana|Bangui|af|0|Centro-Africana;Central African Republic||the Central African Republic
cg|República do Congo|Brazzaville|af|0|Congo;Congo-Brazzaville||the Republic of the Congo
cd|República Democrática do Congo|Kinshasa|af|0|Congo;RDC;RD Congo;Congo-Kinshasa||the Democratic Republic of the Congo
ga|Gabão|Libreville|af|0|Gabon||Gabon
au|Austrália|Camberra|oc|1|Australia|Canberra|Australia
nz|Nova Zelândia|Wellington|oc|1|New Zealand||New Zealand
fj|Fiji|Suva|oc|0|Fiji||Fiji
pg|Papua-Nova Guiné|Port Moresby|oc|0|Papua Nova Guine;Papua New Guinea|Porto Moresby|Papua New Guinea
sb|Ilhas Salomão|Honiara|oc|0|Salomao;Solomon Islands||the Solomon Islands
vu|Vanuatu|Porto Vila|oc|0||Port Vila|Vanuatu
ws|Samoa|Ápia|oc|0||Apia|Samoa
to|Tonga|Nukualofa|oc|0||Nuku'alofa|Tonga
ki|Kiribati|Tarawa do Sul|oc|0||Tarawa;South Tarawa|Kiribati
tv|Tuvalu|Funafuti|oc|0|||Tuvalu
nr|Nauru|Yaren|oc|0|||Nauru
mh|Ilhas Marshall|Majuro|oc|0|Marshall;Marshall Islands||the Marshall Islands
fm|Micronésia|Palikir|oc|0|Micronesia||the Federated States of Micronesia
pw|Palau|Ngerulmud|oc|0|||Palau
`;
  window.CONTINENTES = { am: 'Américas', eu: 'Europa', af: 'África', as: 'Ásia', oc: 'Oceania' };
  window.PAISES = RAW.trim().split('\n').map((line) => {
    const [code, name, capital, cont, famous, alt, capAlt, en] = line.split('|');
    const list = (s) => (s ? s.split(';').map((x) => x.trim()).filter(Boolean) : []);
    return { code, name, capital, cont, famous: famous === '1', alt: list(alt), capAlt: list(capAlt), en };
  });
})();
