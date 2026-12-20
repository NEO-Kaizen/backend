# Custódia de credenciais dos Conectores

**Status**: aceito

A credencial de um Conector é cifrada com AES-256-GCM antes de ser gravada. A
chave-mestra (base64 de 32 bytes) existe **somente** na variável de ambiente
`CONNECTOR_ENCRYPTION_KEY` do deploy — nunca no banco, na tela, no log, na
Auditoria, na resposta da API nem no repositório. Fora de `development`/`test`
(o boot falha se a variável estiver ausente ou não for base64 de 32 bytes); nesses
dois ambientes a chave é efêmera por processo, gerada fora do Git, e não sobrevive
a restart — por isso não deve ser usada em `homolog`/`staging`.

A API aceita escrita de segredo e nunca o devolve: a leitura entrega máscara e
`hasCredential`. Enviar credencial vazia na edição mantém a atual, permitindo
rotacionar sem expor o valor antigo.

## Alternativas consideradas

- **Credencial em claro no banco**: descartado. Qualquer vazamento de dump ou
  caractere de log viraria acesso ao provedor externo.
- **Chave-mestra no banco ou na tela**: descartado. Quem lê a configuração
  passaria a poder decifrar o segredo; a chave e o cadeado ficariam no mesmo
  lugar.
- **Hash da credencial**: descartado. O Conector precisa apresentar a credencial
  ao provedor; hash não é reversível.

## Consequências

- O valor em claro existe apenas no instante do envio, depois da decifragem.
  Nenhuma camada intermediária o serializa.
- O propósito do Conector entra como AAD da cifragem: um ciphertext de e-mail
  não pode ser reaproveitado em outro Conector.
- Rotacionar é substituir a credencial pelo PATCH; rotacionar a chave-mestra
  exige recadastrar as credenciais (não há plano de recifragem na v1).
- Testes de ida e volta cobrem cifrar→decifrar sem expor o valor; a máscara é
  verificada na resposta da API e a Auditoria registra apenas o ato, nunca o
  segredo nem sua máscara.
