// Salvamento: Firebase Realtime Database (via REST) ou localStorage no modo teste.
(() => {
  const url = (window.GAMEVOTE_CONFIG.databaseURL || "").trim().replace(/\/+$/, "");
  const KEY = "gamevote";

  const lerLocal = () => {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
  };
  let memoria = lerLocal();

  function gravarLocal(caminho, valor) {
    memoria = { ...memoria, ...lerLocal() };
    const partes = caminho.split("/");
    const ultima = partes.pop();
    let no = memoria;
    for (const p of partes) no = no[p] ??= {};
    if (valor === null) delete no[ultima];
    else no[ultima] = valor;
    localStorage.setItem(KEY, JSON.stringify(memoria)); // se encher, o erro vira aviso na tela
  }

  async function pedir(caminho, opcoes) {
    const destino = `${url}/${KEY}${caminho ? "/" + caminho.split("/").map(encodeURIComponent).join("/") : ""}.json`;
    const resposta = await fetch(destino, { cache: "no-store", ...opcoes });
    if (!resposta.ok) throw new Error(`Banco respondeu ${resposta.status}`);
    return resposta.json();
  }

  async function gravar(caminho, valor) {
    if (!url) return gravarLocal(caminho, valor);
    await pedir(caminho, valor === null ? { method: "DELETE" } : { method: "PUT", body: JSON.stringify(valor) });
  }

  window.Store = {
    local: !url,
    // As fotos ficam em um nó separado para a atualização automática não baixá-las toda vez.
    async ler() {
      if (!url) memoria = { ...memoria, ...lerLocal() };
      const [games, votes] = url
        ? await Promise.all([pedir("games"), pedir("votes")])
        : [memoria.games, memoria.votes];
      return { games: games || {}, votes: votes || {} };
    },
    lerFoto: async (id) => (url ? pedir(`fotos/${id}`) : lerLocal().fotos?.[id]),
    salvarFoto: (id, foto) => gravar(`fotos/${id}`, foto),
    salvarJogo: (id, jogo) => gravar(`games/${id}`, jogo),
    apagarJogo: (id) => gravar(`games/${id}`, null),
    salvarVoto: (membro, ids) => gravar(`votes/${membro}`, ids),
    zerarVotos: () => gravar("votes", null),
  };
})();
