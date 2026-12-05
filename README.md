# MasterClass Empresarial — Carlos Washington

Landing page de alta performance para a **MasterClass: Quanto custa crescer no improviso?**, otimizada para campanhas de tráfego pago (**Meta Ads** e **Google Ads**), integração real com **Google Sheets via Apps Script**, conformidade com a **LGPD** e deploy automático na **Vercel** via **GitHub**.

## Estrutura do Projeto

- `index.html` — Markup semântico, SEO, OpenGraph, Twitter Cards, Schema.org (`Event`) e preload de imagens LCP.
- `src/styles.css` — Estilização responsiva preservando a identidade visual aprovada (desktop, tablet e mobile).
- `src/main.ts` — Validação do formulário, envio para `/api/inscricao`, confirmação e disparo de conversões somente quando o Apps Script retorna `sucesso: true`.
- `src/tracking.ts` — Meta Pixel (`Lead`), GA4 (`generate_lead`), Google Ads (`conversion`) e Google Consent Mode v2.
- `src/utm.ts` — Captura e persistência em sessão de parâmetros UTM e click IDs (`gclid`, `fbclid`, `gbraid`, `wbraid`).
- `api/inscricao.ts` — Serverless Function da Vercel na rota `/api/inscricao`.
- `server/googleSheets.ts` — Envio seguro (`POST` JSON com `{ nome, email, whatsapp, token }`) para `GOOGLE_SCRIPT_URL`, validação de campos, proteção contra spam (honeypot + rate limit por IP) e verificação de `sucesso: true`.
- `server.ts` — Servidor local Express + Vite na porta `3000` para desenvolvimento e preview.

## Configuração das Variáveis de Ambiente

Copie `.env.example` para `.env` localmente ou configure as mesmas variáveis em **Vercel → Project Settings → Environment Variables**:

### 1. Google Apps Script (Privadas — somente servidor, sem prefixo `VITE_`)
- `GOOGLE_SCRIPT_URL`: URL do Web App implantado no Google Apps Script (`https://script.google.com/macros/s/.../exec`).
- `GOOGLE_SCRIPT_TOKEN`: token secreto validado no seu Apps Script (`doPost`).

O backend `/api/inscricao` envia o JSON abaixo para o Apps Script e só confirma a inscrição quando recebe `{ "sucesso": true }`:

```json
{
  "nome": "Nome do Participante",
  "email": "participante@empresa.com.br",
  "whatsapp": "(47) 99999-9999",
  "token": "<GOOGLE_SCRIPT_TOKEN>"
}
```

### 2. Rastreamento, SEO e LGPD (Públicas `VITE_*`)
- `VITE_META_PIXEL_ID`: ID numérico do Meta Pixel.
- `VITE_GA4_MEASUREMENT_ID`: ID de medição do GA4 (`G-XXXXXXXXXX`).
- `VITE_GOOGLE_ADS_ID`: ID do Google Ads (`AW-XXXXXXXXXX`).
- `VITE_GOOGLE_ADS_CONVERSION_LABEL`: Label da ação de conversão no Google Ads.
- `VITE_SITE_URL`: URL final de produção (ex.: `https://masterclass.seudominio.com.br`).
- `VITE_PRIVACY_CONTACT_EMAIL`: E-mail oficial de atendimento LGPD exibido na Política de Privacidade.

## Deploy no GitHub + Vercel

1. Suba o repositório para o GitHub.
2. Na Vercel, importe o repositório em **Add New → Project**.
3. Configure `GOOGLE_SCRIPT_URL`, `GOOGLE_SCRIPT_TOKEN` e as variáveis `VITE_*` em **Settings → Environment Variables**.
4. Faça o deploy (ou redeploy após configurar as variáveis). A rota `/api/inscricao` será publicada automaticamente como Serverless Function.
