import { describe, it, expect } from 'vitest'
import {
  buildQualificationSystemPrompt,
  parseQualificationOutput,
} from './qualification'

describe('AI Qualification helper', () => {
  it('builds system prompt forbidding hallucination of real estate assets', () => {
    const prompt = buildQualificationSystemPrompt('imobiliarias')
    expect(prompt).toContain('NEVER invent, hallucinate')
    expect(prompt).toContain('imobiliarias')
    expect(prompt).toContain('STRICTLY as valid JSON')
  })

  it('parses structured JSON output correctly', () => {
    const rawJson = JSON.stringify({
      intent: 'buy',
      propertyType: 'apartamento 3 quartos',
      preferredLocations: ['Jardins', 'Pinheiros'],
      budgetMax: 1200000,
      urgency: 'immediate',
      recommendedNextAction: 'Enviar seleção de apartamentos de 3 quartos nos Jardins',
      stageSuggestion: 'Qualificado',
      qualificationSummary: 'Cliente busca compra imediata de apto 3 dormitórios até R$ 1.2M.',
    })

    const result = parseQualificationOutput(rawJson)
    expect(result.intent).toBe('buy')
    expect(result.propertyType).toBe('apartamento 3 quartos')
    expect(result.preferredLocations).toEqual(['Jardins', 'Pinheiros'])
    expect(result.budgetMax).toBe(1200000)
    expect(result.urgency).toBe('immediate')
    expect(result.stageSuggestion).toBe('Qualificado')
  })

  it('handles markdown wrapped JSON output', () => {
    const rawMarkdown = `\`\`\`json
{
  "intent": "rent",
  "propertyType": "casa",
  "preferredLocations": ["Centro"],
  "budgetMax": 3500,
  "urgency": "short_term",
  "recommendedNextAction": "Agendar visita",
  "stageSuggestion": "Visita agendada",
  "qualificationSummary": "Locação de casa no centro até 3.5k."
}
\`\`\``

    const result = parseQualificationOutput(rawMarkdown)
    expect(result.intent).toBe('rent')
    expect(result.propertyType).toBe('casa')
    expect(result.budgetMax).toBe(3500)
  })

  it('falls back gracefully on empty or malformed output without throwing', () => {
    const emptyResult = parseQualificationOutput('')
    expect(emptyResult.intent).toBe('unknown')
    expect(emptyResult.urgency).toBe('curious')

    const invalidResult = parseQualificationOutput('invalid non-json text response')
    expect(invalidResult.intent).toBe('unknown')
    expect(invalidResult.propertyType).toBeNull()
  })
})
