import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Download, KeyRound, ListRestart, Lock, Pencil, Plus, Trash2, Wifi } from 'lucide-react';
import { BUILTIN_AI_KIND, monthStartIso, newId, nowIso, providerPricing, type AiProviderKind, type AiProviderRecord } from '@sq/core';
import { Link } from 'react-router';
import { useApp } from '../lib/app';
import { useSession } from '../lib/cloud';
import { useBuiltinUsageToday } from '../lib/builtin-ai';
import { DOWNLOAD_URL } from '../platform/env';
import { openPremiumSite, usePlan } from '../lib/premium';
import { aiErrorText, listModels, ownAiSupported, PROVIDER_KINDS, providerKind, recommendedModel, secrets, testProvider, useAi } from '../lib/ai';
import { Badge, Button, Card, Field, Input, Modal, SectionTitle, Select, cx, useToast } from '../ui/kit';
import { fmtNum, t, tn } from '../lib/i18n';

const SAFE_URL = /^(https:\/\/[^\s@]+|http:\/\/(localhost|127\.0\.0\.1|\[::1\])([:/][^\s@]*)?)$/;
const money = (v: number) => fmtNum(v, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
const usd = (v: number) => (v < 0.01 && v > 0 ? `< US$ ${money(0.01)}` : `US$ ${money(v)}`);

/** Frase já traduzida com partes em JSX no lugar de {nome} (ex.: {ia} vira um <b>). */
function rich(text: string, parts: Record<string, ReactNode>) {
  return text.split(/(\{\w+\})/).map((s, i) => {
    const k = /^\{(\w+)\}$/.exec(s)?.[1];
    return k && k in parts ? <Fragment key={i}>{parts[k]}</Fragment> : s;
  });
}

export function AiSettings() {
  const { repo } = useApp();
  const qc = useQueryClient();
  const toast = useToast();
  const router = useAi();
  const [editing, setEditing] = useState<AiProviderRecord | 'new' | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const { session } = useSession();
  const usageToday = useBuiltinUsageToday();
  const premium = !!usePlan();
  const providers = useQuery({
    queryKey: ['ai-providers'],
    queryFn: async () => {
      const list = (await repo.listAiProviders()).sort((a, b) => a.priority - b.priority);
      const since = monthStartIso(new Date());
      return Promise.all(list.map(async (p) => ({ p, key: await secrets.status(p.id).catch(() => ({ hasKey: false, baseUrl: null })), usage: await repo.aiSpendSince(since, p.id) })));
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['ai-providers'] });

  async function move(i: number, dir: -1 | 1) {
    const list = providers.data!.map((x) => x.p);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j]!, list[i]!];
    for (const [k, p] of list.entries()) await repo.saveAiProvider({ ...p, priority: k });
    refresh();
  }

  async function test(p: AiProviderRecord) {
    setTesting(p.id);
    try {
      const r = await testProvider(router, p);
      toast(t('{nome}: conectado ({ms} ms, modelo {modelo}).', { nome: p.name, ms: r.ms, modelo: r.model }));
      if (p.kind === BUILTIN_AI_KIND) void usageToday.refetch();
    } catch (e) {
      toast(`${p.name}: ${aiErrorText(e)}`, 'danger');
    } finally {
      setTesting(null);
      refresh();
    }
  }

  const total = (providers.data ?? []).reduce((s, x) => ({ cost: s.cost + x.usage.costUsd, calls: s.calls + x.usage.calls }), { cost: 0, calls: 0 });

  return (
    <section id="ia">
      <SectionTitle
        action={!ownAiSupported ? <a href={DOWNLOAD_URL} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-lg border border-ink-700 px-3 py-1.5 text-sm text-ink-200 hover:border-brand-500"><Download className="size-4" /> {t('Baixar o app')}</a> : premium
          ? <Button size="sm" variant="secondary" onClick={() => setEditing('new')}><Plus className="size-4" /> {t('Adicionar provedor')}</Button>
          : <Button size="sm" variant="secondary" onClick={() => void openPremiumSite()} title={t('Recurso do Premium')}><Lock className="size-4" /> {t('Usar minha IA (Premium)')}</Button>}
      >
        {t('Inteligência artificial (opcional)')}
      </SectionTitle>
      <Card className="space-y-4">
        <p className="text-sm text-ink-300">
          {t('A IA gera explicações, exemplos e exercícios a partir do texto das suas lições e explica seus erros. Ela é chamada só quando você pede e o conteúdo gerado fica salvo: depois disso, tudo funciona sem internet.')}{' '}
          {rich(t('A {ia} já vem pronta: basta entrar na sua conta.'), { ia: <b className="text-ink-100">{t('IA do Study Quest')}</b> })}{' '}
          {rich(t('No {premium} você também pode usar a sua própria (Groq, Ollama, LM Studio…), sem o limite diário: quando a primeira falhar ou atingir o limite, a próxima é usada.'), { premium: <b className="text-ink-100">Premium</b> })}
        </p>
        {!ownAiSupported && (
          <p className="rounded-xl border border-ink-700 bg-ink-850 px-4 py-3 text-sm text-ink-300">
            {rich(t('No navegador você usa a {ia}. Para usar a sua própria IA (chave de API, Ollama, LM Studio), baixe o app para Windows, Mac, Linux ou Android: lá as chaves ficam guardadas com segurança no seu aparelho.'), { ia: <b className="text-ink-100">{t('IA do Study Quest')}</b> })}
          </p>
        )}
        {!providers.data?.length ? (
          <p className="text-sm text-ink-400">{t('Nenhum provedor configurado. Você pode cadastrar mais de um: se o primeiro falhar, o próximo é usado automaticamente.')}</p>
        ) : (
          <ul className="space-y-2">
            {providers.data.map(({ p, key, usage }, i) => {
              const price = providerPricing(p);
              const info = providerKind(p.kind);
              const builtin = p.kind === BUILTIN_AI_KIND;
              const local = info?.key === 'optional';
              const url = key.baseUrl ?? (local ? p.baseUrl : null);
              const locked = !builtin && !premium;
              return (
                <li key={p.id} className={cx('flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3', p.enabled ? 'border-ink-700 bg-ink-850' : 'border-ink-800 opacity-60')}>
                  <div className="flex flex-col">
                    <button aria-label={t('Subir prioridade')} disabled={i === 0} onClick={() => move(i, -1)} className="text-ink-400 hover:text-ink-100 disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
                    <button aria-label={t('Descer prioridade')} disabled={i === providers.data.length - 1} onClick={() => move(i, 1)} className="text-ink-400 hover:text-ink-100 disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
                  </div>
                  {/* Largura mínima: sem ela, os botões da direita espremiam este texto numa coluna estreita. */}
                  <div className="min-w-0 flex-[1_1_12rem]">
                    <div className="flex flex-wrap items-center gap-2 font-medium">
                      {builtin ? t(p.name) : p.name}
                      <Badge>{builtin ? t('pronta, sem chave') : (info ? t(info.label) : p.kind)}</Badge>
                      {i === 0 && p.enabled && !locked && <Badge tone="brand">{t('principal')}</Badge>}
                      {locked && <Badge tone="xp"><Lock className="mr-1 inline size-3" />Premium</Badge>}
                      {!builtin && !key.hasKey && !local && <Badge tone="danger">{t('sem chave')}</Badge>}
                      {builtin && !session && <Badge tone="danger">{t('entre na conta')}</Badge>}
                    </div>
                    {builtin ? (
                      <div className="mt-0.5 text-xs text-ink-400">
                        {session
                          ? rich(tn(usageToday.data ?? 0, 'Com limite diário por pessoa (maior no {premium}). Hoje: {n} pedido.', 'Com limite diário por pessoa (maior no {premium}). Hoje: {n} pedidos.'), { premium: <a href="#premium" className="text-brand-400 underline">Premium</a> })
                          : rich(t('Para usar, {link}. É grátis.'), { link: <Link to="/turmas" className="text-brand-400 underline">{t('entre ou crie sua conta em Turmas')}</Link> })}
                      </div>
                    ) : (
                    <div className="mt-0.5 text-xs text-ink-400">
                      {p.model}{url ? ` · ${url}` : ''} · {tn(usage.calls, 'este mês: {n} chamada', 'este mês: {n} chamadas')}{local ? `, ${t('sem custo')}` : `, ${usd(usage.costUsd)}`}
                      {price.inPerM == null ? ` ${t('(preço não informado)')}` : ''}
                      {p.monthlyBudgetUsd ? ` ${t('de {limite}', { limite: usd(p.monthlyBudgetUsd) })}` : ''}
                    </div>
                    )}
                  </div>
                  <label className="flex items-center gap-1.5 text-xs text-ink-300">
                    <input type="checkbox" checked={p.enabled} onChange={async (e) => { await repo.saveAiProvider({ ...p, enabled: e.target.checked }); refresh(); }} /> {t('ativo')}
                  </label>
                  <Button size="sm" variant="secondary" loading={testing === p.id} disabled={builtin ? !session : locked || (!key.hasKey && !local)} onClick={() => test(p)}><Wifi className="size-3.5" /> {t('Testar')}</Button>
                  {!builtin && !locked && <button aria-label={t('Editar provedor')} onClick={() => setEditing(p)} className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-700"><Pencil className="size-4" /></button>}
                </li>
              );
            })}
          </ul>
        )}
        {ownAiSupported && total.calls > 0 && <p className="text-xs text-ink-400">{tn(total.calls, 'Total estimado este mês: {valor} em {n} chamada.', 'Total estimado este mês: {valor} em {n} chamadas.', { valor: usd(total.cost) })} {t('Os custos são estimativas a partir dos preços que você informou.')}</p>}
      </Card>
      {editing && <ProviderModal initial={editing === 'new' ? null : editing} count={providers.data?.length ?? 0} onClose={() => { setEditing(null); refresh(); }} />}
    </section>
  );
}

function ProviderModal({ initial, count, onClose }: { initial: AiProviderRecord | null; count: number; onClose: () => void }) {
  const { repo } = useApp();
  const toast = useToast();
  const [kind, setKind] = useState<AiProviderKind>((initial?.kind as AiProviderKind) ?? 'openai');
  const meta = PROVIDER_KINDS.find((k) => k.kind === kind)!;
  const [name, setName] = useState(initial?.name ?? meta.label);
  const [model, setModel] = useState(initial?.model ?? meta.models[0]!);
  const [baseUrl, setBaseUrl] = useState(initial?.baseUrl ?? meta.baseUrl ?? '');
  const local = meta.key === 'optional';
  const [apiKey, setApiKey] = useState('');
  const price = initial ? providerPricing(initial) : { inPerM: null, outPerM: null };
  const [priceIn, setPriceIn] = useState(price.inPerM?.toString() ?? '');
  const [priceOut, setPriceOut] = useState(price.outPerM?.toString() ?? '');
  const [budget, setBudget] = useState(initial?.monthlyBudgetUsd?.toString() ?? '');
  const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));
  // Models the provider really offers now (names change: Groq retires models every few months).
  const [available, setAvailable] = useState<string[] | null>(null);
  const [custom, setCustom] = useState(false);
  const [modelsBusy, setModelsBusy] = useState(false);
  const [modelsMsg, setModelsMsg] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const recommended = available ? recommendedModel(kind, available) : meta.models[0] ?? null;

  const loadModels = useCallback(async (opts: { quiet?: boolean } = {}) => {
    setModelsBusy(true);
    setModelsMsg(null);
    try {
      const list = await listModels({ providerId: initial?.id, kind, baseUrl: meta.baseUrl ? baseUrl.trim() : null, apiKey });
      if (!list.length) {
        setAvailable(null);
        setModelsMsg(local ? t('Nenhum modelo instalado. No Ollama, rode por exemplo: ollama pull qwen2.5:7b') : t('O provedor não devolveu nenhum modelo de texto.'));
        return;
      }
      setAvailable(list);
      setCustom(false);
      const rec = recommendedModel(kind, list)!;
      setModel((cur) => {
        if (initial && list.includes(cur)) return cur;
        if (initial && cur) setMissing(cur);
        return rec;
      });
    } catch (e) {
      setAvailable(null);
      if (!opts.quiet) setModelsMsg(t('Não foi possível buscar a lista de modelos: {erro}', { erro: aiErrorText(e) }));
    } finally {
      setModelsBusy(false);
    }
  }, [initial, kind, meta.baseUrl, baseUrl, apiKey, local]);

  // Fetch the list as soon as there is a way to reach the provider: local servers and providers with a saved key.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (ownAiSupported && (local || initial)) void loadModels({ quiet: !local }); }, [kind]);

  const save = useMutation({
    mutationFn: async () => {
      if (!name.trim() || !model.trim()) throw new Error(t('Informe nome e modelo.'));
      if (!initial && !local && !apiKey.trim()) throw new Error(t('Informe a chave de API.'));
      const nums = [num(priceIn), num(priceOut), num(budget)];
      if (nums.some((n) => n != null && (!Number.isFinite(n) || n < 0))) throw new Error(t('Preços e limite devem ser números positivos.'));
      const id = initial?.id ?? newId('aip_');
      const url = meta.baseUrl ? baseUrl.trim().replace(/\/+$/, '') : null;
      if (url != null && !SAFE_URL.test(url)) throw new Error(t('Use um endereço https:// (ou http://localhost para servidores no seu computador).'));
      // The key goes straight to the OS credential store, bound to the address it was entered for;
      // only non-secret settings go to the database.
      if (apiKey.trim()) {
        await secrets.set(id, kind, apiKey.trim(), url);
      } else if (initial && url !== initial.baseUrl) {
        if (!local) throw new Error(t('Para mudar o endereço, informe a chave novamente.'));
        // A key saved for the old address of a local server is not sent to the new one.
        await secrets.remove(id).catch(() => undefined);
      }
      const params: Record<string, unknown> = { ...(initial?.params ?? {}) };
      if (nums[0] != null && !local) params['priceInPerM'] = nums[0]; else delete params['priceInPerM'];
      if (nums[1] != null && !local) params['priceOutPerM'] = nums[1]; else delete params['priceOutPerM'];
      await repo.saveAiProvider({
        id, kind, name: name.trim(), model: model.trim(), baseUrl: url, params,
        priority: initial?.priority ?? count, enabled: initial?.enabled ?? true, monthlyBudgetUsd: local || !nums[2] ? null : nums[2], createdAt: initial?.createdAt ?? nowIso(),
      });
    },
    onSuccess: () => { setApiKey(''); toast(t('Provedor salvo.')); onClose(); },
    onError: (e) => toast(aiErrorText(e), 'danger'),
  });
  const del = useMutation({
    mutationFn: async () => { await secrets.remove(initial!.id); await repo.deleteAiProvider(initial!.id); },
    onSuccess: () => { toast(t('Provedor e chave removidos.')); onClose(); },
    onError: (e) => toast(aiErrorText(e), 'danger'),
  });

  return (
    <Modal open onClose={onClose} title={initial ? t('Editar provedor de IA') : t('Adicionar provedor de IA')} footer={<>
      {initial && <Button variant="danger" className="mr-auto" loading={del.isPending} onClick={() => del.mutate()}><Trash2 className="size-4" /> {t('Remover')}</Button>}
      <Button variant="ghost" onClick={onClose}>{t('Cancelar')}</Button>
      <Button loading={save.isPending} onClick={() => save.mutate()}>{t('Salvar')}</Button>
    </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('Serviço')}>
          <Select value={kind} disabled={!!initial} onChange={(e) => { const k = e.target.value as AiProviderKind; const m = PROVIDER_KINDS.find((x) => x.kind === k)!; setKind(k); setModel(m.models[0]!); setAvailable(null); setCustom(false); setMissing(null); setModelsMsg(null); setBaseUrl(m.baseUrl ?? ''); if (!initial) setName(m.label); }}>
            {PROVIDER_KINDS.map((k) => <option key={k.kind} value={k.kind}>{t(k.label)}</option>)}
          </Select>
        </Field>
        {meta.help && <p className="text-xs leading-relaxed text-ink-300 sm:col-span-2 sm:row-start-2">{t(meta.help)}</p>}
        <Field label={t('Nome')}><Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></Field>
        <Field
          label={t('Modelo')}
          group
          className="sm:col-span-2"
          hint={available && !custom ? t('O ★ recomendado é o mais forte disponível; você pode escolher qualquer outro.') : recommended ? t('Digite o identificador exato do modelo (recomendado: {modelo}) ou busque a lista do provedor.', { modelo: recommended }) : t('Digite o identificador exato do modelo ou busque a lista do provedor.')}
        >
          {available && !custom ? (
            <Select aria-label={t('Modelo')} value={model} onChange={(e) => { if (e.target.value === '__custom') setCustom(true); else setModel(e.target.value); }}>
              {[...(recommended ? [recommended] : []), ...available.filter((m) => m !== recommended)].map((m) => (
                <option key={m} value={m}>{m === recommended ? t('★ {modelo} (recomendado)', { modelo: m }) : m}</option>
              ))}
              {!available.includes(model) && model && <option value={model}>{model}</option>}
              <option value="__custom">{t('✎ Digitar outro modelo…')}</option>
            </Select>
          ) : (
            <>
              <Input aria-label={t('Modelo')} value={model} list={`models-${kind}`} onChange={(e) => setModel(e.target.value)} spellCheck={false} />
              <datalist id={`models-${kind}`}>{(available ?? meta.models).map((m) => <option key={m} value={m} />)}</datalist>
            </>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {ownAiSupported && (
              <Button size="sm" variant="secondary" loading={modelsBusy} disabled={!local && !initial && apiKey.trim().length < 8} onClick={() => loadModels()}>
                <ListRestart className="size-3.5" /> {available ? t('Atualizar lista de modelos') : t('Buscar modelos do provedor')}
              </Button>
            )}
            {available && custom && <button type="button" className="text-xs text-brand-300 underline" onClick={() => setCustom(false)}>{t('Escolher da lista')}</button>}
            {!local && !initial && apiKey.trim().length < 8 && <span className="text-xs text-ink-400">{t('Informe a chave abaixo para ver a lista.')}</span>}
          </div>
          {missing && <p className="mt-2 text-xs text-xp-400">{t('O modelo “{modelo}” não existe mais neste provedor. Selecionamos o recomendado; clique em Salvar para usar.', { modelo: missing })}</p>}
          {modelsMsg && <p className="mt-2 text-xs text-danger-300">{modelsMsg}</p>}
        </Field>
        {meta.baseUrl && (
          <Field label={t('Endereço da API')} hint={local ? t('Endereço do servidor no seu computador (o padrão já costuma servir).') : t('Para serviços compatíveis com a API da OpenAI (OpenRouter, servidores próprios…).')}>
            <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} spellCheck={false} />
          </Field>
        )}
        <Field
          label={local ? t('Chave de API (opcional)') : t('Chave de API')}
          className="sm:col-span-2"
          hint={local ? t('Só se você configurou uma chave no servidor local. Se informada, fica no cofre de senhas do sistema.') : initial ? t('Deixe em branco para manter a chave atual.') : t('Fica guardada no cofre de senhas do sistema operacional, não no banco de dados nem em backups.')}
        >
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-3 size-4 text-ink-500" />
            <Input type="password" autoComplete="off" spellCheck={false} className="pl-9" placeholder={initial ? '••••••••' : t(meta.keyHint)} value={apiKey} onChange={(e) => setApiKey(e.target.value)} onBlur={() => { if (ownAiSupported && apiKey.trim().length >= 8 && !available) void loadModels(); }} />
          </div>
        </Field>
        {local ? (
          <p className="text-xs text-ink-400 sm:col-span-2">{t('Sem custo: o modelo roda no seu computador. Deixe o Ollama/LM Studio aberto enquanto gera conteúdo.')}</p>
        ) : (
          <>
            <Field label={t('Preço de entrada (US$ / 1 milhão de tokens)')} hint={kind === 'groq' ? t('No plano gratuito, deixe 0.') : t('Opcional, para estimar custos.')}><Input inputMode="decimal" value={priceIn} onChange={(e) => setPriceIn(e.target.value)} /></Field>
            <Field label={t('Preço de saída (US$ / 1 milhão de tokens)')}><Input inputMode="decimal" value={priceOut} onChange={(e) => setPriceOut(e.target.value)} /></Field>
            <Field label={t('Limite mensal (US$)')} hint={t('Ao atingir, o provedor é pulado até o próximo mês.')}><Input inputMode="decimal" placeholder={t('Sem limite')} value={budget} onChange={(e) => setBudget(e.target.value)} /></Field>
          </>
        )}
      </div>
    </Modal>
  );
}
