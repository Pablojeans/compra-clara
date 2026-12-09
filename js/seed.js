// Catálogo inicial. O usuário pode adicionar e editar produtos.
const C = {
  'Hortifrúti': 'Abacate, Abacaxi, Abóbora, Abobrinha, Alface, Alho, Banana prata, Banana nanica, Batata, Batata-doce, Berinjela, Beterraba, Brócolis, Cebola, Cenoura, Chuchu, Couve, Laranja, Limão, Maçã, Mamão, Manga, Melancia, Melão, Morango, Pepino, Pimentão, Repolho, Tomate, Uva, Vagem, Acerola, Agrião, Aipim (mandioca), Ameixa, Batata baroa, Caqui, Cebolinha, Cheiro-verde, Coentro, Couve-flor, Espinafre, Gengibre, Goiaba, Inhame, Jiló, Kiwi, Maracujá, Maxixe, Milho verde, Pera, Pêssego, Quiabo, Rabanete, Rúcula, Salsinha, Tangerina, Cogumelo, Ovos',
  'Açougue e peixaria': 'Acém, Alcatra, Asa de frango, Bisteca suína, Carne moída, Contrafilé, Costela bovina, Coxa e sobrecoxa, Filé de frango, Filé de tilápia, Frango inteiro, Linguiça toscana, Maminha, Patinho, Picanha, Peito de frango, Bife de fígado, Carne de sol, Coração de frango, Costelinha suína, Coxão mole, Coxão duro, Cupim, Fraldinha, Lagarto, Lombo suíno, Moela, Músculo, Paleta, Pernil, Sobrecoxa, Filé de merluza, Salmão, Sardinha fresca, Peixe congelado',
  'Frios e refrigerados': 'Linguiça calabresa, Margarina, Manteiga, Mortadela, Peito de peru, Presunto, Queijo muçarela, Queijo prato, Requeijão, Salsicha, Apresuntado, Bacon, Blanquet de peru, Cream cheese, Linguiça de frango, Lombo canadense, Massa de pastel, Massa de pizza, Nhoque fresco, Queijo coalho, Queijo minas frescal, Queijo parmesão, Ricota, Salame, Kafta',
  'Leites e laticínios': 'Creme de leite, Iogurte natural, Iogurte de morango, Leite condensado, Leite integral, Leite desnatado, Bebida láctea, Bebida vegetal, Coalhada, Doce de leite, Iogurte grego, Leite em pó, Leite sem lactose, Leite fermentado, Petit suisse, Nata',
  'Padaria': 'Bolo, Pão de forma, Pão francês, Pão de queijo, Torrada, Bisnaguinha, Broa de milho, Croissant, Pão integral, Pão de hambúrguer, Pão de cachorro-quente, Pão sírio, Rosca, Tapioca (goma), Cuscuz (flocão)',
  'Mercearia': 'Açúcar, Arroz branco, Arroz integral, Azeite, Biscoito recheado, Biscoito cream cracker, Café em pó, Extrato de tomate, Farinha de mandioca, Farinha de trigo, Feijão carioca, Feijão preto, Fubá, Macarrão espaguete, Macarrão parafuso, Maionese, Milho em conserva, Molho de tomate, Óleo de soja, Sal, Sardinha em lata, Atum em lata, Achocolatado, Aveia, Granola, Ketchup, Tempero pronto, Vinagre, Amido de milho, Azeitona, Bolacha de água e sal, Caldo de carne, Caldo de galinha, Canjica, Cereal matinal, Chá, Chocolate em barra, Coco ralado, Creme de amendoim, Ervilha em conserva, Farofa pronta, Feijão branco, Feijão fradinho, Fermento em pó, Gelatina, Geleia, Grão-de-bico, Lentilha, Leite de coco, Macarrão instantâneo, Macarrão penne, Mel, Milho de pipoca, Mistura para bolo, Mostarda, Óleo de girassol, Orégano, Pimenta-do-reino, Polvilho, Proteína de soja, Sopa instantânea, Tapioca, Torrada integral, Açúcar mascavo, Adoçante, Biscoito de polvilho, Biscoito maisena, Wafer, Salgadinho, Amendoim',
  'Bebidas': 'Água mineral, Cerveja, Refrigerante, Suco de caixinha, Suco em pó, Energético, Vinho, Água de coco, Água com gás, Cachaça, Chá gelado, Isotônico, Refrigerante zero, Suco integral, Néctar de fruta, Café solúvel, Café em cápsula',
  'Congelados': 'Batata congelada, Hambúrguer, Lasanha congelada, Nuggets, Pizza congelada, Sorvete, Pão de queijo congelado, Açaí, Empanado de frango, Peixe empanado, Polpa de fruta, Legumes congelados, Salgados congelados, Coxinha congelada, Picolé, Gelo',
  'Limpeza': 'Água sanitária, Amaciante, Desinfetante, Detergente, Esponja, Limpador multiuso, Sabão em pó, Sabão líquido, Saco de lixo, Papel toalha, Álcool, Alvejante sem cloro, Cera, Desengordurante, Esponja de aço, Lã de aço, Limpa vidros, Lustra-móveis, Pano de chão, Pano multiuso, Pedra sanitária, Sabão em barra, Tira-manchas, Luva de limpeza, Inseticida, Vassoura, Rodo',
  'Higiene': 'Absorvente, Creme dental, Desodorante, Escova de dentes, Fio dental, Papel higiênico, Sabonete, Shampoo, Condicionador, Algodão, Aparelho de barbear, Cotonete, Creme de barbear, Creme hidratante, Enxaguante bucal, Esmalte, Filtro solar, Lâmina de barbear, Lenço de papel, Protetor diário, Sabonete líquido, Talco, Tintura de cabelo, Curativo',
  'Bebê e pet': 'Fralda, Lenço umedecido, Ração para cachorro, Ração para gato, Areia para gato, Leite infantil, Papinha, Pomada para assadura, Shampoo infantil, Petisco para cachorro, Sachê para gato, Tapete higiênico',
  'Utilidades e descartáveis': 'Papel alumínio, Filme plástico, Guardanapo, Copo descartável, Prato descartável, Filtro de café, Fósforo, Saco para congelar, Pilha, Lâmpada, Vela, Carvão, Isqueiro, Palito de dente',
  'Outros': '',
};

const KG = /^(Acerola|Aipim|Batata baroa|Caqui|Gengibre|Goiaba|Inhame|Jiló|Kiwi|Maracujá|Maxixe|Pera|Pêssego|Quiabo|Rabanete|Tangerina|Ameixa|Bife|Carne de sol|Coração|Costelinha|Coxão|Cupim|Fraldinha|Lagarto|Lombo suíno|Moela|Músculo|Paleta|Pernil|Sobrecoxa|Filé de merluza|Salmão|Sardinha fresca|Queijo coalho|Queijo minas|Salame|Abacate|Abacaxi|Abóbora|Abobrinha|Banana|Batata|Berinjela|Beterraba|Cebola|Cenoura|Chuchu|Laranja|Limão|Maçã|Mamão|Manga|Melancia|Melão|Pepino|Pimentão|Tomate|Uva|Vagem|Acém|Alcatra|Asa|Bisteca|Carne|Contrafilé|Costela|Coxa|Filé|Frango|Linguiça toscana|Maminha|Patinho|Picanha|Peito de frango|Pão francês)/;

export const CATEGORIES = Object.keys(C);

export function seedProducts() {
  const out = [];
  let i = 1;
  for (const [cat, list] of Object.entries(C)) {
    for (const name of list.split(',').map((s) => s.trim()).filter(Boolean)) {
      out.push({ id: 'p' + i++, name, category: cat, mode: KG.test(name) ? 'kg' : 'un', barcodes: [] });
    }
  }
  return out;
}

/** Acrescenta ao catálogo salvo os produtos novos da lista padrão (sem duplicar pelo nome). */
export function mergeSeed(products) {
  const norm = (x) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const have = new Set(products.map((p) => norm(p.name)));
  let n = 0;
  for (const p of seedProducts()) {
    if (have.has(norm(p.name))) continue;
    products.push({ ...p, id: 's' + Date.now().toString(36) + (n++) });
  }
  return n;
}
