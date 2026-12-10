// Ordem de seleção das páginas no Agendar Post (igual ao SocialSuite):
// o array de ids selecionados guarda a ORDEM DOS CLIQUES — a página na
// posição 1 é a primeira a postar, a 2 é a segunda, e assim por diante.
// Esse array é a fonte da verdade: ele vai como `pageIds` para a API, que
// cria os posts nessa ordem (e escalona o intervalo entre páginas por ela).
// Funções puras, sem React nem banco — testáveis isoladas.

// Alterna uma página: se não estava selecionada, entra NO FIM (é o próximo
// número da ordem); se estava, sai e as demais "sobem" (renumeração sem
// buracos é consequência direta da posição no array).
export function togglePageSelection(selected: number[], id: number): number[] {
  return selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
}

// Acrescenta várias páginas de uma vez (botão "Selecionar Filtradas" e
// chips de conjunto): quem já estava selecionada mantém a posição; as
// novas entram no fim, NA ORDEM DA LISTA recebida (a ordem exibida na
// tela / a ordem do conjunto).
export function addPagesInOrder(selected: number[], ids: number[]): number[] {
  const out = [...selected];
  for (const id of ids) {
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

// Posição 1-based da página na ordem de postagem (o número do selo roxo).
// 0 = não selecionada.
export function selectionOrder(selected: number[], id: number): number {
  return selected.indexOf(id) + 1;
}
