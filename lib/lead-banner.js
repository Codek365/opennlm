(function (root) {
  'use strict';

  const CONTEXT_COPY = {
    clearin: {
      badge: '100% Free & Local',
      title: 'Need custom AI workflows for B2B outreach or ops?',
      cta: 'Talk to an AI Specialist',
      useConsultation: true
    },
    opennlm: {
      badge: '100% Free & Open-Source',
      title: 'Need custom Enterprise RAG or AI Agents for your team?',
      cta: 'Work with an AI Architect',
      useConsultation: true
    },
    shoppeek: {
      badge: 'Free Forever',
      title: 'Want your Shopify store optimized for AI Shopping Agents?',
      cta: 'Explore AI Commerce Services',
      useConsultation: true,
      showPlatformButton: true
    },
    gridmint: {
      badge: 'Free Unlimited Exports',
      title: 'Need automated web-to-CRM pipelines or AI data agents?',
      cta: 'Request Free AI Audit',
      useConsultation: true
    }
  };

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function renderLeadFooter(containerEl, contextKey) {
    if (!containerEl) return;
    const cfg = root.BRAND_CONFIG || {
      studioName: 'CodeK365 AI Studio',
      websiteUrl: 'https://codek365.github.io/ai-tools',
      consultationUrl: 'mailto:codek365@gmail.com?subject=Custom%20AI%20Automation%20Inquiry',
      shopifyPlatformUrl: 'https://codek365.github.io/ai-tools#shopify-ai',
      shopifyPlatformLabel: 'Automate & Scale with Our AI Commerce Suite'
    };
    const copy = CONTEXT_COPY[contextKey] || CONTEXT_COPY.gridmint;

    containerEl.textContent = '';
    const card = createEl('div', 'lead-footer-card');

    const top = createEl('div', 'lead-footer-top');
    top.appendChild(createEl('span', 'lead-badge', copy.badge));
    top.appendChild(createEl('span', 'lead-studio', cfg.studioName));
    card.appendChild(top);

    card.appendChild(createEl('p', 'lead-footer-text', copy.title));

    const actions = createEl('div', 'lead-footer-actions');

    const primaryLink = createEl('a', 'lead-btn-primary', copy.cta + ' →');
    primaryLink.href = cfg.consultationUrl || cfg.websiteUrl;
    primaryLink.target = '_blank';
    primaryLink.rel = 'noopener noreferrer';
    actions.appendChild(primaryLink);

    if (copy.showPlatformButton && cfg.shopifyPlatformUrl) {
      const secondaryLink = createEl('a', 'lead-btn-secondary', cfg.shopifyPlatformLabel || 'AI Commerce Suite');
      secondaryLink.href = cfg.shopifyPlatformUrl;
      secondaryLink.target = '_blank';
      secondaryLink.rel = 'noopener noreferrer';
      actions.appendChild(secondaryLink);
    }

    card.appendChild(actions);
    containerEl.appendChild(card);
  }

  root.SharedLeadBanner = {
    renderLeadFooter
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
