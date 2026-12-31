// Navegação Mobile - Garante que funciona mesmo com defer
(function() {
    'use strict';
    
    // Função para inicializar o menu quando o DOM estiver pronto
    function initMenu() {
        const menuToggle = document.getElementById('menuToggle');
        const navMenu = document.getElementById('navMenu');
        const navLinks = document.querySelectorAll('.nav-link');

        if (!menuToggle || !navMenu) {
            // Se os elementos não existirem ainda, tenta novamente
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', initMenu);
            }
            return;
        }

        // Função para fechar o menu - usa função centralizada se disponível
        const closeMenu = () => {
            if (window.APEXUtils && window.APEXUtils.closeMenu) {
                window.APEXUtils.closeMenu();
            } else {
                // Fallback caso utils.js não esteja carregado
                if (navMenu) {
                    navMenu.classList.remove('active');
                }
                if (menuToggle) {
                    menuToggle.classList.remove('active');
                    menuToggle.setAttribute('aria-expanded', 'false');
                    menuToggle.setAttribute('aria-label', 'Abrir menu de navegação');
                }
            }
        };

        // Função para abrir/fechar o menu
        const toggleMenu = () => {
            if (!navMenu || !menuToggle) return;
            const isExpanded = navMenu.classList.toggle('active');
            menuToggle.classList.toggle('active', isExpanded);
            menuToggle.setAttribute('aria-expanded', isExpanded);
            menuToggle.setAttribute('aria-label', isExpanded ? 'Fechar menu de navegação' : 'Abrir menu de navegação');
        };

        // Adiciona event listener ao botão toggle
        menuToggle.addEventListener('click', toggleMenu);

        // Fechar menu ao clicar em qualquer link do menu
        if (navLinks && navLinks.length > 0) {
            navLinks.forEach(link => {
                // Fecha o menu quando qualquer link do menu for clicado
                link.addEventListener('click', function(e) {
                    // Fecha o menu se estiver aberto (mobile) — só após o clique,
                    // para não remover o drawer antes do navegador processar o link
                    if (navMenu.classList.contains('active')) {
                        setTimeout(() => {
                            closeMenu();
                        }, 150);
                    }
                }, { passive: true });
            });
        }

        // Fechar menu quando a página perder o foco
        window.addEventListener('pagehide', closeMenu);

        // Fechar menu ao clicar fora dele (overlay) - apenas para mobile
        document.addEventListener('click', (e) => {
            // Só fecha o menu se estiver aberto (mobile) e o clique não for em um link ou botão
            if (navMenu.classList.contains('active') && 
                !navMenu.contains(e.target) && 
                !menuToggle.contains(e.target) &&
                !e.target.closest('a') && // Não fecha se o clique for em um link
                !e.target.closest('button')) { // Não fecha se o clique for em um botão
                closeMenu();
            }
        }, { passive: true }); // Passive para melhor performance
    }

    // Inicializa quando o DOM estiver pronto
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initMenu);
    } else {
        initMenu();
    }
})();

// Scroll suave para âncoras - Usa função centralizada do utils.js
(function() {
    'use strict';
    
    function initSmoothScroll() {
        // Usa função centralizada se disponível
        if (window.APEXUtils && window.APEXUtils.initSmoothScroll) {
            window.APEXUtils.initSmoothScroll({
                headerOffset: 90,
                closeMenuOnScroll: true,
                excludeSelectors: ['.nav-link', '.nav-menu']
            });
        } else {
            // Fallback caso utils.js não esteja carregado
            const allLinks = document.querySelectorAll('a[href]');
            
            allLinks.forEach(anchor => {
                const href = anchor.getAttribute('href');
                
                if (!href || 
                    href === '#' || 
                    href === '' || 
                    href.includes('.html') || 
                    anchor.classList.contains('nav-link') || 
                    anchor.closest('.nav-menu')) {
                    return;
                }
                
                if (href.startsWith('#')) {
                    if (anchor.dataset.smoothScrollAdded) return;
                    anchor.dataset.smoothScrollAdded = 'true';
                    
                    anchor.addEventListener('click', function(e) {
                        const targetHref = this.getAttribute('href');
                        
                        if (targetHref.includes('.html') || 
                            this.classList.contains('nav-link') || 
                            this.closest('.nav-menu')) {
                            return true;
                        }
                        
                        const target = document.querySelector(targetHref);
                        if (target) {
                            e.preventDefault();
                            const headerOffset = 90;
                            const elementPosition = target.getBoundingClientRect().top;
                            const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
                            window.scrollTo({
                                top: offsetPosition,
                                behavior: 'smooth'
                            });
                            return false;
                        }
                    }, false);
                }
            });
        }
    }
    
    // Inicializa quando o DOM estiver pronto
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initSmoothScroll);
    } else {
        initSmoothScroll();
    }
    
    // Re-inicializa após navegação (para SPAs ou mudanças dinâmicas)
    window.addEventListener('load', initSmoothScroll);
    
    // Scroll automático para âncora quando a página carrega com hash na URL
    function scrollToHash() {
        if (window.APEXUtils && window.APEXUtils.scrollToHash) {
            window.APEXUtils.scrollToHash(90);
        } else {
            // Fallback caso utils.js não esteja carregado
            if (window.location.hash) {
                const hash = window.location.hash;
                const target = document.querySelector(hash);
                if (target) {
                    setTimeout(() => {
                        const headerOffset = 90;
                        const elementPosition = target.getBoundingClientRect().top;
                        const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
                        window.scrollTo({
                            top: offsetPosition,
                            behavior: 'smooth'
                        });
                    }, 100);
                }
            }
        }
    }
    
    // Executa quando a página carrega
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', scrollToHash);
    } else {
        scrollToHash();
    }
    
    // Também escuta mudanças no hash (navegação via JavaScript)
    window.addEventListener('hashchange', scrollToHash);
})();

// Header: some ao rolar e volta só no alto da página (transparente, não pode cobrir o conteúdo)
// Implementado com transform para evitar CLS (sem alterar o fluxo do layout)
let ticking = false;
const header = document.getElementById('header');
const navMenu = document.getElementById('navMenu');

if (header) {
    // Blog e posts: manter header sempre clicável (evita menu inacessível com .hidden + pointer-events: none)
    const skipHeaderAutoHide = /blog/i.test(window.location.pathname || '');

    // Botão redondo de menu: aparece quando o topo some e abre uma caixa com os mesmos links
    const createFloatingMenu = () => {
        const wrap = document.createElement('nav');
        wrap.className = 'menu-flutuante';
        wrap.setAttribute('aria-label', 'Menu rápido');

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'menu-flutuante-botao';
        button.setAttribute('aria-controls', 'menuFlutuanteLinks');
        button.innerHTML = '<span></span><span></span><span></span>';

        const list = document.createElement('ul');
        list.className = 'menu-flutuante-links';
        list.id = 'menuFlutuanteLinks';
        navMenu.querySelectorAll('a').forEach(link => {
            const item = document.createElement('li');
            const copy = document.createElement('a');
            copy.href = link.getAttribute('href');
            copy.textContent = link.textContent;
            item.appendChild(copy);
            list.appendChild(item);
        });

        const setOpen = (open) => {
            wrap.classList.toggle('aberto', open);
            button.setAttribute('aria-expanded', String(open));
            button.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
        };
        setOpen(false);

        button.addEventListener('click', () => setOpen(!wrap.classList.contains('aberto')));
        list.addEventListener('click', (e) => {
            if (e.target.closest('a')) setOpen(false);
        });
        document.addEventListener('click', (e) => {
            if (!wrap.contains(e.target)) setOpen(false);
        }, { passive: true });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && wrap.classList.contains('aberto')) {
                setOpen(false);
                button.focus();
            }
        });

        wrap.append(button, list);
        document.body.appendChild(wrap);
        document.documentElement.classList.add('menu-pronto'); // no celular, esconde o ícone inicial

        return (visible) => {
            wrap.classList.toggle('visivel', visible);
            if (!visible) setOpen(false);
        };
    };
    const showFloatingMenu = !skipHeaderAutoHide && navMenu ? createFloatingMenu() : null;

    const onScroll = () => {
        const currentScroll = window.pageYOffset || document.documentElement.scrollTop;

        // Estado visual (fundo/sombra) ao rolar
        // Fora do blog, só a partir do ponto em que o topo se esconde: antes disso o fundo piscava
        if (currentScroll > (skipHeaderAutoHide ? 10 : 120)) {
            header.classList.add('scrolled');
        } else {
            header.classList.remove('scrolled');
        }

        // Não esconder se menu mobile estiver aberto
        const isMenuOpen = navMenu && navMenu.classList.contains('active');

        // Fora do blog: escondido enquanto a página estiver rolada, em qualquer direção
        if (!isMenuOpen && !skipHeaderAutoHide) {
            const beyondThreshold = currentScroll > 120;

            if (beyondThreshold) {
                header.classList.add('hidden');
            } else {
                header.classList.remove('hidden');
            }
        } else if (skipHeaderAutoHide) {
            header.classList.remove('hidden');
        }

        if (showFloatingMenu) showFloatingMenu(header.classList.contains('hidden'));

        ticking = false;
    };

    window.addEventListener('scroll', () => {
        if (!ticking) {
            window.requestAnimationFrame(onScroll);
            ticking = true;
        }
    }, { passive: true });

    // Página aberta já rolada (link com âncora ou voltar do navegador)
    onScroll();
}

// Elementos para animar - DESABILITADO para evitar CLS
// As animações de entrada estavam causando layout shift (CLS 0.20)
// Mantendo elementos visíveis desde o início para melhor performance
// Executa em idle para não bloquear thread principal
(function() {
    const initElements = () => {
        const animateElements = document.querySelectorAll('.servico-card, .diferencial-item, .stat-item, .info-item, .galeria-item, .blog-preview-card, .numero-item, .produto-item');
        if (animateElements && animateElements.length > 0) {
            animateElements.forEach(el => {
                el.style.opacity = '1';
                el.style.transform = 'none';
            });
        }
    };
    
    if (window.requestIdleCallback) {
        requestIdleCallback(initElements, { timeout: 2000 });
    } else {
        setTimeout(initElements, 0);
    }
})();


// Redirecionamento de Serviço - Executa em idle para não bloquear thread principal
(function() {
    const initServiceCards = () => {
        const servicoCards = document.querySelectorAll('.servico-card');
        if (servicoCards.length > 0) {
            servicoCards.forEach(card => {
                const link = card.querySelector('.btn-link'); 
                if (link && link.href) {
                    card.addEventListener('click', () => {
                        window.location.href = link.href;
                    }, { passive: true });
                }
            });
        }
    };
    
    if (window.requestIdleCallback) {
        requestIdleCallback(initServiceCards, { timeout: 2000 });
    } else {
        setTimeout(initServiceCards, 0);
    }
})();


// Formulário de contato (restante do seu código)
const contactForm = document.getElementById('contactForm');
if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        // Validação básica
        const nome = document.getElementById('nome').value.trim();
        const email = document.getElementById('email').value.trim();
        const telefone = document.getElementById('telefone').value.trim();
        const mensagem = document.getElementById('mensagem').value.trim();
        
        if (!nome || !email || !telefone || !mensagem) {
            alert('Por favor, preencha todos os campos!');
            return;
        }
        
        // Validação de email usando função centralizada
        if (!window.APEXUtils || !window.APEXUtils.isValidEmail(email)) {
            alert('Por favor, insira um email válido!');
            return;
        }

        const submitButton = contactForm.querySelector('button[type="submit"]');
        const originalText = submitButton ? submitButton.textContent : '';

        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = 'Enviando...';
        }

        try {
            const response = await fetch('/api/send-email', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nome, email, telefone, mensagem, confirma_apex: document.getElementById('confirma-apex')?.value || '' })
            });

            const data = await response.json();

            if (!response.ok || !data?.success) {
                throw new Error(data?.message || 'Falha no envio');
            }

            window.dataLayer = window.dataLayer || [];
            contactForm.reset();
            const irParaObrigado = () => { window.location.href = '/obrigado.html'; };
            const fallbackTimer = setTimeout(irParaObrigado, 1500);
            window.dataLayer.push({
                event: 'orcamento_enviado',
                form_id: 'contactForm',
                eventCallback: () => { clearTimeout(fallbackTimer); irParaObrigado(); },
                eventTimeout: 1200
            });
        } catch (error) {
            alert('Não foi possível enviar sua mensagem agora. Tente novamente mais tarde ou envie um e-mail diretamente para contato@apexengenhariapredial.com.br.');
        } finally {
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = originalText || 'Enviar Mensagem';
            }
        }
    });
}

// Máscara para telefone
const telefoneInput = document.getElementById('telefone');
if (telefoneInput) {
    telefoneInput.addEventListener('input', (e) => {
        let value = e.target.value.replace(/\D/g, '');
        
        if (value.length <= 11) {
            value = value.replace(/^(\d{2})(\d)/g, '($1) $2');
            value = value.replace(/(\d)(\d{4})$/, '$1-$2');
        }
        
        e.target.value = value;
    });
}


// Atualizar ano no footer automaticamente
const updateYear = () => {
    const yearElement = document.querySelector('.footer-bottom p');
    if (yearElement) {
        const currentYear = new Date().getFullYear();
        yearElement.innerHTML = `&copy; ${currentYear} APEX Engenharia Predial. Todos os direitos reservados.`;
    }
};

updateYear();

// Prevenção de scroll horizontal
document.body.style.overflowX = 'hidden';

// Evento de clique no WhatsApp - removido, agora gerenciado por whatsapp-loader.js

// Páginas mais rápidas de abrir: busca a página do link quando o dedo encosta (ou o mouse para em cima)
// e o blog assim que o menu abre. Navegador sem suporte ignora e segue abrindo normalmente
(function() {
    if (!(window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules'))) return;

    const addRules = (rules) => {
        const s = document.createElement('script');
        s.type = 'speculationrules';
        s.textContent = JSON.stringify({ prefetch: [rules] });
        document.head.appendChild(s);
    };

    addRules({
        source: 'document',
        where: { and: [{ href_matches: '/*' }, { not: { href_matches: '/api/*' } }] },
        eagerness: 'moderate'
    });

    const menuButton = document.querySelector('.menu-flutuante-botao') || document.getElementById('menuToggle');
    if (menuButton && !/^\/blog\.html$/.test(window.location.pathname)) {
        menuButton.addEventListener('click', () => {
            addRules({ source: 'list', urls: ['/blog.html'], eagerness: 'immediate' });
        }, { once: true });
    }
})();
