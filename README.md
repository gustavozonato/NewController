# FinControl

Controle financeiro pessoal em uma única página (`index.html`), sem build e sem dependências de runtime.
Os dados ficam no `localStorage` do navegador.

## Rodando o app

Abra `index.html` no navegador (ou sirva a pasta com qualquer servidor estático).

## Testes

Os testes carregam `index.html` em um DOM (jsdom) e exercitam as funções do script embutido.

```bash
npm install
npm test        # roda a suíte
npm run coverage # roda a suíte e mostra quais funções do app foram exercitadas
```
