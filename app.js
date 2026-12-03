(() => {
  gsap.registerPlugin(CustomEase, SplitText, Flip, Draggable, Physics2DPlugin);
  CustomEase.create("suave", "0.22, 1, 0.36, 1");
  const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const t = (segundos) => (calmo ? 0 : segundos);
  gsap.defaults({ ease: "suave", duration: t(0.6) });

  const MEMBROS = window.GAMEVOTE_CONFIG.membros;
  const $ = (s) => document.querySelector(s);
  const el = (tag, classe, texto) => {
    const no = document.createElement(tag);
    if (classe) no.className = classe;
    if (texto !== undefined) no.textContent = texto;
    return no;
  };

  let dados = { games: {}, votes: {} };
  let eu = null;
  let escolha = [];          // ids na ordem do 1º ao 5º
  let viewAtual = null;
  let arrastando = false;
  let ocupado = false;
  let resultadoVisto = "";

  const MAXIMO = 5;
  const votou = (m) => (dados.votes[m] || []).filter((id) => dados.games[id]).length === MAXIMO;
  const todosVotaram = () => MEMBROS.every(votou);
  const juntar = (nomes) => new Intl.ListFormat("pt-BR").format(nomes);
  const slug = (nome) =>
    nome.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

  let relogioAviso;
  function avisar(texto) {
    $("#aviso").textContent = texto;
    clearTimeout(relogioAviso);
    relogioAviso = setTimeout(() => ($("#aviso").textContent = ""), 4000);
  }

  async function carregar() {
    try {
      dados = await Store.ler();
      return true;
    } catch {
      avisar("Não consegui acessar o banco. Confira a internet e o config.js.");
      return false;
    }
  }

  /* ---------- navegação ---------- */
  const desenhar = { inicio: desenharInicio, voto: desenharVoto, espera: desenharEspera, resultado: desenharResultado };

  function mostrar(nome) {
    const view = $(`#v-${nome}`);
    if (viewAtual) viewAtual.hidden = true;
    viewAtual = view;
    view.hidden = false;
    desenhar[nome]();
    window.scrollTo(0, 0);
    gsap.fromTo(view, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, clearProps: "transform" });
    if (nome === "resultado") revelar();
  }

  const nomeView = () => viewAtual?.id.slice(2);

  /* ---------- início ---------- */
  function desenharInicio() {
    const caixa = $("#membros");
    if (!caixa.children.length) {
      for (const m of MEMBROS) {
        const b = el("button", "membro");
        b.type = "button";
        b.dataset.membro = m;
        b.append(el("strong", "", m), el("span"));
        b.addEventListener("click", () => entrar(m));
        caixa.append(b);
      }
    }
    for (const b of caixa.children) {
      const ok = votou(b.dataset.membro);
      b.classList.toggle("votou", ok);
      b.querySelector("span").textContent = ok ? "já votou" : "falta votar";
    }
    const n = MEMBROS.filter(votou).length;
    $("#andamento").textContent = `${n} de ${MEMBROS.length} já votaram`;
    $("#ir-resultado").hidden = !todosVotaram();
  }

  async function entrar(membro) {
    await carregar();
    eu = membro;
    votosAbertos.clear();
    escolha = (dados.votes[eu] || []).filter((id) => dados.games[id]);
    if (!votou(eu)) mostrar("voto");
    else mostrar(todosVotaram() ? "resultado" : "espera");
  }

  /* ---------- voto ---------- */
  function desenharVoto() {
    $("#ola").textContent = `Sua vez, ${eu}`;
    desenharRanking();
    desenharJogos();
  }

  function desenharRanking() {
    const lista = $("#ranking");
    lista.querySelectorAll(".ficha").forEach((f) => Draggable.get(f)?.kill());
    lista.replaceChildren();
    for (let i = 0; i < MAXIMO; i++) {
      const vaga = el("li", "vaga");
      vaga.style.setProperty("--i", i);
      vaga.dataset.vazia = `${i + 1}º lugar, vale ${5 - i} ${i === 4 ? "ponto" : "pontos"}`;
      const id = escolha[i];
      if (id) vaga.append(criarFicha(id, i));
      lista.append(vaga);
    }
    const faltam = MAXIMO - escolha.length;
    const botao = $("#salvar");
    botao.disabled = faltam > 0 || ocupado;
    botao.textContent = faltam > 0 ? `Escolha mais ${faltam}` : "Salvar meu voto";
  }

  function criarFicha(id, i) {
    const nome = dados.games[id].nome;
    const ficha = el("div", "ficha");
    ficha.dataset.flipId = id;
    const pega = el("span", "pega", `${i + 1}º`);
    pega.title = "Arraste para mudar a ordem";
    ficha.append(pega, Foto.moldura(id, dados.games[id], "icone"), el("span", "nome", nome));
    const botao = (simbolo, rotulo, acao, desligado) => {
      const b = el("button", "mini", simbolo);
      b.type = "button";
      b.setAttribute("aria-label", `${rotulo} ${nome}`);
      b.disabled = desligado;
      b.addEventListener("click", acao);
      ficha.append(b);
    };
    botao("↑", "Subir", () => mover(i, i - 1), i === 0);
    botao("↓", "Descer", () => mover(i, i + 1), i === escolha.length - 1);
    botao("✕", "Tirar", () => alternar(id), false);

    Draggable.create(ficha, {
      type: "y",
      trigger: pega,
      onPress() { arrastando = true; gsap.to(ficha, { scale: 1.04, duration: t(0.2) }); gsap.set(ficha.parentNode, { zIndex: 5 }); },
      onRelease() {
        arrastando = false;
        const passo = ficha.parentNode.offsetHeight + 8;
        const destino = gsap.utils.clamp(0, escolha.length - 1, i + Math.round(this.y / passo));
        if (destino !== i) mover(i, destino);
        else { gsap.to(ficha, { y: 0, scale: 1, duration: t(0.35) }); gsap.set(ficha.parentNode, { clearProps: "zIndex" }); }
      },
    });
    return ficha;
  }

  function reordenar(mudanca) {
    const estado = Flip.getState("#ranking .ficha");
    mudanca();
    desenharRanking();
    desenharJogos();
    Flip.from(estado, {
      targets: "#ranking .ficha",
      duration: t(0.5),
      ease: "suave",
      onEnter: (novos) => gsap.fromTo(novos, { autoAlpha: 0, scale: 0.85 }, { autoAlpha: 1, scale: 1 }),
    });
  }

  function mover(de, para) {
    reordenar(() => escolha.splice(para, 0, ...escolha.splice(de, 1)));
  }

  function alternar(id) {
    if (!escolha.includes(id) && escolha.length >= MAXIMO) {
      avisar("Seu top 5 está cheio. Tire um jogo para colocar outro.");
      return;
    }
    reordenar(() => {
      escolha = escolha.includes(id) ? escolha.filter((x) => x !== id) : [...escolha, id];
    });
  }

  function desenharJogos() {
    const caixa = $("#jogos");
    const lista = Object.entries(dados.games).sort((a, b) => a[1].nome.localeCompare(b[1].nome, "pt-BR"));
    caixa.replaceChildren();
    if (!lista.length) caixa.append(el("p", "vazio", "Nenhum jogo ainda. Adicione o primeiro."));
    for (const [id, jogo] of lista) {
      const posicao = escolha.indexOf(id);
      const cartao = el("article", "cartao" + (posicao >= 0 ? " escolhido" : ""));
      cartao.dataset.id = id;
      const b = el("button", "escolher");
      b.type = "button";
      b.setAttribute("aria-pressed", posicao >= 0);
      b.append(Foto.moldura(id, jogo, "capa"), el("strong", "", jogo.nome));
      if (jogo.desc) b.append(el("small", "", jogo.desc));
      b.addEventListener("click", () => alternar(id));
      const editar = el("button", "editar", "Editar");
      editar.type = "button";
      editar.setAttribute("aria-label", `Editar ${jogo.nome}`);
      editar.addEventListener("click", () => abrirJanela(id));
      cartao.append(b, editar);
      if (posicao >= 0) cartao.append(el("span", "selo", `${posicao + 1}º`));
      caixa.append(cartao);
    }
  }

  function confirmarEmDoisCliques(botao, pergunta, acao) {
    const original = botao.textContent;
    let armado;
    botao.addEventListener("click", () => {
      if (armado) { clearTimeout(armado); armado = null; botao.textContent = original; return acao(); }
      botao.textContent = pergunta;
      armado = setTimeout(() => { armado = null; botao.textContent = original; }, 3000);
    });
  }

  async function tentar(gravacao, aoConcluir) {
    try {
      await gravacao();
      aoConcluir?.();
      return true;
    } catch {
      avisar("Não deu para salvar. Tente de novo.");
      return false;
    }
  }

  /* ---------- cadastro e edição de jogos ---------- */
  const janela = $("#janela");
  let editando = null;       // id do jogo aberto, ou null para um novo
  let emLista = false;
  let fotoNova;              // undefined = não mudou, null = remover, texto = nova foto
  let sessao = 0;            // ignora respostas que chegam depois de a janela mudar

  const limpar = (texto) => texto.trim().replace(/\s+/g, " ");
  const erro = (texto) => ($("#erro-jogo").textContent = texto);
  const emUso = (id) => escolha.includes(id) || Object.values(dados.votes).some((v) => v.includes(id));
  const repetido = (nome, menos) =>
    Object.entries(dados.games).some(([id, j]) => id !== menos && slug(j.nome) === slug(nome));
  function idLivre(nome) {
    const base = slug(nome);
    let id = base;
    for (let n = 2; dados.games[id]; n++) id = `${base}-${n}`;
    return id;
  }

  function mostrarPrevia(dado) {
    const img = $("#previa");
    if (dado) img.src = dado;
    else img.removeAttribute("src");
    img.hidden = !dado;
    $("#convite").hidden = !!dado;
    $("#tirar-foto").hidden = !dado;
  }

  function trocarModo(lista) {
    emLista = lista;
    $("#area-um").hidden = lista;
    $("#area-lista").hidden = !lista;
    $("#janela-titulo").textContent = editando ? "Editar jogo" : lista ? "Adicionar vários" : "Novo jogo";
    $("#gravar-jogo").textContent = editando ? "Salvar alterações" : lista ? "Adicionar todos" : "Adicionar jogo";
    $("#modo-lista").textContent = lista ? "Adicionar um com foto" : "Adicionar vários nomes";
    erro("");
  }

  function abrirJanela(id = null) {
    editando = id;
    fotoNova = undefined;
    const minha = ++sessao;
    const jogo = id ? dados.games[id] : null;
    $("#form-jogo").reset();
    $("#campo-nome").value = jogo?.nome || "";
    $("#campo-desc").value = jogo?.desc || "";
    $("#modo-lista").hidden = !!id;
    $("#apagar-jogo").hidden = !id || emUso(id);
    $("#gravar-jogo").disabled = false;
    mostrarPrevia(null);
    trocarModo(false);
    if (jogo?.foto) {
      Foto.buscar(id, jogo.foto).then((dado) => {
        if (minha === sessao && fotoNova === undefined && Foto.valida(dado)) mostrarPrevia(dado);
      });
    }
    janela.showModal();
    gsap.fromTo(janela, { y: 30, scale: 0.94, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: t(0.45), clearProps: "all" });
  }

  async function receberFoto(arquivo) {
    if (!arquivo) return;
    const minha = sessao;
    $("#gravar-jogo").disabled = true;
    try {
      const dado = await Foto.reduzir(arquivo);
      if (minha !== sessao) return;
      fotoNova = dado;
      mostrarPrevia(dado);
      erro("");
    } catch {
      if (minha === sessao) erro("Não consegui abrir essa imagem. Tente um arquivo JPG ou PNG.");
    } finally {
      if (minha === sessao) $("#gravar-jogo").disabled = false;
    }
  }

  // devolve o id salvo, ou null se algo impediu
  async function salvarUm() {
    const id = editando;
    const nome = limpar($("#campo-nome").value);
    const desc = limpar($("#campo-desc").value);
    if (!slug(nome)) return erro("Escreva o nome do jogo."), null;
    if (!(await carregar())) return erro("Sem acesso ao banco. Tente de novo."), null;
    if (id && !dados.games[id]) return erro("Esse jogo foi apagado por outra pessoa."), null;
    if (repetido(nome, id)) return erro("Esse jogo já está na lista."), null;

    const destino = id || idLivre(nome);
    const antes = dados.games[destino];
    const jogo = { nome, por: antes?.por || eu };
    if (desc) jogo.desc = desc;
    const versao = fotoNova === undefined ? antes?.foto : fotoNova && Date.now();
    if (versao) jogo.foto = versao;
    try {
      // a foto vai primeiro, para ninguém ver o jogo apontando para uma foto que não chegou
      if (fotoNova) { await Store.salvarFoto(destino, fotoNova); Foto.guardar(destino, versao, fotoNova); }
      await Store.salvarJogo(destino, jogo);
      dados.games[destino] = jogo;
      if (fotoNova === null && antes?.foto) await Store.salvarFoto(destino, null);
    } catch {
      return erro("Não deu para salvar. Tente de novo."), null;
    }
    return destino;
  }

  async function salvarLista() {
    const nomes = $("#campo-lista").value.split(/\r?\n/).map((n) => limpar(n).slice(0, 60)).filter(slug);
    if (!nomes.length) return erro("Escreva pelo menos um nome."), null;
    if (!(await carregar())) return erro("Sem acesso ao banco. Tente de novo."), null;
    const novos = [];
    for (const nome of nomes) {
      if (repetido(nome)) continue;
      const id = idLivre(nome);
      const jogo = { nome, por: eu };
      try { await Store.salvarJogo(id, jogo); } catch { return erro("Não deu para salvar tudo. Tente de novo."), null; }
      dados.games[id] = jogo;
      novos.push(id);
    }
    if (!novos.length) return erro("Esses jogos já estão na lista."), null;
    return novos;
  }

  function redesenharVoto() {
    escolha = escolha.filter((id) => dados.games[id]);
    desenharRanking();
    desenharJogos();
  }

  $("#form-jogo").addEventListener("submit", async (e) => {
    e.preventDefault();
    const botao = $("#gravar-jogo");
    if (botao.disabled) return;
    botao.disabled = true;
    const minha = sessao;
    const feito = emLista ? await salvarLista() : await salvarUm();
    if (minha === sessao) botao.disabled = false;
    redesenharVoto();
    if (!feito) return;
    if (minha === sessao) janela.close();
    const ids = [feito].flat();
    const cartoes = [...$("#jogos").children].filter((c) => ids.includes(c.dataset.id));
    gsap.from(cartoes, { scale: 0.6, autoAlpha: 0, duration: t(0.6), stagger: t(0.05), ease: "back.out(1.8)", clearProps: "all" });
  });

  confirmarEmDoisCliques($("#apagar-jogo"), "Clique de novo para apagar", async () => {
    const id = editando;
    if (!(await carregar())) return erro("Sem acesso ao banco. Tente de novo.");
    if (emUso(id)) return erro("Alguém já votou nesse jogo, então ele fica na lista.");
    const temFoto = dados.games[id]?.foto;
    if (!(await tentar(() => Store.apagarJogo(id), () => delete dados.games[id]))) return erro("Não deu para apagar.");
    if (temFoto) await tentar(() => Store.salvarFoto(id, null));
    janela.close();
    redesenharVoto();
  });

  $("#abrir-novo").addEventListener("click", () => abrirJanela());
  $("#fechar").addEventListener("click", () => janela.close());
  $("#modo-lista").addEventListener("click", () => trocarModo(!emLista));
  janela.addEventListener("close", () => sessao++);
  $("#campo-foto").addEventListener("change", (e) => { receberFoto(e.target.files[0]); e.target.value = ""; });
  $("#tirar-foto").addEventListener("click", () => { fotoNova = null; mostrarPrevia(null); });
  janela.addEventListener("paste", (e) => {
    const arquivo = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
    if (arquivo && !emLista) { e.preventDefault(); receberFoto(arquivo); }
  });
  // arrastar e soltar a imagem sobre a área da foto
  const area = $("#area-foto");
  for (const tipo of ["dragenter", "dragover"]) area.addEventListener(tipo, (e) => { e.preventDefault(); area.classList.add("sobre"); });
  area.addEventListener("dragleave", () => area.classList.remove("sobre"));
  area.addEventListener("drop", (e) => { e.preventDefault(); area.classList.remove("sobre"); receberFoto(e.dataTransfer.files[0]); });

  $("#salvar").addEventListener("click", async () => {
    if (ocupado || escolha.length !== MAXIMO) return;
    ocupado = true;
    $("#salvar").disabled = true;
    const voto = [...escolha];
    const ok = await tentar(() => Store.salvarVoto(eu, voto), () => (dados.votes[eu] = voto));
    if (ok) await carregar();
    ocupado = false;
    if (ok) mostrar(todosVotaram() ? "resultado" : "espera");
    else desenharRanking();
  });

  /* ---------- espera ---------- */
  function desenharEspera() {
    const faltam = MEMBROS.filter((m) => !votou(m));
    $("#faltam").textContent = `O resultado aparece quando ${juntar(faltam)} ${faltam.length > 1 ? "votarem" : "votar"}.`;
    const focado = document.activeElement?.closest("#status li")?.dataset.membro;
    $("#status").replaceChildren(...MEMBROS.map(linhaStatus));
    if (focado) $(`#status li[data-membro="${focado}"] button`)?.focus({ preventScroll: true });
  }

  const votosAbertos = new Set(); // continua aberto quando a tela se atualiza sozinha

  // Quem já votou vira um botão que mostra o top 5 da pessoa.
  function linhaStatus(m) {
    const li = el("li", votou(m) ? "votou" : "");
    li.dataset.membro = m;
    if (!votou(m)) {
      li.append(el("div", "linha"));
      li.firstChild.append(el("span", "", m), el("span", "", "esperando"));
      return li;
    }
    const aberto = votosAbertos.has(m);
    const botao = el("button", "linha");
    botao.type = "button";
    botao.setAttribute("aria-expanded", aberto);
    botao.append(el("span", "", m), el("span", "ver", aberto ? "ocultar" : "ver voto"));
    botao.addEventListener("click", () => {
      if (!votosAbertos.delete(m)) votosAbertos.add(m);
      const nova = linhaStatus(m);
      $(`#status li[data-membro="${m}"]`).replaceWith(nova);
      nova.querySelector("button").focus({ preventScroll: true });
      if (votosAbertos.has(m)) {
        gsap.from(nova.querySelector(".voto"), { height: 0, duration: t(0.45), clearProps: "height" });
        gsap.from(nova.querySelectorAll(".voto li"), { autoAlpha: 0, x: -14, duration: t(0.4), stagger: t(0.06), clearProps: "all" });
      }
    });
    li.append(botao);
    if (aberto) {
      const lista = el("ol", "voto");
      lista.append(...dados.votes[m].filter((id) => dados.games[id]).map((id, i) => {
        const item = el("li");
        item.append(el("b", "", `${i + 1}º`), Foto.moldura(id, dados.games[id], "icone"), el("span", "", dados.games[id].nome));
        return item;
      }));
      li.append(lista);
    }
    return li;
  }

  /* ---------- resultado ---------- */
  const assinatura = () => JSON.stringify(calcularRanking(dados.games, dados.votes, MEMBROS).map((j) => [j, dados.games[j.id]]));
  const numero = (n) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function desenharResultado() {
    resultadoVisto = assinatura();
    const ranking = calcularRanking(dados.games, dados.votes, MEMBROS);
    $("#top").replaceChildren(...ranking.map((jogo, i) => {
      const li = el("li", "item" + (i === 0 ? " campeao" : ""));
      const barra = el("span", "barra");
      barra.style.width = `${(jogo.media / 5) * 100}%`;
      const info = el("div");
      info.append(el("h3", "", jogo.nome), el("p", "", jogo.votos.map((v) => `${v.membro} ${v.posicao}º`).join(", ")));
      const media = el("span", "media", numero(jogo.media));
      media.dataset.valor = jogo.media;
      const dadosJogo = dados.games[jogo.id];
      if (i === 0) {
        if (dadosJogo.desc) info.append(el("p", "descricao", dadosJogo.desc));
        li.append(barra);
        if (dadosJogo.foto) li.append(Foto.moldura(jogo.id, dadosJogo, "capa"));
        li.append(info, media);
      } else {
        li.append(barra, el("span", "lugar", `${i + 1}º`), Foto.moldura(jogo.id, dadosJogo, "icone"), info, media);
      }
      return li;
    }));
  }

  // Revela do 5º até o campeão, com contagem das médias e confete.
  function revelar() {
    if (calmo) return;
    const itens = gsap.utils.toArray("#top .item");
    const linha = gsap.timeline({ delay: 0.25 });
    [...itens].reverse().forEach((item, k) => {
      const quando = k * 0.28 + (k === itens.length - 1 ? 0.25 : 0);
      const media = item.querySelector(".media");
      const conta = { v: 0 };
      linha
        .from(item, { autoAlpha: 0, y: 30, scale: 0.92, duration: 0.7 }, quando)
        .from(item.querySelector(".barra"), { scaleX: 0, duration: 1 }, quando + 0.15)
        .to(conta, { v: +media.dataset.valor, duration: 0.9, onUpdate: () => (media.textContent = numero(conta.v)) }, quando);
    });
    linha.add(() => festejar(itens[0]), "-=0.5");
  }

  function festejar(alvo) {
    if (!alvo?.offsetParent) return;
    const r = alvo.getBoundingClientRect();
    const cores = ["#b8f26b", "#e4f7e8", "#4ccf8a", "#ffe27a"];
    for (let i = 0; i < 70; i++) {
      const c = el("i", "confete");
      c.style.background = gsap.utils.random(cores);
      document.body.append(c);
      gsap.set(c, { left: r.left + r.width / 2, top: r.top + r.height / 3 });
      gsap.to(c, {
        duration: 2.2,
        ease: "none",
        rotation: gsap.utils.random(-540, 540),
        physics2D: { velocity: gsap.utils.random(220, 560), angle: gsap.utils.random(215, 325), gravity: 640 },
        onComplete: () => c.remove(),
      });
      gsap.to(c, { opacity: 0, delay: 1.5, duration: 0.7 });
    }
  }

  confirmarEmDoisCliques($("#zerar"), "Clique de novo para apagar todos os votos", async () => {
    if (await tentar(() => Store.zerarVotos(), () => (dados.votes = {}))) {
      eu = null;
      escolha = [];
      mostrar("inicio");
    }
  });

  $("#ir-resultado").addEventListener("click", () => { eu = null; mostrar("resultado"); });
  document.querySelectorAll("[data-voltar]").forEach((b) =>
    b.addEventListener("click", async () => { eu = null; await carregar(); mostrar("inicio"); }));
  document.querySelectorAll("[data-editar]").forEach((b) =>
    b.addEventListener("click", () => {
      escolha = (dados.votes[eu] || []).filter((id) => dados.games[id]);
      mostrar("voto");
    }));

  /* ---------- atualização enquanto os outros votam ---------- */
  async function atualizar() {
    if (document.hidden || arrastando || ocupado) return;
    const antes = JSON.stringify(dados);
    if (!(await carregar()) || arrastando || antes === JSON.stringify(dados)) return;
    const nome = nomeView();
    if (nome === "inicio") desenharInicio();
    if (nome === "voto") {
      escolha = escolha.filter((id) => dados.games[id]);
      desenharRanking();
      desenharJogos();
    }
    if (nome === "espera") todosVotaram() ? mostrar("resultado") : desenharEspera();
    if (nome === "resultado") {
      if (!todosVotaram()) mostrar("inicio");
      else if (assinatura() !== resultadoVisto) mostrar("resultado");
    }
  }
  setInterval(atualizar, 6000);
  document.addEventListener("visibilitychange", atualizar);

  /* ---------- abertura ---------- */
  (async () => {
    $("#modo").hidden = !Store.local;
    await carregar();
    mostrar("inicio");
    await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
    if (calmo || nomeView() !== "inicio") return;
    const titulo = SplitText.create("#v-inicio .titulo", { type: "words,chars" });
    gsap.timeline({ onComplete: () => titulo.revert() })
      .from(titulo.chars, { yPercent: 60, autoAlpha: 0, rotation: 8, stagger: 0.025, ease: "back.out(2)" })
      .from("#membros .membro", { y: 24, autoAlpha: 0, stagger: 0.07, clearProps: "transform" }, "-=0.45");
  })();
})();
