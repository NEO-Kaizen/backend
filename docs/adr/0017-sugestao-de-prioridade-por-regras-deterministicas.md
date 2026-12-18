# Sugestão de prioridade por regras determinísticas

**Status:** aceito — 08/12/2026

O RF30 nasceu como "devolutiva por IA", mas a IA foi retirada como requisito explícito e as regras de segurança do frontend vedam o envio de dados do cliente a ferramentas externas. Decidimos gerar a Sugestão de prioridade por regras determinísticas sobre os Sinais de priorização da Solicitação; o score e a classificação continuam sendo calculados pela Calculadora de Priorização, e a sugestão só vira Prioridade após o analista aceitar, revisar e salvar a avaliação.

## Alternativas consideradas

- **IA generativa/LLM**: melhor leitura de texto livre, mas exige provedor aprovado ou modelo local, tratamento de PII, custo, latência, não determinismo e avaliação de qualidade; o projeto não tem infraestrutura de IA.
- **Histórico por similaridade**: reutilizaria o RF16, mas depende de avaliações históricas e de um corpus interno que hoje não existe para prioridade.
- **Mapeamento direto da criticidade percebida**: mais simples, mas não passa pela Calculadora e ignora os Critérios.

## Consequências

- A sugestão é uma heurística explicável e versionada, não um veredito; a UI deve marcá-la como automática/não vinculativa.
- Trocar por IA depois exige um novo motor atrás da mesma interface e uma nova avaliação de privacidade e qualidade.
- A sugestão não altera a Prioridade por si só nem substitui a avaliação salva do analista.
