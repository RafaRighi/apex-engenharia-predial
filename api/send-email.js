const { isJsonString, readRequestBody, createTransporter, isValidEmail } = require('./utils');

const LIMITES = { nome: 120, email: 160, telefone: 40, condominio: 160, empresa: 160, mensagem: 4000 };
const TAMANHO_MAXIMO = 20000;

// Cópia dos pedidos para o assistente Muse, que monta o resumo diário da APEX.
// Para desligar, crie na Vercel a variável FORM_COPY_TO com o valor "off".
const COPIA_PADRAO = 'apexengenhariapredial@muse.ai';
const COPIA_ESPERA_MS = 4000;

// Limite por IP. Fica na memória de cada instância da função, então é uma
// barreira simples contra repetição, não uma garantia.
const JANELA_MS = 10 * 60 * 1000;
const MAX_ENVIOS = 5;
const enviosPorIp = new Map();

const limiteAtingido = (ip) => {
  const agora = Date.now();
  if (enviosPorIp.size > 1000) {
    for (const [chave, datas] of enviosPorIp) {
      if (agora - datas[datas.length - 1] > JANELA_MS) enviosPorIp.delete(chave);
    }
  }
  const recentes = (enviosPorIp.get(ip) || []).filter((data) => agora - data < JANELA_MS);
  if (recentes.length >= MAX_ENVIOS) return true;
  recentes.push(agora);
  enviosPorIp.set(ip, recentes);
  return false;
};

const escaparHtml = (texto) =>
  texto.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Campos de uma linha: sem quebras nem caracteres de controle.
const linha = (valor, campo) =>
  (typeof valor === 'string' ? valor : '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .trim()
    .slice(0, LIMITES[campo]);

// A cópia nunca atrapalha o visitante: se falhar ou demorar, só fica registrado.
const enviarCopia = async (transporter, email) => {
  const destino = (process.env.FORM_COPY_TO || COPIA_PADRAO).trim();
  if (destino.toLowerCase() === 'off') return;

  let relogio;
  const limite = new Promise((_, reject) => {
    relogio = setTimeout(() => reject(new Error('tempo esgotado')), COPIA_ESPERA_MS);
  });
  try {
    await Promise.race([transporter.sendMail({ ...email, to: destino }), limite]);
  } catch (error) {
    console.error('Cópia do formulário não enviada:', error.code || 'sem código', error.responseCode || '');
  } finally {
    clearTimeout(relogio);
  }
};

const mesmaOrigem = (req) => {
  const origem = req.headers.origin;
  if (!origem) return true;
  try {
    return new URL(origem).host === (req.headers['x-forwarded-host'] || req.headers.host);
  } catch (error) {
    return false;
  }
};

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    return res.status(405).json({ success: false, message: 'Método não permitido.' });
  }

  if (!mesmaOrigem(req)) {
    return res.status(403).json({ success: false, message: 'Envio não permitido.' });
  }

  if (Number(req.headers['content-length'] || 0) > TAMANHO_MAXIMO) {
    return res.status(413).json({ success: false, message: 'Mensagem muito longa.' });
  }

  const rawBody =
    typeof req.body !== 'undefined' && req.body !== null ? req.body : await readRequestBody(req);
  const dados = typeof rawBody === 'string' ? (isJsonString(rawBody) ? JSON.parse(rawBody) : {}) : rawBody;
  const payload = dados && typeof dados === 'object' ? dados : {};

  // Campo invisível para pessoas: só robôs preenchem.
  if (payload.confirma_apex) {
    return res.status(400).json({ success: false, message: 'Não foi possível validar o envio.' });
  }

  const nome = linha(payload.nome, 'nome');
  const email = linha(payload.email, 'email');
  const telefone = linha(payload.telefone, 'telefone');
  const condominio = linha(payload.condominio, 'condominio');
  const empresa = linha(payload.empresa, 'empresa');
  const mensagem =
    (typeof payload.mensagem === 'string' ? payload.mensagem : '').trim().slice(0, LIMITES.mensagem) ||
    'Solicitação de orçamento via landing page';

  if (!nome || !telefone) {
    return res.status(400).json({ success: false, message: 'Nome e telefone são obrigatórios.' });
  }
  if (telefone.replace(/\D/g, '').length < 8) {
    return res.status(400).json({ success: false, message: 'Telefone inválido.' });
  }
  if (email && !isValidEmail(email)) {
    return res.status(400).json({ success: false, message: 'E-mail inválido.' });
  }

  const ip = String(req.headers['x-forwarded-for'] || 'desconhecido').split(',')[0].trim();
  if (limiteAtingido(ip)) {
    return res.status(429).json({ success: false, message: 'Muitos envios seguidos. Tente mais tarde.' });
  }

  let transporter;
  try {
    transporter = createTransporter();
  } catch (error) {
    console.error('Variáveis de ambiente ZOHO_MAIL_USER e ZOHO_MAIL_PASS não configuradas.');
    return res.status(500).json({ success: false, message: 'Configuração de e-mail ausente.' });
  }

  const titulo = condominio
    ? 'Novo orçamento - Pintura Predial'
    : empresa
      ? 'Novo orçamento - Pintura Industrial'
      : 'Novo contato pelo site';

  const campos = [
    ['Nome', nome],
    ['Email', email],
    ['Telefone/WhatsApp', telefone],
    ['Condomínio', condominio],
    ['Empresa', empresa],
  ].filter(([, valor]) => valor);

  const conteudo = {
    from: { name: 'APEX Engenharia Predial', address: process.env.ZOHO_MAIL_USER },
    subject: `${titulo} - ${nome}`,
    text: `${campos.map(([rotulo, valor]) => `${rotulo}: ${valor}`).join('\n')}\n\nMensagem:\n${mensagem}`,
    html: [
      `<h2>${titulo}</h2>`,
      ...campos.map(([rotulo, valor]) => `<p><strong>${rotulo}:</strong> ${escaparHtml(valor)}</p>`),
      '<p><strong>Mensagem:</strong></p>',
      `<p>${escaparHtml(mensagem).replace(/\r?\n/g, '<br>')}</p>`,
    ].join('\n'),
  };

  try {
    await transporter.sendMail({
      ...conteudo,
      to: process.env.ZOHO_MAIL_TO || process.env.ZOHO_MAIL_USER,
      ...(email ? { replyTo: { name: '', address: email } } : {}),
    });
    // Sem "responder para": o assistente não deve escrever ao cliente.
    await enviarCopia(transporter, conteudo);

    // Os dados do visitante não vão para os registros da Vercel.
    console.log('E-mail do formulário enviado.');
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Erro ao enviar e-mail:', error.code || 'sem código', error.responseCode || '');
    return res.status(500).json({ success: false, message: 'Falha ao enviar e-mail.' });
  }
};
