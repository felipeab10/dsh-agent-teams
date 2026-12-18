# dsh-agent-teams

Equipes de agentes no [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness):
**um orquestrador** delegando para **agentes subordinados por especialidade**,
cada um com **provider e modelo próprios** — o conceito do
[OpenBot](https://openbot.run/pt) (“uma equipe de agentes de IA no seu
computador”), como plugin visual e configurável do DSH.

## O que ele faz

- **Painel visual** na página do plugin (Plugins → Equipes de agentes) para
  criar/editar equipes por projeto: orquestrador + agentes, com persona,
  especialidade, conjunto de tools e modelo por agente.
- Cada agente vira um **Agent Preset** do DSH (`team-<equipe>-<agente>`),
  registrado dinamicamente — sem YAML manual.
- O orquestrador ganha a tool **`delegate_agent`**: delega tarefas em
  paralelo ao agente certo (`provider: spawn` + preset + `agentOptions`).

## Instalar

```bash
# a partir do GitHub (recomendado):
dsh plugin add github:felipeab10/dsh-agent-teams
```

Ou, em **Plugins → Add plugin**, informe o spec do GitHub. Requer um perfil
DSH com as rows padrão (`dsh-subagent`, `dsh-agent-preset-registry`, `tools`)
— a composição web padrão já as tem.

Depois: abra o painel do bundle, ajuste sua equipe, salve e inicie uma nova
sessão com o preset do orquestrador.

## Estrutura

| Arquivo | Papel |
|---|---|
| `lib/index.js` | Host: serviço de equipes, tool `delegate_agent`, registro de presets, config volatile editável no painel |
| `client/client.js` | Painel visual (`plugins.bundle.config`) em JS puro, via `configForms` |
| `cordis.patch.yml` | Linha do host + equipe padrão inicial editável |
| `locale/` `icon.svg` `docs/` | Metadados de exibição do Plugin Manager |

## Notas

- Campos `provider`/`model` vazios herdam o modelo do agente pai.
- Agentes subordinados não delegam (só o orquestrador tem `delegate_agent`).
- Presets são composições de plugins, não sandbox.

Licença: MIT.
