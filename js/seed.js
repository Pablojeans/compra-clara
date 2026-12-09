// Catálogo inicial. O usuário pode adicionar e editar produtos.
const C = {
  'Hortifrúti': 'Abacate, Abacaxi, Abóbora, Abobrinha, Alface, Alho, Banana prata, Banana nanica, Batata, Batata-doce, Berinjela, Beterraba, Brócolis, Cebola, Cenoura, Chuchu, Couve, Laranja, Limão, Maçã, Mamão, Manga, Melancia, Melão, Morango, Pepino, Pimentão, Repolho, Tomate, Uva, Vagem',
  'Açougue e peixaria': 'Acém, Alcatra, Asa de frango, Bisteca suína, Carne moída, Contrafilé, Costela bovina, Coxa e sobrecoxa, Filé de frango, Filé de tilápia, Frango inteiro, Linguiça toscana, Maminha, Patinho, Picanha, Peito de frango',
  'Frios e refrigerados': 'Linguiça calabresa, Margarina, Manteiga, Mortadela, Peito de peru, Presunto, Queijo muçarela, Queijo prato, Requeijão, Salsicha',
  'Leites e laticínios': 'Creme de leite, Iogurte natural, Iogurte de morango, Leite condensado, Leite integral, Leite desnatado, Bebida láctea',
  'Padaria': 'Bolo, Pão de forma, Pão francês, Pão de queijo, Torrada',
  'Mercearia': 'Açúcar, Arroz branco, Arroz integral, Azeite, Biscoito recheado, Biscoito cream cracker, Café em pó, Extrato de tomate, Farinha de mandioca, Farinha de trigo, Feijão carioca, Feijão preto, Fubá, Macarrão espaguete, Macarrão parafuso, Maionese, Milho em conserva, Molho de tomate, Óleo de soja, Sal, Sardinha em lata, Atum em lata, Achocolatado, Aveia, Granola, Ketchup, Tempero pronto, Vinagre',
  'Bebidas': 'Água mineral, Cerveja, Refrigerante, Suco de caixinha, Suco em pó, Energético, Vinho',
  'Congelados': 'Batata congelada, Hambúrguer, Lasanha congelada, Nuggets, Pizza congelada, Sorvete, Pão de queijo congelado',
  'Limpeza': 'Água sanitária, Amaciante, Desinfetante, Detergente, Esponja, Limpador multiuso, Sabão em pó, Sabão líquido, Saco de lixo, Papel toalha',
  'Higiene': 'Absorvente, Creme dental, Desodorante, Escova de dentes, Fio dental, Papel higiênico, Sabonete, Shampoo, Condicionador',
  'Bebê e pet': 'Fralda, Lenço umedecido, Ração para cachorro, Ração para gato, Areia para gato',
  'Outros': '',
};

const KG = /^(Abacate|Abacaxi|Abóbora|Abobrinha|Banana|Batata|Berinjela|Beterraba|Cebola|Cenoura|Chuchu|Laranja|Limão|Maçã|Mamão|Manga|Melancia|Melão|Pepino|Pimentão|Tomate|Uva|Vagem|Acém|Alcatra|Asa|Bisteca|Carne|Contrafilé|Costela|Coxa|Filé|Frango|Linguiça toscana|Maminha|Patinho|Picanha|Peito de frango|Pão francês)/;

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
