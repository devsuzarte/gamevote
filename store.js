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
    try { localStorage.setItem(KEY, JSON.stringify(memoria)); } catch { /* sem armazenamento */ }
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
    async ler() {
      const dados = url ? await pedir("") : (memoria = { ...memoria, ...lerLocal() });
      return { games: dados?.games || {}, votes: dados?.votes || {} };
    },
    salvarJogo: (id, jogo) => gravar(`games/${id}`, jogo),
    apagarJogo: (id) => gravar(`games/${id}`, null),
    salvarVoto: (membro, ids) => gravar(`votes/${membro}`, ids),
    zerarVotos: () => gravar("votes", null),
  };
})();
