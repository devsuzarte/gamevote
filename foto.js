// Fotos dos jogos: reduz no navegador antes de salvar e carrega cada uma só uma vez.
(() => {
  const LARGURA = 480;
  const ALTURA = 300;
  const LIMITE = 60000; // caracteres do data URL (cerca de 45 KB)
  const cache = new Map();

  async function reduzir(arquivo) {
    if (!arquivo?.type.startsWith("image/")) throw new Error("não é imagem");
    const origem = URL.createObjectURL(arquivo);
    try {
      const img = new Image();
      img.src = origem;
      await img.decode();
      const tela = document.createElement("canvas");
      tela.width = LARGURA;
      tela.height = ALTURA;
      const ctx = tela.getContext("2d");
      ctx.fillStyle = "#083a28";
      ctx.fillRect(0, 0, LARGURA, ALTURA);
      // preenche o quadro cortando as sobras, sem distorcer
      const escala = Math.max(LARGURA / img.naturalWidth, ALTURA / img.naturalHeight);
      const l = img.naturalWidth * escala;
      const a = img.naturalHeight * escala;
      ctx.drawImage(img, (LARGURA - l) / 2, (ALTURA - a) / 2, l, a);
      let saida;
      for (let q = 0.82; q >= 0.32; q -= 0.1) {
        saida = tela.toDataURL("image/webp", q);
        if (!saida.startsWith("data:image/webp")) saida = tela.toDataURL("image/jpeg", q);
        if (saida.length <= LIMITE) break;
      }
      return saida;
    } finally {
      URL.revokeObjectURL(origem);
    }
  }

  const valida = (dado) => typeof dado === "string" && dado.startsWith("data:image/");

  function guardar(id, versao, dado) {
    cache.set(`${id}:${versao}`, Promise.resolve(dado));
  }

  function buscar(id, versao) {
    const chave = `${id}:${versao}`;
    if (!cache.has(chave)) {
      cache.set(chave, Store.lerFoto(id).catch(() => {
        cache.delete(chave); // tenta de novo no próximo desenho
        return null;
      }));
    }
    return cache.get(chave);
  }

  // Moldura com a inicial do jogo; a foto entra por cima quando existir.
  function moldura(id, jogo, classe) {
    const caixa = document.createElement("span");
    caixa.className = `foto ${classe}`;
    caixa.textContent = [...jogo.nome][0].toUpperCase();
    if (jogo.foto) {
      buscar(id, jogo.foto).then((dado) => {
        if (!valida(dado)) return;
        const img = new Image();
        img.alt = "";
        img.draggable = false;
        img.src = dado;
        caixa.replaceChildren(img);
      });
    }
    return caixa;
  }

  window.Foto = { reduzir, buscar, guardar, moldura, valida };
})();
