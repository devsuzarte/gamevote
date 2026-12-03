# O que a gente joga?

Site de uma página para o grupo (Benjamin, Elisa, Guilherme e Neves) escolher o próximo jogo em call.

## Como funciona

1. Abra o site e escolha quem você é.
2. Clique em **Adicionar jogo**: nome, foto e descrição (as duas últimas são opcionais). Dá para colar uma lista de nomes de uma vez, e completar cada jogo depois em **Editar**.
3. Monte seu top 5. Arraste ou use as setas para ordenar.
4. Enquanto faltam votos, a tela de espera mostra quem já votou e permite ver o voto de cada um.
5. Quando os quatro votarem, aparece o top 5 do grupo.

**Pontuação:** 1º = 5 pontos, 2º = 4, 3º = 3, 4º = 2, 5º = 1. Jogo fora do seu top 5 recebe 0.
A nota de cada jogo é a média desses pontos entre os quatro.
**Desempate:** mais pessoas votando no jogo, depois mais 1º lugares, depois ordem alfabética.

## Ligar o banco de dados (grátis)

Sem este passo o site fica em **modo teste**: cada aparelho vê só os próprios votos.

1. Entre em https://console.firebase.google.com com sua conta Google e crie um projeto (pode desativar o Analytics).
2. No menu, abra **Realtime Database** e clique em **Criar banco de dados**. Escolha a região e o modo bloqueado.
3. Na aba **Regras**, cole o conteúdo de `firebase-rules.json` e publique.
4. Na aba **Dados**, copie a URL do banco (algo como `https://seu-projeto-default-rtdb.firebaseio.com`).
5. No GitHub, abra **Settings → Secrets and variables → Actions → New repository secret**. Nome: `DATABASE_URL`. Valor: a URL copiada.

As regras deixam qualquer pessoa com a URL ler e alterar a lista e os votos. Não guarde nada sensível ali.
O secret deixa a URL fora do repositório, mas **não a esconde de quem abre o site**: ela vai no `config.js` publicado.

## Publicar no GitHub Pages

1. No repositório: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Na aba **Actions**, abra **Publicar no GitHub Pages** e clique em **Run workflow** (depois disso, cada push na `main` publica sozinho).

O site fica em https://devsuzarte.github.io/gamevote/

Rodando no seu PC, o `config.js` fica vazio e o site usa o modo teste.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `index.html`, `style.css`, `app.js` | Página, visual e interações (GSAP) |
| `config.js` | Nomes do grupo (a URL do banco entra na publicação) |
| `.github/workflows/pages.yml` | Publica o site e insere o secret `DATABASE_URL` |
| `store.js` | Leitura e gravação |
| `score.js` | Cálculo do ranking |
| `foto.js` | Reduz e carrega as fotos dos jogos |
