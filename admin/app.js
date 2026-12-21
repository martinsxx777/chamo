import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.0/+esm";

const SUPABASE_URL = "https://knnlrtnvvbzfmrtklsjf.supabase.co";
const SUPABASE_KEY = "sb_publishable_IioF2Ojt40Lf7WEJK8aeVg_I3OkW3dp";
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" }
});
const $ = (s, root=document) => root.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const money = (c) => (Number(c || 0) / 100).toLocaleString("pt-BR", { style:"currency", currency:"BRL" });
const date = (v) => v ? new Date(v).toLocaleString("pt-BR") : "—";
const state = { session:null, user:null, page:"home", data:{}, busy:false };
const root = $("#app");

async function edge(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let message = error.message || "Falha ao chamar o servidor.";
    try { const ctx = error.context; if (ctx?.json) { const j=await ctx.json(); message=j.error||message; } } catch {}
    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}
async function accessCheck() {
  const { data, error } = await supabase.functions.invoke("chamo-admin-access", { body:{ action:"session" } });
  if (error || !data?.authorized) throw new Error(data?.error || error?.message || "Esta conta não possui acesso administrativo ativo.");
  return data;
}
function showLogin(message="") {
  root.innerHTML = `
    <main class="auth-wrap">
      <section class="auth-card">
        <div class="brand"><span class="brand-mark">C</span><div><b>Chamô</b><small>Administração segura</small></div></div>
        <h1>Acesso administrativo</h1>
        <p class="muted">Entre com o e-mail confirmado e a senha da sua conta autorizada.</p>
        <form id="login-form">
          <label>E-mail</label><input name="email" type="email" autocomplete="username" required placeholder="seu@email.com">
          <label>Senha</label><input name="password" type="password" autocomplete="current-password" required placeholder="Sua senha">
          <button class="primary full" type="submit">Entrar no painel</button>
        </form>
        <button class="link-button" id="forgot">Esqueci minha senha</button>
        <div class="notice" id="auth-message">${esc(message)}</div>
        <small class="muted">O cadastro administrativo é feito somente por convite de um administrador ativo.</small>
      </section>
    </main>`;
}
function showPasswordSetup() {
  root.innerHTML = `
    <main class="auth-wrap"><section class="auth-card">
      <div class="brand"><span class="brand-mark">C</span><div><b>Chamô</b><small>Primeiro acesso</small></div></div>
      <h1>Crie sua senha</h1><p class="muted">Seu e-mail foi confirmado. Defina uma senha pessoal para os próximos acessos.</p>
      <form id="password-form">
        <label>Nova senha</label><input name="password" type="password" minlength="8" autocomplete="new-password" required>
        <label>Repita a senha</label><input name="confirm" type="password" minlength="8" autocomplete="new-password" required>
        <button class="primary full">Salvar senha e continuar</button>
      </form><div class="notice" id="auth-message"></div>
    </section></main>`;
}
const nav = [
  ["home","Visão geral","▦"],["identity","Documentos e selfies","▣"],["vehicles","Veículos e entregadores","▤"],
  ["users","Contas e clientes","♙"],["requests","Serviços, corridas e entregas","⇄"],["finance","Financeiro","＄"],
  ["payouts","Repasses manuais","↗"],["support","Ajuda e suporte","☏"],["storage","Armazenamento","▧"],["admins","Administradores","♧"]
];
function shell() {
  root.innerHTML = `
    <div class="layout">
      <aside class="sidebar">
        <div class="brand"><span class="brand-mark">C</span><div><b>Chamô</b><small>Painel administrativo</small></div></div>
        <div class="profile-mini"><span class="avatar">${esc((state.user?.email||"A").slice(0,1).toUpperCase())}</span><div><b>Administrador</b><small>${esc(state.user?.email)}</small></div></div>
        <nav>${nav.map(([id,label,icon])=>`<button class="nav-item ${state.page===id?"active":""}" data-page="${id}"><span>${icon}</span>${label}</button>`).join("")}</nav>
        <button id="logout" class="logout">Sair da administração</button>
      </aside>
      <main class="main">
        <header class="topbar"><div><small>CHAMÔ / ADMIN</small><h1>${esc(nav.find(n=>n[0]===state.page)?.[1]||"Painel")}</h1></div><div class="top-actions"><span class="status-dot">Conectado</span><button class="secondary" id="refresh">Atualizar</button></div></header>
        <section id="page-content" class="page-content"><div class="loading">Carregando...</div></section>
      </main>
    </div>`;
  loadPage();
}
function panel(title, content, extra="") { return `<section class="panel"><div class="panel-head"><h2>${title}</h2>${extra}</div>${content}</section>`; }
function metric(label,value,sub="") { return `<article class="metric"><span>${label}</span><strong>${value}</strong><small>${sub}</small></article>`; }
function table(headers, rows, empty="Nenhum registro encontrado.") {
  if (!rows.length) return `<div class="empty">${empty}</div>`;
  return `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}
function badge(status) {
  const s=String(status||"—"), cls=["approved","paid","released","concluido","accepted","active"].includes(s)?"good":["pending","manual_review","held","pendente","open"].includes(s)?"warn":["rejected","refunded","cancelled","cancelado","revoked"].includes(s)?"bad":"neutral";
  return `<span class="badge ${cls}">${esc(s.replaceAll("_"," "))}</span>`;
}
async function loadPage() {
  const box=$("#page-content"); if(!box)return;
  box.innerHTML='<div class="loading">Carregando informações do banco de dados...</div>';
  try {
    if(state.page==="home") await pageHome(box);
    if(state.page==="identity") await pageIdentity(box);
    if(state.page==="vehicles") await pageVehicles(box);
    if(state.page==="users") await pageUsers(box);
    if(state.page==="requests") await pageRequests(box);
    if(state.page==="finance") await pageFinance(box);
    if(state.page==="payouts") await pagePayouts(box);
    if(state.page==="support") await pageSupport(box);
    if(state.page==="storage") await pageStorage(box);
    if(state.page==="admins") await pageAdmins(box);
  } catch(e) { box.innerHTML=`<div class="error-card"><b>Não foi possível carregar esta área.</b><p>${esc(e.message)}</p><button class="secondary" id="refresh">Tentar novamente</button></div>`; }
}
function chartBars(items, labelKey, valueKey, formatter=money) {
  if (!items.length) return '<div class="empty">Ainda não há dados suficientes para este gráfico.</div>';
  const max=Math.max(1,...items.map(i=>Number(i[valueKey]||0)));
  return `<div class="bar-chart">${items.map(i=>{
    const value=Number(i[valueKey]||0), width=Math.max(value>0?3:0,(value/max)*100);
    return `<div class="bar-row"><div class="bar-meta"><span>${esc(i[labelKey]||"—")}</span><b>${formatter(value)}</b></div><div class="bar-track"><i style="width:${width}%"></i></div></div>`;
  }).join("")}</div>`;
}
async function pageHome(box) {
  const [f,b] = await Promise.all([supabase.rpc("admin_finance_overview"),supabase.rpc("admin_billing_overview")]);
  if(f.error) throw f.error; if(b.error) throw b.error;
  const x=f.data||{}, y=b.data||{};
  const schedule=(x.due_schedule||[]).slice(0,6).map(d=>({...d,chart_label:d.due_date?new Date(d.due_date).toLocaleDateString("pt-BR",{day:"2-digit",month:"short"}):"Sem data"}));
  const statuses=(y.status_counts||[]).slice(0,6).map(s=>({...s,chart_label:String(s.status||"Outros").replaceAll("_"," ")}));
  box.innerHTML=`
    <section class="welcome-panel">
      <div><span class="eyebrow">CENTRAL DE CONTROLE</span><h2>Visão geral do Chamô</h2><p>Acompanhe a operação, os recebimentos e os repasses em um só lugar.</p></div>
      <div class="welcome-mark">C<span>CHAMÔ</span></div>
    </section>
    <div class="section-kicker">INDICADORES FINANCEIROS</div>
    <div class="metrics dashboard-metrics">
      ${metric("Saldo aguardando liberação",money(x.held_cents),"Valores retidos na operação")}
      ${metric("Saldo disponível",money(x.available_cents),"Disponível para repasse")}
      ${metric("Repasses pendentes",String(x.pending_payout_count||0),"Aguardando ação manual")}
      ${metric("Pagamentos · últimos 30 dias",money(y.gross_30d_cents),"Volume processado no período")}
    </div>
    <div class="dashboard-grid">
      <div class="dashboard-main">
        ${panel("Movimentação financeira",`<div class="summary-grid"><div><small>Comissão Chamô · 10%</small><b>${money(y.commission_cents)}</b></div><div><small>Profissionais · 90%</small><b>${money(y.professional_cents)}</b></div><div><small>Antecipações pendentes</small><b>${money(x.pending_advance_cents)}</b></div><div><small>Pagamentos manuais · 30 dias</small><b>${money(x.paid_30d_cents)}</b></div></div>`)}
        ${panel("Volume por situação",`<p class="chart-caption">Distribuição das transações registradas no financeiro.</p>${chartBars(statuses,"chart_label","amount_cents")}`)}
      </div>
      <div class="dashboard-side">
        ${panel("Próximas liberações",`<p class="chart-caption">Agenda retornada pelo financeiro.</p>${chartBars(schedule,"chart_label","amount_cents")}`)}
        ${panel("Divisão da receita",`<div class="split-visual"><div class="split-ring"><strong>10%</strong><span>Chamô</span></div><div class="split-legend"><div><i class="legend-platform"></i><span>Plataforma</span><b>${money(y.commission_cents)}</b></div><div><i class="legend-pro"></i><span>Profissionais</span><b>${money(y.professional_cents)}</b></div></div></div>`)}
      </div>
    </div>
    ${panel("Agenda detalhada de liberações",table(["Data prevista","Profissionais","Valor"],(x.due_schedule||[]).map(d=>`<tr><td>${date(d.due_date)}</td><td>${d.professionals}</td><td><b>${money(d.amount_cents)}</b></td></tr>`)))}
    <div class="hint">Indicadores e gráficos usam exclusivamente dados retornados pelo Supabase. Repasses continuam sendo registrados manualmente pelo administrador.</div>`;
}
async function getIdentity() {
  const {data,error}=await supabase.functions.invoke("chamo-identity-admin",{method:"GET"});
  if(error) {
    let message=error.message||"Falha ao carregar os documentos.";
    try { const response=error.context; if(response?.clone){const body=await response.clone().json();message=body.error||message;} } catch {}
    throw new Error(message);
  }
  if(data?.error) throw new Error(data.error);
  return data.items||[];
}
async function pageIdentity(box) {
  const items=await getIdentity();
  const cards=items.map(u=>{
    const identity=u.identity;
    const vehicle=u.vehicle_verification;
    const identityDocs=identity?[
      ["Documento · frente",identity.document_url],
      ["Documento · verso",identity.document_back_url],
      ["Selfie",identity.selfie_url]
    ].filter(x=>x[1]):[];
    const vehicleDocs=vehicle?[
      ["Identidade do entregador",vehicle.identity_document_url],
      ["CNH",vehicle.cnh_document_url],
      ["CRLV",vehicle.crlv_document_url],
      ["Comprovante de regularidade",vehicle.regularity_document_url]
    ].filter(x=>x[1]):[];
    const docLinks=docs=>docs.length?'<div class="document-links">'+docs.map(([label,url])=>'<a target="_blank" rel="noopener" href="'+esc(url)+'">'+esc(label)+' ↗</a>').join("")+'</div>':'<span class="muted">Nenhum arquivo anexado.</span>';
    const identityActions=identity&&["pending","manual_review"].includes(identity.status)
      ?'<div class="actions"><button class="tiny good-btn" data-review="'+esc(identity.id)+'" data-decision="approved">Aprovar identidade</button><button class="tiny danger-btn" data-review="'+esc(identity.id)+'" data-decision="rejected">Rejeitar</button><button class="tiny secondary" data-review="'+esc(identity.id)+'" data-decision="manual_review">Manter em análise</button></div>':'<small class="muted">Revisado em '+esc(date(identity?.reviewed_at))+'</small>';
    const vehicleActions=vehicle&&vehicle.status==="pending"
      ?'<div class="actions"><button class="tiny good-btn" data-vehicle="'+esc(vehicle.id)+'" data-decision="approved">Aprovar documentos de entrega</button><button class="tiny danger-btn" data-vehicle="'+esc(vehicle.id)+'" data-decision="rejected">Rejeitar documentos de entrega</button></div>':'<small class="muted">Revisão do cadastro: '+esc(vehicle?.status||"—")+(vehicle?.reviewed_at?" · "+esc(date(vehicle.reviewed_at)):"")+'</small>';
    return '<article class="document-user-card"><header class="document-user-head"><div><h3>'+esc(u.display_name||"Usuário Chamô")+'</h3><small>'+esc(u.email||"E-mail não disponível")+'</small></div><span class="badge neutral">'+esc(u.user_id)+'</span></header>'+
      '<div class="document-groups">'+
      '<section class="document-group"><div class="document-group-title"><b>Identidade e selfie</b>'+(identity?badge(identity.status):'<span class="badge neutral">Não enviado</span>')+'</div>'+
      (identity?'<p class="muted">Tipo: '+esc(identity.document_type||"Não informado")+' · Enviado: '+esc(date(identity.submitted_at))+'</p>'+docLinks(identityDocs)+'<p class="muted">Observação: '+esc(identity.review_note||"—")+'</p>'+identityActions:'<p class="muted">Este usuário ainda não enviou identidade.</p>')+'</section>'+
      '<section class="document-group"><div class="document-group-title"><b>Documentos profissionais · entrega</b>'+(vehicle?badge(vehicle.status):'<span class="badge neutral">Não enviado</span>')+'</div>'+
      (vehicle?'<p class="muted">'+esc(vehicle.vehicle_type||"Veículo")+' · '+esc(vehicle.vehicle_model||"")+' · '+esc(vehicle.vehicle_plate||"")+' · Enviado: '+esc(date(vehicle.submitted_at))+'</p>'+docLinks(vehicleDocs)+'<p class="muted">Observação: '+esc(vehicle.review_notes||"—")+'</p>'+vehicleActions:'<p class="muted">Nenhum documento profissional de entrega enviado.</p>')+'</section>'+
      '</div></article>';
  }).join("");
  box.innerHTML=panel("Central documental por usuário",'<p class="muted">Todos os anexos ficam reunidos no cadastro. A identidade e a documentação profissional são analisadas separadamente; aprovar uma categoria não aprova a outra.</p>'+
    (cards||'<div class="empty">Nenhum usuário enviou documentos para análise.</div>'));
}
async function pageVehicles(box) {
  const {data,error}=await supabase.rpc("admin_list_delivery_vehicle_verifications",{p_status:"all"}); if(error)throw error;
  box.innerHTML=panel("Validação de veículos",table(["Profissional","Veículo","Placa","Situação","Enviado","Ação"],(data||[]).map(r=>`<tr>
    <td>${esc(r.full_name)}<small class="subline">${esc(r.cpf||"")}</small></td><td>${esc(r.vehicle_type)} — ${esc(r.vehicle_model)}</td><td>${esc(r.vehicle_plate)}</td><td>${badge(r.status)}</td><td>${date(r.submitted_at)}</td>
    <td>${r.status==="pending"?`<div class="actions"><button class="tiny good-btn" data-vehicle="${r.id}" data-decision="approved">Aprovar</button><button class="tiny danger-btn" data-vehicle="${r.id}" data-decision="rejected">Rejeitar</button></div>`:"—"}</td></tr>`),"Nenhum cadastro de veículo encontrado."));
}
async function pageUsers(box) {
  const d=await edge("chamo-admin-access",{action:"users"});
  box.innerHTML=panel("Contas cadastradas",table(["Nome","E-mail","Tipo de conta","E-mail confirmado","Cadastro"],(d.users||[]).map(u=>`<tr><td><b>${esc(u.full_name)}</b></td><td>${esc(u.email)}</td><td>${esc(Object.keys(u.roles||{}).filter(k=>u.roles[k]).join(", ")||"cliente")}</td><td>${u.email_confirmed?badge("confirmed"):badge("pending")}</td><td>${date(u.created_at)}</td></tr>`),"Nenhuma conta encontrada."));
}
async function pageRequests(box) {
  const d=await edge("chamo-admin-access",{action:"requests"});
  box.innerHTML=panel("Solicitações recentes",table(["Tipo","Solicitante","Profissional","Serviço / rota","Status","Valor","Criado"],(d.requests||[]).map(r=>`<tr>
    <td>${esc(r.request_type)}</td><td>${esc(r.requester_name)}</td><td>${esc(r.provider_name)}</td><td><b>${esc(r.service_title)}</b><small class="subline">${esc(r.service_address||r.destination_address||"")}</small></td><td>${badge(r.status)}</td><td>${r.price_cents?money(r.price_cents):"—"}</td><td>${date(r.created_at)}</td></tr>`),"Nenhuma solicitação encontrada."));
}
async function pageFinance(box) {
  const [f,b]=await Promise.all([supabase.rpc("admin_finance_overview"),supabase.rpc("admin_billing_overview")]);
  if(f.error)throw f.error;if(b.error)throw b.error;const x=f.data||{},y=b.data||{};
  box.innerHTML=`<div class="metrics">${metric("Em retenção",money(x.held_cents))}${metric("Disponível",money(x.available_cents))}${metric("Reservado",money(x.reserved_cents))}${metric("Comissão acumulada",money(y.commission_cents))}</div>
    ${panel("Pagamentos do Chamô",`<div class="summary-grid"><div><small>Total processado</small><b>${money(y.gross_cents)}</b></div><div><small>Parte da plataforma (10%)</small><b>${money(y.commission_cents)}</b></div><div><small>Parte dos profissionais (90%)</small><b>${money(y.professional_cents)}</b></div><div><small>Transações registradas</small><b>${y.transactions_count||0}</b></div></div>`)}
    ${panel("Situação das transações",table(["Status","Quantidade","Valor"],(y.status_counts||[]).map(s=>`<tr><td>${badge(s.status)}</td><td>${s.count}</td><td>${money(s.amount_cents)}</td></tr>`)))}
    <div class="hint">A comissão é calculada em 10% do total cobrado. A transferência ao profissional continua sendo manual pelo painel.</div>`;
}
async function pagePayouts(box) {
  const [pending,history,balances]=await Promise.all([supabase.rpc("admin_list_manual_payouts"),supabase.rpc("admin_list_payout_history"),supabase.rpc("admin_list_professional_balances")]);
  if(pending.error)throw pending.error;if(history.error)throw history.error;if(balances.error)throw balances.error;
  box.innerHTML=`
    ${panel("Repasses aguardando confirmação",table(["Profissional","Valor bruto","Taxa","Líquido","Destino Pix","Solicitado","Ação"],(pending.data||[]).map(r=>`<tr><td>${esc(r.professional_name)}</td><td>${money(r.gross_cents)}</td><td>${money(r.fee_cents)}</td><td><b>${money(r.net_cents)}</b></td><td>${esc(r.pix_key||r.bank_name||"Não informado")}</td><td>${date(r.created_at)}</td><td><button class="tiny good-btn" data-payout="${r.request_id}">Registrar pago</button></td></tr>`),"Nenhum repasse pendente."))}
    ${panel("Saldos por profissional",table(["Profissional","A liberar","Disponível","Reservado"],(balances.data||[]).map(r=>`<tr><td>${esc(r.professional_name)}</td><td>${money(r.held_cents)}</td><td>${money(r.available_cents)}</td><td>${money(r.reserved_cents)}</td></tr>`)))}
    ${panel("Histórico de repasses",table(["Profissional","Valor","Referência","Data"],(history.data||[]).map(r=>`<tr><td>${esc(r.professional_name)}</td><td>${money(r.amount_cents)}</td><td>${esc(r.payment_reference)}</td><td>${date(r.paid_at)}</td></tr>`)))}
  `;
}
async function pageSupport(box) {
  const {data,error}=await supabase.rpc("admin_list_support_conversations");if(error)throw error;
  box.innerHTML=panel("Atendimentos abertos",table(["Cliente","Assunto","Última mensagem","Atualizado","Abrir"],(data||[]).map(r=>`<tr><td>${esc(r.user_name)}</td><td>${esc(r.subject)}</td><td>${esc(r.last_message||"—")}</td><td>${date(r.updated_at)}</td><td><button class="tiny secondary" data-support="${r.id}">Ver conversa</button></td></tr>`),"Nenhum atendimento em aberto."));
}
async function pageStorage(box) {
  const {data,error}=await supabase.functions.invoke("chamo-feed-admin",{body:{action:"overview"}});if(error)throw error;
  const s=data.storage||{};
  box.innerHTML=`<div class="metrics">${metric("Uso total",`${Number(s.usage_percent||0).toFixed(2)}%`,"Referência de 1 GiB")}${metric("Arquivos",s.total_objects||0)}${metric("Espaço utilizado",`${(Number(s.total_bytes||0)/1024/1024).toFixed(1)} MB`)}${metric("Fotos do Feed",s.feed_objects||0)}</div>
    ${panel("Uso por área",table(["Bucket","Arquivos","Espaço"],(s.buckets||[]).map(b=>`<tr><td>${esc(b.bucket_id)}</td><td>${b.objects}</td><td>${(Number(b.bytes||0)/1024/1024).toFixed(1)} MB</td></tr>`)))}
    <div class="hint">Esta tela é somente de consulta. Nenhum arquivo ou publicação é apagado automaticamente por este painel.</div>`;
}
async function pageAdmins(box) {
  const d=await edge("chamo-admin-access",{action:"list"});
  box.innerHTML=`
    ${panel("Convidar sócio administrador",`<form id="invite-form" class="inline-form"><div><label>E-mail do sócio</label><input type="email" name="email" required placeholder="socio@empresa.com"></div><button class="primary">Enviar convite de confirmação</button></form>
    <p class="muted">O convite cria uma conta vinculada ao Supabase Auth. O sócio só recebe acesso depois de confirmar o e-mail e entrar pela primeira vez. Não compartilhe sua senha.</p><div class="notice" id="invite-message"></div>`)}
    ${panel("Administradores",table(["E-mail","Situação do e-mail","Acesso","Desde","Ação"],(d.admins||[]).map(a=>`<tr><td>${esc(a.email)}</td><td>${a.confirmed?badge("confirmed"):badge("pending")}</td><td>${a.active?badge("active"):badge("inactive")}</td><td>${date(a.created_at)}</td><td>${a.user_id!==state.user.id&&a.active?`<button class="tiny danger-btn" data-revoke="${a.user_id}">Revogar</button>`:"Conta atual"}</td></tr>`)))}
    ${panel("Convites aguardando confirmação",table(["E-mail","Criado","Expira"],(d.invites||[]).map(i=>`<tr><td>${esc(i.email)}</td><td>${date(i.created_at)}</td><td>${date(i.expires_at)}</td></tr>`),"Nenhum convite pendente."))}
  `;
}
async function login(email,password) {
  const {data,error}=await supabase.auth.signInWithPassword({email,password});
  if(error)throw error;
  state.session=data.session;state.user=data.user;
  await accessCheck();
  if(state.user.user_metadata?.invited_for==="chamo_admin"){showPasswordSetup();return;}
  shell();
}
async function boot(session) {
  if(!session?.user){state.session=null;state.user=null;showLogin();return;}
  state.session=session;state.user=session.user;
  try {
    await accessCheck();
    if(state.user.user_metadata?.invited_for==="chamo_admin"){showPasswordSetup();return;}
    shell();
  } catch(e) {
    await supabase.auth.signOut();
    showLogin(e.message);
  }
}
root.addEventListener("submit",async e=>{
  e.preventDefault();const form=e.target;
  if(form.id==="login-form"){
    const fd=new FormData(form);const msg=$("#auth-message");msg.textContent="Validando acesso...";
    try{await login(fd.get("email"),fd.get("password"));}catch(err){msg.textContent=err.message;}
  }
  if(form.id==="password-form"){
    const fd=new FormData(form),p=String(fd.get("password")),c=String(fd.get("confirm")),msg=$("#auth-message");
    if(p.length<8||p!==c){msg.textContent="As senhas devem ser iguais e ter pelo menos 8 caracteres.";return;}
    const {error}=await supabase.auth.updateUser({password:p,data:{...state.user.user_metadata,invited_for:null}});
    if(error){msg.textContent=error.message;return;}
    state.user=(await supabase.auth.getUser()).data.user;shell();
  }
  if(form.id==="invite-form"){
    const fd=new FormData(form),msg=$("#invite-message");msg.textContent="Enviando convite...";
    try{const r=await edge("chamo-admin-access",{action:"invite",email:fd.get("email")});msg.textContent=r.message;form.reset();await pageAdmins($("#page-content"));}catch(err){msg.textContent=err.message;}
  }
});
root.addEventListener("click",async e=>{
  const b=e.target.closest("button");if(!b)return;
  try{
    if(b.id==="forgot"){const email=prompt("Informe o e-mail da sua conta administrativa:");if(!email)return;const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:location.origin+"/"});if(error)throw error;alert("Enviamos um link de redefinição para o e-mail informado.");}
    if(b.id==="logout"){await supabase.auth.signOut();showLogin("Você saiu do painel.");}
    if(b.id==="refresh"){await loadPage();}
    if(b.dataset.page){state.page=b.dataset.page;shell();}
    if(b.dataset.review){const note=prompt("Observação da análise (opcional):")||"";const {data,error}=await supabase.functions.invoke("chamo-identity-admin",{body:{document_id:b.dataset.review,decision:b.dataset.decision,note}});if(error)throw error;await loadPage();}
    if(b.dataset.vehicle){const note=prompt("Observação para o profissional (opcional):")||"";const {error}=await supabase.rpc("admin_review_delivery_vehicle_verification",{p_verification_id:b.dataset.vehicle,p_decision:b.dataset.decision,p_notes:note});if(error)throw error;await loadPage();}
    if(b.dataset.payout){const ref=prompt("Informe o comprovante ou identificador da transferência Pix:");if(!ref)return;const note=prompt("Observação (opcional):")||"";const {error}=await supabase.rpc("admin_mark_manual_payout_paid",{p_request_id:b.dataset.payout,p_payment_reference:ref,p_note:note});if(error)throw error;await loadPage();}
    if(b.dataset.revoke){if(!confirm("Revogar o acesso administrativo desta conta?"))return;await edge("chamo-admin-access",{action:"revoke",user_id:b.dataset.revoke});await loadPage();}
    if(b.dataset.support){const {data,error}=await supabase.rpc("admin_get_support_messages",{p_conversation_id:b.dataset.support});if(error)throw error;const history=(data||[]).map(m=>date(m.created_at)+" — "+m.body).join("\n\n");const answer=prompt("Histórico:\n\n"+history+"\n\nDigite a resposta ao cliente:");if(answer){const {error:replyError}=await supabase.rpc("admin_reply_support",{p_conversation_id:b.dataset.support,p_body:answer});if(replyError)throw replyError;await loadPage();}}
  }catch(err){alert(err.message||"Não foi possível concluir a operação.");}
});
supabase.auth.onAuthStateChange((event,session)=>{ if(event==="PASSWORD_RECOVERY" && session){state.session=session;state.user=session.user;showPasswordSetup();} else if(session && !state.session) boot(session); });
const {data:{session}}=await supabase.auth.getSession();
await boot(session);
