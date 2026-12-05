import 'dotenv/config';
import crypto from 'node:crypto';

const [from = '5582999990000', ...resto] = process.argv.slice(2);
const texto = resto.join(' ') || 'Olá';

const corpo = JSON.stringify({
  object: 'whatsapp_business_account',
  entry: [
    {
      id: 'SIMULADO',
      changes: [
        {
          field: 'messages',
          value: {
            messaging_product: 'whatsapp',
            messages: [{ from, id: `wamid.SIM${Date.now()}`, type: 'text', text: { body: texto } }],
          },
        },
      ],
    },
  ],
});

const assinatura = 'sha256=' + crypto.createHmac('sha256', process.env.WHATSAPP_APP_SECRET).update(corpo).digest('hex');

const resposta = await fetch(`http://localhost:${process.env.PORT ?? 3000}/webhook`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-hub-signature-256': assinatura },
  body: corpo,
});

console.log('Resposta do servidor: HTTP', resposta.status);