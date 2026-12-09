export const vivaSubscriptionsView = `
<div class="viva-subscriptions-wrapper">
  <div class="viva-detail-topbar" id="subscription-detail-topbar" hidden>
    <a class="admin-button secondary viva-back-link" id="subscription-back" href="/admin/viva-assinaturas" hidden>← Voltar para assinaturas</a>
  </div>

  <!-- Indicadores de resumo -->
  <section class="viva-metrics-grid" aria-label="Resumo das assinaturas">
    <article class="viva-metric-card" id="card-filter-active" role="button" tabindex="0" title="Filtrar assinaturas ativas">
      <span class="viva-metric-label">Assinaturas ativas</span>
      <strong class="viva-metric-value" id="metric-active">—</strong>
      <small class="viva-metric-hint">Verificado e Recomendado ativos</small>
    </article>

    <article class="viva-metric-card" id="card-filter-expiring" role="button" tabindex="0" title="Filtrar empresas que vencem nos próximos 15 dias">
      <span class="viva-metric-label">Vencendo em 15 dias</span>
      <strong class="viva-metric-value" id="metric-expiring">—</strong>
      <small class="viva-metric-hint">Priorizar contato para renovação</small>
    </article>

    <article class="viva-metric-card" id="card-filter-pending" role="button" tabindex="0" title="Filtrar empresas aguardando confirmação de pagamento">
      <span class="viva-metric-label">Aguardando pagamento</span>
      <strong class="viva-metric-value" id="metric-pending">—</strong>
      <small class="viva-metric-hint">Pendentes de confirmação</small>
    </article>

    <article class="viva-metric-card" id="card-filter-all" role="button" tabindex="0" title="Exibir todos os cadastros do Guia">
      <span class="viva-metric-label">Cadastros no Guia</span>
      <strong class="viva-metric-value" id="metric-total">—</strong>
      <small class="viva-metric-hint">Todos os status (inclui rascunhos e arquivados)</small>
    </article>
  </section>

  <!-- Lista de assinaturas -->
  <section class="admin-panel viva-list-panel" aria-labelledby="subscription-list-title">
    <header class="viva-list-header">
      <div class="viva-list-header-info">
        <h2 id="subscription-list-title" class="viva-panel-title">Estabelecimentos comerciais</h2>
        <p class="viva-panel-desc">Selecione uma empresa para gerenciar o plano, conferir o histórico ou aplicar renovação.</p>
      </div>
      <p id="list-count" class="viva-list-count" role="status">Carregando...</p>
    </header>

    <div class="viva-filters-toolbar">
      <div class="viva-search-box">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="viva-search-icon" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.35-4.35" />
        </svg>
        <input id="subscription-search" type="search" placeholder="Buscar por nome da empresa..." aria-label="Buscar por empresa" autocomplete="off">
        <button type="button" class="viva-clear-search" id="clear-search" aria-label="Limpar busca" hidden title="Limpar busca">×</button>
      </div>

      <select id="subscription-status" aria-label="Filtrar por status">
        <option value="">Todos os status</option>
        <option value="ativa">Ativa</option>
        <option value="vencendo">Vencendo em 15 dias</option>
        <option value="pendente">Aguardando pagamento</option>
        <option value="pausada">Pausada</option>
        <option value="vencida">Vencida</option>
        <option value="cancelada">Cancelada</option>
        <option value="sem-plano">Sem plano cadastrado</option>
      </select>
    </div>

    <div class="table-wrap viva-table-container">
      <table class="admin-table viva-data-table">
        <thead>
          <tr>
            <th scope="col">Empresa</th>
            <th scope="col">Período</th>
            <th scope="col">Início</th>
            <th scope="col">Validade</th>
            <th scope="col">Status</th>
            <th scope="col" class="viva-col-action">Ação</th>
          </tr>
        </thead>
        <tbody id="subscription-rows">
          <tr>
            <td colspan="6" class="loading">Carregando assinaturas do Viva…</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <!-- Editor da assinatura -->
  <div class="viva-admin-grid" id="subscription-editor" hidden>
    <form id="subscription-form" class="admin-panel viva-editor-card" novalidate>
      <header class="viva-selected-bar" id="selected-company-bar">
        <div class="viva-selected-details">
          <h2 class="viva-selected-name" id="selected-company-title">Nenhuma empresa selecionada</h2>
          <p id="current-state" class="viva-current-state" role="status">Selecione uma empresa na lista para começar.</p>
        </div>
        <div class="viva-selected-status-badge" id="selected-status-badge-container"></div>
      </header>

      <section class="viva-quick-renew-panel" id="quick-renew-box" aria-labelledby="quick-renew-heading">
        <div class="viva-renew-head">
          <h3 id="quick-renew-heading">Renovação rápida</h3>
          <p class="viva-renew-hint">Escolha o período, confirme o pagamento e salve. Os dias restantes são preservados.</p>
        </div>
        <div class="viva-renew-actions">
          <button type="button" class="admin-button" id="quick-renew-month" title="Renovar por mais 1 mês (R$ 79,90) a partir da validade atual ou de hoje">
            Renovar +1 mês
          </button>
          <button type="button" class="admin-button secondary" id="quick-renew-6m" title="Renovar por +6 meses (R$ 419,90)">
            +6 meses
          </button>
          <button type="button" class="admin-button secondary" id="quick-renew-1y" title="Renovar por +1 ano (R$ 759,90)">
            +1 ano
          </button>
          <button type="button" class="admin-button secondary" id="calculate" title="Recalcula a validade pelo período selecionado no formulário">
            Calcular validade
          </button>
        </div>
      </section>

      <section class="viva-form-section">
        <header class="viva-section-header">
          <h3 class="viva-section-title">Empresa e plano</h3>
          <p class="viva-section-desc">Confirme o estabelecimento, o período contratado e a situação da assinatura.</p>
        </header>

        <div class="viva-fields-grid">
          <label class="viva-form-group viva-field-full" for="company">
            <span class="viva-field-label">Estabelecimento comercial</span>
            <select id="company" required>
              <option value="">Selecione uma empresa...</option>
            </select>
          </label>

          <label class="viva-form-group" for="plan-period">
            <span class="viva-field-label">Período contratado</span>
            <select name="periodo" id="plan-period">
              <option value="mensal">Mensal · 1 mês</option>
              <option value="semestral">Semestral · 6 meses</option>
              <option value="anual">Anual · 12 meses</option>
            </select>
          </label>

          <label class="viva-form-group" for="plan-status">
            <span class="viva-field-label">Situação do plano</span>
            <select name="status" id="plan-status">
              <option value="ativa">Ativa (verificado e recomendado)</option>
              <option value="pendente">Aguardando confirmação de pagamento</option>
              <option value="pausada">Pausada temporariamente</option>
              <option value="cancelada">Cancelada</option>
            </select>
          </label>
        </div>
      </section>

      <section class="viva-form-section">
        <header class="viva-section-header">
          <h3 class="viva-section-title">Vigência</h3>
          <p class="viva-section-desc">Datas de início e expiração no horário oficial de Brasília.</p>
        </header>

        <div class="viva-fields-grid">
          <label class="viva-form-group" for="date-inicio">
            <span class="viva-field-label">Data de início</span>
            <input type="date" name="inicio" id="date-inicio" required>
          </label>

          <label class="viva-form-group" for="date-validade">
            <span class="viva-field-label">Válido até (inclusive)</span>
            <input type="date" name="validade" id="date-validade" required>
          </label>
        </div>

        <p class="viva-validity-summary" id="validity-feedback" hidden>
          <span id="validity-feedback-text">Vigência configurada</span>
        </p>
      </section>

      <section class="viva-form-section">
        <header class="viva-section-header">
          <h3 class="viva-section-title">Confirmação de pagamento e ofertas</h3>
          <p class="viva-section-desc">A ativação exige confirmação de recebimento para liberar os benefícios da assinatura.</p>
        </header>

        <div class="viva-checks-stack">
          <label class="viva-check-row" for="payment-confirm">
            <input type="checkbox" name="pago" id="payment-confirm">
            <span class="viva-check-copy">
              <strong>Confirmo que o pagamento deste ciclo foi recebido</strong>
              <small>Obrigatório para assinaturas no status "Ativa". O sistema registra data e horário da confirmação.</small>
            </span>
          </label>

          <div class="viva-offer-block">
            <p class="viva-offer-meta" id="metric-offer-annual">Consultando vagas da oferta anual…</p>
            <label class="viva-check-row">
              <input type="checkbox" name="oferta_anual">
              <span class="viva-check-copy">
                <strong>Conceder oferta anual de R$ 199,90 no primeiro ano</strong>
                <small id="offer-annual-status">Plano anual ativo com pagamento confirmado; renovação por R$ 459,00.</small>
              </span>
            </label>
          </div>

          <div class="viva-offer-block">
            <p class="viva-offer-meta" id="metric-offer">Consultando vagas da oferta de lançamento…</p>
            <label class="viva-check-row">
              <input type="checkbox" name="oferta">
              <span class="viva-check-copy">
                <strong>Conceder oferta de lançamento de R$ 44,90/mês</strong>
                <small id="offer-status">Disponível para plano mensal ativo com pagamento confirmado.</small>
              </span>
            </label>
          </div>
        </div>
      </section>

      <footer class="viva-save-footer">
        <p id="notice" class="form-message viva-form-notice" role="status" aria-live="polite"></p>
        <div class="viva-save-actions">
          <span class="viva-save-hint">Alterações ficam registradas no histórico.</span>
          <button class="admin-button viva-save-submit" type="submit" disabled id="save-subscription-btn">
            Salvar assinatura
          </button>
        </div>
      </footer>
    </form>

    <aside class="viva-sidebar-panels">
      <section class="admin-panel viva-side-card">
        <h3 class="viva-side-title">Histórico da empresa</h3>
        <p class="viva-side-desc">Últimas alterações de plano, vigência e status.</p>
        <ul id="subscription-history" class="viva-timeline-list"></ul>
      </section>

      <section class="viva-side-card viva-info-card">
        <h3 class="viva-side-title">Regras da assinatura Viva</h3>
        <ul class="viva-rules-list">
          <li><strong>Ativa e paga:</strong> libera automaticamente o painel do parceiro, o selo <em>Verificado</em> e o destaque <em>Recomendado</em> no Guia e no App.</li>
          <li><strong>Pausada, cancelada ou vencida:</strong> remove automaticamente o <em>Verificado</em> e o <em>Recomendado</em>.</li>
          <li><strong>Curadoria editorial:</strong> o selo <em>Recomendado pelo Eu Amo Urânia</em> permanece independente no cadastro do comércio.</li>
        </ul>
      </section>
    </aside>
  </div>
</div>
`;
