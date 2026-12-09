<div align="center">

# supalint

**Encontre os erros que vazam dados em apps Supabase + Next.js, antes de ir pro ar.**

[![CI](https://github.com/moraisthepc/supalint/actions/workflows/ci.yml/badge.svg)](https://github.com/moraisthepc/supalint/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/supalint.svg)](https://www.npmjs.com/package/supalint)
[![Licença: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[Começando](#começando) · [Regras](#regras) · [CI](#uso-em-ci) · [Configuração](#configuração) · [Contribuindo](CONTRIBUTING.md) · [English](README.md)

</div>

---

O supalint é um linter de segurança, sem configuração, para SaaS feitos com **Supabase** e **Next.js**. Ele lê o seu código e a pasta `supabase/migrations` e aponta os poucos erros que estão por trás da maioria dos vazamentos reais: chave service role indo parar no navegador, tabela sem Row Level Security, policy com `using (true)`, rota de API que nunca confere quem está chamando.

```bash
npx supalint
```

Sem conta, sem chave de API, sem arquivo de configuração. Seu código não sai da sua máquina.

## Por que existe

Com Supabase e Next.js dá pra lançar um SaaS num fim de semana. Os dois também deixam alguns erros muito fáceis de cometer e muito difíceis de perceber:

- A anon key é **pública por design**. Qualquer tabela sem RLS pode ser lida, e muitas vezes alterada, por quem abrir o DevTools.
- Um prefixo `NEXT_PUBLIC_` na service role key dá acesso de administrador ao banco pra qualquer visitante.
- Uma policy com `using (true)` parece segurança e não protege nada.
- Route handlers são URLs públicas. O middleware que redireciona pro `/login` geralmente não cobre `/api`.

Não são ataques sofisticados. Esses erros aparecem toda hora em apps feitos com pressa, inclusive em apps escritos com ajuda de IA. O supalint confere tudo isso em segundos e quebra o CI quando algum passa.

## Como fica a saída

```text
$ npx supalint

 CRITICAL (7)

  ✖ SUPA010  Supabase client created with the service key in a client component
    app/dashboard/page.tsx:6
    6 │ const supabase = createClient(
    createClient() is called with a service role / secret key inside a client component.
    Fix: In client components, create the client with the anon/publishable key only (createBrowserClient from @supabase/ssr). ...
    Docs: https://github.com/moraisthepc/supalint/blob/main/docs/rules/SUPA010.md

  ✖ SUPA004  Table without Row Level Security
    supabase/migrations/20240101000000_init.sql:20
    20 │ create table invoices (
    Table "public.invoices" does not have Row Level Security enabled. Anyone with the anon key can read and write it.
    Fix: Add `alter table public.invoices enable row level security;` and create policies for the access you intend.
    Docs: https://github.com/moraisthepc/supalint/blob/main/docs/rules/SUPA004.md

  ...

✖ 14 problems (7 critical, 2 high, 4 medium, 1 low) · 11 files scanned in 24ms
```

Essa é a saída real para [`test/fixtures/vulnerable`](test/fixtures/vulnerable), um app pequeno que comete todos os erros de propósito. As mensagens do CLI são em inglês.

## Começando

Precisa de Node.js 20 ou mais recente. Na raiz do seu projeto:

```bash
npx supalint
```

Para escanear outra pasta ou gerar saída para máquinas:

```bash
npx supalint ./apps/web
npx supalint --format json > supalint.json
npx supalint --format sarif --output supalint.sarif
```

Códigos de saída: `0` nada no nível de `--fail-on` ou acima, `1` achados no nível de `--fail-on` ou acima (padrão `high`), `2` erro de uso ou de configuração.

## Regras

| ID                               | Severidade     | O que encontra                                                                                 |
| -------------------------------- | -------------- | ---------------------------------------------------------------------------------------------- |
| [SUPA001](docs/rules/SUPA001.md) | critical       | Service role key em código client, em variável `NEXT_PUBLIC_` ou no `env` do `next.config`     |
| [SUPA002](docs/rules/SUPA002.md) | critical       | JWT com `"role": "service_role"` ou chave `sb_secret_` escrita no código                       |
| [SUPA003](docs/rules/SUPA003.md) | high           | Arquivo `.env*` fora do `.gitignore`                                                           |
| [SUPA004](docs/rules/SUPA004.md) | critical       | Tabela em `public` criada sem `enable row level security`                                      |
| [SUPA005](docs/rules/SUPA005.md) | critical a low | Policy com `using (true)` / `with check (true)`, ou aberta para `anon` sem conferir quem chama |
| [SUPA006](docs/rules/SUPA006.md) | high           | Função `security definer` sem `set search_path`                                                |
| [SUPA007](docs/rules/SUPA007.md) | medium         | Bucket de storage criado com `public = true`                                                   |
| [SUPA008](docs/rules/SUPA008.md) | medium         | Route handler / rota de API sem checagem de autenticação ou assinatura (heurística)            |
| [SUPA009](docs/rules/SUPA009.md) | low            | `next.config` sem CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy          |
| [SUPA010](docs/rules/SUPA010.md) | critical       | `createClient` com a service key dentro de componente client                                   |
| [SUPA011](docs/rules/SUPA011.md) | critical       | **Só no modo live:** tabela que devolve linhas para a anon key                                 |
| [SUPA012](docs/rules/SUPA012.md) | high a low     | Route handler / middleware / `next.config` com CORS `*` ou refletindo o header `Origin`        |

Cada página de regra explica o risco, mostra código vulnerável e corrigido e lista os falsos positivos conhecidos (em inglês). `npx supalint --list-rules` mostra a mesma lista.

## Modo live (opcional)

> **Use o modo live apenas em projetos Supabase que são seus ou que você tem autorização explícita para testar.**

A análise estática só enxerga os arquivos de migration. Tabelas criadas pelo painel ou policies editadas na mão ficam invisíveis. O modo live pergunta à sua API real o que um visitante anônimo consegue ler:

```bash
npx supalint --live --url https://<projeto>.supabase.co --anon-key "$NEXT_PUBLIC_SUPABASE_ANON_KEY"
```

Ele faz um `GET /rest/v1/<tabela>?select=*&limit=1` por tabela usando só a anon key e lista as tabelas que devolvem dados. Nunca escreve nada, nunca mostra nem guarda os dados retornados e se recusa a rodar com uma service role key. Veja [SUPA011](docs/rules/SUPA011.md).

## Uso em CI

### GitHub Action

Os achados aparecem na aba **Security → Code scanning** e como anotações nos pull requests.

```yaml
# .github/workflows/supalint.yml
name: supalint
on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read
  security-events: write # envia o SARIF para o code scanning

jobs:
  supalint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: moraisthepc/supalint@v1
        with:
          fail-on: high # critical | high | medium | low | none
```

| Input          | Padrão           | Descrição                                                  |
| -------------- | ---------------- | ---------------------------------------------------------- |
| `path`         | `.`              | Pasta a escanear                                           |
| `fail-on`      | `high`           | Falha o job quando houver achado nessa severidade ou acima |
| `upload-sarif` | `true`           | Envia o resultado para o code scanning do GitHub           |
| `sarif-file`   | `supalint.sarif` | Onde gravar o relatório SARIF                              |
| `config`       |                  | Caminho para um arquivo de configuração                    |

O code scanning é gratuito em repositórios públicos. Em repositórios privados ele exige o GitHub Advanced Security; nesse caso use `upload-sarif: false` e o job continua falhando quando houver achados.

### Qualquer outro CI

```bash
npx --yes supalint --fail-on high
```

## Configuração

Opcional. Crie `supalint.config.json` na pasta escaneada:

```json
{
  "ignoreRules": ["SUPA009"],
  "ignorePaths": ["scripts/**", "supabase/seed.sql"],
  "severity": { "SUPA008": "low" },
  "failOn": "critical"
}
```

| Opção         | Descrição                                             |
| ------------- | ----------------------------------------------------- |
| `ignoreRules` | IDs de regras para pular                              |
| `ignorePaths` | Padrões glob (relativos à pasta escaneada) para pular |
| `severity`    | Muda a severidade de uma regra                        |
| `failOn`      | Valor padrão de `--fail-on`                           |

### Ignorar um achado específico

Coloque um comentário na linha apontada ou na linha de cima:

```ts
// supalint-ignore SUPA008
export function GET() {
  return Response.json({ ok: true });
}
```

```sql
-- supalint-ignore SUPA007
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true);
```

Sem ID de regra, `supalint-ignore` silencia todas as regras naquela linha. Prefira informar o ID: o comentário documenta o que foi aceito de propósito.

## Como funciona

- Só lê arquivos. Não executa seu código, não instala nada, não envia seu código para lugar nenhum. O único acesso à rede é o modo `--live`, que você precisa ativar.
- O SQL é dividido em comandos tratando comentários, strings e corpos de função `$$`, então um `create table` dentro de comentário ou de função não é confundido com uma tabela de verdade.
- As checagens de JavaScript/TypeScript são baseadas em padrões. São rápidas e sem dependências, mas código fora do comum pode enganá-las. Cada página de regra lista os limites conhecidos.
- `node_modules`, `.next`, `dist`, `build`, lockfiles e arquivos com mais de 1 MB são ignorados.

O supalint complementa, e não substitui, o [Security Advisor do Supabase](https://supabase.com/docs/guides/database/database-advisors), a revisão de código e um pentest de verdade.

## Roadmap

- [ ] Mais detectores de segredos: chaves de Stripe, Mercado Pago, Asaas, OpenAI e Firebase em código client
- [ ] Policies de storage em `storage.objects` que liberam tudo
- [ ] CORS `*` com credenciais em route handlers
- [ ] Rate limit ausente em rotas de autenticação
- [ ] Server actions sem checagem de autenticação
- [ ] Detectar `.env` que já foi commitado no git
- [ ] Views sem `security_invoker` que contornam o RLS
- [ ] `--fix` para os casos mecânicos (adicionar `enable row level security`, `set search_path = ''`)
- [ ] JSON schema para o `supalint.config.json`

Ideias são bem-vindas: [abra uma issue](https://github.com/moraisthepc/supalint/issues/new/choose). As issues com a label [`good first issue`](https://github.com/moraisthepc/supalint/labels/good%20first%20issue) são um bom ponto de partida.

## Contribuindo

Regras novas são a melhor forma de ajudar, e criar uma leva mais ou menos uma hora. O [CONTRIBUTING.md](CONTRIBUTING.md) (em inglês) mostra o passo a passo. Issues e PRs em português também são bem-vindos.

Vulnerabilidades no próprio supalint devem ser reportadas de forma privada, como explicado no [SECURITY.md](SECURITY.md).

## Licença

[MIT](LICENSE)
