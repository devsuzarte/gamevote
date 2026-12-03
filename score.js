// Pontuação: 1º lugar = 5 pontos ... 5º = 1 ponto. Quem não listou o jogo dá 0.
// Média = soma dos pontos / número de pessoas do grupo.
(() => {
  function calcularRanking(games, votes, membros, limite = 5) {
    const placar = new Map();
    for (const membro of membros) {
      (votes[membro] || []).slice(0, 5).forEach((id, posicao) => {
        if (!games[id]) return;
        const item = placar.get(id) || { id, nome: games[id].nome, total: 0, primeiros: 0, votos: [] };
        item.total += 5 - posicao;
        if (posicao === 0) item.primeiros += 1;
        item.votos.push({ membro, posicao: posicao + 1 });
        placar.set(id, item);
      });
    }
    // Empate: mais gente querendo jogar, depois mais 1º lugares, depois ordem alfabética.
    return [...placar.values()]
      .map((item) => ({ ...item, media: item.total / membros.length }))
      .sort((a, b) =>
        b.total - a.total ||
        b.votos.length - a.votos.length ||
        b.primeiros - a.primeiros ||
        a.nome.localeCompare(b.nome, "pt-BR"))
      .slice(0, limite);
  }
  if (typeof module !== "undefined") module.exports = { calcularRanking };
  else window.calcularRanking = calcularRanking;
})();
