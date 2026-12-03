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
    ficha.append(pega, el("span", "nome", nome));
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
    if (!lista.length) caixa.append(el("p", "vazio", "Nenhum jogo ainda. Adicione o primeiro acima."));
    for (const [id, jogo] of lista) {
      const marcado = escolha.includes(id);
      const chip = el("span", "chip" + (marcado ? " escolhido" : ""));
      chip.dataset.id = id;
      const b = el("button", "", jogo.nome);
      b.type = "button";
      b.setAttribute("aria-pressed", marcado);
      b.addEventListener("click", () => alternar(id));
      chip.append(b);
      // só dá para apagar um jogo que não está no voto de ninguém
      const usado = marcado || Object.values(dados.votes).some((v) => v.includes(id));
      if (!usado) {
        const x = el("button", "apagar", "✕");
        x.type = "button";
        x.setAttribute("aria-label", `Apagar ${jogo.nome} da lista`);
        confirmarEmDoisCliques(x, "apagar?", async () => {
          if (!(await carregar())) return;
          if (Object.values(dados.votes).some((v) => v.includes(id))) {
            avisar("Alguém já votou nesse jogo, então ele fica na lista.");
          } else {
            await tentar(() => Store.apagarJogo(id), () => delete dados.games[id]);
          }
          desenharJogos();
        });
        chip.append(x);
      }
      caixa.append(chip);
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

  async function adicionar(texto) {
    const nomes = texto.split(/[,;\n]+/).map((n) => n.trim().replace(/\s+/g, " ").slice(0, 60)).filter(Boolean);
    if (!nomes.length || !(await carregar())) return false;
    const novos = [];
    for (const nome of nomes) {
      const id = slug(nome);
      if (!id || dados.games[id]) continue;
      const jogo = { nome, por: eu };
      if (!(await tentar(() => Store.salvarJogo(id, jogo), () => (dados.games[id] = jogo)))) return false;
      novos.push(id);
    }
    if (!novos.length) avisar("Esse jogo já está na lista.");
    desenharJogos();
    const chips = [...$("#jogos").children].filter((c) => novos.includes(c.dataset.id));
    if (chips.length) gsap.from(chips, { scale: 0.4, autoAlpha: 0, stagger: t(0.05), ease: "back.out(1.8)" });
    return true;
  }

  $("#novo-jogo").addEventListener("submit", async (e) => {
    e.preventDefault();
    const campo = $("#nome-jogo");
    const texto = campo.value;
    campo.value = "";
    if (!(await adicionar(texto))) campo.value = texto;
  });
  // colar uma lista com um jogo por linha
  $("#nome-jogo").addEventListener("paste", (e) => {
    const texto = e.clipboardData.getData("text");
    if (!texto.includes("\n")) return;
    e.preventDefault();
    e.target.value = texto.split(/\r?\n/).filter(Boolean).join(", ");
  });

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
    $("#status").replaceChildren(...MEMBROS.map((m) => {
      const li = el("li", votou(m) ? "votou" : "");
      li.append(el("span", "", m), el("span", "", votou(m) ? "votou ✓" : "esperando"));
      return li;
    }));
  }

  /* ---------- resultado ---------- */
  const assinatura = () => JSON.stringify(calcularRanking(dados.games, dados.votes, MEMBROS));
  const numero = (n) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function desenharResultado() {
    resultadoVisto = assinatura();
    $("#editar-res").hidden = !eu;
    const ranking = calcularRanking(dados.games, dados.votes, MEMBROS);
    $("#top").replaceChildren(...ranking.map((jogo, i) => {
      const li = el("li", "item" + (i === 0 ? " campeao" : ""));
      const barra = el("span", "barra");
      barra.style.width = `${(jogo.media / 5) * 100}%`;
      const info = el("div");
      info.append(el("h3", "", jogo.nome), el("p", "", jogo.votos.map((v) => `${v.membro} ${v.posicao}º`).join(", ")));
      const media = el("span", "media", numero(jogo.media));
      media.dataset.valor = jogo.media;
      if (i === 0) li.append(barra, info, media);
      else li.append(barra, el("span", "lugar", `${i + 1}º`), info, media);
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
