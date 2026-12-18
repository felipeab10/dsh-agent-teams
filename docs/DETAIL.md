# Equipes de agentes

Um orquestrador e agentes subordinados por especialidade — o conceito do
OpenBot ("uma equipe de agentes de IA no seu computador") dentro do DeepSeek
Harness.

## Como usar

1. Abra **Plugins → Equipes de agentes** e configure suas equipes no painel:
   - **Orquestrador**: nome, persona e (opcional) provider/modelo.
   - **Agentes**: id, nome, descrição/especialidade, persona, conjunto de
     tools (full/write/search/minimal) e **provider + modelo próprios**
     (vazio = herdar o modelo do pai).
2. Salve. A mudança vale ao vivo: os presets são re-registrados sem reiniciar.
3. Inicie uma **nova sessão com o preset do orquestrador** (ex.: "Orquestrador").
   Ele ganha a tool `delegate_agent` e delega cada tarefa ao agente certo,
   em paralelo quando possível.

## O que acontece por baixo

- Cada agente vira um **Agent Preset** (`team-<equipe>-<agente>`) registrado
  via `agentPresets.register`, com persona (`dsh-persona`) + tools por papel.
- A tool `delegate_agent` chama `subagents.startActivation` com
  `provider: 'spawn'`, `agentPreset` do agente e `agentOptions`
  (provider/model/reasoningEffort) quando definidos — por isso cada agente
  pode usar um modelo diferente.
- Os agentes subordinados **não** recebem `delegate_agent` (leaf-guard
  natural): só o orquestrador delega.

## Limites honestos

- O modelo de um agente só muda se o provider `spawn` aceitar
  `agentOptions` (na composição padrão do web aceita) e a rota for
  autorizada na sessão — senão o delegado roda com o modelo do pai e o erro
  aparece na chamada.
- Presets são composições de plugins, não sandbox de segurança.
