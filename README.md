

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

## Testes

Banco **descartável**:

```bash
DATABASE_URL=postgresql://.../ordem_test npm run build
DATABASE_URL=postgresql://.../ordem_test npm run db:migrate
TEST_DATABASE_URL=postgresql://.../ordem_test npm test
```