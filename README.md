# Inglês com Blocos

Aplicativo estático para montar frases em inglês arrastando blocos com mouse, dedo ou Apple Pencil.

## Arquivos

- `index.html`: estrutura da tela.
- `styles.css`: visual responsivo e animação de confetes.
- `app.js`: arrastar blocos, verificar respostas, explicações, áudio e categorias dinâmicas.
- `content.json`: categorias e exercícios iniciais.

## Como abrir

Publique a pasta inteira em um host estático, como GitHub Pages. O aplicativo usa `fetch()` para ler `content.json`, então abrir o `index.html` diretamente como arquivo local pode ser bloqueado pelo navegador.

## Como adicionar exercícios

Acrescente exercícios ao array `exercises` da categoria correspondente em `content.json`. Para criar uma categoria, adicione um objeto ao array `categories`. A tela monta o seletor automaticamente.

Exemplo de exercício:

```json
{
  "id": "daily-06",
  "prompt": "Eu gosto de aprender.",
  "translation": "Eu gosto de aprender.",
  "blocks": ["learning.", "like", "I"],
  "answer": ["I", "like", "learning."],
  "rule": "Afirmativa simples: sujeito + verbo + complemento.",
  "explanation": "Coloque o sujeito antes do verbo e o complemento depois."
}
```

Os valores de `answer` precisam usar exatamente os mesmos textos de `blocks`. Use IDs únicos para categorias e exercícios. O áudio utiliza a voz em inglês disponível no navegador/dispositivo.
