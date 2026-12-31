# Arquivo da Ordem

Mesa virtual privada para Ordem Paranormal RPG (somente livro básico).

**Pronto:** contas, login, redefinição de senha por link, campanhas, convites, papéis de
mestre e jogador, presença, tempo real, fichas (personagens, NPCs e ameaças) e mapas.
**Ainda não existe:** controle de itens entre fichas e iniciativa.

## Dados

- Perícias podem ser favoritadas (★) e ficam no topo da aba; a lista fica no navegador, por ficha.
- A ficha pode ser exportada em texto ou JSON (ainda não há importação).

- Na ficha, a aba **Dados** rola atributos, perícias, ataques, dano e expressões livres (`2d6+3`).
- O servidor sorteia e calcula pela **ficha salva**. Teste: um d20 por ponto de atributo, vale o
  melhor; atributo 0 rola dois e vale o pior. Crítico multiplica só os dados da arma.
- +O / −O e bônus da situação são digitados na hora. Os −O por falta de proficiência e da
  motosserra entram sozinhos. Se os −O zerarem os dados, vale a regra do atributo 0 (o livro não
  trata esse caso; é uma decisão do sistema).
- Rolagem do mestre é secreta por padrão. Os jogadores veem das rolagens alheias só nome, teste e
  total. Ficam guardadas as últimas 200 por campanha.
- Habilidades como Ataque Especial e Perito não são aplicadas sozinhas: some no bônus ou nos
  dados extras.

## Mapas
- Só o mestre envia imagens (JPG, PNG ou WebP, até 15 MB), cria pastas e marcadores.
- Todo mapa começa oculto e coberto de névoa. Use **Revelar área** arrastando no mapa e
  marque **Mostrar aos jogadores**.
- O que está sob a névoa sai preto do servidor: o jogador não recebe a imagem original.
- O marcador aparece ao jogador quando o mestre muda a situação e a área está revelada.
  O segredo do mestre e itens não liberados nunca são enviados.
- Nos itens do marcador, escolha da lista do sistema (catálogo do livro) ou escreva um item
  próprio. O item ainda não vai sozinho para o inventário da ficha.
- As imagens ficam no banco de dados. O plano gratuito do Supabase tem 500 MB.

## Fichas
- O jogador cria a própria ficha e clica em **Salvar** depois de editar. PV, PE e SAN
  mudam na hora, sem salvar.
- **Concluir criação** trava atributos, classe, NEX, perícias e habilidades. O mestre
  pode reabrir a criação ou liberar a edição nas configurações da campanha.
- O mestre vê tudo, inclusive as anotações dos jogadores. O jogador só vê a própria
  ficha e o nome e o texto dos NPCs que o mestre mostrar.
- Toda ficha tem um **modo**, que só o mestre troca:
  - **Restrita** (padrão): só aparece o que as regras permitem (trilha, atributos, graus de
    perícia, poderes, rituais, itens). O servidor também recusa o resto. Bônus e ajustes
    manuais são do mestre, e o jogador só conclui a criação com a ficha completa.
  - **Livre**: sem travas. Os avisos continuam aparecendo.
- **Ajustar às regras** treina o obrigatório e desfaz escolhas não permitidas.
- Inventário com o catálogo do livro (armas, proteções, itens, modificações): ataques,
  Defesa, carga, sobrecarga e categorias são calculados. Itens próprios também valem.
- A patente vem dos pontos de prestígio, que só o mestre altera.
- O botão de descanso (Dormir/Relaxar) e os avisos de machucado, morrendo, perturbado,
  enlouquecendo e dano massivo seguem o capítulo 4.
- Rituais (círculos, custo, formas Discente e Verdadeiro) e poderes paranormais do
  capítulo 5, com nomes, números e resumos curtos. Para o efeito completo, consulte o livro.

## Publicar sem custo (Supabase + Render)

Este roteiro ainda não foi executado em uma conta real. Se algum passo falhar,
copie a mensagem de erro para a próxima conversa.

1. **GitHub:** crie um repositório **privado** e envie o conteúdo desta pasta.
2. **Supabase:** crie um projeto. Em *Connect*, copie o endereço **Session pooler**
   (porta 5432), troque a senha e acrescente no final:
   `?sslmode=require&uselibpqcompat=true`
   (conexão cifrada, sem verificação do certificado).
3. **Render:** *New > Blueprint*, escolha o repositório. Cole o endereço em
   `DATABASE_URL`.
4. Espere o deploy e abra o endereço `...onrender.com`. Crie sua conta.
5. A chave `ADMIN_KEY` fica em *Environment* no painel do Render. Não a compartilhe.

Antes de cada sessão: abra o site com um minuto de antecedência. Se o projeto do
Supabase estiver pausado, reative no painel.

### Jogador esqueceu a senha
Na tela de entrada, clique em "Sou o dono do site", informe o e-mail e a
`ADMIN_KEY` e envie o link gerado. Vale 1 hora, uma vez.

## Rodar no computador

Requer Node 22.12+ e PostgreSQL.

```bash
npm ci
cp apps/api/.env.example apps/api/.env   # ajuste os valores
npm run build
npm start                                # aplica migrações; http://localhost:3000
```

Para desenvolver: `npm run dev:api` e `npm run dev:web` em dois terminais,
com `APP_ORIGIN=http://localhost:5173`.

- Na aba **Habilidades**, cada habilidade abre com um resumo e um campo para a sua descrição.
- **Exportar** gera um texto ou uma cópia em JSON. **Importar ficha**, na página da campanha,
  cria uma ficha nova a partir do JSON (não altera as existentes). Do jogador, a importação
  segue o modo restrito e não traz bônus, ajustes nem prestígio.

## Regras
**Consultar regras** abre a busca por título ou texto: resumos das regras gerais, perícias,
poderes, rituais e itens. O mestre escreve ali as **regras da mesa**, visíveis ou não aos
jogadores.

## Imagens e NPCs no mapa
- A imagem do personagem (arquivo ou link https) aparece para quem pode ver a ficha.
- Num marcador, o mestre liga NPCs ou ameaças. **Jogadores veem** mostra o nome; a imagem e o
  texto liberado só aparecem se a ficha também estiver revelada.

## Portais, tokens e ataques

- Portal: no marcador, escolha o mapa de destino. Os jogadores atravessam quando o ponto está
  “Descoberto” e o destino está mostrado.
- Tokens: o mestre coloca fichas pelo painel do mapa. Cada jogador arrasta só o próprio, em
  área revelada (dá para desligar nas configurações da campanha).
- Ataques anotados à mão: dados de ataque como `2d20+5`, dano como `1d8+2 corte`, crítico como
  `19/x3`. Depois de salvar, role na aba “Dados”.

## Janelas, entrega de itens e backup

- No mapa, “Janela” abre fichas por cima (até 4), para consultar e rolar sem sair.
- No marcador, o mestre escolhe a ficha em “Entregar para” e toca em “Entregar” no item.
- Na campanha, “Backup e espaço” baixa um ZIP com tudo e mostra o uso do banco.

## Iniciativa, condições, troca de itens e restauração

- “Iniciativa” (na campanha e no mapa): o mestre marca quem entra; cada jogador rola a sua.
- “Condições” na ficha: servem de lembrete, sem aplicar penalidades sozinhas.
- “Combate e itens” → “Passar item para outra ficha” (com a ficha salva).
- Na tela de campanhas, “Restaurar um backup” cria uma campanha nova a partir do ZIP.

## Versões do mapa e pastas de fichas

- No mapa, em “Este mapa” → “Versões”, envie a imagem de noite, com névoa etc. (mesmo formato).
  Troque em “Versão”, no alto. Marcadores, névoa e tokens são os mesmos.
- “Ver marcadores” some com os pontos só na sua tela.
- Depois de atravessar um portal, “Voltar para …” leva ao mapa anterior.
- Na campanha, “Organizar em pastas” move várias fichas de uma vez e põe pastas dentro de pastas.
  No mesmo modo dá para excluir várias fichas de uma vez.

## Mostrar só para alguns jogadores

- Mapa: ligue “Mostrar aos jogadores” e marque quem vê (ninguém marcado = todos).
- Ficha: na aba do mestre, “Ou mostrar só para:” (vale o mesmo que revelar, só para eles).

## Aparência dos tokens

No mapa, clique no token e abra **Aparência do token**: moldura (corda, ferro, selo de cera, Sangue, Morte, Conhecimento, Energia ou Medo), cor, desenho (imagem da ficha, iniciais ou um símbolo),
tamanho e, para imagens de corpo inteiro, mostrar a parte de cima. Vale para a ficha em todos os mapas. O mestre muda
qualquer token; o jogador, só o do próprio personagem. Por padrão o token é pequeno e sem nome (o nome aparece ao passar o mouse ou clicar).
**Mostrar o nome embaixo deste token** liga a faixa de um token só, para todos; **Ver nomes**, no alto do mapa, tira
as de todos apenas neste navegador.
Banco: migração `0011_token_style` (uma coluna nova em `Character`), aplicada sozinha pelo `npm start`.

## Documentos nos itens e figura solta no token

No item (no marcador do mapa ou no inventário), o mestre usa **Anexar documento**: título, texto e, se quiser, um PDF ou
imagem de até 5 MB. Salve o marcador ou a ficha depois. O documento acompanha o item quando ele é entregue ou passado a
outra ficha. O jogador lê se o item estiver no inventário do personagem dele ou liberado num ponto descoberto.

No token, **Figura solta** aceita um PNG ou WebP sem fundo: aparece sem moldura nem recorte. Quem vê o token vê a figura.

Por padrão o token é a **foto da ficha**, solta e sem moldura (quem vê o token vê a foto; a ficha continua fechada).
Para emoldurar, escolha uma moldura em Aparência do token.

Cada ficha guarda até 8 imagens (normal, ferida, transformada…), com o nome do arquivo. **Botão direito no token** muda o tamanho (de 10% a 400%, com casas decimais, arrastando ou digitando; 100% é o padrão), gira de 45 em 45 graus, espelha, troca
a imagem ou volta à moldura (no Android, toque longo; no iPhone, use o painel). Os outros jogadores só recebem a que
está em uso. Banco: migração `0013_token_image_versions`.

Banco: migração `0012_documents_token_image` (tabelas `CampaignDocument` e `CharacterTokenImage`, com RLS), aplicada pelo
`npm start`. Os arquivos ficam no banco e contam no limite do plano gratuito.

## Testes

Use um banco **descartável**:

```bash
DATABASE_URL=postgresql://.../ordem_test npm run build
DATABASE_URL=postgresql://.../ordem_test npm run db:migrate
TEST_DATABASE_URL=postgresql://.../ordem_test npm test
```

## Limites conhecidos
- O limite de tentativas e a presença ficam em memória: uma única instância.
- O e-mail das contas não é verificado.
