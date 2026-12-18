/**
 * dsh-agent-teams — host
 *
 * Equipes de agentes no DSH, no conceito do OpenBot: um ORQUESTRADOR (preset
 * `orquestrador`, ou o preset configurado) delega para agentes subordinados
 * por especialidade, cada um montado a partir da configuração editável no
 * painel visual do plugin (Plugins > este bundle).
 *
 * Como funciona (só APIs públicas do DSH):
 *  - `ctx.agentPresets.register(...)` registra um preset por agente da equipe
 *    (persona + conjunto de tools) e um preset para o orquestrador.
 *  - A tool `delegate_agent` (registrada em `ctx.tools`, visível apenas ao
 *    orquestrador) chama `ctx.subagents.startActivation({ provider: 'spawn',
 *    agentPreset, agentOptions })`. O modelo de cada agente vem de
 *    `agentOptions.provider/model` — escolha feita no painel.
 *  - A configuração `teams` é `.volatile()`: editar no painel atualiza o host
 *    ao vivo (re-registra presets, sem reiniciar o plugin).
 *
 * Nenhuma dependência de pacote interno: só `defineTool` de dsh-tools e
 * schemastery, resolvidos no perfil do usuário.
 */
import z from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'

export const inject = ['tools', 'subagents', 'agentPresets', 'systemPrompt']

/* ------------------------------------------------------------------ schema */

const AgentSchema = z.object({
  id: z.string().required(),
  name: z.string(),
  description: z.string(),
  persona: z.string(),
  /** provider do modelo do agente (vazio = herdar o do orquestrador) */
  provider: z.string(),
  /** modelo do agente (vazio = herdar) */
  model: z.string(),
  reasoningEffort: z.string(),
  /** conjunto de tools: full | write | search | minimal */
  tools: z.string(),
})

const OrchestratorSchema = z.object({
  id: z.string(),
  name: z.string(),
  persona: z.string(),
  provider: z.string(),
  model: z.string(),
  reasoningEffort: z.string(),
})

export const Config = z.object({
  /** Equipe editável no painel (volatile: aplicada ao vivo). */
  teams: z.array(z.object({
    id: z.string().required(),
    name: z.string(),
    orchestrator: OrchestratorSchema,
    agents: z.array(AgentSchema),
  })).default([]).volatile(),
})

/* -------------------------------------------------------------- presets */

const TOOL_ROWS = {
  bash: { name: '@deepseek-ai/dsh-tool-bash', disabled: { __jsExpr: "process.platform === 'win32'" } },
  pwsh: { name: '@deepseek-ai/dsh-tool-pwsh', disabled: { __jsExpr: "process.platform !== 'win32'" } },
  fs: { name: '@deepseek-ai/dsh-tool-fs' },
  fsSearch: { name: '@deepseek-ai/dsh-tool-fs-search', config: { sampleOverCapGlobResults: false } },
  skill: { name: '@deepseek-ai/dsh-skill-filesystem' },
  toolSkill: { name: '@deepseek-ai/dsh-tool-skill' },
  web: { name: '@deepseek-ai/dsh-tool-web' },
  present: { name: '@deepseek-ai/dsh-tool-present' },
  subcontrol: { name: '@deepseek-ai/dsh-tool-subagent-control' },
}

/** Conjuntos de tools por papel. `full` = tudo (menos delegação). */
function toolRows(kind) {
  const rows = [
    { id: 'persona', name: '@deepseek-ai/dsh-persona', config: { prefix: '{{persona}}' } },
    { id: 'agent-instructions', name: '@deepseek-ai/dsh-agent-instructions', config: { maxBytes: 65536 } },
    { id: 'time-context', name: '@deepseek-ai/dsh-time-context' },
  ]
  const push = (id) => rows.push({ id, ...TOOL_ROWS[id] })
  if (kind === 'search') {
    push('fsSearch'); push('skill'); push('toolSkill'); push('web')
  } else if (kind === 'write' || kind === 'full') {
    push('bash'); push('pwsh'); push('fs'); push('fsSearch'); push('skill'); push('toolSkill')
    if (kind === 'full') { push('web'); push('present') }
  } else if (kind === 'minimal') {
    push('fsSearch')
  }
  return rows
}

function orquestradorRows(persona, team) {
  const rows = toolRows('search')
  rows.push({ id: 'tool-bash', ...TOOL_ROWS.bash })
  rows.push({ id: 'tool-pwsh', ...TOOL_ROWS.pwsh })
  rows.push({ id: 'tool-fs', ...TOOL_ROWS.fs })
  rows.push({ id: 'tool-fs-search', ...TOOL_ROWS.fsSearch })
  rows.push({ id: 'tool-web', ...TOOL_ROWS.web })
  rows.push({ id: 'tool-skill', ...TOOL_ROWS.toolSkill })
  // Controles de subagente para o orquestrador listar/mensagear a equipe.
  rows.push({ id: 'tool-subagent-control', ...TOOL_ROWS.subcontrol })
  return rows
}

function slug(value) {
  return String(value ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

/** Resumo da equipe para a descrição da tool e para o prompt do orquestrador. */
function teamSummary(team) {
  const items = (team.agents ?? []).map((a) =>
    `- ${a.id} (${a.name ?? a.id})${a.description ? `: ${a.description}` : ''}${a.model ? ` [modelo: ${a.provider ? `${a.provider}/` : ''}${a.model}]` : ''}`,
  ).join('\n')
  return items || '(equipe sem agentes)'
}

/* ------------------------------------------------------------------ apply */

export async function apply(ctx, config) {
  const teams = () => config.teams?.get?.() ?? config.teams ?? []

  /** Presets registrados atualmente, por id -> disposer. */
  const registered = new Map()
  let lastSnapshot
  const teamByOrchestratorPreset = new Map()

  async function unregisterAll() {
    for (const [id, dispose] of registered) {
      registered.delete(id)
      try { await dispose() } catch { /* já removido */ }
    }
    teamByOrchestratorPreset.clear()
  }

  async function registerTeam(team) {
    const orch = team.orchestrator ?? {}
    const orchId = slug(orch.id ?? 'orquestrador') || 'orquestrador'
    const orchPresetId = `team-${slug(team.id)}-${orchId}`
    const persona = orch.persona ?? `Você é o orquestrador da equipe ${team.name ?? team.id}. Delegue com a ferramenta delegate_agent.`

    const orchRows = orquestradorRows(persona, team)
    // Injeta a lista da equipe no prefixo do orquestrador.
    const personaRow = orchRows.find((r) => r.id === 'persona')
    personaRow.config.prefix = `${persona}\n\n## Equipe (${team.name ?? team.id})\n${teamSummary(team)}`

    await ctx.agentPresets.register({
      id: orchPresetId,
      name: orch.name ?? `Orquestrador · ${team.name ?? team.id}`,
      description: `Orquestrador da equipe ${team.name ?? team.id} — delega para ${team.agents?.length ?? 0} agente(s).`,
      order: 40,
      plugins: orchRows,
    }).then((dispose) => registered.set(orchPresetId, dispose),
      (error) => ctx.logger?.warn(`dsh-agent-teams: preset do orquestrador ${orchPresetId} falhou: ${error?.message ?? error}`))
    teamByOrchestratorPreset.set(orchPresetId, team)

    for (const agent of team.agents ?? []) {
      const aid = slug(agent.id)
      if (!aid) continue
      const presetId = `team-${slug(team.id)}-${aid}`
      const agentPersona = (agent.persona ?? `Você é o agente ${agent.name ?? agent.id}${agent.description ? ` — ${agent.description}` : ''}.`)
      const rows = toolRows(agent.tools ?? 'full')
      rows.find((r) => r.id === 'persona').config.prefix = agentPersona
      await ctx.agentPresets.register({
        id: presetId,
        name: agent.name ?? agent.id,
        description: agent.description ?? `Agente ${agent.name ?? agent.id} da equipe ${team.name ?? team.id}`,
        order: 41,
        plugins: rows,
      }).then((dispose) => registered.set(presetId, dispose),
        (error) => ctx.logger?.warn(`dsh-agent-teams: preset do agente ${presetId} falhou: ${error?.message ?? error}`))
    }
  }

  async function syncPresets() {
    await unregisterAll()
    for (const team of teams()) {
      if (team?.id) await registerTeam(team)
    }
    lastSnapshot = config.teams?.get?.() ?? config.teams
  }

  /** Re-registra os presets se o painel editou a config desde a última sincronização. */
  async function ensureSynced() {
    const current = config.teams?.get?.() ?? config.teams
    if (current !== lastSnapshot) await syncPresets()
  }

  /* ------------------------------------------------ tool delegate_agent */

  const definition = defineTool({
    name: 'delegate_agent',
    description: 'Delega uma tarefa a um agente subordinado da sua equipe (criado no painel do plugin dsh-agent-teams). '
      + 'Use o parâmetro `agent` com o id do agente cuja especialidade combina com a tarefa. '
      + 'O agente roda com preset e modelo próprios; você recebe o resultado final dele. '
      + 'Delegue tarefas independentes em paralelo e dependentes em sequência.',
    parameters: {
      agent: { type: 'string', required: true, description: 'Id do agente da equipe (ex.: pesquisador, implementador, revisor).' },
      prompt: { type: 'string', required: true, description: 'Tarefa completa e autossuficiente (o agente não vê esta conversa).' },
      description: { type: 'string', description: 'Rótulo curto da tarefa, para exibição.' },
      name: { type: 'string', description: 'Nome curto do subagente na árvore (único entre seus filhos).' },
      cwd: { type: 'string', description: 'Diretório inicial do agente; omitido herda o seu.' },
      provider: { type: 'string', description: 'Provider do modelo — só quando o agente não tem modelo fixo no painel.' },
      model: { type: 'string', description: 'Modelo do agente — só quando não fixo no painel.' },
      reasoning_effort: { type: 'string', description: 'Esforço de raciocínio; exige provider+model na mesma chamada.' },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: false,
        properties: {
          kind: { type: 'string', const: 'activation' },
          name: { type: 'string' },
          agent: { type: 'string' },
          preset: { type: 'string' },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `delegado para ${value.agent} (${value.name}) via preset ${value.preset}` }],
      presentationMeta: (_args, value) => ({ kind: value.kind, name: value.name, agent: value.agent, preset: value.preset }),
    },
    isConcurrencySafe: () => true,
    async execute(args, exec) {
      const parent = exec.agent
      if (!parent) throw new Error('delegate_agent exige um agente chamador (exec.agent ausente)')
      await ensureSynced()

      // Resolve a equipe pelo preset do orquestrador atual (se registrado).
      let team
      try {
        const current = ctx.agentPresets.presetForSession?.(parent.session)
        team = current ? teamByOrchestratorPreset.get(current) : undefined
      } catch { /* segue sem equipe resolvida */ }
      team ??= teams()[0]
      if (!team) throw new Error('dsh-agent-teams: nenhuma equipe configurada (abra Plugins > dsh-agent-teams).')

      const agentId = slug(args.agent)
      const agent = (team.agents ?? []).find((a) => slug(a.id) === agentId)
      if (!agent) {
        throw new Error(`dsh-agent-teams: agente "${args.agent}" não está na equipe ${team.name ?? team.id}. Disponíveis: ${(team.agents ?? []).map((a) => a.id).join(', ') || '(nenhum)'}`)
      }
      const presetId = `team-${slug(team.id)}-${slug(agent.id)}`

      const provider = args.provider ?? agent.provider ?? undefined
      const model = args.model ?? agent.model ?? undefined
      if ((provider === undefined) !== (model === undefined)) {
        throw new Error('delegate_agent: provider e model devem vir juntos.')
      }
      const agentOptions = {}
      if (provider !== undefined) agentOptions.provider = provider
      if (model !== undefined) agentOptions.model = model
      const effort = args.reasoning_effort ?? agent.reasoningEffort
      if (effort !== undefined && provider !== undefined) agentOptions.reasoningEffort = effort

      const spawn = ctx.subagents.getProvider?.('spawn')
      if (spawn === undefined) throw new Error('dsh-agent-teams: provider de subagente "spawn" indisponível nesta composição.')

      const started = await ctx.subagents.startActivation({
        provider: 'spawn',
        label: args.description ?? args.agent,
        ...(args.name === undefined ? {} : { name: args.name }),
        ...(args.cwd === undefined ? {} : { cwd: args.cwd }),
        prompt: [{ type: 'text', text: args.prompt }],
        parent,
        agentPreset: presetId,
        ...(Object.keys(agentOptions).length > 0 ? { agentOptions } : {}),
        signal: exec.signal,
        delivery: 'parent',
      })
      return { kind: 'activation', name: started.name, agent: agent.id, preset: presetId }
    },
  })

  const disposeTool = ctx.tools.register(definition)
  ctx.effect(() => disposeTool)

  // Configurações de presets do painel são escopadas por sessão: a tool só
  // aparece para agentes cujo preset é um orquestrador de equipe. Como o
  // registro de tools é por escopo do preset, filtramos na ativação via
  // `when` quando disponível; sem ele, a tool fica visível para todos e o
  // execute resolve a equipe (fallback: primeira equipe) e valida o agente.

  /* ------------------------------------------------------ ao vivo (painel) */

  await syncPresets()

  // Volatile não tem subscribe: a edição no painel troca o snapshot e o
  // Loader emite 'loader/volatile-update' no escopo desta fiber. Reagimos
  // na hora (para o preset novo aparecer no seletor) e, por segurança,
  // também sob demanda antes de cada delegação (ver ensureSynced).
  ctx.on('loader/volatile-update', () => { void syncPresets() })
  ctx.effect(() => () => { void unregisterAll() })
}
