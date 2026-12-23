# QR Check-in

[![CI](https://github.com/viniciusfelipe37660/qrcode/actions/workflows/ci.yml/badge.svg)](https://github.com/viniciusfelipe37660/qrcode/actions/workflows/ci.yml)

Inscrição e check-in de eventos com QR code assinado no servidor. O organizador cria o evento e compartilha um link; o convidado se inscreve e recebe o ingresso; na porta, a câmera do celular confirma a entrada.

**Site:** https://qrcode-tan-ten.vercel.app

## Telas

Scanner no celular: a primeira leitura confirma a entrada, e a segunda do mesmo ingresso é recusada.

| Primeira leitura | Segunda leitura |
| --- | --- |
| <img src="docs/checkin-confirmado.jpeg" width="280" alt="Scanner no celular com o check-in do convidado confirmado"> | <img src="docs/ja-utilizado.jpeg" width="280" alt="Tela laranja com o aviso de QR code já utilizado"> |

## Funcionalidades

- Conta de organizador e painel de eventos
- Inscrição pública, sem login, com ingresso acessível por link
- Scanner por câmera, foto ou imagem, com aviso visual, sonoro e vibração
- Busca manual por nome ou email, para quando o QR não pode ser lido
- Lista de presença que se atualiza sozinha a cada 10 segundos

## Tecnologias

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, Prisma 7, PostgreSQL e Vitest.

## Decisões técnicas

**QR code assinado.** O QR contém `<inscrição>.<aleatório>.<assinatura>`, com HMAC-SHA256 e um segredo que só o servidor conhece. Conhecer o id de uma inscrição não basta para fabricar um ingresso.

**Uso único garantido pelo banco.** Conferir "já entrou?" antes de gravar não resolve duas leituras simultâneas. A garantia vem da restrição única em `check_ins.registrationId`: a segunda gravação falha e vira uma resposta "já utilizado".

**O scanner informa o evento.** A assinatura prova que o ingresso é autêntico, não que é deste evento. Por isso o servidor compara o evento do ingresso com o do scanner.

**Um email por evento.** A inscrição usa uma trava do Postgres (`pg_advisory_xact_lock`) por evento e email, então um clique duplo não cria dois ingressos.

**Sessão em cookie `httpOnly`.** O JavaScript da página não tem acesso ao token de login.

## Limitações conhecidas

- O limite de tentativas fica na memória de cada instância. Um limite global exigiria um armazenamento compartilhado, como Redis.
- O ingresso não é enviado por email. Quem perde o link pede outro ao organizador, que o abre pela lista de convidados.

## Rodando localmente

Requer Node.js 24 e Docker.

```bash
cp .env.example .env      # preencha AUTH_SECRET e QR_TOKEN_SECRET
docker compose up -d
npm install
npx prisma migrate deploy
npm run dev
```

## Verificações

```bash
npm run lint
npm run typecheck
npm test          # sobe um Postgres temporário, não precisa de Docker
npm run build
```

Os testes cobrem QR forjado, repetido e de outro evento, leituras e inscrições simultâneas, permissões e limite de tentativas.
