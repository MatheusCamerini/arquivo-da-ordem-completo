# Continuidade do projeto

Atualizado em 25/12/2026: capítulo 5, ficha restrita/livre e itens do catálogo no mapa.

## 1. Estado
- **Concluído:** Etapas 1 (planejamento), 2 (base), 3 (fichas) e 4 (mapas).
- **Testado:** 17 testes das regras (`packages/rules/test`), 29 de integração
  (`apps/api/test/{access,characters,maps}.test.mjs`) com PostgreSQL 16, build completo e
  ensaio em navegador com mestre e jogadora (computador e largura de celular).
- **Capítulos 3 e 4 aplicados:** catálogo e modificações (`equipment.ts`), patente, carga,
  proteções, ataques, DT de habilidades, descanso e condições de PV/SAN.
- **Capítulo 5 aplicado:** rituais e poderes paranormais (`rituals.ts`), afinidade,
  Versatilidade. **Faltam** itens amaldiçoados e maldições (p. 144-151), inclusive a regra
  de patente mínima (agente especial) para usá-los.
- **Parcial:** Poderes
  de origem, classe e trilha só alteram os números listados em `compute.ts`; efeitos
  situacionais (gasto de PE, bônus condicionais) ficam com os jogadores. Bônus de utensílio
  e vestimenta, kit ausente e efeito de munição modificada no ataque são manuais.
  Do capítulo 4 ainda faltam iniciativa, condições de combate e investigação.
- **Não iniciado:** itens (5), revisão do tempo real (6), interface (7), deploy (8).

## Ficha restrita e livre
- `build.free` (padrão `false`), só o mestre altera.
- `compute()` separa `violations` (proibido, com `key` e `amount`), `pending` (falta
  escolher) e avisos de penalidade. `restrict.ts`: `allows`, `worsened`, `conform`.
- A tela esconde o que `allows` recusa; o servidor (`enforceRules`) usa a mesma conta.
  Só barra o que a alteração cria ou piora, para não travar fichas antigas.
- Escolhas de interpretação: cada avanço de NEX do Ocultista dá uma vaga de ritual do
  círculo disponível naquele momento; a afinidade vale assim que escolhida (o livro a
  desenvolve no próximo Transcender, o que o app não rastreia).
- Não travados: proficiência (o livro permite usar com penalidade), itens próprios,
  anotações de texto livre.
- Itens de marcador guardam `catalogId` (ou `null`); a Etapa 5 deve usá-lo ao entregar.

## Decisões do usuário
- Regras: **somente o livro básico**, sem *Sobrevivendo ao Horror*, edição atual (não o RPG 2).
- **Sem orçamento:** Render gratuito + Supabase gratuito (banco e, na Etapa 4, Storage).
- Sem domínio: sem envio de e-mail.
- Enviou os capítulos 1 (criação) e 2 (perícias) do livro v1.3. Depois enviou 3 (equipamentos) e 4 (regras). Enviou o 5 (O Outro Lado) em 25/12.
- Responde em português; não assumir experiência com programação.

## 2. Arquivos
| Caminho | Responsabilidade |
| --- | --- |
| `packages/rules/src/{data,compute,equipment,rituals,restrict}.ts` | dados do livro (com página) e cálculos |
| `packages/shared/src/{index,character}.ts` | schemas Zod, DTOs, nomes de eventos |
| `apps/api/src/maps/` | mapas, névoa (`fog.ts`), marcadores, pastas |
| `apps/web/src/views/MapView.vue`, `components/{MapList,Sigil}.vue` | telas de mapas e selo |
| `apps/api/src/characters/` | fichas: acesso, permissões, PV/PE/SAN |
| `apps/api/prisma/migrations/0002_characters` | tabela Character |
| `apps/web/src/views/CharacterView.vue`, `components/{CharacterList,Vitals,Sheet*}.vue` | telas das fichas |
| `apps/api/prisma/schema.prisma` + `migrations/0001_init` | modelagem e SQL |
| `apps/api/src/main.ts` | helmet, checagem de origem, arquivos do frontend |
| `apps/api/src/app.module.ts` | registro de tudo |
| `apps/api/src/common/` | env, Prisma, tokens, validação, limite de tentativas |
| `apps/api/src/auth/` | sessão, guard, cadastro, login, redefinição |
| `apps/api/src/campaigns/` | guard de papel, campanhas, membros, convites |
| `apps/api/src/realtime/` | gateway Socket.IO |
| `apps/web/src/` | `api.ts`, `socket.ts`, `router.ts`, `stores/`, `views/`, `components/MasterPanel.vue`, `styles.css` |
| `render.yaml`, `README.md` | deploy e instruções |

## 3. Arquitetura
- npm workspaces; TypeScript 6; NestJS 12 (ESM, imports com `.js`, `@Inject` explícito);
  Prisma 7 com `@prisma/adapter-pg`; Vue 3, Pinia, Vue Router, Vite 8; Socket.IO 4.
- Um único serviço web entrega API (`/api`) e frontend.
- **Autenticação:** token opaco em cookie `sid` HttpOnly/SameSite=Lax; só o hash no banco;
  30 dias; Argon2id. CSRF: toda escrita exige `Origin` conhecido.
- **Permissões:** `SessionGuard` → `CampaignGuard` (+ `@MasterOnly`). Não membro recebe 404.
  DTOs são montados campo a campo por papel. Todo recurso novo deve ser filtrado por `campaignId`.
- **Tempo real:** servidor → cliente. Salas `user:`, `session:`, `campaign:{id}:master|players`,
  escolhidas pelo servidor. Eventos só avisam; o cliente refaz a leitura pela API,
  inclusive ao reconectar. Emitir sempre depois de gravar.
- **Banco:** User, AuthSession, PasswordReset, Campaign, CampaignMember, Invitation, Character, MapFolder, GameMap, MapImage, MapMarker.
  RLS ligado sem políticas em todas as tabelas (bloqueia a Data API do Supabase).
  **Toda tabela nova precisa de `ENABLE ROW LEVEL SECURITY`.**
- **Fichas:** uma tabela `Character` (PC, NPC, THREAT). Partes editáveis em JSON
  validado por Zod (`profile`, `build`, `gear`, `notes`, `statblock`); PV/PE/SAN atuais e
  temporários em colunas. Máximos calculados no servidor. `PATCH` usa `version` (409 se
  mudou) e trava a linha; `vitals` aplica diferença sem usar versão. NPC revelado entrega só
  nome e `publicInfo`.
- **Decisões do aplicativo (não são regra do livro):** quem está com PV/PE/SAN cheios
  continua cheio quando o máximo muda; ficha restrita bloqueia, ficha livre só avisa; até 10 fichas por jogador;
  o jogador só exclui ficha em criação.
- Modelagem planejada para as próximas etapas: Item, InventoryEntry, ItemTransaction, MapFolder, Map,
  FogOperation, MapMarker, MarkerItem, Asset.
- Fog of war planejado: blocos de 256 px gerados no servidor; original nunca vai ao jogador.

## 4. Pendências
- Deploy real não testado, inclusive a conexão SSL com o Supabase.
- `npm audit` acusa 4 alertas altos (`effect` e `mysql2`), que vêm de dentro dos pacotes do
  Prisma. A aplicação não usa MySQL. Não rodar `npm audit fix --force` (troca versões do
  Prisma); reavaliar quando houver atualização do Prisma 7.
- As migrações `0001` e `0002` foram **escritas à mão**: o ambiente bloqueia o download do
  schema engine do Prisma, e os testes aplicaram o SQL com `psql`. `prisma migrate deploy`
  ainda não rodou. Em uma máquina com acesso, rodar `migrate deploy` e `migrate diff`
  para confirmar que não há diferença com o schema.
- Nesse ambiente, `npm run build` precisa de `PRISMA_SCHEMA_ENGINE_BINARY=/bin/true`
  (serve só para `generate`; não usar em produção).
- **Confirmado pelo usuário:** Cultista Arrependido tem metade só da SAN inicial; os ganhos
  por NEX são normais.
- Descanso em condição precária arredonda para baixo (o trecho não define o arredondamento).
- `gear.inventory[].catalogId` aponta para o catálogo; `build.prestige` só o mestre muda.
- O inventário fica no JSON da ficha; a Etapa 5 deve migrá-lo para itens de verdade.
- Não há testes automatizados do frontend.

## Mapas (decisões)
- Imagens no PostgreSQL (`MapImage`, WebP, lado máximo 3072), **não** no Supabase Storage
  como planejado: evita outra chave e permite testar tudo. Limite do plano: 500 MB.
- Névoa por grade de células (1 byte por célula). O jogador recebe uma imagem gerada no
  servidor com o escondido em preto (cache em memória por `version`), sem tiles.
- Canvas com `<img>` e SVG, sem Konva. Reavaliar quando vierem os tokens.
- Migração `0003_maps` escrita à mão, com RLS. Dependência nova: `sharp`.

## Rolagens (26/12)

- `packages/rules/src/dice.ts`, `apps/api/src/rolls/`, `DiceTab.vue`, `RollLog.vue`,
  `RollResult.vue`; migração `0004_rolls` (com RLS); evento `rolls.changed`.
- Conferido: testes e ensaio no navegador (mestre e jogador, largura 390 e 1280).
- Falta: iniciativa/turnos, aplicar habilidades e condições sozinhas, rajada.
- Desenho novo em `Sigil.vue` (ilha-caveira), pedido do usuário.

## Visual
A pedido do usuário: azul-esverdeado profundo, estética mais "aesthetic". Tokens em
`apps/web/src/styles.css`; fontes Cormorant Garamond e Manrope locais (@fontsource).

## 5. Última atividade e próximo passo
Última: rolagem de dados na ficha e desenho novo, testados (26/12). Entregue ao usuário só os arquivos alterados.
**Próximo (Etapa 5):** itens: criação, privado/disponível/entregue, transferência,
histórico; ligar aos marcadores e ao inventário das fichas. Depois: etapas 6 a 8.
Itens amaldiçoados do capítulo 5 entram junto. Não inventar regras nem copiar texto do livro.
