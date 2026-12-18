window.__ModuleLoader__.load({
  id: '@felipeab10/dsh-agent-teams',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useState } = React;

    const ENTRY_ID = 'agent-teams';
    const TOOL_SETS = [
      ['full', 'Completo (bash, arquivos, web)'],
      ['write', 'Escrita (bash + arquivos)'],
      ['search', 'Somente leitura (busca + web)'],
      ['minimal', 'Mínimo (só busca)'],
    ];

    const blankTeam = () => ({
      id: 'minha-equipe',
      name: 'Minha equipe',
      orchestrator: {
        id: 'orquestrador', name: 'Orquestrador',
        persona: 'Você é o orquestrador da equipe. Planeje, delegue com delegate_agent e integre os resultados.',
        provider: '', model: '', reasoningEffort: '',
      },
      agents: [{
        id: 'implementador', name: 'Implementador', description: 'Implementa mudanças.',
        persona: 'Você é um agente de implementação. Faça o mínimo diff correto e valide.',
        provider: '', model: '', reasoningEffort: '', tools: 'full',
      }],
    });

    const blankAgent = () => ({
      id: '', name: '', description: '', persona: '',
      provider: '', model: '', reasoningEffort: '', tools: 'search',
    });

    const css = `
      .dat-root{font:inherit;color:inherit}
      .dat-root h3{margin:0 0 4px;font-size:14px;font-weight:600}
      .dat-root .dat-sub{opacity:.7;font-size:12px;margin:0 0 14px}
      .dat-team{border:1px solid var(--dsw-alias-border-l3,rgba(128,128,128,.35));border-radius:10px;padding:14px;margin:0 0 16px}
      .dat-team>header{display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap}
      .dat-team>header .dat-grow{flex:1}
      .dat-sec{font-size:11px;letter-spacing:.06em;text-transform:uppercase;opacity:.65;margin:12px 0 6px}
      .dat-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
      .dat-grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}
      .dat-field{display:flex;flex-direction:column;gap:3px;font-size:12px}
      .dat-field>span{opacity:.7}
      .dat-field input,.dat-field select,.dat-field textarea{
        padding:6px 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l3,rgba(128,128,128,.4));
        background:var(--dsw-alias-bg-input,transparent);color:inherit;font:inherit;font-size:13px}
      .dat-field textarea{min-height:64px;resize:vertical}
      .dat-field.wide{grid-column:1/-1}
      .dat-agent{border:1px dashed var(--dsw-alias-border-l3,rgba(128,128,128,.35));border-radius:8px;padding:10px;margin:0 0 10px}
      .dat-agent>header{display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap}
      .dat-agent>header .dat-grow{flex:1}
      .dat-btn{padding:5px 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l3,rgba(128,128,128,.45));background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:12px}
      .dat-btn:hover{border-color:currentColor}
      .dat-btn.danger{color:#d9534f}
      .dat-btn.primary{border-color:currentColor;font-weight:600}
      .dat-bar{display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap}
      .dat-status{font-size:12px;opacity:.75}
      .dat-err{font-size:12px;color:#d9534f;white-space:pre-wrap}
      .dat-hint{font-size:11px;opacity:.6;margin-top:2px}
    `;

    function Field({ label, wide, children }) {
      return h('label', { className: 'dat-field' + (wide ? ' wide' : '') },
        h('span', null, label), children);
    }

    function AgentEditor({ agent, onChange, onRemove }) {
      const set = (key, value) => onChange({ ...agent, [key]: value });
      return h('div', { className: 'dat-agent' },
        h('header', null,
          h('strong', null, agent.name || agent.id || 'Novo agente'),
          h('span', { className: 'dat-grow' }),
          h('button', { className: 'dat-btn danger', type: 'button', onClick: onRemove }, 'Remover agente')),
        h('div', { className: 'dat-grid3' },
          h(Field, { label: 'Id (slug)' }, h('input', { value: agent.id ?? '', placeholder: 'implementador', onChange: (e) => set('id', e.target.value) })),
          h(Field, { label: 'Nome' }, h('input', { value: agent.name ?? '', placeholder: 'Implementador', onChange: (e) => set('name', e.target.value) })),
          h(Field, { label: 'Tools' },
            h('select', { value: agent.tools ?? 'search', onChange: (e) => set('tools', e.target.value) },
              TOOL_SETS.map(([v, l]) => h('option', { key: v, value: v }, l))))),
        h('div', { className: 'dat-grid', style: { marginTop: 8 } },
          h(Field, { label: 'Descrição (especialidade)' }, h('input', { value: agent.description ?? '', placeholder: 'Ex.: revisa código e testes', onChange: (e) => set('description', e.target.value) })),
          h(Field, { label: 'Provider do modelo' }, h('input', { value: agent.provider ?? '', placeholder: 'vazio = herdar', onChange: (e) => set('provider', e.target.value) })),
          h(Field, { label: 'Modelo' }, h('input', { value: agent.model ?? '', placeholder: 'vazio = herdar', onChange: (e) => set('model', e.target.value) })),
          h(Field, { label: 'Reasoning effort' }, h('input', { value: agent.reasoningEffort ?? '', placeholder: 'opcional', onChange: (e) => set('reasoningEffort', e.target.value) }))),
        h('div', { className: 'dat-grid', style: { marginTop: 8 } },
          h(Field, { label: 'Persona / instruções', wide: true },
            h('textarea', { value: agent.persona ?? '', placeholder: 'Você é um agente de…', onChange: (e) => set('persona', e.target.value) }))));
    }

    function TeamEditor({ team, onChange, onRemove }) {
      const set = (patch) => onChange({ ...team, ...patch });
      const orch = team.orchestrator ?? {};
      const setOrch = (patch) => set({ orchestrator: { ...orch, ...patch } });
      const agents = team.agents ?? [];
      return h('section', { className: 'dat-team' },
        h('header', null,
          h('strong', null, team.name || team.id || 'Equipe'),
          h('span', { className: 'dat-grow' }),
          h('button', { className: 'dat-btn danger', type: 'button', onClick: onRemove }, 'Remover equipe')),
        h('div', { className: 'dat-grid' },
          h(Field, { label: 'Id da equipe' }, h('input', { value: team.id ?? '', onChange: (e) => set({ id: e.target.value }) })),
          h(Field, { label: 'Nome da equipe' }, h('input', { value: team.name ?? '', onChange: (e) => set({ name: e.target.value }) }))),
        h('div', { className: 'dat-sec' }, 'Orquestrador (delega para a equipe)'),
        h('div', { className: 'dat-grid' },
          h(Field, { label: 'Nome' }, h('input', { value: orch.name ?? '', onChange: (e) => setOrch({ name: e.target.value }) })),
          h(Field, { label: 'Provider do modelo' }, h('input', { value: orch.provider ?? '', placeholder: 'vazio = herdar', onChange: (e) => setOrch({ provider: e.target.value }) })),
          h(Field, { label: 'Modelo' }, h('input', { value: orch.model ?? '', placeholder: 'vazio = herdar', onChange: (e) => setOrch({ model: e.target.value }) })),
          h(Field, { label: 'Reasoning effort' }, h('input', { value: orch.reasoningEffort ?? '', placeholder: 'opcional', onChange: (e) => setOrch({ reasoningEffort: e.target.value }) })),
          h(Field, { label: 'Persona do orquestrador', wide: true },
            h('textarea', { value: orch.persona ?? '', onChange: (e) => setOrch({ persona: e.target.value }) }))),
        h('div', { className: 'dat-sec' }, 'Agentes subordinados'),
        agents.map((agent, i) =>
          h(AgentEditor, {
            key: i, agent,
            onChange: (next) => set({ agents: agents.map((a, j) => (j === i ? next : a)) }),
            onRemove: () => set({ agents: agents.filter((_, j) => j !== i) }),
          })),
        h('button', { className: 'dat-btn', type: 'button', onClick: () => set({ agents: [...agents, blankAgent()] }) }, '+ Adicionar agente'));
    }

    function TeamsPanel() {
      const formRef = React.useRef(null);
      const [snapshot, setSnapshot] = useState(null);
      const [draft, setDraft] = useState(null);
      const [saving, setSaving] = useState(false);
      const [error, setError] = useState(null);

      useEffect(() => {
        let disposed = false;
        let off;
        (async () => {
          // configForms enxerga o entry pelo id no patch do perfil.
          const ctx = window.__agentTeamsCtx;
          const form = ctx?.configForms?.get?.(ENTRY_ID);
          if (!form) { setError('Formulário de configuração indisponível (configForms não encontrado).'); return; }
          formRef.current = form;
          const apply = () => {
            if (disposed) return;
            const snap = form.getSnapshot();
            setSnapshot(snap);
            if (snap?.value && typeof snap.value === 'object') {
              setDraft((prev) => prev ?? { teams: snap.value.teams ?? [] });
            }
          };
          off = form.subscribe(apply);
          apply();
        })();
        return () => { disposed = true; off?.(); };
      }, []);

      const teams = draft?.teams ?? [];
      const setTeams = (next) => setDraft({ teams: next });

      const save = async () => {
        const form = formRef.current;
        if (!form) { setError('Formulário indisponível.'); return; }
        setSaving(true); setError(null);
        try {
          const ok = await form.set('teams', teams);
          if (!ok) setError('O host recusou a configuração (schema/revisão). Recarregue e tente de novo.');
        } catch (err) {
          setError(String(err?.message ?? err));
        } finally { setSaving(false); }
      };

      return h('div', { className: 'dat-root' },
        h('style', null, css),
        h('h3', null, 'Equipes de agentes'),
        h('p', { className: 'dat-sub' },
          'Um orquestrador delegando para agentes por especialidade — cada agente com preset e modelo próprios. Salvar aplica ao vivo (novas sessões já nascem com a equipe).'),
        snapshot && snapshot.status !== 'ready'
          ? h('p', { className: 'dat-status' }, snapshot.status === 'loading' ? 'Carregando configuração…' : 'Configuração indisponível neste perfil.')
          : null,
        teams.map((team, i) =>
          h(TeamEditor, {
            key: i, team,
            onChange: (next) => setTeams(teams.map((t, j) => (j === i ? next : t))),
            onRemove: () => setTeams(teams.filter((_, j) => j !== i)),
          })),
        h('div', { className: 'dat-bar' },
          h('button', { className: 'dat-btn', type: 'button', onClick: () => setTeams([...teams, blankTeam()]) }, '+ Nova equipe'),
          h('button', { className: 'dat-btn primary', type: 'button', disabled: saving, onClick: save }, saving ? 'Salvando…' : 'Salvar equipes'),
          h('span', { className: 'dat-hint' }, 'Provider/modelo vazios herdam o modelo do agente pai.')),
        error ? h('p', { className: 'dat-err' }, error) : null);
    }

    return {
      inject: ['slots', 'configForms'],
      apply(ctx) {
        // Expõe o ctx para o painel (mesmo módulo) sem importar pacotes.
        window.__agentTeamsCtx = ctx;
        ctx.effect(() => () => { delete window.__agentTeamsCtx; });
        ctx.slots.inject('plugins.bundle.config', () =>
          ctx.slots.register({
            name: 'plugins.bundle.config',
            key: '@felipeab10/dsh-agent-teams',
          }, TeamsPanel));
      },
    };
  },
});
