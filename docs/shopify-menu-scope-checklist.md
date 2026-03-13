# Shopify menu scope checklist

## Escopos esperados pela integracao atual

- Paginas reais: `read_content` ou `read_online_store_pages`; `write_content` ou `write_online_store_pages`
- Menus reais: `read_online_store_navigation`, `write_online_store_navigation`
- Produtos reais: `read_products`, `write_products`

## Checklist manual no Shopify

1. Abra a configuracao do app Shopify que esta conectado a esta integracao.
2. Adicione os escopos `read_online_store_navigation` e `write_online_store_navigation` no bloco da Admin API.
3. Salve a configuracao e publique uma nova versao/release do app com os novos escopos.
4. Na loja alvo, atualize a instalacao do app ou reinstale o app para aprovar os novos escopos.
5. Reexecute o job do Caio/Livia para que o fluxo tente novamente `menuCreate` e `menuUpdate`.

## Como validar depois

1. Reexecute o job e confirme que o resumo operacional mostra menus sem `pending_manual_action`.
2. No dashboard, valide que os menus aparecem como `Criado`, `Atualizado` ou `Reutilizado`.
3. Confirme na Shopify Admin que existem os handles `main-menu` e `footer`.
4. Abra a loja e valide a navegacao real do header e do footer.
